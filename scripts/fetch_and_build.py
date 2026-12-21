#!/usr/bin/env python3
"""
LLM Ladder 2026 - GitOps 真实公开榜单采集与优化加权打分管线 (v2.0)

接入的 6 大公开数据源（均支持免 Key 运行与逐源容错缓存回退）：
1. OpenRouter API        -> 实时 API 定价、上下文窗口 + 近 14 天旗舰厂新模型雷达
2. Artificial Analysis   -> AA 综合智力指数、GPQA / HLE / MMLU-Pro / MATH-500 / AIME / SciCode
                            (配置 AA_API_KEY 时自动升级官方 Data API v2 并同步真实 TPS/TTFT)
3. LMArena (ChatbotArena)-> Text Overall Elo + 中文子榜 Elo + Vision 多模态 Elo
4. LiveBench             -> 动态多快照 CSV（绝对锚点标定后的 Reasoning / Math / Coding）
5. SWE-bench Verified    -> 官方 leaderboards.json（按 Model tag 聚合最高解决率 %）
6. LiveCodeBench         -> 官方 performances_generation.json（全题库平均 pass@1 %）

优化的 v2.5 打分与权重计算：
- 三通道锚定归一化（缩尾线性 + MAD-S 曲线 + 经验分位锚定）：分位与分级基线对齐，
  任何单一数据源的 P50 恒为 60 分、P95 恒为 84 分、理论最高 88 分，从源头消除虚高；
- 多源子维度「先独立归一化，再按权重合成」+ 单源覆盖置信收缩（防刷单项霸榜）；
- 分榜独立算法矩阵（BOARD_MATRIX / PERF_MODELS / VALUE_MODEL）集中声明权重、
  几何短板约束、缺项收缩上限、最强单项护栏与分布目标；
- 新增「办公文档」维度：Command Code 榜单 GDPval（经济学价值知识工作任务评分）主信号 +
  中文写作/推理/多模态语境补强，缺失时用能力先验估值并标记 estimated；
- 每次同步自动执行分布基线与权重扰动（±10%）审核，结果写入 data/sync_report.md。
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
from datetime import datetime, timezone
from typing import Any

import numpy as np
import yaml

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from sources import canonical_key, normalize_key, resolve_alias
from sources.artificial_analysis import fetch_artificial_analysis
from sources.commandcode import fetch_commandcode
from sources.huggingface import fetch_huggingface_hub
from sources.livebench import fetch_livebench
from sources.livecodebench import fetch_livecodebench
from sources.lmarena import fetch_lmarena
from sources.modelscope import fetch_modelscope_hub
from sources.openrouter import fetch_openrouter
from sources.openrouter_aa import fetch_openrouter_aa
from sources.swebench import fetch_swebench_verified

ROOT = os.path.dirname(SCRIPT_DIR)
META_PATH = os.path.join(ROOT, "data", "meta_overrides.yaml")
CACHE_PATH = os.path.join(ROOT, "data", "last_valid_scores.json")
OUTPUT_PATH = os.path.join(ROOT, "data", "models.json")
PUBLIC_OUTPUT_PATH = os.path.join(ROOT, "public", "data", "models.json")
RADAR_PATH = os.path.join(ROOT, "data", "new_models_radar.md")
REPORT_PATH = os.path.join(ROOT, "data", "sync_report.md")

# AA 来源冲突护栏：OpenRouter rankings 内嵌的 AA 值与既有值（镜像 / 基线种子 /
# 上次缓存）偏离超过该阈值时不覆盖，保留既有值并记入冲突清单。
AA_CONFLICT_THRESHOLD = 10.0
# AA Math 融合值作为通用推理分兜底时的标定上限：LiveBench 推理锚点顶端为 94→90，
# 数学单项分再高也不应直接充当通用推理分。
AA_MATH_REASONING_CAP = 90.0

FLAGSHIP_PREFIXES = (
    "openai/",
    "anthropic/",
    "google/",
    "deepseek/",
    "qwen/",
    "x-ai/",
    "meta-llama/",
    "meta/",
    "z-ai/",
    "moonshotai/",
    "bytedance/",
)

ALL_SOURCES = {
    "openrouter",
    "aa",
    "commandcode",
    "openrouter_aa",
    "lmarena",
    "livebench",
    "swebench",
    "livecodebench",
    "huggingface",
    "modelscope",
}

US_PROVIDERS = {
    "OpenAI",
    "Anthropic",
    "Google",
    "xAI",
    "Meta",
    "NVIDIA",
    "Amazon",
    "IBM",
    "Microsoft",
    "Thinking Machines",
}

CN_PROVIDERS = {
    "阿里云",
    "DeepSeek",
    "智谱 AI",
    "月之暗面",
    "字节跳动",
    "腾讯",
    "MiniMax",
    "阶跃星辰",
    "百度",
    "小米",
    "蚂蚁集团",
    "科大讯飞",
    "商汤科技",
    "面壁智能",
    "美团",
    "星辰 AGI",
    "南北阁",
}


def resolve_region(model_meta: dict[str, Any]) -> str:
    explicit = model_meta.get("region")
    if explicit in ("US", "CN", "OTHER"):
        return str(explicit)
    provider = str(model_meta.get("provider", "")).strip()
    if provider in US_PROVIDERS:
        return "US"
    if provider in CN_PROVIDERS:
        return "CN"
    return "OTHER"


# 初始 AA Intelligence Index 基线种子（当未配置 AA_API_KEY 且模型不在 Top-30 镜像中时作为兜底参考）
# 说明：采用 AA Intelligence Index v5 口径（2026 年底顶尖约 58~60，2025 旗舰约 38~46，2024 经典约 20~30）
DEFAULT_AA_SEED: dict[str, float] = {
    # 2026 在榜主力
    "gemini-4-carbon": 60.0,
    # Inkling 系列（Thinking Machines Lab，2026.07–11 开放权重）
    "thinkingmachines-inkling": 12.5,
    "thinkingmachines-inkling-small": 12.9,
    "thinkingmachines-inkling-2-small": 30.7,
    "thinkingmachines-inkling-2-mini": 20.1,
    "claude-opus-5.5": 59.1,
    "gpt-6.2-astra": 57.6,
    "claude-sonnet-5.5": 54.5,
    "gpt-6.2-sol": 54.6,
    "gemini-4-neon": 52.8,
    "grok-4.7": 51.8,
    "qwen4-max": 50.6,
    "kimi-k3.1-pro": 46.5,
    "glm-5.4": 48.2,
    "minimax-m4": 46.8,
    "doubao-seed-2.1": 45.2,
    "step-5": 44.5,
    "ernie-5.5-flash": 41.8,
    "deepseek-v4-pro": 51.4,
    "deepseek-v3.2": 44.8,
    "glm-5-open": 44.2,
    "kimi-k2.5-open": 43.6,
    "qwen3.5-122b-a10b": 42.8,
    "minimax-m2.5-open": 40.5,
    "mistral-large-4": 43.2,
    "qwen4-35b-a3b": 41.6,
    "qwen3.6-35b-a3b": 39.2,
    "gemma-4-31b": 38.4,
    "qwen3.5-27b": 37.8,
    "deepseek-v4.1-flash": 40.2,
    "gemma-4-26b-a4b": 36.0,
    "qwen3.5-9b": 31.8,
    # 新增 24 款 2026 模型 AA v5 基线种子
    "claude-fable-5.2": 51.2,
    "gpt-6.1-terra": 51.3,
    "meta-muse-wonder": 50.1,
    "gemini-4-argon": 50.4,
    "claude-haiku-5.5": 42.5,
    "amazon-ergo-1.0": 44.0,
    "tencent-hy4": 46.2,
    "xiaomi-mimo-v2.6-pro": 45.6,
    "kimi-k2.7-code": 45.0,
    "qwen3.8-omni-flash": 41.2,
    "minimax-m3.1-flash": 40.4,
    "glm-5.3-flashx": 42.8,
    "meta-muse-spark-open": 46.4,
    "nvidia-nemotron-3-ultra": 45.8,
    "nvidia-nemotron-3-super": 41.0,
    "deepseek-v4-flash-vision": 42.2,
    "cohere-command-a-plus": 40.2,
    "mistral-pixtral-large": 39.6,
    "qwen3.8-27b": 40.8,
    "xiaomi-mimo-v2.6-flash": 38.6,
    "tencent-hy4-flash": 37.4,
    "meta-muse-ember": 36.8,
    "mistral-small-2603": 36.2,
    "glm-5.3-flash": 35.8,
    # 2024–2025 早期归档经典
    "gpt-5-2025": 44.5,
    "openai-o3": 42.8,
    "gemini-2.5-pro": 41.2,
    "claude-4-sonnet": 40.5,
    "deepseek-r1-2025": 39.6,
    "grok-3": 37.2,
    "qwen3-235b-a22b": 38.0,
    "doubao-1.5-pro": 33.4,
    "kimi-k1.5": 34.0,
    "deepseek-v3-0324": 33.2,
    "llama-4-maverick": 31.0,
    "qwen3-32b": 31.5,
    "gemma-3-27b": 28.4,
    "qwen2.5-coder-32b": 27.6,
    "gpt-4o-2024": 26.8,
    "qwen3-14b": 26.5,
    "phi-4-14b": 25.4,
    "mistral-large-2": 23.2,
    "qwen3-8b": 22.0,
    "llama-3.2-3b": 14.2,
}


# GDPval 绝对锚点标定：人类专家基线 ≈ 1450 分 -> 62 分（办公文档维度）
GDPVAL_ANCHORS: list[tuple[float, float]] = [
    (850.0, 20.0),
    (1150.0, 40.0),
    (1350.0, 52.0),
    (1450.0, 62.0),
    (1580.0, 74.0),
    (1720.0, 82.0),
    (1880.0, 88.0),
]

# 办公文档维度合成权重（GDPval 为实测主信号，其余为语境与覆盖度补强）
OFFICE_WEIGHTS: dict[str, float] = {
    "gdpval": 0.70,
    "chinese": 0.16,
    "reasoning": 0.08,
    "multimodal": 0.06,
}


def soft_top_cap(y: float, knee: float = 84.0, ceiling: float = 97.0) -> float:
    """
    软顶压缩: knee 分以下保持线性不变，以上按指数饱和逼近 ceiling。
    避免把第一梯队压成 95~99 的“满分区”，同时保持单调性与排序。
    """
    if y <= knee:
        return y
    span = ceiling - knee
    return knee + span * (1.0 - math.exp(-(y - knee) / span))


# ----------------------------------------------------------------------
# 分级语义基线：经验分位 -> 目标分（v2.5 三通道归一化的锚定曲线）
# 与前端 GRADE_THRESHOLDS 的 S+(80) / S(72) / A+(62) / A(50) / B(38) 联动：
#   P50 -> 60 分、P75 -> 68、P90 -> 78、P95 -> 84、top1 -> 88。
# 即：任何单一数据源里，中位数稳定落在 60 分档，S+ 线（80）只容纳前 ~7%。
# ----------------------------------------------------------------------
GRADE_BASELINE: list[tuple[float, float]] = [
    (0.00, 24.0),
    (0.05, 44.0),
    (0.25, 52.0),
    (0.50, 60.0),
    (0.75, 68.0),
    (0.90, 78.0),
    (0.95, 84.0),
    (1.00, 88.0),
]

# 三个通道的标度参数（与 GRADE_BASELINE 同源，改动需同步 docs/评分基线与审核流程.md）
CHANNEL_SCALE = {
    "linear_bottom": 25.0,   # 线性通道下界（缩尾下分位）
    "linear_top": 88.0,      # 线性通道上界（缩尾上分位）
    "z_center": 60.0,        # 中心 S 曲线中位数锚点
    "z_amplitude": 30.0,     # 中心 S 曲线振幅（最大 ±30）
    "z_temperature": 1.55,   # tanh 温度（以稳健 σ 为单位）
}


def _quantile_anchor(cdf: float) -> float:
    """把经验分位 c∈(0,1) 单调映射到 GRADE_BASELINE 定义的目标分曲线。"""
    for (c0, y0), (c1, y1) in zip(GRADE_BASELINE[:-1], GRADE_BASELINE[1:]):
        if cdf <= c1:
            t = (cdf - c0) / max(c1 - c0, 1e-9)
            return y0 + t * (y1 - y0)
    return GRADE_BASELINE[-1][1]


def _midrank_cdf(arr: np.ndarray) -> dict[float, float]:
    """
    中位秩经验分布：(#<x + 0.5·#=x) / n。
    并列值共享同一分位，保证同分模型不因排序抖动而分数不同。
    """
    n = arr.size
    uniq, counts = np.unique(arr, return_counts=True)
    cum = np.cumsum(counts)
    cdf_vals = (cum - 0.5 * counts) / n
    return {float(u): float(c) for u, c in zip(uniq, cdf_vals)}


def normalize_robust_hybrid(
    raw_map: dict[str, float | None],
    floor: float = 8.0,
) -> dict[str, float | None]:
    """
    鲁棒混合归一化算法 (v2.5 · 三通道锚定)：

      σ       = max(1.4826·MAD, IQR/1.349)                    # 稳健离散度，不依赖极差
      [lo,hi] = 经验缩尾分位 ∩ [median ± 2.8σ]                 # 小样本不把极值当量纲
      L(x)    = 25 + 63 · (clip(x,lo,hi) - lo) / (hi - lo)     # 绝对标度通道（量纲内位置）
      Z(x)    = 60 + 30 · tanh( (x - median) / (1.55σ) )       # 中心化 S 曲线（抗尾部）
      Q(x)    = anchor( cdf_midrank(x) )                       # 经验分位通道（与分级基线对齐）
      S(x)    = softcap( w_L·L + w_Z·Z + w_Q·Q )               # 三通道凸组合，单调保序

    v2.5 相对 v2.4 的升级：
    1. 新增经验分位通道 Q：按 P50→60 / P75→68 / P90→78 / P95→84 / top1→88 的
       分级基线单调映射。分数从此具备“分位语义”——84 分恒等于前 ~5%（P95），
       不同数据源之间不再出现「某维度天生挤在 70 分」或「某维度一半模型破 90」。
    2. 三通道权重随样本量自适应：n≤8 时仅靠线性+中心（分位不可信），
       n≥40 时分位与线性各占 ~40%，中心 S 曲线保留 14% 作为绝对锚。
    3. 线性通道上界由 95 降到 88、中心曲线振幅由 32 降到 30，配合 knee=84 的
       软顶，使单源归一化的理论最高分 ≤ 88，头部不再靠统计拉伸冲上 95+。
    """
    valid_vals = [float(v) for v in raw_map.values() if v is not None]
    n = len(valid_vals)
    if n == 0:
        return {k: None for k in raw_map}
    if n == 1:
        return {k: (55.0 if v is not None else None) for k, v in raw_map.items()}

    arr = np.array(valid_vals, dtype=float)
    med = float(np.percentile(arr, 50))
    q25, q75 = (float(x) for x in np.percentile(arr, [25, 75]))
    mad = float(np.median(np.abs(arr - med)))
    sigma = max(1.4826 * mad, (q75 - q25) / 1.349, 1e-6)
    if sigma < 1e-4:
        # 并列值过多（如默认速度 50 的占位样本）：退回标准差，仍保持单调
        sigma = max(float(arr.std()), 1e-3)

    # 样本越小，缩尾越重，且经验分位不得越过 ±2.8σ
    trim = 0.05 if n >= 48 else 0.08 if n >= 20 else 0.12 if n >= 10 else 0.18
    p_lo = float(np.percentile(arr, trim * 100))
    p_hi = float(np.percentile(arr, (1.0 - trim) * 100))
    lo = max(p_lo, med - 2.8 * sigma)
    hi = min(p_hi, med + 2.8 * sigma)
    if hi - lo < 1.8 * sigma:
        # 分布过窄或并列过多：给出与 σ 相称的最小区间，避免除零与断崖
        lo, hi = med - 2.2 * sigma, med + 2.2 * sigma
    span = max(hi - lo, 1e-6)

    # 三通道权重：分位通道需要足够样本才可信，线性通道随样本量小幅上升
    w_q = min(0.40, max(0.0, 0.40 * (n - 8) / 32.0))
    w_l = min(0.46, max(0.30, 0.30 + 0.16 * min(1.0, (n - 8) / 32.0)))
    w_z = max(0.14, 1.0 - w_l - w_q)
    weight_sum = w_l + w_z + w_q
    w_l, w_z, w_q = w_l / weight_sum, w_z / weight_sum, w_q / weight_sum

    cdf_map = _midrank_cdf(arr)
    lin_bottom = CHANNEL_SCALE["linear_bottom"]
    lin_top = CHANNEL_SCALE["linear_top"]
    z_center = CHANNEL_SCALE["z_center"]
    z_amp = CHANNEL_SCALE["z_amplitude"]
    z_temp = CHANNEL_SCALE["z_temperature"]

    norm_map: dict[str, float | None] = {}
    for k, v in raw_map.items():
        if v is None:
            norm_map[k] = None
            continue
        xv = float(v)
        clipped = min(max(xv, lo), hi)
        linear_part = lin_bottom + ((clipped - lo) / span) * (lin_top - lin_bottom)
        z_part = z_center + z_amp * math.tanh((xv - med) / (z_temp * sigma))
        q_part = _quantile_anchor(cdf_map.get(xv, 0.5))
        hybrid = w_l * linear_part + w_z * z_part + w_q * q_part
        norm_map[k] = round(soft_top_cap(max(floor, min(100.0, hybrid))), 1)
    return norm_map



def align_dimension_spread(
    norm_map: dict[str, float | None],
    target_iqr: float = 16.0,
    pivot: float = 60.0,
    max_gain: float = 1.08,
    floor: float = 8.0,
) -> dict[str, float | None]:
    """
    跨维度分散度对齐 (v2.5)：

    三通道归一化已把 P50→60 / IQR→~16 / P95→84 写进基线，本函数降级为「兜底校正」：
    设 13~19 分死区（基线本身的正常波动范围），只在 IQR 明显跑偏时才介入，
    增益限制收窄到 [1/1.08, 1.08]，避免二次缩放把分位语义又拉散：

        S'(x) = softcap( clamp( 60 + (S(x) - 60) · gain, floor, 100 ) )
        gain  = clamp( 16 / IQR(S), 1/1.08, 1.08 )   （仅当 IQR 超出 [13,19]）

    只做单调线性缩放，排序完全不变。
    """
    vals = [float(v) for v in norm_map.values() if v is not None]
    if len(vals) < 8:
        return norm_map
    arr = np.array(vals, dtype=float)
    q25, q75 = (float(x) for x in np.percentile(arr, [25, 75]))
    iqr = q75 - q25
    if iqr < 4.0 or 13.0 <= iqr <= 19.0:
        # 死区：基线自身的正常波动，不重复缩放
        return norm_map
    gain = max(1.0 / max_gain, min(max_gain, target_iqr / iqr))
    if abs(gain - 1.0) < 0.02:
        return norm_map
    out: dict[str, float | None] = {}
    for k, v in norm_map.items():
        if v is None:
            out[k] = None
            continue
        shaped = pivot + (float(v) - pivot) * gain
        out[k] = round(soft_top_cap(max(floor, min(100.0, shaped))), 1)
    return out


def compose_board(
    components: list[tuple[str, float | None, float]],
    prior_score: float | None = None,
    geo_guard: float = 0.0,
    coverage_shrink: float = 0.0,
    gated: set[str] | None = None,
    max_coverage_shrink: float = 0.18,
    best_component_bonus: float | None = None,
) -> tuple[float | None, bool]:
    """
    分榜统一合成器 (v2.5)：

    1. 权重归一化只在「实际可得」的分量上进行；
    2. 缺失分量不再被等价重分配后“白捡”权重，而是按缺失权重比例向先验收缩
       （coverage_shrink，单次上限 max_coverage_shrink），防止只命中两项的子榜
       把偏科模型推到榜首；
    3. geo_guard 用几何均值约束极端短板（算术/几何混合），与硬核性能指数同口径；
    4. best_component_bonus 是「不得凭空拔高」护栏：任何缺项补偿/先验收缩都不许
       把合成分抬到「最强单项 + bonus」之上。加权均值与几何均值本身不会超过最强
       分量，唯一例外就是向先验收缩，这一道护栏专门堵住那条路径。

    返回 (分数, 是否有核心分量缺失)。
    """
    gated = gated or set()
    present = [
        (float(v), float(w))
        for key, v, w in components
        if v is not None and key not in gated
    ]
    if not present:
        return None, True

    total_w = sum(w for _, w in present)
    all_w = sum(w for key, _, w in components if key not in gated)
    missing_frac = max(0.0, 1.0 - (total_w / all_w)) if all_w > 0 else 0.0

    arith = sum(v * w for v, w in present) / total_w
    base = arith
    if geo_guard > 0.0:
        geo = math.exp(
            sum(w * math.log(max(v, 1.0)) for v, w in present) / total_w
        )
        base = (1.0 - geo_guard) * arith + geo_guard * geo

    if prior_score is not None and missing_frac > 0 and coverage_shrink > 0:
        shrink = min(max_coverage_shrink, coverage_shrink * missing_frac)
        base = (1.0 - shrink) * base + shrink * float(prior_score)

    if best_component_bonus is not None:
        best = max(v for v, _ in present)
        base = min(base, best + best_component_bonus)

    return round(soft_top_cap(max(5.0, min(100.0, base))), 1), missing_frac > 0.001


def calibrate_piecewise(
    raw_map: dict[str, float | None],
    anchors: list[tuple[float, float]],
    floor: float = 10.0,
    ceiling: float = 99.5,
) -> dict[str, float | None]:
    """
    绝对锚点分段线性标定 (v2.1):
    将不同量纲/不同覆盖子集的公开基准（如 SWE-bench Verified、LiveCodeBench、LiveBench Coding、AA SciCode）
    统一映射到可比的 0~100 标度，彻底消除「小样本子集独立归一化导致 60% 被压成 15 分、单榜刷分被拉成 99 分」的失真。
    """
    out: dict[str, float | None] = {}
    for k, v in raw_map.items():
        if v is None:
            out[k] = None
            continue
        x = float(v)
        if x <= anchors[0][0]:
            x0, y0 = anchors[0]
            x1, y1 = anchors[1]
            slope = (y1 - y0) / max(x1 - x0, 1e-6)
            y = y0 + (x - x0) * slope * 0.65
        elif x >= anchors[-1][0]:
            x0, y0 = anchors[-2]
            x1, y1 = anchors[-1]
            slope = (y1 - y0) / max(x1 - x0, 1e-6)
            y = y1 + (x - x1) * slope * 0.45
        else:
            y = anchors[0][1]
            for (x0, y0), (x1, y1) in zip(anchors[:-1], anchors[1:]):
                if x0 <= x <= x1:
                    t = (x - x0) / max(x1 - x0, 1e-6)
                    y = y0 + t * (y1 - y0)
                    break
        out[k] = round(soft_top_cap(max(floor, min(ceiling, y))), 1)
    return out


def combine_normalized_sources(
    sources_with_weights: list[tuple[float | None, float]],
    prior_score: float | None = None,
    single_source_shrinkage: float = 0.06,
    adaptive_shrinkage: dict[int, float] | None = None,
) -> float | None:
    """
    先标定/归一化各子基准，再按权重合成，并根据命中数据源数量对先验能力进行自适应贝叶斯收缩
    （防止单榜单刷榜或缺失主流测试的模型不公平地碾压全基准旗舰）。
    """
    present = [(val, w) for val, w in sources_with_weights if val is not None]
    if not present:
        return None

    total_w = sum(w for _, w in present)
    combined = sum(val * w for val, w in present) / total_w

    if prior_score is not None:
        if adaptive_shrinkage is not None:
            n = len(present)
            shrink = adaptive_shrinkage.get(n, adaptive_shrinkage.get(max(adaptive_shrinkage), 0.10))
            combined = (1.0 - shrink) * combined + shrink * prior_score
        elif len(present) == 1 and len(sources_with_weights) >= 2:
            combined = (1.0 - single_source_shrinkage) * combined + single_source_shrinkage * prior_score

    return round(max(5.0, min(100.0, combined)), 1)


def generate_new_models_radar(
    raw_or_items: list[dict[str, Any]],
    known_or_aliases: set[str],
    lookback_days: int = 14,
) -> str:
    """扫描 OpenRouter 近 14 天内新上线但未收录的旗舰厂商模型"""
    if not raw_or_items:
        return "本次为离线缓存模式或 OpenRouter 不可用，跳过新模型雷达扫描。"

    cutoff_ts = time.time() - lookback_days * 86400
    candidates = []
    for item in raw_or_items:
        model_id = str(item.get("id", ""))
        created = item.get("created") or 0
        if (
            normalize_key(model_id) not in known_or_aliases
            and any(model_id.startswith(prefix) for prefix in FLAGSHIP_PREFIXES)
            and created >= cutoff_ts
        ):
            created_str = datetime.fromtimestamp(created, tz=timezone.utc).strftime("%Y-%m-%d")
            candidates.append((created, model_id, item.get("name", model_id), created_str))

    if not candidates:
        return f"近 {lookback_days} 天内未发现未收录的旗舰厂商新模型。"

    candidates.sort(reverse=True)
    lines = [
        f"发现 **{len(candidates)}** 个近 {lookback_days} 天新上线但尚未加入 `meta_overrides.yaml` 的旗舰厂模型：",
        "",
    ]
    for _, mid, name, dt_str in candidates[:15]:
        lines.append(f"- `{mid}` ({name}) — 上线日期: {dt_str}")
    return "\n".join(lines)


def _lookup_cached_benchmark(
    cached_dim_map: dict[str, float],
    model_id: str,
    alias_spec: str | list[str] | None,
) -> float | None:
    if not cached_dim_map:
        return None
    normalized_cache = {normalize_key(k): v for k, v in cached_dim_map.items()}
    val = normalized_cache.get(normalize_key(model_id))
    if val is not None:
        return float(val)
    found, _ = resolve_alias(normalized_cache, alias_spec)
    return float(found) if found is not None else None


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build LLM Ladder models.json (v2.0 with Artificial Analysis + Hybrid Robust Weights)"
    )
    parser.add_argument(
        "--offline-cache",
        action="store_true",
        help="跳过外网请求，仅基于 data/last_valid_scores.json 本地缓存重算 models.json",
    )
    parser.add_argument(
        "--sources",
        type=str,
        default=",".join(sorted(ALL_SOURCES)),
        help="逗号分隔启用的实时数据源（默认全部：openrouter,aa,lmarena,livebench,swebench,livecodebench）",
    )
    parser.add_argument(
        "--skip-lmarena-history",
        action="store_true",
        help="跳过 18MB 的 lmarena-history 归档下载（仅拉取轻量 elo.csv）",
    )
    args = parser.parse_args()

    enabled_sources = {
        s.strip().lower() for s in args.sources.split(",") if s.strip()
    } & ALL_SOURCES

    with open(META_PATH, "r", encoding="utf-8") as f:
        meta_doc = yaml.safe_load(f)
        meta_list = meta_doc.get("models", [])

    # Command Code 页面 slug 映射（办公文档维度数据源）
    cc_slugs: dict[str, str] = {}
    for m in meta_list:
        spec = (m.get("aliases") or {}).get("commandcode")
        if isinstance(spec, str) and spec:
            cc_slugs[m["id"]] = spec
        elif isinstance(spec, list) and spec:
            cc_slugs[m["id"]] = str(spec[0])


    cache: dict[str, Any] = {}
    if os.path.exists(CACHE_PATH):
        with open(CACHE_PATH, "r", encoding="utf-8") as f:
            cache = json.load(f)

    cached_or: dict[str, Any] = {
        normalize_key(k): v for k, v in (cache.get("openrouter") or {}).items()
    }
    cached_benchmarks: dict[str, dict[str, float]] = cache.get(
        "benchmarks",
        {
            "arena": {},
            "aa_intelligence": {},
            "reasoning": {},
            "coding": {},
            "chinese": {},
            "multimodal": {},
        },
    )

    cached_hubs: dict[str, dict[str, Any]] = cache.get(
        "hubs", {"huggingface": {}, "modelscope": {}}
    )
    hf_data: dict[str, dict[str, Any]] = dict(cached_hubs.get("huggingface") or {})
    ms_data: dict[str, dict[str, Any]] = dict(cached_hubs.get("modelscope") or {})

    hf_repo_list = [
        (m.get("hub_repos") or {}).get("huggingface", "")
        for m in meta_list
        if (m.get("hub_repos") or {}).get("huggingface")
    ]
    ms_repo_list = [
        (m.get("hub_repos") or {}).get("modelscope", "")
        for m in meta_list
        if (m.get("hub_repos") or {}).get("modelscope")
    ]

    # ------------------------------------------------------------------
    # 1. 拉取全部 8 个真实公开数据源（单源失败自动回退缓存）
    # ------------------------------------------------------------------
    source_status: dict[str, dict[str, Any]] = {}
    # OpenRouter/AA 冲突拦截清单（键 / 既有值 / OpenRouter 值 / 偏离），见 AA 护栏。
    aa_conflicts: list[dict[str, Any]] = []
    # OpenRouter 合并前的 AA 镜像快照（模型级护栏的既有值来源之一）。
    _mirror_aa_intelligence: dict[str, Any] = {}
    or_data: dict[str, dict[str, Any]] = dict(cached_or)
    raw_or_items: list[dict[str, Any]] = []

    live_aa: dict[str, Any] = {
        "intelligence": {},
        "intelligence_ranks": {},
        "coding": {},
        "math": {},
        "gpqa": {},
        "hle": {},
        "mmlu_pro": {},
        "livecodebench": {},
        "scicode": {},
        "math_500": {},
        "aime": {},
        "telemetry": {},
    }
    live_arena_overall: dict[str, float] = {}
    live_arena_chinese: dict[str, float] = {}
    live_arena_vision: dict[str, float] = {}
    live_lb_reasoning: dict[str, float] = {}
    live_lb_reasoning_pure: dict[str, float] = {}
    live_lb_math: dict[str, float] = {}
    live_lb_coding: dict[str, float] = {}
    live_swebench: dict[str, float] = {}
    live_lcb: dict[str, float] = {}
    live_cc: dict[str, dict[str, Any]] = {}

    if args.offline_cache:
        print("[INFO] 使用 --offline-cache 模式，跳过全部外网拉取。")
        for src in sorted(ALL_SOURCES):
            source_status[src] = {"status": "offline_cache", "records": 0}
    else:
        if "openrouter" in enabled_sources:
            try:
                live_or, raw_or_items, meta = fetch_openrouter()
                or_data.update(live_or)
                source_status["openrouter"] = meta
                print(f"[LIVE] OpenRouter: {meta['records']} models")
            except Exception as exc:
                source_status["openrouter"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] OpenRouter 拉取失败，回退缓存: {exc}")

        if "aa" in enabled_sources:
            try:
                live_aa, meta = fetch_artificial_analysis()
                source_status["aa"] = meta
                print(
                    f"[LIVE] Artificial Analysis ({meta['mode']}): "
                    f"keys={meta['records']} ({meta['detail']})"
                )
            except Exception as exc:
                source_status["aa"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] Artificial Analysis 拉取失败，回退缓存: {exc}")

        if "openrouter_aa" in enabled_sources:
            try:
                aa_extra, meta = fetch_openrouter_aa()
                _mirror_aa_intelligence = dict(live_aa["intelligence"])
                # AA 冲突护栏：OpenRouter 内嵌 AA 值只覆盖与既有值偏离在阈值内的模型。
                # 既有值优先级：镜像（新鲜）> 基线种子（人工）> 上次缓存；键按
                # normalize/canonical 两种形式建索引，两种键形都拦。
                _aa_baseline: dict[str, float] = {}
                for _src_map in (
                    live_aa["intelligence"],
                    DEFAULT_AA_SEED,
                    cached_benchmarks.get("aa_intelligence") or {},
                ):
                    for _k, _v in _src_map.items():
                        for _form in (normalize_key(_k), canonical_key(_k)):
                            _aa_baseline.setdefault(_form, float(_v))
                _blocked_forms: set[str] = set()
                for _k, _v in aa_extra["intelligence"].items():
                    _base = _aa_baseline.get(
                        _k,
                        _aa_baseline.get(normalize_key(_k), _aa_baseline.get(canonical_key(_k))),
                    )
                    if _base is not None and abs(float(_v) - _base) > AA_CONFLICT_THRESHOLD:
                        # 同一模型在 aaData 里有 slug / 规范键等多个键形，只记一次。
                        if canonical_key(_k) in _blocked_forms:
                            continue
                        _blocked_forms.add(canonical_key(_k))
                        aa_conflicts.append(
                            {
                                "key": str(_k),
                                "baseline": round(_base, 1),
                                "openrouter": round(float(_v), 1),
                                "delta": round(float(_v) - _base, 1),
                            }
                        )
                if _blocked_forms:
                    aa_extra["intelligence"] = {
                        _k: _v
                        for _k, _v in aa_extra["intelligence"].items()
                        if canonical_key(_k) not in _blocked_forms
                    }
                    aa_extra["intelligence_ranks"] = {
                        _k: _v
                        for _k, _v in aa_extra["intelligence_ranks"].items()
                        if canonical_key(_k) not in _blocked_forms
                    }
                # Fresh AA index from the OpenRouter rankings page overrides the
                # stale third-party mirror for every model it covers, unless the
                # conflict guard above blocked it.
                live_aa["intelligence"].update(aa_extra["intelligence"])
                live_aa["intelligence_ranks"].update(aa_extra["intelligence_ranks"])
                source_status["openrouter_aa"] = meta
                if _blocked_forms:
                    source_status["openrouter_aa"]["conflicts_blocked"] = len(_blocked_forms)
                    print(
                        f"[WARN] OpenRouter/AA 冲突拦截 {len(_blocked_forms)} 款 "
                        f"(偏离 > {AA_CONFLICT_THRESHOLD} 分，保留既有值): "
                        + ", ".join(
                            f"{c['key']} {c['baseline']}→{c['openrouter']}"
                            for c in aa_conflicts
                        )
                    )
                print(
                    f"[LIVE] OpenRouter/AA index: {meta['records']} score levels, "
                    f"{meta['models']} models"
                )
            except Exception as exc:
                source_status["openrouter_aa"] = {
                    "status": "fallback_cache",
                    "error": str(exc),
                }
                print(f"[WARN] OpenRouter/AA 指数拉取失败，回退缓存: {exc}")

        if "lmarena" in enabled_sources:
            try:
                arena_res, meta = fetch_lmarena(include_history=not args.skip_lmarena_history)
                live_arena_overall = arena_res["overall"]
                live_arena_chinese = arena_res["chinese"]
                live_arena_vision = arena_res["vision"]
                source_status["lmarena"] = meta
                print(
                    f"[LIVE] LMArena: overall={len(live_arena_overall)}, "
                    f"chinese={len(live_arena_chinese)}, vision={len(live_arena_vision)}"
                )
            except Exception as exc:
                source_status["lmarena"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] LMArena 拉取失败，回退缓存: {exc}")

        if "livebench" in enabled_sources:
            try:
                lb_res, meta = fetch_livebench()
                live_lb_reasoning = lb_res["reasoning"]
                live_lb_reasoning_pure = lb_res["reasoning_pure"]
                live_lb_math = lb_res["math"]
                live_lb_coding = lb_res["coding"]
                source_status["livebench"] = meta
                print(
                    f"[LIVE] LiveBench ({', '.join(meta['snapshots'])}): "
                    f"{meta['records']} models"
                )
            except Exception as exc:
                source_status["livebench"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] LiveBench 拉取失败，回退缓存: {exc}")

        if "swebench" in enabled_sources:
            try:
                live_swebench, meta = fetch_swebench_verified()
                source_status["swebench"] = meta
                print(
                    f"[LIVE] SWE-bench Verified: {meta['records']} keys "
                    f"({meta['runs_scanned']} runs)"
                )
            except Exception as exc:
                source_status["swebench"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] SWE-bench Verified 拉取失败，回退缓存: {exc}")

        if "livecodebench" in enabled_sources:
            try:
                live_lcb, meta = fetch_livecodebench()
                source_status["livecodebench"] = meta
                print(
                    f"[LIVE] LiveCodeBench: {meta['records']} models "
                    f"({meta['problems_evaluated']} eval rows)"
                )
            except Exception as exc:
                source_status["livecodebench"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] LiveCodeBench 拉取失败，回退缓存: {exc}")

        if "huggingface" in enabled_sources:
            try:
                live_hf, meta = fetch_huggingface_hub(hf_repo_list)
                hf_data.update(live_hf)
                source_status["huggingface"] = meta
                print(
                    f"[LIVE] Hugging Face Hub: {meta['records']}/{meta.get('requested', 0)} repos"
                )
            except Exception as exc:
                source_status["huggingface"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] Hugging Face Hub 拉取失败，回退缓存: {exc}")

        if "modelscope" in enabled_sources:
            try:
                live_ms, meta = fetch_modelscope_hub(ms_repo_list)
                ms_data.update(live_ms)
                source_status["modelscope"] = meta
                print(
                    f"[LIVE] 魔搭社区 (ModelScope): {meta['records']}/{meta.get('requested', 0)} repos"
                )
            except Exception as exc:
                source_status["modelscope"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] 魔搭社区 (ModelScope) 拉取失败，回退缓存: {exc}")

        if "commandcode" in enabled_sources:
            try:
                live_cc, meta = fetch_commandcode(cc_slugs)
                source_status["commandcode"] = meta
                print(
                    f"[LIVE] Command Code: {meta.get('records', 0)} 页面 "
                    f"(GDPval {meta.get('gdpval', 0)} 个)"
                )
            except Exception as exc:
                source_status["commandcode"] = {"status": "fallback_cache", "error": str(exc)}
                print(f"[WARN] Command Code 拉取失败，回退缓存: {exc}")

    # ------------------------------------------------------------------
    # 2. 按模型收集各独立基准原始分（每源独立保留，稍后逐源归一化再合成）
    # ------------------------------------------------------------------
    dims = [
        "arena",
        "aa_intelligence",
        "reasoning",
        "coding",
        "chinese",
        "multimodal",
        "office",
    ]
    raw_by_dim: dict[str, dict[str, float | None]] = {d: {} for d in dims}

    # 细分原始映射（用于独立归一化后复合）
    raw_aa_idx: dict[str, float | None] = {}
    aa_official_rank_map: dict[str, int | None] = {}
    raw_aa_mmlu: dict[str, float | None] = {}
    raw_aa_gpqa: dict[str, float | None] = {}
    raw_aa_hle: dict[str, float | None] = {}
    raw_aa_math: dict[str, float | None] = {}
    raw_aa_code_idx: dict[str, float | None] = {}
    raw_aa_scicode: dict[str, float | None] = {}

    raw_lb_reason_map: dict[str, float | None] = {}
    raw_reason_cache: dict[str, float | None] = {}

    raw_coding_swe: dict[str, float | None] = {}
    raw_coding_lcb: dict[str, float | None] = {}
    raw_coding_lb: dict[str, float | None] = {}
    raw_coding_cache: dict[str, float | None] = {}

    # 办公文档主信号：GDPval（Elo 型绝对评分，人类专家 ≈ 1450）
    raw_gdpval: dict[str, float | None] = {}

    raw_speed_index: dict[str, float | None] = {}

    details_by_model: dict[str, dict[str, Any]] = {}
    live_hits = {
        "openrouter": 0,
        "aa": 0,
        "arena": 0,
        "livebench": 0,
        "swebench": 0,
        "livecodebench": 0,
        "arena_chinese": 0,
        "arena_vision": 0,
        "huggingface": 0,
        "modelscope": 0,
    }

    updated_cache_benchmarks: dict[str, dict[str, float]] = {
        d: dict(cached_benchmarks.get(d, {})) for d in dims if d != "office"
    }
    updated_cache_benchmarks["gdpval"] = dict(cached_benchmarks.get("gdpval", {}))
    # 补齐 AA 基线种子到缓存映射中（不覆盖已存在的历史实测值）
    for k, v in DEFAULT_AA_SEED.items():
        updated_cache_benchmarks["aa_intelligence"].setdefault(k, v)

    # 别名归属表：用于识别“借用他模型 slug”的跨代代理分，避免版本倒挂。
    aa_owner: dict[str, str] = {}
    for m in meta_list:
        for own_name in (m.get("id"), m.get("name")):
            if own_name:
                aa_owner.setdefault(canonical_key(str(own_name)), m["id"])

    for m in meta_list:
        mid = m["id"]
        aliases = m.get("aliases") or {}
        supports_mm = bool(m.get("supports_multimodal", True))
        detail: dict[str, Any] = {}

        # (a) 综合体感: LMArena Text Overall Elo
        arena_val, arena_alias = resolve_alias(live_arena_overall, aliases.get("arena"))
        if arena_val is not None:
            raw_by_dim["arena"][mid] = float(arena_val)
            detail["arena_elo"] = {"value": float(arena_val), "origin": "live", "matched": arena_alias}
            updated_cache_benchmarks["arena"][mid] = float(arena_val)
            live_hits["arena"] += 1
        else:
            fb = _lookup_cached_benchmark(cached_benchmarks.get("arena", {}), mid, aliases.get("arena"))
            raw_by_dim["arena"][mid] = fb
            if fb is not None:
                detail["arena_elo"] = {"value": fb, "origin": "cache"}

        # (b) Artificial Analysis (AA 智力指数 + GPQA / MMLU-Pro / MATH-500 / AIME / LiveCodeBench / SciCode)
        aa_alias = aliases.get("aa") or aliases.get("arena")
        aa_idx, aa_idx_match = resolve_alias(live_aa["intelligence"], aa_alias)
        # AA 冲突护栏（模型级兜底）：合并时按键过滤会漏掉 aaData 里的裸名 / 日期变体键
        #（如 "mimo-v2.6-pro"、"ling-3.2-air"），但 resolve_alias 仍能通过模型别名命中它们。
        # 此处按模型别名再核对一次：live 值与既有值偏离 > 阈值时丢弃 live 值、改用既有值。
        if aa_idx is not None:
            _m_base = None
            _m_base_src = ""
            _mir_val, _ = resolve_alias(
                _mirror_aa_intelligence or live_aa["intelligence"], aa_alias
            )
            if _mir_val is not None:
                _m_base, _m_base_src = float(_mir_val), "mirror"
            elif DEFAULT_AA_SEED.get(mid) is not None:
                _m_base, _m_base_src = float(DEFAULT_AA_SEED[mid]), "seed"
            else:
                _m_base = _lookup_cached_benchmark(
                    cached_benchmarks.get("aa_intelligence", {}), mid, aa_alias
                )
                if _m_base is not None:
                    _m_base_src = "cache"
            if _m_base is not None and abs(float(aa_idx) - _m_base) > AA_CONFLICT_THRESHOLD:
                if not any(
                    c["baseline"] == round(_m_base, 1)
                    and c["openrouter"] == round(float(aa_idx), 1)
                    for c in aa_conflicts
                ):
                    aa_conflicts.append(
                        {
                            "key": mid,
                            "baseline": round(_m_base, 1),
                            "openrouter": round(float(aa_idx), 1),
                            "delta": round(float(aa_idx) - _m_base, 1),
                        }
                    )
                print(
                    f"[WARN] AA 冲突拦截（模型级）: {mid} {_m_base}→{aa_idx}"
                    f"（既有值来源 {_m_base_src}），保留既有值"
                )
                aa_idx = float(_m_base)
                aa_idx_match = None
        aa_is_proxy = False
        if aa_idx is not None and aa_idx_match:
            owner_id = aa_owner.get(canonical_key(str(aa_idx_match)))
            if owner_id and owner_id != mid:
                # 命中的是另一个模型的专属 slug（跨代回退），不能当作本模型的实测分
                aa_is_proxy = True
                seed = DEFAULT_AA_SEED.get(mid)
                aa_idx = (
                    float(seed)
                    if seed is not None
                    else round(max(5.0, float(aa_idx) - 3.5), 1)
                )
        aa_rank, _ = resolve_alias(live_aa.get("intelligence_ranks", {}), aa_alias)
        aa_official_rank_map[mid] = int(aa_rank) if isinstance(aa_rank, (int, float)) else None
        aa_mmlu, aa_mmlu_match = resolve_alias(live_aa["mmlu_pro"], aa_alias)
        aa_gpqa, aa_gpqa_match = resolve_alias(live_aa["gpqa"], aa_alias)
        aa_hle, _ = resolve_alias(live_aa["hle"], aa_alias)
        aa_math500, aa_math_match = resolve_alias(live_aa["math_500"], aa_alias)
        aa_aime, aa_aime_match = resolve_alias(live_aa["aime"], aa_alias)
        aa_math_idx, _ = resolve_alias(live_aa["math"], aa_alias)
        aa_code_idx, _ = resolve_alias(live_aa["coding"], aa_alias)
        aa_lcb, aa_lcb_match = resolve_alias(live_aa["livecodebench"], aa_alias)
        aa_scicode, _ = resolve_alias(live_aa["scicode"], aa_alias)

        aa_hit_any = any(
            x is not None
            for x in (aa_idx, aa_mmlu, aa_gpqa, aa_hle, aa_math500, aa_aime, aa_math_idx, aa_code_idx, aa_lcb, aa_scicode)
        )
        if aa_hit_any:
            live_hits["aa"] += 1

        raw_aa_mmlu[mid] = float(aa_mmlu) if aa_mmlu is not None else None
        # 严格分离 GPQA Diamond (55~90%) 与 HLE (5~48%)，禁止跨量纲混入同一数组
        raw_aa_gpqa[mid] = float(aa_gpqa) if aa_gpqa is not None else None
        raw_aa_hle[mid] = float(aa_hle) if aa_hle is not None else None

        # AA 数学聚合（优先 AA Math Index，否则融合 AIME 与 MATH-500）
        if aa_math_idx is not None:
            raw_aa_math[mid] = float(aa_math_idx)
        elif aa_aime is not None and aa_math500 is not None:
            raw_aa_math[mid] = round(0.60 * float(aa_aime) + 0.40 * float(aa_math500), 2)
        elif aa_aime is not None:
            raw_aa_math[mid] = float(aa_aime)
        elif aa_math500 is not None:
            raw_aa_math[mid] = float(aa_math500)
        else:
            raw_aa_math[mid] = None

        # 严格分离 AA Coding Index 与 AA SciCode (20~55%)，禁止混入 LiveBench Coding (40~95%)
        raw_aa_code_idx[mid] = float(aa_code_idx) if aa_code_idx is not None else None
        raw_aa_scicode[mid] = float(aa_scicode) if aa_scicode is not None else None

        # AA 综合智力指数：优先官方 Intelligence Index，其次由实时 AA 细分指标回推或使用基线缓存
        if aa_idx is not None:
            raw_aa_idx[mid] = float(aa_idx)
            raw_by_dim["aa_intelligence"][mid] = float(aa_idx)
            updated_cache_benchmarks["aa_intelligence"][mid] = float(aa_idx)
            detail["aa_intelligence"] = {
                "value": float(aa_idx),
                "origin": "proxy" if aa_is_proxy else "live",
                "matched": aa_idx_match,
            }
        else:
            fb_aa = _lookup_cached_benchmark(
                updated_cache_benchmarks["aa_intelligence"], mid, aa_alias
            )
            raw_aa_idx[mid] = fb_aa
            raw_by_dim["aa_intelligence"][mid] = fb_aa
            if fb_aa is not None:
                detail["aa_intelligence"] = {
                    "value": fb_aa,
                    "origin": "live" if aa_hit_any else "cache",
                    "matched": aa_mmlu_match or aa_aime_match or aa_math_match or aa_lcb_match,
                }

        if aa_gpqa is not None:
            detail["aa_gpqa"] = {"value": float(aa_gpqa), "origin": "live", "matched": aa_gpqa_match}
        if aa_aime is not None:
            detail["aa_aime"] = {"value": float(aa_aime), "origin": "live", "matched": aa_aime_match}
        if aa_math500 is not None:
            detail["aa_math500"] = {"value": float(aa_math500), "origin": "live", "matched": aa_math_match}
        if aa_mmlu is not None:
            detail["aa_mmlu_pro"] = {"value": float(aa_mmlu), "origin": "live", "matched": aa_mmlu_match}

        # (c) 逻辑推理: LiveBench (Reasoning+Math) + AA Math/AIME + AA GPQA
        lb_val, lb_alias = resolve_alias(live_lb_reasoning, aliases.get("livebench"))
        raw_lb_reason_map[mid] = float(lb_val) if lb_val is not None else None
        fb_reason = _lookup_cached_benchmark(
            cached_benchmarks.get("reasoning", {}),
            mid,
            aliases.get("reasoning") or aliases.get("livebench"),
        )
        raw_reason_cache[mid] = fb_reason

        if lb_val is not None:
            r_pure, _ = resolve_alias(live_lb_reasoning_pure, aliases.get("livebench"))
            m_pure, _ = resolve_alias(live_lb_math, aliases.get("livebench"))
            detail["livebench_reasoning"] = {
                "value": float(lb_val),
                "reasoning": r_pure,
                "math": m_pure,
                "origin": "live",
                "matched": lb_alias,
            }
            raw_by_dim["reasoning"][mid] = float(lb_val)
            updated_cache_benchmarks["reasoning"][mid] = float(lb_val)
            live_hits["livebench"] += 1
        elif fb_reason is not None:
            # LiveBench 缺失时优先用缓存的上次 LiveBench 原始分，其次才用 AA Math。
            raw_by_dim["reasoning"][mid] = fb_reason
            detail["livebench_reasoning"] = {"value": fb_reason, "origin": "cache"}
        elif raw_aa_math[mid] is not None:
            raw_by_dim["reasoning"][mid] = raw_aa_math[mid]
            detail["livebench_reasoning"] = {
                "value": raw_aa_math[mid],
                "origin": "aa_math_fallback",
            }
        else:
            raw_by_dim["reasoning"][mid] = None

        # (d) 编程开发: SWE-bench Verified + LiveCodeBench (官方与 AA 合并) + LiveBench/AA Coding
        swe_val, swe_alias = resolve_alias(live_swebench, aliases.get("swebench"))
        lcb_val, lcb_alias = resolve_alias(live_lcb, aliases.get("livecodebench"))
        if lcb_val is None and aa_lcb is not None:
            lcb_val, lcb_alias = aa_lcb, aa_lcb_match
        lb_code_val, lb_code_alias = resolve_alias(live_lb_coding, aliases.get("livebench"))

        raw_coding_swe[mid] = float(swe_val) if swe_val is not None else None
        raw_coding_lcb[mid] = float(lcb_val) if lcb_val is not None else None
        raw_coding_lb[mid] = float(lb_code_val) if lb_code_val is not None else None

        if swe_val is not None:
            detail["swebench_verified"] = {"value": float(swe_val), "origin": "live", "matched": swe_alias}
            live_hits["swebench"] += 1
        if lcb_val is not None:
            detail["livecodebench_pass1"] = {"value": float(lcb_val), "origin": "live", "matched": lcb_alias}
            live_hits["livecodebench"] += 1
        if lb_code_val is not None:
            detail["livebench_coding"] = {"value": float(lb_code_val), "origin": "live", "matched": lb_code_alias}
        if aa_scicode is not None:
            detail["aa_scicode"] = {"value": float(aa_scicode), "origin": "live"}

        fb_code = _lookup_cached_benchmark(
            cached_benchmarks.get("coding", {}),
            mid,
            aliases.get("coding") or aliases.get("swebench"),
        )
        raw_coding_cache[mid] = fb_code

        if swe_val is not None:
            raw_by_dim["coding"][mid] = float(swe_val)
            updated_cache_benchmarks["coding"][mid] = float(swe_val)
        elif lcb_val is not None:
            raw_by_dim["coding"][mid] = float(lcb_val)
            updated_cache_benchmarks["coding"][mid] = float(lcb_val)
        elif lb_code_val is not None:
            raw_by_dim["coding"][mid] = float(lb_code_val)
            updated_cache_benchmarks["coding"][mid] = float(lb_code_val)
        else:
            raw_by_dim["coding"][mid] = fb_code
            if fb_code is not None:
                detail["coding_cached"] = {"value": fb_code, "origin": "cache"}

        # (e) 中文能力: LMArena Chinese Elo（缺失回退缓存）
        cn_val, cn_alias = resolve_alias(
            live_arena_chinese, aliases.get("chinese") or aliases.get("arena")
        )
        if cn_val is not None:
            raw_by_dim["chinese"][mid] = float(cn_val)
            detail["arena_chinese_elo"] = {"value": float(cn_val), "origin": "live", "matched": cn_alias}
            updated_cache_benchmarks["chinese"][mid] = float(cn_val)
            live_hits["arena_chinese"] += 1
        else:
            fb = _lookup_cached_benchmark(
                cached_benchmarks.get("chinese", {}),
                mid,
                aliases.get("chinese") or aliases.get("arena"),
            )
            raw_by_dim["chinese"][mid] = fb
            if fb is not None:
                detail["chinese_cached"] = {"value": fb, "origin": "cache"}

        # (f) 多模态视觉: LMArena Vision Elo（纯文本模型保持 None）
        if not supports_mm:
            raw_by_dim["multimodal"][mid] = None
        else:
            vis_val, vis_alias = resolve_alias(
                live_arena_vision, aliases.get("multimodal") or aliases.get("arena")
            )
            if vis_val is not None:
                raw_by_dim["multimodal"][mid] = float(vis_val)
                detail["arena_vision_elo"] = {"value": float(vis_val), "origin": "live", "matched": vis_alias}
                updated_cache_benchmarks["multimodal"][mid] = float(vis_val)
                live_hits["arena_vision"] += 1
            else:
                fb = _lookup_cached_benchmark(
                    cached_benchmarks.get("multimodal", {}),
                    mid,
                    aliases.get("multimodal") or aliases.get("arena"),
                )
                raw_by_dim["multimodal"][mid] = fb
                if fb is not None:
                    detail["multimodal_cached"] = {"value": fb, "origin": "cache"}

        # (g) 办公文档: GDPval —— 实时抓取 > 缓存 > meta 人工基线种子
        gdp_live = live_cc.get(mid)
        gdp_cache = cached_benchmarks.get("gdpval", {}).get(mid)
        gdp_seed = (m.get("office_meta") or {}).get("gdpval")
        if gdp_live is not None:
            gdp_val: float | None = gdp_live.get("gdpval")
            gdp_origin = "live"
        elif gdp_cache is not None:
            gdp_val = float(gdp_cache)
            gdp_origin = "cache"
        elif gdp_seed is not None:
            gdp_val = float(gdp_seed)
            gdp_origin = "seed"
        else:
            gdp_val, gdp_origin = None, None
        raw_gdpval[mid] = gdp_val
        raw_by_dim["office"][mid] = gdp_val
        if gdp_val is not None:
            updated_cache_benchmarks["gdpval"][mid] = float(gdp_val)
            detail["gdpval"] = {
                "value": float(gdp_val),
                "origin": gdp_origin,
                "rank": (live_cc.get(mid) or {}).get("gdpval_rank"),
                "scored": (live_cc.get(mid) or {}).get("gdpval_scored"),
            }

        details_by_model[mid] = detail

    # ------------------------------------------------------------------
    # 3. 逐源独立鲁棒归一化 -> 先验对齐 -> 多源复合加权（彻底消除量纲失真）
    # ------------------------------------------------------------------
    def smart_normalize_dimension(dim_raw: dict[str, float | None]) -> dict[str, float | None]:
        elo_subset = {k: v for k, v in dim_raw.items() if v is not None and v >= 500}
        pct_subset = {k: v for k, v in dim_raw.items() if v is not None and v < 500}
        if elo_subset and pct_subset:
            norm_elo = normalize_robust_hybrid(elo_subset)
            norm_pct = normalize_robust_hybrid(pct_subset)
            return {
                k: (None if v is None else (norm_elo[k] if k in norm_elo else norm_pct[k]))
                for k, v in dim_raw.items()
            }
        return normalize_robust_hybrid(dim_raw)

    norm_arena = align_dimension_spread(smart_normalize_dimension(raw_by_dim["arena"]))
    norm_chinese = align_dimension_spread(
        smart_normalize_dimension(raw_by_dim["chinese"])
    )
    norm_multimodal = align_dimension_spread(
        smart_normalize_dimension(raw_by_dim["multimodal"])
    )

    # AA 智力子源独立归一化后合成（70% AA Intelligence Index + 18% AA MMLU-Pro + 12% AA GPQA）
    norm_aa_base = normalize_robust_hybrid(raw_aa_idx)
    norm_aa_mmlu = normalize_robust_hybrid(raw_aa_mmlu)
    norm_aa_gpqa = calibrate_piecewise(
        raw_aa_gpqa,
        [(40.0, 25.0), (62.0, 58.0), (76.0, 78.0), (85.0, 91.0), (92.0, 98.5)],
    )
    norm_aa_hle = calibrate_piecewise(
        raw_aa_hle,
        [(5.0, 25.0), (15.0, 55.0), (28.0, 78.0), (40.0, 92.0), (52.0, 98.5)],
    )
    norm_aa_math = calibrate_piecewise(
        raw_aa_math,
        [(35.0, 25.0), (60.0, 56.0), (78.0, 78.0), (90.0, 92.0), (97.0, 98.5)],
    )

    norm_aa_combined: dict[str, float | None] = {}
    for m in meta_list:
        mid = m["id"]
        norm_aa_combined[mid] = combine_normalized_sources(
            [
                (norm_aa_base.get(mid), 0.70),
                (norm_aa_mmlu.get(mid), 0.18),
                (norm_aa_gpqa.get(mid), 0.12),
            ],
            prior_score=norm_arena.get(mid),
            single_source_shrinkage=0.0,  # AA Intelligence Index 本身已是全基准综合指数，无需收缩
        )

    # 先构建每个模型的综合先验（用于单源覆盖维度做贝叶斯能力锚定收缩）
    model_prior: dict[str, float | None] = {}
    for m in meta_list:
        mid = m["id"]
        aa_v = norm_aa_combined.get(mid)
        ar_v = norm_arena.get(mid)
        if aa_v is not None and ar_v is not None:
            model_prior[mid] = round(0.65 * aa_v + 0.35 * ar_v, 1)
        elif aa_v is not None:
            model_prior[mid] = aa_v
        else:
            model_prior[mid] = ar_v

    # 逻辑推理 (v2.1): 绝对锚点标定后的 LiveBench Reasoning + AA Math/AIME + AA GPQA + AA HLE
    # 配合自适应贝叶斯先验收缩，彻底消除跨量纲与小样本子集归一化失真
    norm_lb_reason = calibrate_piecewise(
        raw_lb_reason_map,
        [(30.0, 25.0), (55.0, 52.0), (72.0, 68.0), (84.0, 80.0), (94.0, 90.0)],
    )
    norm_reason_fb = calibrate_piecewise(
        raw_reason_cache,
        [(30.0, 25.0), (55.0, 52.0), (72.0, 68.0), (84.0, 80.0), (94.0, 90.0)],
    )
    norm_reasoning: dict[str, float | None] = {}
    reasoning_origin: dict[str, str] = {}
    for m in meta_list:
        mid = m["id"]
        prior_r = norm_aa_combined.get(mid) or model_prior.get(mid)
        fb_r = norm_reason_fb.get(mid)
        if norm_lb_reason.get(mid) is None and fb_r is not None:
            # LiveBench 缺失：优先用缓存的上次 LiveBench 推理分（与离线模式同口径），
            # 不用 AA Math 融合值直接充当通用推理分，避免数学单项分拉高通用推理。
            if prior_r is not None:
                norm_reasoning[mid] = round(0.45 * fb_r + 0.55 * prior_r, 1)
            else:
                norm_reasoning[mid] = fb_r
            reasoning_origin[mid] = "cache"
            continue
        live_comp = combine_normalized_sources(
            [
                (norm_lb_reason.get(mid), 0.45),
                (norm_aa_math.get(mid), 0.25),
                (norm_aa_gpqa.get(mid), 0.18),
                (norm_aa_hle.get(mid), 0.12),
            ],
            prior_score=prior_r,
            adaptive_shrinkage={1: 0.25, 2: 0.15, 3: 0.10, 4: 0.08},
        )
        if live_comp is not None:
            if norm_lb_reason.get(mid) is None:
                # 无 LiveBench、无缓存：AA 融合值兜底，数学分量标定值封顶，
                # 避免 94-99 的数学分直接充当通用推理分。
                live_comp = combine_normalized_sources(
                    [
                        (None, 0.45),
                        (
                            min(norm_aa_math.get(mid), AA_MATH_REASONING_CAP)
                            if norm_aa_math.get(mid) is not None
                            else None,
                            0.25,
                        ),
                        (norm_aa_gpqa.get(mid), 0.18),
                        (norm_aa_hle.get(mid), 0.12),
                    ],
                    prior_score=prior_r,
                    adaptive_shrinkage={1: 0.25, 2: 0.15, 3: 0.10, 4: 0.08},
                )
                reasoning_origin[mid] = "aa_math_capped"
            else:
                reasoning_origin[mid] = "live"
            norm_reasoning[mid] = live_comp
        else:
            if fb_r is not None and prior_r is not None:
                norm_reasoning[mid] = round(0.45 * fb_r + 0.55 * prior_r, 1)
            else:
                norm_reasoning[mid] = fb_r if fb_r is not None else prior_r
            reasoning_origin[mid] = "cache"

    norm_reasoning = align_dimension_spread(norm_reasoning)

    # 编程开发 (v2.1): 统一绝对锚点标定 + 多源覆盖自适应贝叶斯收缩
    # - SWE-bench Verified (仅计单模型单次尝试 pass@1，多轮/多模型脚手架已折价)
    # - LiveCodeBench pass@1
    # - LiveBench Coding
    # - AA SciCode / AA Coding Index (独立量纲标定，不再混入 LiveBench Coding)
    cal_swe = calibrate_piecewise(
        raw_coding_swe,
        [(25.0, 25.0), (50.0, 58.0), (64.0, 75.0), (73.0, 88.0), (79.0, 97.5)],
    )
    cal_lcb = calibrate_piecewise(
        raw_coding_lcb,
        [(30.0, 25.0), (55.0, 55.0), (74.0, 75.0), (86.0, 89.0), (94.0, 97.5)],
    )
    cal_lbc = calibrate_piecewise(
        raw_coding_lb,
        [(35.0, 25.0), (60.0, 55.0), (77.0, 75.0), (89.0, 89.0), (96.0, 97.5)],
    )
    cal_aa_code = calibrate_piecewise(
        raw_aa_code_idx,
        [(22.0, 28.0), (38.0, 58.0), (50.0, 78.0), (58.0, 91.0), (65.0, 98.0)],
    )
    cal_scicode = calibrate_piecewise(
        raw_aa_scicode,
        [(30.0, 28.0), (46.0, 56.0), (57.0, 76.0), (63.5, 88.0), (69.0, 97.0)],
    )
    cal_code_fb = calibrate_piecewise(
        raw_coding_cache,
        [(30.0, 25.0), (55.0, 54.0), (74.0, 74.0), (86.0, 88.0), (95.0, 96.5)],
    )

    norm_coding: dict[str, float | None] = {}
    for m in meta_list:
        mid = m["id"]
        aa_v = norm_aa_combined.get(mid)
        reas_v = norm_reasoning.get(mid)
        if aa_v is not None and reas_v is not None:
            coding_prior = round(0.65 * aa_v + 0.35 * reas_v, 1)
        else:
            coding_prior = aa_v if aa_v is not None else (reas_v or model_prior.get(mid))

        live_comp = combine_normalized_sources(
            [
                (cal_swe.get(mid), 0.38),
                (cal_lcb.get(mid), 0.24),
                (cal_lbc.get(mid), 0.24),
                (cal_aa_code.get(mid), 0.14),
                (cal_scicode.get(mid), 0.14),
            ],
            prior_score=coding_prior,
            # 命中 1 个编程基准时向综合智力+推理先验收缩 32%，命中 2 个收缩 20%，3 个及以上收缩 12%
            adaptive_shrinkage={1: 0.32, 2: 0.20, 3: 0.12, 4: 0.10, 5: 0.08},
        )
        if live_comp is not None:
            norm_coding[mid] = live_comp
        else:
            fb_c = cal_code_fb.get(mid)
            if fb_c is not None and coding_prior is not None:
                norm_coding[mid] = round(0.40 * fb_c + 0.60 * coding_prior, 1)
            else:
                norm_coding[mid] = fb_c if fb_c is not None else coding_prior

    norm_coding = align_dimension_spread(norm_coding)

    # 中文写作 (v2.2 专属算法：本土化语境加权 + 语言底座协同)
    # 75% LMArena 中文子榜 Elo + 15% 综合语言流畅度(Arena) + 10% 逻辑严密性(Reasoning)
    norm_chinese_v22: dict[str, float | None] = {}
    for m in meta_list:
        mid = m["id"]
        cn_base = norm_chinese.get(mid)
        if cn_base is None:
            norm_chinese_v22[mid] = None
            continue
        ar_v = norm_arena.get(mid)
        re_v = norm_reasoning.get(mid)
        norm_chinese_v22[mid] = combine_normalized_sources(
            [
                (cn_base, 0.75),
                (ar_v, 0.15),
                (re_v, 0.10),
            ],
            prior_score=None,
            single_source_shrinkage=0.0,
        )

    norm_chinese_v22 = align_dimension_spread(norm_chinese_v22)

    # 多模态视觉 (v2.2 专属算法：纯视觉门控 + 视觉理解与推理融合)
    # 仅保留原生多模态模型：78% LMArena Vision Elo + 12% 视觉逻辑推理 + 10% AA 智力底座
    norm_aa_final = align_dimension_spread(
        normalize_robust_hybrid(norm_aa_combined)
    )
    norm_multimodal_v22: dict[str, float | None] = {}
    for m in meta_list:
        mid = m["id"]
        mm_base = norm_multimodal.get(mid)
        if mm_base is None:
            norm_multimodal_v22[mid] = None
            continue
        re_v = norm_reasoning.get(mid)
        aa_v = norm_aa_final.get(mid)
        norm_multimodal_v22[mid] = combine_normalized_sources(
            [
                (mm_base, 0.78),
                (re_v, 0.12),
                (aa_v, 0.10),
            ],
            prior_score=None,
            single_source_shrinkage=0.0,
        )

    norm_multimodal_v22 = align_dimension_spread(norm_multimodal_v22)

    # 办公文档 (v2.6)：GDPval 绝对锚点标定 + 写作/推理/多模态语境补强
    # 缺失 GDPval 的模型不按 0 分结算，而是用「性能先验 × 中文写作」给出可解释估值，
    # 并在 benchmark_details 中标记 estimated，交由人工审核判断。
    cal_gdpval = calibrate_piecewise(raw_gdpval, GDPVAL_ANCHORS)
    norm_office: dict[str, float | None] = {}
    office_estimated: dict[str, bool] = {}
    for m in meta_list:
        mid = m["id"]
        gdp_c = cal_gdpval.get(mid)
        cn_v = norm_chinese_v22.get(mid)
        re_v = norm_reasoning.get(mid)
        mm_v = norm_multimodal_v22.get(mid)
        perf_v = model_prior.get(mid)
        if gdp_c is None:
            office_estimated[mid] = True
            if cn_v is not None or perf_v is not None:
                norm_office[mid] = combine_normalized_sources(
                    [(perf_v, 0.62), (cn_v, 0.38)],
                    prior_score=None,
                )
            else:
                norm_office[mid] = None
            continue
        office_estimated[mid] = False
        norm_office[mid] = combine_normalized_sources(
            [
                (gdp_c, OFFICE_WEIGHTS["gdpval"]),
                (cn_v, OFFICE_WEIGHTS["chinese"]),
                (re_v, OFFICE_WEIGHTS["reasoning"]),
                (mm_v, OFFICE_WEIGHTS["multimodal"]),
            ],
            prior_score=model_prior.get(mid),
            adaptive_shrinkage={1: 0.30, 2: 0.18, 3: 0.14, 4: 0.08},
        )

    norm_office = align_dimension_spread(norm_office)

    norm_by_dim = {
        "arena": norm_arena,
        "aa_intelligence": norm_aa_final,
        "reasoning": norm_reasoning,
        "coding": norm_coding,
        "chinese": norm_chinese_v22,
        "multimodal": norm_multimodal_v22,
        "office": norm_office,
    }

    # ------------------------------------------------------------------
    # 4. 分榜独立算法矩阵 (v2.5)
    #    所有总分榜集中声明：权重、几何短板约束、缺失覆盖收缩、先验来源、
    #    上限护栏与分布目标。审计时只需对照这张表，权重不再散落在循环里。
    # ------------------------------------------------------------------
    BOARD_MATRIX: dict[str, dict[str, Any]] = {
        # 选型版：硬核性能 62% + Arena 体感 18% + 中文 12% + 多模态 8%
        "public_overall": {
            "label": "综合战力（选型）",
            "components": [
                ("perf_index", 0.62),
                ("arena", 0.18),
                ("chinese", 0.12),
                ("multimodal", 0.08),
            ],
            "geo_guard": 0.12,
            "coverage_shrink": 0.45,
            "max_coverage_shrink": 0.18,
            "prior": "perf_index",
            "best_component_bonus": 1.8,
            # 纯文本模型缺失视觉维度，保留完整性折减（不做缺项重分配后的反超）
            "text_only_penalty": 1.2,
        },
        # 极客版：极客性能 80% + Arena 8% + 工程速度 8% + 长上下文 4%
        "dev_overall": {
            "label": "综合战力（极客）",
            "components": [
                ("dev_perf_index", 0.80),
                ("arena", 0.08),
                ("speed", 0.08),
                ("context", 0.04),
            ],
            "geo_guard": 0.10,
            "coverage_shrink": 0.35,
            "max_coverage_shrink": 0.14,
            "prior": "dev_perf_index",
            "best_component_bonus": 1.5,
        },
    }

    # 硬核性能指数：算术核 + 几何短板约束，防止偏科模型虚高
    PERF_MODELS: dict[str, dict[str, Any]] = {
        "public": {"label": "硬核性能指数", "weights": (0.40, 0.32, 0.28), "geo_guard": 0.15},
        "dev": {"label": "极客性能指数", "weights": (0.30, 0.34, 0.36), "geo_guard": 0.15},
    }

    # v2.5 API 性价比模型（先过“能力门槛”再谈便宜）
    VALUE_MODEL: dict[str, float] = {
        "gate": 48.0,          # 能力门槛：低于此线不再按低价加分
        "exponent": 1.85,      # 有效能力指数（>1 强化“单位价格买到的能力”）
        "log_offset": 1.15,    # 价格对数平滑项，避免免费模型除零
        "eng_base": 0.86,      # 工程加成基数
        "speed_bonus": 0.10,
        "context_bonus": 0.04,
        "price_input_weight": 0.75,  # 输入/输出价混合权重
    }

    # 分布目标（审核用）：中位数 / P90 / 最高分 / ≥90 款数
    AUDIT_TARGETS: dict[str, dict[str, Any]] = {
        "public_overall": {"label": "综合战力（选型）", "median": (56.0, 66.0), "p90": (72.0, 82.0), "max": (82.0, 89.0), "ge90": (0, 2)},
        "dev_overall": {"label": "综合战力（极客）", "median": (56.0, 66.0), "p90": (72.0, 82.0), "max": (82.0, 89.0), "ge90": (0, 2)},
        "performance_index": {"label": "硬核性能指数", "median": (54.0, 66.0), "p90": (74.0, 84.0), "max": (84.0, 92.0), "ge90": (0, 4)},
        "value_score": {"label": "API 性价比", "median": (46.0, 64.0), "p90": (70.0, 84.0), "max": (82.0, 92.0), "ge90": (0, 4)},
        "aa_intelligence": {"label": "AA 智力（标化）", "median": (54.0, 66.0), "p90": (74.0, 84.0), "max": (84.0, 92.0), "ge90": (0, 4)},
        "reasoning": {"label": "逻辑推理", "median": (56.0, 68.0), "p90": (74.0, 86.0), "max": (84.0, 92.0), "ge90": (0, 6)},
        "coding": {"label": "编程开发", "median": (56.0, 68.0), "p90": (74.0, 84.0), "max": (84.0, 92.0), "ge90": (0, 6)},
        "chinese": {"label": "中文写作", "median": (54.0, 68.0), "p90": (72.0, 84.0), "max": (80.0, 90.0), "ge90": (0, 4)},
        "multimodal": {"label": "多模态视觉", "median": (54.0, 68.0), "p90": (72.0, 84.0), "max": (82.0, 92.0), "ge90": (0, 6)},
        "office": {"label": "办公文档", "median": (52.0, 68.0), "p90": (72.0, 86.0), "max": (82.0, 92.0), "ge90": (0, 6)},
    }

    # 先预整理 dev_meta 以计算全榜工程速度分 S_speed
    resolved_dev_meta: dict[str, dict[str, Any]] = {}
    for m in meta_list:
        mid = m["id"]
        aliases = m.get("aliases") or {}
        dev_meta = dict(m.get("dev_meta", {}))

        # 1) OpenRouter 实时上下文与 API 价格
        or_info, or_matched = resolve_alias(or_data, aliases.get("openrouter"))
        if isinstance(or_info, dict):
            live_hits["openrouter"] += 1
            if or_info.get("context_window_k"):
                dev_meta["context_window_k"] = or_info["context_window_k"]
            or_pricing = or_info.get("pricing") or {}
            if or_pricing.get("input", 0) > 0 or or_pricing.get("output", 0) > 0:
                dev_meta["api_pricing_usd_per_1m"] = {
                    "input": round(float(or_pricing["input"]), 3),
                    "output": round(float(or_pricing["output"]), 3),
                }
            details_by_model[mid]["openrouter"] = {
                "origin": "live" if not args.offline_cache else "cache",
                "matched": or_matched,
            }

        # 2) AA 官方 API 遥测（若配置 AA_API_KEY，覆盖更精准的实时 TPS / TTFT）
        aa_telem, _ = resolve_alias(live_aa["telemetry"], aliases.get("aa") or aliases.get("arena"))
        if isinstance(aa_telem, dict):
            if aa_telem.get("speed_tps"):
                dev_meta["speed_tps"] = aa_telem["speed_tps"]
            if aa_telem.get("ttft_sec"):
                dev_meta["ttft_sec"] = aa_telem["ttft_sec"]
            if aa_telem.get("pricing") and not or_info:
                dev_meta["api_pricing_usd_per_1m"] = aa_telem["pricing"]

        tps = max(1.0, float(dev_meta.get("speed_tps") or 50.0))
        ttft = max(0.05, float(dev_meta.get("ttft_sec") or 0.8))
        raw_speed_index[mid] = 0.70 * math.log(tps + 1.0) - 0.30 * math.log(ttft + 0.2)
        resolved_dev_meta[mid] = dev_meta

    norm_speed = normalize_robust_hybrid(raw_speed_index)

    output_models: list[dict[str, Any]] = []
    raw_value_map: dict[str, float | None] = {}
    now_dt = datetime.now(timezone.utc)

    def compute_performance_index(
        aa_s: float | None,
        reas_s: float | None,
        code_s: float | None,
        weights: tuple[float, float, float],
        geo_guard: float = 0.15,
    ) -> float:
        """
        硬核性能指数 (Performance Index):
        加权算术核 + 几何均值短板约束（PERF_MODELS 声明的 geo_guard），
        防止偏科模型虚高，强化真正全能高战力旗舰的领先优势。
        """
        items = [
            (aa_s, weights[0]),
            (reas_s, weights[1]),
            (code_s, weights[2]),
        ]
        present = [(max(1.0, float(v)), w) for v, w in items if v is not None]
        if not present:
            return 0.0
        tw = sum(w for _, w in present)
        arith = sum(v * w for v, w in present) / tw
        geo = math.exp(sum(w * math.log(v) for v, w in present) / tw)
        return round(
            soft_top_cap(max(5.0, min(100.0, (1.0 - geo_guard) * arith + geo_guard * geo))),
            1,
        )

    board_inputs_by_model: dict[str, dict[str, float | None]] = {}
    board_gates_by_model: dict[str, set[str]] = {}

    for m in meta_list:
        mid = m["id"]
        sub = {d: norm_by_dim[d].get(mid) for d in dims}
        raw_sub = {d: raw_by_dim[d].get(mid) for d in dims}
        speed_s = norm_speed.get(mid) or 50.0

        dev_meta = resolved_dev_meta[mid]
        ctx_k = max(8.0, float(dev_meta.get("context_window_k") or 128.0))
        # 长上下文工程分（16K≈38分，128K≈68分，1M≈95分，2M≈100分）
        ctx_s = round(max(20.0, min(100.0, (math.log2(ctx_k) / math.log2(2048.0)) * 100.0)), 1)

        # 通用硬核性能指数（选型版综合战力主驱动：40% AA智力 + 32% 推理 + 28% 编程 + 几何短板约束）
        pub_perf = PERF_MODELS["public"]
        perf_index = compute_performance_index(
            sub.get("aa_intelligence"),
            sub.get("reasoning"),
            sub.get("coding"),
            pub_perf["weights"],
            float(pub_perf["geo_guard"]),
        )
        # 极客硬核性能指数（极客版综合战力主驱动：30% AA智力 + 34% 推理 + 36% 编程 + 几何短板约束）
        dev_perf = PERF_MODELS["dev"]
        dev_perf_index = compute_performance_index(
            sub.get("aa_intelligence"),
            sub.get("reasoning"),
            sub.get("coding"),
            dev_perf["weights"],
            float(dev_perf["geo_guard"]),
        )

        supports_mm = bool(m.get("supports_multimodal", True))
        board_values = {
            **sub,
            "perf_index": perf_index,
            "dev_perf_index": dev_perf_index,
            "speed": speed_s,
            "context": ctx_s,
        }

        # 纯文本模型不参与多模态覆盖度惩罚，但保留完整性折减
        pub_gated: set[str] = set() if supports_mm else {"multimodal"}

        board_inputs_by_model[mid] = {
            k: v for k, v in board_values.items() if v is not None
        }
        board_gates_by_model[mid] = pub_gated

        pub_spec = BOARD_MATRIX["public_overall"]
        pub_score, pub_missing = compose_board(
            [(k, board_values.get(k), w) for k, w in pub_spec["components"]],
            prior_score=board_values.get(pub_spec["prior"]),
            geo_guard=float(pub_spec["geo_guard"]),
            coverage_shrink=float(pub_spec["coverage_shrink"]),
            gated=pub_gated,
            max_coverage_shrink=float(pub_spec["max_coverage_shrink"]),
            best_component_bonus=float(pub_spec["best_component_bonus"]) if pub_spec.get("best_component_bonus") else None,
        )
        if pub_score is None:
            pub_score = round(perf_index, 1)
        # 纯文本模型因缺失视觉多模态能力，在综合战力上保留轻微完整性折减，
        # 避免因缺项重分配反超全能多模态旗舰
        text_penalty = float(pub_spec.get("text_only_penalty", 0.0))
        if not supports_mm and pub_score > 10.0 and text_penalty > 0:
            pub_score = round(pub_score - text_penalty, 1)

        dev_spec = BOARD_MATRIX["dev_overall"]
        dev_score, dev_missing = compose_board(
            [(k, board_values.get(k), w) for k, w in dev_spec["components"]],
            prior_score=board_values.get(dev_spec["prior"]),
            geo_guard=float(dev_spec["geo_guard"]),
            coverage_shrink=float(dev_spec["coverage_shrink"]),
            max_coverage_shrink=float(dev_spec["max_coverage_shrink"]),
            best_component_bonus=float(dev_spec["best_component_bonus"]) if dev_spec.get("best_component_bonus") else None,
        )
        if dev_score is None:
            dev_score = round(dev_perf_index, 1)

        # AA 综合榜严格只使用 Artificial Analysis 原始 Intelligence Index 分数与官方排行
        aa_pure_score = raw_aa_idx.get(mid)

        pricing = dev_meta.get("api_pricing_usd_per_1m", {"input": 0.0, "output": 0.0})
        p_in_w = float(VALUE_MODEL.get("price_input_weight", 0.75))
        p_blend = p_in_w * float(pricing.get("input", 0.0)) + (1.0 - p_in_w) * float(
            pricing.get("output", 0.0)
        )
        dev_meta["blended_price_usd_per_1m"] = round(p_blend, 3)

        # v2.5 API 性价比（VALUE_MODEL 声明）：先过“能力门槛”再谈便宜。
        # 性能低于门槛的廉价模型不再靠低价霸榜；指数强化“单位价格买到的有效能力”，
        # 工程速度/上下文保留小额加成。
        if perf_index > 0:
            quality_gate = max(perf_index - VALUE_MODEL["gate"], 1.0)
            eng_mult = (
                VALUE_MODEL["eng_base"]
                + VALUE_MODEL["speed_bonus"] * (speed_s / 100.0)
                + VALUE_MODEL["context_bonus"] * (ctx_s / 100.0)
            )
            raw_value_map[mid] = (
                (quality_gate ** VALUE_MODEL["exponent"])
                / math.log(p_blend + VALUE_MODEL["log_offset"])
            ) * eng_mult
        else:
            raw_value_map[mid] = None

        rel_dt = datetime.strptime(m["release_date"], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        is_archived = bool(m.get("archived", False)) or (now_dt - rel_dt).days > 365

        # 组装 Hugging Face & 魔搭社区 (ModelScope) 模型权重资源库元数据
        hub_cfg = m.get("hub_repos") or {}
        hub_resources: dict[str, Any] = {}
        hf_repo = hub_cfg.get("huggingface")
        ms_repo = hub_cfg.get("modelscope")

        if hf_repo:
            hf_entry = hf_data.get(hf_repo)
            if hf_entry:
                hub_resources["huggingface"] = {
                    **hf_entry,
                    "origin": "live" if not args.offline_cache and source_status.get("huggingface", {}).get("status") == "ok" else "cache",
                }
                live_hits["huggingface"] += 1
            else:
                hub_resources["huggingface"] = {
                    "repo_id": hf_repo,
                    "url": f"https://huggingface.co/{hf_repo}",
                    "downloads_30d": 0,
                    "likes": 0,
                    "gated": False,
                    "download_cmd": f"huggingface-cli download {hf_repo}",
                    "origin": "static",
                }

        if ms_repo:
            ms_entry = ms_data.get(ms_repo)
            if ms_entry:
                hub_resources["modelscope"] = {
                    **ms_entry,
                    "origin": "live" if not args.offline_cache and source_status.get("modelscope", {}).get("status") == "ok" else "cache",
                }
                live_hits["modelscope"] += 1
            else:
                hub_resources["modelscope"] = {
                    "repo_id": ms_repo,
                    "url": f"https://modelscope.cn/models/{ms_repo}",
                    "downloads": 0,
                    "stars": 0,
                    "download_cmd": f"modelscope download --model {ms_repo}",
                    "origin": "static",
                }

        output_models.append(
            {
                "id": mid,
                "name": m["name"],
                "provider": m["provider"],
                "region": resolve_region(m),
                "release_date": m["release_date"],
                "is_archived": is_archived,
                "tier_column": m["tier_column"],
                "scores": {
                    "public_overall": pub_score,
                    "dev_overall": dev_score,
                    "performance_index": perf_index,
                    "aa_overall": aa_pure_score if aa_pure_score is not None else 0.0,
                    "aa_official_rank": aa_official_rank_map.get(mid),
                    "value_score": 0.0,
                    "speed_score": speed_s,
                    "sub_scores": sub,
                    "raw_benchmarks": raw_sub,
                    "benchmark_details": details_by_model[mid],
                    "is_preliminary": bool(pub_missing or dev_missing),
                },
                "consumer_meta": m.get("consumer_meta", {}),
                "dev_meta": dev_meta,
                "local_deploy": m.get("local_deploy", {}),
                "hub_resources": hub_resources,
                "badges": m.get("badges", []),
            }
        )

    # 5. 对性价比分执行鲁棒混合归一化
    norm_value = align_dimension_spread(normalize_robust_hybrid(raw_value_map))
    for obj in output_models:
        obj["scores"]["value_score"] = norm_value.get(obj["id"]) or 0.0

    output_models.sort(key=lambda x: x["scores"]["public_overall"], reverse=True)

    def _dist_line(label: str, values: list[float | None]) -> str:
        arr = np.array([float(v) for v in values if v is not None], dtype=float)
        if arr.size == 0:
            return f"| {label} | - | - | - | - | - |"
        q25, med, q75 = (float(x) for x in np.percentile(arr, [25, 50, 75]))
        p90 = float(np.percentile(arr, 90))
        return (
            f"| {label} | {med:.1f} | {q75 - q25:.1f} | {p90:.1f} | "
            f"{arr.max():.1f} | {int((arr >= 90).sum())} |"
        )

    def _col(path: list[str]) -> list[float | None]:
        out: list[float | None] = []
        for obj in output_models:
            node: Any = obj
            for key in path:
                node = (node or {}).get(key) if isinstance(node, dict) else None
            out.append(node if isinstance(node, (int, float)) else None)
        return out

    # 5b. 算法审核：分布基线 + 权重扰动稳健性
    def _dist_stats(values: list[float | None]) -> dict[str, float] | None:
        arr = np.array([float(v) for v in values if v is not None], dtype=float)
        if arr.size == 0:
            return None
        q25, med, q75 = (float(x) for x in np.percentile(arr, [25, 50, 75]))
        p90 = float(np.percentile(arr, 90))
        return {
            "median": med,
            "iqr": q75 - q25,
            "p90": p90,
            "max": float(arr.max()),
            "ge90": float((arr >= 90).sum()),
        }

    def audit_line(key: str, stats: dict[str, float]) -> tuple[str, bool]:
        target = AUDIT_TARGETS[key]
        ok = True
        notes: list[str] = []
        for name, field in (("中位数", "median"), ("P90", "p90"), ("最高", "max")):
            lo, hi = target[field]
            if not (lo <= stats[field] <= hi):
                ok = False
                notes.append(f"{name} {stats[field]:.1f} 越界 [{lo:.0f},{hi:.0f}]")
        ge90_lo, ge90_hi = target["ge90"]
        if not (ge90_lo <= int(stats["ge90"]) <= ge90_hi):
            ok = False
            notes.append(f"≥90 共 {int(stats['ge90'])} 款 越界 [{ge90_lo},{ge90_hi}]")
        return ("✅" if ok else "⚠️") + (" " + "；".join(notes) if notes else " 全部达标"), ok

    audit_rows: list[str] = []
    audit_passed = True
    for key, target in AUDIT_TARGETS.items():
        stats = _dist_stats(_col(["scores", key] if key in ("public_overall", "dev_overall", "performance_index", "value_score") else ["scores", "sub_scores", key]))
        if stats is None:
            continue
        status, ok = audit_line(key, stats)
        audit_passed = audit_passed and ok
        audit_rows.append(
            f"| {target['label']} | {stats['median']:.1f} | {stats['iqr']:.1f} | "
            f"{stats['p90']:.1f} | {stats['max']:.1f} | {int(stats['ge90'])} | {status} |"
        )

    # 权重扰动稳健性：每个分量权重 ±10% 后重算，统计 Top10 重合度
    def sensitivity_for(board_key: str) -> tuple[float, list[str]]:
        spec = BOARD_MATRIX[board_key]
        comp_keys = [k for k, _ in spec["components"]]
        prior_key = spec["prior"]
        name_by_id = {o["id"]: o["name"] for o in output_models}

        def score_all(weight_mult: dict[str, float]) -> list[tuple[str, float]]:
            out: list[tuple[str, float]] = []
            for o in output_models:
                mid_ = o["id"]
                vals = board_inputs_by_model.get(mid_, {})
                gates = (
                    board_gates_by_model.get(mid_, set())
                    if board_key == "public_overall"
                    else set()
                )
                comps = [
                    (k, vals.get(k), w * weight_mult.get(k, 1.0))
                    for k, w in spec["components"]
                ]
                s, _ = compose_board(
                    comps,
                    prior_score=vals.get(prior_key),
                    geo_guard=float(spec["geo_guard"]),
                    coverage_shrink=float(spec["coverage_shrink"]),
                    gated=gates,
                    max_coverage_shrink=float(spec["max_coverage_shrink"]),
                    best_component_bonus=(
                        float(spec["best_component_bonus"])
                        if spec.get("best_component_bonus")
                        else None
                    ),
                )
                if s is None:
                    s = vals.get(prior_key) or 0.0
                out.append((mid_, s))
            out.sort(key=lambda t: t[1], reverse=True)
            return out

        base_ranked = score_all({})
        base_rank = {mid_: i for i, (mid_, _) in enumerate(base_ranked)}
        base_top = {mid_ for mid_, _ in base_ranked[:10]}
        worst_overlap = 1.0
        movers: dict[str, tuple[int, int]] = {}
        for k in comp_keys:
            for mult in (0.9, 1.1):
                ranked = score_all({k: mult})
                top = {mid_ for mid_, _ in ranked[:10]}
                worst_overlap = min(worst_overlap, len(top & base_top) / 10.0)
                new_rank = {mid_: i for i, (mid_, _) in enumerate(ranked)}
                for mid_ in base_rank:
                    b, nr = base_rank[mid_], new_rank.get(mid_, 99)
                    if abs(nr - b) >= 2:
                        label = name_by_id[mid_]
                        prev = movers.get(label)
                        if prev is None or abs(nr - b) > abs(prev[1] - prev[0]):
                            movers[label] = (b, nr)
        top_movers = sorted(movers.items(), key=lambda kv: -abs(kv[1][1] - kv[1][0]))[:5]
        return worst_overlap, [f"{n}({b + 1}→{nr + 1})" for n, (b, nr) in top_movers]

    sensitivity_rows: list[str] = []
    for board_key in ("public_overall", "dev_overall"):
        overlap, movers = sensitivity_for(board_key)
        label = BOARD_MATRIX[board_key]["label"]
        flag = "✅" if overlap >= 0.9 else ("⚠️" if overlap >= 0.8 else "🚨")
        sensitivity_rows.append(
            f"| {label} | {overlap * 100:.0f}% | {'、'.join(movers) if movers else 'Top10 无位移'} | {flag} |"
        )
        if overlap < 0.9:
            audit_passed = False

    # 6. 写出 models.json（data/ 与 public/data/）、缓存与同步报告
    payload = {
        "schema_version": "2.6.0",
        "updated_at": now_dt.strftime("%Y-%m-%d %H:%M UTC"),
        "updated_date": now_dt.strftime("%Y-%m-%d"),
        "model_count": len(output_models),
        "sync_mode": "offline_cache" if args.offline_cache else "live",
        "scoring_version": "v2.6-office-gdpval-c",
        "audit_passed": audit_passed,
        "sources": source_status,
        "live_hits": live_hits,
        "models": output_models,
    }

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    os.makedirs(os.path.dirname(PUBLIC_OUTPUT_PATH), exist_ok=True)
    for target in (OUTPUT_PATH, PUBLIC_OUTPUT_PATH):
        with open(target, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)

    if not args.offline_cache:
        with open(CACHE_PATH, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "openrouter": or_data,
                    "benchmarks": updated_cache_benchmarks,
                    "hubs": {"huggingface": hf_data, "modelscope": ms_data},
                },
                f,
                ensure_ascii=False,
                indent=2,
            )

    # 7. 新模型雷达与同步报告
    known_or_aliases: set[str] = set()
    for m in meta_list:
        spec = (m.get("aliases") or {}).get("openrouter")
        if isinstance(spec, str):
            known_or_aliases.add(normalize_key(spec))
        elif isinstance(spec, list):
            for s in spec:
                known_or_aliases.add(normalize_key(s))

    radar_md = generate_new_models_radar(raw_or_items, known_or_aliases)
    with open(RADAR_PATH, "w", encoding="utf-8") as f:
        f.write(radar_md + "\n")

    total_n = len(output_models)
    _aa_conflict_rows: list[str] = []
    if aa_conflicts:
        _aa_conflict_rows = [
            "",
            "### AA 来源冲突拦截（OpenRouter 值偏离既有值 > 10 分，已保留既有值）",
            "",
            "| 模型键 | 既有值 | OpenRouter 值 | 偏离 |",
            "| --- | --- | --- | --- |",
        ] + [
            f"| `{c['key']}` | {c['baseline']} | {c['openrouter']} | {c['delta']:+.1f} |"
            for c in aa_conflicts
        ]
    _reasoning_counts = {
        origin: sum(1 for v in reasoning_origin.values() if v == origin)
        for origin in ("live", "cache", "aa_math_capped")
    }
    _reasoning_origin_rows = [
        "",
        "### 推理回退口径（LiveBench live > 缓存 > AA Math 融合值兜底）",
        "",
        f"- LiveBench 实测：`{_reasoning_counts['live']}` 款；缓存上次 LiveBench：`{_reasoning_counts['cache']}` 款；"
        f"AA Math 融合值兜底（标定值封顶 {AA_MATH_REASONING_CAP:.0f} 分）：`{_reasoning_counts['aa_math_capped']}` 款。",
    ]
    if _reasoning_counts["aa_math_capped"]:
        _capped_ids = [mid for mid, v in reasoning_origin.items() if v == "aa_math_capped"]
        _reasoning_origin_rows.append(
            f"- 兜底模型：`{'`、`'.join(_capped_ids)}`。"
        )
    report_lines = [
        f"- **同步时间**: `{payload['updated_at']}` (`{payload['sync_mode']}` · `{payload['scoring_version']}`)",
        f"- **在榜模型**: `{total_n}` 款（归档 `{sum(1 for x in output_models if x['is_archived'])}` 款，初评 `{sum(1 for x in output_models if x['scores']['is_preliminary'])}` 款）",
        "",
        "| 数据源 | 状态 | 命中模型数 |",
        "| --- | --- | --- |",
        f"| Artificial Analysis (AA) | `{source_status.get('aa', {}).get('status', 'skipped')}` ({source_status.get('aa', {}).get('mode', '-')}) | {live_hits['aa']}/{total_n} |",
        f"| OpenRouter × AA 实时指数 | `{source_status.get('openrouter_aa', {}).get('status', 'skipped')}` | {source_status.get('openrouter_aa', {}).get('records', 0)} 个分档 |",
        f"| OpenRouter API | `{source_status.get('openrouter', {}).get('status', 'skipped')}` | {live_hits['openrouter']}/{total_n} |",
        f"| LMArena (综合 / 中文 / 视觉) | `{source_status.get('lmarena', {}).get('status', 'skipped')}` | {live_hits['arena']} / {live_hits['arena_chinese']} / {live_hits['arena_vision']} |",
        f"| LiveBench (推理 + 数学) | `{source_status.get('livebench', {}).get('status', 'skipped')}` | {live_hits['livebench']}/{total_n} |",
        f"| SWE-bench Verified | `{source_status.get('swebench', {}).get('status', 'skipped')}` | {live_hits['swebench']}/{total_n} |",
        f"| LiveCodeBench (Generation) | `{source_status.get('livecodebench', {}).get('status', 'skipped')}` | {live_hits['livecodebench']}/{total_n} |",
        f"| Hugging Face Hub | `{source_status.get('huggingface', {}).get('status', 'skipped')}` | {live_hits['huggingface']}/{len(hf_repo_list)} (开源) |",
        f"| 魔搭社区 (ModelScope) | `{source_status.get('modelscope', {}).get('status', 'skipped')}` | {live_hits['modelscope']}/{len(ms_repo_list)} (开源) |",
        "",
        "| 榜单 / 维度 | 中位数 | IQR | P90 | 最高 | ≥90 款数 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]

    report_lines += [
        _dist_line("综合战力（选型）", _col(["scores", "public_overall"])),
        _dist_line("综合战力（极客）", _col(["scores", "dev_overall"])),
        _dist_line("硬核性能指数", _col(["scores", "performance_index"])),
        _dist_line("AA 智力（标化）", _col(["scores", "sub_scores", "aa_intelligence"])),
        _dist_line("逻辑推理", _col(["scores", "sub_scores", "reasoning"])),
        _dist_line("编程开发", _col(["scores", "sub_scores", "coding"])),
        _dist_line("中文写作", _col(["scores", "sub_scores", "chinese"])),
        _dist_line("多模态视觉", _col(["scores", "sub_scores", "multimodal"])),
        _dist_line("办公文档", _col(["scores", "sub_scores", "office"])),
        _dist_line("API 性价比", _col(["scores", "value_score"])),
        "",
        "### 算法基线审核（对照 docs/评分基线与审核流程.md）",
        "",
        f"**结论**: {'✅ 全部达标' if audit_passed else '⚠️ 存在越界指标，需人工复核'}",
        "",
        "| 榜 / 维度 | 中位数 | IQR | P90 | 最高 | ≥90 | 判定 |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ] + audit_rows + _aa_conflict_rows + _reasoning_origin_rows + [
        "",
        "### 权重扰动稳健性（各分量权重 ±10%）",
        "",
        "| 榜 | Top10 最小重合 | 排名位移 ≥2 位的模型 | 判定 |",
        "| --- | --- | --- | --- |",
    ] + sensitivity_rows + [
        "",
        "### 当前 Top 5（选型综合战力）",
        "",
        "| # | 模型 | 分数 | AA 智力 | 推理 | 编程 | Arena |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ] + [
        f"| {i + 1} | {o['name']} | {o['scores']['public_overall']:.1f} | "
        f"{(o['scores']['sub_scores'].get('aa_intelligence') or 0):.0f} | "
        f"{(o['scores']['sub_scores'].get('reasoning') or 0):.0f} | "
        f"{(o['scores']['sub_scores'].get('coding') or 0):.0f} | "
        f"{(o['scores']['sub_scores'].get('arena') or 0):.0f} |"
        for i, o in enumerate(output_models[:5])
    ]
    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(report_lines) + "\n")

    print(
        f"[OK] 成功生成 {OUTPUT_PATH} 与 {PUBLIC_OUTPUT_PATH}"
        f"（{payload['scoring_version']} 共 {total_n} 个模型，审核 {'通过' if audit_passed else '有越界'}）。\n"
        f"     实时命中统计: AA={live_hits['aa']}, OpenRouter={live_hits['openrouter']}, "
        f"LMArena={live_hits['arena']} (中文={live_hits['arena_chinese']}, 视觉={live_hits['arena_vision']}), "
        f"LiveBench={live_hits['livebench']}, SWE-bench={live_hits['swebench']}, "
        f"LiveCodeBench={live_hits['livecodebench']}, HF={live_hits['huggingface']}, 魔搭={live_hits['modelscope']}。"
    )
    for row in audit_rows:
        if "⚠️" in row:
            print(f"[AUDIT] {row}")
    print(
        "[INFO] 推理回退口径: "
        f"live={sum(1 for v in reasoning_origin.values() if v == 'live')}, "
        f"cache={sum(1 for v in reasoning_origin.values() if v == 'cache')}, "
        f"aa_math_capped={sum(1 for v in reasoning_origin.values() if v == 'aa_math_capped')}。"
        f"AA 冲突拦截 {len(aa_conflicts)} 款。"
    )


if __name__ == "__main__":
    main()

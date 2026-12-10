#!/usr/bin/env python3
"""
Command Code 模型榜单数据源 (office / 办公文档维度)

Command Code (commandcode.ai) 是终端 coding agent，其模型详情页公开三项基准：
  - Intelligence index : 综合智力指数（models.dev 目录口径，0–100）
  - Terminal-Bench 4.1 : 终端自治解决率（%）
  - GDPval             : 经济学价值知识工作任务的相对评分（Elo 型，
                         OpenAI GDPval 口径，人类专家 ≈ 1450）

其中 GDPval 衡量「写报告、做分析、产出可交付文档」的真实办公能力，
是本项目「办公文档」维度的主信号；Intelligence index 仅作交叉核对，
不参与打分（避免与 AA Intelligence Index 重复计量）。

页面为服务端渲染 HTML，按固定的 aria 描述 + tabular-nums 结构解析；
单模型失败只跳过该模型，不影响其余来源。
"""

from __future__ import annotations

import re
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

BASE_URL = "https://commandcode.ai/models/"
USER_AGENT = "Mozilla/5.0 (compatible; LLMLadder2026/1.0; +https://github.com/)"
TIMEOUT = 25
MAX_WORKERS = 4


def _get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
        return resp.read().decode("utf-8", errors="replace")


def parse_model_page(html: str) -> dict[str, Any]:
    """从 Command Code 模型详情页提取 GDPval / Intelligence index / Terminal-Bench。"""
    out: dict[str, Any] = {}

    # GDPval：段落标题后第一个 tabular-nums 数字即评分，随后是「#N of M scored」
    gdp = re.search(r"GDPval.{0,900}?tabular-nums\">(\d{3,4})</div>", html, re.S)
    if gdp:
        out["gdpval"] = int(gdp.group(1))
        rank = re.search(r"GDPval.{0,1600}?#(\d+)</b> <!-- -->of (\d+) scored", html, re.S)
        if rank:
            out["gdpval_rank"] = int(rank.group(1))
            out["gdpval_scored"] = int(rank.group(2))

    idx = re.search(r"Intelligence index.{0,1800}?tabular-nums\">([\d.]+)", html, re.S)
    if idx:
        out["intelligence_index"] = float(idx.group(1))

    tb = re.search(r"Terminal-Bench 4\.1.{0,1400}?tabular-nums\">([\d.]+)", html, re.S)
    if tb:
        out["terminal_bench"] = float(tb.group(1))

    return out


def fetch_commandcode(
    cc_slugs: dict[str, str],
) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    """
    按 {模型 id: commandcode 页面 slug} 抓取模型详情页。

    返回 (结果, 状态)。结果按模型 id 存放解析出的基准分。
    """
    if not cc_slugs:
        return {}, {"status": "skipped", "reason": "no model mapped", "records": 0}

    results: dict[str, dict[str, Any]] = {}
    failed: list[str] = []

    def _worker(item: tuple[str, str]) -> tuple[str, dict[str, Any] | None]:
        mid, slug = item
        try:
            html = _get(f"{BASE_URL}{slug}")
            parsed = parse_model_page(html)
            if not parsed:
                html = _get(BASE_URL + slug)
                parsed = parse_model_page(html)
            return mid, parsed or None
        except (urllib.error.URLError, TimeoutError, OSError, ValueError):
            return mid, None

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = {pool.submit(_worker, kv): kv[0] for kv in cc_slugs.items()}
        for fut in as_completed(futures):
            mid, parsed = fut.result()
            if parsed:
                results[mid] = parsed
            else:
                failed.append(mid)

    if not results:
        return {}, {
            "status": "fallback_cache",
            "error": f"全部 {len(cc_slugs)} 个页面抓取失败",
            "records": 0,
        }

    return results, {
        "status": "ok",
        "records": len(results),
        "requested": len(cc_slugs),
        "gdpval": sum(1 for r in results.values() if "gdpval" in r),
        "failed": failed[:8],
    }
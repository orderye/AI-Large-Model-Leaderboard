#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate SEO / AI-search assets from public/data/models.json.

Outputs (into public/):
  - og-image.png          Open Graph / Twitter share image (1200x630)
  - sitemap.xml           Search-engine sitemap (views, dimensions, model details)
  - llms.txt              Machine-readable summary for AI assistants
  - leaderboard-data.json Compact structured dataset for crawlers / AI search

Run after every data sync:  npm run seo:data
Canonical base URL must match index.html (canonical / hreflang / JSON-LD).
"""
import glob
import json
import os
from urllib.parse import quote
from xml.sax.saxutils import escape

BASE = "https://orderye.github.io/AI-Large-Model-Leaderboard/"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_PATH = os.path.join(ROOT, "public", "data", "models.json")
PUBLIC = os.path.join(ROOT, "public")

DIMENSIONS = [
    "overall",
    "aa_intelligence",
    "coding",
    "reasoning",
    "chinese",
    "multimodal",
    "office",
    "value",
]

COLUMN_LABEL = {
    "overseas_closed": "海外闭源",
    "domestic_closed": "国内闭源",
    "open_source": "开源旗舰",
    "edge_local": "端侧/轻量",
}
REGION_LABEL = {"US": "美国", "CN": "中国"}


def fmt(x):
    return f"{x:.1f}" if isinstance(x, (int, float)) and x is not None else "—"


def load_dataset():
    with open(DATA_PATH, encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------- og-image
def _find_cjk_font(size):
    from PIL import ImageFont

    candidates = sorted(
        glob.glob(
            "/System/Library/AssetsV2/com_apple_MobileAsset_Font8/*/AssetData/PingFang.ttc"
        )
    )
    candidates += [
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size, index=3 if "PingFang" in path else 0)
        except Exception:
            continue
    return ImageFont.load_default()


def gen_og_image(dataset):
    from PIL import Image, ImageDraw

    models = [m for m in dataset["models"] if not m.get("is_archived")]
    top = sorted(models, key=lambda x: x["scores"]["public_overall"], reverse=True)[:5]

    img = Image.new("RGB", (1200, 630), (7, 9, 16))
    dr = ImageDraw.Draw(img)
    f_badge = _find_cjk_font(20)
    f_title = _find_cjk_font(64)
    f_sub = _find_cjk_font(27)
    f_src = _find_cjk_font(22)
    f_name = _find_cjk_font(30)
    f_foot = _find_cjk_font(20)

    badge_text = "LLM LADDER 2026"
    dr.rounded_rectangle(
        [64, 48, 64 + dr.textlength(badge_text, font=f_badge) + 36, 84],
        10,
        fill=(49, 46, 129),
    )
    dr.text((82, 54), badge_text, font=f_badge, fill=(199, 210, 254))
    dr.text((64, 104), "AI 大模型天梯榜", font=f_title, fill=(241, 245, 249))
    dr.text(
        (64, 190),
        f"LLM Leaderboard 2026 · {dataset['model_count']} 款模型 · 八个维度 · 双视角总分",
        font=f_sub,
        fill=(148, 163, 184),
    )
    dr.text(
        (64, 232),
        "8 个公开数据源归一化至同一标尺 · Artificial Analysis / LMArena / LiveBench / SWE-bench",
        font=f_src,
        fill=(100, 116, 139),
    )

    y = 288
    for m in top:
        s = m["scores"]["public_overall"]
        bw = int(720 * s / 90)
        dr.rounded_rectangle([64, y, 64 + bw, y + 40], 8, fill=(67, 56, 202))
        dr.text((80, y + 5), f"{m['name']} · {m['provider']}", font=f_name, fill=(255, 255, 255))
        sc = f"{s:.1f}"
        dr.text((64 + bw - 16 - dr.textlength(sc, font=f_name), y + 5), sc, font=f_name, fill=(255, 255, 255))
        y += 56

    dr.text(
        (64, 580),
        f"综合战力（选型版）前五 · 数据同步于 {dataset['updated_date']} · "
        "orderye.github.io/AI-Large-Model-Leaderboard",
        font=f_foot,
        fill=(100, 116, 139),
    )
    path = os.path.join(PUBLIC, "og-image.png")
    img.save(path)
    return path


# ---------------------------------------------------------------- sitemap
def gen_sitemap(dataset):
    lastmod = dataset["updated_date"]
    urls = []

    def add(loc, changefreq, priority):
        urls.append((loc, lastmod, changefreq, priority))

    add(BASE, "daily", "1.0")
    for v in ("ranking", "us_ranking", "cn_ranking"):
        add(f"{BASE}?view={v}", "daily", "0.9")
    for dim in DIMENSIONS:
        add(f"{BASE}?dimension={dim}", "weekly", "0.8")
    for dim in DIMENSIONS:
        add(f"{BASE}?dimension={dim}&mode=dev", "weekly", "0.7")
    add(f"{BASE}?view=ranking&mode=dev", "weekly", "0.7")
    add(f"{BASE}data/models.json", "weekly", "0.5")
    add(f"{BASE}llms.txt", "weekly", "0.4")
    for m in dataset["models"]:
        if not m.get("is_archived"):
            add(f"{BASE}?model={quote(m['id'])}", "weekly", "0.6")

    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for loc, lm, cf, pr in urls:
        lines += [
            "  <url>",
            f"    <loc>{escape(loc)}</loc>",
            f"    <lastmod>{lm}</lastmod>",
            f"    <changefreq>{cf}</changefreq>",
            f"    <priority>{pr}</priority>",
            "  </url>",
        ]
    lines.append("</urlset>")
    path = os.path.join(PUBLIC, "sitemap.xml")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    return path, len(urls)


# ---------------------------------------------------------------- llms.txt
def gen_llms_txt(dataset):
    models = dataset["models"]
    active = [m for m in models if not m.get("is_archived")]
    top_consumer = sorted(active, key=lambda x: x["scores"]["public_overall"], reverse=True)[:10]
    top_dev = sorted(active, key=lambda x: x["scores"]["dev_overall"], reverse=True)[:10]
    top_aa = sorted(
        active,
        key=lambda x: (
            (x["scores"].get("raw_benchmarks") or {}).get("aa_intelligence")
            or x["scores"].get("aa_overall")
            or 0
        ),
        reverse=True,
    )[:10]

    L = []
    L.append("# AI 大模型天梯榜 · LLM Leaderboard 2026")
    L.append("")
    L.append(
        f"> 把 8 个公开基准归一化到同一把尺子的 AI 大模型排行榜：{dataset.get('model_count')} 款模型"
        f"（{len(active)} 款活跃 + {len(models) - len(active)} 款历史归档），"
        "7 个评测维度，双视角总分。归一化原则：分数即分位，60 分 = 数据源中位数，84 分 = 前 5%；头部软顶压缩防虚高。"
    )
    L.append("")
    L.append("## 关键信息")
    L.append("")
    L.append(f"- 规范地址：{BASE}")
    L.append(
        f"- 数据版本：scoring_version = {dataset.get('scoring_version')}，"
        f"数据同步于 {dataset.get('updated_date')}（updated_at: {dataset.get('updated_at')}）"
    )
    L.append(
        f"- 在榜模型：{dataset.get('model_count')} 款，其中活跃 {len(active)} 款、"
        f"历史归档 {len(models) - len(active)} 款"
    )
    L.append(
        f"- 完整结构化数据：{BASE}data/models.json（JSON，含每款模型的七维分、原始基准、价格、上下文、速度与本地部署信息）；"
        f"精简结构化副本：{BASE}leaderboard-data.json"
    )
    L.append("")
    L.append("## 榜单结构")
    L.append("")
    L.append(
        "- 四列天梯（海外闭源 / 国内闭源 / 开源旗舰 / 端侧轻量）× 8 个维度：综合战力、AA 智力榜、编程开发、"
        "逻辑推理、中文写作、多模态视觉、办公文档、API 性价比；选型版与极客版双视角。"
    )
    L.append("- 另有 AA 综合榜、美国榜、中国榜三个排行视图。")
    L.append(
        "- URL 参数：?view=ladder|ranking|us_ranking|cn_ranking、"
        "?dimension=overall|aa_intelligence|coding|reasoning|chinese|multimodal|office|value、"
        "?mode=consumer|dev、?model=<id>、?q=<搜索词>、?vram=<GB>、?archived=1、?lang=en（英文标题与描述）。"
    )
    L.append("")
    L.append("## 数据源")
    L.append("")
    L.append("| 数据源 | 指标 | 进入维度 |")
    L.append("| --- | --- | --- |")
    L.append("| Artificial Analysis | Intelligence Index、GPQA、MMLU-Pro、HLE、AIME、MATH-500、Coding Index、SciCode | AA 智力 / 推理 / 编程 |")
    L.append("| LMArena | Text Elo、中文子榜 Elo、Vision Elo | 综合战力 / 中文 / 多模态 |")
    L.append("| LiveBench | Reasoning、Math、Coding | 推理 / 编程 |")
    L.append("| SWE-bench Verified | 单次尝试解决率（Attempts=1） | 编程（38%） |")
    L.append("| LiveCodeBench | 全题库平均 pass@1 | 编程（24%） |")
    L.append("| Command Code | GDPval（人类专家 ≈1450）、Terminal-Bench | 办公文档 |")
    L.append("| OpenRouter | 输入/输出价、上下文窗口 | 性价比 / 极客上下文 |")
    L.append("| Hugging Face / 魔搭 | 下载量、Likes/Stars | 展示，不参与打分 |")
    L.append("")
    L.append("## 归一化方法")
    L.append("")
    L.append(
        "三通道锚定：L 通道（绝对标度）+ Z 通道（中心 S 曲线 tanh）+ Q 通道（分位锚定），凸组合保序；"
        "软顶压缩使单源最高 88 分，头部不再靠拉伸冲榜。几何均值约束防偏科，缺项按覆盖度向先验收缩，"
        "最强单项护栏防止凭空拔高。完整方法见仓库 README 与「评分基线与审核流程」文档。"
    )
    L.append("")
    L.append("## 综合战力（选型版）Top 10")
    L.append("")
    L.append("| 排名 | 模型 | 厂商 | 阵营 | 地区 | 选型总分 | 极客总分 | 性能指数 | AA智力 | 推理 | 编程 | 中文 | 多模态 | 办公 | 性价比 |")
    L.append("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
    for i, m in enumerate(top_consumer, 1):
        s = m["scores"]
        ss = s.get("sub_scores", {})
        L.append(
            f"| {i} | {m['name']} | {m['provider']} | {COLUMN_LABEL.get(m['tier_column'], m['tier_column'])} | "
            f"{REGION_LABEL.get(m.get('region'), '其他地区')} | {fmt(s.get('public_overall'))} | {fmt(s.get('dev_overall'))} | "
            f"{fmt(s.get('performance_index'))} | {fmt(ss.get('aa_intelligence'))} | {fmt(ss.get('reasoning'))} | "
            f"{fmt(ss.get('coding'))} | {fmt(ss.get('chinese'))} | {fmt(ss.get('multimodal'))} | "
            f"{fmt(ss.get('office'))} | {fmt(s.get('value_score'))} |"
        )
    L.append("")
    L.append("## 综合战力（极客版）Top 10")
    L.append("")
    L.append("| 排名 | 模型 | 厂商 | 极客总分 | 选型总分 |")
    L.append("| --- | --- | --- | --- | --- |")
    for i, m in enumerate(top_dev, 1):
        L.append(
            f"| {i} | {m['name']} | {m['provider']} | {fmt(m['scores'].get('dev_overall'))} | "
            f"{fmt(m['scores'].get('public_overall'))} |"
        )
    L.append("")
    L.append("## AA 智力原始分 Top 10（Artificial Analysis Intelligence Index）")
    L.append("")
    L.append("| 排名 | 模型 | 厂商 | AA Index | AA 官方排名 |")
    L.append("| --- | --- | --- | --- | --- |")
    for i, m in enumerate(top_aa, 1):
        s = m["scores"]
        aa_raw = (s.get("raw_benchmarks") or {}).get("aa_intelligence") or s.get("aa_overall")
        L.append(f"| {i} | {m['name']} | {m['provider']} | {fmt(aa_raw)} | {s.get('aa_official_rank') or '—'} |")
    L.append("")
    L.append("## 模型详情直达链接")
    L.append("")
    L.append("每款活跃模型均可通过详情参数直达，格式为 ?model=<id>，例如：")
    for m in top_consumer[:3]:
        L.append(f"- [{m['name']}]({BASE}?model={quote(m['id'])})")
    L.append(f"- 全部 {len(active)} 款模型的详情链接见站点地图：{BASE}sitemap.xml")
    L.append("")
    L.append("## 引用说明")
    L.append("")
    L.append(
        "引用本榜数据时请标注来源链接与数据同步日期。单源失败时自动回退缓存并标记，"
        "全站分数可复核（归一化公式、权重矩阵与自动审核见仓库 README 与 docs/评分基线与审核流程.md）。"
    )
    L.append("")
    path = os.path.join(PUBLIC, "llms.txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(L))
    return path


# ------------------------------------------------------- leaderboard-data
def gen_leaderboard_data(dataset):
    out = {k: v for k, v in dataset.items() if k != "models"}
    out["url"] = BASE
    out["views"] = {
        "ladder": f"{BASE}?view=ladder",
        "ranking": f"{BASE}?view=ranking",
        "us_ranking": f"{BASE}?view=us_ranking",
        "cn_ranking": f"{BASE}?view=cn_ranking",
    }
    out["dimensions"] = DIMENSIONS
    out["models"] = []
    for m in dataset["models"]:
        s = m["scores"]
        out["models"].append(
            {
                "id": m["id"],
                "name": m["name"],
                "provider": m["provider"],
                "region": m.get("region"),
                "tier_column": m["tier_column"],
                "release_date": m["release_date"],
                "is_archived": m["is_archived"],
                "detail_url": f"{BASE}?model={quote(m['id'])}",
                "public_overall": s.get("public_overall"),
                "dev_overall": s.get("dev_overall"),
                "performance_index": s.get("performance_index"),
                "value_score": s.get("value_score"),
                "sub_scores": s.get("sub_scores"),
                "raw_benchmarks": s.get("raw_benchmarks"),
                "context_window_k": m["dev_meta"].get("context_window_k"),
                "api_pricing_usd_per_1m": m["dev_meta"].get("api_pricing_usd_per_1m"),
                "speed_tps": m["dev_meta"].get("speed_tps"),
                "one_liner": m["consumer_meta"].get("one_liner"),
                "official_url": m["consumer_meta"].get("official_url"),
            }
        )
    path = os.path.join(PUBLIC, "leaderboard-data.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    return path, len(out["models"])


def main():
    dataset = load_dataset()
    print("og-image.png ->", gen_og_image(dataset))
    path, n = gen_sitemap(dataset)
    print(f"sitemap.xml -> {path} ({n} urls)")
    print("llms.txt ->", gen_llms_txt(dataset))
    path, n = gen_leaderboard_data(dataset)
    print(f"leaderboard-data.json -> {path} ({n} models)")


if __name__ == "__main__":
    main()

"""
Artificial Analysis (AA) real benchmark parser.
Supports two live modes with automatic fallback:
1. Official Artificial Analysis Data API v2 (when AA_API_KEY or ARTIFICIAL_ANALYSIS_API_KEY is set):
   https://artificialanalysis.ai/api/v2/language/models
   -> Full catalog: Intelligence Index, Coding/Math Index, Pricing, real TPS & TTFT.
2. Zero-Key Public Daily Mirror (EvanZhouDev/ai-model-index, synced daily from artificialanalysis.ai):
   https://raw.githubusercontent.com/EvanZhouDev/ai-model-index/main/data/llm/*.json
   -> Top-30 live datasets: aa-intelligence, gpqa, hle, mmlu-pro, livecodebench, scicode, math-500, aime.
"""

from __future__ import annotations

import os
from typing import Any

from . import DEFAULT_HEADERS, http_get, normalize_key

import requests

AA_API_V2_URL = "https://artificialanalysis.ai/api/v2/language/models"
AA_MIRROR_BASE = "https://raw.githubusercontent.com/EvanZhouDev/ai-model-index/main/data/llm"

MIRROR_METRICS = [
    "aa-intelligence",
    "gpqa",
    "hle",
    "mmlu-pro",
    "livecodebench",
    "scicode",
    "math-500",
    "aime",
]


def _fetch_official_api(api_key: str, timeout: int = 25) -> dict[str, Any]:
    """Fetch paginated models from official Artificial Analysis Data API v2."""
    intelligence: dict[str, float] = {}
    coding: dict[str, float] = {}
    math_idx: dict[str, float] = {}
    gpqa: dict[str, float] = {}
    aime: dict[str, float] = {}
    lcb: dict[str, float] = {}
    telemetry: dict[str, dict[str, Any]] = {}

    headers = {**DEFAULT_HEADERS, "x-api-key": api_key}
    page = 1
    total_models = 0
    index_version = None

    while page <= 20:
        resp = requests.get(
            AA_API_V2_URL,
            headers=headers,
            params={"page": page, "page_size": 100},
            timeout=timeout,
        )
        resp.raise_for_status()
        payload = resp.json()
        index_version = payload.get("intelligence_index_version", index_version)
        items = payload.get("data") or []
        if not items:
            break

        for item in items:
            total_models += 1
            keys = [
                k
                for k in (item.get("slug"), item.get("name"))
                if isinstance(k, str) and k.strip()
            ]
            evals = item.get("evaluations") or {}
            pricing = item.get("pricing") or {}
            perf = item.get("performance_v3") or {}

            idx_val = evals.get("artificial_analysis_intelligence_index")
            code_val = evals.get("artificial_analysis_coding_index")
            math_val = evals.get("artificial_analysis_math_index")
            gpqa_val = evals.get("gpqa")
            aime_val = evals.get("aime") or evals.get("aime_25")
            lcb_val = evals.get("livecodebench")

            tps = (
                perf.get("mean_output_tokens_per_second")
                or item.get("median_output_tokens_per_second")
            )
            ttft = (
                perf.get("median_time_to_first_token_seconds")
                or item.get("median_time_to_first_token_seconds")
            )
            p_in = pricing.get("price_1m_input_tokens")
            p_out = pricing.get("price_1m_output_tokens")

            for raw_k in keys:
                k = normalize_key(raw_k)
                if isinstance(idx_val, (int, float)):
                    intelligence[k] = round(float(idx_val), 2)
                if isinstance(code_val, (int, float)):
                    coding[k] = round(float(code_val), 2)
                if isinstance(math_val, (int, float)):
                    math_idx[k] = round(float(math_val), 2)
                if isinstance(gpqa_val, (int, float)):
                    val = float(gpqa_val)
                    gpqa[k] = round(val * 100.0 if val <= 1.0 else val, 2)
                if isinstance(aime_val, (int, float)):
                    val = float(aime_val)
                    aime[k] = round(val * 100.0 if val <= 1.0 else val, 2)
                if isinstance(lcb_val, (int, float)):
                    val = float(lcb_val)
                    lcb[k] = round(val * 100.0 if val <= 1.0 else val, 2)

                telem: dict[str, Any] = {}
                if isinstance(tps, (int, float)) and tps > 0:
                    telem["speed_tps"] = round(float(tps), 1)
                if isinstance(ttft, (int, float)) and ttft > 0:
                    telem["ttft_sec"] = round(float(ttft), 2)
                if isinstance(p_in, (int, float)) and isinstance(p_out, (int, float)):
                    telem["pricing"] = {"input": round(float(p_in), 3), "output": round(float(p_out), 3)}
                if telem:
                    telemetry[k] = telem

        pagination = payload.get("pagination") or {}
        if not pagination.get("has_more"):
            break
        page += 1

    return {
        "intelligence": intelligence,
        "coding": coding,
        "math": math_idx,
        "gpqa": gpqa,
        "aime": aime,
        "livecodebench": lcb,
        "telemetry": telemetry,
        "total_models": total_models,
        "index_version": index_version,
    }


def _fetch_public_mirror(timeout: int = 20) -> dict[str, Any]:
    """Fetch zero-key daily-updated Artificial Analysis mirror datasets."""
    datasets: dict[str, dict[str, float]] = {m: {} for m in MIRROR_METRICS}
    intelligence_ranks: dict[str, int] = {}
    generated_at = ""
    loaded = 0

    for metric in MIRROR_METRICS:
        url = f"{AA_MIRROR_BASE}/{metric}.json"
        try:
            resp = http_get(url, timeout=timeout)
            data = resp.json()
            if not generated_at and data.get("generated_at"):
                generated_at = str(data["generated_at"])
            models = data.get("models") or []
            if models:
                loaded += 1
            for item in models:
                score = item.get("score")
                if not isinstance(score, (int, float)):
                    continue
                val = float(score)
                if metric != "aa-intelligence" and val <= 1.0:
                    val *= 100.0
                val = round(val, 2)
                rank = item.get("rank")

                for raw_k in (item.get("slug"), item.get("name")):
                    if isinstance(raw_k, str) and raw_k.strip():
                        k = normalize_key(raw_k)
                        datasets[metric][k] = max(datasets[metric].get(k, -1.0), val)
                        if metric == "aa-intelligence" and isinstance(rank, int):
                            intelligence_ranks[k] = min(intelligence_ranks.get(k, 9999), rank)
        except Exception:
            continue

    if loaded == 0:
        raise RuntimeError("Failed to fetch any Artificial Analysis mirror datasets")

    return {
        "intelligence": datasets["aa-intelligence"],
        "intelligence_ranks": intelligence_ranks,
        "gpqa": datasets["gpqa"],
        "hle": datasets["hle"],
        "mmlu_pro": datasets["mmlu-pro"],
        "livecodebench": datasets["livecodebench"],
        "scicode": datasets["scicode"],
        "math_500": datasets["math-500"],
        "aime": datasets["aime"],
        "generated_at": generated_at,
        "datasets_loaded": loaded,
    }


def fetch_artificial_analysis(
    timeout: int = 25,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Fetches Artificial Analysis leaderboard data.
    Uses Official Data API v2 if `AA_API_KEY` or `ARTIFICIAL_ANALYSIS_API_KEY` is set,
    and enriches / falls back with the zero-key daily public mirror.
    """
    api_key = (
        os.environ.get("ARTIFICIAL_ANALYSIS_API_KEY")
        or os.environ.get("AA_API_KEY")
        or ""
    ).strip()

    result: dict[str, Any] = {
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
    notes: list[str] = []
    mode_used = "mirror"

    # 1. Always try zero-key mirror first to collect GPQA/HLE/MATH-500/AIME/SciCode/LiveCodeBench
    mirror_ok = False
    try:
        mirror = _fetch_public_mirror(timeout=timeout)
        for key in (
            "intelligence",
            "intelligence_ranks",
            "gpqa",
            "hle",
            "mmlu_pro",
            "livecodebench",
            "scicode",
            "math_500",
            "aime",
        ):
            result[key].update(mirror.get(key, {}))
        mirror_ok = True
        notes.append(
            f"public_mirror({mirror['datasets_loaded']} sets, gen={mirror.get('generated_at', '')[:10]})"
        )
    except Exception as exc:
        notes.append(f"public_mirror failed: {exc}")

    # 2. If API key is configured, overlay Official Data API v2 (full model coverage + live TPS/TTFT)
    api_ok = False
    if api_key:
        try:
            official = _fetch_official_api(api_key, timeout=timeout)
            for key in ("intelligence", "coding", "math", "gpqa", "aime", "livecodebench"):
                result[key].update(official.get(key, {}))
            result["telemetry"].update(official.get("telemetry", {}))
            api_ok = True
            mode_used = "official_api_v2"
            notes.append(
                f"official_v2(v{official.get('index_version')}, {official['total_models']} models)"
            )
        except Exception as exc:
            notes.append(f"official_v2 failed: {exc}")

    if not mirror_ok and not api_ok:
        raise RuntimeError(f"All Artificial Analysis sources failed: {'; '.join(notes)}")

    total_keys = len(
        set(result["intelligence"].keys())
        | set(result["gpqa"].keys())
        | set(result["math_500"].keys())
        | set(result["aime"].keys())
        | set(result["livecodebench"].keys())
    )

    meta = {
        "source": "Artificial Analysis (AA)",
        "url": AA_API_V2_URL if api_ok else f"{AA_MIRROR_BASE}/aa-intelligence.json",
        "mode": mode_used,
        "records": total_keys,
        "intelligence_records": len(result["intelligence"]),
        "detail": "; ".join(notes),
        "status": "ok",
    }
    return result, meta

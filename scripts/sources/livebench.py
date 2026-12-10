"""
LiveBench real benchmark parser.
Dynamically discovers versioned `table_YYYY_MM_DD.csv` and `categories_YYYY_MM_DD.json`
assets from https://github.com/LiveBench/livebench.github.io/tree/main/public
and aggregates per-model scores for Reasoning, Mathematics, and Coding.
"""

from __future__ import annotations

import csv
import io
from typing import Any

from . import http_get, normalize_key

LIVEBENCH_PUBLIC_API = (
    "https://api.github.com/repos/LiveBench/livebench.github.io/contents/public"
)
LIVEBENCH_RAW_BASE = (
    "https://raw.githubusercontent.com/LiveBench/livebench.github.io/main/public"
)

# Fallback snapshot dates if GitHub API hits anonymous rate limits
FALLBACK_TABLE_DATES = [
    "2026_06_25",
    "2026_01_08",
    "2025_11_25",
    "2025_05_30",
    "2025_04_25",
]

# Legacy LiveBench column groupings for pre-2026 tables lacking a matching categories_*.json
DEFAULT_CATEGORY_MAP: dict[str, list[str]] = {
    "Reasoning": [
        "theory_of_mind",
        "zebra_puzzle",
        "spatial",
        "logic_with_navigation",
        "web_of_lies_v2",
        "web_of_lies_v3",
        "connections",
    ],
    "Mathematics": [
        "AMPS_Hard",
        "integrals_with_game",
        "math_comp",
        "olympiad",
    ],
    "Coding": [
        "code_generation",
        "code_completion",
        "LCB_generation",
        "javascript",
        "typescript",
        "python",
    ],
}


def _discover_snapshots(timeout: int = 15) -> tuple[list[str], dict[str, str]]:
    """
    Returns (sorted_table_dates_desc, {date: categories_filename}).
    Falls back gracefully to FALLBACK_TABLE_DATES on GitHub API rate limit.
    """
    try:
        resp = http_get(LIVEBENCH_PUBLIC_API, timeout=timeout)
        names = [item["name"] for item in resp.json() if isinstance(item, dict)]
        table_dates = sorted(
            [
                n.removeprefix("table_").removesuffix(".csv")
                for n in names
                if n.startswith("table_") and n.endswith(".csv")
            ],
            reverse=True,
        )
        cat_files = {
            n.removeprefix("categories_").removesuffix(".json"): n
            for n in names
            if n.startswith("categories_") and n.endswith(".json")
        }
        if table_dates:
            return table_dates, cat_files
    except Exception:
        pass

    return FALLBACK_TABLE_DATES, {
        "2026_06_25": "categories_2026_06_25.json",
        "2026_01_08": "categories_2026_01_08.json",
    }


def _mean_columns(row: dict[str, str], cols: list[str]) -> float | None:
    vals: list[float] = []
    for col in cols:
        raw = row.get(col)
        if raw is None or raw == "":
            continue
        try:
            vals.append(float(raw))
        except ValueError:
            continue
    if not vals:
        return None
    return round(sum(vals) / len(vals), 2)


def fetch_livebench(
    max_snapshots: int = 4,
    timeout: int = 20,
) -> tuple[dict[str, dict[str, float]], dict[str, Any]]:
    """
    Parses the newest `max_snapshots` LiveBench tables (newest takes priority so
    fresh 2026 models get latest scores while established 2025 models are still covered).

    Returns:
      - results: {
          "reasoning": {model_key: score_0_100},  # 0.6 * Reasoning + 0.4 * Math
          "reasoning_pure": {model_key: score},
          "math": {model_key: score},
          "coding": {model_key: score},
        }
      - meta: source diagnostics
    """
    table_dates, cat_files = _discover_snapshots(timeout=timeout)
    selected_dates = table_dates[:max_snapshots]

    reasoning_combined: dict[str, float] = {}
    reasoning_pure: dict[str, float] = {}
    math_scores: dict[str, float] = {}
    coding_scores: dict[str, float] = {}
    loaded_snapshots: list[str] = []

    for dt in selected_dates:
        cat_map = DEFAULT_CATEGORY_MAP
        if dt in cat_files:
            try:
                cat_resp = http_get(f"{LIVEBENCH_RAW_BASE}/{cat_files[dt]}", timeout=timeout)
                parsed_cat = cat_resp.json()
                if isinstance(parsed_cat, dict):
                    cat_map = parsed_cat
            except Exception:
                pass

        try:
            csv_resp = http_get(f"{LIVEBENCH_RAW_BASE}/table_{dt}.csv", timeout=timeout)
        except Exception:
            continue

        loaded_snapshots.append(dt)
        reader = csv.DictReader(io.StringIO(csv_resp.text))
        reason_cols = cat_map.get("Reasoning", DEFAULT_CATEGORY_MAP["Reasoning"])
        math_cols = cat_map.get("Mathematics", DEFAULT_CATEGORY_MAP["Mathematics"])
        coding_cols = list(cat_map.get("Coding", DEFAULT_CATEGORY_MAP["Coding"])) + list(
            cat_map.get("Agentic Coding", [])
        )

        # Parse rows for this snapshot first, then compute per-snapshot percentile
        # relative to the snapshot's own cohort so LiveBench v1 vs v2 difficulty
        # shifts never penalize models evaluated on harder snapshots.
        snap_rows: list[tuple[str, float | None, float | None, float | None]] = []
        for row in reader:
            model_name = (row.get("model") or "").strip()
            if not model_name:
                continue
            key = normalize_key(model_name)
            r_val = _mean_columns(row, reason_cols)
            m_val = _mean_columns(row, math_cols)
            c_val = _mean_columns(row, coding_cols)
            snap_rows.append((key, r_val, m_val, c_val))

        # Calibrate each snapshot's reasoning/coding max to a unified 0-100 scale
        # using its 98th percentile top performer so older easier snapshots don't beat newer harder ones
        snap_comb = [
            0.60 * r + 0.40 * m
            for _, r, m, _ in snap_rows
            if r is not None and m is not None
        ]
        top_comb = sorted(snap_comb)[int(len(snap_comb) * 0.98)] if snap_comb else 100.0
        scale_comb = 95.0 / max(top_comb, 1.0)

        snap_code = [c for _, _, _, c in snap_rows if c is not None]
        top_code = sorted(snap_code)[int(len(snap_code) * 0.98)] if snap_code else 100.0
        scale_code = 95.0 / max(top_code, 1.0)

        for key, r_val, m_val, c_val in snap_rows:
            if r_val is not None and key not in reasoning_pure:
                reasoning_pure[key] = r_val
            if m_val is not None and key not in math_scores:
                math_scores[key] = m_val
            if c_val is not None and key not in coding_scores:
                coding_scores[key] = round(min(100.0, c_val * scale_code), 2)

            if key not in reasoning_combined:
                raw_comb = None
                if r_val is not None and m_val is not None:
                    raw_comb = 0.60 * r_val + 0.40 * m_val
                elif r_val is not None:
                    raw_comb = r_val
                elif m_val is not None:
                    raw_comb = m_val
                if raw_comb is not None:
                    reasoning_combined[key] = round(min(100.0, raw_comb * scale_comb), 2)

    if not loaded_snapshots:
        raise RuntimeError("Failed to fetch any LiveBench CSV snapshots")

    meta = {
        "source": "LiveBench",
        "url": f"{LIVEBENCH_RAW_BASE}/table_{loaded_snapshots[0]}.csv",
        "snapshots": loaded_snapshots,
        "records": len(reasoning_combined),
        "status": "ok",
    }
    return (
        {
            "reasoning": reasoning_combined,
            "reasoning_pure": reasoning_pure,
            "math": math_scores,
            "coding": coding_scores,
        },
        meta,
    )

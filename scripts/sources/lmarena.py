"""
LMArena (Chatbot Arena) real benchmark parser.
Combines two public sources:
1. Primary overall Elo (lightweight & fresh):
   https://huggingface.co/datasets/mathewhe/chatbot-arena-elo/raw/main/elo.csv
2. Historical multi-category archive (Text Overall, Chinese sub-leaderboard, Vision Elo):
   https://raw.githubusercontent.com/nakasyou/lmarena-history/main/output/scores.json
"""

from __future__ import annotations

import csv
import io
from typing import Any

from . import http_get, normalize_key

ARENA_CSV_URL = "https://huggingface.co/datasets/mathewhe/chatbot-arena-elo/raw/main/elo.csv"
ARENA_HISTORY_URL = (
    "https://raw.githubusercontent.com/nakasyou/lmarena-history/main/output/scores.json"
)


def _fetch_arena_csv(timeout: int = 25) -> dict[str, float]:
    resp = http_get(ARENA_CSV_URL, timeout=timeout)
    reader = csv.DictReader(io.StringIO(resp.text))
    scores: dict[str, float] = {}
    for row in reader:
        model_name = (row.get("Model") or "").strip()
        raw_score = (row.get("Arena Score") or "").strip()
        if not model_name or not raw_score:
            continue
        try:
            val = round(float(raw_score), 1)
        except ValueError:
            continue
        key = normalize_key(model_name)
        scores[key] = max(scores.get(key, -1.0), val)
    return scores


def _fetch_arena_history(
    timeout: int = 35,
) -> tuple[dict[str, float], dict[str, float], dict[str, float], str]:
    """
    Reads latest available snapshot per category (text.overall, text.chinese, vision.overall)
    from nakasyou/lmarena-history/output/scores.json.
    """
    resp = http_get(ARENA_HISTORY_URL, timeout=timeout)
    data = resp.json()
    dates = sorted(data.keys())
    if not dates:
        return {}, {}, {}, ""

    latest_date = dates[-1]
    text_overall: dict[str, float] = {}
    text_chinese: dict[str, float] = {}
    vision_overall: dict[str, float] = {}

    # Walk newest -> oldest snapshots (last 6 snapshots) to maximize model coverage
    for dt in reversed(dates[-6:]):
        snap = data.get(dt) or {}
        text_sec = snap.get("text") or {}
        vision_sec = snap.get("vision") or {}

        for m, elo in (text_sec.get("overall") or {}).items():
            k = normalize_key(m)
            if k not in text_overall and isinstance(elo, (int, float)):
                text_overall[k] = round(float(elo), 1)

        for m, elo in (text_sec.get("chinese") or {}).items():
            k = normalize_key(m)
            if k not in text_chinese and isinstance(elo, (int, float)):
                text_chinese[k] = round(float(elo), 1)

        for m, elo in (vision_sec.get("overall") or {}).items():
            k = normalize_key(m)
            if k not in vision_overall and isinstance(elo, (int, float)):
                vision_overall[k] = round(float(elo), 1)

    return text_overall, text_chinese, vision_overall, latest_date


def fetch_lmarena(
    include_history: bool = True,
    timeout: int = 30,
) -> tuple[dict[str, dict[str, float]], dict[str, Any]]:
    """
    Returns:
      - results: {
          "overall": {key: elo},
          "chinese": {key: elo},
          "vision":  {key: elo},
        }
      - meta: source diagnostics
    """
    overall: dict[str, float] = {}
    chinese: dict[str, float] = {}
    vision: dict[str, float] = {}
    notes: list[str] = []
    history_date = ""

    # 1. History archive first (provides chinese, vision, and baseline overall)
    if include_history:
        try:
            hist_overall, chinese, vision, history_date = _fetch_arena_history(timeout=timeout)
            overall.update(hist_overall)
            notes.append(f"history({history_date}): text={len(hist_overall)}, cn={len(chinese)}, vis={len(vision)}")
        except Exception as exc:
            notes.append(f"history failed: {exc}")

    # 2. Primary fresh CSV overrides overall Elo with newer scores
    csv_ok = False
    try:
        csv_overall = _fetch_arena_csv(timeout=timeout)
        overall.update(csv_overall)
        csv_ok = True
        notes.append(f"elo.csv: {len(csv_overall)} models")
    except Exception as exc:
        notes.append(f"elo.csv failed: {exc}")

    if not overall and not csv_ok:
        raise RuntimeError(f"All LMArena sources failed: {'; '.join(notes)}")

    meta = {
        "source": "LMArena (Chatbot Arena)",
        "url": ARENA_CSV_URL,
        "records": len(overall),
        "chinese_records": len(chinese),
        "vision_records": len(vision),
        "history_snapshot": history_date,
        "detail": "; ".join(notes),
        "status": "ok",
    }
    return {"overall": overall, "chinese": chinese, "vision": vision}, meta

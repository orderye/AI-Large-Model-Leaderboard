"""
Artificial Analysis Intelligence Index fresh mirror extracted from the
OpenRouter rankings page (https://openrouter.ai/rankings).

The rankings page embeds the AA intelligence dataset (``aaData``) that
OpenRouter uses for its benchmark section. It is updated together with the
usage leaderboard (usually daily) and is therefore much fresher than the
third-party daily mirror used as the zero-key fallback.

No API key is required.
"""

from __future__ import annotations

import json
from typing import Any

from . import canonical_key, http_get, normalize_key

OPENROUTER_RANKINGS_URL = "https://openrouter.ai/rankings"


def _extract_balanced_json(text: str, start: int) -> str | None:
    """Return the balanced {...} object starting at ``start``."""
    depth = 0
    in_string = False
    escaped = False
    for idx in range(start, len(text)):
        ch = text[idx]
        if in_string:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_string = False
            continue
        if ch == '"':
            in_string = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return text[start : idx + 1]
    return None


def parse_aa_data(html: str) -> dict[str, Any]:
    """Extract the embedded ``aaData`` JSON object from the rankings page."""
    for marker in ('\\"aaData\\":', '"aaData":', "aaData:"):
        pos = html.find(marker)
        if pos == -1:
            continue
        brace = html.find("{", pos)
        if brace == -1:
            continue
        raw = html[brace:]
        # The payload is embedded inside a JS string literal: unescape it.
        raw = raw.replace('\\\\"', '"').replace('\\"', '"').replace("\\\\", "\\")
        blob = _extract_balanced_json(raw, 0)
        if not blob:
            continue
        try:
            data = json.loads(blob, strict=False)
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and data.get("intelligenceIndex"):
            return data
    raise RuntimeError("aaData not found in OpenRouter rankings page")


def fetch_openrouter_aa(
    timeout: int = 25,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Returns:
      - scores: {"intelligence": {key: score}, "intelligence_ranks": {key: rank}}
      - meta: source diagnostics
    """
    resp = http_get(OPENROUTER_RANKINGS_URL, timeout=timeout)
    data = parse_aa_data(resp.text)
    items = data.get("intelligenceIndex") or []

    scored: list[tuple[str, float]] = []
    intelligence: dict[str, float] = {}
    key_to_slug: dict[str, str] = {}

    for item in items:
        score = item.get("score")
        if not isinstance(score, (int, float)):
            continue
        value = round(float(score), 2)
        keys: list[str] = []
        for field in (
            "openrouter_slug",
            "permaslug",
            "uid",
            "aa_name",
            "heuristic_openrouter_slug",
        ):
            raw = item.get(field)
            if isinstance(raw, str) and raw.strip():
                keys.append(raw)
                # Also key by the bare model name so that meta aliases such as
                # ``gemini-4-carbon`` match ``google/gemini-4-carbon``.
                if "/" in raw:
                    keys.append(raw.rsplit("/", 1)[-1])
        primary = (
            item.get("openrouter_slug")
            or item.get("permaslug")
            or item.get("aa_name")
            or ""
        )
        primary = str(primary)
        for raw_key in keys:
            for key in (normalize_key(raw_key), canonical_key(raw_key)):
                if not key:
                    continue
                prev = intelligence.get(key)
                if prev is None or value > prev:
                    intelligence[key] = value
                    key_to_slug[key] = primary

    # Official-style dense rank by score (ties share the same rank).
    ordered = sorted(set(intelligence.values()), reverse=True)
    rank_of_score = {score: idx + 1 for idx, score in enumerate(ordered)}
    intelligence_ranks = {
        key: rank_of_score[value] for key, value in intelligence.items()
    }

    meta = {
        "source": "OpenRouter / Artificial Analysis",
        "url": OPENROUTER_RANKINGS_URL,
        "records": len(ordered),
        "models": len(items),
        "status": "ok",
        "detail": "AA Intelligence Index embedded in OpenRouter rankings",
    }
    return {
        "intelligence": intelligence,
        "intelligence_ranks": intelligence_ranks,
    }, meta

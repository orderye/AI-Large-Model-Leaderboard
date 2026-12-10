"""
Public LLM benchmark source parsers for LLM Ladder 2026.
Each parser returns normalized {lowercase_key: float_or_dict} dictionaries and
never raises unhandled errors into the main pipeline unless explicitly requested.
"""

from __future__ import annotations

import re
from typing import Any

import requests

DEFAULT_HEADERS = {
    "User-Agent": "llm-ladder-sync/1.0 (+https://github.com/llm-ladder)",
    "Accept": "application/json, text/csv, text/plain, */*",
}

_NON_ALNUM = re.compile(r"[^a-z0-9]+")


def normalize_key(name: str) -> str:
    """Canonical lowercase key for case-insensitive cross-leaderboard alignment."""
    return " ".join(str(name).strip().lower().split())


def canonical_key(name: str) -> str:
    """
    Punctuation-insensitive key (``claude-opus-5.5`` == ``claude-opus-5-5``).

    Leaderboards disagree on dots versus dashes for version numbers; this
    keeps alias alignment stable across those formats.
    """
    return _NON_ALNUM.sub("", str(name).strip().lower())


def http_get(url: str, timeout: int = 25) -> requests.Response:
    """HTTP GET with standard headers and status verification."""
    resp = requests.get(url, headers=DEFAULT_HEADERS, timeout=timeout)
    resp.raise_for_status()
    return resp


def resolve_alias(
    source_map: dict[str, Any],
    alias_spec: str | list[str] | None,
) -> tuple[Any | None, str | None]:
    """
    Look up a model in `source_map` using either a single alias string or a
    prioritized list of candidate aliases. Returns (value, matched_alias).
    """
    if not alias_spec or not source_map:
        return None, None

    candidates = [alias_spec] if isinstance(alias_spec, str) else list(alias_spec)
    for cand in candidates:
        if not cand:
            continue
        key = normalize_key(cand)
        if key in source_map and source_map[key] is not None:
            return source_map[key], cand
    # Second pass: punctuation-insensitive match (dots vs dashes between
    # leaderboards). Only maps that carry canonical keys opt in.
    for cand in candidates:
        if not cand:
            continue
        key = canonical_key(cand)
        if key in source_map and source_map[key] is not None:
            return source_map[key], cand
    return None, None

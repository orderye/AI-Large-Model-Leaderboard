"""
LiveCodeBench official code generation leaderboard parser.
Endpoint: https://raw.githubusercontent.com/LiveCodeBench/livecodebench.github.io/main/src/mocks/performances_generation.json
Computes mean pass@1 (%) per model across all code generation problems.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from . import http_get, normalize_key

LIVECODEBENCH_GEN_URL = (
    "https://raw.githubusercontent.com/LiveCodeBench/livecodebench.github.io/"
    "main/src/mocks/performances_generation.json"
)


def fetch_livecodebench(
    timeout: int = 30,
) -> tuple[dict[str, float], dict[str, Any]]:
    """
    Returns:
      - scores: {normalized_model_key: avg_pass_at_1_pct}
      - meta: source diagnostics
    """
    resp = http_get(LIVECODEBENCH_GEN_URL, timeout=timeout)
    data = resp.json()

    performances = data.get("performances", [])
    models_meta = data.get("models", [])

    # Accumulate pass@1 sums per model_repr
    sums: dict[str, float] = defaultdict(float)
    counts: dict[str, int] = defaultdict(int)

    for row in performances:
        model_repr = row.get("model")
        val = row.get("pass@1")
        if not model_repr or val is None:
            continue
        try:
            score = float(val)
        except (TypeError, ValueError):
            continue
        sums[model_repr] += score
        counts[model_repr] += 1

    # Map model_repr -> model_name for dual-key indexing
    repr_to_name: dict[str, str] = {}
    for m in models_meta:
        mr = m.get("model_repr")
        mn = m.get("model_name")
        if mr and mn:
            repr_to_name[mr] = mn

    scores: dict[str, float] = {}
    for model_repr, total in sums.items():
        cnt = counts[model_repr]
        if cnt == 0:
            continue
        avg = round(total / cnt, 2)
        scores[normalize_key(model_repr)] = avg
        if model_repr in repr_to_name:
            scores[normalize_key(repr_to_name[model_repr])] = avg

    meta = {
        "source": "LiveCodeBench (Generation)",
        "url": LIVECODEBENCH_GEN_URL,
        "problems_evaluated": len(performances),
        "records": len(sums),
        "status": "ok",
    }
    return scores, meta

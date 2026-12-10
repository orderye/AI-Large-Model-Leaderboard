"""
SWE-bench Verified official leaderboard parser.
Endpoint: https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/leaderboards.json

Scoring hygiene (v2.1):
- Strictly separates single-model, single-attempt (`System: Attempts - 1`) runs
  from multi-attempt (`Attempts - 2+`) or multi-model ensemble scaffolds.
- Prefers clean single-model pass@1 runs. If a model ONLY appears in a
  multi-attempt or multi-model ensemble scaffold, applies a conservative discount
  (0.88x for multi-attempt, 0.90x for multi-model) so scaffolded retries cannot
  artificially outscore clean single-attempt frontier models.
"""

from __future__ import annotations

from typing import Any

from . import http_get, normalize_key

SWEBENCH_LEADERBOARDS_URL = (
    "https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/leaderboards.json"
)


def fetch_swebench_verified(
    timeout: int = 30,
) -> tuple[dict[str, float], dict[str, Any]]:
    """
    Returns:
      - scores: {normalized_model_key: calibrated_single_attempt_resolved_pct}
      - meta: source diagnostics
    """
    resp = http_get(SWEBENCH_LEADERBOARDS_URL, timeout=timeout)
    payload = resp.json()
    leaderboards = payload.get("leaderboards", [])

    verified_lb = None
    for lb in leaderboards:
        if str(lb.get("name", "")).strip().lower() == "verified":
            verified_lb = lb
            break

    if not verified_lb:
        raise RuntimeError("SWE-bench JSON missing 'Verified' leaderboard")

    clean_scores: dict[str, float] = {}
    scaffold_scores: dict[str, float] = {}
    entries = verified_lb.get("results", [])
    clean_runs = 0
    discounted_runs = 0

    def record(bucket: dict[str, float], raw_key: str | None, val: float) -> None:
        if not raw_key:
            return
        k = normalize_key(raw_key)
        if not k:
            return
        bucket[k] = round(max(bucket.get(k, -1.0), val), 2)

    for item in entries:
        resolved = item.get("resolved")
        if resolved is None:
            continue
        try:
            pct = float(resolved)
        except (TypeError, ValueError):
            continue

        tags = [str(t).strip() for t in (item.get("tags") or []) if isinstance(t, str)]
        model_tags = [
            t.split(":", 1)[1].strip()
            for t in tags
            if t.lower().startswith("model:") and t.split(":", 1)[1].strip()
        ]
        is_multi_attempt = any(
            "attempts - 2" in t.lower() or "attempts - 3" in t.lower() or "attempts - 2+" in t.lower()
            for t in tags
        )
        is_single_attempt = any("attempts - 1" in t.lower() for t in tags) and not is_multi_attempt
        is_multi_model = len(model_tags) > 1

        if is_single_attempt and not is_multi_model:
            clean_runs += 1
            for mt in model_tags:
                record(clean_scores, mt, pct)
            record(clean_scores, item.get("model_display"), pct)
            record(clean_scores, item.get("name"), pct)
        else:
            discounted_runs += 1
            factor = 1.0
            if is_multi_attempt or not is_single_attempt:
                factor *= 0.88
            if is_multi_model:
                factor *= 0.92
            adj_pct = round(pct * factor, 2)
            for mt in model_tags:
                record(scaffold_scores, mt, adj_pct)
            record(scaffold_scores, item.get("model_display"), adj_pct)

    # Prefer clean single-model single-attempt scores; only fall back to discounted scaffold scores
    scores: dict[str, float] = dict(scaffold_scores)
    scores.update(clean_scores)

    meta = {
        "source": "SWE-bench Verified",
        "url": SWEBENCH_LEADERBOARDS_URL,
        "runs_scanned": len(entries),
        "clean_single_attempt_runs": clean_runs,
        "discounted_scaffold_runs": discounted_runs,
        "records": len(scores),
        "status": "ok",
    }
    return scores, meta

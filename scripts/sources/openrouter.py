"""
OpenRouter API live pricing, context window, and new-model radar parser.
Endpoint (no API key required): https://openrouter.ai/api/v1/models
"""

from __future__ import annotations

from typing import Any

from . import http_get, normalize_key

OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models"


def fetch_openrouter(
    timeout: int = 25,
) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    """
    Returns:
      - pricing_map: {normalized_id: {context_window_k, pricing: {input, output}, created}}
      - raw_items: raw list of OpenRouter model objects (used by New Model Radar)
      - meta: source diagnostics
    """
    resp = http_get(OPENROUTER_MODELS_URL, timeout=timeout)
    raw_items = resp.json().get("data", [])

    pricing_map: dict[str, dict[str, Any]] = {}
    for item in raw_items:
        model_id = item.get("id")
        if not model_id:
            continue
        pricing = item.get("pricing") or {}
        try:
            p_in = round(max(0.0, float(pricing.get("prompt", 0) or 0) * 1_000_000), 4)
            p_out = round(max(0.0, float(pricing.get("completion", 0) or 0) * 1_000_000), 4)
        except (TypeError, ValueError):
            p_in, p_out = 0.0, 0.0

        ctx_raw = item.get("context_length") or 0
        ctx_k = int(ctx_raw // 1000) if isinstance(ctx_raw, (int, float)) else 0

        pricing_map[normalize_key(model_id)] = {
            "id": model_id,
            "context_window_k": ctx_k,
            "pricing": {"input": p_in, "output": p_out},
            "created": item.get("created"),
        }

    meta = {
        "source": "OpenRouter API",
        "url": OPENROUTER_MODELS_URL,
        "records": len(pricing_map),
        "status": "ok",
    }
    return pricing_map, raw_items, meta

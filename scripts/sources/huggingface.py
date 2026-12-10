"""
Hugging Face Hub real model metadata parser.
Endpoint (no API key required): https://huggingface.co/api/models/{repo_id}
Fetches 30-day downloads, likes, gated status, lastModified, and exact CLI download command.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

from . import http_get

HF_API_BASE = "https://huggingface.co/api/models"
HF_WEB_BASE = "https://huggingface.co"


def _fetch_single_hf(repo_id: str, timeout: int = 15) -> tuple[str, dict[str, Any] | None]:
    url = f"{HF_API_BASE}/{repo_id}"
    try:
        resp = http_get(url, timeout=timeout)
        data = resp.json()
        downloads = data.get("downloads")
        likes = data.get("likes")
        card = data.get("cardData") or {}
        lic = card.get("license")
        if isinstance(lic, list):
            lic = ", ".join(str(x) for x in lic)

        return repo_id, {
            "repo_id": repo_id,
            "url": f"{HF_WEB_BASE}/{repo_id}",
            "downloads_30d": int(downloads) if isinstance(downloads, (int, float)) else 0,
            "likes": int(likes) if isinstance(likes, (int, float)) else 0,
            "gated": bool(data.get("gated", False)),
            "license": str(lic) if lic else None,
            "last_modified": str(data.get("lastModified", ""))[:10] or None,
            "download_cmd": f"huggingface-cli download {repo_id}",
            "origin": "live",
        }
    except Exception:
        return repo_id, None


def fetch_huggingface_hub(
    repo_ids: list[str],
    timeout: int = 15,
) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    """Concurrently fetch Hugging Face Hub metadata for all unique open-weight repo IDs."""
    unique_repos = sorted({r.strip() for r in repo_ids if r and r.strip()})
    results: dict[str, dict[str, Any]] = {}

    if not unique_repos:
        return results, {
            "source": "Hugging Face Hub",
            "url": HF_WEB_BASE,
            "records": 0,
            "status": "skipped",
        }

    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = {pool.submit(_fetch_single_hf, rid, timeout): rid for rid in unique_repos}
        for fut in as_completed(futures):
            rid, info = fut.result()
            if info is not None:
                results[rid] = info

    if not results:
        raise RuntimeError("Failed to fetch any repository from Hugging Face Hub")

    meta = {
        "source": "Hugging Face Hub",
        "url": HF_WEB_BASE,
        "requested": len(unique_repos),
        "records": len(results),
        "status": "ok",
    }
    return results, meta

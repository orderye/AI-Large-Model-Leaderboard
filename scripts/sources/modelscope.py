"""
魔搭社区 (ModelScope) real model metadata parser.
Endpoint (no API key required, direct China access):
  https://modelscope.cn/api/v1/models/{repo_id}
Fetches downloads, stars, license, and ready-to-run `modelscope download` CLI command.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any

from . import http_get

MS_API_BASE = "https://modelscope.cn/api/v1/models"
MS_WEB_BASE = "https://modelscope.cn/models"


def _fetch_single_ms(repo_id: str, timeout: int = 15) -> tuple[str, dict[str, Any] | None]:
    url = f"{MS_API_BASE}/{repo_id}"
    try:
        resp = http_get(url, timeout=timeout)
        payload = resp.json()
        data = payload.get("Data") or {}
        if not data:
            return repo_id, None

        downloads = data.get("Downloads")
        stars = data.get("Stars")
        lic = data.get("License")
        updated_ts = data.get("LastUpdatedTime")
        last_updated = None
        if isinstance(updated_ts, (int, float)) and updated_ts > 0:
            last_updated = datetime.fromtimestamp(updated_ts, tz=timezone.utc).strftime("%Y-%m-%d")

        return repo_id, {
            "repo_id": repo_id,
            "url": f"{MS_WEB_BASE}/{repo_id}",
            "downloads": int(downloads) if isinstance(downloads, (int, float)) else 0,
            "stars": int(stars) if isinstance(stars, (int, float)) else 0,
            "license": str(lic) if lic else None,
            "last_modified": last_updated,
            "download_cmd": f"modelscope download --model {repo_id}",
            "origin": "live",
        }
    except Exception:
        return repo_id, None


def fetch_modelscope_hub(
    repo_ids: list[str],
    timeout: int = 15,
) -> tuple[dict[str, dict[str, Any]], dict[str, Any]]:
    """Concurrently fetch 魔搭社区 (ModelScope) metadata for all unique open-weight repo IDs."""
    unique_repos = sorted({r.strip() for r in repo_ids if r and r.strip()})
    results: dict[str, dict[str, Any]] = {}

    if not unique_repos:
        return results, {
            "source": "魔搭社区 (ModelScope)",
            "url": MS_WEB_BASE,
            "records": 0,
            "status": "skipped",
        }

    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = {pool.submit(_fetch_single_ms, rid, timeout): rid for rid in unique_repos}
        for fut in as_completed(futures):
            rid, info = fut.result()
            if info is not None:
                results[rid] = info

    if not results:
        raise RuntimeError("Failed to fetch any repository from ModelScope (魔搭社区)")

    meta = {
        "source": "魔搭社区 (ModelScope)",
        "url": MS_WEB_BASE,
        "requested": len(unique_repos),
        "records": len(results),
        "status": "ok",
    }
    return results, meta

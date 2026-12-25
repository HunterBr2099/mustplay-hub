"""Enriquece jogos sem capa, sem User Score ou sem trailer no public/data/catalog.json.

Usa o endpoint oficial de detalhes do Metacritic (/games/metacritic/{slug}/web)
e o endpoint de User Score (/score/metacritic/user/games/{slug}/stats/web) em paralelo.
"""
from __future__ import annotations

import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CATALOG_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "catalog.json"
API_KEY = "1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def fetch_json(url: str) -> dict[str, Any] | None:
    try:
        out = subprocess.check_output(
            [
                "curl.exe",
                "-sS",
                "-L",
                "--max-time",
                "12",
                "-H",
                "Accept: application/json",
                "-H",
                "Referer: https://www.metacritic.com/",
                "-A",
                UA,
                url,
            ],
            text=True,
            errors="ignore",
        )
        return json.loads(out)
    except Exception:
        return None


def extract_slug(game: dict[str, Any]) -> str:
    for lk in game.get("officialLinks", []):
        m = re.search(r"metacritic\.com/game/([^/?#]+)", lk.get("url", ""))
        if m:
            return m.group(1)
    critic_url = (game.get("scores") or {}).get("criticUrl") or ""
    m = re.search(r"metacritic\.com/game/([^/?#]+)", critic_url)
    if m:
        return m.group(1)
    return game["id"]


def enrich_one(game: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    slug = extract_slug(game)
    updates: dict[str, Any] = {}

    detail = fetch_json(f"https://backend.metacritic.com/games/metacritic/{slug}/web?apiKey={API_KEY}")
    item = (detail or {}).get("data", {}).get("item") or {}

    # 1. Capa
    if not game.get("coverUrl"):
        for im in item.get("images") or []:
            bp = im.get("bucketPath")
            if bp:
                updates["coverUrl"] = f"https://www.metacritic.com/a/img/catalog{bp}"
                break

    # 2. Sinopse
    desc = (item.get("description") or "").strip()
    if desc:
        updates["synopsis"] = desc

    # 3. Trailer / video
    video = item.get("video") or {}
    if isinstance(video, dict):
        v_url = video.get("url") or video.get("videoUrl") or ""
        if v_url:
            mode = "video" if v_url.endswith(".m3u8") or v_url.endswith(".mp4") else "iframe"
            updates["trailer"] = {
                "mode": mode,
                "src": v_url,
                "title": game["title"],
                "summary": f"Assistir ao trailer de {game['title']}",
                "sourceUrl": v_url,
            }

    # 4. User Score
    if (game.get("scores") or {}).get("userScore") is None:
        u_data = fetch_json(
            f"https://backend.metacritic.com/score/metacritic/user/games/{slug}/stats/web?apiKey={API_KEY}"
        )
        u_item = (u_data or {}).get("data", {}).get("item") or {}
        u_score = u_item.get("score")
        u_count = u_item.get("reviewCount")
        if u_score is not None:
            updates["userScore"] = float(u_score)
            updates["userCount"] = int(u_count) if u_count is not None else None

    return game["id"], updates


def main() -> None:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    games: list[dict[str, Any]] = catalog["games"]

    targets = [
        g
        for g in games
        if not g.get("coverUrl")
        or (g.get("scores") or {}).get("userScore") is None
        or (g.get("editions") and not g["editions"][0].get("trailer") and g.get("source") == "metacritic-sync")
    ]
    print(f"Enriquecendo {len(targets)} jogos com capas, User Score e trailers...")

    by_id = {g["id"]: g for g in games}
    covers_added = 0
    users_added = 0
    trailers_added = 0

    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = [ex.submit(enrich_one, g) for g in targets]
        for fut in as_completed(futs):
            gid, upd = fut.result()
            if not upd:
                continue
            g = by_id[gid]

            if "coverUrl" in upd:
                g["coverUrl"] = upd["coverUrl"]
                if g.get("editions") and not g["editions"][0].get("coverUrl"):
                    g["editions"][0]["coverUrl"] = upd["coverUrl"]
                covers_added += 1

            if "synopsis" in upd and g.get("editions") and not g["editions"][0].get("synopsis"):
                g["editions"][0]["synopsis"] = upd["synopsis"]

            if "trailer" in upd and g.get("editions") and not g["editions"][0].get("trailer"):
                g["editions"][0]["trailer"] = upd["trailer"]
                trailers_added += 1

            if "userScore" in upd:
                g["scores"]["userScore"] = upd["userScore"]
                if upd.get("userCount") is not None:
                    g["scores"]["userCount"] = upd["userCount"]
                ms = g["scores"].get("metascore")
                if ms is not None:
                    g["scores"]["combinedScore"] = round((ms + upd["userScore"] * 10.0) / 2.0, 2)
                users_added += 1

    # Para jogos ainda sem trailer incorporado, oferece link direto de busca no YouTube na edicao principal
    for g in games:
        if g.get("editions") and not g["editions"][0].get("trailer"):
            q = re.sub(r"\s+", "+", f"{g['title']} {g.get('year') or ''} official trailer".strip())
            g["editions"][0]["trailer"] = {
                "mode": "link",
                "src": f"https://www.youtube.com/results?search_query={q}",
                "title": g["title"],
                "summary": "Buscar trailer oficial no YouTube",
                "sourceUrl": f"https://www.youtube.com/results?search_query={q}",
            }

    catalog["meta"]["updatedAt"] = datetime.now(timezone.utc).isoformat()
    CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Concluido! +{covers_added} capas | +{users_added} User Scores | +{trailers_added} trailers diretos")


if __name__ == "__main__":
    main()

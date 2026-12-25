"""Atualiza public/data/catalog.json com verificacao no Metacritic (Metascore 90+).

Preserva 100% dos dados ricos ja curados (capas, HLTB 4 metricas, trailers, recomps/decomps)
e adiciona jogos com Metascore >= 90 que estejam ausentes do catalogo publico
(incluindo jogos que haviam sido removidos na versao pessoal).
"""
from __future__ import annotations

import json
import re
import subprocess
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CATALOG_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "catalog.json"
API_URL = (
    "https://backend.metacritic.com/finder/metacritic/web"
    "?sortBy=-metaScore&productType=games&page={page}&releaseYearMin=1958"
    "&releaseYearMax=2026&offset={offset}&limit={limit}&apiKey=1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u"
)


def norm_title(raw: str) -> str:
    s = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    s = re.sub(r"^the\s+", "", s)
    return s


def slugify(raw: str) -> str:
    s = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "game"


def fetch_json(url: str) -> dict[str, Any] | None:
    try:
        out = subprocess.check_output(
            [
                "curl.exe",
                "-sS",
                "-L",
                "--max-time",
                "20",
                "-H",
                "Accept: application/json",
                "-H",
                "Referer: https://www.metacritic.com/",
                "-A",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                url,
            ],
            text=True,
            errors="ignore",
        )
        return json.loads(out)
    except Exception as exc:
        print(f"Falha ao consultar {url}: {exc}")
        return None


def main() -> None:
    if not CATALOG_PATH.exists():
        raise FileNotFoundError(f"Catalogo nao encontrado: {CATALOG_PATH}")

    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    games: list[dict[str, Any]] = catalog["games"]

    existing_by_norm: dict[str, dict[str, Any]] = {}
    existing_ids: set[str] = set()
    for g in games:
        existing_ids.add(g["id"])
        existing_by_norm[norm_title(g["title"])] = g
        for ed in g.get("editions", []):
            existing_by_norm.setdefault(norm_title(ed["title"]), g)

    added = 0
    updated_scores = 0
    limit = 48
    max_pages = 10  # ~480 fichas de topo (cobre todo o corte 90+)
    seen_new_norms: set[str] = set()

    for page in range(1, max_pages + 1):
        offset = (page - 1) * limit
        data = fetch_json(API_URL.format(page=page, offset=offset, limit=limit))
        if not data:
            break

        items = data.get("data", {}).get("items", [])
        if not items:
            break

        lowest_score_on_page = 100
        for item in items:
            title = (item.get("title") or "").strip()
            if not title:
                continue

            critic_summary = item.get("criticScoreSummary") or {}
            metascore = critic_summary.get("score")
            critic_count = critic_summary.get("reviewCount")
            if metascore is None:
                continue
            lowest_score_on_page = min(lowest_score_on_page, int(metascore))
            if int(metascore) < 90:
                continue

            # Ignorar DLCs/expansoes e pacotes/coletaneas
            if item.get("type") == "dlc":
                continue
            if re.search(
                r"\b(collection|trilogy|anthology|all-stars|orange box|bundle|double pack|dlc pack|box set|quadrilogy|complete saga|master collection|legacy collection|anniversary collection|legendary edition|compilation)\b",
                title,
                re.I,
            ):
                continue

            n_title = norm_title(title)
            if not n_title:
                continue

            slug = item.get("slug") or slugify(title)
            release_date = item.get("releaseDate") or ""
            year_m = re.match(r"(\d{4})", str(release_date))
            year = int(year_m.group(1)) if year_m else None

            platforms = [p.get("name") for p in (item.get("platforms") or []) if p.get("name")]
            platform_main = platforms[0] if platforms else "Multiplataforma"
            genres = [g.get("name") for g in (item.get("genres") or []) if g.get("name")]
            genre_str = ", ".join(genres[:2]) if genres else "Ação e aventura"

            img = item.get("images") or []
            cover_url = None
            for im in img:
                bid = im.get("bucketPath")
                if bid:
                    cover_url = f"https://www.metacritic.com/a/img/catalog{bid}"
                    break

            if n_title in existing_by_norm:
                # Atualiza metascore/reviewCount se mudou
                cur = existing_by_norm[n_title]
                if cur["scores"].get("metascore") is None:
                    cur["scores"]["metascore"] = int(metascore)
                    cur["scores"]["criticCount"] = critic_count
                    updated_scores += 1
                continue

            if n_title in seen_new_norms:
                continue
            seen_new_norms.add(n_title)

            game_id = slug if slug not in existing_ids else f"{slug}-{year or added}"
            existing_ids.add(game_id)

            mc_url = f"https://www.metacritic.com/game/{slug}/"
            new_game = {
                "id": game_id,
                "legacyOrder": None,
                "title": title,
                "year": year,
                "genre": genre_str,
                "statusNote": f"Edição {platform_main} ({year or 's/d'}). Adicionado na atualização pública Metacritic 90+.",
                "officialPlatforms": ", ".join(platforms) if platforms else platform_main,
                "officialLinks": [{"label": "Metacritic", "url": mc_url}],
                "coverUrl": cover_url,
                "scores": {
                    "metascore": int(metascore),
                    "criticPlatform": platform_main,
                    "criticCount": critic_count,
                    "userScore": None,
                    "userPlatform": None,
                    "userCount": None,
                    "combinedScore": float(metascore),
                    "criticRankOrigin": None,
                    "userRankOrigin": None,
                    "originLabel": f"Metacritic 90+ ({platform_main})",
                    "criticUrl": f"{mc_url}critic-reviews/",
                    "userUrl": f"{mc_url}user-reviews/",
                },
                "mainHours": None,
                "hasRecomp": False,
                "recompCount": 0,
                "editions": [
                    {
                        "type": "Edição principal",
                        "title": f"{title} ({platform_main})",
                        "year": year,
                        "coverUrl": cover_url,
                        "coverAlt": f"Capa de {title}",
                        "synopsis": (item.get("description") or "").strip(),
                        "howToPlay": f"Disponível oficialmente em: {', '.join(platforms) if platforms else platform_main}.",
                        "sourceUrl": mc_url,
                        "communityProjects": [],
                        "hltb": {
                            "main": "sem dado",
                            "mainHours": None,
                            "mainSides": "sem dado",
                            "mainSidesHours": None,
                            "completionist": "sem dado",
                            "completionistHours": None,
                            "allPlayStyles": "sem dado",
                            "allPlayStylesHours": None,
                            "url": f"https://howlongtobeat.com/?q={re.sub(r'\\s+', '%20', title)}",
                            "note": None,
                        },
                        "trailer": None,
                    }
                ],
                "source": "metacritic-sync",
            }
            games.append(new_game)
            added += 1

        if lowest_score_on_page < 90:
            break

    now_iso = datetime.now(timezone.utc).isoformat()
    catalog["meta"]["updatedAt"] = now_iso
    catalog["meta"]["metacriticSyncedAt"] = now_iso
    catalog["meta"]["totalGames"] = len(games)
    catalog["meta"]["withRecomp"] = sum(1 for g in games if g["hasRecomp"])
    catalog["meta"]["withHltb"] = sum(1 for g in games if g["mainHours"] is not None)
    catalog["games"] = games

    CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Atualizacao Metacritic concluida: +{added} novos jogos 90+ | {updated_scores} notas atualizadas | Total: {len(games)}")


if __name__ == "__main__":
    main()

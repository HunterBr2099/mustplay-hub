"""Enriquece os jogos vindos do metacritic-sync com edições extras (ports/relançamentos em anos posteriores)
a partir do campo `platforms` da ficha oficial do Metacritic.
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
DIST_CATALOG_PATH = Path(__file__).resolve().parent.parent / "dist" / "data" / "catalog.json"
API_KEY = "1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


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


def fetch_platforms(slug: str) -> list[dict[str, Any]]:
    url = f"https://backend.metacritic.com/games/metacritic/{slug}/web?apiKey={API_KEY}"
    try:
        out = subprocess.check_output(
            [
                "curl.exe",
                "-sS",
                "-L",
                "--max-time",
                "12",
                "-A",
                UA,
                "-H",
                "Referer: https://www.metacritic.com/",
                url,
            ],
            text=True,
            errors="ignore",
        )
        return (json.loads(out).get("data", {}).get("item") or {}).get("platforms") or []
    except Exception:
        return []


def year_from_date(d: str | None) -> int | None:
    if not d:
        return None
    m = re.match(r"(\d{4})", str(d))
    return int(m.group(1)) if m else None


def main() -> None:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    games: list[dict[str, Any]] = catalog["games"]

    # Apenas jogos do metacritic-sync que têm mais de 1 plataforma listada e ainda só 1 edição
    targets = [
        g
        for g in games
        if g.get("source") == "metacritic-sync"
        and len(g.get("editions", [])) == 1
        and "," in (g.get("officialPlatforms") or "")
    ]
    print(f"Verificando ports/versoes posteriores em {len(targets)} jogos...")

    by_id = {g["id"]: g for g in games}
    added_editions = 0
    games_updated = 0

    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = {ex.submit(fetch_platforms, extract_slug(g)): g["id"] for g in targets}
        for fut in as_completed(futs):
            gid = futs[fut]
            plats = fut.result()
            if len(plats) <= 1:
                continue

            g = by_id[gid]
            base_ed = g["editions"][0]
            base_year = g.get("year") or year_from_date(
                next((p.get("releaseDate") for p in plats if p.get("isLeadPlatform")), None)
            )
            lead_plat = next((p.get("name") for p in plats if p.get("isLeadPlatform")), None) or g["scores"].get("criticPlatform") or ""

            # Ajusta o howToPlay da edição principal para refletir apenas a plataforma original
            # (assim a edição Wii não mistura Nintendo eShop do Switch!)
            extra_plats = []
            for p in plats:
                pname = (p.get("name") or "").strip()
                if not pname or pname.lower() == lead_plat.lower():
                    continue
                pyear = year_from_date(p.get("releaseDate"))
                # Cria edição extra quando foi relançado pelo menos 2 anos depois (port/remaster posterior)
                if base_year and pyear and pyear >= base_year + 2:
                    extra_plats.append((pyear, pname, p))

            if not extra_plats:
                continue

            # Ordena por ano crescente
            extra_plats.sort(key=lambda x: x[0])

            # Refina o texto da edição principal para apontar à plataforma original
            if lead_plat:
                base_ed["type"] = "Original"
                base_ed["title"] = f"{g['title']} ({lead_plat})"
                base_ed["howToPlay"] = f"Edição original de {lead_plat} ({base_year})."

            slug = extract_slug(g)
            for pyear, pname, pdata in extra_plats:
                p_slug = pdata.get("slug") or ""
                mc_plat_url = f"https://www.metacritic.com/game/{slug}/" + (
                    f"critic-reviews/?platform={p_slug}" if p_slug else ""
                )
                ed_type = "Port"
                if pyear >= (base_year or 0) + 10 and pname in ("Nintendo Switch", "Nintendo Switch 2", "PlayStation 5", "Xbox Series X", "PC"):
                    ed_type = "Port / Remaster"

                new_ed = {
                    "type": ed_type,
                    "title": f"{g['title']} ({pname}) ({pyear})",
                    "year": pyear,
                    "coverUrl": base_ed.get("coverUrl"),
                    "coverAlt": f"Capa de {g['title']} ({pname})",
                    "synopsis": base_ed.get("synopsis", ""),
                    "howToPlay": f"Versão oficial lançada para {pname} em {pyear}.",
                    "sourceUrl": mc_plat_url,
                    "communityProjects": [],
                    "hltb": {
                        **base_ed["hltb"],
                        "note": "Tempos da ficha principal no HowLongToBeat.",
                    },
                    "trailer": base_ed.get("trailer"),
                }
                g["editions"].append(new_ed)
                added_editions += 1

            games_updated += 1

    catalog["meta"]["updatedAt"] = datetime.now(timezone.utc).isoformat()
    serialized = json.dumps(catalog, ensure_ascii=False, indent=2)
    CATALOG_PATH.write_text(serialized, encoding="utf-8")
    if DIST_CATALOG_PATH.parent.exists():
        DIST_CATALOG_PATH.write_text(serialized, encoding="utf-8")

    print(f"Concluido! +{added_editions} edicoes/ports adicionados em {games_updated} jogos.")
    smg2 = next((g for g in games if g["id"] == "super-mario-galaxy-2"), None)
    if smg2:
        print("Super Mario Galaxy 2 edicoes:", [(e["type"], e["title"]) for e in smg2["editions"]])


if __name__ == "__main__":
    main()

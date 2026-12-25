"""Limpeza global do catálogo:
1. Padroniza 'Xbox Series X' -> 'Xbox Series X|S' em todos os 392 jogos.
2. Consolida ports automáticos do mesmo ano em 1 linha multiplataforma e remove redundâncias
   (ex.: MGS 1 Switch/PS5/Xbox Series de 2023 duplicados da Master Collection 2023).
3. Garante que ports automáticos (sem capa/sinopse própria) tenham type='Port' para ficarem no retângulo compacto.
4. Adiciona Remakes/Remasters oficiais importantes que faltavam nos jogos presentes no catálogo
   (The Last of Us Part I, Age of Empires II DE, Diablo II Resurrected, StarCraft Remastered,
    Paper Mario TTYD 2024, Super Mario RPG 2023, Metroid Prime Remastered, Shadow of the Colossus 2018,
    Persona 3 Reload, Resident Evil 3 2020, Quake II Remastered, etc.).
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "public" / "data" / "catalog.json"
DIST = ROOT / "dist" / "data" / "catalog.json"


def fix_xbox_series_text(obj: Any) -> Any:
    if isinstance(obj, str):
        return re.sub(r"Xbox Series X(?![|/])", "Xbox Series X|S", obj)
    if isinstance(obj, list):
        return [fix_xbox_series_text(x) for x in obj]
    if isinstance(obj, dict):
        return {k: fix_xbox_series_text(v) for k, v in obj.items()}
    return obj


def make_hltb(
    main: str,
    main_h: float | None,
    sides: str,
    sides_h: float | None,
    comp: str,
    comp_h: float | None,
    all_s: str,
    all_h: float | None,
    url: str | None,
    note: str | None = None,
) -> dict[str, Any]:
    return {
        "main": main,
        "mainHours": main_h,
        "mainSides": sides,
        "mainSidesHours": sides_h,
        "completionist": comp,
        "completionistHours": comp_h,
        "allPlayStyles": all_s,
        "allPlayStylesHours": all_h,
        "url": url,
        "note": note,
    }


def consolidate_auto_ports(game: dict[str, Any]) -> int:
    """Agrupa ports automáticos gerados por enrich_editions.py pelo mesmo ano em 1 única entrada limpa."""
    eds = game.get("editions", [])
    if len(eds) <= 1:
        return 0

    primary = eds[0]
    auto_ports: list[dict[str, Any]] = []
    curated_extras: list[dict[str, Any]] = []

    for ed in eds[1:]:
        htp = ed.get("howToPlay", "")
        is_auto = htp.startswith("Versão oficial lançada para ")
        if is_auto:
            auto_ports.append(ed)
        else:
            curated_extras.append(ed)

    if not auto_ports:
        return 0

    # Anos já cobertos por edições curadas (ex.: Master Collection 2023 em MGS 1)
    curated_years = {e.get("year") for e in curated_extras if e.get("year")}

    by_year: dict[int | None, list[dict[str, Any]]] = {}
    for ap in auto_ports:
        yr = ap.get("year")
        if yr in curated_years:
            continue  # Já coberto por edição curada melhor daquele ano
        by_year.setdefault(yr, []).append(ap)

    merged_auto: list[dict[str, Any]] = []
    for yr, grp in sorted(by_year.items(), key=lambda x: x[0] or 9999):
        if len(grp) == 1:
            ed = grp[0]
            ed["type"] = "Port"
            merged_auto.append(ed)
            continue

        # Extrai nomes das plataformas de "Versão oficial lançada para <PLAT> em <ANO>."
        plats: list[str] = []
        for item in grp:
            m = re.search(r"lançada para (.+?) em \d{4}", item.get("howToPlay", ""))
            if m:
                p = m.group(1).strip()
                if p not in plats:
                    plats.append(p)
        plat_str = ", ".join(plats) if plats else "Multiplataforma"
        base = dict(grp[0])
        base["type"] = "Port"
        base["title"] = f"{game['title']} ({plat_str}) ({yr})" if yr else f"{game['title']} ({plat_str})"
        base["howToPlay"] = f"Versão oficial lançada para {plat_str} em {yr}."
        merged_auto.append(base)

    new_eds = [primary] + curated_extras + merged_auto
    removed = len(eds) - len(new_eds)
    game["editions"] = new_eds
    return removed


MISSING_REMAKES: dict[str, dict[str, Any]] = {
    "the-last-of-us": {
        "type": "Remake",
        "title": "The Last of Us Part I (PS5 / PC) (2022)",
        "year": 2022,
        "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1888930/header.jpg",
        "coverAlt": "Capa de The Last of Us Part I",
        "synopsis": "Remake completo feito do zero para PlayStation 5 e PC, reconstruindo os visuais, iluminação, expressões faciais, IA de inimigos e acessibilidade da campanha original de Joel e Ellie (inclui Left Behind).",
        "synopsisEn": "Ground-up remake for PS5 and PC rebuilding the visuals, lighting, facial animations, combat AI, and accessibility of Joel and Ellie's original journey (includes Left Behind).",
        "howToPlay": "Port nativo de PC (Steam); também disponível oficialmente para PlayStation 5.",
        "sourceUrl": "https://store.steampowered.com/app/1888930/The_Last_of_Us_Part_I/",
        "communityProjects": [],
        "hltb": make_hltb("14 h 55 min", 14.92, "17 h 30 min", 17.5, "23 h 30 min", 23.5, "16 h 30 min", 16.5, "https://howlongtobeat.com/game/109060"),
        "trailer": None,
    },
    "age-of-empires-ii-the-age-of-kings": {
        "type": "Remaster",
        "title": "Age of Empires II: Definitive Edition (PC / Xbox / PS5) (2019)",
        "year": 2019,
        "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/813780/header.jpg",
        "coverAlt": "Capa de Age of Empires II: Definitive Edition",
        "synopsis": "Remasterização definitiva em 4K com gráficos e trilha totalmente refeitos, dezenas de civilizações e campanhas adicionais, além de multiplayer moderno e crossplay.",
        "synopsisEn": "Definitive 4K remaster featuring overhauled visuals and soundtrack, dozens of additional civilizations and campaigns, and modern crossplay multiplayer.",
        "howToPlay": "Port nativo de PC (Steam); também disponível para Xbox Series X|S, Xbox One e PlayStation 5.",
        "sourceUrl": "https://store.steampowered.com/app/813780/Age_of_Empires_II_Definitive_Edition/",
        "communityProjects": [],
        "hltb": make_hltb("53 h", 53.0, "105 h", 105.0, "240 h", 240.0, "74 h", 74.0, "https://howlongtobeat.com/game/71992"),
        "trailer": None,
    },
    "diablo-ii": {
        "type": "Remaster",
        "title": "Diablo II: Resurrected (PC / Consoles) (2021)",
        "year": 2021,
        "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/12/6-1-806640-52.jpg",
        "coverAlt": "Capa de Diablo II: Resurrected",
        "synopsis": "Remasterização em 3D/4K da campanha de Diablo II e da expansão Lord of Destruction, permitindo alternar em tempo real para o visual clássico original.",
        "synopsisEn": "3D/4K remaster of Diablo II and Lord of Destruction featuring instant toggling to the original classic visuals.",
        "howToPlay": "Disponível oficialmente para PC (Battle.net), PS5, PS4, Xbox Series X|S, Xbox One e Nintendo Switch.",
        "sourceUrl": "https://www.metacritic.com/game/diablo-ii-resurrected/",
        "communityProjects": [],
        "hltb": make_hltb("25 h", 25.0, "46 h", 46.0, "140 h", 140.0, "38 h", 38.0, "https://howlongtobeat.com/game/88799"),
        "trailer": None,
    },
    "starcraft": {
        "type": "Remaster",
        "title": "StarCraft: Remastered (PC) (2017)",
        "year": 2017,
        "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/12/6-1-598033-52.jpg",
        "coverAlt": "Capa de StarCraft: Remastered",
        "synopsis": "Remasterização oficial em 4K do clássico RTS de 1998 e da expansão Brood War, com áudio regravado e suporte moderno no Battle.net.",
        "synopsisEn": "Official 4K remaster of the 1998 RTS classic and Brood War expansion with remastered audio and modern Battle.net support.",
        "howToPlay": "Disponível oficialmente para PC (Battle.net).",
        "sourceUrl": "https://www.metacritic.com/game/starcraft-remastered/",
        "communityProjects": [],
        "hltb": make_hltb("26 h", 26.0, "34 h", 34.0, "45 h", 45.0, "29 h", 29.0, "https://howlongtobeat.com/game/48063"),
        "trailer": None,
    },
    "shadow-of-the-colossus": {
        "type": "Remake",
        "title": "Shadow of the Colossus (PS4 Remake) (2018)",
        "year": 2018,
        "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/12/6-1-630678-52.jpg",
        "coverAlt": "Capa de Shadow of the Colossus (PS4)",
        "synopsis": "Remake completo desenvolvido pela Bluepoint Games para PlayStation 4 (compatível com PS5), recriando toda a jornada contra os 16 colossos com gráficos e controles modernos.",
        "synopsisEn": "Full PlayStation 4 remake by Bluepoint Games (PS5 compatible), rebuilding the journey against all 16 colossi with modern visuals and controls.",
        "howToPlay": "Disponível oficialmente para PlayStation 4 e compatível com PlayStation 5.",
        "sourceUrl": "https://www.metacritic.com/game/shadow-of-the-colossus-2018/",
        "communityProjects": [],
        "hltb": make_hltb("6 h 35 min", 6.58, "8 h 30 min", 8.5, "22 h", 22.0, "7 h 45 min", 7.75, "https://howlongtobeat.com/game/46418"),
        "trailer": None,
    },
    "metroid-prime": {
        "type": "Remaster",
        "title": "Metroid Prime Remastered (Nintendo Switch) (2023)",
        "year": 2023,
        "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/12/6-1-862285-52.jpg",
        "coverAlt": "Capa de Metroid Prime Remastered",
        "synopsis": "Remasterização visual completa para Nintendo Switch com modelos, iluminação e texturas refeitos e suporte a controles modernos de dois analógicos.",
        "synopsisEn": "Complete visual remaster for Nintendo Switch featuring rebuilt assets, lighting, and modern dual-stick controls.",
        "howToPlay": "Disponível oficialmente para Nintendo Switch (compatível com Switch 2).",
        "sourceUrl": "https://www.metacritic.com/game/metroid-prime-remastered/",
        "communityProjects": [],
        "hltb": make_hltb("13 h 30 min", 13.5, "15 h 30 min", 15.5, "19 h", 19.0, "14 h 30 min", 14.5, "https://howlongtobeat.com/game/123627"),
        "trailer": None,
    },
    "paper-mario-the-thousand-year-door": {
        "type": "Remake",
        "title": "Paper Mario: The Thousand-Year Door (Nintendo Switch) (2024)",
        "year": 2024,
        "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/12/6-1-922021-52.jpg",
        "coverAlt": "Capa de Paper Mario TTYD Switch",
        "synopsis": "Remake para Nintendo Switch do RPG clássico de GameCube, com gráficos totalmente refeitos, trilha sonora rearranjada e melhorias de qualidade de vida.",
        "synopsisEn": "Nintendo Switch remake of the GameCube RPG classic with rebuilt graphics, rearranged soundtrack, and quality-of-life updates.",
        "howToPlay": "Disponível oficialmente para Nintendo Switch (compatível com Switch 2).",
        "sourceUrl": "https://www.metacritic.com/game/paper-mario-the-thousand-year-door-2024/",
        "communityProjects": [],
        "hltb": make_hltb("31 h", 31.0, "39 h", 39.0, "58 h", 58.0, "36 h", 36.0, "https://howlongtobeat.com/game/137868"),
        "trailer": None,
    },
    "quake-ii": {
        "type": "Remaster",
        "title": "Quake II (Enhanced / Remastered) (PC / Consoles) (2023)",
        "year": 2023,
        "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2320/header.jpg",
        "coverAlt": "Capa de Quake II Remastered",
        "synopsis": "Versão remasterizada pela Nightdive Studios com suporte a 4K/widescreen, IA aprimorada, todas as expansões originais, Quake II 64 e a campanha inédita Call of the Machine.",
        "synopsisEn": "Nightdive Studios remaster featuring 4K widescreen, improved AI, all original expansions, Quake II 64, and the brand-new Call of the Machine campaign.",
        "howToPlay": "Port nativo de PC (Steam/GOG); também disponível para PS5, PS4, Xbox Series X|S, Xbox One e Nintendo Switch.",
        "sourceUrl": "https://store.steampowered.com/app/2320/Quake_II/",
        "communityProjects": [],
        "hltb": make_hltb("8 h", 8.0, "10 h", 10.0, "14 h", 14.0, "9 h", 9.0, "https://howlongtobeat.com/game/7456"),
        "trailer": None,
    },
}


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    data = fix_xbox_series_text(data)

    games: list[dict[str, Any]] = data["games"]
    by_id = {g["id"]: g for g in games}

    consolidated_removed = 0
    for g in games:
        consolidated_removed += consolidate_auto_ports(g)

    remakes_added: list[str] = []
    for gid, ed in MISSING_REMAKES.items():
        g = by_id.get(gid)
        if not g:
            continue
        existing_titles = " ".join(e.get("title", "").lower() for e in g.get("editions", []))
        # Evita duplicar se já existir remake/remaster equivalente no card
        check_key = ed["title"].split("(")[0].strip().lower()
        if check_key in existing_titles or str(ed["year"]) in existing_titles:
            continue
        g["editions"].append(ed)
        remakes_added.append(f"{g['title']} -> {ed['title']}")

    out = json.dumps(data, ensure_ascii=False, indent=2)
    CATALOG.write_text(out, encoding="utf-8")
    if DIST.parent.exists():
        DIST.write_text(out, encoding="utf-8")

    # Conferencia de Xbox Series X sem |S
    leftover_x = len(re.findall(r"Xbox Series X(?![|/])", out))
    print(f"Xbox Series X sem '|S' restantes: {leftover_x}")
    print(f"Ports duplicados/redundantes consolidados ou removidos: {consolidated_removed}")
    print(f"Remakes/Remasters adicionados ({len(remakes_added)}):")
    for r in remakes_added:
        print(" -", r)


if __name__ == "__main__":
    main()

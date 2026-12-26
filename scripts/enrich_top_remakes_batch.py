"""Enriquece em lote remakes, remasters e versões clássicas faltantes nos principais jogos do catálogo."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "public" / "data" / "catalog.json"
DIST = ROOT / "dist" / "data" / "catalog.json"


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


def add_ed(game: dict[str, Any], ed: dict[str, Any], prepend: bool = False) -> bool:
    existing_full = {e.get("title", "").strip().lower() for e in game.get("editions", [])}
    if ed["title"].strip().lower() in existing_full:
        return False
    if prepend:
        game["editions"].insert(0, ed)
    else:
        game["editions"].append(ed)
    return True


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    by_id: dict[str, dict[str, Any]] = {g["id"]: g for g in data["games"]}
    log: list[str] = []

    # 1. GTA III, Vice City e San Andreas -> The Definitive Edition (Steam sub/817628)
    for gid, name in [
        ("grand-theft-auto-iii", "Grand Theft Auto III"),
        ("grand-theft-auto-vice-city", "Grand Theft Auto: Vice City"),
        ("grand-theft-auto-san-andreas", "Grand Theft Auto: San Andreas"),
    ]:
        g = by_id.get(gid)
        if g:
            added = add_ed(
                g,
                {
                    "type": "Remaster",
                    "title": f"{name} – The Definitive Edition (PC / Consoles) (2021)",
                    "year": 2021,
                    "coverUrl": g.get("coverUrl"),
                    "coverAlt": f"Capa de {name} Definitive Edition",
                    "synopsis": f"Remasterização em Unreal Engine de {name}, incluída em Grand Theft Auto: The Trilogy – The Definitive Edition com iluminação atualizada, controles modernos estilo GTA V e suporte a 4K.",
                    "synopsisEn": f"Unreal Engine remaster of {name} included in Grand Theft Auto: The Trilogy – The Definitive Edition with updated lighting and modern controls.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, PS4, Xbox Series X|S, Xbox One e Nintendo Switch.",
                    "sourceUrl": "https://store.steampowered.com/sub/817628/",
                    "communityProjects": [],
                    "hltb": g["editions"][0]["hltb"],
                    "trailer": None,
                },
            )
            if added:
                log.append(f"{g['title']} + Definitive Edition (2021)")

    # 2. Super Mario 64 -> Super Mario 64 DS (2004) + Switch (2020) + PC port sm64coopdx
    sm64 = by_id.get("super-mario-64")
    if sm64:
        # Adiciona sm64coopdx na edição N64
        n64_ed = sm64["editions"][0]
        if not n64_ed.get("communityProjects"):
            n64_ed["communityProjects"] = [
                {
                    "name": "sm64coopdx",
                    "url": "https://github.com/coop-deluxe/sm64coopdx/releases",
                    "description": "Port nativo de PC baseado na descompilação de Super Mario 64 (suporta solo e co-op). Release publicada.",
                }
            ]
            sm64["hasRecomp"] = True
            sm64["recompCount"] = 1

        if add_ed(
            sm64,
            {
                "type": "Remake",
                "title": "Super Mario 64 DS (Nintendo DS) (2004)",
                "year": 2004,
                "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/3/6-1-32312-13.jpg",
                "coverAlt": "Capa de Super Mario 64 DS",
                "synopsis": "Remake expandido para Nintendo DS que adiciona Yoshi, Luigi e Wario como personagens jogáveis, 30 Power Stars extras (total de 150), novas fases e minigames de tela de toque.",
                "synopsisEn": "Expanded Nintendo DS remake adding playable Yoshi, Luigi, and Wario, 30 extra Power Stars (150 total), new stages, and touch-screen minigames.",
                "howToPlay": "Exclusivo de Nintendo DS; jogue com melonDS (DS).",
                "sourceUrl": "https://www.metacritic.com/game/super-mario-64-ds/",
                "communityProjects": [],
                "hltb": make_hltb("14 h 30 min", 14.5, "19 h", 19.0, "26 h", 26.0, "18 h", 18.0, "https://howlongtobeat.com/game/9365"),
                "trailer": None,
            },
        ):
            log.append("Super Mario 64 + Super Mario 64 DS (2004)")

        if add_ed(
            sm64,
            {
                "type": "Port",
                "title": "Super Mario 64 (Nintendo Switch - 3D All-Stars / Nintendo Classics) (2020)",
                "year": 2020,
                "coverUrl": sm64.get("coverUrl"),
                "coverAlt": "Capa de Super Mario 64 Switch",
                "synopsis": "Versão em alta resolução lançada na coletânea Super Mario 3D All-Stars (2020) e também disponível no catálogo de Nintendo 64 do Nintendo Switch Online (Nintendo Classics).",
                "synopsisEn": "HD version released in Super Mario 3D All-Stars (2020) and also playable via Nintendo Switch Online (Nintendo Classics).",
                "howToPlay": "Disponível no Nintendo Switch via Nintendo Classics (Switch Online) ou mídia física de Super Mario 3D All-Stars.",
                "sourceUrl": "https://www.nintendo.com/us/online/nintendo-switch-online/classic-games/",
                "communityProjects": [],
                "hltb": sm64["editions"][0]["hltb"],
                "trailer": None,
            },
        ):
            log.append("Super Mario 64 + Switch / Nintendo Classics (2020)")

    # 3. Red Dead Redemption (2010) -> Port PC/PS4/Switch (2023/2024)
    rdr = by_id.get("red-dead-redemption")
    if rdr and add_ed(
        rdr,
        {
            "type": "Port / Remaster",
            "title": "Red Dead Redemption (PC / PS4 / Switch) (2024)",
            "year": 2024,
            "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2668510/header.jpg",
            "coverAlt": "Capa de Red Dead Redemption (PC)",
            "synopsis": "Versão oficial moderna para PC, PS4 (60 FPS no PS5) e Nintendo Switch, incluindo a campanha completa de John Marston e a expansão Undead Nightmare.",
            "synopsisEn": "Official modern release for PC, PS4 (60 FPS on PS5), and Nintendo Switch including Undead Nightmare.",
            "howToPlay": "Port nativo de PC (Steam); também disponível para PS4/PS5 e Nintendo Switch.",
            "sourceUrl": "https://store.steampowered.com/app/2668510/Red_Dead_Redemption/",
            "communityProjects": [],
            "hltb": rdr["editions"][0]["hltb"],
            "trailer": None,
        },
    ):
        log.append("Red Dead Redemption + Port PC/PS4/Switch (2024)")

    # 4. Resident Evil 3: Nemesis (1999) -> Remake (2020)
    re3 = by_id.get("resident-evil-3-nemesis")
    if re3 and add_ed(
        re3,
        {
            "type": "Remake",
            "title": "Resident Evil 3 (Remake) (PC / Consoles) (2020)",
            "year": 2020,
            "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/952060/header.jpg",
            "coverAlt": "Capa de Resident Evil 3 (2020)",
            "synopsis": "Remake completo na RE Engine da fuga de Jill Valentine de Raccoon City enquanto é perseguida por Nemesis.",
            "synopsisEn": "Full RE Engine remake of Jill Valentine's escape from Raccoon City while pursued by Nemesis.",
            "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, PS4, Xbox Series X|S e Xbox One.",
            "sourceUrl": "https://store.steampowered.com/app/952060/Resident_Evil_3/",
            "communityProjects": [],
            "hltb": make_hltb("6 h 04 min", 6.07, "8 h 30 min", 8.5, "21 h", 21.0, "7 h 30 min", 7.5, "https://howlongtobeat.com/game/72822"),
            "trailer": None,
        },
    ):
        log.append("Resident Evil 3 + Remake (2020)")

    # 5. Tony Hawk's Pro Skater 1 & 2 -> Remake 1 + 2 (2020); 3 & 4 -> Remake 3 + 4 (2025)
    for gid in ("tony-hawks-pro-skater", "tony-hawks-pro-skater-2"):
        g = by_id.get(gid)
        if g and add_ed(
            g,
            {
                "type": "Remake",
                "title": "Tony Hawk's Pro Skater 1 + 2 (PC / Consoles) (2020)",
                "year": 2020,
                "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2395210/header.jpg",
                "coverAlt": "Capa de Tony Hawk's Pro Skater 1 + 2",
                "synopsis": "Remake completo dos dois primeiros clássicos pela Vicarious Visions com gráficos modernos, 60 FPS e trilha clássica.",
                "synopsisEn": "Ground-up remake of the first two classics by Vicarious Visions with modern visuals and 60 FPS.",
                "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, PS4, Xbox Series X|S, Xbox One e Nintendo Switch.",
                "sourceUrl": "https://store.steampowered.com/app/2395210/Tony_Hawks_Pro_Skater_1__2/",
                "communityProjects": [],
                "hltb": make_hltb("8 h", 8.0, "14 h", 14.0, "34 h", 34.0, "12 h", 12.0, "https://howlongtobeat.com/game/78056"),
                "trailer": None,
            },
        ):
            log.append(f"{g['title']} + Remake 1 + 2 (2020)")

    for gid in ("tony-hawks-pro-skater-3", "tony-hawks-pro-skater-4"):
        g = by_id.get(gid)
        if g and add_ed(
            g,
            {
                "type": "Remake",
                "title": "Tony Hawk's Pro Skater 3 + 4 (PC / Consoles) (2025)",
                "year": 2025,
                "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2545710/header.jpg",
                "coverAlt": "Capa de Tony Hawk's Pro Skater 3 + 4",
                "synopsis": "Remake moderno dos clássicos Tony Hawk's Pro Skater 3 e 4 com parques reconstruídos, novos skatistas e multiplayer crossplay.",
                "synopsisEn": "Modern remake of Tony Hawk's Pro Skater 3 and 4 with rebuilt parks and crossplay multiplayer.",
                "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, PS4, Xbox Series X|S, Xbox One e Nintendo Switch.",
                "sourceUrl": "https://store.steampowered.com/app/2545710/Tony_Hawks_Pro_Skater_3__4/",
                "communityProjects": [],
                "hltb": g["editions"][0]["hltb"],
                "trailer": None,
            },
        ):
            log.append(f"{g['title']} + Remake 3 + 4 (2025)")

    # 6. Demon's Souls (2020) -> adiciona Original PS3 (2009)
    ds = by_id.get("demons-souls")
    if ds and add_ed(
        ds,
        {
            "type": "Original",
            "title": "Demon's Souls (PlayStation 3) (2009)",
            "year": 2009,
            "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/3/6-1-105496-13.jpg",
            "coverAlt": "Capa de Demon's Souls (PS3)",
            "synopsis": "Versão original de 2009 desenvolvida pela FromSoftware para PlayStation 3, marco inicial do gênero soulslike.",
            "synopsisEn": "Original 2009 PlayStation 3 release by FromSoftware that launched the soulslike genre.",
            "howToPlay": "Exclusivo de PlayStation 3; jogue com RPCS3 (PS3).",
            "sourceUrl": "https://www.metacritic.com/game/demons-souls-2009/",
            "communityProjects": [],
            "hltb": make_hltb("30 h", 30.0, "41 h", 41.0, "74 h", 74.0, "37 h", 37.0, "https://howlongtobeat.com/game/2439"),
            "trailer": None,
        },
    ):
        log.append("Demon's Souls + Original PS3 (2009)")

    # 7. Shadow of the Colossus (2018) -> adiciona Original PS2 (2005)
    sotc = by_id.get("shadow-of-the-colossus")
    if sotc and add_ed(
        sotc,
        {
            "type": "Original",
            "title": "Shadow of the Colossus (PlayStation 2) (2005)",
            "year": 2005,
            "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/3/6-1-44300-13.jpg",
            "coverAlt": "Capa de Shadow of the Colossus (PS2)",
            "synopsis": "Clássico original de 2005 do Team Ico para PlayStation 2.",
            "synopsisEn": "Original 2005 PlayStation 2 classic by Team Ico.",
            "howToPlay": "Originalmente em PlayStation 2; jogue com PCSX2 (PS2).",
            "sourceUrl": "https://www.metacritic.com/game/shadow-of-the-colossus/",
            "communityProjects": [],
            "hltb": sotc["editions"][0]["hltb"],
            "trailer": None,
        },
    ):
        log.append("Shadow of the Colossus + Original PS2 (2005)")

    # 8. Uncharted 2 & 3, God of War III, Batman Arkham Asylum & City -> Remasters modernos
    simple_remasters: list[tuple[str, dict[str, Any]]] = [
        (
            "uncharted-2-among-thieves",
            {
                "type": "Remaster",
                "title": "Uncharted 2: Among Thieves Remastered (PS4 / PS5) (2015)",
                "year": 2015,
                "coverUrl": None,
                "coverAlt": "Uncharted 2 Remastered",
                "synopsis": "Versão remasterizada em 1080p/60 FPS pela Bluepoint Games incluída em Uncharted: The Nathan Drake Collection.",
                "synopsisEn": "1080p/60 FPS Bluepoint Games remaster included in Uncharted: The Nathan Drake Collection.",
                "howToPlay": "Disponível oficialmente para PlayStation 4 e PlayStation 5 (via The Nathan Drake Collection).",
                "sourceUrl": "https://store.playstation.com/pt-br/search/Uncharted%20Nathan%20Drake%20Collection",
                "communityProjects": [],
                "hltb": make_hltb("10 h 30 min", 10.5, "12 h 30 min", 12.5, "22 h", 22.0, "11 h 30 min", 11.5, "https://howlongtobeat.com/game/10797"),
                "trailer": None,
            },
        ),
        (
            "uncharted-3-drakes-deception",
            {
                "type": "Remaster",
                "title": "Uncharted 3: Drake's Deception Remastered (PS4 / PS5) (2015)",
                "year": 2015,
                "coverUrl": None,
                "coverAlt": "Uncharted 3 Remastered",
                "synopsis": "Versão remasterizada em 1080p/60 FPS pela Bluepoint Games incluída em Uncharted: The Nathan Drake Collection.",
                "synopsisEn": "1080p/60 FPS Bluepoint Games remaster included in Uncharted: The Nathan Drake Collection.",
                "howToPlay": "Disponível oficialmente para PlayStation 4 e PlayStation 5 (via The Nathan Drake Collection).",
                "sourceUrl": "https://store.playstation.com/pt-br/search/Uncharted%20Nathan%20Drake%20Collection",
                "communityProjects": [],
                "hltb": make_hltb("9 h", 9.0, "11 h", 11.0, "20 h", 20.0, "10 h", 10.0, "https://howlongtobeat.com/game/10798"),
                "trailer": None,
            },
        ),
        (
            "god-of-war-iii",
            {
                "type": "Remaster",
                "title": "God of War III Remastered (PS4 / PS5) (2015)",
                "year": 2015,
                "coverUrl": None,
                "coverAlt": "God of War III Remastered",
                "synopsis": "Remasterização oficial em 1080p e 60 FPS para PlayStation 4 (compatível com PS5), incluindo Modo Foto e todas as skins extras.",
                "synopsisEn": "Official 1080p 60 FPS remaster for PS4 (PS5 compatible) with Photo Mode.",
                "howToPlay": "Disponível oficialmente para PlayStation 4 e PlayStation 5.",
                "sourceUrl": "https://store.playstation.com/pt-br/search/God%20of%20War%20III%20Remastered",
                "communityProjects": [],
                "hltb": make_hltb("10 h", 10.0, "12 h", 12.0, "18 h", 18.0, "11 h", 11.0, "https://howlongtobeat.com/game/26802"),
                "trailer": None,
            },
        ),
        (
            "crysis",
            {
                "type": "Remaster",
                "title": "Crysis Remastered (PC / Consoles) (2020)",
                "year": 2020,
                "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1715130/header.jpg",
                "coverAlt": "Capa de Crysis Remastered",
                "synopsis": "Remasterização com texturas em alta definição, ray tracing por software e iluminação atualizada para PC e consoles modernos.",
                "synopsisEn": "Remaster with HD textures, software ray tracing, and updated lighting for PC and modern consoles.",
                "howToPlay": "Port nativo de PC (Steam); também disponível para PS4/PS5, Xbox One/Series X|S e Nintendo Switch.",
                "sourceUrl": "https://store.steampowered.com/app/1715130/Crysis_Remastered/",
                "communityProjects": [],
                "hltb": make_hltb("9 h 30 min", 9.5, "12 h", 12.0, "18 h", 18.0, "10 h 30 min", 10.5, "https://howlongtobeat.com/game/80797"),
                "trailer": None,
            },
        ),
        (
            "homeworld",
            {
                "type": "Remaster",
                "title": "Homeworld Remastered Collection (PC) (2015)",
                "year": 2015,
                "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/244160/header.jpg",
                "coverAlt": "Capa de Homeworld Remastered",
                "synopsis": "Remasterização completa em alta resolução de Homeworld 1 e 2 com texturas, modelos e áudio refeitos, além das versões clássicas incluídas.",
                "synopsisEn": "Full HD remaster of Homeworld 1 and 2 with rebuilt models, textures, and audio.",
                "howToPlay": "Port nativo de PC (Steam/GOG).",
                "sourceUrl": "https://store.steampowered.com/app/244160/Homeworld_Remastered_Collection/",
                "communityProjects": [],
                "hltb": make_hltb("16 h", 16.0, "21 h", 21.0, "28 h", 28.0, "19 h", 19.0, "https://howlongtobeat.com/game/24610"),
                "trailer": None,
            },
        ),
        (
            "rome-total-war",
            {
                "type": "Remaster",
                "title": "Total War: ROME REMASTERED (PC) (2021)",
                "year": 2021,
                "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/885970/header.jpg",
                "coverAlt": "Capa de Total War: ROME REMASTERED",
                "synopsis": "Remasterização em 4K com interface modernizada, novas facções jogáveis e as expansões Barbarian Invasion e Alexander incluídas.",
                "synopsisEn": "4K remaster with modernized UI, extra playable factions, and both expansions included.",
                "howToPlay": "Port nativo de PC (Steam).",
                "sourceUrl": "https://store.steampowered.com/app/885970/Total_War_ROME_REMASTERED/",
                "communityProjects": [],
                "hltb": make_hltb("31 h", 31.0, "55 h", 55.0, "120 h", 120.0, "45 h", 45.0, "https://howlongtobeat.com/game/90531"),
                "trailer": None,
            },
        ),
        (
            "command-and-conquer-red-alert",
            {
                "type": "Remaster",
                "title": "Command & Conquer Remastered Collection (PC) (2020)",
                "year": 2020,
                "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1213210/header.jpg",
                "coverAlt": "Capa de Command & Conquer Remastered",
                "synopsis": "Remasterização oficial em 4K de Tiberian Dawn e Red Alert pela Petroglyph, com alternância instantânea para o gráfico clássico e trilha remasterizada.",
                "synopsisEn": "Official 4K remaster of Tiberian Dawn and Red Alert with instant classic-graphics toggle.",
                "howToPlay": "Port nativo de PC (Steam).",
                "sourceUrl": "https://store.steampowered.com/app/1213210/Command__Conquer_Remastered_Collection/",
                "communityProjects": [],
                "hltb": make_hltb("29 h", 29.0, "45 h", 45.0, "92 h", 92.0, "38 h", 38.0, "https://howlongtobeat.com/game/77061"),
                "trailer": None,
            },
        ),
        (
            "ninja-gaiden-2004",
            {
                "type": "Remaster",
                "title": "Ninja Gaiden Sigma (Master Collection) (PC / Consoles) (2021)",
                "year": 2021,
                "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1580780/header.jpg",
                "coverAlt": "Capa de Ninja Gaiden Master Collection",
                "synopsis": "Versão remasterizada de Ninja Gaiden Sigma incluída na Master Collection para PC e consoles modernos.",
                "synopsisEn": "Remastered edition of Ninja Gaiden Sigma included in the Master Collection for PC and modern consoles.",
                "howToPlay": "Port nativo de PC (Steam); também disponível para PS4/PS5, Xbox One/Series X|S e Nintendo Switch.",
                "sourceUrl": "https://store.steampowered.com/app/1580780/NINJA_GAIDEN_Master_Collection_NINJA_GAIDEN/",
                "communityProjects": [],
                "hltb": make_hltb("14 h", 14.0, "18 h", 18.0, "36 h", 36.0, "16 h", 16.0, "https://howlongtobeat.com/game/6621"),
                "trailer": None,
            },
        ),
        (
            "the-legend-of-zelda-a-link-to-the-past-four-swords",
            {
                "type": "Original",
                "title": "The Legend of Zelda: A Link to the Past (SNES) (1991)",
                "year": 1991,
                "coverUrl": None,
                "coverAlt": "The Legend of Zelda: A Link to the Past (SNES)",
                "synopsis": "Versão original de 1991 para Super Nintendo (SNES), também jogável no Switch via Nintendo Classics.",
                "synopsisEn": "Original 1991 Super Nintendo (SNES) release, also playable on Switch via Nintendo Classics.",
                "howToPlay": "Super Nintendo (Snes9x) ou Nintendo Switch via Nintendo Classics.",
                "sourceUrl": "https://www.nintendo.com/us/online/nintendo-switch-online/classic-games/",
                "communityProjects": [],
                "hltb": make_hltb("15 h", 15.0, "17 h 30 min", 17.5, "21 h", 21.0, "16 h 30 min", 16.5, "https://howlongtobeat.com/game/10028"),
                "trailer": None,
            },
        ),
    ]

    for gid, ed in simple_remasters:
        g = by_id.get(gid)
        if not g:
            continue
        if not ed.get("coverUrl"):
            ed["coverUrl"] = g.get("coverUrl")
        if add_ed(g, ed):
            log.append(f"{g['title']} + {ed['title']}")

    data["meta"]["withRecomp"] = sum(1 for g in data["games"] if g.get("hasRecomp"))
    out = json.dumps(data, ensure_ascii=False, indent=2)
    CATALOG.write_text(out, encoding="utf-8")
    if DIST.parent.exists():
        DIST.write_text(out, encoding="utf-8")

    print(f"Adicionadas {len(log)} edicoes/remakes/remasters:")
    for item in log:
        print(" -", item)


if __name__ == "__main__":
    main()

"""Adiciona edições importantes faltantes (remakes, ports, Master Collection, Black Mesa, Sven Co-op, Halo MCC, FF7 Remakes)."""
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


def add_editions_if_missing(game: dict[str, Any], new_editions: list[dict[str, Any]]) -> int:
    existing = {e["title"].lower() for e in game.get("editions", [])}
    added = 0
    for ed in new_editions:
        if ed["title"].lower() not in existing:
            game["editions"].append(ed)
            existing.add(ed["title"].lower())
            added += 1
    return added


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    by_id = {g["id"]: g for g in data["games"]}
    total_added = 0

    # 1. Metal Gear Solid (1998): Twin Snakes (GameCube) + Master Collection (PC/Consoles)
    mgs1 = by_id.get("metal-gear-solid")
    if mgs1:
        cover = mgs1.get("coverUrl")
        total_added += add_editions_if_missing(
            mgs1,
            [
                {
                    "type": "Remake",
                    "title": "Metal Gear Solid: The Twin Snakes (GameCube) (2004)",
                    "year": 2004,
                    "coverUrl": cover,
                    "coverAlt": "Capa de Metal Gear Solid: The Twin Snakes",
                    "synopsis": "Remake de 2004 desenvolvido pela Silicon Knights para GameCube, refazendo Metal Gear Solid com motor gráfico e mecânicas de Metal Gear Solid 2 e cenas refeitas.",
                    "synopsisEn": "2004 GameCube remake developed by Silicon Knights, rebuilding Metal Gear Solid with Metal Gear Solid 2 graphics, first-person aiming, and re-choreographed cutscenes.",
                    "howToPlay": "Exclusivo de GameCube; jogue no PC usando Dolphin.",
                    "sourceUrl": "https://www.metacritic.com/game/metal-gear-solid-the-twin-snakes/",
                    "communityProjects": [],
                    "hltb": make_hltb("10 h 30 min", 10.5, "12 h", 12.0, "18 h 30 min", 18.5, "11 h 30 min", 11.5, "https://howlongtobeat.com/game/5912"),
                    "trailer": None,
                },
                {
                    "type": "Port",
                    "title": "Metal Gear Solid - Master Collection Version (PC / Consoles) (2023)",
                    "year": 2023,
                    "coverUrl": cover,
                    "coverAlt": "Capa de Metal Gear Solid Master Collection",
                    "synopsis": "Relançamento oficial da campanha original de Metal Gear Solid (incluindo VR Missions e Integral) na Master Collection Vol. 1 para plataformas atuais.",
                    "synopsisEn": "Official modern re-release of Metal Gear Solid (including VR Missions and Integral) as part of Master Collection Vol. 1.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, PS4, Xbox Series X|S e Nintendo Switch.",
                    "sourceUrl": "https://store.steampowered.com/app/2131630/METAL_GEAR_SOLID__Master_Collection_Version/",
                    "communityProjects": [],
                    "hltb": mgs1["editions"][0]["hltb"],
                    "trailer": None,
                },
            ],
        )

    # 2. Half-Life (1998): Black Mesa + Sven Co-op
    hl1 = by_id.get("half-life")
    if hl1:
        total_added += add_editions_if_missing(
            hl1,
            [
                {
                    "type": "Remake",
                    "title": "Black Mesa (PC) (2020)",
                    "year": 2020,
                    "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/362890/header.jpg",
                    "coverAlt": "Capa de Black Mesa",
                    "synopsis": "Remake completo e oficializado pela Valve do Half-Life original na engine Source, recriando todo o complexo Black Mesa e reimaginando completamente os capítulos de Xen.",
                    "synopsisEn": "Valve-approved ground-up Source Engine remake of the original Half-Life, rebuilding the Black Mesa facility and completely reimagining the Xen chapters.",
                    "howToPlay": "Port nativo de PC disponível na Steam.",
                    "sourceUrl": "https://store.steampowered.com/app/362890/Black_Mesa/",
                    "communityProjects": [],
                    "hltb": make_hltb("15 h 21 min", 15.35, "18 h 12 min", 18.2, "30 h 30 min", 30.5, "17 h 05 min", 17.08, "https://howlongtobeat.com/game/1148"),
                    "trailer": None,
                },
                {
                    "type": "Port / Co-op",
                    "title": "Sven Co-op (PC) (2016)",
                    "year": 2016,
                    "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/225840/header.jpg",
                    "coverAlt": "Capa de Sven Co-op",
                    "synopsis": "Versão standalone gratuita na Steam que permite jogar toda a campanha original de Half-Life em modo cooperativo online com amigos, além de centenas de mapas da comunidade.",
                    "synopsisEn": "Free standalone Steam release that lets you play the entire original Half-Life campaign in online co-op alongside hundreds of community maps.",
                    "howToPlay": "Gratuito para PC na Steam.",
                    "sourceUrl": "https://store.steampowered.com/app/225840/Sven_Coop/",
                    "communityProjects": [],
                    "hltb": make_hltb("12 h", 12.0, "15 h", 15.0, "sem dado", None, "13 h", 13.0, "https://howlongtobeat.com/game/33997"),
                    "trailer": None,
                },
            ],
        )

    # 3. Metal Gear Solid 2: Substance + HD Edition + Master Collection
    mgs2 = by_id.get("metal-gear-solid-2-sons-of-liberty")
    if mgs2:
        cover = mgs2.get("coverUrl")
        base_hltb = mgs2["editions"][0]["hltb"]
        total_added += add_editions_if_missing(
            mgs2,
            [
                {
                    "type": "Edição expandida",
                    "title": "Metal Gear Solid 2: Substance (PS2 / Xbox / PC) (2002)",
                    "year": 2002,
                    "coverUrl": cover,
                    "coverAlt": "Capa de Metal Gear Solid 2: Substance",
                    "synopsis": "Versão expandida de Sons of Liberty com mais de 500 VR Missions, Snake Tales, modo Boss Survival e melhorias de conteúdo.",
                    "synopsisEn": "Expanded edition of Sons of Liberty adding 500+ VR Missions, Snake Tales, Boss Survival, and bonus modes.",
                    "howToPlay": "Originalmente em PS2 (PCSX2), Xbox (xemu) e PC.",
                    "sourceUrl": "https://www.metacritic.com/game/metal-gear-solid-2-substance/",
                    "communityProjects": [],
                    "hltb": base_hltb,
                    "trailer": None,
                },
                {
                    "type": "Remaster",
                    "title": "Metal Gear Solid 2: HD Edition (PS3 / Xbox 360 / PS Vita) (2011)",
                    "year": 2011,
                    "coverUrl": cover,
                    "coverAlt": "Capa de Metal Gear Solid 2 HD Edition",
                    "synopsis": "Remasterização em alta definição baseada em Substance, rodando em 60 FPS e widescreen.",
                    "synopsisEn": "HD remaster based on Substance featuring widescreen support and 60 FPS gameplay.",
                    "howToPlay": "Disponível em PS3 (RPCS3), Xbox 360 (Xenia) e PS Vita (Vita3K).",
                    "sourceUrl": "https://www.metacritic.com/game/metal-gear-solid-hd-collection/",
                    "communityProjects": [],
                    "hltb": base_hltb,
                    "trailer": None,
                },
                {
                    "type": "Port",
                    "title": "Metal Gear Solid 2: Sons of Liberty - Master Collection Version (PC / Consoles) (2023)",
                    "year": 2023,
                    "coverUrl": cover,
                    "coverAlt": "Capa de Metal Gear Solid 2 Master Collection",
                    "synopsis": "Edição atual baseada na versão HD/Substance lançada na Master Collection Vol. 1 para PC e consoles modernos.",
                    "synopsisEn": "Modern release based on the HD/Substance edition included in Master Collection Vol. 1.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, PS4, Xbox Series X|S e Nintendo Switch.",
                    "sourceUrl": "https://store.steampowered.com/app/2131640/METAL_GEAR_SOLID_2_Sons_of_Liberty__Master_Collection_Version/",
                    "communityProjects": [],
                    "hltb": base_hltb,
                    "trailer": None,
                },
            ],
        )

    # 4. Halo: Combat Evolved -> Master Chief Collection / Anniversary (Steam)
    halo1 = by_id.get("halo-combat-evolved")
    if halo1:
        base_hltb = halo1["editions"][0]["hltb"]
        total_added += add_editions_if_missing(
            halo1,
            [
                {
                    "type": "Remaster",
                    "title": "Halo: Combat Evolved Anniversary / The Master Chief Collection (PC / Xbox) (2019)",
                    "year": 2019,
                    "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/976730/header.jpg",
                    "coverAlt": "Capa de Halo: The Master Chief Collection",
                    "synopsis": "Edição remasterizada de Halo: Combat Evolved incluída em Halo: The Master Chief Collection, com alternância instantânea entre gráficos clássicos e remasterizados, 4K e 60+ FPS.",
                    "synopsisEn": "Remastered edition of Halo: Combat Evolved included in Halo: The Master Chief Collection, featuring instant switching between classic and anniversary visuals at 4K 60+ FPS.",
                    "howToPlay": "Port nativo de PC na Steam (Halo: The Master Chief Collection); também disponível no Xbox One e Xbox Series X|S.",
                    "sourceUrl": "https://store.steampowered.com/app/976730/Halo_The_Master_Chief_Collection/",
                    "communityProjects": [],
                    "hltb": base_hltb,
                    "trailer": None,
                }
            ],
        )

    # 5. Metal Gear Solid 3: Master Collection + Metal Gear Solid Delta: Snake Eater (Remake 2025)
    mgs3 = by_id.get("metal-gear-solid-3-snake-eater")
    if mgs3:
        cover = mgs3.get("coverUrl")
        base_hltb = mgs3["editions"][0]["hltb"]
        total_added += add_editions_if_missing(
            mgs3,
            [
                {
                    "type": "Port",
                    "title": "Metal Gear Solid 3: Snake Eater - Master Collection Version (PC / Consoles) (2023)",
                    "year": 2023,
                    "coverUrl": cover,
                    "coverAlt": "Capa de MGS 3 Master Collection",
                    "synopsis": "Versão atual baseada na edição HD/Subsistence lançada na Master Collection Vol. 1 para PC e consoles modernos.",
                    "synopsisEn": "Modern release based on the HD/Subsistence edition as part of Master Collection Vol. 1.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, PS4, Xbox Series X|S e Nintendo Switch.",
                    "sourceUrl": "https://store.steampowered.com/app/2131650/METAL_GEAR_SOLID_3_Snake_Eater__Master_Collection_Version/",
                    "communityProjects": [],
                    "hltb": base_hltb,
                    "trailer": None,
                },
                {
                    "type": "Remake",
                    "title": "Metal Gear Solid Delta: Snake Eater (PC / PS5 / Xbox Series) (2025)",
                    "year": 2025,
                    "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2417610/header.jpg",
                    "coverAlt": "Capa de Metal Gear Solid Delta: Snake Eater",
                    "synopsis": "Remake completo em Unreal Engine 5 do clássico de 2004, mantendo a história, dublagem e estrutura original com gráficos modernos, controles atualizados e sistema de dano em tempo real.",
                    "synopsisEn": "Full Unreal Engine 5 remake of the 2004 classic, preserving the original story and voice acting with modern visuals, updated controls, and real-time battle damage.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível oficialmente para PS5 e Xbox Series X|S.",
                    "sourceUrl": "https://store.steampowered.com/app/2417610/METAL_GEAR_SOLID_D_SNAKE_EATER/",
                    "communityProjects": [],
                    "hltb": make_hltb("16 h", 16.0, "20 h", 20.0, "32 h", 32.0, "18 h", 18.0, "https://howlongtobeat.com/game/129224"),
                    "trailer": None,
                },
            ],
        )

    # 6. Metal Gear Solid 4: Master Collection Version
    mgs4 = by_id.get("metal-gear-solid-4-guns-of-the-patriots")
    if mgs4:
        cover = mgs4.get("coverUrl")
        base_hltb = mgs4["editions"][0]["hltb"]
        total_added += add_editions_if_missing(
            mgs4,
            [
                {
                    "type": "Port",
                    "title": "Metal Gear Solid 4: Guns of the Patriots - Master Collection Version (PC / Consoles) (2026)",
                    "year": 2026,
                    "coverUrl": cover,
                    "coverAlt": "Capa de MGS 4 Master Collection",
                    "synopsis": "Primeira versão oficial fora do PlayStation 3, lançada como parte da Metal Gear Solid: Master Collection Vol. 2 para PC e consoles atuais.",
                    "synopsisEn": "First official release outside PlayStation 3, launched as part of Metal Gear Solid: Master Collection Vol. 2 for PC and modern consoles.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, Xbox Series X|S e Nintendo Switch 2.",
                    "sourceUrl": "https://store.steampowered.com/search/?term=Metal+Gear+Solid+4",
                    "communityProjects": [],
                    "hltb": base_hltb,
                    "trailer": None,
                }
            ],
        )

    # 7. Final Fantasy VII (1997): Remake Intergrade + Rebirth
    ff7 = by_id.get("final-fantasy-vii")
    if ff7:
        total_added += add_editions_if_missing(
            ff7,
            [
                {
                    "type": "Remake",
                    "title": "Final Fantasy VII Remake Intergrade (PC / PS5 / Consoles) (2021)",
                    "year": 2021,
                    "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1462040/header.jpg",
                    "coverAlt": "Capa de Final Fantasy VII Remake Intergrade",
                    "synopsis": "Primeira parte da trilogia remake de Final Fantasy VII, reimaginando o arco de Midgar com combate híbrido em tempo real/tático, gráficos modernos e o episódio extra de Yuffie (INTERmission).",
                    "synopsisEn": "First entry in the Final Fantasy VII remake trilogy, reimagining the Midgar arc with hybrid action-tactical combat, modern visuals, and the Yuffie INTERmission episode.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível para PS5, Xbox Series X|S e Nintendo Switch 2.",
                    "sourceUrl": "https://store.steampowered.com/app/1462040/FINAL_FANTASY_VII_REMAKE_INTERGRADE/",
                    "communityProjects": [],
                    "hltb": make_hltb("33 h 30 min", 33.5, "43 h 30 min", 43.5, "86 h", 86.0, "41 h 30 min", 41.5, "https://howlongtobeat.com/game/90077"),
                    "trailer": None,
                },
                {
                    "type": "Remake",
                    "title": "Final Fantasy VII Rebirth (PS5 / PC) (2024)",
                    "year": 2024,
                    "coverUrl": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2909400/header.jpg",
                    "coverAlt": "Capa de Final Fantasy VII Rebirth",
                    "synopsis": "Segunda parte da trilogia remake, continuando a jornada de Cloud e seus aliados fora de Midgar por um vasto mundo aberto até a Capital Esquecida.",
                    "synopsisEn": "Second entry in the remake trilogy, continuing Cloud and his party's journey beyond Midgar across a vast open world.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível oficialmente para PlayStation 5.",
                    "sourceUrl": "https://store.steampowered.com/app/2909400/FINAL_FANTASY_VII_REBIRTH/",
                    "communityProjects": [],
                    "hltb": make_hltb("47 h 30 min", 47.5, "92 h", 92.0, "166 h", 166.0, "86 h", 86.0, "https://howlongtobeat.com/game/109434"),
                    "trailer": None,
                },
            ],
        )

    out = json.dumps(data, ensure_ascii=False, indent=2)
    CATALOG.write_text(out, encoding="utf-8")
    if DIST.parent.exists():
        DIST.write_text(out, encoding="utf-8")

    print(f"Concluido! +{total_added} novas edicoes/remakes adicionados em MGS 1/2/3/4, Half-Life, Halo e FF7.")


if __name__ == "__main__":
    main()

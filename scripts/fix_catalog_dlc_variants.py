"""Remove DLCs/expansões/coletâneas, une variantes (Subsistence, Master Quest) e adiciona novas versões do BioShock."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "public" / "data" / "catalog.json"
DIST = ROOT / "dist" / "data" / "catalog.json"

REMOVE_IDS = {
    "elden-ring-shadow-of-the-erdtree",
    "xenoblade-chronicles-3-expansion-pass-wave-4",
    "final-fantasy-xiv-endwalker",
    "final-fantasy-xiv-shadowbringers",
    "the-witcher-3-wild-hunt-blood-and-wine",
    "the-binding-of-isaac-repentance-plus-online",
    "kentucky-route-zero-act-iii",
    "kentucky-route-zero-act-iv",
    "the-legend-of-zelda-collectors-edition",
    "bayonetta-plus-bayonetta-2",
}

# variante -> (id do jogo principal, tipo da edição)
MERGE_INTO = {
    "metal-gear-solid-3-subsistence": ("metal-gear-solid-3-snake-eater", "Edição expandida"),
    "the-legend-of-zelda-ocarina-of-time-master-quest-2002": ("the-legend-of-zelda-ocarina-of-time", "Port"),
}


def find_id(games, wanted):
    if wanted in games:
        return wanted
    for gid in games:
        if gid.startswith(wanted):
            return gid
    return None


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    games = {g["id"]: g for g in data["games"]}
    log = []

    for vid, (target_prefix, ed_type) in MERGE_INTO.items():
        variant = games.get(vid)
        target_id = find_id(games, target_prefix)
        if not variant or not target_id:
            log.append(f"[aviso] não encontrado para unir: {vid} -> {target_prefix}")
            continue
        target = games[target_id]
        base_hltb = target["editions"][0]["hltb"] if target.get("editions") else None
        for ed in variant.get("editions", []):
            ed["type"] = ed_type
            if base_hltb and ed["hltb"].get("main") == "sem dado":
                ed["hltb"] = {**base_hltb, "note": "Tempos da ficha principal no HowLongToBeat."}
            target["editions"].append(ed)
        aliases = set(target.get("aliases") or [])
        aliases.add(variant["title"])
        target["aliases"] = sorted(aliases)
        if (variant["scores"].get("metascore") or 0) > (target["scores"].get("metascore") or 0):
            target["scores"]["metascore"] = variant["scores"]["metascore"]
        del games[vid]
        log.append(f"unido: {variant['title']} -> {target['title']}")

    for rid in REMOVE_IDS:
        if rid in games:
            log.append(f"removido (DLC/expansão/coletânea): {games[rid]['title']}")
            del games[rid]

    bio = games.get("bioshock")
    if bio:
        titles = {e["title"].lower() for e in bio["editions"]}
        base_hltb = bio["editions"][0]["hltb"]
        extras = [
            {
                "type": "Nova geração",
                "title": "BioShock: The Collection - atualização Legacy (2026)",
                "year": 2026,
                "coverUrl": bio["editions"][-1].get("coverUrl") or bio.get("coverUrl"),
                "coverAlt": "Capa de BioShock: The Collection",
                "synopsis": "Atualização gratuita da coletânea para quem já tem BioShock: The Collection, com 4K, 60 FPS nas plataformas atuais, novos documentos de história e melhorias de qualidade de vida na trilogia.",
                "howToPlay": "Atualização gratuita de BioShock: The Collection no PC (Steam), PS5 e Xbox Series.",
                "sourceUrl": "https://store.steampowered.com/app/7670/BioShock/",
                "communityProjects": [],
                "hltb": {**base_hltb, "note": "Tempos da campanha original no HowLongToBeat."},
                "trailer": None,
            },
            {
                "type": "Remake (anunciado)",
                "title": "BioShock Remake (previsto para 2028)",
                "year": 2028,
                "coverUrl": None,
                "coverAlt": "BioShock Remake",
                "synopsis": "Remake feito do zero pela Certain Affinity com a Lightkeeper, anunciado no The Game Awards 2026. Promete visuais refeitos, combate ajustado, controles modernos e novos segredos, mantendo a história original.",
                "howToPlay": "Anunciado para PS5, Xbox Series X|S e PC (Steam). Sem data exata.",
                "sourceUrl": "https://2k.com/",
                "communityProjects": [],
                "hltb": {
                    "main": "sem dado", "mainHours": None, "mainSides": "sem dado", "mainSidesHours": None,
                    "completionist": "sem dado", "completionistHours": None, "allPlayStyles": "sem dado",
                    "allPlayStylesHours": None, "url": None, "note": "Jogo ainda não lançado.",
                },
                "trailer": None,
            },
        ]
        for ed in extras:
            if ed["title"].lower() not in titles:
                bio["editions"].append(ed)
                log.append(f"BioShock: adicionada edição {ed['title']}")

    data["games"] = list(games.values())
    data["meta"]["totalGames"] = len(data["games"])
    data["meta"]["withRecomp"] = sum(1 for g in data["games"] if g.get("hasRecomp"))
    data["meta"]["withHltb"] = sum(1 for g in data["games"] if g.get("mainHours") is not None)

    out = json.dumps(data, ensure_ascii=False, indent=2)
    CATALOG.write_text(out, encoding="utf-8")
    if DIST.parent.exists():
        DIST.write_text(out, encoding="utf-8")

    print("\n".join(log))
    print(f"Total de jogos: {len(data['games'])}")


if __name__ == "__main__":
    main()

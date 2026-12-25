"""Varredura final: remove todas as DLCs/expansoes restantes e une todas as edicoes duplicadas."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "public" / "data" / "catalog.json"
DIST = ROOT / "dist" / "data" / "catalog.json"

REMOVE_DLCS = {
    "grand-theft-auto-iv-the-lost-and-damned",
    "world-of-warcraft-wrath-of-the-lich-king",
    "world-of-warcraft-the-burning-crusade",
    "world-of-warcraft-cataclysm",
    "galactic-civilizations-ii-dark-avatar",
    "galactic-civilizations-ii-twilight-of-the-arnor",
    "doom-the-dark-ages-revelations",
    "half-life-2-episode-two",
    "final-fantasy-vii-remake-intergrade",  # já está dentro de final-fantasy-vii
}

MERGE_MAP: dict[str, tuple[str, str]] = {
    "shin-megami-tensei-persona-4": ("persona-4-golden", "Original"),
    "dragon-quest-xi-s-echoes-of-an-elusive-age": ("dragon-quest-xi-echoes-of-an-elusive-age", "Edição expandida"),
    "nier-automata-become-as-gods-edition": ("nier-automata-game-of-the-yorha-edition", "Edição expandida"),
    "portal-still-alive": ("portal", "Edição expandida"),
    "elden-ring-tarnished-edition": ("elden-ring", "Edição expandida"),
    "virtua-fighter-4-evolution": ("virtua-fighter-4", "Edição expandida"),
}


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    by_id: dict[str, dict[str, Any]] = {g["id"]: g for g in data["games"]}

    merged_log: list[str] = []
    removed_log: list[str] = []

    for src_id, (dst_id, ed_type) in MERGE_MAP.items():
        src = by_id.get(src_id)
        dst = by_id.get(dst_id)
        if not src or not dst:
            continue
        seen_titles = {e["title"].lower() for e in dst.get("editions", [])}
        base_hltb = dst["editions"][0]["hltb"] if dst.get("editions") else None
        for ed in src.get("editions", []):
            if ed["title"].lower() in seen_titles:
                continue
            ed["type"] = ed_type
            if base_hltb and ed["hltb"].get("main") == "sem dado":
                ed["hltb"] = {**base_hltb, "note": "Tempos da ficha principal no HowLongToBeat."}
            dst["editions"].append(ed)
            seen_titles.add(ed["title"].lower())
        aliases = set(dst.get("aliases") or [])
        aliases.add(src["title"])
        dst["aliases"] = sorted(aliases)
        del by_id[src_id]
        merged_log.append(f"{src['title']} -> {dst['title']}")

    if "nier-automata-game-of-the-yorha-edition" in by_id:
        by_id["nier-automata-game-of-the-yorha-edition"]["title"] = "NieR: Automata"

    for rid in REMOVE_DLCS:
        if rid in by_id:
            removed_log.append(by_id[rid]["title"])
            del by_id[rid]

    games = list(by_id.values())
    data["games"] = games
    data["meta"]["totalGames"] = len(games)
    data["meta"]["withRecomp"] = sum(1 for g in games if g.get("hasRecomp"))
    data["meta"]["withHltb"] = sum(1 for g in games if g.get("mainHours") is not None)

    out = json.dumps(data, ensure_ascii=False, indent=2)
    CATALOG.write_text(out, encoding="utf-8")
    if DIST.parent.exists():
        DIST.write_text(out, encoding="utf-8")

    print(f"Removidos ({len(removed_log)}):")
    for r in removed_log:
        print(" -", r)
    print(f"Unidos ({len(merged_log)}):")
    for m in merged_log:
        print(" -", m)
    print(f"Total final de jogos unicos no catalogo: {len(games)}")


if __name__ == "__main__":
    main()

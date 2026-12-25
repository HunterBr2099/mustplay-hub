"""Adiciona Resident Evil 4 Remake (2023) + HLTB, limpa anos duplicados nos titulos
e traduz todas as sinopses em ingles restantes para PT-BR com verificacao real.
"""
from __future__ import annotations

import json
import re
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "public" / "data" / "catalog.json"
DIST = ROOT / "dist" / "data" / "catalog.json"


def translate_en_to_pt(text: str) -> str:
    clean = text.strip()
    if not clean:
        return clean
    q = urllib.parse.quote(clean[:1800])
    url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=pt&dt=t&q={q}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
        translated = "".join(part[0] for part in parsed[0] if part and part[0]).strip()
        return translated or clean
    except Exception:
        return clean


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    games: list[dict[str, Any]] = data["games"]

    # 1. Remover "(YYYY)" redundante do final do titulo
    cleaned_titles = 0
    for g in games:
        if re.search(r"\(\d{4}\)\s*$", g["title"]):
            g["title"] = re.sub(r"\s*\(\d{4}\)\s*$", "", g["title"]).strip()
            cleaned_titles += 1

    # 2. Enriquecer Resident Evil 4 (2005) com HLTB real + Remake de 2023
    re4 = next((g for g in games if g["id"] == "resident-evil-4-2005"), None)
    if re4:
        hltb_2005 = {
            "main": "15 h 52 min",
            "mainHours": 15.87,
            "mainSides": "19 h 11 min",
            "mainSidesHours": 19.18,
            "completionist": "32 h 27 min",
            "completionistHours": 32.45,
            "allPlayStyles": "17 h 38 min",
            "allPlayStylesHours": 17.63,
            "url": "https://howlongtobeat.com/game/7720",
            "note": None,
        }
        re4["mainHours"] = 15.87
        for ed in re4["editions"]:
            if ed["hltb"].get("main") == "sem dado":
                ed["hltb"] = dict(hltb_2005)

        has_2023 = any("2023" in e.get("title", "") or e.get("year") == 2023 for e in re4["editions"])
        if not has_2023:
            re4["editions"].append(
                {
                    "type": "Remake",
                    "title": "Resident Evil 4 (Remake) (2023)",
                    "year": 2023,
                    "coverUrl": "https://www.metacritic.com/a/img/catalog/provider/6/12/6-1-873492-52.jpg",
                    "coverAlt": "Capa de Resident Evil 4 (2023)",
                    "synopsis": "Seis anos após o desastre biológico em Raccoon City, o agente Leon S. Kennedy é enviado a uma vila europeia isolada para resgatar a filha sequestrada do presidente. Remake completo de 2023 com gráficos modernos, combate atualizado e história reimaginada.",
                    "synopsisEn": "Six years after the biological disaster in Raccoon City, agent Leon S. Kennedy is sent to a secluded European village to rescue the president's kidnapped daughter. Full 2023 remake featuring modernized gameplay, reimagined storyline, and vividly detailed graphics.",
                    "howToPlay": "Port nativo de PC (Steam); também disponível oficialmente para PS5, PS4 e Xbox Series X|S.",
                    "sourceUrl": "https://www.metacritic.com/game/resident-evil-4/",
                    "communityProjects": [],
                    "hltb": {
                        "main": "16 h 02 min",
                        "mainHours": 16.03,
                        "mainSides": "21 h 44 min",
                        "mainSidesHours": 21.73,
                        "completionist": "59 h 25 min",
                        "completionistHours": 59.42,
                        "allPlayStyles": "20 h 55 min",
                        "allPlayStylesHours": 20.92,
                        "url": "https://howlongtobeat.com/game/108881",
                        "note": None,
                    },
                    "trailer": {
                        "mode": "iframe",
                        "src": "https://www.youtube-nocookie.com/embed/j5Ic2z3_xp0",
                        "title": "Resident Evil 4 (2023) - Launch Trailer",
                        "summary": "Assistir ao trailer de Resident Evil 4 Remake (2023)",
                        "sourceUrl": "https://www.youtube.com/watch?v=j5Ic2z3_xp0",
                    },
                }
            )

    # 3. Traduzir TODAS as sinopses em ingles onde synopsis == synopsisEn (ou sem synopsisEn no metacritic-sync)
    unique_en: set[str] = set()
    for g in games:
        if g.get("source") != "metacritic-sync":
            continue
        for ed in g.get("editions", []):
            en = (ed.get("synopsisEn") or ed.get("synopsis") or "").strip()
            cur = (ed.get("synopsis") or "").strip()
            if en and (not ed.get("synopsisEn") or cur == en):
                unique_en.add(en)

    print(f"Traduzindo {len(unique_en)} sinopses unicas para PT-BR via urllib...")
    cache: dict[str, str] = {}
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(translate_en_to_pt, txt): txt for txt in unique_en}
        for fut in as_completed(futs):
            orig = futs[fut]
            cache[orig] = fut.result()

    actually_translated = 0
    editions_updated = 0
    for g in games:
        if g.get("source") != "metacritic-sync":
            continue
        for ed in g.get("editions", []):
            en = (ed.get("synopsisEn") or ed.get("synopsis") or "").strip()
            if en and en in cache:
                pt = cache[en]
                ed["synopsisEn"] = en
                ed["synopsis"] = pt
                editions_updated += 1

    actually_translated = sum(1 for k, v in cache.items() if v != k)
    data["meta"]["withHltb"] = sum(1 for g in games if g.get("mainHours") is not None)

    out = json.dumps(data, ensure_ascii=False, indent=2)
    CATALOG.write_text(out, encoding="utf-8")
    if DIST.parent.exists():
        DIST.write_text(out, encoding="utf-8")

    print(f"Titulos limpos: {cleaned_titles}")
    print(f"Sinopses realmente traduzidas (PT != EN): {actually_translated}/{len(cache)} ({editions_updated} edicoes)")
    if re4:
        print("RE4 edicoes:", [(e["type"], e["title"]) for e in re4["editions"]])
        print("RE4 sinopse PT:", re4["editions"][0]["synopsis"][:140])


if __name__ == "__main__":
    main()

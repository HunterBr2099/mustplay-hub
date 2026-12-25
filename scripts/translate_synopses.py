"""Traduz sinopses em ingles dos jogos vindos do metacritic-sync para PT-BR,
preservando o original em `synopsisEn` para o seletor de idioma PT-BR / EN.
"""
from __future__ import annotations

import json
import subprocess
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CATALOG = ROOT / "public" / "data" / "catalog.json"
DIST = ROOT / "dist" / "data" / "catalog.json"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def translate_en_to_pt(text: str) -> str:
    clean = text.strip()
    if not clean:
        return clean
    q = urllib.parse.quote(clean[:1800])
    url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=pt&dt=t&q={q}"
    try:
        out = subprocess.check_output(
            ["curl.exe", "-sS", "--max-time", "12", "-A", UA, url],
            text=True,
            errors="ignore",
        )
        parsed = json.loads(out)
        translated = "".join(part[0] for part in parsed[0] if part and part[0])
        return translated.strip() or clean
    except Exception:
        return clean


def main() -> None:
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    games: list[dict[str, Any]] = data["games"]

    # Coleta sinopses unicas em ingles para evitar traduzir o mesmo texto em multiplas edicoes
    unique_en: set[str] = set()
    for g in games:
        if g.get("source") != "metacritic-sync":
            continue
        for ed in g.get("editions", []):
            syn = (ed.get("synopsis") or "").strip()
            if syn and not ed.get("synopsisEn"):
                unique_en.add(syn)

    print(f"Traduzindo {len(unique_en)} sinopses unicas para PT-BR...")
    cache: dict[str, str] = {}

    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(translate_en_to_pt, txt): txt for txt in unique_en}
        for fut in as_completed(futs):
            orig = futs[fut]
            cache[orig] = fut.result()

    translated_editions = 0
    for g in games:
        if g.get("source") != "metacritic-sync":
            continue
        for ed in g.get("editions", []):
            syn = (ed.get("synopsis") or "").strip()
            if syn and syn in cache and not ed.get("synopsisEn"):
                ed["synopsisEn"] = syn
                ed["synopsis"] = cache[syn]
                translated_editions += 1

    out = json.dumps(data, ensure_ascii=False, indent=2)
    CATALOG.write_text(out, encoding="utf-8")
    if DIST.parent.exists():
        DIST.write_text(out, encoding="utf-8")

    print(f"Concluido! {len(cache)} sinopses unicas traduzidas ({translated_editions} edicoes atualizadas).")


if __name__ == "__main__":
    main()

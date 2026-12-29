"""Traduz e sanitiza campos pendentes de catalog.json, releases.json e timelines.json
para EN e RU, preservando traduções já existentes e gravando cache local retomável.

Uso:
  py -3 scripts/translate_datasets.py
"""
from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
CACHE_PATH = ROOT / "scripts" / ".translate_cache.json"
ZERO_WIDTH_RE = re.compile(r"[\u200B-\u200D\uFEFF]")
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
}


def sanitize(text: str | None) -> str:
    if not text:
        return ""
    return ZERO_WIDTH_RE.sub("", text).strip()


def translate_text(text: str, source_lang: str, target_lang: str) -> str:
    clean = sanitize(text)
    if not clean:
        return ""
    q = urllib.parse.quote(clean[:1800])
    url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl={source_lang}&tl={target_lang}&dt=t&q={q}"
    req = urllib.request.Request(url, headers=HEADERS)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                parsed = json.loads(resp.read().decode("utf-8", "ignore"))
            out = "".join(seg[0] for seg in parsed[0] if seg and seg[0]).strip()
            return sanitize(out) or clean
        except Exception:
            time.sleep(0.6 * (attempt + 1))
    return clean


def load_cache() -> dict[str, str]:
    if CACHE_PATH.exists():
        try:
            return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def save_cache(cache: dict[str, str]) -> None:
    CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")


def fill_missing_fields(jobs: list[tuple[str, str, str]], cache: dict[str, str]) -> None:
    unique: list[tuple[str, str, str]] = []
    seen: set[str] = set()
    for src, sl, tl in jobs:
        clean = sanitize(src)
        if not clean:
            continue
        key = f"{sl}->{tl}:{clean}"
        if key not in cache and key not in seen:
            seen.add(key)
            unique.append((clean, sl, tl))

    if not unique:
        return

    print(f"Traduzindo {len(unique)} strings unicas...")
    with ThreadPoolExecutor(max_workers=6) as ex:
        futures = {
            ex.submit(translate_text, txt, sl, tl): f"{sl}->{tl}:{txt}"
            for txt, sl, tl in unique
        }
        done = 0
        for fut in as_completed(futures):
            k = futures[fut]
            cache[k] = fut.result()
            done += 1
            if done % 100 == 0:
                save_cache(cache)
                print(f"  {done}/{len(unique)}")
    save_cache(cache)


def main() -> None:
    cache = load_cache()

    # 1. catalog.json
    cat_path = DATA_DIR / "catalog.json"
    cat = json.loads(cat_path.read_text(encoding="utf-8"))
    cat_jobs: list[tuple[str, str, str]] = []
    for g in cat["games"]:
        op = sanitize(g.get("officialPlatforms"))
        if op:
            if not g.get("officialPlatformsEn"):
                cat_jobs.append((op, "pt", "en"))
            if not g.get("officialPlatformsRu"):
                cat_jobs.append((op, "pt", "ru"))
        for ed in g.get("editions", []):
            syn = sanitize(ed.get("synopsis"))
            syn_en = sanitize(ed.get("synopsisEn"))
            if syn and not syn_en:
                cat_jobs.append((syn, "pt", "en"))
            if (syn_en or syn) and not ed.get("synopsisRu"):
                cat_jobs.append((syn_en or syn, "en" if syn_en else "pt", "ru"))
            how = sanitize(ed.get("howToPlay"))
            if how:
                if not ed.get("howToPlayEn"):
                    cat_jobs.append((how, "pt", "en"))
                if not ed.get("howToPlayRu"):
                    cat_jobs.append((how, "pt", "ru"))
            for proj in ed.get("communityProjects", []):
                desc = sanitize(proj.get("description"))
                if desc:
                    if not proj.get("descriptionEn"):
                        cat_jobs.append((desc, "pt", "en"))
                    if not proj.get("descriptionRu"):
                        cat_jobs.append((desc, "pt", "ru"))

    fill_missing_fields(cat_jobs, cache)

    for g in cat["games"]:
        op = sanitize(g.get("officialPlatforms"))
        if op:
            g.setdefault("officialPlatformsEn", cache.get(f"pt->en:{op}", op))
            g.setdefault("officialPlatformsRu", cache.get(f"pt->ru:{op}", op))
        for ed in g.get("editions", []):
            syn = sanitize(ed.get("synopsis"))
            ed["synopsis"] = syn
            if syn and not ed.get("synopsisEn"):
                ed["synopsisEn"] = cache.get(f"pt->en:{syn}", syn)
            if not ed.get("synopsisRu"):
                if ed.get("synopsisEn"):
                    ed["synopsisRu"] = cache.get(f"en->ru:{sanitize(ed['synopsisEn'])}", ed["synopsisEn"])
                elif syn:
                    ed["synopsisRu"] = cache.get(f"pt->ru:{syn}", syn)
            how = sanitize(ed.get("howToPlay"))
            if how:
                ed.setdefault("howToPlayEn", cache.get(f"pt->en:{how}", how))
                ed.setdefault("howToPlayRu", cache.get(f"pt->ru:{how}", how))
            for proj in ed.get("communityProjects", []):
                desc = sanitize(proj.get("description"))
                if desc:
                    proj.setdefault("descriptionEn", cache.get(f"pt->en:{desc}", desc))
                    proj.setdefault("descriptionRu", cache.get(f"pt->ru:{desc}", desc))

    cat_path.write_text(json.dumps(cat, ensure_ascii=False, indent=2), encoding="utf-8")

    # 2. releases.json
    rel_path = DATA_DIR / "releases.json"
    rel = json.loads(rel_path.read_text(encoding="utf-8"))
    rel_jobs: list[tuple[str, str, str]] = []
    for item in rel["items"]:
        item["synopsis"] = sanitize(item.get("synopsis"))
        item["synopsisEn"] = sanitize(item.get("synopsisEn"))
        if item["synopsisEn"] and not item.get("synopsisRu"):
            rel_jobs.append((item["synopsisEn"], "en", "ru"))
    fill_missing_fields(rel_jobs, cache)
    for item in rel["items"]:
        if item["synopsisEn"] and not item.get("synopsisRu"):
            item["synopsisRu"] = cache.get(f"en->ru:{item['synopsisEn']}", item["synopsisEn"])
    rel_path.write_text(json.dumps(rel, ensure_ascii=False, indent=2), encoding="utf-8")

    # 3. timelines.json
    tim_path = DATA_DIR / "timelines.json"
    tim = json.loads(tim_path.read_text(encoding="utf-8"))
    tim_jobs: list[tuple[str, str, str]] = []
    for fr in tim["franchises"]:
        s = sanitize(fr.get("summary"))
        if s:
            if not fr.get("summaryEn"):
                tim_jobs.append((s, "pt", "en"))
            if not fr.get("summaryRu"):
                tim_jobs.append((s, "pt", "ru"))
        for entry in fr.get("entries", []):
            for field in ("status", "platforms", "emulators", "retroAchievements", "note"):
                val = sanitize(entry.get(field))
                if val:
                    if not entry.get(f"{field}En"):
                        tim_jobs.append((val, "pt", "en"))
                    if not entry.get(f"{field}Ru"):
                        tim_jobs.append((val, "pt", "ru"))
    fill_missing_fields(tim_jobs, cache)
    for fr in tim["franchises"]:
        s = sanitize(fr.get("summary"))
        if s:
            fr.setdefault("summaryEn", cache.get(f"pt->en:{s}", s))
            fr.setdefault("summaryRu", cache.get(f"pt->ru:{s}", s))
        for entry in fr.get("entries", []):
            for field in ("status", "platforms", "emulators", "retroAchievements", "note"):
                val = sanitize(entry.get(field))
                if val:
                    entry.setdefault(f"{field}En", cache.get(f"pt->en:{val}", val))
                    entry.setdefault(f"{field}Ru", cache.get(f"pt->ru:{val}", val))
    tim_path.write_text(json.dumps(tim, ensure_ascii=False, indent=2), encoding="utf-8")

    print("Concluido! Execute `npm run catalog:split` para atualizar catalog-list.json e public/data/games/*.json.")


if __name__ == "__main__":
    main()

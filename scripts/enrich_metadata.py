import json
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

CATALOG_PATH = Path(r"C:\Users\Raphael\.gemini\antigravity\scratch\mustplay-hub\public\data\catalog.json")
MC_API_KEY = "1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}


def extract_mc_slug(game: dict) -> str | None:
    scores = game.get("scores") or {}
    for u in [scores.get("criticUrl"), scores.get("userUrl")]:
        if u:
            m = re.search(r"metacritic\.com/game/([^/?#]+)", u)
            if m:
                return m.group(1)
    blob = json.dumps(game.get("officialLinks", [])) + json.dumps([e.get("sourceUrl") for e in game.get("editions", [])])
    m = re.search(r"metacritic\.com/game/([^/?#\"\\]+)", blob)
    return m.group(1) if m else None


def extract_steam_appid(game: dict) -> str | None:
    blob = json.dumps(game)
    m = re.search(r"store\.steampowered\.com/app/(\d+)", blob)
    return m.group(1) if m else None


def fetch_mc_companies(slug: str) -> tuple[str | None, str | None]:
    url = f"https://backend.metacritic.com/games/metacritic/{slug}/web?apiKey={MC_API_KEY}"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", "ignore"))
        companies = ((data.get("data") or {}).get("item") or {}).get("production", {}).get("companies") or []
        devs = []
        pubs = []
        for c in companies:
            name = (c.get("name") or "").strip()
            t = (c.get("typeName") or "").lower()
            if not name:
                continue
            if "developer" in t and name not in devs:
                devs.append(name)
            elif "publisher" in t and name not in pubs:
                pubs.append(name)
        dev = devs[0] if devs else None
        pub = pubs[0] if pubs else None
        return dev, pub
    except Exception:
        return None, None


def fetch_steam_ptbr(appid: str) -> str | None:
    url = f"https://store.steampowered.com/api/appdetails?appids={appid}&l=english"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", "ignore"))
        entry = data.get(str(appid)) or {}
        if not entry.get("success"):
            return None
        langs = (entry.get("data") or {}).get("supported_languages") or ""
        if not langs:
            return None
        # Steam marca áudio completo com <strong>*</strong> após o nome do idioma
        m = re.search(r"Portuguese\s*-\s*Brazil([^,]*)", langs, re.I)
        if not m:
            return None
        if "*" in m.group(1):
            return "dubbed"
        return "subtitled"
    except Exception:
        return None


def main() -> None:
    with CATALOG_PATH.open("r", encoding="utf-8") as f:
        catalog = json.load(f)

    games = catalog["games"]
    print(f"Enriching {len(games)} games with developer/publisher & PT-BR info...")

    # 1. Fetch developer & publisher from Metacritic in parallel
    slug_map = {}
    for g in games:
        if g.get("developer") and g.get("publisher"):
            continue
        slug = extract_mc_slug(g)
        if slug:
            slug_map[g["id"]] = (g, slug)

    mc_done = 0
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = {pool.submit(fetch_mc_companies, slug): gid for gid, (_, slug) in slug_map.items()}
        for fut in as_completed(futures):
            gid = futures[fut]
            dev, pub = fut.result()
            g = slug_map[gid][0]
            if dev:
                g["developer"] = dev
            if pub:
                g["publisher"] = pub
            if dev or pub:
                mc_done += 1

    print(f"Metacritic developer/publisher populated for {mc_done}/{len(slug_map)} games.")

    # 2. Fetch official PT-BR support from Steam Store API (gentle concurrency)
    steam_map = {}
    for g in games:
        if g.get("ptBr"):
            continue
        appid = extract_steam_appid(g)
        if appid:
            steam_map[g["id"]] = (g, appid)

    ptbr_found = 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = {pool.submit(fetch_steam_ptbr, appid): gid for gid, (_, appid) in steam_map.items()}
        for fut in as_completed(futures):
            gid = futures[fut]
            res = fut.result()
            if res:
                steam_map[gid][0]["ptBr"] = res
                ptbr_found += 1

    print(f"Steam official PT-BR detected for {ptbr_found}/{len(steam_map)} Steam-linked games.")

    # Summary stats
    with_dev = sum(1 for g in games if g.get("developer"))
    with_pub = sum(1 for g in games if g.get("publisher"))
    with_ptbr = sum(1 for g in games if g.get("ptBr"))
    print(f"Totals -> developer: {with_dev}/377, publisher: {with_pub}/377, ptBr: {with_ptbr}/377")

    with CATALOG_PATH.open("w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    t0 = time.time()
    main()
    print(f"Done in {time.time() - t0:.1f}s")

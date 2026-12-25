import json
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

CATALOG_PATH = Path(r"C:\Users\Raphael\.gemini\antigravity\scratch\mustplay-hub\public\data\catalog.json")
MC_API_KEY = "1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}


def head_ok(url: str) -> bool:
    try:
        req = urllib.request.Request(url, method="HEAD", headers=HEADERS)
        with urllib.request.urlopen(req, timeout=8) as r:
            return r.status == 200
    except Exception:
        return False


def fetch_mc_cover(slug: str) -> str | None:
    url = f"https://backend.metacritic.com/games/metacritic/{slug}/web?apiKey={MC_API_KEY}"
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=12) as r:
            data = json.loads(r.read().decode("utf-8", "ignore"))
        images = ((data.get("data") or {}).get("item") or {}).get("images") or []
        for img in images:
            bp = img.get("bucketPath")
            if bp:
                cand = f"https://www.metacritic.com/a/img/catalog{bp}"
                if head_ok(cand):
                    return cand
    except Exception:
        pass
    return None


def upgrade_steam_url(url: str) -> str:
    m = re.search(r"steamstatic\.com/store_item_assets/steam/apps/(\d+)/header\.jpg", url)
    if not m:
        return url
    appid = m.group(1)
    for suffix in ("library_600x900_2x.jpg", "library_600x900.jpg"):
        cand = f"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/{suffix}"
        if head_ok(cand):
            return cand
    return url


def main() -> None:
    with CATALOG_PATH.open("r", encoding="utf-8") as f:
        catalog = json.load(f)

    # 1. Fetch verified Metacritic covers for the broken editions
    sm64_ds = fetch_mc_cover("super-mario-64-ds")
    sotc_ps2 = fetch_mc_cover("shadow-of-the-colossus")
    goldeneye_mc = fetch_mc_cover("goldeneye-007")
    print("Fetched MC covers -> SM64 DS:", sm64_ds, "SotC PS2:", sotc_ps2, "GoldenEye:", goldeneye_mc)

    fixed_broken = 0
    steam_urls_to_check = set()

    for g in catalog["games"]:
        for e in g.get("editions", []):
            u = e.get("coverUrl") or ""
            if g["id"] == "super-mario-64" and "DS" in e.get("title", "") and "6-1-32312-13.jpg" in u:
                e["coverUrl"] = sm64_ds or g.get("coverUrl")
                fixed_broken += 1
            elif g["id"] == "shadow-of-the-colossus" and "PlayStation 2" in e.get("title", "") and "6-1-44300-13.jpg" in u:
                e["coverUrl"] = sotc_ps2 or g.get("coverUrl")
                fixed_broken += 1
            elif g["id"] == "goldeneye-007" and "news.xbox.com" in u:
                e["coverUrl"] = goldeneye_mc or g.get("coverUrl")
                fixed_broken += 1
            elif not u:
                e["coverUrl"] = g.get("coverUrl")
                fixed_broken += 1

            u2 = e.get("coverUrl") or ""
            if "steamstatic.com" in u2 and "header.jpg" in u2:
                steam_urls_to_check.add(u2)

    # 2. Upgrade Steam horizontal header.jpg -> vertical library_600x900_2x.jpg in parallel
    upgraded_map = {}
    with ThreadPoolExecutor(max_workers=10) as pool:
        for orig, new_u in zip(steam_urls_to_check, pool.map(upgrade_steam_url, steam_urls_to_check)):
            if new_u != orig:
                upgraded_map[orig] = new_u

    steam_upgraded = 0
    for g in catalog["games"]:
        if g.get("coverUrl") in upgraded_map:
            g["coverUrl"] = upgraded_map[g["coverUrl"]]
        for e in g.get("editions", []):
            if e.get("coverUrl") in upgraded_map:
                e["coverUrl"] = upgraded_map[e["coverUrl"]]
                steam_upgraded += 1

    print(f"Fixed broken/missing covers: {fixed_broken}")
    print(f"Upgraded Steam horizontal banners -> portrait box-art: {steam_upgraded}/{len(steam_urls_to_check)}")

    with CATALOG_PATH.open("w", encoding="utf-8") as f:
        json.dump(catalog, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()

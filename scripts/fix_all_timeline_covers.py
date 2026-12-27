"""Audit and fix missing/logo/wrong covers in public/data/timelines.json using dedicated per-media APIs:
- Steam Store API (games & DLCs, verifying library_600x900 / header)
- Jikan / MyAnimeList API v4 (anime & manga)
- Apple iTunes Search API & Google Books / Open Library (books, comics, movies, series)
- English Wikipedia API (rejecting logos/wordmarks/SVGs)
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TIMELINES_PATH = ROOT / "public" / "data" / "timelines.json"

UA = "MustPlayHubBot/1.0 (https://mustplay-hub.vercel.app; contact@mustplay-hub)"

BAD_FILENAME_WORDS = (
    "logo", "wordmark", "symbol", "emblem", "screenshot", "gameplay",
    "flag", "map", "portrait", "series_logo", "franchise", ".svg.png",
)

# Verified Steam AppIDs for specific games/DLCs that missed or got logos
STEAM_APP_IDS: dict[str, int] = {
    "God of War (2018)": 1593500,
    "DLC Batgirl: A Matter of Family": 367480,
    "DOOM (Ultimate Doom + Sigil I & II)": 2280,
    "Call of Duty: Black Ops II (Futuro)": 202970,
    "Resident Evil 5: Lost in Nightmares": 352000,
}

# Exact Wikipedia page titles for entries where search picked a logo or missed
WIKI_EXACT_PAGES: dict[str, str] = {
    "The Legend of Zelda: Four Swords Adventures": "The Legend of Zelda: Four Swords Adventures",
    "Drakengard": "Drakengard (video game)",
    "Fatal Frame III: The Tormented": "Fatal Frame III: The Tormented",
    "Kirby: Nightmare in Dream Land": "Kirby: Nightmare in Dream Land",
    "Resident Evil: No Escuro Absoluto (Infinite Darkness)": "Resident Evil: Infinite Darkness",
    "Donkey Kong (1981) & Mario Bros. (1983)": "Donkey Kong (1981 video game)",
    "Donkey Kong (Arcade) + Donkey Kong (1994 GB)": "Donkey Kong (1994 video game)",
    "Zone of the Enders: Dolores, i (Eps. 1 a 12)": "Zone of the Enders: Dolores, I",
    "Gravity Rush: Overture (The Animation)": "Gravity Rush 2",
    "Inside Eden's Gate": "Far Cry 5",
    "Bright Falls (Série Web)": "Bright Falls (miniseries)",
    "Grand Theft Auto Advance": "Grand Theft Auto Advance",
    "Final Fantasy VII: The First Soldier": "Final Fantasy VII: The First Soldier",
    "Before Crisis: Final Fantasy VII": "Before Crisis: Final Fantasy VII",
    "God of War: Fallen God": "God of War (comics)",
    "Batman: The Road to Arkham Asylum": "Batman: Arkham Asylum",
    "Doom Comic (HQ de 1996)": "Doom (comic)",
    "Biohazard: The Stage": "Biohazard: The Stage",
}

# Dedicated Jikan (MyAnimeList) search queries for anime & manga
JIKAN_QUERIES: dict[str, tuple[str, str]] = {
    "Drag-on Dragoon: Utahime Five": ("manga", "Drag-On Dragoon: Utahime Five"),
    "Drag-on Dragoon: Shi ni Itaru Aka": ("manga", "Drag-On Dragoon: Shi ni Itaru Aka"),
    "YoRHa: Pearl Harbor Descent Record": ("manga", "YoRHa: Pearl Harbor Descent Record"),
    "Fatal Frame: Shadow Priestess (Zero: Kage Miko)": ("manga", "Zero: Kage Miko"),
    "Zone of the Enders: Dolores, i (Eps. 1 a 12)": ("anime", "Zone of the Enders: Dolores, i"),
    "Zone of the Enders: Dolores, i (Eps. 13 a 26)": ("anime", "Zone of the Enders: Idolo"),
    "Gravity Rush: Overture (The Animation)": ("anime", "Gravity Daze The Animation: Overture"),
    "Resident Evil: No Escuro Absoluto (Infinite Darkness)": ("anime", "Biohazard: Infinite Darkness"),
}

# Dedicated book/comic queries for Google Books / Open Library / iTunes
BOOK_COMIC_QUERIES: dict[str, str] = {
    "Batman: The Road to Arkham Asylum": "Batman Arkham Asylum The Road to Arkham",
    "Batman: Arkham City - End Game": "Batman Arkham City End Game",
    "Batman: Arkham Knight - The Riddler's Gambit": "Batman Arkham Knight The Riddler's Gambit",
    "God of War: Fallen God": "God of War Fallen God",
    "God of War (Dark Horse 2018)": "God of War Dark Horse Roberson",
    "HQ: Ratchet & Clank (DC Comics)": "Ratchet Clank comic T.J. Fixman",
    "Silent Hill: Anne's Story": "Silent Hill Anne's Story",
    "Silent Hill: Cage of Cradle": "Silent Hill Cage of Cradle",
    "On the Way to a Smile": "Final Fantasy VII On the Way to a Smile",
    "The Kids Are Alright: A Turks Side Story": "Final Fantasy VII The Kids Are Alright Turks",
    "Devil May Cry 5: Before the Nightmare": "Devil May Cry 5 Before the Nightmare",
    "YoRHa Boys": "NieR Automata YoRHa Boys",
    "Far Cry: Rite of Passage": "Far Cry Rite of Passage",
    "Final Fantasy XV: Prologue Parting Ways": "Final Fantasy XV Parting Ways",
}


def norm(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


def http_json(url: str, timeout: float = 4.5) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception:
        return None
    return None


def url_ok(url: str, timeout: float = 4.0) -> bool:
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            ct = resp.headers.get("Content-Type", "")
            return resp.status == 200 and ("image" in ct or not ct)
    except Exception:
        return False


def is_suspicious_logo(url: str) -> bool:
    fname = urllib.parse.unquote(url.split("/")[-1]).lower()
    if "rubicon" in fname:
        return False
    return any(w in fname for w in BAD_FILENAME_WORDS)


def steam_cover_by_id(app_id: int) -> str | None:
    for suffix in ("library_600x900.jpg", "header.jpg"):
        u = f"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{app_id}/{suffix}"
        if url_ok(u):
            return u
    return None


def wiki_exact_cover(page_title: str) -> str | None:
    url = (
        "https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1"
        "&prop=pageimages&piprop=thumbnail&pithumbsize=500&pilicense=any"
        f"&titles={urllib.parse.quote(page_title)}"
    )
    data = http_json(url)
    pages = (data or {}).get("query", {}).get("pages", {})
    for p in pages.values():
        thumb = (p.get("thumbnail") or {}).get("source")
        if thumb and not is_suspicious_logo(thumb):
            return thumb
    return None


def jikan_cover(kind: str, query: str) -> str | None:
    url = f"https://api.jikan.moe/v4/{kind}?q={urllib.parse.quote(query)}&limit=3"
    data = http_json(url)
    time.sleep(0.45)  # Jikan rate limit: 3 req/sec
    for item in (data or {}).get("data", []):
        imgs = item.get("images", {}).get("jpg", {})
        cov = imgs.get("large_image_url") or imgs.get("image_url")
        if cov:
            return cov
    return None


def google_books_cover(query: str) -> str | None:
    url = f"https://www.googleapis.com/books/v1/volumes?q={urllib.parse.quote(query)}&maxResults=5"
    data = http_json(url)
    q_toks = {t for t in norm(query).split() if len(t) > 2}
    for item in (data or {}).get("items", []):
        info = item.get("volumeInfo", {})
        title = info.get("title", "") + " " + info.get("subtitle", "")
        t_toks = {t for t in norm(title).split() if len(t) > 2}
        if not t_toks or len(q_toks & t_toks) / max(1, min(len(q_toks), len(t_toks))) < 0.45:
            continue
        links = info.get("imageLinks", {})
        thumb = links.get("thumbnail") or links.get("smallThumbnail")
        if thumb:
            thumb = thumb.replace("http://", "https://").replace("&edge=curl", "")
            return thumb
    return None


def itunes_ebook_cover(query: str) -> str | None:
    url = f"https://itunes.apple.com/search?term={urllib.parse.quote(query)}&media=ebook&limit=5"
    data = http_json(url)
    q_toks = {t for t in norm(query).split() if len(t) > 2}
    for item in (data or {}).get("results", []):
        title = item.get("trackName", "")
        t_toks = {t for t in norm(title).split() if len(t) > 2}
        if not t_toks or len(q_toks & t_toks) / max(1, min(len(q_toks), len(t_toks))) < 0.45:
            continue
        art = item.get("artworkUrl100")
        if art:
            return art.replace("100x100bb", "600x600bb")
    return None


def openlibrary_cover(query: str) -> str | None:
    url = f"https://openlibrary.org/search.json?q={urllib.parse.quote(query)}&limit=5"
    data = http_json(url)
    q_toks = {t for t in norm(query).split() if len(t) > 2}
    for doc in (data or {}).get("docs", []):
        cid = doc.get("cover_i")
        if not cid:
            continue
        t_toks = {t for t in norm(doc.get("title", "")).split() if len(t) > 2}
        if not t_toks or len(q_toks & t_toks) / max(1, min(len(q_toks), len(t_toks))) < 0.45:
            continue
        return f"https://covers.openlibrary.org/b/id/{cid}-L.jpg"
    return None


def main() -> None:
    data = json.loads(TIMELINES_PATH.read_text(encoding="utf-8"))
    fixed = 0
    cleared_logos = 0

    for f in data["franchises"]:
        used_in_franchise: set[str] = set()
        # First clear suspicious logos
        for e in f["entries"]:
            cov = e.get("coverUrl")
            if cov and is_suspicious_logo(cov):
                e.pop("coverUrl", None)
                cleared_logos += 1
            elif cov:
                used_in_franchise.add(cov)

        for e in f["entries"]:
            if e.get("coverUrl"):
                continue
            title = e["title"]
            found: str | None = None

            if title in STEAM_APP_IDS:
                found = steam_cover_by_id(STEAM_APP_IDS[title])

            if not found and title in JIKAN_QUERIES:
                jkind, jq = JIKAN_QUERIES[title]
                found = jikan_cover(jkind, jq)

            if not found and title in BOOK_COMIC_QUERIES:
                bq = BOOK_COMIC_QUERIES[title]
                found = google_books_cover(bq) or itunes_ebook_cover(bq) or openlibrary_cover(bq)

            if not found and title in WIKI_EXACT_PAGES:
                found = wiki_exact_cover(WIKI_EXACT_PAGES[title])

            if found and found not in used_in_franchise:
                e["coverUrl"] = found
                used_in_franchise.add(found)
                fixed += 1
                print(f"  [OK] {f['name']} | {title} -> {found[:75]}")

    TIMELINES_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(len(f["entries"]) for f in data["franchises"])
    with_cov = sum(1 for f in data["franchises"] for e in f["entries"] if e.get("coverUrl"))
    remaining = [
        f"[{e['mediaKind']}] {f['name']} -> {e['title']}"
        for f in data["franchises"]
        for e in f["entries"]
        if not e.get("coverUrl")
    ]
    print(f"\nCleared logos: {cleared_logos} | Fixed: {fixed} | Total covers: {with_cov}/{total}")
    print(f"Remaining without cover ({len(remaining)}):")
    for r in remaining:
        print("  -", r)


if __name__ == "__main__":
    main()

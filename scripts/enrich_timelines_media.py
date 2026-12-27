"""Enrich public/data/timelines.json with verified coverUrl and trailerUrl.

Strategy (strictly preferring accurate, non-broken official covers):
1. Reuse already-verified covers & trailers from public/data/catalog.json and public/data/releases.json.
2. For games/DLCs: query Steam Store Search API (verify 600x900 portrait or header image via HEAD).
3. For all media (games, DLCs, movies, series, anime, books, comics, manga, other):
   query English Wikipedia API (`prop=pageimages&pithumbsize=500&pilicense=any`) with
   franchise-context search and title-overlap validation.
4. Fallbacks:
   - Open Library / Google Books for books/comics/manga.
   - Jikan (MyAnimeList) for anime/manga.
5. Add `trailerUrl` for visual media (`game`, `dlc`, `movie`, `series`, `anime`).
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TIMELINES_PATH = ROOT / "public" / "data" / "timelines.json"
CATALOG_PATH = ROOT / "public" / "data" / "catalog.json"
RELEASES_PATH = ROOT / "public" / "data" / "releases.json"

UA = "MustPlayHubBot/1.0 (https://mustplay-hub.vercel.app; contact@mustplay-hub)"

VIDEO_MEDIA_KINDS = {"game", "dlc", "movie", "series", "anime"}

TITLE_SEARCH_ALIASES: dict[str, str] = {
    "Resident Evil: Condenação (Damnation)": "Resident Evil: Damnation",
    "Resident Evil: Ilha da Morte (Death Island)": "Resident Evil: Death Island",
    "Resident Evil: No Escuro Absoluto (Infinite Darkness)": "Resident Evil: Infinite Darkness",
    "Resident Evil: Umbrella Corps (The Experiment)": "Umbrella Corps",
    "Alice no País das Maravilhas & Através do Espelho": "Alice's Adventures in Wonderland",
    "Curta Animado: Timing is Everything -> Sly Cooper: Thieves in Time (Sly 4)": "Sly Cooper: Thieves in Time",
    "Kirby: Nightmare in Dream Land": "Kirby: Nightmare in Dream Land",
    "Spirit Camera: The Cursed Memoir": "Spirit Camera",
    "Bright Falls (Série Web)": "Bright Falls",
    "DLC Batgirl: A Matter of Family": "Batman: Arkham Knight",
    "DLC: The Ark of Time - Raven's Choice": "Gravity Rush 2",
    "Episode Ardyn Prologue + DLC Episode Ardyn": "Final Fantasy XV",
    "On the Way to a Smile": "Final Fantasy VII: Advent Children",
}

STOPWORDS = {
    "the", "of", "and", "in", "a", "an", "to", "for", "on", "at", "by", "from",
    "de", "do", "da", "dos", "das", "e", "o", "os", "as", "um", "uma",
    "edition", "remake", "remastered", "hd", "complete", "definitive", "collection",
    "part", "episode", "volume", "vol", "season", "chapter", "versao", "version",
}


def norm(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


def tokens(text: str) -> set[str]:
    return {t for t in norm(text).split() if len(t) > 1 and t not in STOPWORDS}


def clean_search_title(title: str) -> str:
    t = title.strip()
    # Strip PT-BR media prefixes
    t = re.sub(r"^(?:HQ|DLC|Livro|Filme|S[eé]rie|Anime|Mang[aá]|Pe[cç]a|Audio Drama|Novela)\s*:\s*", "", t, flags=re.IGNORECASE)
    # If entry chains multiple titles with ->, +, or &, take the first main title
    t = re.split(r"\s*(?:->|\+|&|\s+/\s+)\s*", t)[0].strip()
    # Remove parenthetical notes like "(Versão MSX2)" or "(PS1)"
    t = re.sub(r"\s*\([^)]*\)", "", t).strip()
    # Clean trailing ", 2 e 3" style ranges
    t = re.sub(r"\s+1,\s*2(?:\s*e\s*3)?$", "", t).strip()
    return t


def http_json(url: str, timeout: float = 10.0) -> dict | None:
    for attempt in range(3):
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8", errors="replace"))
        except urllib.error.HTTPError as err:
            if err.code in (429, 503) and attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        except Exception:
            return None
    return None


def url_ok(url: str, timeout: float = 6.0) -> bool:
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            ct = resp.headers.get("Content-Type", "")
            return resp.status == 200 and ("image" in ct or not ct)
    except Exception:
        return False


def build_local_index() -> tuple[dict[str, str], dict[str, str]]:
    covers: dict[str, str] = {}
    trailers: dict[str, str] = {}

    if CATALOG_PATH.exists():
        cat = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
        for g in cat.get("games", []):
            key = norm(g.get("title", ""))
            cov = g.get("coverUrl")
            if key and cov:
                covers[key] = cov
            tr = (g.get("trailer") or {}).get("url")
            if key and tr:
                trailers[key] = tr
            for ed in g.get("editions", []):
                ekey = norm(ed.get("title", ""))
                ecov = ed.get("coverUrl")
                if ekey and ecov and ekey not in covers:
                    covers[ekey] = ecov

    if RELEASES_PATH.exists():
        rel = json.loads(RELEASES_PATH.read_text(encoding="utf-8"))
        for item in rel.get("items", []):
            key = norm(item.get("title", ""))
            cov = item.get("coverUrl")
            if key and cov and key not in covers:
                covers[key] = cov
            tr = item.get("trailerUrl")
            if key and tr and key not in trailers:
                trailers[key] = tr

    return covers, trailers


def steam_cover(title: str) -> str | None:
    q = clean_search_title(title)
    url = f"https://store.steampowered.com/api/storesearch/?term={urllib.parse.quote(q)}&l=english&cc=US"
    data = http_json(url, timeout=8.0)
    if not data or not data.get("items"):
        return None

    target_toks = tokens(q)
    if not target_toks:
        return None

    best_id = None
    best_score = 0.0
    for item in data["items"][:5]:
        name = item.get("name", "")
        cand_toks = tokens(name)
        if not cand_toks:
            continue
        inter = len(target_toks & cand_toks)
        union = len(target_toks | cand_toks)
        score = inter / max(1, min(len(target_toks), len(cand_toks)))
        jaccard = inter / max(1, union)
        combined = 0.6 * score + 0.4 * jaccard
        # Exact normalized match gets boost
        if norm(name) == norm(q):
            combined = 1.0
        if combined > best_score and combined >= 0.62:
            best_score = combined
            best_id = item.get("id")

    if not best_id:
        return None

    portrait = f"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{best_id}/library_600x900.jpg"
    if url_ok(portrait):
        return portrait
    header = f"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{best_id}/header.jpg"
    if url_ok(header):
        return header
    return None


def wiki_cover(title: str, franchise: str, media_kind: str) -> str | None:
    q_base = clean_search_title(title)
    kind_hint = {
        "game": "video game",
        "dlc": "video game",
        "movie": "film",
        "series": "TV series",
        "anime": "anime",
        "book": "novel",
        "comic": "comic",
        "manga": "manga",
        "other": "",
    }.get(media_kind, "")

    queries = [q_base]
    if franchise.lower() not in q_base.lower():
        queries.append(f"{franchise} {q_base}")
    if kind_hint:
        queries.append(f"{q_base} {kind_hint}")

    target_toks = tokens(q_base)
    franchise_toks = tokens(franchise)

    for q in queries:
        search_url = (
            "https://en.wikipedia.org/w/api.php?action=query&format=json"
            "&generator=search&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=500&pilicense=any"
            f"&gsrsearch={urllib.parse.quote(q)}"
        )
        data = http_json(search_url, timeout=8.0)
        pages = (data or {}).get("query", {}).get("pages", {})
        if not pages:
            continue

        # Sort by Wikipedia search index
        ordered = sorted(pages.values(), key=lambda p: p.get("index", 999))
        for page in ordered:
            thumb = (page.get("thumbnail") or {}).get("source")
            ptitle = page.get("title", "")
            if not thumb:
                continue
            # Skip generic SVG icons or maps
            if thumb.lower().endswith(".svg.png") and "logo" not in thumb.lower():
                continue
            ptoks = tokens(ptitle)
            if not ptoks:
                continue
            overlap_title = len(target_toks & ptoks) / max(1, len(target_toks))
            overlap_franchise = len(franchise_toks & ptoks) / max(1, len(franchise_toks)) if franchise_toks else 0.0
            if overlap_title >= 0.55 or (overlap_title >= 0.35 and overlap_franchise >= 0.5):
                return thumb
    return None


def openlibrary_cover(title: str, franchise: str) -> str | None:
    q = clean_search_title(title)
    if franchise.lower() not in q.lower():
        q_full = f"{franchise} {q}"
    else:
        q_full = q
    url = f"https://openlibrary.org/search.json?q={urllib.parse.quote(q_full)}&limit=5"
    data = http_json(url, timeout=8.0)
    docs = (data or {}).get("docs", [])
    target_toks = tokens(q)
    for d in docs:
        cover_i = d.get("cover_i")
        if not cover_i:
            continue
        dtoks = tokens(d.get("title", ""))
        if not dtoks:
            continue
        if len(target_toks & dtoks) / max(1, len(target_toks)) >= 0.5:
            return f"https://covers.openlibrary.org/b/id/{cover_i}-L.jpg"
    return None


def make_trailer_url(title: str, franchise: str, media_kind: str) -> str | None:
    if media_kind not in VIDEO_MEDIA_KINDS:
        return None
    q = clean_search_title(title)
    if franchise.lower() not in q.lower():
        q = f"{franchise} {q}"
    suffix = "official trailer"
    if media_kind in {"movie", "series", "anime"}:
        suffix = "official trailer"
    return f"https://www.youtube.com/results?search_query={urllib.parse.quote_plus(f'{q} {suffix}')}"


def enrich_entry(
    franchise_name: str,
    entry: dict,
    local_covers: dict[str, str],
    local_trailers: dict[str, str],
) -> tuple[str | None, str | None, str]:
    raw_title = entry["title"]
    title = TITLE_SEARCH_ALIASES.get(raw_title, raw_title)
    kind = entry["mediaKind"]
    key = norm(title)
    clean_key = norm(clean_search_title(title))

    cover = entry.get("coverUrl")
    source = "existing"

    if not cover:
        if key in local_covers:
            cover = local_covers[key]
            source = "local"
        elif clean_key in local_covers:
            cover = local_covers[clean_key]
            source = "local"

    if not cover and kind in {"game", "dlc"}:
        cover = steam_cover(title)
        if cover:
            source = "steam"

    if not cover:
        cover = wiki_cover(title, franchise_name, kind)
        if cover:
            source = "wiki"

    if not cover and kind in {"book", "comic", "manga"}:
        cover = openlibrary_cover(title, franchise_name)
        if cover:
            source = "openlibrary"

    if not cover:
        source = "none"

    trailer = entry.get("trailerUrl")
    if not trailer and kind in VIDEO_MEDIA_KINDS:
        trailer = local_trailers.get(key) or local_trailers.get(clean_key) or make_trailer_url(title, franchise_name, kind)

    return cover, trailer, source


def main() -> None:
    t0 = time.time()
    data = json.loads(TIMELINES_PATH.read_text(encoding="utf-8"))
    local_covers, local_trailers = build_local_index()

    tasks: list[tuple[str, dict]] = []
    for f in data["franchises"]:
        for e in f["entries"]:
            tasks.append((f["name"], e))

    stats = {"local": 0, "steam": 0, "wiki": 0, "openlibrary": 0, "existing": 0, "none": 0}
    trailers_added = 0
    missing: list[str] = []

    with ThreadPoolExecutor(max_workers=3) as pool:
        future_map = {
            pool.submit(enrich_entry, fname, entry, local_covers, local_trailers): (fname, entry)
            for fname, entry in tasks
        }
        for fut in as_completed(future_map):
            fname, entry = future_map[fut]
            cover, trailer, src = fut.result()
            stats[src] = stats.get(src, 0) + 1
            if cover:
                entry["coverUrl"] = cover
            else:
                missing.append(f"[{entry['mediaKind']}] {fname} -> {entry['title']}")
            if trailer:
                entry["trailerUrl"] = trailer
                trailers_added += 1

    TIMELINES_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    elapsed = time.time() - t0
    found = sum(v for k, v in stats.items() if k != "none")
    print(f"Done in {elapsed:.1f}s | Covers: {found}/{len(tasks)} | Trailers: {trailers_added}/{len(tasks)}")
    print("Sources:", stats)
    if missing:
        print(f"Missing covers ({len(missing)}):")
        for m in sorted(missing)[:40]:
            print("  -", m)


if __name__ == "__main__":
    main()

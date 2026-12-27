"""Clean and enrich public/data/timelines.json with accurate coverUrl and trailerUrl.

Fixes:
- Never match non-game media (comics, books, movies, anime, series, audio dramas) against game-only catalog covers.
- Never let a different-year reboot (e.g. God of War 2005 vs 2018) inherit the wrong year's cover.
- Deduplicate covers within each franchise so unrelated entries never repeat the same cover image.
- Rebuild all trailerUrls cleanly: reuse verified YouTube trailer URLs from catalog.json/releases.json when available,
  otherwise generate clean YouTube search queries without umbrella franchise prefixes or PT-BR notes.
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TIMELINES_PATH = ROOT / "public" / "data" / "timelines.json"
CATALOG_PATH = ROOT / "public" / "data" / "catalog.json"
RELEASES_PATH = ROOT / "public" / "data" / "releases.json"

UA = "MustPlayHubBot/1.0 (https://mustplay-hub.vercel.app; contact@mustplay-hub)"

VIDEO_MEDIA_KINDS = {"game", "dlc", "movie", "series", "anime"}

STOPWORDS = {
    "the", "of", "and", "in", "a", "an", "to", "for", "on", "at", "by", "from",
    "de", "do", "da", "dos", "das", "e", "o", "os", "as", "um", "uma",
    "edition", "remake", "remastered", "hd", "complete", "definitive", "collection",
    "part", "episode", "volume", "vol", "season", "chapter", "versao", "version",
}

TITLE_SEARCH_ALIASES: dict[str, str] = {
    "Resident Evil: Condenação (Damnation)": "Resident Evil: Damnation",
    "Resident Evil: Ilha da Morte (Death Island)": "Resident Evil: Death Island",
    "Resident Evil: No Escuro Absoluto (Infinite Darkness)": "Resident Evil: Infinite Darkness",
    "Resident Evil: Umbrella Corps (The Experiment)": "Umbrella Corps",
    "Resident Evil (Incidente da Mansão)": "Resident Evil (1996 video game)",
    "Alice no País das Maravilhas & Através do Espelho": "Alice's Adventures in Wonderland",
    "Curta Animado: Timing is Everything -> Sly Cooper: Thieves in Time (Sly 4)": "Sly Cooper: Thieves in Time",
    "Spirit Camera: The Cursed Memoir": "Spirit Camera",
    "Bright Falls (Série Web)": "Bright Falls",
    "God of War (2005)": "God of War (2005 video game)",
    "God of War (2018)": "God of War (2018 video game)",
    "God of War (DC Comics 2010)": "God of War (comics)",
    "God of War (Dark Horse 2018)": "God of War (2018 comic)",
    "Batman: Arkham City (Minissérie de Paul Dini)": "Batman: Arkham City (comic book)",
    "Metal Gear (Versão MSX2)": "Metal Gear (video game)",
    "Metal Gear 2: Solid Snake (MSX2)": "Metal Gear 2: Solid Snake",
}


def norm(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


def extract_year(text: str) -> int | None:
    m = re.search(r"\b(19[89]\d|20[0-2]\d)\b", text)
    return int(m.group(1)) if m else None


def tokens(text: str) -> set[str]:
    return {t for t in norm(text).split() if len(t) > 1 and t not in STOPWORDS}


def clean_search_title(title: str) -> str:
    t = title.strip()
    t = re.sub(r"^(?:HQ|DLC|Livro|Filme|S[eé]rie|Anime|Mang[aá]|Pe[cç]a|Audio Drama|Novela|Curta Animado)\s*:\s*", "", t, flags=re.IGNORECASE)
    t = re.split(r"\s*(?:->|\+|&|\s+/\s+)\s*", t)[0].strip()
    t = re.sub(r"\s*\([^)]*\)", "", t).strip()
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


def build_local_index() -> tuple[dict[str, tuple[str, int | None]], dict[str, str]]:
    covers: dict[str, tuple[str, int | None]] = {}
    trailers: dict[str, str] = {}

    if CATALOG_PATH.exists():
        cat = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
        for g in cat.get("games", []):
            key = norm(g.get("title", ""))
            gyear = g.get("year")
            cov = g.get("coverUrl")
            if key and cov:
                covers[key] = (cov, gyear)
            # Extract real trailer from first edition if present
            for ed in g.get("editions", []):
                tr = ed.get("trailer") or {}
                turl = tr.get("sourceUrl") or tr.get("src")
                if key and turl and "youtube.com" in turl and key not in trailers:
                    trailers[key] = turl
                ekey = norm(ed.get("title", ""))
                ecov = ed.get("coverUrl")
                if ekey and ecov and ekey not in covers:
                    covers[ekey] = (ecov, ed.get("year") or gyear)

    if RELEASES_PATH.exists():
        rel = json.loads(RELEASES_PATH.read_text(encoding="utf-8"))
        for item in rel.get("items", []):
            key = norm(item.get("title", ""))
            cov = item.get("coverUrl")
            if key and cov and key not in covers:
                covers[key] = (cov, None)
            tr = item.get("trailerUrl")
            if key and tr and key not in trailers:
                trailers[key] = tr

    return covers, trailers


def wiki_cover_strict(title: str, media_kind: str) -> str | None:
    q_base = TITLE_SEARCH_ALIASES.get(title, clean_search_title(title))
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
    if kind_hint and kind_hint.lower() not in q_base.lower():
        queries.append(f"{q_base} {kind_hint}")

    target_toks = tokens(q_base)
    if not target_toks:
        return None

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

        ordered = sorted(pages.values(), key=lambda p: p.get("index", 999))
        for page in ordered:
            thumb = (page.get("thumbnail") or {}).get("source")
            ptitle = page.get("title", "")
            if not thumb:
                continue
            if thumb.lower().endswith(".svg.png"):
                continue
            ptoks = tokens(ptitle)
            if not ptoks:
                continue
            # Strict overlap on the SPECIFIC work's tokens (not just franchise name)
            overlap = len(target_toks & ptoks) / max(1, len(target_toks))
            if overlap >= 0.72:
                return thumb
    return None


def build_clean_trailer_url(title: str, media_kind: str, local_trailers: dict[str, str]) -> str | None:
    if media_kind not in VIDEO_MEDIA_KINDS:
        return None
    alias_title = TITLE_SEARCH_ALIASES.get(title, title)
    clean_q = clean_search_title(alias_title)
    key = norm(clean_q)

    # Reuse direct catalog/releases YouTube URL only for games/DLCs with matching title
    if media_kind in {"game", "dlc"} and key in local_trailers:
        return local_trailers[key]

    suffix = {
        "game": "official game trailer",
        "dlc": "official dlc trailer",
        "movie": "official movie trailer",
        "series": "official series trailer",
        "anime": "official anime trailer",
    }.get(media_kind, "official trailer")

    return f"https://www.youtube.com/results?search_query={urllib.parse.quote_plus(f'{clean_q} {suffix}')}"


def main() -> None:
    t0 = time.time()
    data = json.loads(TIMELINES_PATH.read_text(encoding="utf-8"))
    local_covers, local_trailers = build_local_index()

    to_refetch: list[tuple[str, dict]] = []
    cleared_dups = 0
    trailers_fixed = 0

    for f in data["franchises"]:
        # 1. Strip wrong local covers from non-game media or mismatched years
        for e in f["entries"]:
            kind = e["mediaKind"]
            title = e["title"]
            eyear = extract_year(title)
            cov = e.get("coverUrl", "")

            if kind not in {"game", "dlc"} and ("metacritic.com" in cov or "steamstatic.com" in cov):
                e.pop("coverUrl", None)
                to_refetch.append((f["name"], e))
            elif title in TITLE_SEARCH_ALIASES and kind in {"game", "movie", "series", "comic"}:
                # Re-verify aliased titles cleanly
                e.pop("coverUrl", None)
                to_refetch.append((f["name"], e))
            elif kind in {"game", "dlc"} and eyear is not None:
                # Verify year against local catalog if it came from metacritic
                k = norm(clean_search_title(title))
                if k in local_covers:
                    lcov, lyear = local_covers[k]
                    if cov == lcov and lyear is not None and abs(eyear - lyear) >= 4:
                        e.pop("coverUrl", None)
                        to_refetch.append((f["name"], e))

        # 2. Detect duplicate coverUrls inside the same franchise
        counts = Counter(e.get("coverUrl") for e in f["entries"] if e.get("coverUrl"))
        for url, cnt in counts.items():
            if cnt <= 1:
                continue
            group = [e for e in f["entries"] if e.get("coverUrl") == url]
            # Allow genuine 1st/2nd half split of exact same game (e.g. RE3 1ª Metade / 2ª Metade)
            base_names = {norm(clean_search_title(e["title"])) for e in group}
            if len(base_names) == 1 and all(e["mediaKind"] == "game" for e in group):
                continue

            # Keep cover ONLY on the entry whose title tokens best match the URL filename; clear the rest
            url_toks = tokens(urllib.parse.unquote(url.split("/")[-1]))
            group.sort(
                key=lambda e: (
                    1 if e["mediaKind"] == "game" else 0,
                    len(tokens(e["title"]) & url_toks),
                    -len(e["title"]),
                ),
                reverse=True,
            )
            for dup_entry in group[1:]:
                dup_entry.pop("coverUrl", None)
                cleared_dups += 1
                if (f["name"], dup_entry) not in to_refetch:
                    to_refetch.append((f["name"], dup_entry))

        # 3. Rebuild ALL trailerUrls cleanly
        for e in f["entries"]:
            new_trailer = build_clean_trailer_url(e["title"], e["mediaKind"], local_trailers)
            if new_trailer:
                e["trailerUrl"] = new_trailer
                trailers_fixed += 1
            else:
                e.pop("trailerUrl", None)

    # Deduplicate to_refetch list by entry object id
    seen_ids: set[int] = set()
    unique_refetch: list[tuple[str, dict]] = []
    for fname, e in to_refetch:
        if id(e) not in seen_ids:
            seen_ids.add(id(e))
            unique_refetch.append((fname, e))

    refetched_ok = 0
    with ThreadPoolExecutor(max_workers=3) as pool:
        futs = {
            pool.submit(wiki_cover_strict, e["title"], e["mediaKind"]): (fname, e)
            for fname, e in unique_refetch
        }
        for fut in as_completed(futs):
            fname, e = futs[fut]
            cov = fut.result()
            if cov:
                e["coverUrl"] = cov
                refetched_ok += 1

    # Final pass: ensure zero accidental duplicate covers were reintroduced
    for f in data["franchises"]:
        seen_urls: set[str] = set()
        for e in f["entries"]:
            cov = e.get("coverUrl")
            if not cov:
                continue
            # Allow exact same game split in 2 halves (RE3)
            if cov in seen_urls and "Metade" not in e["title"]:
                e.pop("coverUrl", None)
            else:
                seen_urls.add(cov)

    TIMELINES_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    total = sum(len(f["entries"]) for f in data["franchises"])
    with_cov = sum(1 for f in data["franchises"] for e in f["entries"] if e.get("coverUrl"))
    print(
        f"Done in {time.time() - t0:.1f}s | Cleared dups: {cleared_dups} | Refetched strict: {refetched_ok}/{len(unique_refetch)} "
        f"| Covers: {with_cov}/{total} | Trailers rebuilt: {trailers_fixed}"
    )


if __name__ == "__main__":
    main()

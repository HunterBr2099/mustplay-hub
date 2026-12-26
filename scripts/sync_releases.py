"""Coleta os Grandes Lançamentos (Próximos mais aguardados via Steam Top Wishlisted +
Maiores Recém-Lançados do ano via Metacritic) e salva em public/data/releases.json.
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

RELEASES_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "releases.json"
MC_API_KEY = "1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json",
}

SKIP_RECENT = re.compile(
    r"\b(collection|trilogy|bundle|deluxe edition|gold edition|complete edition|expansion|dlc|remastered|switch 2 edition)\b",
    re.I,
)


def norm_title(raw: str) -> str:
    s = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


def fetch_json(url: str, timeout: int = 15, extra_headers: dict[str, str] | None = None) -> Any:
    hdrs = dict(HEADERS)
    if extra_headers:
        hdrs.update(extra_headers)
    try:
        req = urllib.request.Request(url, headers=hdrs)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8", "ignore"))
    except Exception:
        return None


def head_ok(url: str) -> bool:
    try:
        req = urllib.request.Request(url, method="HEAD", headers=HEADERS)
        with urllib.request.urlopen(req, timeout=6) as r:
            return r.status == 200
    except Exception:
        return False


def translate_ptbr(text: str) -> str:
    text = (text or "").strip()
    if not text:
        return ""
    try:
        q = urllib.parse.quote(text[:1500])
        url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=pt&dt=t&q={q}"
        req = urllib.request.Request(url, headers={"User-Agent": HEADERS["User-Agent"]})
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8", "ignore"))
        return "".join(seg[0] for seg in data[0] if seg and seg[0]).strip()
    except Exception:
        return text


def parse_steam_release_date(raw_date: str) -> str | None:
    """Converte datas como '19 Nov, 2026' ou 'Nov 19, 2026' em YYYY-MM-DD quando possível."""
    raw = (raw_date or "").strip()
    for fmt in ("%d %b, %Y", "%b %d, %Y", "%d %B, %Y", "%B %d, %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    return None


def fetch_steam_upcoming_item(appid: str, rank: int, fallback_name: str) -> dict[str, Any] | None:
    d_en = fetch_json(f"https://store.steampowered.com/api/appdetails?appids={appid}&l=english")
    entry_en = (d_en or {}).get(str(appid)) or {}
    if not entry_en.get("success"):
        return None
    info_en = entry_en.get("data") or {}
    if info_en.get("type") not in ("game", None):
        return None

    # Tenta pegar descrição nativa em PT-BR da Steam
    d_pt = fetch_json(f"https://store.steampowered.com/api/appdetails?appids={appid}&l=brazilian")
    info_pt = ((d_pt or {}).get(str(appid)) or {}).get("data") or {}

    title = (info_en.get("name") or fallback_name).strip()
    rel = info_en.get("release_date") or {}
    raw_date_en = (rel.get("date") or "TBA").strip()
    raw_date_pt = ((info_pt.get("release_date") or {}).get("date") or raw_date_en).strip()
    iso_date = parse_steam_release_date(raw_date_en)
    coming_soon = bool(rel.get("coming_soon", True))

    # Capa vertical oficial da Steam (600x900) com fallback para header
    portrait = f"https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/library_600x900_2x.jpg"
    cover_url = portrait if head_ok(portrait) else (info_en.get("header_image") or portrait)

    devs = info_en.get("developers") or []
    pubs = info_en.get("publishers") or []
    genres = [g.get("description") for g in (info_pt.get("genres") or info_en.get("genres") or []) if g.get("description")]

    langs = info_en.get("supported_languages") or ""
    pt_br: str | None = None
    m_pt = re.search(r"Portuguese\s*-\s*Brazil([^,]*)", langs, re.I)
    if m_pt:
        pt_br = "dubbed" if "*" in m_pt.group(1) else "subtitled"

    synopsis_en = re.sub(r"<[^>]+>", " ", info_en.get("short_description") or "").strip()
    synopsis_pt = re.sub(r"<[^>]+>", " ", info_pt.get("short_description") or "").strip()
    if not synopsis_pt or synopsis_pt == synopsis_en:
        synopsis_pt = translate_ptbr(synopsis_en) if synopsis_en else ""

    platforms = ["PC"]
    if (info_en.get("platforms") or {}).get("mac"):
        platforms.append("Mac")

    return {
        "id": f"steam-{appid}",
        "title": title,
        "kind": "upcoming" if coming_soon else "recent",
        "wishlistRank": rank,
        "releaseDate": iso_date,
        "releaseLabelPt": raw_date_pt,
        "releaseLabelEn": raw_date_en,
        "platforms": platforms,
        "genre": ", ".join(genres[:2]) if genres else "Ação e aventura",
        "developer": devs[0] if devs else None,
        "publisher": pubs[0] if pubs else None,
        "coverUrl": cover_url,
        "synopsis": synopsis_pt or synopsis_en,
        "synopsisEn": synopsis_en,
        "metascore": (info_en.get("metacritic") or {}).get("score"),
        "userScore": None,
        "ptBr": pt_br,
        "steamAppId": appid,
        "storeUrl": f"https://store.steampowered.com/app/{appid}/",
        "itadUrl": f"https://isthereanydeal.com/steam/app/{appid}/",
        "metacriticUrl": (info_en.get("metacritic") or {}).get("url"),
        "trailerUrl": f"https://www.youtube.com/results?search_query={urllib.parse.quote(title + ' official trailer')}",
        "source": "steam-wishlist",
    }


def fetch_steam_top_wishlisted(limit: int = 36) -> list[dict[str, Any]]:
    url = f"https://store.steampowered.com/search/results/?query&start=0&count={limit}&filter=popularwishlist&category1=998&json=1"
    data = fetch_json(url)
    raw_items = (data or {}).get("items") or []

    targets: list[tuple[str, int, str]] = []
    for idx, it in enumerate(raw_items, 1):
        logo = it.get("logo") or ""
        m = re.search(r"/apps/(\d+)/", logo)
        if m:
            targets.append((m.group(1), idx, it.get("name") or ""))

    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(fetch_steam_upcoming_item, appid, rank, name) for appid, rank, name in targets]
        for fut in as_completed(futs):
            res = fut.result()
            if res:
                results.append(res)

    results.sort(key=lambda x: x.get("wishlistRank") or 999)
    return results


def fetch_metacritic_recent_highlights() -> list[dict[str, Any]]:
    year = datetime.now(timezone.utc).year
    url = (
        "https://backend.metacritic.com/finder/metacritic/web"
        f"?sortBy=-metaScore&productType=games&releaseYearMin={year}&releaseYearMax={year}"
        f"&page=1&offset=0&limit=48&apiKey={MC_API_KEY}"
    )
    data = fetch_json(url, extra_headers={"Referer": "https://www.metacritic.com/"})
    items = ((data or {}).get("data") or {}).get("items") or []

    results: list[dict[str, Any]] = []
    seen: set[str] = set()
    for it in items:
        title = (it.get("title") or "").strip()
        cs = it.get("criticScoreSummary") or {}
        ms = cs.get("score")
        if not title or ms is None or int(ms) < 82:
            continue
        if it.get("type") == "dlc" or SKIP_RECENT.search(title):
            continue
        nt = norm_title(title)
        if nt in seen:
            continue
        seen.add(nt)

        slug = it.get("slug") or re.sub(r"[^a-z0-9]+", "-", nt).strip("-")
        rel_date = str(it.get("releaseDate") or "")
        iso_date = rel_date[:10] if re.match(r"\d{4}-\d{2}-\d{2}", rel_date) else None

        cover_url = None
        for im in it.get("images") or []:
            if im.get("bucketPath"):
                cover_url = f"https://www.metacritic.com/a/img/catalog{im['bucketPath']}"
                break

        platforms = [
            p.get("name").replace("Xbox Series X", "Xbox Series X|S")
            for p in (it.get("platforms") or [])
            if p.get("name")
        ]
        genres = [g.get("name") for g in (it.get("genres") or []) if g.get("name")]
        desc_en = (it.get("description") or "").strip()
        desc_pt = translate_ptbr(desc_en) if desc_en else ""

        # User score
        us_data = fetch_json(
            f"https://backend.metacritic.com/reviews/metacritic/user/games/{slug}/stats/web?apiKey={MC_API_KEY}",
            extra_headers={"Referer": "https://www.metacritic.com/"},
        )
        us_raw = (((us_data or {}).get("data") or {}).get("item") or {}).get("score")
        user_score = None
        if us_raw is not None:
            try:
                f = float(us_raw)
                user_score = round(f / 10.0, 1) if f > 10 else round(f, 1)
            except Exception:
                pass

        results.append({
            "id": f"mc-{slug}",
            "title": title,
            "kind": "recent",
            "wishlistRank": None,
            "releaseDate": iso_date,
            "releaseLabelPt": iso_date or str(year),
            "releaseLabelEn": iso_date or str(year),
            "platforms": platforms or ["Multiplataforma"],
            "genre": ", ".join(genres[:2]) if genres else "Ação e aventura",
            "developer": None,
            "publisher": None,
            "coverUrl": cover_url,
            "synopsis": desc_pt or desc_en,
            "synopsisEn": desc_en,
            "metascore": int(ms),
            "userScore": user_score,
            "ptBr": None,
            "steamAppId": None,
            "storeUrl": f"https://www.metacritic.com/game/{slug}/",
            "itadUrl": f"https://isthereanydeal.com/game/{slug}/info/",
            "metacriticUrl": f"https://www.metacritic.com/game/{slug}/",
            "trailerUrl": f"https://www.youtube.com/results?search_query={urllib.parse.quote(title + ' official trailer')}",
            "source": "metacritic-recent",
        })
        if len(results) >= 24:
            break

    return results


def main() -> None:
    t0 = time.time()
    print("Buscando Top Mais Aguardados (Steam Popular Wishlist)...")
    upcoming = fetch_steam_top_wishlisted(limit=36)
    print(f"  -> {len(upcoming)} próximos lançamentos coletados.")

    print("Buscando Maiores Recém-Lançados do ano (Metacritic 82+)...")
    recent = fetch_metacritic_recent_highlights()
    print(f"  -> {len(recent)} destaques recém-lançados coletados.")

    # Deduplica entre upcoming e recent
    seen_norms = {norm_title(x["title"]) for x in upcoming}
    combined = list(upcoming)
    for r in recent:
        if norm_title(r["title"]) not in seen_norms:
            combined.append(r)
            seen_norms.add(norm_title(r["title"]))

    payload = {
        "meta": {
            "updatedAt": datetime.now(timezone.utc).isoformat(),
            "total": len(combined),
            "upcomingCount": sum(1 for x in combined if x["kind"] == "upcoming"),
            "recentCount": sum(1 for x in combined if x["kind"] == "recent"),
        },
        "items": combined,
    }
    RELEASES_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Salvo em {RELEASES_PATH} ({len(combined)} itens) em {time.time() - t0:.1f}s.")


if __name__ == "__main__":
    main()

"""Pipeline automatizado e multiplataforma (Windows/Linux) para manter public/data/catalog.json 100% atualizado.

1. Consulta a API publica do Metacritic para:
   - Top Criticos (sortBy=-metaScore, Metascore >= 90)
   - Top Usuarios (sortBy=-userScore, User Score >= 8.5)
2. Ignora DLCs, expansoes, pacotes/coletaneas, episodios isolados e duplicatas ja presentes.
3. Atualiza metascore, criticCount, userScore, userCount e combinedScore de TODOS os jogos existentes.
4. Para jogos novos (Criticos 90+ ou Usuarios 8.5+), busca capa, developer/publisher, notas,
   tempos do HowLongToBeat e traducao da sinopse para PT-BR (mantendo synopsisEn).
5. Atualiza catalog.meta (updatedAt, metacriticSyncedAt, totalGames, withHltb, withRecomp).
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

CATALOG_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "catalog.json"
MC_API_KEY = "1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json",
    "Referer": "https://www.metacritic.com/",
}

SKIP_TITLE_PATTERNS = re.compile(
    r"(\b("
    r"collection|collector's edition|trilogy|anthology|all-stars|orange box|bundle|double pack|dlc pack|box set|"
    r"quadrilogy|complete saga|master collection|legacy collection|anniversary collection|"
    r"legendary edition|compilation|expansion pass|season pass|starter pack|expansion|"
    r"gold edition|ultimate edition|voidheart edition|god of war saga|hd 2\.5 remix|hd 1\.5|"
    r"shadow of the erdtree|blood and wine|hearts of stone|phantom liberty|"
    r"the lost and damned|ballad of gay tony|shivering isles|undead nightmare|"
    r"frozen wilds|separate ways|brood war|lord of destruction|throne of bhaal|"
    r"wrath of the lich king|burning crusade|cataclysm|shadowbringers|endwalker|dawntrail|"
    r"iceborne|sunbreak|left behind|burial at sea|minerva's den|knife of dunwall|"
    r"artorias of the abyss|old hunters|ringed city|ashes of ariandel|"
    r"twilight of the arnor|dark avatar|revelations|repentance|sea of sorrow|echoes of the eye|"
    r"the frozen throne|the shadow of death|armageddon's blade|the titans|beyond the sword|"
    r"restless dreams|integral|cory in the house|crap attack|"
    r"nintendo switch 2 edition|remastered|definitive edition|director's cut|royal|golden|"
    r"complete edition|goty|game of the year"
    r")\b|-\s*act\s+[ivx0-9]+\b|\bepisode\s+\d+\b|\s\+\s|^calculator$|^drowning\b)",
    re.I,
)


def norm_title(raw: str) -> str:
    s = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    s = re.sub(r"^the\s+", "", s)
    return s


def slugify(raw: str) -> str:
    s = unicodedata.normalize("NFKD", raw).encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-") or "game"


def extract_mc_slug(game: dict[str, Any]) -> str | None:
    scores = game.get("scores") or {}
    for u in (scores.get("criticUrl"), scores.get("userUrl")):
        if u:
            m = re.search(r"metacritic\.com/game/([^/?#]+)", u)
            if m:
                return m.group(1)
    for lk in game.get("officialLinks") or []:
        m = re.search(r"metacritic\.com/game/([^/?#]+)", lk.get("url") or "")
        if m:
            return m.group(1)
    return None


def fetch_json(url: str, timeout: int = 15, extra_headers: dict[str, str] | None = None) -> dict[str, Any] | None:
    hdrs = dict(HEADERS)
    if extra_headers:
        hdrs.update(extra_headers)
    try:
        req = urllib.request.Request(url, headers=hdrs)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8", "ignore"))
    except Exception:
        return None


def translate_ptbr(text: str) -> str:
    text = (text or "").strip()
    if not text:
        return ""
    try:
        q = urllib.parse.quote(text[:1800])
        url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=pt&dt=t&q={q}"
        req = urllib.request.Request(url, headers={"User-Agent": HEADERS["User-Agent"]})
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", "ignore"))
        return "".join(seg[0] for seg in data[0] if seg and seg[0]).strip()
    except Exception:
        return text


def fetch_mc_details(slug: str) -> dict[str, Any]:
    url = f"https://backend.metacritic.com/games/metacritic/{slug}/web?apiKey={MC_API_KEY}"
    data = fetch_json(url)
    item = ((data or {}).get("data") or {}).get("item") or {}
    companies = (item.get("production") or {}).get("companies") or []
    dev = next((c.get("name") for c in companies if "developer" in (c.get("typeName") or "").lower() and c.get("name")), None)
    pub = next((c.get("name") for c in companies if "publisher" in (c.get("typeName") or "").lower() and c.get("name")), None)
    cover = None
    for im in item.get("images") or []:
        if im.get("bucketPath"):
            cover = f"https://www.metacritic.com/a/img/catalog{im['bucketPath']}"
            break
    platforms = [p.get("name") for p in (item.get("platforms") or []) if p.get("name")]
    desc = (item.get("description") or "").strip()
    cs = item.get("criticScoreSummary") or {}
    metascore = int(cs["score"]) if cs.get("score") is not None else None
    critic_count = int(cs["reviewCount"]) if cs.get("reviewCount") is not None else None
    return {
        "developer": dev,
        "publisher": pub,
        "cover": cover,
        "platforms": platforms,
        "description": desc,
        "metascore": metascore,
        "criticCount": critic_count,
    }


def fetch_mc_user_score(slug: str) -> tuple[float | None, int | None]:
    url = f"https://backend.metacritic.com/reviews/metacritic/user/games/{slug}/stats/web?apiKey={MC_API_KEY}"
    data = fetch_json(url)
    item = ((data or {}).get("data") or {}).get("item") or {}
    score = item.get("score")
    count = item.get("reviewCount")
    if score is not None:
        try:
            f = float(score)
            if f > 10:
                f = round(f / 10.0, 1)
            return round(f, 1), int(count) if count is not None else None
        except Exception:
            pass
    return None, None


def fmt_hours(sec: int | float | None) -> tuple[str, float | None]:
    if not sec or sec <= 0:
        return "sem dado", None
    hrs = sec / 3600.0
    h_int = int(hrs)
    m_int = int(round((hrs - h_int) * 60))
    if m_int == 60:
        h_int += 1
        m_int = 0
    label = f"{h_int} h {m_int:02d} min" if m_int else f"{h_int} h"
    return label, round(hrs, 2)


def get_hltb_token() -> str | None:
    url = f"https://howlongtobeat.com/api/search/site/init?t={int(time.time() * 1000)}"
    data = fetch_json(url, extra_headers={"Referer": "https://howlongtobeat.com/", "Origin": "https://howlongtobeat.com"})
    return (data or {}).get("token")


def fetch_hltb(title: str, token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    clean = re.sub(r"[^a-zA-Z0-9\s]", " ", title).strip()
    payload = json.dumps({
        "searchType": "games",
        "searchTerms": clean.split(),
        "searchPage": 1,
        "size": 5,
        "searchOptions": {
            "games": {
                "userId": 0,
                "platform": "",
                "sortCategory": "popular",
                "rangeCategory": "main",
                "rangeTime": {"min": None, "max": None},
                "gameplay": {"perspective": "", "flow": "", "genre": "", "difficulty": ""},
                "rangeYear": {"min": "", "max": ""},
                "modifier": "",
            }
        },
    }).encode("utf-8")
    try:
        req = urllib.request.Request(
            "https://howlongtobeat.com/api/search/site",
            data=payload,
            headers={
                "User-Agent": HEADERS["User-Agent"],
                "Content-Type": "application/json",
                "Referer": "https://howlongtobeat.com/",
                "Origin": "https://howlongtobeat.com",
                "x-auth-token": token,
            },
        )
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", "ignore"))
        rows = data.get("data") or []
        if not rows:
            return None
        best = rows[0]
        m_lbl, m_h = fmt_hours(best.get("comp_main"))
        ms_lbl, ms_h = fmt_hours(best.get("comp_plus"))
        c_lbl, c_h = fmt_hours(best.get("comp_100"))
        a_lbl, a_h = fmt_hours(best.get("comp_all"))
        gid = best.get("game_id")
        return {
            "main": m_lbl,
            "mainHours": m_h,
            "mainSides": ms_lbl,
            "mainSidesHours": ms_h,
            "completionist": c_lbl,
            "completionistHours": c_h,
            "allPlayStyles": a_lbl,
            "allPlayStylesHours": a_h,
            "url": f"https://howlongtobeat.com/game/{gid}" if gid else None,
            "note": None,
        }
    except Exception:
        return None


def recompute_combined(scores: dict[str, Any]) -> None:
    m = scores.get("metascore")
    u = scores.get("userScore")
    if m is not None and u is not None:
        scores["combinedScore"] = round((float(m) + float(u) * 10.0) / 2.0, 2)
    elif m is not None:
        scores["combinedScore"] = float(m)
    elif u is not None:
        scores["combinedScore"] = round(float(u) * 10.0, 2)


def refresh_existing_scores(games: list[dict[str, Any]]) -> tuple[int, int]:
    """Atualiza metascore, criticCount, userScore e userCount de todos os jogos existentes."""
    slug_items = []
    for g in games:
        slug = extract_mc_slug(g)
        if slug:
            slug_items.append((g, slug))

    def worker(item: tuple[dict[str, Any], str]) -> tuple[dict[str, Any], dict[str, Any], tuple[float | None, int | None]]:
        g, slug = item
        det = fetch_mc_details(slug)
        us = fetch_mc_user_score(slug)
        return g, det, us

    crit_updated = 0
    user_updated = 0
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = [pool.submit(worker, it) for it in slug_items]
        for fut in as_completed(futures):
            g, det, (u_score, u_count) = fut.result()
            sc = g["scores"]
            if det["metascore"] is not None:
                if sc.get("metascore") != det["metascore"] or (det["criticCount"] and sc.get("criticCount") != det["criticCount"]):
                    sc["metascore"] = det["metascore"]
                    if det["criticCount"] is not None:
                        sc["criticCount"] = det["criticCount"]
                    crit_updated += 1
            if u_score is not None:
                if sc.get("userScore") != u_score or (u_count and sc.get("userCount") != u_count):
                    sc["userScore"] = u_score
                    if u_count is not None:
                        sc["userCount"] = u_count
                    user_updated += 1
            if det["developer"] and not g.get("developer"):
                g["developer"] = det["developer"]
            if det["publisher"] and not g.get("publisher"):
                g["publisher"] = det["publisher"]
            recompute_combined(sc)

    return crit_updated, user_updated


def discover_new_games(
    games: list[dict[str, Any]],
    existing_by_norm: dict[str, dict[str, Any]],
    existing_ids: set[str],
) -> list[str]:
    max_year = datetime.now(timezone.utc).year + 1
    candidates: list[tuple[str, dict[str, Any]]] = []
    seen_norms: set[str] = set()

    # 1) Top Criticos (Metascore >= 90)
    crit_api = (
        "https://backend.metacritic.com/finder/metacritic/web"
        "?sortBy=-metaScore&productType=games&page={page}&releaseYearMin=1958"
        f"&releaseYearMax={max_year}&offset={{offset}}&limit={{limit}}&apiKey={MC_API_KEY}"
    )
    for page in range(1, 12):
        data = fetch_json(crit_api.format(page=page, offset=(page - 1) * 48, limit=48))
        items = ((data or {}).get("data") or {}).get("items") or []
        if not items:
            break
        lowest = 100
        for item in items:
            title = (item.get("title") or "").strip()
            cs = item.get("criticScoreSummary") or {}
            ms = cs.get("score")
            if not title or ms is None:
                continue
            ms = int(ms)
            lowest = min(lowest, ms)
            if ms < 90 or item.get("type") == "dlc" or SKIP_TITLE_PATTERNS.search(title):
                continue
            nt = norm_title(title)
            if not nt or nt in existing_by_norm or nt in seen_norms:
                continue
            seen_norms.add(nt)
            candidates.append(("critics", item))
        if lowest < 90:
            break

    # 2) Top Usuarios (User Score >= 8.8 com >= 50 avaliacoes de usuarios para manter alta relevancia)
    user_api = (
        "https://backend.metacritic.com/finder/metacritic/web"
        "?sortBy=-userScore&productType=games&page={page}&releaseYearMin=1958"
        f"&releaseYearMax={max_year}&offset={{offset}}&limit={{limit}}&apiKey={MC_API_KEY}"
    )
    for page in range(1, 6):
        data = fetch_json(user_api.format(page=page, offset=(page - 1) * 48, limit=48))
        items = ((data or {}).get("data") or {}).get("items") or []
        if not items:
            break
        for item in items:
            title = (item.get("title") or "").strip()
            if not title or item.get("type") == "dlc" or SKIP_TITLE_PATTERNS.search(title):
                continue
            nt = norm_title(title)
            if not nt or nt in existing_by_norm or nt in seen_norms:
                continue
            seen_norms.add(nt)
            candidates.append(("users", item))

    hltb_token: str | None = None
    added_titles: list[str] = []

    for origin_kind, item in candidates:
        title = (item.get("title") or "").strip()
        slug = item.get("slug") or slugify(title)
        details = fetch_mc_details(slug)
        user_score, user_count = fetch_mc_user_score(slug)

        cs = item.get("criticScoreSummary") or {}
        metascore = details["metascore"] if details["metascore"] is not None else (int(cs["score"]) if cs.get("score") is not None else None)
        critic_count = details["criticCount"] if details["criticCount"] is not None else (int(cs["reviewCount"]) if cs.get("reviewCount") is not None else None)

        # Se veio do Top Usuarios, exige User Score >= 8.8 e pelo menos 100 avaliacoes de usuarios (evita jogos obscuros com 4 votos)
        if origin_kind == "users":
            if user_score is None or user_score < 8.8 or (user_count or 0) < 100:
                continue

        rel = str(item.get("releaseDate") or "")
        ym = re.match(r"(\d{4})", rel)
        year = int(ym.group(1)) if ym else None

        if hltb_token is None:
            hltb_token = get_hltb_token() or ""
        hltb = fetch_hltb(title, hltb_token) or {
            "main": "sem dado",
            "mainHours": None,
            "mainSides": "sem dado",
            "mainSidesHours": None,
            "completionist": "sem dado",
            "completionistHours": None,
            "allPlayStyles": "sem dado",
            "allPlayStylesHours": None,
            "url": None,
            "note": None,
        }

        platforms = details["platforms"] or [p.get("name") for p in (item.get("platforms") or []) if p.get("name")]
        platforms = [p.replace("Xbox Series X", "Xbox Series X|S") if p == "Xbox Series X" else p for p in platforms]
        platform_main = platforms[0] if platforms else "Multiplataforma"
        genres = [g.get("name") for g in (item.get("genres") or []) if g.get("name")]
        genre_str = ", ".join(genres[:2]) if genres else "Ação e aventura"

        cover_url = details["cover"]
        if not cover_url:
            for im in item.get("images") or []:
                if im.get("bucketPath"):
                    cover_url = f"https://www.metacritic.com/a/img/catalog{im['bucketPath']}"
                    break

        desc_en = details["description"] or (item.get("description") or "").strip()
        desc_pt = translate_ptbr(desc_en) if desc_en else ""

        scores: dict[str, Any] = {
            "metascore": metascore,
            "criticPlatform": platform_main if metascore is not None else None,
            "criticCount": critic_count,
            "userScore": user_score,
            "userPlatform": platform_main if user_score is not None else None,
            "userCount": user_count,
            "combinedScore": None,
            "criticRankOrigin": None,
            "userRankOrigin": None,
            "originLabel": f"Metacritic {'90+' if origin_kind == 'critics' else 'Top Usuários'} ({platform_main})",
            "criticUrl": f"https://www.metacritic.com/game/{slug}/critic-reviews/",
            "userUrl": f"https://www.metacritic.com/game/{slug}/user-reviews/",
        }
        recompute_combined(scores)

        game_id = slug if slug not in existing_ids else f"{slug}-{year or len(added_titles)}"
        existing_ids.add(game_id)
        mc_url = f"https://www.metacritic.com/game/{slug}/"

        new_game: dict[str, Any] = {
            "id": game_id,
            "legacyOrder": None,
            "title": title,
            "year": year,
            "genre": genre_str,
            "statusNote": f"Edição {platform_main} ({year or 's/d'}). Sincronizado automaticamente via Metacritic.",
            "officialPlatforms": ", ".join(platforms) if platforms else platform_main,
            "officialLinks": [{"label": "Metacritic", "url": mc_url}],
            "coverUrl": cover_url,
            "scores": scores,
            "mainHours": hltb["mainHours"],
            "hasRecomp": False,
            "recompCount": 0,
            "editions": [
                {
                    "type": "Edição principal",
                    "title": f"{title} ({platform_main})",
                    "year": year,
                    "coverUrl": cover_url,
                    "coverAlt": f"Capa de {title}",
                    "synopsis": desc_pt or desc_en,
                    "synopsisEn": desc_en,
                    "howToPlay": f"Disponível oficialmente em: {', '.join(platforms) if platforms else platform_main}.",
                    "sourceUrl": mc_url,
                    "communityProjects": [],
                    "hltb": hltb,
                    "trailer": {
                        "mode": "link",
                        "src": f"https://www.youtube.com/results?search_query={urllib.parse.quote(title + ' official trailer')}",
                        "title": f"Buscar trailer oficial de {title} no YouTube",
                        "summary": "Buscar trailer oficial no YouTube",
                        "sourceUrl": mc_url,
                    },
                }
            ],
            "source": "metacritic-sync",
        }
        if details["developer"]:
            new_game["developer"] = details["developer"]
        if details["publisher"]:
            new_game["publisher"] = details["publisher"]

        games.append(new_game)
        added_titles.append(f"[{origin_kind}] {title} ({year}) | Meta={metascore} User={user_score} ({user_count})")

    return added_titles


def main() -> None:
    if not CATALOG_PATH.exists():
        raise FileNotFoundError(f"Catalogo nao encontrado: {CATALOG_PATH}")

    t0 = time.time()
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    games: list[dict[str, Any]] = catalog["games"]

    existing_by_norm: dict[str, dict[str, Any]] = {}
    existing_ids: set[str] = set()
    for g in games:
        existing_ids.add(g["id"])
        existing_by_norm[norm_title(g["title"])] = g
        for al in g.get("aliases") or []:
            existing_by_norm.setdefault(norm_title(al), g)
        for ed in g.get("editions") or []:
            existing_by_norm.setdefault(norm_title(ed["title"]), g)

    print(f"1/2 Atualizando notas de Criticos e Usuarios dos {len(games)} jogos existentes...")
    crit_upd, user_upd = refresh_existing_scores(games)
    print(f"    -> Criticos atualizados: {crit_upd} | Usuarios atualizados: {user_upd}")

    print("2/2 Buscando novos jogos em Top Criticos (90+) e Top Usuarios (8.8+, 100+ votos)...")
    added = discover_new_games(games, existing_by_norm, existing_ids)

    now_iso = datetime.now(timezone.utc).isoformat()
    catalog["meta"]["updatedAt"] = now_iso
    catalog["meta"]["metacriticSyncedAt"] = now_iso
    catalog["meta"]["totalGames"] = len(games)
    catalog["meta"]["withRecomp"] = sum(1 for g in games if g.get("hasRecomp"))
    catalog["meta"]["withHltb"] = sum(1 for g in games if g.get("mainHours") is not None)

    CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Concluido em {time.time() - t0:.1f}s! +{len(added)} novos jogos, total={len(games)}.")
    for line in added:
        print("  +", line)

    # Também atualiza public/data/releases.json (Radar de Grandes Lançamentos)
    try:
        import sync_releases
        sync_releases.main()
    except Exception as exc:
        print(f"Aviso: falha ao atualizar releases.json: {exc}")


if __name__ == "__main__":
    main()

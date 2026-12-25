"""Pipeline automatizado e multiplataforma (Windows/Linux) para manter public/data/catalog.json atualizado.

1. Consulta a API publica do Metacritic (Metascore >= 90) ate o ano atual + 1.
2. Ignora DLCs, expansoes, pacotes/coletaneas e duplicatas ja presentes.
3. Atualiza metascore/criticCount de jogos existentes quando mudarem.
4. Para jogos novos 90+, busca automaticamente capa, developer/publisher, User Score,
   tempos do HowLongToBeat e traducao da sinopse para PT-BR (mantendo synopsisEn).
5. Atualiza catalog.meta (updatedAt, totalGames, withHltb, withRecomp).
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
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
    r"legendary edition|compilation|expansion pass|season pass|starter pack|"
    r"shadow of the erdtree|blood and wine|hearts of stone|phantom liberty|"
    r"the lost and damned|ballad of gay tony|shivering isles|undead nightmare|"
    r"frozen wilds|separate ways|brood war|lord of destruction|throne of bhaal|"
    r"wrath of the lich king|burning crusade|cataclysm|shadowbringers|endwalker|dawntrail|"
    r"iceborne|sunbreak|left behind|burial at sea|minerva's den|knife of dunwall|"
    r"artorias of the abyss|old hunters|ringed city|ashes of ariandel|"
    r"twilight of the arnor|dark avatar|revelations|repentance|"
    r"nintendo switch 2 edition|remastered|definitive edition|director's cut|royal|golden|"
    r"complete edition|goty|game of the year"
    r")\b|-\s*act\s+[ivx0-9]+\b|\s\+\s)",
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
    return {"developer": dev, "publisher": pub, "cover": cover, "platforms": platforms, "description": desc}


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
        "searchOptions": {"games": {"userId": 0, "platform": "", "sortCategory": "popular", "rangeCategory": "main", "rangeTime": {"min": None, "max": None}, "gameplay": {"perspective": "", "flow": "", "genre": "", "difficulty": ""}, "rangeYear": {"min": "", "max": ""}, "modifier": ""}},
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


def main() -> None:
    if not CATALOG_PATH.exists():
        raise FileNotFoundError(f"Catalogo nao encontrado: {CATALOG_PATH}")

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

    max_year = datetime.now(timezone.utc).year + 1
    api_template = (
        "https://backend.metacritic.com/finder/metacritic/web"
        "?sortBy=-metaScore&productType=games&page={page}&releaseYearMin=1958"
        f"&releaseYearMax={max_year}&offset={{offset}}&limit={{limit}}&apiKey={MC_API_KEY}"
    )

    hltb_token: str | None = None
    added_titles: list[str] = []
    updated_scores = 0
    seen_new_norms: set[str] = set()
    limit = 48

    for page in range(1, 12):
        offset = (page - 1) * limit
        data = fetch_json(api_template.format(page=page, offset=offset, limit=limit))
        if not data:
            break
        items = (data.get("data") or {}).get("items") or []
        if not items:
            break

        lowest = 100
        for item in items:
            title = (item.get("title") or "").strip()
            if not title:
                continue
            cs = item.get("criticScoreSummary") or {}
            metascore = cs.get("score")
            critic_count = cs.get("reviewCount")
            if metascore is None:
                continue
            metascore = int(metascore)
            lowest = min(lowest, metascore)
            if metascore < 90:
                continue
            if item.get("type") == "dlc" or SKIP_TITLE_PATTERNS.search(title):
                continue

            n_title = norm_title(title)
            if not n_title:
                continue

            if n_title in existing_by_norm:
                cur = existing_by_norm[n_title]
                if cur["scores"].get("metascore") != metascore and metascore >= (cur["scores"].get("metascore") or 0):
                    cur["scores"]["metascore"] = metascore
                    if critic_count:
                        cur["scores"]["criticCount"] = int(critic_count)
                    us = cur["scores"].get("userScore")
                    if us is not None:
                        cur["scores"]["combinedScore"] = round((metascore + float(us) * 10.0) / 2.0, 2)
                    updated_scores += 1
                continue

            if n_title in seen_new_norms:
                continue
            seen_new_norms.add(n_title)

            slug = item.get("slug") or slugify(title)
            rel = str(item.get("releaseDate") or "")
            ym = re.match(r"(\d{4})", rel)
            year = int(ym.group(1)) if ym else None

            details = fetch_mc_details(slug)
            user_score, user_count = fetch_mc_user_score(slug)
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

            combined = round((metascore + float(user_score) * 10.0) / 2.0, 2) if user_score is not None else float(metascore)
            game_id = slug if slug not in existing_ids else f"{slug}-{year or len(added_titles)}"
            existing_ids.add(game_id)
            mc_url = f"https://www.metacritic.com/game/{slug}/"

            new_game: dict[str, Any] = {
                "id": game_id,
                "legacyOrder": None,
                "title": title,
                "year": year,
                "genre": genre_str,
                "developer": details["developer"],
                "publisher": details["publisher"],
                "statusNote": f"Edição {platform_main} ({year or 's/d'}). Sincronizado automaticamente via Metacritic 90+.",
                "officialPlatforms": ", ".join(platforms) if platforms else platform_main,
                "officialLinks": [{"label": "Metacritic", "url": mc_url}],
                "coverUrl": cover_url,
                "scores": {
                    "metascore": metascore,
                    "criticPlatform": platform_main,
                    "criticCount": int(critic_count) if critic_count else None,
                    "userScore": user_score,
                    "userPlatform": platform_main if user_score is not None else None,
                    "userCount": user_count,
                    "combinedScore": combined,
                    "criticRankOrigin": None,
                    "userRankOrigin": None,
                    "originLabel": f"Metacritic 90+ ({platform_main})",
                    "criticUrl": f"{mc_url}critic-reviews/",
                    "userUrl": f"{mc_url}user-reviews/",
                },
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
            if not new_game["developer"]:
                new_game.pop("developer", None)
            if not new_game["publisher"]:
                new_game.pop("publisher", None)

            games.append(new_game)
            added_titles.append(f"{title} ({year}) [Metascore {metascore}, User {user_score}]")

        if lowest < 90:
            break

    now_iso = datetime.now(timezone.utc).isoformat()
    catalog["meta"]["updatedAt"] = now_iso
    catalog["meta"]["metacriticSyncedAt"] = now_iso
    catalog["meta"]["totalGames"] = len(games)
    catalog["meta"]["withRecomp"] = sum(1 for g in games if g.get("hasRecomp"))
    catalog["meta"]["withHltb"] = sum(1 for g in games if g.get("mainHours") is not None)

    CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Sync concluido: +{len(added_titles)} jogos novos, {updated_scores} notas atualizadas, total={len(games)}.")
    for t in added_titles:
        print("  + NOVO:", t)


if __name__ == "__main__":
    main()

"""Preenche User Score (Metacritic) e os 4 tempos do HowLongToBeat nos jogos sem esses dados."""
from __future__ import annotations

import json
import re
import subprocess
import time
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CATALOG_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "catalog.json"
DIST_CATALOG_PATH = Path(__file__).resolve().parent.parent / "dist" / "data" / "catalog.json"
MC_API_KEY = "1MOZgmNFxvmljaQR1X9KAij9Mo4xAY3u"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return re.sub(r"^the\s+", "", s)


def fmt_seconds(sec: int | None) -> tuple[str, float | None]:
    if not sec or sec <= 0:
        return "sem dado", None
    total_min = round(sec / 60)
    h = total_min // 60
    m = total_min % 60
    hours_dec = round(sec / 3600.0, 2)
    if h == 0:
        return f"{m} min", hours_dec
    if m == 0:
        return f"{h} h", hours_dec
    return f"{h} h {m:02d} min", hours_dec


def extract_slug(game: dict[str, Any]) -> str:
    for lk in game.get("officialLinks", []):
        m = re.search(r"metacritic\.com/game/([^/?#]+)", lk.get("url", ""))
        if m:
            return m.group(1)
    critic_url = (game.get("scores") or {}).get("criticUrl") or ""
    m = re.search(r"metacritic\.com/game/([^/?#]+)", critic_url)
    if m:
        return m.group(1)
    return game["id"]


def get_hltb_token() -> str:
    url = f"https://howlongtobeat.com/api/search/site/init?t={int(time.time() * 1000)}"
    out = subprocess.check_output(
        ["curl.exe", "-sS", "--max-time", "12", "-A", UA, "-H", "Referer: https://howlongtobeat.com/", url],
        text=True,
        errors="ignore",
    )
    return json.loads(out).get("token", "")


def clean_hltb_queries(title: str) -> list[str]:
    queries: list[str] = []
    # 1. Remove anos entre parenteses e palavras de edicao
    q1 = re.sub(r"\([^)]*\)", " ", title)
    q1 = re.sub(
        r"\b(definitive edition|deluxe edition|complete edition|remastered|remake|special edition|game of the year|goty|expansion pass wave \d+)\b",
        " ",
        q1,
        flags=re.I,
    )
    q1 = re.sub(r"[^a-zA-Z0-9\s]", " ", q1)
    q1 = re.sub(r"\s+", " ", q1).strip()
    if q1:
        queries.append(q1)

    # 2. Fallback: parte antes de ":", " - " ou " / "
    q2 = re.split(r"\s[-/]\s|:", title)[0]
    q2 = re.sub(r"\([^)]*\)", " ", q2)
    q2 = re.sub(r"[^a-zA-Z0-9\s]", " ", q2)
    q2 = re.sub(r"\s+", " ", q2).strip()
    if q2 and q2.lower() != q1.lower() and len(q2) >= 4:
        queries.append(q2)

    return queries


def fetch_mc_user_score(slug: str) -> tuple[float | None, int | None]:
    url = f"https://backend.metacritic.com/reviews/metacritic/user/games/{slug}/stats/web?apiKey={MC_API_KEY}"
    try:
        out = subprocess.check_output(
            [
                "curl.exe",
                "-sS",
                "--max-time",
                "12",
                "-A",
                UA,
                "-H",
                "Referer: https://www.metacritic.com/",
                url,
            ],
            text=True,
            errors="ignore",
        )
        item = json.loads(out).get("data", {}).get("item") or {}
        score = item.get("score")
        count = item.get("reviewCount")
        if score is not None:
            return float(score), int(count) if count is not None else None
    except Exception:
        pass
    return None, None


def fetch_hltb_game(title: str, token: str) -> dict[str, Any] | None:
    for q in clean_hltb_queries(title):
        terms = [w for w in q.split() if w]
        if not terms:
            continue
        time.sleep(0.18)
        payload = json.dumps(
            {
                "searchType": "games",
                "searchTerms": terms,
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
                    },
                    "users": {"sortCategory": "postcount"},
                    "lists": {"sortCategory": "follows"},
                    "filter": "",
                    "sort": 0,
                    "randomizer": 0,
                },
                "useCache": True,
            }
        )
        try:
            out = subprocess.check_output(
                [
                    "curl.exe",
                    "-sS",
                    "--max-time",
                    "15",
                    "-X",
                    "POST",
                    "-A",
                    UA,
                    "-H",
                    "Content-Type: application/json",
                    "-H",
                    "Referer: https://howlongtobeat.com/",
                    "-H",
                    "Origin: https://howlongtobeat.com",
                    "-H",
                    f"x-auth-token: {token}",
                    "-d",
                    payload,
                    "https://howlongtobeat.com/api/search/site",
                ],
                text=True,
                errors="ignore",
            )
            items = json.loads(out).get("data") or []
            if not items:
                continue

            target_n = norm(q)
            best = None
            for it in items:
                gname = norm(it.get("game_name") or "")
                if gname == target_n:
                    best = it
                    break
            if not best:
                best = items[0]

            main_str, main_h = fmt_seconds(best.get("comp_main"))
            plus_str, plus_h = fmt_seconds(best.get("comp_plus"))
            comp_str, comp_h = fmt_seconds(best.get("comp_100"))
            all_str, all_h = fmt_seconds(best.get("comp_all"))

            if main_h is None and plus_h is None and comp_h is None and all_h is None:
                continue

            return {
                "main": main_str,
                "mainHours": main_h,
                "mainSides": plus_str,
                "mainSidesHours": plus_h,
                "completionist": comp_str,
                "completionistHours": comp_h,
                "allPlayStyles": all_str,
                "allPlayStylesHours": all_h,
                "url": f"https://howlongtobeat.com/game/{best.get('game_id')}",
                "note": None,
            }
        except Exception:
            continue
    return None


def enrich_one(game: dict[str, Any], hltb_token: str) -> tuple[str, dict[str, Any]]:
    upd: dict[str, Any] = {}
    if (game.get("scores") or {}).get("userScore") is None:
        u_score, u_count = fetch_mc_user_score(extract_slug(game))
        if u_score is not None:
            upd["userScore"] = u_score
            upd["userCount"] = u_count

    if game.get("mainHours") is None:
        hltb = fetch_hltb_game(game["title"], hltb_token)
        if hltb:
            upd["hltb"] = hltb

    return game["id"], upd


def main() -> None:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    games: list[dict[str, Any]] = catalog["games"]

    targets = [
        g for g in games if g.get("mainHours") is None or (g.get("scores") or {}).get("userScore") is None
    ]
    print(f"Buscando User Score e HowLongToBeat para {len(targets)} jogos...")

    token = get_hltb_token()
    if not token:
        print("Aviso: token HLTB vazio.")

    by_id = {g["id"]: g for g in games}
    users_added = 0
    hltb_added = 0

    with ThreadPoolExecutor(max_workers=2) as ex:
        futs = [ex.submit(enrich_one, g, token) for g in targets]
        for fut in as_completed(futs):
            gid, upd = fut.result()
            if not upd:
                continue
            g = by_id[gid]
            if "userScore" in upd:
                g["scores"]["userScore"] = upd["userScore"]
                g["scores"]["userCount"] = upd.get("userCount")
                ms = g["scores"].get("metascore")
                if ms is not None:
                    g["scores"]["combinedScore"] = round((ms + upd["userScore"] * 10.0) / 2.0, 2)
                users_added += 1

            if "hltb" in upd:
                g["mainHours"] = upd["hltb"]["mainHours"] or upd["hltb"]["allPlayStylesHours"]
                if g.get("editions"):
                    g["editions"][0]["hltb"] = upd["hltb"]
                hltb_added += 1

    catalog["meta"]["updatedAt"] = datetime.now(timezone.utc).isoformat()
    catalog["meta"]["withHltb"] = sum(1 for g in games if g.get("mainHours") is not None)

    serialized = json.dumps(catalog, ensure_ascii=False, indent=2)
    CATALOG_PATH.write_text(serialized, encoding="utf-8")
    if DIST_CATALOG_PATH.parent.exists():
        DIST_CATALOG_PATH.write_text(serialized, encoding="utf-8")

    print(
        f"Concluido! +{users_added} User Scores | +{hltb_added} jogos com HowLongToBeat "
        f"(Total com HLTB: {catalog['meta']['withHltb']}/{len(games)})"
    )


if __name__ == "__main__":
    main()

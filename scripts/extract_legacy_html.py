"""Extrai o catálogo estruturado (catalog.json) a partir do HTML legado da Lista Must-Play."""
from __future__ import annotations

import html
import json
import re
import unicodedata
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

LEGACY_HTML = Path(r"C:\Users\Raphael\Documents\Lista Must-Play\Lista unica must-play - com capas.html")
OUT_JSON = Path(__file__).resolve().parent.parent / "public" / "data" / "catalog.json"


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    norm = re.sub(r"[^a-zA-Z0-9]+", "-", norm.lower()).strip("-")
    return norm or "game"


def strip_tags(raw: str) -> str:
    txt = re.sub(r"<[^>]+>", "", raw)
    return html.unescape(txt).strip()


def extract_links(raw: str) -> list[dict[str, str]]:
    links = []
    for href, label in re.findall(r'<a\s+[^>]*href="([^"]+)"[^>]*>(.*?)</a>', raw, re.S):
        links.append({"label": strip_tags(label), "url": html.unescape(href)})
    return links


def parse_int_br(text: str) -> int | None:
    cleaned = text.replace(".", "").replace(",", "").strip()
    return int(cleaned) if cleaned.isdigit() else None


def parse_hours_minutes(text: str) -> float | None:
    """Converte '26 h 45 min', '54 min', '62 h' para horas decimais."""
    if not text or "sem dado" in text.lower():
        return None
    h_match = re.search(r"(\d+)\s*h", text)
    m_match = re.search(r"(\d+)\s*min", text)
    hours = int(h_match.group(1)) if h_match else 0
    mins = int(m_match.group(1)) if m_match else 0
    if not h_match and not m_match:
        return None
    return round(hours + mins / 60.0, 2)


def parse_dl_pairs(dl_html: str) -> dict[str, str]:
    pairs: dict[str, str] = {}
    for dt, dd in re.findall(r"<dt>(.*?)</dt>\s*<dd>(.*?)</dd>", dl_html, re.S):
        pairs[strip_tags(dt)] = dd
    return pairs


def parse_scores(notes_html: str, origin_text: str) -> dict[str, Any]:
    plain = strip_tags(notes_html)
    links = extract_links(notes_html)

    meta_m = re.search(
        r"Metascore\s+(\d+)\s*\(([^,)]+)(?:,\s*([\d.]+)\s+cr[ií]ticas?)?\)",
        plain,
        re.I,
    )
    user_m = re.search(
        r"Usu[áa]rios\s+(\d+(?:[.,]\d+)?)\s*\(([^,)]+)(?:,\s*([\d.]+)\s+avalia[çc][õo]es?)?\)",
        plain,
        re.I,
    )

    metascore = int(meta_m.group(1)) if meta_m else None
    critic_platform = meta_m.group(2).strip() if meta_m else None
    critic_count = parse_int_br(meta_m.group(3)) if (meta_m and meta_m.group(3)) else None

    user_score = float(user_m.group(1).replace(",", ".")) if user_m else None
    user_platform = user_m.group(2).strip() if user_m else None
    user_count = parse_int_br(user_m.group(3)) if (user_m and user_m.group(3)) else None

    critic_rank_m = re.search(r"(?:Cr[ií]ticos|S[óo]\s+cr[ií]ticos)\s+#(\d+)", origin_text, re.I)
    user_rank_m = re.search(r"(?:Usu[áa]rios|S[óo]\s+usu[áa]rios)\s+#(\d+)", origin_text, re.I)

    combined = None
    if metascore is not None and user_score is not None:
        combined = round((metascore + user_score * 10.0) / 2.0, 2)
    elif metascore is not None:
        combined = float(metascore)
    elif user_score is not None:
        combined = round(user_score * 10.0, 2)

    critic_url = next((l["url"] for l in links if "crítico" in l["label"].lower() or "critic" in l["url"].lower()), None)
    user_url = next((l["url"] for l in links if "usuário" in l["label"].lower() or "user" in l["url"].lower()), None)

    return {
        "metascore": metascore,
        "criticPlatform": critic_platform,
        "criticCount": critic_count,
        "userScore": user_score,
        "userPlatform": user_platform,
        "userCount": user_count,
        "combinedScore": combined,
        "criticRankOrigin": int(critic_rank_m.group(1)) if critic_rank_m else None,
        "userRankOrigin": int(user_rank_m.group(1)) if user_rank_m else None,
        "originLabel": origin_text,
        "criticUrl": critic_url,
        "userUrl": user_url,
    }


def parse_edition(sec_html: str) -> dict[str, Any]:
    img_m = re.search(r'<img[^>]+src="([^"]+)"[^>]*alt="([^"]*)"', sec_html, re.S)
    cover_url = html.unescape(img_m.group(1)) if img_m else None
    cover_alt = html.unescape(img_m.group(2)) if img_m else ""

    h3_m = re.search(r"<h3>(.*?)</h3>", sec_html, re.S)
    h3_text = strip_tags(h3_m.group(1)) if h3_m else ""
    parts = [p.strip() for p in h3_text.split("·", 1)]
    ed_type = parts[0] if len(parts) == 2 else "Edição"
    ed_title_full = parts[1] if len(parts) == 2 else h3_text
    year_m = re.search(r"\((\d{4})\)\s*$", ed_title_full)
    ed_year = int(year_m.group(1)) if year_m else None

    # Primary dl (before playtime)
    before_playtime = sec_html.split('<div class="playtime">', 1)[0]
    dl_m = re.search(r"<dl>(.*?)</dl>", before_playtime, re.S)
    dl_pairs = parse_dl_pairs(dl_m.group(1)) if dl_m else {}

    synopsis = strip_tags(dl_pairs.get("Sinopse", ""))
    how_to_play = strip_tags(dl_pairs.get("Como jogar / emuladores", ""))
    source_links = extract_links(dl_pairs.get("Fonte da edição", ""))
    source_url = source_links[0]["url"] if source_links else None

    # Community projects (recomps/decomps)
    community_projects: list[dict[str, str]] = []
    cp_raw = dl_pairs.get("Projetos comunitários para PC", "")
    for li_html in re.findall(r"<li>(.*?)</li>", cp_raw, re.S):
        li_links = extract_links(li_html)
        name = li_links[0]["label"] if li_links else strip_tags(li_html)
        url = li_links[0]["url"] if li_links else ""
        full_txt = strip_tags(li_html)
        desc = full_txt.split("·", 1)[1].strip() if "·" in full_txt else full_txt
        community_projects.append({"name": name, "url": url, "description": desc})

    # HowLongToBeat
    hltb: dict[str, Any] = {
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
    pt_m = re.search(r'<div class="playtime">(.*?)</dl>(?:\s*<p>(.*?)</p>)?\s*</div>', sec_html, re.S)
    if pt_m:
        pt_html = pt_m.group(1)
        pt_p = pt_m.group(2) or ""
        pt_pairs = parse_dl_pairs(pt_html)
        for key, field, h_field in [
            ("Main Story", "main", "mainHours"),
            ("Main + Sides", "mainSides", "mainSidesHours"),
            ("Completionist", "completionist", "completionistHours"),
            ("All PlayStyles", "allPlayStyles", "allPlayStylesHours"),
        ]:
            val = strip_tags(pt_pairs.get(key, "sem dado"))
            hltb[field] = val
            hltb[h_field] = parse_hours_minutes(val)
        if pt_p:
            p_links = extract_links(pt_p)
            if p_links:
                hltb["url"] = p_links[0]["url"]
            note_txt = re.sub(r"<a\b.*?</a>", "", pt_p, flags=re.S)
            note_clean = strip_tags(note_txt).strip(" .·")
            if note_clean:
                hltb["note"] = note_clean

    # Trailer
    trailer = None
    tr_m = re.search(
        r'<details\s+class="trailer"\s+data-mode="([^"]+)"\s+data-src="([^"]+)"\s+data-title="([^"]*)"[^>]*>.*?<summary>(.*?)</summary>(.*?)</details>',
        sec_html,
        re.S,
    )
    if tr_m:
        v_links = extract_links(tr_m.group(5))
        trailer = {
            "mode": html.unescape(tr_m.group(1)),
            "src": html.unescape(tr_m.group(2)),
            "title": html.unescape(tr_m.group(3)),
            "summary": strip_tags(tr_m.group(4)),
            "sourceUrl": v_links[0]["url"] if v_links else html.unescape(tr_m.group(2)),
        }
    else:
        vs_m = re.search(r'<p class="video-source">(.*?)</p>', sec_html, re.S)
        if vs_m:
            v_links = extract_links(vs_m.group(1))
            if v_links:
                trailer = {
                    "mode": "link",
                    "src": v_links[0]["url"],
                    "title": ed_title_full,
                    "summary": v_links[0]["label"],
                    "sourceUrl": v_links[0]["url"],
                }

    return {
        "type": ed_type,
        "title": ed_title_full,
        "year": ed_year,
        "coverUrl": cover_url,
        "coverAlt": cover_alt,
        "synopsis": synopsis,
        "howToPlay": how_to_play,
        "sourceUrl": source_url,
        "communityProjects": community_projects,
        "hltb": hltb,
        "trailer": trailer,
    }


def extract_games(html_text: str) -> list[dict[str, Any]]:
    games: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for idx, art_html in enumerate(re.findall(r"<article>(.*?)</article>", html_text, re.S), start=1):
        h2_m = re.search(r"<h2><span>\d+\.</span>\s*(.*?)</h2>", art_html, re.S)
        raw_title = strip_tags(h2_m.group(1)) if h2_m else f"Jogo {idx}"
        year_m = re.search(r"\((\d{4})\)\s*$", raw_title)
        year = int(year_m.group(1)) if year_m else None
        title = re.sub(r"\s*\(\d{4}\)\s*$", "", raw_title).strip()

        origin_dl_m = re.search(r'<dl class="origin">(.*?)</dl>', art_html, re.S)
        origin_pairs = parse_dl_pairs(origin_dl_m.group(1)) if origin_dl_m else {}

        origin_text = strip_tags(origin_pairs.get("Origem", ""))
        scores = parse_scores(origin_pairs.get("Notas", ""), origin_text)
        status_text = strip_tags(origin_pairs.get("Status", ""))
        platforms_raw = origin_pairs.get("Plataformas oficiais", "")
        platforms_text = strip_tags(re.sub(r"<a\b.*?</a>", "", platforms_raw, flags=re.S)).strip(" ·")
        platforms_links = extract_links(platforms_raw)
        genre_text = strip_tags(origin_pairs.get("Gênero", ""))

        editions = [parse_edition(sec) for sec in re.findall(r'<section class="edition">(.*?)</section>', art_html, re.S)]

        base_id = slugify(title)
        game_id = base_id if base_id not in seen_ids else f"{base_id}-{year or idx}"
        seen_ids.add(game_id)

        # Pick best mainHours from editions for filtering/stats
        main_hours_candidates = [e["hltb"]["mainHours"] for e in editions if e["hltb"]["mainHours"] is not None]
        main_hours = main_hours_candidates[0] if main_hours_candidates else None

        has_recomp = any(len(e["communityProjects"]) > 0 for e in editions)
        cover_url = next((e["coverUrl"] for e in editions if e["coverUrl"]), None)

        games.append({
            "id": game_id,
            "legacyOrder": idx,
            "title": title,
            "year": year,
            "genre": genre_text,
            "statusNote": status_text,
            "officialPlatforms": platforms_text,
            "officialLinks": platforms_links,
            "coverUrl": cover_url,
            "scores": scores,
            "mainHours": main_hours,
            "hasRecomp": has_recomp,
            "recompCount": sum(len(e["communityProjects"]) for e in editions),
            "editions": editions,
            "source": "curated-legacy",
        })

    return games


def main() -> None:
    if not LEGACY_HTML.exists():
        raise FileNotFoundError(f"Arquivo legado não encontrado: {LEGACY_HTML}")

    html_text = LEGACY_HTML.read_text(encoding="utf-8")
    games = extract_games(html_text)

    payload = {
        "meta": {
            "version": "1.0.0-beta",
            "updatedAt": datetime.now(timezone.utc).isoformat(),
            "totalGames": len(games),
            "withRecomp": sum(1 for g in games if g["hasRecomp"]),
            "withHltb": sum(1 for g in games if g["mainHours"] is not None),
            "sourceNote": "Migrado do catálogo curado (capas, HLTB 4 métricas, trailers e projetos de recomp/decomp) + pronto para atualização Metacritic.",
        },
        "games": games,
    }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Extraidos {len(games)} jogos para {OUT_JSON}")
    print(f"Com Recomp/Decomp: {payload['meta']['withRecomp']} | Com HLTB: {payload['meta']['withHltb']}")


if __name__ == "__main__":
    main()

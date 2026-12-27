"""Enrich catalog.json, releases.json, and timelines.json using official SteamGridDB & IGDB APIs.

Environment variables required (at least one provider):
  STEAMGRIDDB_API_KEY  - Free key from https://www.steamgriddb.com/profile/preferences/api
  IGDB_CLIENT_ID       - Free Twitch Dev app Client ID (https://dev.twitch.tv/console/apps)
  IGDB_CLIENT_SECRET   - Free Twitch Dev app Client Secret

What it improves:
- SteamGridDB: Fetches crisp official 600x900 portrait grids (`dimensions=600x900`) for games/DLCs
  missing a cover or currently using a low-res / non-portrait image.
- IGDB: Fetches official high-res `t_cover_big` covers, YouTube trailer links (`videos`),
  and fills missing metadata across `catalog.json`, `releases.json`, and `timelines.json`.
"""
from __future__ import annotations

import json
import os
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "public" / "data" / "catalog.json"
RELEASES_PATH = ROOT / "public" / "data" / "releases.json"
TIMELINES_PATH = ROOT / "public" / "data" / "timelines.json"

UA = "MustPlayHubBot/1.0 (https://mustplay-hub.vercel.app)"


def norm(text: str) -> str:
    s = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


def clean_title(title: str) -> str:
    t = title.strip()
    t = re.sub(r"^(?:DLC|HQ|Livro|Filme|S[eé]rie|Anime|Mang[aá])\s*:\s*", "", t, flags=re.IGNORECASE)
    t = re.split(r"\s*(?:->|\+|&|\s+/\s+)\s*", t)[0].strip()
    t = re.sub(r"\s*\([^)]*\)", "", t).strip()
    return t


def http_json(
    url: str,
    headers: dict[str, str] | None = None,
    data: bytes | None = None,
    timeout: float = 10.0,
) -> Any:
    hdrs = {"User-Agent": UA, "Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, data=data, headers=hdrs, method="POST" if data is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status == 200:
                return json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception:
        return None
    return None


class SteamGridDBClient:
    def __init__(self, api_key: str) -> None:
        self.api_key = api_key
        self.headers = {"Authorization": f"Bearer {api_key}"}

    def search_game_id(self, title: str) -> int | None:
        q = clean_title(title)
        url = f"https://www.steamgriddb.com/api/v2/search/autocomplete/{urllib.parse.quote(q)}"
        res = http_json(url, headers=self.headers)
        items = (res or {}).get("data") or []
        if not items:
            return None
        target = norm(q)
        for item in items[:5]:
            if norm(item.get("name", "")) == target:
                return item.get("id")
        return items[0].get("id")

    def get_portrait_grid(self, title: str) -> str | None:
        gid = self.search_game_id(title)
        if not gid:
            return None
        url = (
            f"https://www.steamgriddb.com/api/v2/grids/game/{gid}"
            "?dimensions=600x900&styles=alternate,blurred,material,no_logo&mimes=image/png,image/jpeg,image/webp&nsfw=false&humor=false&limit=5"
        )
        res = http_json(url, headers=self.headers)
        grids = (res or {}).get("data") or []
        if not grids:
            # Fallback to any 600x900 grid
            res = http_json(
                f"https://www.steamgriddb.com/api/v2/grids/game/{gid}?dimensions=600x900&nsfw=false&limit=5",
                headers=self.headers,
            )
            grids = (res or {}).get("data") or []
        if not grids:
            return None
        # Prefer highest score / official look
        grids.sort(key=lambda g: g.get("score", 0), reverse=True)
        return grids[0].get("url")


class IGDBClient:
    def __init__(self, client_id: str, client_secret: str) -> None:
        self.client_id = client_id
        self.client_secret = client_secret
        self.access_token = self._authenticate()

    def _authenticate(self) -> str:
        qs = urllib.parse.urlencode(
            {
                "client_id": self.client_id,
                "client_secret": self.client_secret,
                "grant_type": "client_credentials",
            }
        ).encode("utf-8")
        res = http_json("https://id.twitch.tv/oauth2/token", data=qs)
        if not res or not res.get("access_token"):
            raise RuntimeError("Failed to authenticate with Twitch/IGDB OAuth2.")
        return str(res["access_token"])

    def query_game(self, title: str) -> dict[str, Any] | None:
        q = clean_title(title).replace('"', "")
        body = (
            f'search "{q}"; '
            "fields name, cover.image_id, videos.video_id, videos.name, first_release_date, summary; "
            "limit 5;"
        ).encode("utf-8")
        res = http_json(
            "https://api.igdb.com/v4/games",
            headers={
                "Client-ID": self.client_id,
                "Authorization": f"Bearer {self.access_token}",
                "Content-Type": "text/plain",
            },
            data=body,
        )
        time.sleep(0.28)  # IGDB limit: 4 req/sec
        if not isinstance(res, list) or not res:
            return None
        target = norm(q)
        for item in res:
            if norm(item.get("name", "")) == target:
                return item
        return res[0]

    @staticmethod
    def cover_url(game: dict[str, Any]) -> str | None:
        image_id = (game.get("cover") or {}).get("image_id")
        if not image_id:
            return None
        return f"https://images.igdb.com/igdb/image/upload/t_cover_big/{image_id}.jpg"

    @staticmethod
    def trailer_video_id(game: dict[str, Any]) -> str | None:
        videos = game.get("videos") or []
        if not videos:
            return None
        for v in videos:
            if "trailer" in (v.get("name") or "").lower() and v.get("video_id"):
                return str(v["video_id"])
        vid = videos[0].get("video_id")
        return str(vid) if vid else None

    @staticmethod
    def trailer_url(game: dict[str, Any]) -> str | None:
        vid = IGDBClient.trailer_video_id(game)
        return f"https://www.youtube.com/watch?v={vid}" if vid else None


def load_env_file() -> None:
    env_path = ROOT / ".env.local"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def enrich_timelines(sgdb: SteamGridDBClient | None, igdb: IGDBClient | None) -> tuple[int, int]:
    data = json.loads(TIMELINES_PATH.read_text(encoding="utf-8"))
    covers_updated = 0
    trailers_updated = 0

    for f in data["franchises"]:
        for e in f["entries"]:
            if e["mediaKind"] not in {"game", "dlc"}:
                continue
            title = e["title"]
            needs_cover = not e.get("coverUrl") or "header.jpg" in (e.get("coverUrl") or "")
            needs_direct_trailer = "results?search_query=" in (e.get("trailerUrl") or "")

            if needs_cover and sgdb:
                grid = sgdb.get_portrait_grid(title)
                if grid:
                    e["coverUrl"] = grid
                    covers_updated += 1
                    needs_cover = False

            if (needs_cover or needs_direct_trailer) and igdb:
                g = igdb.query_game(title)
                if g:
                    if needs_cover:
                        cov = igdb.cover_url(g)
                        if cov:
                            e["coverUrl"] = cov
                            covers_updated += 1
                    if needs_direct_trailer:
                        tr = igdb.trailer_url(g)
                        if tr:
                            e["trailerUrl"] = tr
                            trailers_updated += 1

    TIMELINES_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return covers_updated, trailers_updated


def enrich_releases(sgdb: SteamGridDBClient | None, igdb: IGDBClient | None) -> tuple[int, int]:
    data = json.loads(RELEASES_PATH.read_text(encoding="utf-8"))
    covers_updated = 0
    trailers_updated = 0

    for item in data["items"]:
        title = item["title"]
        needs_cover = not item.get("coverUrl") or "header.jpg" in (item.get("coverUrl") or "")
        needs_direct_trailer = "results?search_query=" in (item.get("trailerUrl") or "")

        if needs_cover and sgdb:
            grid = sgdb.get_portrait_grid(title)
            if grid:
                item["coverUrl"] = grid
                covers_updated += 1
                needs_cover = False

        if (needs_cover or needs_direct_trailer) and igdb:
            g = igdb.query_game(title)
            if g:
                if needs_cover:
                    cov = igdb.cover_url(g)
                    if cov:
                        item["coverUrl"] = cov
                        covers_updated += 1
                if needs_direct_trailer:
                    tr = igdb.trailer_url(g)
                    if tr:
                        item["trailerUrl"] = tr
                        trailers_updated += 1

    RELEASES_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return covers_updated, trailers_updated


def enrich_catalog(sgdb: SteamGridDBClient | None, igdb: IGDBClient | None) -> tuple[int, int]:
    data = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    covers_updated = 0
    trailers_updated = 0

    for idx, game in enumerate(data["games"], start=1):
        title = game["title"]
        needs_cover = not game.get("coverUrl")
        first_ed = game["editions"][0] if game.get("editions") else None
        tr = (first_ed or {}).get("trailer") or {}
        needs_trailer = bool(first_ed) and (
            not tr or tr.get("mode") != "iframe" or "results?search_query=" in (tr.get("src") or "")
        )

        if not needs_cover and not needs_trailer:
            continue

        igdb_game = None
        if needs_cover and sgdb:
            cov = sgdb.get_portrait_grid(title)
            if cov:
                game["coverUrl"] = cov
                if first_ed and not first_ed.get("coverUrl"):
                    first_ed["coverUrl"] = cov
                covers_updated += 1
                needs_cover = False

        if (needs_cover or needs_trailer) and igdb:
            igdb_game = igdb.query_game(title)
            if igdb_game:
                if needs_cover:
                    cov = igdb.cover_url(igdb_game)
                    if cov:
                        game["coverUrl"] = cov
                        if first_ed and not first_ed.get("coverUrl"):
                            first_ed["coverUrl"] = cov
                        covers_updated += 1
                if needs_trailer and first_ed is not None:
                    vid = igdb.trailer_video_id(igdb_game)
                    if vid:
                        first_ed["trailer"] = {
                            "mode": "iframe",
                            "src": f"https://www.youtube-nocookie.com/embed/{vid}",
                            "title": f"{title} - Trailer Oficial",
                            "summary": "Assistir ao trailer oficial",
                            "sourceUrl": f"https://www.youtube.com/watch?v={vid}",
                        }
                        trailers_updated += 1
        if idx % 50 == 0:
            print(f"  Catalog progress: {idx}/{len(data['games'])} | trailers upgraded: +{trailers_updated}")

    CATALOG_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return covers_updated, trailers_updated


def main() -> None:
    load_env_file()
    sgdb_key = os.environ.get("STEAMGRIDDB_API_KEY", "").strip()
    igdb_id = os.environ.get("IGDB_CLIENT_ID", "").strip()
    igdb_secret = os.environ.get("IGDB_CLIENT_SECRET", "").strip()

    sgdb = SteamGridDBClient(sgdb_key) if sgdb_key else None
    igdb = IGDBClient(igdb_id, igdb_secret) if (igdb_id and igdb_secret) else None

    if not sgdb and not igdb:
        raise SystemExit(
            "Configure STEAMGRIDDB_API_KEY and/or IGDB_CLIENT_ID + IGDB_CLIENT_SECRET in .env.local or environment."
        )

    print(f"Active providers -> SteamGridDB: {bool(sgdb)} | IGDB: {bool(igdb)}")
    tl_cov, tl_tr = enrich_timelines(sgdb, igdb)
    print(f"Timelines enriched -> covers: +{tl_cov} | direct YouTube trailers: +{tl_tr}")
    rel_cov, rel_tr = enrich_releases(sgdb, igdb)
    print(f"Releases enriched  -> covers: +{rel_cov} | direct YouTube trailers: +{rel_tr}")
    cat_cov, cat_tr = enrich_catalog(sgdb, igdb)
    print(f"Catalog enriched   -> covers: +{cat_cov} | embedded YouTube trailers: +{cat_tr}")


if __name__ == "__main__":
    main()

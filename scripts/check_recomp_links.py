"""Verifica todos os links de projetos comunitarios (Recomp/Decomp) no catalog.json.

Testa o status HTTP real de cada URL, remove projetos com link morto (404, 410, 403/login GitLab ou falha de conexao)
e recalcula hasRecomp/recompCount no catalogo.
"""
from __future__ import annotations

import json
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

CATALOG_PATH = Path(__file__).resolve().parent.parent / "public" / "data" / "catalog.json"
DIST_CATALOG_PATH = Path(__file__).resolve().parent.parent / "dist" / "data" / "catalog.json"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"


def check_url(url: str) -> tuple[str, int, str]:
    try:
        out = subprocess.check_output(
            [
                "curl.exe",
                "-sS",
                "-L",
                "-o",
                "NUL",
                "--max-time",
                "12",
                "-A",
                UA,
                "-w",
                "%{http_code} %{url_effective}",
                url,
            ],
            text=True,
            errors="ignore",
        ).strip()
        parts = out.split(" ", 1)
        code = int(parts[0]) if parts and parts[0].isdigit() else 0
        final_url = parts[1] if len(parts) > 1 else url
        # GitLab private/deleted repos often redirect to /users/sign_in with 200
        if "sign_in" in final_url.lower() or "/login" in final_url.lower():
            return url, 404, final_url
        return url, code, final_url
    except Exception:
        return url, 0, url


def main() -> None:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    games: list[dict[str, Any]] = catalog["games"]

    all_urls: set[str] = set()
    for g in games:
        for ed in g.get("editions", []):
            for proj in ed.get("communityProjects", []):
                if proj.get("url"):
                    all_urls.add(proj["url"])

    print(f"Verificando {len(all_urls)} links unicos de Recomp/Decomp...")

    statuses: dict[str, tuple[int, str]] = {}
    with ThreadPoolExecutor(max_workers=12) as ex:
        futs = [ex.submit(check_url, u) for u in sorted(all_urls)]
        for fut in as_completed(futs):
            u, code, final_url = fut.result()
            statuses[u] = (code, final_url)

    dead_urls = {u for u, (code, _) in statuses.items() if code < 200 or code >= 400}
    print(f"\nLinks ativos: {len(all_urls) - len(dead_urls)} | Links mortos/quebrados: {len(dead_urls)}")

    removed_entries: list[str] = []
    for g in games:
        for ed in g.get("editions", []):
            kept = []
            for proj in ed.get("communityProjects", []):
                u = proj.get("url", "")
                if u in dead_urls:
                    code, _ = statuses[u]
                    removed_entries.append(f"{g['title']} -> {proj.get('name')} ({u}) [HTTP {code}]")
                else:
                    kept.append(proj)
            ed["communityProjects"] = kept

        recomp_count = sum(len(ed.get("communityProjects", [])) for ed in g.get("editions", []))
        g["recompCount"] = recomp_count
        g["hasRecomp"] = recomp_count > 0

    catalog["meta"]["withRecomp"] = sum(1 for g in games if g["hasRecomp"])

    serialized = json.dumps(catalog, ensure_ascii=False, indent=2)
    CATALOG_PATH.write_text(serialized, encoding="utf-8")
    if DIST_CATALOG_PATH.parent.exists():
        DIST_CATALOG_PATH.write_text(serialized, encoding="utf-8")

    if removed_entries:
        print("\nRemovidos por estarem fora do ar:")
        for line in removed_entries:
            print(" -", line)
    print(f"\nJogos com Recomp/Decomp ativos agora: {catalog['meta']['withRecomp']}")


if __name__ == "__main__":
    main()

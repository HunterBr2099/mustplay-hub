// Content script executado dentro da aba real do Exophase (exophase.com/user/*)
// Lê os jogos concluídos (35%+ ou platinados) usando o contexto real da página, sem bloqueio 403.

function extractGamesFromDom() {
  const titles = new Set();
  const items = document.querySelectorAll('li[data-gameid], li.game, .list-unordered-base > li, .game-item');

  for (const el of items) {
    const titleEl =
      el.querySelector('h3.title a') ||
      el.querySelector('.title a') ||
      el.querySelector('h3 a') ||
      el.querySelector('a[href*="/game/"]');
    const title = (titleEl?.textContent || el.getAttribute('data-title') || '').replace(/\s+/g, ' ').trim();
    if (!title || title.length < 2) continue;

    const text = el.textContent || '';
    const pctMatch = text.match(/(\d{1,3})\s*%/);
    const pct = pctMatch ? Number(pctMatch[1]) : 0;
    const cls = (el.className || '').toLowerCase();
    const hasCompletedBadge =
      cls.includes('completed') ||
      cls.includes('mastered') ||
      cls.includes('platinum') ||
      Boolean(el.querySelector('.completed, .mastered, .platinum, [title*="Completed"], [title*="Platinum"]'));

    if (hasCompletedBadge || pct >= 35) {
      titles.add(title);
    }
  }

  return Array.from(titles);
}

async function readExophaseGamesInPage() {
  const titlesSet = new Set();
  const html = document.documentElement?.innerHTML || '';

  // 1. Tenta ler via API pública paginada do Exophase usando o player_id da página atual
  const playerIdMatch =
    html.match(/player_id["']?\s*[:=]\s*["']?(\d+)/i) ||
    html.match(/data-playerid=["'](\d+)["']/i) ||
    html.match(/\/public\/player\/(\d+)\/games/i);

  if (playerIdMatch?.[1]) {
    const pid = playerIdMatch[1];
    for (let page = 1; page <= 15; page++) {
      try {
        const resp = await fetch(
          `https://api.exophase.com/public/player/${pid}/games?page=${page}&environment=all&sort=added`,
          { credentials: 'include', headers: { Accept: 'application/json' } },
        );
        if (!resp.ok) break;
        const json = await resp.json();
        const list = json?.games || json?.list || json?.data || [];
        if (!Array.isArray(list) || list.length === 0) break;

        for (const item of list) {
          const title = String(item?.meta?.title || item?.title || item?.name || '').replace(/\s+/g, ' ').trim();
          const pct = Number(item?.percent ?? item?.progress ?? 0);
          const earned = Number(item?.earned_awards ?? item?.earned ?? 0);
          const completed = Boolean(item?.completed || item?.mastered || pct >= 35 || earned >= 10);
          if (title && completed) {
            titlesSet.add(title);
          }
        }
        if (list.length < 25) break;
      } catch {
        break;
      }
    }
  }

  // 2. Complementa / faz fallback com o DOM visível da página
  for (const t of extractGamesFromDom()) {
    titlesSet.add(t);
  }

  return Array.from(titlesSet);
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'MUSTPLAY_READ_EXOPHASE_DOM') {
    readExophaseGamesInPage()
      .then((titles) => sendResponse({ ok: true, titles }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Erro ao ler DOM do Exophase.' }));
    return true;
  }
  return false;
});

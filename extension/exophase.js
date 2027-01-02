// Content script executado dentro da aba real do Exophase (exophase.com/user/*)
// Detecta desafio Cloudflare, aguarda o carregamento dinâmico dos jogos e lê via API + DOM.

function isCloudflareChallenge() {
  const title = (document.title || '').toLowerCase();
  const body = (document.body?.innerText || '').toLowerCase();
  return (
    title.includes('just a moment') ||
    title.includes('um momento') ||
    title.includes('attention required') ||
    Boolean(document.querySelector('#challenge-running, #challenge-form, .cf-turnstile, iframe[src*="challenges.cloudflare.com"]')) ||
    (body.includes('cloudflare') && (body.includes('security') || body.includes('segurança') || body.includes('human')))
  );
}

function waitForGamesDom(maxWaitMs = 6000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      if (isCloudflareChallenge()) {
        resolve('cloudflare');
        return;
      }
      const hasLinks = document.querySelectorAll('a[href*="/game/"], li[data-gameid], li.game').length > 0;
      if (hasLinks || Date.now() - start >= maxWaitMs) {
        resolve('ready');
        return;
      }
      setTimeout(check, 350);
    };
    check();
  });
}

function extractGamesFromDom() {
  const titles = new Set();
  const items = document.querySelectorAll(
    'li[data-gameid], li.game, .list-unordered-base > li, .game-item, tr[data-gameid], .games-list li',
  );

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
    const awardsMatch = text.match(/(\d+)\s*\/\s*(\d+)/);
    const earned = awardsMatch ? Number(awardsMatch[1]) : 0;
    const cls = (el.className || '').toLowerCase();
    const hasCompletedBadge =
      cls.includes('completed') ||
      cls.includes('mastered') ||
      cls.includes('platinum') ||
      Boolean(
        el.querySelector(
          '.completed, .mastered, .platinum, [title*="Completed"], [title*="Platinum"], [title*="100%"]',
        ),
      );

    if (hasCompletedBadge || pct >= 20 || earned >= 5) {
      titles.add(title);
    }
  }

  // Fallback amplo: qualquer link /game/ cujo contêiner pai tenha progresso >= 20% ou conquistas >= 5
  if (titles.size === 0) {
    const links = document.querySelectorAll('a[href*="/game/"]');
    for (const a of links) {
      const title = (a.textContent || '').replace(/\s+/g, ' ').trim();
      if (!title || title.length < 2) continue;
      const box = a.closest('li, tr, article, .row, div');
      const boxText = box?.textContent || '';
      const pctMatch = boxText.match(/(\d{1,3})\s*%/);
      const pct = pctMatch ? Number(pctMatch[1]) : 0;
      const awardsMatch = boxText.match(/(\d+)\s*\/\s*(\d+)/);
      const earned = awardsMatch ? Number(awardsMatch[1]) : 0;
      if (pct >= 20 || earned >= 5) titles.add(title);
    }
  }

  return Array.from(titles);
}

async function readExophaseGamesInPage() {
  const state = await waitForGamesDom(6000);
  if (state === 'cloudflare' || isCloudflareChallenge()) {
    return {
      ok: false,
      cloudflare: true,
      error:
        'O Exophase exibiu verificação de segurança da Cloudflare. Deixe a aba do seu perfil no Exophase carregada no navegador e clique em Sincronizar novamente.',
    };
  }

  const titlesSet = new Set();
  const html = document.documentElement?.innerHTML || '';

  // 1. Tenta extrair player_id do HTML ou dos scripts inline do Exophase
  const playerIdMatch =
    html.match(/player_id["']?\s*[:=]\s*["']?(\d+)/i) ||
    html.match(/data-playerid=["'](\d+)["']/i) ||
    html.match(/\/public\/player\/(\d+)\/games/i) ||
    html.match(/"playerid"\s*:\s*(\d+)/i);

  if (playerIdMatch?.[1]) {
    const pid = playerIdMatch[1];
    for (let page = 1; page <= 20; page++) {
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
          const completed = Boolean(item?.completed || item?.mastered || pct >= 20 || earned >= 5);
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

  return { ok: true, titles: Array.from(titlesSet) };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'MUSTPLAY_READ_EXOPHASE_DOM') {
    readExophaseGamesInPage()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Erro ao ler DOM do Exophase.' }));
    return true;
  }
  return false;
});

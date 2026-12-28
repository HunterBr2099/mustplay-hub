const YGP_BASE = 'https://yourgamerprofile.com/trpc';

function extractUsername(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return null;
  const match = cleaned.match(/yourgamerprofile\.com\/([^/?#]+)/i);
  const user = match ? match[1] : cleaned.replace(/^@/, '').replace(/\/+$/, '');
  return /^[a-zA-Z0-9_.-]{2,64}$/.test(user) ? user : null;
}

async function fetchTrpc(proc, input) {
  const encoded = encodeURIComponent(JSON.stringify(input));
  const resp = await fetch(`${YGP_BASE}/${proc}?input=${encoded}`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  return resp.json();
}

async function syncYgpProfile(profileUrl) {
  const username = extractUsername(profileUrl);
  if (!username) {
    throw new Error('Link do perfil YGP inválido. Ex.: https://yourgamerprofile.com/Hunter');
  }

  const profResp = await fetchTrpc('profile.getByUsername', { username });
  const prof = profResp?.result?.data;
  if (!prof?.username) {
    throw new Error('Perfil não encontrado no Your Gamer Profile.');
  }

  const titlesSet = new Set();
  for (const tabName of ['finished', 'completed']) {
    let cursor = undefined;
    for (let page = 0; page < 25; page++) {
      const payload = { username: prof.username, tab: tabName, limit: 50 };
      if (cursor !== undefined) payload.cursor = cursor;

      let gamesResp;
      try {
        gamesResp = await fetchTrpc('profile.getGames', payload);
      } catch {
        break;
      }
      const data = gamesResp?.result?.data;
      if (!data) break;

      for (const item of data.items || []) {
        if (item?.title) titlesSet.add(String(item.title).trim());
      }

      if (data.nextCursor === null || data.nextCursor === undefined) break;
      cursor = data.nextCursor;
    }
  }

  // Também detecta coletâneas com conquistas/progresso na aba 'all' em paralelo
  const collectionKeywords = [
    'Master Chief Collection',
    'Orange Box',
    'Legendary Edition',
    'Trilogy',
    'Collection',
    'All-Stars',
    'Requiem',
    'Return to Arkham',
  ];
  await Promise.all(
    collectionKeywords.map(async (kw) => {
      try {
        const colResp = await fetchTrpc('profile.getGames', {
          username: prof.username,
          tab: 'all',
          search: kw,
          limit: 20,
        });
        for (const item of colResp?.result?.data?.items || []) {
          const hasProgress =
            (item?.achievementsEarned || 0) > 0 ||
            (item?.progress || 0) > 0 ||
            (item?.playtimeMinutes || 0) >= 60;
          if (item?.title && hasProgress) {
            titlesSet.add(String(item.title).trim());
          }
        }
      } catch {
        // Ignora erro pontual de busca de coletânea
      }
    }),
  );

  return {
    ok: true,
    source: 'ygp',
    profile: {
      username: prof.username,
      name: prof.name || prof.username,
      image: prof.image || null,
    },
    total: titlesSet.size,
    titles: Array.from(titlesSet),
  };
}

function extractExophaseUsername(raw) {
  const cleaned = String(raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return null;
  const match = cleaned.match(/exophase\.com\/user\/([^/?#]+)/i);
  const user = match ? match[1] : cleaned.replace(/^@/, '');
  return /^[a-zA-Z0-9_.-]{2,64}$/.test(user) ? user : null;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

async function syncExophaseProfile(profileUrl) {
  const username = extractExophaseUsername(profileUrl);
  if (!username) {
    throw new Error('Link do perfil Exophase inválido. Ex.: https://www.exophase.com/user/HunterBr2099/');
  }

  const pageResp = await fetch(`https://www.exophase.com/user/${encodeURIComponent(username)}/`, {
    credentials: 'include',
    headers: { Accept: 'text/html,application/xhtml+xml' },
  });
  if (!pageResp.ok) {
    throw new Error(
      `Não foi possível abrir o perfil no Exophase (HTTP ${pageResp.status}). Abra exophase.com/user/${username}/ em uma aba primeiro se houver verificação Cloudflare.`,
    );
  }
  const html = await pageResp.text();
  const titlesSet = new Set();

  // 1. Tenta descobrir player_id interno do Exophase para consultar API paginada JSON
  const playerIdMatch =
    html.match(/player_id["']?\s*[:=]\s*["']?(\d+)/i) ||
    html.match(/data-playerid=["'](\d+)["']/i) ||
    html.match(/\/public\/player\/(\d+)\/games/i);

  if (playerIdMatch?.[1]) {
    const pid = playerIdMatch[1];
    for (let page = 1; page <= 12; page++) {
      try {
        const apiResp = await fetch(
          `https://api.exophase.com/public/player/${pid}/games?page=${page}&environment=all&sort=added`,
          { credentials: 'include', headers: { Accept: 'application/json' } },
        );
        if (!apiResp.ok) break;
        const json = await apiResp.json();
        const list = json?.games || json?.list || json?.data || [];
        if (!Array.isArray(list) || list.length === 0) break;
        for (const item of list) {
          const title = item?.meta?.title || item?.title || item?.name;
          const pct = Number(item?.percent ?? item?.progress ?? 0);
          const earned = Number(item?.earned_awards ?? item?.earned ?? 0);
          const completed = Boolean(item?.completed || item?.mastered || pct >= 35 || earned >= 10);
          if (title && completed) {
            titlesSet.add(decodeHtmlEntities(title));
          }
        }
        if (list.length < 25) break;
      } catch {
        break;
      }
    }
  }

  // 2. Fallback: parseia os cards de jogos direto do HTML da página do perfil
  if (titlesSet.size === 0) {
    const itemBlocks = html.split(/<li[^>]*class="[^"]*\bgame\b[^"]*"[^>]*>/i).slice(1);
    for (const block of itemBlocks) {
      const titleMatch =
        block.match(/<h3[^>]*class="[^"]*title[^"]*"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a>/i) ||
        block.match(/<a[^>]*class="[^"]*title[^"]*"[^>]*>([^<]+)<\/a>/i) ||
        block.match(/data-title="([^"]+)"/i);
      const pctMatch = block.match(/(\d{1,3})\s*%/);
      const isCompleted = /class="[^"]*\b(completed|mastered|platinum)\b/i.test(block);
      const pct = pctMatch ? Number(pctMatch[1]) : 0;
      if (titleMatch?.[1] && (isCompleted || pct >= 35)) {
        titlesSet.add(decodeHtmlEntities(titleMatch[1]));
      }
    }
  }

  return {
    ok: true,
    source: 'exophase',
    profile: { username, name: username, image: null },
    total: titlesSet.size,
    titles: Array.from(titlesSet),
  };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'MUSTPLAY_SYNC_YGP') {
    syncYgpProfile(msg.profileUrl)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Erro ao ler o perfil do YGP.' }));
    return true;
  }
  if (msg?.type === 'MUSTPLAY_SYNC_EXOPHASE') {
    syncExophaseProfile(msg.profileUrl)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Erro ao ler o perfil do Exophase.' }));
    return true;
  }
  return false;
});

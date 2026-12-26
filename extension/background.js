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

  // Também detecta coletâneas com conquistas/progresso na aba 'all' (ex.: Halo: Master Chief Collection)
  // para que o usuário possa confirmar individualmente quais jogos dentro do pacote já zerou.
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
  for (const kw of collectionKeywords) {
    try {
      const colResp = await fetchTrpc('profile.getGames', {
        username: prof.username,
        tab: 'all',
        search: kw,
        limit: 20,
      });
      for (const item of colResp?.result?.data?.items || []) {
        const hasProgress = (item?.achievementsEarned || 0) > 0 || (item?.progress || 0) > 0 || (item?.playtimeMinutes || 0) >= 60;
        if (item?.title && hasProgress) {
          titlesSet.add(String(item.title).trim());
        }
      }
    } catch {
      // Ignora erro pontual de busca de coletânea
    }
  }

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

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'MUSTPLAY_SYNC_YGP') {
    syncYgpProfile(msg.profileUrl)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Erro ao ler o perfil do YGP.' }));
    return true;
  }
  return false;
});

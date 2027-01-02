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

function waitForTabLoad(tabId, timeoutMs = 20000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, timeoutMs);

    function listener(updatedId, info) {
      if (updatedId === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        setTimeout(resolve, 600);
      }
    }
    chrome.tabs.onUpdated.addListener(listener);
  });
}

function sendTabMessage(tabId, payload) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, payload, (resp) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
      } else {
        resolve(resp || { ok: false, error: 'Sem resposta da aba do Exophase.' });
      }
    });
  });
}

async function syncExophaseProfile(profileUrl) {
  const username = extractExophaseUsername(profileUrl);
  if (!username) {
    throw new Error('Link do perfil Exophase inválido. Ex.: https://www.exophase.com/user/HunterBr2099/');
  }

  const targetUrl = `https://www.exophase.com/user/${encodeURIComponent(username)}/`;

  // 1. Procura uma aba já aberta do perfil do usuário no Exophase (evita 100% o 403 do Cloudflare!)
  const existingTabs = await chrome.tabs.query({ url: 'https://www.exophase.com/user/*' });
  let tab = existingTabs.find((t) => (t.url || '').toLowerCase().includes(`/user/${username.toLowerCase()}`));
  let createdTempTab = false;

  if (!tab) {
    tab = await chrome.tabs.create({ url: targetUrl, active: false });
    createdTempTab = true;
    await waitForTabLoad(tab.id, 20000);
  }

  let keepTabOpenForUser = false;

  try {
    let resp = await sendTabMessage(tab.id, { type: 'MUSTPLAY_READ_EXOPHASE_DOM' });

    // Se a aba já estava aberta antes de atualizar a extensão, recarrega uma vez para injetar exophase.js
    if (!resp?.ok && !resp?.cloudflare && !createdTempTab) {
      await chrome.tabs.reload(tab.id);
      await waitForTabLoad(tab.id, 20000);
      resp = await sendTabMessage(tab.id, { type: 'MUSTPLAY_READ_EXOPHASE_DOM' });
    }

    if (resp?.cloudflare) {
      keepTabOpenForUser = true;
      await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
      throw new Error(
        resp.error ||
          `O Exophase exibiu verificação da Cloudflare. Conclua a verificação na aba aberta (${targetUrl}) e clique em Sincronizar novamente.`,
      );
    }

    if (!resp?.ok) {
      throw new Error(
        resp?.error ||
          `Não foi possível ler a aba do Exophase. Abra ${targetUrl} no navegador, aguarde carregar e clique em Sincronizar novamente.`,
      );
    }

    const titles = Array.isArray(resp.titles) ? resp.titles : [];
    if (titles.length === 0 && createdTempTab) {
      keepTabOpenForUser = true;
      await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
      throw new Error(
        `A aba do Exophase abriu sem jogos carregados (provável verificação da Cloudflare). Aguarde o perfil carregar na aba aberta e clique em Sincronizar novamente.`,
      );
    }

    return {
      ok: true,
      source: 'exophase',
      profile: { username, name: username, image: null },
      total: titles.length,
      titles,
    };
  } finally {
    if (createdTempTab && !keepTabOpenForUser && tab?.id) {
      chrome.tabs.remove(tab.id).catch(() => {});
    }
  }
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

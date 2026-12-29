// Sinaliza para a página do Must-Play Hub que a extensão está instalada e ativa
const TARGET_ORIGIN = window.location.origin;

window.postMessage({ type: 'MUSTPLAY_EXT_READY', version: '0.1.4' }, TARGET_ORIGIN);

window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== TARGET_ORIGIN) return;
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'MUSTPLAY_EXT_PING') {
    window.postMessage({ type: 'MUSTPLAY_EXT_READY', version: '0.1.4' }, TARGET_ORIGIN);
    return;
  }

  if (data.type === 'MUSTPLAY_YGP_SYNC_REQUEST') {
    chrome.runtime.sendMessage(
      { type: 'MUSTPLAY_SYNC_YGP', profileUrl: data.profileUrl },
      (response) => {
        if (chrome.runtime.lastError) {
          window.postMessage(
            {
              type: 'MUSTPLAY_YGP_SYNC_RESPONSE',
              ok: false,
              error: 'A extensão não respondeu. Recarregue a página e tente novamente.',
            },
            TARGET_ORIGIN,
          );
          return;
        }
        window.postMessage({ type: 'MUSTPLAY_YGP_SYNC_RESPONSE', ...response }, TARGET_ORIGIN);
      },
    );
    return;
  }

  if (data.type === 'MUSTPLAY_EXOPHASE_SYNC_REQUEST') {
    chrome.runtime.sendMessage(
      { type: 'MUSTPLAY_SYNC_EXOPHASE', profileUrl: data.profileUrl },
      (response) => {
        if (chrome.runtime.lastError) {
          window.postMessage(
            {
              type: 'MUSTPLAY_EXOPHASE_SYNC_RESPONSE',
              ok: false,
              error: 'A extensão não respondeu. Atualize a extensão para a versão 0.1.4 e recarregue a página.',
            },
            TARGET_ORIGIN,
          );
          return;
        }
        window.postMessage({ type: 'MUSTPLAY_EXOPHASE_SYNC_RESPONSE', ...response }, TARGET_ORIGIN);
      },
    );
  }
});

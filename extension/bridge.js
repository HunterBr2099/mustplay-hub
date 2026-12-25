// Sinaliza para a página do Must-Play Hub que a extensão está instalada e ativa
window.postMessage({ type: 'MUSTPLAY_EXT_READY', version: '0.1.0' }, '*');

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'MUSTPLAY_EXT_PING') {
    window.postMessage({ type: 'MUSTPLAY_EXT_READY', version: '0.1.0' }, '*');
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
            '*',
          );
          return;
        }
        window.postMessage({ type: 'MUSTPLAY_YGP_SYNC_RESPONSE', ...response }, '*');
      },
    );
  }
});

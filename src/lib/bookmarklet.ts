import type { SyncSource } from '../types/catalog';

/**
 * Gera um Bookmarklet de 1 clique que funciona em:
 * - Your Gamer Profile (yourgamerprofile.com/<user>/games?tab=finished)
 * - RankOne (rankone.global/<user>/played)
 * - RecompAchievements (recompachievements.org)
 *
 * Ele lê os títulos diretamente da página aberta no navegador do usuário (sem precisar de login/API bloqueada)
 * e envia para o Must-Play Hub via hash de URL.
 */
export function buildUniversalSyncBookmarklet(appOrigin: string): string {
  const cleanOrigin = appOrigin.replace(/\/+$/, '');
  const code = `(function(){
var h=location.hostname.toLowerCase();
var src=h.includes('yourgamerprofile')?'ygp':h.includes('recomp')?'recompachievements':'text';
var set=new Set();
function add(t){if(!t)return;t=String(t).replace(/\\s+/g,' ').trim();if(t.length>=2&&t.length<=120)set.add(t);}
if(src==='ygp'){
  document.querySelectorAll('a[href*="/games/"],a[href*="/game/"],[data-game-title],img[alt]').forEach(function(el){
    if(el.tagName==='IMG'){var a=el.getAttribute('alt')||'';if(a&&!/avatar|logo|icon|badge|banner|trophy|achievement/i.test(a))add(a.replace(/\\s+cover$/i,''));}
    else{add(el.getAttribute('data-game-title')||el.textContent);}
  });
}else{
  document.querySelectorAll('a[href*="/game"],h2,h3,[class*="game"] [class*="title"],[class*="title"]').forEach(function(el){add(el.textContent);});
}
var list=Array.from(set);
if(!list.length){alert('Nenhum jogo encontrado nesta pagina. Role ate carregar sua lista (ex.: aba Finished no YGP) e tente novamente.');return;}
var payload=btoa(unescape(encodeURIComponent(JSON.stringify({source:src,url:location.href,titles:list}))));
window.open('${cleanOrigin}/#sync='+encodeURIComponent(payload),'_blank');
})();`;

  return 'javascript:' + code.replace(/\n+/g, '');
}

export interface IncomingHashPayload {
  source: SyncSource;
  url?: string;
  titles: string[];
}

export function readSyncPayloadFromHash(hash: string): IncomingHashPayload | null {
  if (!hash || !hash.startsWith('#sync=')) return null;
  try {
    const encoded = decodeURIComponent(hash.slice('#sync='.length));
    const jsonStr = decodeURIComponent(escape(atob(encoded)));
    const parsed = JSON.parse(jsonStr) as Partial<IncomingHashPayload>;
    if (!parsed || !Array.isArray(parsed.titles)) return null;
    return {
      source: (parsed.source as SyncSource) || 'text',
      url: parsed.url,
      titles: parsed.titles.filter((t): t is string => typeof t === 'string'),
    };
  } catch {
    return null;
  }
}

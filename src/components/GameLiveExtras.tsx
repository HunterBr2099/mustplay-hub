import { useEffect, useState } from 'react';
import { Camera, Cpu, ExternalLink, Images, MonitorCheck, Sparkles } from 'lucide-react';
import type { Language } from '../lib/i18n';

interface MediaData {
  source: string;
  url: string;
  esrb: string | null;
  screenshots: string[];
  pcRequirements: {
    minimum: string | null;
    recommended: string | null;
  } | null;
}

interface PcGamingWikiData {
  pageName: string;
  url: string;
  controller: string | null;
  ultrawide: string | null;
  fps60: string | null;
  fps120: string | null;
  steamCloud: string | null;
  rayTracing: string | null;
  upscaling: string | null;
  upscalingTechs: string[];
}

interface EnrichPayload {
  title: string;
  media: MediaData | null;
  pcgamingwiki: PcGamingWikiData | null;
}

const memoryCache = new Map<string, EnrichPayload>();

function fetchEnrich(params: {
  title: string;
  year?: number | null;
  isPc: boolean;
  steamAppId?: string | null;
}): Promise<EnrichPayload | null> {
  const key = `${params.title}::${params.year ?? ''}::${params.isPc ? '1' : '0'}::${params.steamAppId ?? ''}`;
  const cached = memoryCache.get(key);
  if (cached) return Promise.resolve(cached);

  const qs = new URLSearchParams({ title: params.title, isPc: params.isPc ? '1' : '0' });
  if (params.year) qs.set('year', String(params.year));
  if (params.steamAppId) qs.set('steamAppId', params.steamAppId);

  return fetch(`/api/game/enrich?${qs.toString()}`)
    .then((r) => (r.ok ? (r.json() as Promise<EnrichPayload>) : null))
    .then((payload) => {
      if (payload) memoryCache.set(key, payload);
      return payload;
    })
    .catch(() => null);
}

function normalizePcgwFlag(raw: string | null): { text: string; tone: 'ok' | 'warn' | 'neutral' } | null {
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (low === 'true' || low === 'full' || low === 'native' || low === 'sim') return { text: 'Suportado', tone: 'ok' };
  if (low === 'partial' || low === 'limited' || low === 'hackable' || low === 'parcial') return { text: 'Parcial / Patch', tone: 'warn' };
  if (low === 'false' || low === 'none' || low === 'não') return { text: 'Não', tone: 'warn' };
  return { text: raw, tone: 'neutral' };
}

export function GameLiveExtras({
  title,
  year,
  isPc,
  steamAppId,
  hideScreenshots = false,
  lang,
}: {
  title: string;
  year?: number | null;
  isPc: boolean;
  steamAppId?: string | null;
  hideScreenshots?: boolean;
  lang: Language;
}) {
  const isEn = lang === 'en';
  const cacheKey = `${title}::${year ?? ''}::${isPc ? '1' : '0'}::${steamAppId ?? ''}`;
  const [data, setData] = useState<EnrichPayload | null>(() => memoryCache.get(cacheKey) ?? null);
  const [loading, setLoading] = useState<boolean>(() => !memoryCache.has(cacheKey));

  useEffect(() => {
    const cached = memoryCache.get(cacheKey);
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    fetchEnrich({ title, year, isPc, steamAppId })
      .then((payload) => {
        if (active && payload) setData(payload);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cacheKey, title, year, isPc, steamAppId]);

  if (loading) {
    return (
      <div className="live-extras-box is-loading">
        {isPc
          ? isEn
            ? 'Checking PC specs, upscaling (DLSS/FSR/XeSS), requirements & screenshots...'
            : 'Consultando ficha técnica PC, upscaling (DLSS/FSR/XeSS), requisitos e screenshots desta versão...'
          : isEn
            ? 'Loading screenshots for this edition...'
            : 'Carregando screenshots desta versão...'}
      </div>
    );
  }

  if (!data || (!data.pcgamingwiki && !data.media)) {
    return null;
  }

  const { pcgamingwiki, media } = data;
  const ctrl = normalizePcgwFlag(pcgamingwiki?.controller ?? null);
  const uw = normalizePcgwFlag(pcgamingwiki?.ultrawide ?? null);
  const fps60 = normalizePcgwFlag(pcgamingwiki?.fps60 ?? null);
  const fps120 = normalizePcgwFlag(pcgamingwiki?.fps120 ?? null);
  const cloud = normalizePcgwFlag(pcgamingwiki?.steamCloud ?? null);
  const rt = normalizePcgwFlag(pcgamingwiki?.rayTracing ?? null);
  const upscalingTechs = pcgamingwiki?.upscalingTechs ?? [];
  const hasUpscalingInfo = upscalingTechs.length > 0 || Boolean(pcgamingwiki?.upscaling);

  const showShots = !hideScreenshots && Boolean(media && media.screenshots.length > 0);
  const showReqs = Boolean(isPc && media?.pcRequirements);

  return (
    <div className="live-extras-stack">
      {/* 1. Ficha Técnica PC + Upscaling (apenas para edições com PC) */}
      {isPc && pcgamingwiki && (ctrl || uw || fps60 || fps120 || cloud || rt || hasUpscalingInfo) && (
        <section className="live-extras-box">
          <div className="live-extras-header">
            <h4 className="live-extras-title">
              <MonitorCheck size={14} aria-hidden="true" />
              {isEn ? 'PC Specs & Upscaling (PCGamingWiki)' : 'Ficha Técnica PC e Upscaling (PCGamingWiki)'}
            </h4>
            <a href={pcgamingwiki.url} target="_blank" rel="noreferrer" className="live-extras-link">
              PCGamingWiki <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>
          <div className="trophy-metrics-grid">
            <div className={`trophy-metric ${upscalingTechs.length > 0 ? 'is-ok' : 'is-warn'}`}>
              <span>
                <Sparkles size={10} style={{ verticalAlign: 'middle', marginRight: '3px' }} aria-hidden="true" />
                Upscaling
              </span>
              <strong>
                {upscalingTechs.length > 0 ? upscalingTechs.join(', ') : isEn ? 'None / Native' : 'Não suportado'}
              </strong>
            </div>
            {rt && (
              <div className={`trophy-metric ${rt.tone === 'ok' ? 'is-ok' : ''}`}>
                <span>Ray Tracing</span>
                <strong>{rt.text}</strong>
              </div>
            )}
            {ctrl && (
              <div className={`trophy-metric ${ctrl.tone === 'ok' ? 'is-ok' : ctrl.tone === 'warn' ? 'is-warn' : ''}`}>
                <span>{isEn ? 'Controller' : 'Controle'}</span>
                <strong>{ctrl.text}</strong>
              </div>
            )}
            {uw && (
              <div className={`trophy-metric ${uw.tone === 'ok' ? 'is-ok' : uw.tone === 'warn' ? 'is-warn' : ''}`}>
                <span>Ultrawide</span>
                <strong>{uw.text}</strong>
              </div>
            )}
            {fps60 && (
              <div className={`trophy-metric ${fps60.tone === 'ok' ? 'is-ok' : fps60.tone === 'warn' ? 'is-warn' : ''}`}>
                <span>60 FPS</span>
                <strong>{fps60.text}</strong>
              </div>
            )}
            {fps120 && (
              <div className={`trophy-metric ${fps120.tone === 'ok' ? 'is-ok' : fps120.tone === 'warn' ? 'is-warn' : ''}`}>
                <span>120+ FPS</span>
                <strong>{fps120.text}</strong>
              </div>
            )}
            {cloud && (
              <div className={`trophy-metric ${cloud.tone === 'ok' ? 'is-ok' : cloud.tone === 'warn' ? 'is-warn' : ''}`}>
                <span>Steam Cloud</span>
                <strong>{cloud.text}</strong>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2. Requisitos PC (apenas PC) + Screenshots desta versão (oculto quando há Mixer de todas as versões) */}
      {media && (showReqs || showShots) && (
        <section className="live-extras-box">
          <div className="live-extras-header">
            <h4 className="live-extras-title">
              <Camera size={14} aria-hidden="true" />
              {showReqs && showShots
                ? isEn
                  ? `Screenshots & PC Requirements (${media.source})`
                  : `Screenshots e Requisitos PC (${media.source})`
                : showReqs
                  ? isEn
                    ? `PC Requirements (${media.source})`
                    : `Requisitos PC (${media.source})`
                  : isEn
                    ? `Screenshots (${media.source})`
                    : `Screenshots desta versão (${media.source})`}
              {media.esrb && <span className="badge badge-source">ESRB: {media.esrb}</span>}
            </h4>
            {media.url && (
              <a href={media.url} target="_blank" rel="noreferrer" className="live-extras-link">
                {media.source} <ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
          </div>

          {showReqs && media.pcRequirements && (
            <div className="rawg-reqs-grid" style={{ marginBottom: showShots ? '12px' : 0 }}>
              {media.pcRequirements.minimum && (
                <div className="rawg-req-pre">
                  <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Cpu size={13} aria-hidden="true" /> {isEn ? 'Minimum (PC)' : 'Requisitos Mínimos (PC)'}
                  </div>
                  {media.pcRequirements.minimum}
                </div>
              )}
              {media.pcRequirements.recommended && (
                <div className="rawg-req-pre">
                  <div style={{ fontWeight: 700, color: 'var(--text)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Cpu size={13} aria-hidden="true" /> {isEn ? 'Recommended (PC)' : 'Requisitos Recomendados (PC)'}
                  </div>
                  {media.pcRequirements.recommended}
                </div>
              )}
            </div>
          )}

          {showShots && (
            <div className="rawg-screenshots-grid">
              {media.screenshots.map((src, idx) => (
                <a key={src} href={src} target="_blank" rel="noreferrer" className="rawg-shot-link">
                  <img src={src} alt={`${title} screenshot ${idx + 1}`} loading="lazy" referrerPolicy="no-referrer" />
                </a>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export interface MixerEditionTarget {
  label: string;
  title: string;
  year: number | null;
  isPc: boolean;
  steamAppId?: string | null;
}

/** Mixer visual que reúne screenshots de todas as versões do jogo (Original, Remaster, Remake) lado a lado. */
export function GameVersionsMixer({
  targets,
  lang,
}: {
  targets: MixerEditionTarget[];
  lang: Language;
}) {
  const isEn = lang === 'en';
  const [shots, setShots] = useState<Array<{ src: string; label: string }>>([]);

  const sig = targets.map((t) => `${t.title}:${t.year ?? ''}:${t.steamAppId ?? ''}`).join('|');

  useEffect(() => {
    if (targets.length < 2) return;
    let active = true;
    Promise.all(
      targets.slice(0, 4).map(async (t) => {
        const payload = await fetchEnrich({
          title: t.title,
          year: t.year,
          isPc: t.isPc,
          steamAppId: t.steamAppId,
        });
        return (payload?.media?.screenshots ?? []).slice(0, 2).map((src) => ({ src, label: t.label }));
      }),
    ).then((groups) => {
      if (!active) return;
      const seen = new Set<string>();
      const mixed: Array<{ src: string; label: string }> = [];
      for (const grp of groups) {
        for (const item of grp) {
          if (seen.has(item.src)) continue;
          seen.add(item.src);
          mixed.push(item);
        }
      }
      setShots(mixed);
    });
    return () => {
      active = false;
    };
  }, [sig]);

  if (targets.length < 2 || shots.length < 2) return null;

  return (
    <section className="live-extras-box" style={{ marginTop: '12px' }}>
      <h4 className="live-extras-title">
        <Images size={14} aria-hidden="true" />
        {isEn ? 'All Versions Screenshot Mixer' : 'Mixer de Imagens (Todas as versões)'}
      </h4>
      <div className="rawg-screenshots-grid">
        {shots.map((item, idx) => (
          <a key={`${item.src}-${idx}`} href={item.src} target="_blank" rel="noreferrer" className="rawg-shot-link mixer-shot">
            <img src={item.src} alt={`${item.label} screenshot`} loading="lazy" referrerPolicy="no-referrer" />
            <span className="mixer-shot-label">{item.label}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

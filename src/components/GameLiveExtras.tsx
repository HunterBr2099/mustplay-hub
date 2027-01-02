import { useEffect, useState } from 'react';
import { Camera, Cpu, ExternalLink, MonitorCheck, Sparkles } from 'lucide-react';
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

function normalizePcgwFlag(raw: string | null): { text: string; tone: 'ok' | 'warn' | 'neutral' } | null {
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (low === 'true' || low === 'full' || low === 'native') return { text: 'Suportado', tone: 'ok' };
  if (low === 'partial' || low === 'limited' || low === 'hackable') return { text: 'Parcial / Patch', tone: 'warn' };
  if (low === 'false' || low === 'none') return { text: 'Não', tone: 'warn' };
  return { text: raw, tone: 'neutral' };
}

export function GameLiveExtras({
  title,
  year,
  steamAppId,
  lang,
}: {
  title: string;
  year?: number | null;
  steamAppId?: string | null;
  lang: Language;
}) {
  const isEn = lang === 'en';
  const cacheKey = `${title}::${year ?? ''}::${steamAppId ?? ''}`;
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
    const params = new URLSearchParams({ title });
    if (year) params.set('year', String(year));
    if (steamAppId) params.set('steamAppId', steamAppId);

    fetch(`/api/game/enrich?${params.toString()}`)
      .then((r) => (r.ok ? (r.json() as Promise<EnrichPayload>) : null))
      .then((payload) => {
        if (!active) return;
        if (payload) {
          memoryCache.set(cacheKey, payload);
          setData(payload);
        }
      })
      .catch(() => {
        // Silencioso em caso de indisponibilidade de rede
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cacheKey, title, steamAppId]);

  if (loading) {
    return (
      <div className="live-extras-box is-loading">
        {isEn
          ? 'Checking PC specs, upscaling (DLSS/FSR/XeSS), requirements & screenshots...'
          : 'Consultando ficha técnica PC, upscaling (DLSS/FSR/XeSS), requisitos e screenshots...'}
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

  return (
    <div className="live-extras-stack">
      {/* 1. PCGamingWiki - Ficha Técnica PC + Upscaling (DLSS / FSR / XeSS) */}
      {pcgamingwiki && (ctrl || uw || fps60 || fps120 || cloud || rt || hasUpscalingInfo) && (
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

      {/* 2. Requisitos de PC + Screenshots Oficiais (Steam / RAWG) */}
      {media && (media.pcRequirements || media.screenshots.length > 0) && (
        <section className="live-extras-box">
          <div className="live-extras-header">
            <h4 className="live-extras-title">
              <Camera size={14} aria-hidden="true" />
              {isEn ? `Screenshots & PC Requirements (${media.source})` : `Screenshots e Requisitos PC (${media.source})`}
              {media.esrb && <span className="badge badge-source">ESRB: {media.esrb}</span>}
            </h4>
            {media.url && (
              <a href={media.url} target="_blank" rel="noreferrer" className="live-extras-link">
                {media.source} <ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
          </div>

          {media.pcRequirements && (
            <div className="rawg-reqs-grid" style={{ marginBottom: media.screenshots.length > 0 ? '12px' : 0 }}>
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

          {media.screenshots.length > 0 && (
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

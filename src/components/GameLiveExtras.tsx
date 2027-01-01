import { useEffect, useState } from 'react';
import { Camera, Cpu, ExternalLink, MonitorCheck, Tag } from 'lucide-react';
import type { Language } from '../lib/i18n';

interface CheapSharkData {
  gameId: string;
  matchedTitle: string;
  cheapestPriceUsd: number;
  retailPriceUsd: number | null;
  savingsPct: number;
  storeName: string;
  dealUrl: string;
  historicalLowUsd: number | null;
}

interface RawgData {
  slug: string;
  name: string;
  url: string;
  rating: number | null;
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
}

interface EnrichPayload {
  title: string;
  cheapshark: CheapSharkData | null;
  rawg: RawgData | null;
  pcgamingwiki: PcGamingWikiData | null;
}

const memoryCache = new Map<string, EnrichPayload>();

function formatUsd(val: number): string {
  return `$${val.toFixed(2)}`;
}

function normalizePcgwFlag(raw: string | null): { text: string; tone: 'ok' | 'warn' | 'neutral' } | null {
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (low === 'true' || low === 'full' || low === 'native') return { text: 'Suportado', tone: 'ok' };
  if (low === 'partial' || low === 'limited' || low === 'hackable') return { text: 'Parcial / Patch', tone: 'warn' };
  if (low === 'false' || low === 'none') return { text: 'Não', tone: 'warn' };
  return { text: raw, tone: 'neutral' };
}

export function GameLiveExtras({ title, lang }: { title: string; lang: Language }) {
  const isEn = lang === 'en';
  const [data, setData] = useState<EnrichPayload | null>(() => memoryCache.get(title) ?? null);
  const [loading, setLoading] = useState<boolean>(() => !memoryCache.has(title));

  useEffect(() => {
    const cached = memoryCache.get(title);
    if (cached) {
      setData(cached);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    fetch(`/api/game/enrich?title=${encodeURIComponent(title)}`)
      .then((r) => (r.ok ? (r.json() as Promise<EnrichPayload>) : null))
      .then((payload) => {
        if (!active) return;
        if (payload) {
          memoryCache.set(title, payload);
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
  }, [title]);

  if (loading) {
    return (
      <div className="live-extras-box is-loading">
        {isEn
          ? 'Checking live PC deals (CheapShark), PCGamingWiki specs & RAWG screenshots...'
          : 'Consultando ofertas PC (CheapShark), ficha técnica (PCGamingWiki) e screenshots (RAWG)...'}
      </div>
    );
  }

  if (!data || (!data.cheapshark && !data.pcgamingwiki && !data.rawg)) {
    return null;
  }

  const { cheapshark, pcgamingwiki, rawg } = data;
  const ctrl = normalizePcgwFlag(pcgamingwiki?.controller ?? null);
  const uw = normalizePcgwFlag(pcgamingwiki?.ultrawide ?? null);
  const fps60 = normalizePcgwFlag(pcgamingwiki?.fps60 ?? null);
  const fps120 = normalizePcgwFlag(pcgamingwiki?.fps120 ?? null);
  const cloud = normalizePcgwFlag(pcgamingwiki?.steamCloud ?? null);

  return (
    <div className="live-extras-stack">
      {/* 1. CheapShark - Melhor Preço PC */}
      {cheapshark && (
        <section className="live-extras-box">
          <h4 className="live-extras-title">
            <Tag size={14} aria-hidden="true" />
            {isEn ? 'Best PC Price (CheapShark)' : 'Melhor Preço no PC (CheapShark)'}
          </h4>
          <div className="cheapshark-row">
            <div className="cheapshark-prices">
              <strong className="cheapshark-current">{formatUsd(cheapshark.cheapestPriceUsd)}</strong>
              {cheapshark.retailPriceUsd && cheapshark.retailPriceUsd > cheapshark.cheapestPriceUsd && (
                <span className="cheapshark-retail">{formatUsd(cheapshark.retailPriceUsd)}</span>
              )}
              {cheapshark.savingsPct > 0 && (
                <span className="badge badge-meta">-{cheapshark.savingsPct}%</span>
              )}
              <span className="badge badge-source">{cheapshark.storeName}</span>
              {cheapshark.historicalLowUsd !== null && (
                <span className="cheapshark-low">
                  {isEn ? 'Historical low: ' : 'Menor histórico: '}
                  <strong>{formatUsd(cheapshark.historicalLowUsd)}</strong>
                </span>
              )}
            </div>
            <a href={cheapshark.dealUrl} target="_blank" rel="noreferrer" className="btn btn-sm btn-primary">
              {isEn ? 'View deal' : 'Ver oferta'} <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
        </section>
      )}

      {/* 2. PCGamingWiki - Ficha Técnica PC */}
      {pcgamingwiki && (ctrl || uw || fps60 || fps120 || cloud) && (
        <section className="live-extras-box">
          <div className="live-extras-header">
            <h4 className="live-extras-title">
              <MonitorCheck size={14} aria-hidden="true" />
              {isEn ? 'PC Technical Specs (PCGamingWiki)' : 'Ficha Técnica de PC (PCGamingWiki)'}
            </h4>
            <a href={pcgamingwiki.url} target="_blank" rel="noreferrer" className="live-extras-link">
              PCGamingWiki <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>
          <div className="trophy-metrics-grid">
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

      {/* 3. RAWG - Screenshots & Requisitos de PC */}
      {rawg && (rawg.screenshots.length > 0 || rawg.pcRequirements) && (
        <section className="live-extras-box">
          <div className="live-extras-header">
            <h4 className="live-extras-title">
              <Camera size={14} aria-hidden="true" />
              {isEn ? 'Screenshots & PC Requirements (RAWG)' : 'Screenshots e Requisitos PC (RAWG)'}
              {rawg.esrb && <span className="badge badge-source">ESRB: {rawg.esrb}</span>}
            </h4>
            <a href={rawg.url} target="_blank" rel="noreferrer" className="live-extras-link">
              RAWG.io <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>

          {rawg.screenshots.length > 0 && (
            <div className="rawg-screenshots-grid">
              {rawg.screenshots.map((src, idx) => (
                <a key={src} href={src} target="_blank" rel="noreferrer" className="rawg-shot-link">
                  <img src={src} alt={`${title} screenshot ${idx + 1}`} loading="lazy" referrerPolicy="no-referrer" />
                </a>
              ))}
            </div>
          )}

          {rawg.pcRequirements && (
            <details className="rawg-reqs-details">
              <summary>
                <Cpu size={13} aria-hidden="true" />
                {isEn ? 'View PC System Requirements' : 'Ver Requisitos Mínimos e Recomendados (PC)'}
              </summary>
              <div className="rawg-reqs-grid">
                {rawg.pcRequirements.minimum && (
                  <pre className="rawg-req-pre">{rawg.pcRequirements.minimum}</pre>
                )}
                {rawg.pcRequirements.recommended && (
                  <pre className="rawg-req-pre">{rawg.pcRequirements.recommended}</pre>
                )}
              </div>
            </details>
          )}
        </section>
      )}
    </div>
  );
}

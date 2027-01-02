import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, ExternalLink, Gift, Globe, Package, Search, Sparkles } from 'lucide-react';
import type { Language } from '../lib/i18n';

interface GiveawayItem {
  id: string;
  title: string;
  kind: 'game' | 'dlc' | 'loot';
  status: 'active' | 'upcoming';
  store: string;
  platforms: string;
  worth: string | null;
  worthUsd?: number | null;
  isFeaturedQuality?: boolean;
  thumbnail: string | null;
  description: string;
  instructions: string | null;
  claimUrl: string;
  startDate: string | null;
  endDate: string | null;
  source: 'epic' | 'luna' | 'gamerpower' | 'cheapshark';
}

interface RegionInfo {
  country: string;
  label: string;
}

const CLAIMED_STORAGE_KEY = 'mustplay_claimed_giveaways_v1';
const REGION_STORAGE_KEY = 'mustplay_giveaways_region_v1';

const REGION_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'AUTO', label: 'Minha região (Automático)' },
  { code: 'BR', label: 'Brasil (BR)' },
  { code: 'PT', label: 'Portugal (PT)' },
  { code: 'US', label: 'Estados Unidos (US)' },
  { code: 'GB', label: 'Reino Unido (GB)' },
  { code: 'ES', label: 'Espanha (ES)' },
  { code: 'MX', label: 'México (MX)' },
  { code: 'AR', label: 'Argentina (AR)' },
  { code: 'DE', label: 'Alemanha (DE)' },
  { code: 'FR', label: 'França (FR)' },
  { code: 'JP', label: 'Japão (JP)' },
];

function formatEndLabel(endDate: string | null): string | null {
  if (!endDate) return null;
  const parsed = Date.parse(endDate.includes('T') ? endDate : `${endDate.replace(' ', 'T')}T23:59:59Z`);
  if (Number.isNaN(parsed)) return null;
  const diffMs = parsed - Date.now();
  if (diffMs <= 0) return 'Encerrando';
  const days = Math.floor(diffMs / 86_400_000);
  const hours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  if (days >= 1) return `Termina em ${days}d ${hours}h`;
  return `Termina em ${Math.max(1, hours)}h`;
}

export function FreeGamesView({ lang }: { lang: Language }) {
  const isEn = lang === 'en';
  const [items, setItems] = useState<GiveawayItem[]>([]);
  const [detectedRegion, setDetectedRegion] = useState<RegionInfo | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<string>(() => {
    try {
      return localStorage.getItem(REGION_STORAGE_KEY) || 'AUTO';
    } catch {
      return 'AUTO';
    }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<'all' | 'game' | 'dlc' | 'loot'>('game');
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [onlyQuality, setOnlyQuality] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [hideClaimed, setHideClaimed] = useState(false);
  const [claimedIds, setClaimedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CLAIMED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CLAIMED_STORAGE_KEY, JSON.stringify(claimedIds));
    } catch {
      // ignore storage quota errors
    }
  }, [claimedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(REGION_STORAGE_KEY, selectedRegion);
    } catch {
      // ignore
    }
  }, [selectedRegion]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const query = selectedRegion !== 'AUTO' ? `?country=${encodeURIComponent(selectedRegion)}` : '';
    fetch(`/api/giveaways${query}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data: { items?: GiveawayItem[]; region?: RegionInfo }) => {
        if (!active) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        if (data.region) setDetectedRegion(data.region);
      })
      .catch(() => {
        if (active) {
          setError(
            isEn
              ? 'Could not load temporary free games right now.'
              : 'Não foi possível carregar os jogos grátis temporários agora.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedRegion, isEn]);

  const toggleClaimed = (id: string) => {
    setClaimedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const baseItems = useMemo(() => {
    if (!onlyQuality) return items;
    return items.filter((item) => item.isFeaturedQuality !== false);
  }, [items, onlyQuality]);

  const stores = useMemo(() => {
    const s = new Set<string>();
    for (const item of baseItems) s.add(item.store);
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [baseItems]);

  const counts = useMemo(() => {
    let games = 0;
    let dlcs = 0;
    let loot = 0;
    for (const it of baseItems) {
      if (it.kind === 'game') games++;
      else if (it.kind === 'dlc') dlcs++;
      else loot++;
    }
    return { games, dlcs, loot };
  }, [baseItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseItems.filter((item) => {
      if (hideClaimed && claimedIds.includes(item.id)) return false;
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (storeFilter !== 'all' && item.store !== storeFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.store} ${item.platforms} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [baseItems, kindFilter, storeFilter, search, hideClaimed, claimedIds]);

  const activeItems = filtered.filter((i) => i.status === 'active');
  const upcomingItems = filtered.filter((i) => i.status === 'upcoming');

  const renderCard = (item: GiveawayItem) => {
    const isClaimed = claimedIds.includes(item.id);
    const endLabel = formatEndLabel(item.endDate);
    const kindLabel = item.kind === 'game' ? 'Jogo Completo' : item.kind === 'dlc' ? 'DLC / Expansão' : 'Item / Beta';

    return (
      <article key={item.id} className={`freetogame-card ${isClaimed ? 'is-claimed' : ''}`}>
        <div className="freetogame-thumb">
          {item.thumbnail ? (
            <>
              <img className="cover-backdrop" aria-hidden="true" src={item.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" />
              <img className="freetogame-thumb-img" src={item.thumbnail} alt={item.title} loading="lazy" referrerPolicy="no-referrer" />
            </>
          ) : (
            <div className="cover-placeholder">Sem imagem</div>
          )}
          <span className={`badge freetogame-free-pill ${item.status === 'upcoming' ? 'badge-combined' : 'badge-meta'}`}>
            {item.status === 'upcoming' ? 'EM BREVE' : '100% GRÁTIS'}
          </span>
        </div>

        <div className="freetogame-body">
          <div className="award-badges-row">
            <span className={`badge ${item.store.includes('Amazon') ? 'badge-goty' : 'badge-combined'}`}>
              {item.store}
            </span>
            <span className="badge badge-source">
              {item.kind === 'dlc' ? <Package size={11} aria-hidden="true" /> : <Gift size={11} aria-hidden="true" />}{' '}
              {kindLabel}
            </span>
            {endLabel && (
              <span className="badge badge-source">
                <Clock size={11} aria-hidden="true" /> {endLabel}
              </span>
            )}
          </div>

          <h3 className="award-game-title">{item.title}</h3>

          <div className="giveaway-price-row">
            {item.worth && <span className="cheapshark-retail">{item.worth}</span>}
            <strong className="cheapshark-current">GRÁTIS</strong>
            <span style={{ fontSize: '0.74rem', color: 'var(--muted)' }}>· {item.platforms}</span>
          </div>

          {item.description && item.description.trim().toLowerCase() !== item.title.trim().toLowerCase() && (
            <p className="freetogame-desc">{item.description}</p>
          )}

          {item.instructions && (
            <details className="giveaway-instructions">
              <summary>Como resgatar</summary>
              <p>{item.instructions}</p>
            </details>
          )}

          <div className="quick-links-list" style={{ marginTop: 'auto', paddingTop: '8px' }}>
            <a href={item.claimUrl} target="_blank" rel="noreferrer" className="btn btn-sm btn-primary">
              <Gift size={13} aria-hidden="true" /> {item.status === 'upcoming' ? 'Ver na loja' : 'Resgatar grátis'}{' '}
              <ExternalLink size={11} aria-hidden="true" />
            </a>
            <button
              type="button"
              className={`btn btn-sm ${isClaimed ? 'btn-success-active' : ''}`}
              onClick={() => toggleClaimed(item.id)}
            >
              <Check size={13} aria-hidden="true" /> {isClaimed ? 'Resgatado' : 'Já resgatei'}
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <section className="releases-view" aria-label="Jogos e DLCs Grátis Temporários">
      <div className="releases-hero" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Gift size={22} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <h2 style={{ margin: 0 }}>Jogos e DLCs Grátis para Resgatar</h2>
          {detectedRegion && (
            <span className="badge badge-meta">
              <Globe size={11} aria-hidden="true" /> Região: {detectedRegion.label}
            </span>
          )}
          <span className="badge badge-combined">{counts.games} jogos</span>
          {counts.dlcs > 0 && <span className="badge badge-source">{counts.dlcs} DLCs</span>}
        </div>
        <p style={{ margin: '8px 0 0', color: 'var(--muted)', maxWidth: '82ch' }}>
          Apenas <strong>jogos e DLCs de verdade</strong> disponíveis na sua região para resgatar gratuitamente por
          tempo limitado na <strong>Epic Games Store</strong>, <strong>Amazon Luna (Prime)</strong>,{' '}
          <strong>Steam</strong>, <strong>GOG</strong> e consoles.
        </p>
      </div>

      <div className="releases-toolbar" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: '180px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            className="input"
            style={{ paddingLeft: '32px', width: '100%' }}
            placeholder="Buscar jogo, DLC ou loja..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="input"
          aria-label="Região das ofertas"
          value={selectedRegion}
          onChange={(e) => setSelectedRegion(e.target.value)}
        >
          {REGION_OPTIONS.map((reg) => (
            <option key={reg.code} value={reg.code}>
              {reg.label}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label="Filtrar por tipo"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as 'all' | 'game' | 'dlc' | 'loot')}
        >
          <option value="game">Só Jogos Completos ({counts.games})</option>
          <option value="dlc">Só DLCs / Expansões ({counts.dlcs})</option>
          {!onlyQuality && <option value="loot">Itens / Betas ({counts.loot})</option>}
          <option value="all">Tudo ({baseItems.length})</option>
        </select>

        <select
          className="input"
          aria-label="Filtrar por loja"
          value={storeFilter}
          onChange={(e) => setStoreFilter(e.target.value)}
        >
          <option value="all">Todas as lojas ({stores.length})</option>
          {stores.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={onlyQuality}
            onChange={(e) => {
              setOnlyQuality(e.target.checked);
              setStoreFilter('all');
            }}
          />
          Só lojas oficiais (sem shovelware)
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={hideClaimed} onChange={(e) => setHideClaimed(e.target.checked)} />
          Ocultar já resgatados
        </label>
      </div>

      {loading ? (
        <div className="empty-state" style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--muted)' }}>
          Buscando jogos e DLCs grátis disponíveis na sua região...
        </div>
      ) : error ? (
        <div className="alert-box alert-error">{error}</div>
      ) : filtered.length === 0 ? (
        <div className="empty-state" style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--muted)' }}>
          Nenhuma oferta gratuita encontrada com esses filtros no momento.
        </div>
      ) : (
        <>
          {activeItems.length > 0 && (
            <>
              <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.05rem' }}>
                <Sparkles size={16} style={{ color: '#4ade80' }} aria-hidden="true" />
                Disponíveis para resgatar agora ({activeItems.length})
              </h3>
              <div className="freetogame-grid">{activeItems.map(renderCard)}</div>
            </>
          )}

          {upcomingItems.length > 0 && (
            <>
              <h3 style={{ margin: '28px 0 12px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.05rem' }}>
                <Clock size={16} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                Em breve na Epic Games Store ({upcomingItems.length})
              </h3>
              <div className="freetogame-grid">{upcomingItems.map(renderCard)}</div>
            </>
          )}
        </>
      )}
    </section>
  );
}

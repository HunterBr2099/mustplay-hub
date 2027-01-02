import { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, EyeOff, Gamepad2, Globe, Monitor, Sparkles, Trophy, Users, Wrench } from 'lucide-react';
import { GameAwardsDetails } from './GameAwardsDetails';
import { getAchievementSupport } from '../lib/achievementsInfo';
import { getAwardsForGame, getAwardShortLabel, translateAwardCategory } from '../lib/awards';
import { formatScore, type Language } from '../lib/i18n';
import { normalizeTitle } from '../lib/matching';
import type { CatalogGame, GameStatus, UserGameEntry } from '../types/catalog';

export interface CoopGameItem {
  id: string;
  title: string;
  year: number;
  genre: string;
  developer?: string;
  publisher?: string;
  maxPlayers: string;
  splitScreen: boolean;
  online: boolean;
  viaMod: boolean;
  remotePlay: boolean;
  parsec: boolean;
  consoleCoop: boolean;
  crossplay: boolean;
  platforms: string[];
  modName?: string;
  modUrl?: string;
  notes: string;
  storeUrl: string;
  coverUrl?: string | null;
}

export interface CoopCatalogData {
  meta: {
    updatedAt: string;
    total: number;
  };
  items: CoopGameItem[];
}

interface CoopViewProps {
  data: CoopCatalogData | null;
  lang: Language;
  catalogGames?: CatalogGame[];
  entries?: Record<string, UserGameEntry>;
  onSetStatus?: (gameId: string, status: GameStatus) => void;
  completedTitleKeys: Set<string>;
}

type CoopFilter = 'all' | 'splitScreen' | 'online' | 'viaMod' | 'remoteParsec' | 'console' | 'crossplay';
const COOP_STATUS_KEY = 'mustplay_coop_status_v1';

export function CoopView({
  data,
  lang,
  catalogGames = [],
  entries = {},
  onSetStatus,
  completedTitleKeys,
}: CoopViewProps) {
  const isEn = lang === 'en';
  const [filter, setFilter] = useState<CoopFilter>('all');
  const [search, setSearch] = useState('');
  const [hideBeaten, setHideBeaten] = useState(false);
  const [hideHidden, setHideHidden] = useState(true);
  const [localStatuses, setLocalStatuses] = useState<Record<string, GameStatus>>(() => {
    try {
      const raw = localStorage.getItem(COOP_STATUS_KEY);
      return raw ? (JSON.parse(raw) as Record<string, GameStatus>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(COOP_STATUS_KEY, JSON.stringify(localStatuses));
    } catch {
      // ignore
    }
  }, [localStatuses]);

  const catalogByNorm = useMemo(() => {
    const map = new Map<string, CatalogGame>();
    for (const g of catalogGames) {
      map.set(normalizeTitle(g.title), g);
      for (const a of g.aliases ?? []) map.set(normalizeTitle(a), g);
    }
    return map;
  }, [catalogGames]);

  const findCatalogGame = (item: CoopGameItem): CatalogGame | undefined => {
    const clean = item.title.replace(/\([^)]*\)/g, '').trim();
    return catalogByNorm.get(normalizeTitle(clean));
  };

  const getItemStatus = (item: CoopGameItem, catGame?: CatalogGame): GameStatus => {
    if (catGame && entries[catGame.id]?.status) return entries[catGame.id].status;
    if (localStatuses[item.id]) return localStatuses[item.id];
    const clean = item.title.replace(/\([^)]*\)/g, '').trim();
    const k = normalizeTitle(clean);
    if (k && completedTitleKeys.has(k)) return 'completed';
    return 'unplayed';
  };

  const toggleItemStatus = (item: CoopGameItem, target: GameStatus, catGame?: CatalogGame) => {
    const current = getItemStatus(item, catGame);
    const next: GameStatus = current === target ? 'unplayed' : target;
    if (catGame && onSetStatus) {
      onSetStatus(catGame.id, next);
    }
    setLocalStatuses((prev) => ({ ...prev, [item.id]: next }));
  };

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.items.filter((item) => {
      const catGame = findCatalogGame(item);
      const st = getItemStatus(item, catGame);
      if (hideBeaten && st === 'completed') return false;
      if (hideHidden && st === 'hidden') return false;
      if (filter === 'splitScreen' && !item.splitScreen) return false;
      if (filter === 'online' && !item.online) return false;
      if (filter === 'viaMod' && !item.viaMod) return false;
      if (filter === 'remoteParsec' && !item.remotePlay && !item.parsec) return false;
      if (filter === 'console' && !item.consoleCoop) return false;
      if (filter === 'crossplay' && !item.crossplay) return false;
      if (q) {
        const hay = `${item.title} ${item.genre} ${item.developer ?? ''} ${item.publisher ?? ''} ${item.platforms.join(' ')} ${item.modName ?? ''} ${item.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, filter, search, hideBeaten, hideHidden, completedTitleKeys, localStatuses, entries, catalogByNorm]);

  if (!data) {
    return (
      <div className="filter-panel" style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
        {isEn ? 'Loading Co-op hub...' : 'Carregando catálogo de jogos Co-op...'}
      </div>
    );
  }

  return (
    <section aria-label={isEn ? 'Co-op Games Hub' : 'Guia de Jogos Co-op'}>
      <div className="filter-panel">
        <div className="releases-header-row">
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Users size={20} style={{ color: 'var(--accent)' }} />
              {isEn ? 'Co-op Games Hub' : 'Guia de Jogos Co-op'}
              <span className="badge badge-combined">
                {data.items.length} {isEn ? 'games' : 'jogos'}
              </span>
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--muted)' }}>
              {isEn
                ? 'Campaigns and multiplayer co-op with split-screen, native online, PC co-op mods (Seamless Co-op, Skyrim Together, Sven Co-op), Remote Play, Parsec, and consoles.'
                : 'Jogos para zerar em dupla ou grupo: tela dividida, online nativo, mods co-op no PC (Seamless Co-op, Dark Souls 1/2/3, Skyrim Together, Sven Co-op), Steam Remote Play, Parsec e consoles.'}
            </p>
          </div>
        </div>

        <div className="toggles-row" style={{ marginTop: 0 }}>
          <div className="sync-tabs" role="tablist" style={{ marginBottom: 0 }}>
            <button type="button" className={`sync-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
              {isEn ? `All (${data.items.length})` : `Todos (${data.items.length})`}
            </button>
            <button type="button" className={`sync-tab ${filter === 'splitScreen' ? 'active' : ''}`} onClick={() => setFilter('splitScreen')}>
              {isEn ? 'Split-screen' : 'Tela dividida'}
            </button>
            <button type="button" className={`sync-tab ${filter === 'online' ? 'active' : ''}`} onClick={() => setFilter('online')}>
              Online
            </button>
            <button type="button" className={`sync-tab ${filter === 'viaMod' ? 'active' : ''}`} onClick={() => setFilter('viaMod')}>
              Via Mod (PC)
            </button>
            <button type="button" className={`sync-tab ${filter === 'remoteParsec' ? 'active' : ''}`} onClick={() => setFilter('remoteParsec')}>
              Remote Play / Parsec
            </button>
            <button type="button" className={`sync-tab ${filter === 'console' ? 'active' : ''}`} onClick={() => setFilter('console')}>
              Consoles
            </button>
            <button type="button" className={`sync-tab ${filter === 'crossplay' ? 'active' : ''}`} onClick={() => setFilter('crossplay')}>
              Crossplay
            </button>
          </div>

          <label className="toggle-chip">
            <input type="checkbox" checked={hideBeaten} onChange={(e) => setHideBeaten(e.target.checked)} />
            {isEn ? 'Hide beaten' : 'Ocultar zerados'}
          </label>
          <label className="toggle-chip">
            <input type="checkbox" checked={hideHidden} onChange={(e) => setHideHidden(e.target.checked)} />
            {isEn ? 'Hide ignored' : 'Ocultar ignorados'}
          </label>
        </div>

        <input
          type="search"
          className="input"
          placeholder={
            isEn
              ? 'Search co-op game, mod (e.g. Seamless, Parsec, Remote Play), platform...'
              : 'Buscar jogo co-op, mod (ex.: Seamless, Dark Souls, Parsec, Remote Play), plataforma...'
          }
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="filter-panel" style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
          {isEn ? 'No co-op games match the current filters.' : 'Nenhum jogo co-op encontrado com os filtros atuais.'}
        </div>
      ) : (
        <div className="releases-grid" style={{ alignItems: 'start' }}>
          {filtered.map((item) => {
            const catGame = findCatalogGame(item);
            const status = getItemStatus(item, catGame);
            return (
              <article key={item.id} className={`release-card ${status === 'completed' ? 'is-watched' : ''}`}>
                <div className="release-cover-wrap">
                  {item.coverUrl ? (
                    <>
                      <img className="cover-backdrop" aria-hidden="true" loading="lazy" referrerPolicy="no-referrer" src={item.coverUrl} alt="" />
                      <img className="edition-cover" loading="lazy" referrerPolicy="no-referrer" src={item.coverUrl} alt={item.title} />
                    </>
                  ) : (
                    <div className="cover-placeholder">{isEn ? 'No cover' : 'Sem capa'}</div>
                  )}
                </div>

                <div className="release-body">
                  <div className="release-top-row">
                    <div>
                      <h3 className="release-title">
                        {item.title} <span style={{ color: 'var(--muted)', fontWeight: 500, fontSize: '0.86rem' }}>({item.year})</span>
                      </h3>
                      <div className="game-meta-line">
                        <span>{item.genre}</span>
                        {item.developer && (
                          <span>
                            · <strong>Dev:</strong> {item.developer}
                          </span>
                        )}
                        {item.publisher && (
                          <span>
                            · <strong>Pub:</strong> {item.publisher}
                          </span>
                        )}
                        <span>· {item.platforms.join(', ')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="score-badges" style={{ marginTop: '8px' }}>
                    {catGame?.scores.combinedScore !== null && catGame?.scores.combinedScore !== undefined && (
                      <span className="badge badge-combined">Média {formatScore(catGame.scores.combinedScore, lang)}</span>
                    )}
                    {catGame?.scores.metascore !== null && catGame?.scores.metascore !== undefined && (
                      <span className="badge badge-meta">Críticos {catGame.scores.metascore}</span>
                    )}
                    {catGame?.scores.userScore !== null && catGame?.scores.userScore !== undefined && (
                      <span className="badge badge-user">Usuários {formatScore(catGame.scores.userScore, lang)}</span>
                    )}
                    <span className="badge badge-combined">
                      <Users size={11} /> {item.maxPlayers}
                    </span>
                    {item.splitScreen && (
                      <span className="badge badge-meta">
                        <Monitor size={11} /> {isEn ? 'Split-screen' : 'Tela dividida'}
                      </span>
                    )}
                    {item.online && (
                      <span className="badge badge-user">
                        <Globe size={11} /> Online
                      </span>
                    )}
                    {item.viaMod && (
                      <span className="badge badge-recomp">
                        <Wrench size={11} /> Via Mod
                      </span>
                    )}
                    {item.remotePlay && <span className="badge badge-source">Remote Play</span>}
                    {item.parsec && <span className="badge badge-source">Parsec</span>}
                    {item.crossplay && (
                      <span className="badge badge-ptbr">
                        <Sparkles size={11} /> Crossplay
                      </span>
                    )}
                    {item.consoleCoop && (
                      <span className="badge badge-source">
                        <Gamepad2 size={11} /> Console
                      </span>
                    )}
                    {(() => {
                      const clean = item.title.replace(/\([^)]*\)/g, '').trim();
                      const awards = getAwardsForGame(clean, catGame?.id);
                      if (awards.length === 0) return null;
                      const top = awards.find((a) => a.isGoty) || awards[0];
                      return (
                        <span
                          className="badge badge-goty"
                          title={awards.map((a) => `${a.eventName} ${a.year}: ${translateAwardCategory(a.category, lang)}`).join(' · ')}
                        >
                          <Trophy size={11} /> {getAwardShortLabel(top, lang)}
                        </span>
                      );
                    })()}
                    {(() => {
                      const ach = getAchievementSupport({
                        officialPlatforms: item.platforms.join(', '),
                        year: item.year,
                      });
                      return (
                        <span className={`badge ach-pill kind-${ach.kind}`} title={ach.detail}>
                          {ach.label}
                        </span>
                      );
                    })()}
                  </div>

                  <p className="release-synopsis" style={{ WebkitLineClamp: 5 }}>{item.notes}</p>

                  <GameAwardsDetails
                    title={item.title.replace(/\([^)]*\)/g, '').trim()}
                    catalogId={catGame?.id}
                    lang={lang}
                    compact
                  />

                  <div className="status-actions" style={{ marginTop: '8px' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${status === 'completed' ? 'btn-success-active' : ''}`}
                      aria-pressed={status === 'completed'}
                      onClick={() => toggleItemStatus(item, 'completed', catGame)}
                    >
                      <Check size={13} aria-hidden="true" />
                      {status === 'completed' ? (isEn ? 'Beaten' : 'Zerado') : isEn ? 'Mark beaten' : 'Zerei'}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${status === 'playing' ? 'btn-blue-active' : ''}`}
                      aria-pressed={status === 'playing'}
                      onClick={() => toggleItemStatus(item, 'playing', catGame)}
                    >
                      <Gamepad2 size={13} aria-hidden="true" />
                      {isEn ? 'Playing' : 'Jogando'}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${status === 'hidden' ? 'btn-danger-active' : ''}`}
                      aria-pressed={status === 'hidden'}
                      onClick={() => toggleItemStatus(item, 'hidden', catGame)}
                    >
                      <EyeOff size={13} aria-hidden="true" />
                      {status === 'hidden' ? (isEn ? 'Hidden' : 'Oculto') : isEn ? 'Hide' : 'Ocultar'}
                    </button>
                  </div>

                  <div className="quick-links-list" style={{ marginTop: 'auto', paddingTop: '8px' }}>
                    {item.modUrl && item.modName && (
                      <a href={item.modUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-recomp">
                        <Wrench size={11} /> {item.modName} <ExternalLink size={11} />
                      </a>
                    )}
                    <a href={item.storeUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      {isEn ? 'Store / Page' : 'Onde adquirir'} <ExternalLink size={11} />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

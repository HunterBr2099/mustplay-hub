import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clapperboard,
  Clock,
  Cpu,
  ExternalLink,
  Gamepad2,
  GitBranch,
  Layers,
  Play,
  ShoppingCart,
  Sparkles,
  Trophy,
  Tv,
} from 'lucide-react';
import { getTimelineMatchKeys } from '../lib/matching';
import { buildTimelineLinks } from '../lib/whereToPlay';
import type { Language } from '../lib/i18n';
import type { CatalogGame } from '../types/catalog';

export type TimelineMediaKind =
  | 'game'
  | 'dlc'
  | 'movie'
  | 'series'
  | 'anime'
  | 'book'
  | 'comic'
  | 'manga'
  | 'other';

export interface TimelineEntry {
  id: string;
  orderLabel: string;
  title: string;
  mediaKind: TimelineMediaKind;
  status: string;
  platforms: string;
  emulators: string;
  retroAchievements: string;
  timelineBranch?: string;
  note?: string;
  coverUrl?: string;
  trailerUrl?: string;
}

export interface TimelineFranchise {
  id: string;
  name: string;
  summary: string;
  mediaTypes: TimelineMediaKind[];
  entries: TimelineEntry[];
}

export interface TimelinesData {
  meta: {
    updatedAt: string;
    totalFranchises: number;
    totalEntries: number;
  };
  franchises: TimelineFranchise[];
}

interface TimelinesViewProps {
  data: TimelinesData | null;
  lang: Language;
  completedTitleKeys: Set<string>;
  catalogByNormTitle: Map<string, CatalogGame>;
  doneEntryIds: string[];
  dismissedEntryIds: string[];
  onToggleEntryDone: (compositeKey: string, currentlyDone: boolean) => void;
}

type MediaGroupFilter = 'all' | 'games' | 'screen' | 'reading';
type FranchiseSort = 'alpha' | 'entries' | 'progress';

const MEDIA_LABELS: Record<TimelineMediaKind, { pt: string; en: string }> = {
  game: { pt: 'Jogo', en: 'Game' },
  dlc: { pt: 'DLC / Expansão', en: 'DLC / Expansion' },
  movie: { pt: 'Filme', en: 'Movie' },
  series: { pt: 'Série', en: 'Series' },
  anime: { pt: 'Anime', en: 'Anime' },
  book: { pt: 'Livro', en: 'Book' },
  comic: { pt: 'HQ / Quadrinho', en: 'Comic' },
  manga: { pt: 'Mangá', en: 'Manga' },
  other: { pt: 'Áudio / Peça / Extra', en: 'Audio / Stage / Extra' },
};

function isNotApplicable(text?: string): boolean {
  if (!text) return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  return /^(n[aã]o aplic[aá]vel|sem suporte|n\/a|-)\.?\s*$/i.test(trimmed);
}

function matchesMediaGroup(kind: TimelineMediaKind, group: MediaGroupFilter): boolean {
  if (group === 'all') return true;
  if (group === 'games') return kind === 'game' || kind === 'dlc';
  if (group === 'screen') return kind === 'movie' || kind === 'series' || kind === 'anime';
  return kind === 'book' || kind === 'comic' || kind === 'manga' || kind === 'other';
}

function getMediaIcon(kind: TimelineMediaKind, size = 12) {
  switch (kind) {
    case 'game':
    case 'dlc':
      return <Gamepad2 size={size} />;
    case 'movie':
      return <Clapperboard size={size} />;
    case 'series':
    case 'anime':
      return <Tv size={size} />;
    case 'book':
    case 'comic':
    case 'manga':
      return <BookOpen size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}

function TimelineCover({ entry }: { entry: TimelineEntry }) {
  const [failed, setFailed] = useState(false);

  if (!entry.coverUrl || failed) {
    return (
      <div className="timeline-cover-frame timeline-cover-fallback" aria-hidden="true">
        {getMediaIcon(entry.mediaKind, 28)}
      </div>
    );
  }

  return (
    <div className="timeline-cover-frame">
      <img
        className="cover-backdrop"
        aria-hidden="true"
        loading="lazy"
        referrerPolicy="no-referrer"
        src={entry.coverUrl}
        alt=""
      />
      <img
        className="edition-cover"
        loading="lazy"
        referrerPolicy="no-referrer"
        src={entry.coverUrl}
        alt={entry.title}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function getStoreLabel(kind: TimelineMediaKind, isEn: boolean): string {
  if (kind === 'game' || kind === 'dlc') return isEn ? 'Where to buy:' : 'Onde comprar:';
  if (kind === 'movie' || kind === 'series' || kind === 'anime') return isEn ? 'Where to watch:' : 'Onde assistir / adquirir:';
  if (kind === 'book' || kind === 'comic' || kind === 'manga') return isEn ? 'Where to buy / read:' : 'Onde adquirir / ler:';
  return isEn ? 'Where to find:' : 'Onde encontrar:';
}

export function TimelinesView({
  data,
  lang,
  completedTitleKeys,
  catalogByNormTitle,
  doneEntryIds,
  dismissedEntryIds,
  onToggleEntryDone,
}: TimelinesViewProps) {
  const isEn = lang === 'en';
  const [selectedFranchiseId, setSelectedFranchiseId] = useState<string | null>(null);
  const [franchiseSearch, setFranchiseSearch] = useState('');
  const [franchiseSort, setFranchiseSort] = useState<FranchiseSort>('alpha');
  const [entrySearch, setEntrySearch] = useState('');
  const [mediaGroup, setMediaGroup] = useState<MediaGroupFilter>('all');
  const [hideDone, setHideDone] = useState(false);

  const doneSet = useMemo(() => new Set(doneEntryIds), [doneEntryIds]);
  const dismissedSet = useMemo(() => new Set(dismissedEntryIds), [dismissedEntryIds]);

  const isEntryAutoMatched = (entry: TimelineEntry): boolean => {
    if (entry.mediaKind !== 'game' && entry.mediaKind !== 'dlc') return false;
    return getTimelineMatchKeys(entry.title).some((k) => completedTitleKeys.has(k));
  };

  const isEntryDone = (franchiseId: string, entry: TimelineEntry): boolean => {
    const compositeKey = `${franchiseId}::${entry.id}`;
    if (dismissedSet.has(compositeKey)) return false;
    if (doneSet.has(compositeKey)) return true;
    return isEntryAutoMatched(entry);
  };

  const franchiseStats = useMemo(() => {
    const map = new Map<string, { done: number; total: number; pct: number }>();
    if (!data) return map;
    for (const f of data.franchises) {
      let done = 0;
      for (const e of f.entries) {
        if (isEntryDone(f.id, e)) done++;
      }
      const total = f.entries.length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      map.set(f.id, { done, total, pct });
    }
    return map;
  }, [data, doneSet, dismissedSet, completedTitleKeys]);

  const globalProgress = useMemo(() => {
    if (!data) return { done: 0, total: 0 };
    let done = 0;
    let total = 0;
    for (const st of franchiseStats.values()) {
      done += st.done;
      total += st.total;
    }
    return { done, total };
  }, [data, franchiseStats]);

  const filteredFranchises = useMemo(() => {
    if (!data) return [];
    const q = franchiseSearch.trim().toLowerCase();
    const list = data.franchises.filter((f) => {
      if (!q) return true;
      if (f.name.toLowerCase().includes(q) || f.summary.toLowerCase().includes(q)) return true;
      return f.entries.some((e) => e.title.toLowerCase().includes(q));
    });

    return [...list].sort((a, b) => {
      if (franchiseSort === 'entries') {
        return b.entries.length - a.entries.length || a.name.localeCompare(b.name);
      }
      if (franchiseSort === 'progress') {
        const sa = franchiseStats.get(a.id)?.pct ?? 0;
        const sb = franchiseStats.get(b.id)?.pct ?? 0;
        return sb - sa || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
  }, [data, franchiseSearch, franchiseSort, franchiseStats]);

  const activeFranchise = useMemo(() => {
    if (!data || !selectedFranchiseId) return null;
    return data.franchises.find((f) => f.id === selectedFranchiseId) ?? null;
  }, [data, selectedFranchiseId]);

  const filteredEntries = useMemo(() => {
    if (!activeFranchise) return [];
    const q = entrySearch.trim().toLowerCase();
    return activeFranchise.entries.filter((entry) => {
      if (!matchesMediaGroup(entry.mediaKind, mediaGroup)) return false;
      if (hideDone && isEntryDone(activeFranchise.id, entry)) return false;
      if (q) {
        const hay = [
          entry.orderLabel,
          entry.title,
          entry.status,
          entry.platforms,
          entry.emulators,
          entry.retroAchievements,
          entry.timelineBranch ?? '',
          entry.note ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeFranchise, entrySearch, mediaGroup, hideDone, doneSet, dismissedSet, completedTitleKeys]);

  if (!data) {
    return (
      <div className="filter-panel" style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
        {isEn ? 'Loading chronological timelines...' : 'Carregando linhas do tempo cronológicas...'}
      </div>
    );
  }

  if (activeFranchise) {
    const fStat = franchiseStats.get(activeFranchise.id) ?? { done: 0, total: activeFranchise.entries.length, pct: 0 };
    const gamesCount = activeFranchise.entries.filter((e) => matchesMediaGroup(e.mediaKind, 'games')).length;
    const screenCount = activeFranchise.entries.filter((e) => matchesMediaGroup(e.mediaKind, 'screen')).length;
    const readingCount = activeFranchise.entries.filter((e) => matchesMediaGroup(e.mediaKind, 'reading')).length;

    return (
      <section aria-label={activeFranchise.name}>
        <div className="filter-panel">
          <div className="timeline-detail-top">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSelectedFranchiseId(null);
                setEntrySearch('');
                setMediaGroup('all');
              }}
            >
              <ArrowLeft size={14} />
              {isEn ? 'All franchises' : 'Todas as franquias'}
            </button>

            <select
              className="select timeline-quick-switch"
              aria-label={isEn ? 'Switch franchise' : 'Trocar franquia'}
              value={activeFranchise.id}
              onChange={(e) => {
                setSelectedFranchiseId(e.target.value);
                setEntrySearch('');
                setMediaGroup('all');
              }}
            >
              {data.franchises.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.entries.length})
                </option>
              ))}
            </select>
          </div>

          <div className="timeline-franchise-hero">
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <Clock size={20} style={{ color: 'var(--accent)' }} />
                {activeFranchise.name}
                <span className="badge badge-source">
                  {activeFranchise.entries.length} {isEn ? 'canonical entries' : 'obras canônicas'}
                </span>
              </h2>
              <p style={{ margin: '6px 0 0', fontSize: '0.88rem', color: 'var(--muted)', lineHeight: 1.45 }}>
                {activeFranchise.summary}
              </p>
            </div>

            <div className="timeline-progress-box">
              <div className="timeline-progress-label">
                <span>{isEn ? 'Your progress' : 'Seu progresso'}</span>
                <strong>
                  {fStat.done} / {fStat.total} ({fStat.pct}%)
                </strong>
              </div>
              <div className="timeline-progress-track">
                <div className="timeline-progress-fill" style={{ width: `${fStat.pct}%` }} />
              </div>
              <span className="timeline-progress-hint">
                {isEn
                  ? 'Synced beaten games are auto-checked across all platforms. Click any item to mark books, movies, manga, or games.'
                  : 'Jogos zerados no seu backlog sincronizado marcam sozinhos. Clique em qualquer obra para marcar livros, filmes, mangás ou jogos.'}
              </span>
            </div>
          </div>

          <div className="toggles-row" style={{ marginTop: 0 }}>
            <div className="sync-tabs" role="tablist" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`sync-tab ${mediaGroup === 'all' ? 'active' : ''}`}
                onClick={() => setMediaGroup('all')}
              >
                {isEn ? `All (${activeFranchise.entries.length})` : `Tudo (${activeFranchise.entries.length})`}
              </button>
              <button
                type="button"
                className={`sync-tab ${mediaGroup === 'games' ? 'active' : ''}`}
                onClick={() => setMediaGroup('games')}
              >
                {isEn ? `Games & DLCs (${gamesCount})` : `Jogos e DLCs (${gamesCount})`}
              </button>
              {screenCount > 0 && (
                <button
                  type="button"
                  className={`sync-tab ${mediaGroup === 'screen' ? 'active' : ''}`}
                  onClick={() => setMediaGroup('screen')}
                >
                  {isEn ? `Movies / Series / Anime (${screenCount})` : `Filmes / Séries / Animes (${screenCount})`}
                </button>
              )}
              {readingCount > 0 && (
                <button
                  type="button"
                  className={`sync-tab ${mediaGroup === 'reading' ? 'active' : ''}`}
                  onClick={() => setMediaGroup('reading')}
                >
                  {isEn ? `Books / Comics / Manga (${readingCount})` : `Livros / HQs / Mangás (${readingCount})`}
                </button>
              )}
            </div>

            <label className="toggle-chip">
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
              {isEn ? 'Hide completed' : 'Ocultar concluídos'}
            </label>
          </div>

          <input
            type="search"
            className="input"
            placeholder={
              isEn
                ? 'Filter by title, year/era, platform, emulator, or timeline branch...'
                : 'Filtrar por título, ano/era, plataforma, emulador ou ramificação...'
            }
            value={entrySearch}
            onChange={(e) => setEntrySearch(e.target.value)}
          />
        </div>

        {filteredEntries.length === 0 ? (
          <div className="filter-panel" style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
            {isEn ? 'No entries match the current filters.' : 'Nenhuma obra encontrada com os filtros atuais.'}
          </div>
        ) : (
          <ol className="timeline-list">
            {filteredEntries.map((entry, idx) => {
              const compositeKey = `${activeFranchise.id}::${entry.id}`;
              const dismissed = dismissedSet.has(compositeKey);
              const autoMatched = !dismissed && isEntryAutoMatched(entry);
              const manuallyDone = !dismissed && doneSet.has(compositeKey);
              const done = manuallyDone || autoMatched;
              const mediaLabel = isEn ? MEDIA_LABELS[entry.mediaKind].en : MEDIA_LABELS[entry.mediaKind].pt;

              const matchedCatalog =
                entry.mediaKind === 'game' || entry.mediaKind === 'dlc'
                  ? getTimelineMatchKeys(entry.title)
                      .map((k) => catalogByNormTitle.get(k))
                      .find((g): g is CatalogGame => Boolean(g))
                  : undefined;

              const quickLinks = buildTimelineLinks(entry);
              const storeLinks = quickLinks.filter((l) => l.kind === 'store');
              const emuLinks = quickLinks.filter((l) => l.kind === 'emulator');
              const recompLinks = quickLinks.filter((l) => l.kind === 'recomp');

              const showPlatforms = !isNotApplicable(entry.platforms);
              const showEmulators = !isNotApplicable(entry.emulators);
              const showRa = !isNotApplicable(entry.retroAchievements);

              return (
                <li key={entry.id} className={`timeline-item ${done ? 'is-done' : ''}`}>
                  <div className="timeline-rail" aria-hidden="true">
                    <span className={`timeline-dot ${done ? 'is-done' : ''}`}>
                      {done ? <Check size={12} /> : idx + 1}
                    </span>
                  </div>

                  <article className="timeline-card">
                    <div className="timeline-card-layout">
                      <TimelineCover entry={entry} />

                      <div className="timeline-card-content">
                        <div className="timeline-card-head">
                          <div className="timeline-card-title-group">
                            <div className="timeline-badges-row">
                              <span className="timeline-era-pill">{entry.orderLabel}</span>
                              <span className={`media-pill media-${entry.mediaKind}`}>
                                {getMediaIcon(entry.mediaKind)}
                                {mediaLabel}
                              </span>
                              {entry.timelineBranch && (
                                <span className="timeline-branch-pill">
                                  <GitBranch size={11} />
                                  {entry.timelineBranch}
                                </span>
                              )}
                              {matchedCatalog?.scores.metascore !== null && matchedCatalog?.scores.metascore !== undefined && (
                                <span className="badge badge-meta">
                                  {isEn ? 'Critics' : 'Críticos'} {matchedCatalog.scores.metascore}
                                </span>
                              )}
                              {matchedCatalog?.scores.userScore !== null && matchedCatalog?.scores.userScore !== undefined && (
                                <span className="badge badge-user">
                                  {isEn ? 'Users' : 'Usuários'} {matchedCatalog.scores.userScore.toFixed(1)}
                                </span>
                              )}
                              {matchedCatalog?.editions[0]?.hltb?.main && matchedCatalog.editions[0].hltb.main !== 'N/A' && (
                                <span className="badge badge-source">
                                  HLTB: {matchedCatalog.editions[0].hltb.main}
                                </span>
                              )}
                            </div>
                            <h3 className="timeline-entry-title">{entry.title}</h3>
                          </div>

                          <div className="timeline-card-actions">
                            <button
                              type="button"
                              className={`btn btn-sm ${done ? 'btn-success-active' : ''}`}
                              onClick={() => onToggleEntryDone(compositeKey, done)}
                              title={
                                done
                                  ? isEn
                                    ? 'Click to unmark as completed'
                                    : 'Clique para remover de concluídos'
                                  : isEn
                                    ? 'Mark as completed'
                                    : 'Marcar como concluído'
                              }
                            >
                              <Check size={14} />
                              {done
                                ? autoMatched && !manuallyDone
                                  ? isEn
                                    ? 'Beaten (Sync) · Remove'
                                    : 'Zerado (Sync) · Remover'
                                  : isEn
                                    ? 'Completed'
                                    : 'Concluído'
                                : isEn
                                  ? 'Mark done'
                                  : 'Marcar concluído'}
                            </button>
                          </div>
                        </div>

                        <dl className="timeline-meta-dl">
                          <dt>Status</dt>
                          <dd>{entry.status}</dd>

                          {showPlatforms && (
                            <>
                              <dt>
                                <Layers size={12} /> {isEn ? 'Official Platforms' : 'Plataformas Oficiais'}
                              </dt>
                              <dd>{entry.platforms}</dd>
                            </>
                          )}

                          {showEmulators && (
                            <>
                              <dt>
                                <Cpu size={12} /> {isEn ? 'Emulators / PC Ports' : 'Emuladores / Ports PC'}
                              </dt>
                              <dd>{entry.emulators}</dd>
                            </>
                          )}

                          {showRa && (
                            <>
                              <dt>
                                <Trophy size={12} /> RetroAchievements
                              </dt>
                              <dd>{entry.retroAchievements}</dd>
                            </>
                          )}

                          {entry.note && (
                            <>
                              <dt>{isEn ? 'Note' : 'Nota'}</dt>
                              <dd>{entry.note}</dd>
                            </>
                          )}
                        </dl>

                        {(storeLinks.length > 0 || emuLinks.length > 0 || recompLinks.length > 0 || entry.trailerUrl) && (
                          <div className="quick-links-bar" style={{ marginTop: '4px' }}>
                            {storeLinks.length > 0 && (
                              <div className="quick-links-group">
                                <span className="quick-links-label">
                                  <ShoppingCart size={12} /> {getStoreLabel(entry.mediaKind, isEn)}
                                </span>
                                <div className="quick-links-list">
                                  {storeLinks.map((lk) => (
                                    <a
                                      key={lk.url}
                                      href={lk.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="quick-link-pill kind-store"
                                    >
                                      {lk.label} <ExternalLink size={11} />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {emuLinks.length > 0 && (
                              <div className="quick-links-group">
                                <span className="quick-links-label">
                                  {entry.mediaKind === 'game' || entry.mediaKind === 'dlc'
                                    ? isEn
                                      ? 'Emulators:'
                                      : 'Emuladores:'
                                    : isEn
                                      ? 'Catalog / Info:'
                                      : 'Referência:'}
                                </span>
                                <div className="quick-links-list">
                                  {emuLinks.map((lk) => (
                                    <a
                                      key={lk.url}
                                      href={lk.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="quick-link-pill kind-emulator"
                                    >
                                      {lk.label} <ExternalLink size={11} />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {recompLinks.length > 0 && (
                              <div className="quick-links-group">
                                <span className="quick-links-label">
                                  {isEn ? 'Recomp / RA:' : 'Recomp / RA:'}
                                </span>
                                <div className="quick-links-list">
                                  {recompLinks.map((lk) => (
                                    <a
                                      key={lk.url}
                                      href={lk.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="quick-link-pill kind-recomp"
                                    >
                                      {lk.label} <ExternalLink size={11} />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {entry.trailerUrl && (
                              <div className="quick-links-group">
                                <div className="quick-links-list">
                                  <a
                                    href={entry.trailerUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="quick-link-pill kind-emulator"
                                  >
                                    <Play size={11} />
                                    {entry.trailerUrl.includes('watch?v=')
                                      ? isEn
                                        ? 'Watch official trailer (YouTube)'
                                        : 'Assistir trailer oficial (YouTube)'
                                      : isEn
                                        ? 'Search official trailer (YouTube)'
                                        : 'Buscar trailer oficial no YouTube'}
                                    <ExternalLink size={11} />
                                  </a>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    );
  }

  return (
    <section aria-label={isEn ? 'Franchise Chronological Order' : 'Ordem Cronológica das Franquias'}>
      <div className="filter-panel">
        <div className="releases-header-row">
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Clock size={20} style={{ color: 'var(--accent)' }} />
              {isEn ? 'Chronological Order of Gaming Franchises' : 'Ordem Cronológica das Franquias'}
              <span className="badge badge-combined">
                {data.meta.totalFranchises} {isEn ? 'franchises' : 'franquias'} · {data.meta.totalEntries}{' '}
                {isEn ? 'entries' : 'obras'}
              </span>
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--muted)' }}>
              {isEn
                ? 'Canonical lore order covering games, DLCs, movies, series, anime, books, comics, manga, and audio dramas, with store links, emulators, PC recomps, and RetroAchievements.'
                : 'Ordem canônica da história (não de lançamento) reunindo jogos, DLCs, filmes, séries, animes, livros, HQs, mangás e áudio dramas, com links para adquirir, emuladores, recomps PC e RetroAchievements.'}
            </p>
          </div>
          <div className="badge badge-meta" style={{ alignSelf: 'flex-start', whiteSpace: 'nowrap' }}>
            {globalProgress.done} / {globalProgress.total} {isEn ? 'completed' : 'concluídos'}
          </div>
        </div>

        <div className="filter-row" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <input
            type="search"
            className="input"
            style={{ gridColumn: 'span 1' }}
            placeholder={
              isEn
                ? 'Search franchise or specific game, movie, book, manga...'
                : 'Buscar franquia ou um jogo, filme, livro, HQ ou mangá específico...'
            }
            value={franchiseSearch}
            onChange={(e) => setFranchiseSearch(e.target.value)}
          />
          <select
            className="select"
            value={franchiseSort}
            onChange={(e) => setFranchiseSort(e.target.value as FranchiseSort)}
          >
            <option value="alpha">{isEn ? 'Sort: A - Z' : 'Ordem: A - Z'}</option>
            <option value="entries">{isEn ? 'Sort: Most entries' : 'Ordem: Mais obras'}</option>
            <option value="progress">{isEn ? 'Sort: Highest progress' : 'Ordem: Maior progresso'}</option>
          </select>
        </div>
      </div>

      {filteredFranchises.length === 0 ? (
        <div className="filter-panel" style={{ textAlign: 'center', padding: '32px', color: 'var(--muted)' }}>
          {isEn ? 'No franchise found for this search.' : 'Nenhuma franquia encontrada para essa busca.'}
        </div>
      ) : (
        <div className="timelines-franchise-grid">
          {filteredFranchises.map((franchise) => {
            const st = franchiseStats.get(franchise.id) ?? { done: 0, total: franchise.entries.length, pct: 0 };
            const previewCovers = Array.from(
              new Set(franchise.entries.map((e) => e.coverUrl).filter((u): u is string => Boolean(u))),
            ).slice(0, 4);
            return (
              <button
                key={franchise.id}
                type="button"
                className="franchise-card"
                onClick={() => setSelectedFranchiseId(franchise.id)}
              >
                {previewCovers.length > 0 && (
                  <div className="franchise-cover-strip" aria-hidden="true">
                    {previewCovers.map((url, i) => (
                      <div key={`${franchise.id}-cov-${i}`} className="franchise-cover-thumb">
                        <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" />
                      </div>
                    ))}
                  </div>
                )}

                <div className="franchise-card-top">
                  <h3 className="franchise-card-title">{franchise.name}</h3>
                  <span className="badge badge-source">
                    {st.total} {isEn ? 'items' : 'obras'}
                  </span>
                </div>

                <p className="franchise-card-summary">{franchise.summary}</p>

                <div className="franchise-media-row">
                  {franchise.mediaTypes.map((kind) => (
                    <span key={kind} className={`media-pill media-${kind}`}>
                      {getMediaIcon(kind)}
                      {isEn ? MEDIA_LABELS[kind].en : MEDIA_LABELS[kind].pt}
                    </span>
                  ))}
                </div>

                <div className="franchise-card-progress">
                  <div className="timeline-progress-label">
                    <span>
                      {st.done} / {st.total} {isEn ? 'completed' : 'concluídos'}
                    </span>
                    <strong>{st.pct}%</strong>
                  </div>
                  <div className="timeline-progress-track">
                    <div className="timeline-progress-fill" style={{ width: `${st.pct}%` }} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

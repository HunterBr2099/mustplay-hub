import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clapperboard,
  Cpu,
  ExternalLink,
  Gamepad2,
  GitBranch,
  Layers,
  Link as LinkIcon,
  Play,
  ShoppingCart,
  Sparkles,
  Trophy,
  Tv,
} from 'lucide-react';
import { GameAwardsDetails } from './GameAwardsDetails';
import { getAchievementSupport } from '../lib/achievementsInfo';
import { getAwardsForGame, getAwardShortLabel, translateAwardCategory } from '../lib/awards';
import { formatHoursCompact, formatScore, getTranslations, pickLocalized, type Language } from '../lib/i18n';
import { getTimelineMatchKeys } from '../lib/matching';
import { usePointerGlow, useScrollReveal, useSlidingIndicator } from '../lib/motion';
import type { RankedGame } from '../lib/ranking';
import { buildTimelineLinks } from '../lib/whereToPlay';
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
  statusEn?: string;
  statusRu?: string;
  platforms: string;
  platformsEn?: string;
  platformsRu?: string;
  emulators: string;
  emulatorsEn?: string;
  emulatorsRu?: string;
  retroAchievements: string;
  retroAchievementsEn?: string;
  retroAchievementsRu?: string;
  timelineBranch?: string;
  note?: string;
  noteEn?: string;
  noteRu?: string;
  coverUrl?: string;
  trailerUrl?: string;
}

export interface TimelineFranchise {
  id: string;
  name: string;
  summary: string;
  summaryEn?: string;
  summaryRu?: string;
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
  loadError?: boolean;
  onRetry?: () => void;
  lang: Language;
  selectedFranchiseId: string | null;
  onSelectFranchise: (id: string | null) => void;
  onCopyFranchiseLink?: (franchiseId: string) => void;
  completedTitleKeys: Set<string>;
  rankedByNormTitle: Map<string, RankedGame>;
  showCatalogLink?: boolean;
  onOpenGameDetails?: (game: CatalogGame, rank: number) => void;
  doneEntryIds: string[];
  dismissedEntryIds: string[];
  onToggleEntryDone: (compositeKey: string, currentlyDone: boolean) => void;
}

type MediaGroupFilter = 'all' | 'games' | 'screen' | 'reading';
type FranchiseSort = 'alpha' | 'entries' | 'progress';

function isNotApplicable(text?: string): boolean {
  if (!text) return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  return /^(n[aã]o aplic[aá]vel|sem suporte|not applicable|n\/a|-|неприменимо)\.?\s*$/i.test(trimmed);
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
      return <Gamepad2 size={size} aria-hidden="true" />;
    case 'movie':
      return <Clapperboard size={size} aria-hidden="true" />;
    case 'series':
    case 'anime':
      return <Tv size={size} aria-hidden="true" />;
    case 'book':
    case 'comic':
    case 'manga':
      return <BookOpen size={size} aria-hidden="true" />;
    default:
      return <Sparkles size={size} aria-hidden="true" />;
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
        decoding="async"
        referrerPolicy="no-referrer"
        src={entry.coverUrl}
        alt=""
      />
      <img
        className="edition-cover"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        src={entry.coverUrl}
        alt={entry.title}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export function TimelinesView({
  data,
  loadError = false,
  onRetry,
  lang,
  selectedFranchiseId,
  onSelectFranchise,
  onCopyFranchiseLink,
  completedTitleKeys,
  rankedByNormTitle,
  showCatalogLink = true,
  onOpenGameDetails,
  doneEntryIds,
  dismissedEntryIds,
  onToggleEntryDone,
}: TimelinesViewProps) {
  const t = getTranslations(lang);
  const tl = t.timelines;
  const [franchiseSearch, setFranchiseSearch] = useState('');
  const [franchiseSort, setFranchiseSort] = useState<FranchiseSort>('alpha');
  const [entrySearch, setEntrySearch] = useState('');
  const [mediaGroup, setMediaGroup] = useState<MediaGroupFilter>('all');
  const [hideDone, setHideDone] = useState(false);
  const [playingIds, setPlayingIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mustplay_timeline_playing_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const playingSet = useMemo(() => new Set(playingIds), [playingIds]);
  const togglePlaying = (key: string) => {
    setPlayingIds((prev) => {
      const next = prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key];
      try {
        localStorage.setItem('mustplay_timeline_playing_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const detailSectionRef = useRef<HTMLElement | null>(null);
  const mediaTabsRef = useRef<HTMLDivElement | null>(null);
  const glow = usePointerGlow();

  useScrollReveal(detailSectionRef, [selectedFranchiseId, mediaGroup, hideDone, entrySearch, Boolean(data)]);
  const mediaTabsIndicator = useSlidingIndicator(mediaTabsRef, "[aria-selected='true']", [
    mediaGroup,
    selectedFranchiseId,
    lang,
    Boolean(data),
  ]);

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
      const hay = `${f.name} ${f.summary} ${f.summaryEn ?? ''} ${f.summaryRu ?? ''}`.toLowerCase();
      if (hay.includes(q)) return true;
      return f.entries.some((e) => e.title.toLowerCase().includes(q));
    });

    return [...list].sort((a, b) => {
      if (franchiseSort === 'entries') {
        return b.entries.length - a.entries.length || a.name.localeCompare(b.name, lang);
      }
      if (franchiseSort === 'progress') {
        const sa = franchiseStats.get(a.id)?.pct ?? 0;
        const sb = franchiseStats.get(b.id)?.pct ?? 0;
        return sb - sa || a.name.localeCompare(b.name, lang);
      }
      return a.name.localeCompare(b.name, lang);
    });
  }, [data, franchiseSearch, franchiseSort, franchiseStats, lang]);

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
          entry.statusEn ?? '',
          entry.statusRu ?? '',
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

  const getStoreLabel = (kind: TimelineMediaKind) => {
    if (kind === 'game' || kind === 'dlc') return tl.storeGames;
    if (kind === 'movie' || kind === 'series' || kind === 'anime') return tl.storeScreen;
    if (kind === 'book' || kind === 'comic' || kind === 'manga') return tl.storeReading;
    return tl.storeOther;
  };

  if (loadError) {
    return (
      <div className="empty-note">
        <p style={{ margin: 0 }}>{t.timelinesLoadError}</p>
        {onRetry && (
          <div className="empty-note-actions">
            <button type="button" className="btn btn-sm btn-primary" onClick={onRetry}>
              {t.tryAgain}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!data) {
    return <div className="empty-note">{t.loadingTimelines}</div>;
  }

  if (activeFranchise) {
    const fStat = franchiseStats.get(activeFranchise.id) ?? { done: 0, total: activeFranchise.entries.length, pct: 0 };
    const gamesCount = activeFranchise.entries.filter((e) => matchesMediaGroup(e.mediaKind, 'games')).length;
    const screenCount = activeFranchise.entries.filter((e) => matchesMediaGroup(e.mediaKind, 'screen')).length;
    const readingCount = activeFranchise.entries.filter((e) => matchesMediaGroup(e.mediaKind, 'reading')).length;
    const summaryText = pickLocalized(lang, activeFranchise.summary, activeFranchise.summaryEn, activeFranchise.summaryRu);

    const mediaTabs: Array<{ id: MediaGroupFilter; label: string }> = [
      { id: 'all', label: tl.tabAll(activeFranchise.entries.length) },
      { id: 'games', label: tl.tabGames(gamesCount) },
      ...(screenCount > 0 ? [{ id: 'screen' as const, label: tl.tabScreen(screenCount) }] : []),
      ...(readingCount > 0 ? [{ id: 'reading' as const, label: tl.tabReading(readingCount) }] : []),
    ];

    return (
      <section ref={detailSectionRef} aria-label={activeFranchise.name}>
        <div className="filter-panel">
          <div className="timeline-detail-top">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onSelectFranchise(null);
                  setEntrySearch('');
                  setMediaGroup('all');
                }}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                {tl.allFranchises}
              </button>

              {onCopyFranchiseLink && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onCopyFranchiseLink(activeFranchise.id)}
                >
                  <LinkIcon size={14} aria-hidden="true" />
                  {t.copyLink}
                </button>
              )}
            </div>

            <select
              className="select timeline-quick-switch"
              aria-label={tl.switchFranchiseAria}
              value={activeFranchise.id}
              onChange={(e) => {
                onSelectFranchise(e.target.value);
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
              <h2 className="section-title display">
                {activeFranchise.name}{' '}
                <span className="badge badge-source">{tl.canonicalEntries(activeFranchise.entries.length)}</span>
              </h2>
              <p className="section-intro">{summaryText}</p>
            </div>

            <div className="timeline-progress-box">
              <div className="timeline-progress-label">
                <span>{tl.yourProgress}</span>
                <strong>
                  {fStat.done} / {fStat.total} ({fStat.pct}%)
                </strong>
              </div>
              <div className="timeline-progress-track">
                <div className="timeline-progress-fill" style={{ width: `${fStat.pct}%` }} />
              </div>
              <span className="timeline-progress-hint">{tl.progressHint}</span>
            </div>
          </div>

          <div className="toggles-row" style={{ marginTop: 0 }}>
            <div
              ref={mediaTabsRef}
              className={`sync-tabs ${mediaTabsIndicator.visible ? 'has-indicator' : ''}`}
              role="tablist"
              aria-label={activeFranchise.name}
              style={{ marginBottom: 0 }}
            >
              {mediaTabsIndicator.visible && (
                <span
                  className="sync-tabs-indicator"
                  data-animated={mediaTabsIndicator.animated}
                  style={{
                    transform: `translate3d(${mediaTabsIndicator.x}px, ${mediaTabsIndicator.y}px, 0)`,
                    width: `${mediaTabsIndicator.width}px`,
                    height: `${mediaTabsIndicator.height}px`,
                  }}
                  aria-hidden="true"
                />
              )}
              {mediaTabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={mediaGroup === item.id}
                  className={`sync-tab ${mediaGroup === item.id ? 'active' : ''}`}
                  onClick={() => setMediaGroup(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <label className="toggle-chip">
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />
              {tl.hideCompleted}
            </label>
          </div>

          <input
            type="search"
            className="input"
            aria-label={tl.filterEntriesAria}
            placeholder={tl.filterEntriesPlaceholder}
            value={entrySearch}
            onChange={(e) => setEntrySearch(e.target.value)}
          />
        </div>

        {filteredEntries.length === 0 ? (
          <div className="empty-note">{tl.emptyEntries}</div>
        ) : (
          <ol className="timeline-list">
            {filteredEntries.map((entry, idx) => {
              const compositeKey = `${activeFranchise.id}::${entry.id}`;
              const dismissed = dismissedSet.has(compositeKey);
              const autoMatched = !dismissed && isEntryAutoMatched(entry);
              const manuallyDone = !dismissed && doneSet.has(compositeKey);
              const done = manuallyDone || autoMatched;
              const mediaLabel = tl.mediaLabels[entry.mediaKind] ?? entry.mediaKind;

              const matchedRanked =
                entry.mediaKind === 'game' || entry.mediaKind === 'dlc'
                  ? getTimelineMatchKeys(entry.title)
                      .map((k) => rankedByNormTitle.get(k))
                      .find((g): g is RankedGame => Boolean(g))
                  : undefined;

              const matchedCatalog = matchedRanked?.game;
              const quickLinks = buildTimelineLinks(entry, lang);
              const storeLinks = quickLinks.filter((l) => l.kind === 'store');
              const emuLinks = quickLinks.filter((l) => l.kind === 'emulator');
              const recompLinks = quickLinks.filter((l) => l.kind === 'recomp');

              const statusText = pickLocalized(lang, entry.status, entry.statusEn, entry.statusRu);
              const platformsText = pickLocalized(lang, entry.platforms, entry.platformsEn, entry.platformsRu);
              const emulatorsText = pickLocalized(lang, entry.emulators, entry.emulatorsEn, entry.emulatorsRu);
              const raText = pickLocalized(
                lang,
                entry.retroAchievements,
                entry.retroAchievementsEn,
                entry.retroAchievementsRu,
              );
              const noteText = pickLocalized(lang, entry.note, entry.noteEn, entry.noteRu);

              const showPlatforms = !isNotApplicable(platformsText);
              const showEmulators = !isNotApplicable(emulatorsText);
              const showRa = !isNotApplicable(raText);

              return (
                <li
                  key={entry.id}
                  className={`timeline-item ${done ? 'is-done' : ''}`}
                  {...(idx >= 6 ? { 'data-scroll-reveal': '' } : {})}
                >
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
                                  <GitBranch size={11} aria-hidden="true" />
                                  {entry.timelineBranch}
                                </span>
                              )}
                              {matchedCatalog?.scores.metascore !== null &&
                                matchedCatalog?.scores.metascore !== undefined && (
                                  <span className="badge badge-meta">
                                    {t.scoreCritics} {matchedCatalog.scores.metascore}
                                  </span>
                                )}
                              {matchedCatalog?.scores.userScore !== null &&
                                matchedCatalog?.scores.userScore !== undefined && (
                                  <span className="badge badge-user">
                                    {t.scoreUsers} {formatScore(matchedCatalog.scores.userScore, lang)}
                                  </span>
                                )}
                              {matchedCatalog?.mainHours && (
                                <span className="badge badge-source">
                                  HLTB: {formatHoursCompact(matchedCatalog.mainHours, lang)}
                                </span>
                              )}
                              {(() => {
                                if (entry.mediaKind !== 'game' && entry.mediaKind !== 'dlc') return null;
                                const awards = getAwardsForGame(entry.title, matchedCatalog?.id);
                                if (awards.length === 0) return null;
                                const top = awards.find((a) => a.isGoty) || awards[0];
                                return (
                                  <span
                                    className="badge badge-goty"
                                    title={awards.map((a) => `${a.eventName} ${a.year}: ${translateAwardCategory(a.category, lang)}`).join(' · ')}
                                  >
                                    <Trophy size={11} aria-hidden="true" /> {getAwardShortLabel(top, lang)}
                                  </span>
                                );
                              })()}
                              {(() => {
                                if (entry.mediaKind !== 'game') return null;
                                const ach = getAchievementSupport({
                                  officialPlatforms: matchedCatalog?.officialPlatforms ?? entry.platforms,
                                  year: matchedCatalog?.year ?? null,
                                  hasRecomp: matchedCatalog?.hasRecomp,
                                });
                                return (
                                  <span className={`badge ach-pill kind-${ach.kind}`} title={ach.detail}>
                                    {ach.label}
                                  </span>
                                );
                              })()}
                              {showCatalogLink && matchedRanked && onOpenGameDetails && (
                                <button
                                  type="button"
                                  className="btn btn-sm timeline-catalog-btn"
                                  onClick={() => onOpenGameDetails(matchedRanked.game, matchedRanked.rank)}
                                >
                                  {tl.rankedBadge(matchedRanked.rank)}
                                </button>
                              )}
                            </div>
                            <h3 className="timeline-entry-title">{entry.title}</h3>
                          </div>

                          <div className="timeline-card-actions" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {(() => {
                              const isGame = entry.mediaKind === 'game' || entry.mediaKind === 'dlc';
                              const isWatch =
                                entry.mediaKind === 'movie' ||
                                entry.mediaKind === 'series' ||
                                entry.mediaKind === 'anime';
                              const isRead = entry.mediaKind === 'book' || entry.mediaKind === 'comic' || entry.mediaKind === 'manga';
                              if (!isGame && !isWatch && !isRead) return null;
                              const label = isGame
                                ? t.btnPlaying
                                : isWatch
                                  ? lang === 'en' ? 'Watching' : 'Assistindo'
                                  : lang === 'en' ? 'Reading' : 'Lendo';
                              return (
                                <button
                                  type="button"
                                  className={`btn btn-sm ${playingSet.has(compositeKey) ? 'btn-blue-active' : ''}`}
                                  aria-pressed={playingSet.has(compositeKey)}
                                  onClick={() => togglePlaying(compositeKey)}
                                >
                                  {isGame ? (
                                    <Gamepad2 size={14} aria-hidden="true" />
                                  ) : isWatch ? (
                                    <Tv size={14} aria-hidden="true" />
                                  ) : (
                                    <BookOpen size={14} aria-hidden="true" />
                                  )}
                                  {label}
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              className={`btn btn-sm ${done ? 'btn-success-active' : ''}`}
                              aria-pressed={done}
                              onClick={() => onToggleEntryDone(compositeKey, done)}
                              title={done ? tl.unmarkDoneTitle : tl.markDoneTitle}
                            >
                              <Check size={14} aria-hidden="true" />
                              {done ? (autoMatched && !manuallyDone ? tl.syncedRemove : tl.markedDone) : tl.markDone}
                            </button>
                          </div>
                        </div>

                        <dl className="timeline-meta-dl">
                          <dt>{tl.statusLabel}</dt>
                          <dd>{statusText}</dd>

                          {showPlatforms && (
                            <>
                              <dt>
                                <Layers size={12} aria-hidden="true" /> {tl.officialPlatforms}
                              </dt>
                              <dd>{platformsText}</dd>
                            </>
                          )}

                          {showEmulators && (
                            <>
                              <dt>
                                <Cpu size={12} aria-hidden="true" /> {tl.emulatorsPcPorts}
                              </dt>
                              <dd>{emulatorsText}</dd>
                            </>
                          )}

                          {showRa && (
                            <>
                              <dt>
                                <Trophy size={12} aria-hidden="true" /> RetroAchievements
                              </dt>
                              <dd>{raText}</dd>
                            </>
                          )}

                          {noteText && (
                            <>
                              <dt>{tl.noteLabel}</dt>
                              <dd>{noteText}</dd>
                            </>
                          )}
                        </dl>

                        <GameAwardsDetails
                          title={entry.title}
                          catalogId={matchedCatalog?.id}
                          lang={lang}
                          mediaKind={entry.mediaKind}
                          compact
                        />

                        {(storeLinks.length > 0 || emuLinks.length > 0 || recompLinks.length > 0 || entry.trailerUrl) && (
                          <div className="quick-links-bar" style={{ marginTop: '4px' }}>
                            {storeLinks.length > 0 && (
                              <div className="quick-links-group">
                                <span className="quick-links-label">
                                  <ShoppingCart size={12} aria-hidden="true" /> {getStoreLabel(entry.mediaKind)}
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
                                      {lk.label} <ExternalLink size={11} aria-hidden="true" />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {emuLinks.length > 0 && (
                              <div className="quick-links-group">
                                <span className="quick-links-label">
                                  {entry.mediaKind === 'game' || entry.mediaKind === 'dlc'
                                    ? tl.emulatorsShort
                                    : tl.referenceShort}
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
                                      {lk.label} <ExternalLink size={11} aria-hidden="true" />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {recompLinks.length > 0 && (
                              <div className="quick-links-group">
                                <span className="quick-links-label">{tl.recompRaShort}</span>
                                <div className="quick-links-list">
                                  {recompLinks.map((lk) => (
                                    <a
                                      key={lk.url}
                                      href={lk.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="quick-link-pill kind-recomp"
                                    >
                                      {lk.label} <ExternalLink size={11} aria-hidden="true" />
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
                                    <Play size={11} aria-hidden="true" />
                                    {entry.trailerUrl.includes('watch?v=') ? t.watchTrailerYt : t.searchTrailerYt}
                                    <ExternalLink size={11} aria-hidden="true" />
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
    <section aria-label={tl.sectionAria}>
      <div className="filter-panel">
        <div className="releases-header-row">
          <div>
            <h2 className="section-title display">
              {tl.title}{' '}
              <span className="badge badge-combined">
                {tl.franchisesCount(data.meta.totalFranchises)} · {tl.entriesCount(data.meta.totalEntries)}
              </span>
            </h2>
            <p className="section-intro">{tl.intro}</p>
          </div>
          <div className="badge badge-meta" style={{ alignSelf: 'flex-start', whiteSpace: 'nowrap' }}>
            {tl.completedCount(globalProgress.done, globalProgress.total)}
          </div>
        </div>

        <div className="filter-row filter-row-split">
          <input
            type="search"
            className="input"
            aria-label={tl.searchFranchiseAria}
            placeholder={tl.searchFranchisePlaceholder}
            value={franchiseSearch}
            onChange={(e) => setFranchiseSearch(e.target.value)}
          />
          <select
            className="select"
            aria-label={tl.sortAria}
            value={franchiseSort}
            onChange={(e) => setFranchiseSort(e.target.value as FranchiseSort)}
          >
            <option value="alpha">{tl.sortAlpha}</option>
            <option value="entries">{tl.sortEntries}</option>
            <option value="progress">{tl.sortProgress}</option>
          </select>
        </div>
      </div>

      {filteredFranchises.length === 0 ? (
        <div className="empty-note">{tl.emptyFranchise}</div>
      ) : (
        <div
          className="timelines-franchise-grid"
          onPointerMove={glow.onPointerMove}
          onPointerLeave={glow.onPointerLeave}
        >
          {filteredFranchises.map((franchise) => {
            const st = franchiseStats.get(franchise.id) ?? { done: 0, total: franchise.entries.length, pct: 0 };
            const previewCovers = Array.from(
              new Set(franchise.entries.map((e) => e.coverUrl).filter((u): u is string => Boolean(u))),
            ).slice(0, 4);
            const summaryText = pickLocalized(lang, franchise.summary, franchise.summaryEn, franchise.summaryRu);
            return (
              <button
                key={franchise.id}
                type="button"
                data-glow-card
                className="franchise-card"
                onClick={() => onSelectFranchise(franchise.id)}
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
                  <span className="badge badge-source">{tl.entriesCount(st.total)}</span>
                </div>

                <p className="franchise-card-summary">{summaryText}</p>

                <div className="franchise-media-row">
                  {franchise.mediaTypes.map((kind) => (
                    <span key={kind} className={`media-pill media-${kind}`}>
                      {getMediaIcon(kind)}
                      {tl.mediaLabels[kind] ?? kind}
                    </span>
                  ))}
                </div>

                <div className="franchise-card-progress">
                  <div className="timeline-progress-label">
                    <span>{tl.completedCount(st.done, st.total)}</span>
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

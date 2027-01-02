import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import { formatGenres, genreSearchText } from '../lib/genres';
import { formatReleaseLabel, formatScore, getTranslations, pickLocalized, type Language } from '../lib/i18n';
import { normalizeTitle } from '../lib/matching';
import { usePointerGlow, useScrollReveal, useSlidingIndicator } from '../lib/motion';
import { matchesPlatform } from '../lib/ranking';
import {
  classifyRelease,
  isEligibleForRadar,
  sortReleasedItems,
  sortUpcomingItems,
  type ReleaseClassification,
} from '../lib/releases';
import { GameAwardsDetails } from './GameAwardsDetails';
import { Modal } from './Modal';
import { ViewModeToggle } from './ViewModeToggle';

export interface ReleaseItem {
  id: string;
  title: string;
  kind: 'upcoming' | 'recent';
  wishlistRank: number | null;
  releaseDate: string | null;
  releaseLabelPt: string;
  releaseLabelEn: string;
  releaseLabelRu?: string;
  platforms: string[];
  genre: string;
  developer: string | null;
  publisher: string | null;
  coverUrl: string | null;
  synopsis: string;
  synopsisEn: string;
  synopsisRu?: string;
  metascore: number | null;
  userScore: number | null;
  ptBr: 'dubbed' | 'subtitled' | null;
  steamAppId: string | null;
  storeUrl: string;
  itadUrl: string | null;
  metacriticUrl: string | null;
  trailerUrl: string;
  source: string;
}

export interface ReleasesData {
  meta: {
    updatedAt: string;
    total: number;
    upcomingCount: number;
    recentCount: number;
  };
  items: ReleaseItem[];
}

interface ReleasesViewProps {
  data: ReleasesData | null;
  loadError?: boolean;
  onRetry?: () => void;
  lang: Language;
  watchlist: string[];
  completedTitleKeys: Set<string>;
  completedReleaseIds: string[];
  onToggleWatchlist: (id: string) => void;
  onToggleReleaseCompleted: (id: string) => void;
}

type ReleaseFilterTab = 'all' | 'upcoming' | 'recent' | 'watchlist';

interface ReleaseStatusBadge {
  text: string;
  tone: 'released' | 'archive' | 'soon' | 'upcoming' | 'tba';
  icon: 'released' | 'upcoming';
}

const ALREADY_UPCOMING_PREFIX_RE = /^(em breve|coming soon|скоро|a ser anunciada|to be announced|будет объявлено)/i;

function getReleaseStatusBadge(
  item: ReleaseItem,
  cls: ReleaseClassification,
  lang: Language,
): ReleaseStatusBadge {
  const r = getTranslations(lang).releases;

  if (cls.effectiveKind === 'released') {
    const year = cls.launchedYear;
    const text = cls.isToday && year
      ? r.badgeReleasedToday(year)
      : year
        ? r.badgeReleasedYear(year)
        : r.badgeReleased;
    return {
      text,
      tone: cls.isWithinOneYear ? 'released' : 'archive',
      icon: 'released',
    };
  }

  if (cls.daysUntil !== null && cls.daysUntil <= 60) {
    return {
      text: r.countdownInDays(cls.daysUntil),
      tone: cls.daysUntil <= 30 ? 'soon' : 'upcoming',
      icon: 'upcoming',
    };
  }

  const rawLabel = pickLocalized(lang, item.releaseLabelPt, item.releaseLabelEn, item.releaseLabelRu);
  const formatted = formatReleaseLabel(rawLabel, item.releaseDate, lang) || r.comingSoon;

  if (cls.daysUntil !== null) {
    return {
      text: r.badgeUpcomingLabel(formatted),
      tone: 'upcoming',
      icon: 'upcoming',
    };
  }

  return {
    text: ALREADY_UPCOMING_PREFIX_RE.test(formatted) ? formatted : r.badgeUpcomingLabel(formatted),
    tone: 'tba',
    icon: 'upcoming',
  };
}

function getReleaseDetailNote(item: ReleaseItem, cls: ReleaseClassification, lang: Language): string {
  const r = getTranslations(lang).releases;
  if (cls.effectiveKind === 'released') {
    return r.statusReleasedNote(cls.launchedYear);
  }
  const rawLabel = pickLocalized(lang, item.releaseLabelPt, item.releaseLabelEn, item.releaseLabelRu);
  const formatted = formatReleaseLabel(rawLabel, item.releaseDate, lang) || r.comingSoon;
  return r.statusUpcomingNote(formatted);
}

function ReleaseCover({ item, lang }: { item: ReleaseItem; lang: Language }) {
  const t = getTranslations(lang);
  const [src, setSrc] = useState<string | null>(item.coverUrl);

  useEffect(() => {
    setSrc(item.coverUrl);
  }, [item.coverUrl]);

  const handleError = () => {
    if (src && item.steamAppId && src.includes('library_600x900')) {
      setSrc(`https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${item.steamAppId}/header.jpg`);
    } else {
      setSrc(null);
    }
  };

  if (!src) {
    return <div className="cover-placeholder">{t.noCover}</div>;
  }

  return (
    <>
      <img
        className="cover-backdrop"
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        src={src}
        alt=""
      />
      <img
        className="edition-cover"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        src={src}
        alt=""
        onError={handleError}
      />
    </>
  );
}

export function ReleasesView({
  data,
  loadError = false,
  onRetry,
  lang,
  watchlist,
  completedTitleKeys,
  completedReleaseIds,
  onToggleWatchlist,
  onToggleReleaseCompleted,
}: ReleasesViewProps) {
  const t = getTranslations(lang);
  const r = t.releases;
  const currentYear = new Date().getFullYear();
  const [tab, setTab] = useState<ReleaseFilterTab>('all');
  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState('all');
  const [hideCompleted, setHideCompleted] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => {
    return (localStorage.getItem('mustplay_releases_view_mode') as 'list' | 'grid') || 'grid';
  });
  const [selectedItem, setSelectedItem] = useState<ReleaseItem | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const glow = usePointerGlow();
  const watchSet = useMemo(() => new Set(watchlist), [watchlist]);
  const completedReleaseSet = useMemo(() => new Set(completedReleaseIds), [completedReleaseIds]);

  const isItemCompleted = (item: ReleaseItem): boolean => {
    if (completedReleaseSet.has(item.id)) return true;
    const norm = normalizeTitle(item.title);
    return Boolean(norm && completedTitleKeys.has(norm));
  };

  useEffect(() => {
    localStorage.setItem('mustplay_releases_view_mode', viewMode);
  }, [viewMode]);

  const classifiedItems = useMemo(() => {
    if (!data) return [];
    const now = new Date();
    return data.items
      .filter((item) => isEligibleForRadar(item, watchSet.has(item.id), now))
      .map((item) => ({ item, cls: classifyRelease(item, now) }));
  }, [data, watchSet]);

  const liveCounts = useMemo(() => {
    let released = 0;
    let upcoming = 0;
    let totalActive = 0;
    for (const { item, cls } of classifiedItems) {
      if (cls.effectiveKind === 'upcoming') {
        upcoming++;
        totalActive++;
      } else if (cls.isWithinOneYear) {
        released++;
        totalActive++;
      } else if (watchSet.has(item.id)) {
        // Watchlisted >1 year items stay accessible on Watchlist only
      }
    }
    return { totalActive, released, upcoming };
  }, [classifiedItems, watchSet]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classifiedItems.filter(({ item, cls }) => {
      if (hideCompleted && isItemCompleted(item)) return false;

      if (tab === 'watchlist') {
        if (!watchSet.has(item.id)) return false;
      } else {
        // Em Todos / Já lançados / Em breve, exclui itens lançados há mais de 1 ano
        if (cls.effectiveKind === 'released' && !cls.isWithinOneYear) return false;
        if (tab === 'upcoming' && cls.effectiveKind !== 'upcoming') return false;
        if (tab === 'recent' && cls.effectiveKind !== 'released') return false;
      }

      if (platform !== 'all' && !matchesPlatform(item.platforms.join(' '), platform)) {
        return false;
      }

      if (q) {
        const hay = `${item.title} ${genreSearchText(item.genre)} ${item.developer ?? ''} ${item.publisher ?? ''} ${item.platforms.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [classifiedItems, tab, search, platform, watchSet, hideCompleted, completedTitleKeys, completedReleaseSet]);

  const clsById = useMemo(() => {
    const map = new Map<string, ReleaseClassification>();
    for (const { item, cls } of classifiedItems) map.set(item.id, cls);
    return map;
  }, [classifiedItems]);

  const releasedSorted = useMemo(
    () => sortReleasedItems(filtered.filter(({ cls }) => cls.effectiveKind === 'released').map(({ item }) => item)),
    [filtered],
  );

  const upcomingSorted = useMemo(
    () => sortUpcomingItems(filtered.filter(({ cls }) => cls.effectiveKind === 'upcoming').map(({ item }) => item)),
    [filtered],
  );

  const tabs: Array<{ id: ReleaseFilterTab; label: string }> = [
    { id: 'all', label: r.tabAll(liveCounts.totalActive) },
    { id: 'upcoming', label: r.tabUpcoming(liveCounts.upcoming) },
    { id: 'recent', label: r.tabRecent(liveCounts.released) },
    { id: 'watchlist', label: r.tabWatchlist(watchlist.length) },
  ];

  const tabsIndicator = useSlidingIndicator(tabsRef, "[aria-selected='true']", [
    tab,
    lang,
    liveCounts.totalActive,
    liveCounts.upcoming,
    liveCounts.released,
    watchlist.length,
    Boolean(data),
    loadError,
  ]);

  useScrollReveal(sectionRef, [tab, viewMode, filtered.length, Boolean(data)]);

  if (loadError) {
    return (
      <div className="empty-note">
        <p style={{ margin: 0 }}>{t.releasesLoadError}</p>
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
    return <div className="empty-note">{t.loadingReleases}</div>;
  }

  const renderItemsCollection = (items: ReleaseItem[]) => {
    if (viewMode === 'grid') {
      return (
        <div className="game-grid" onPointerMove={glow.onPointerMove} onPointerLeave={glow.onPointerLeave}>
          {items.map((item) => {
            const cls = clsById.get(item.id) ?? classifyRelease(item);
            const badge = getReleaseStatusBadge(item, cls, lang);
            const watched = watchSet.has(item.id);
            const completed = isItemCompleted(item);
            const isReleased = cls.effectiveKind === 'released';
            return (
              <article
                key={item.id}
                data-glow-card
                className={`grid-card ${watched ? 'is-playing' : ''}`}
                data-release-status={cls.effectiveKind}
              >
                <button
                  type="button"
                  className="grid-cover-btn"
                  onClick={() => setSelectedItem(item)}
                  aria-label={t.viewDetailsAria(item.title)}
                >
                  <div className="grid-cover-frame">
                    <ReleaseCover item={item} lang={lang} />
                  </div>
                  <span className={`release-countdown tone-${badge.tone}`}>
                    {badge.icon === 'released' ? (
                      <CheckCircle2 size={12} aria-hidden="true" />
                    ) : (
                      <Clock size={12} aria-hidden="true" />
                    )}{' '}
                    {badge.text}
                  </span>
                  {item.wishlistRank && !isReleased && (
                    <span className="release-wish-rank">
                      <Sparkles size={11} aria-hidden="true" /> #{item.wishlistRank}
                    </span>
                  )}
                </button>

                <div className="grid-card-body">
                  <h3 className="grid-title">
                    <button type="button" className="grid-title-btn" onClick={() => setSelectedItem(item)}>
                      {item.title}
                    </button>
                  </h3>

                  <div className="grid-meta">
                    <span>{item.developer || formatGenres(item.genre, lang)}</span>
                  </div>

                  <div className="grid-scores">
                    {item.metascore !== null && <span className="badge badge-meta">{item.metascore}</span>}
                    {Boolean(item.userScore) && item.userScore !== null && (
                      <span className="badge badge-user">{formatScore(item.userScore, lang)}</span>
                    )}
                    {item.ptBr && <span className="badge badge-ptbr">PT-BR</span>}
                    {item.platforms.map((plat) => (
                      <span key={plat} className="badge badge-source">
                        {plat}
                      </span>
                    ))}
                  </div>

                  <div className="grid-actions">
                    <button
                      type="button"
                      className={`btn btn-sm ${watched ? 'btn-primary' : ''}`}
                      onClick={() => onToggleWatchlist(item.id)}
                      aria-pressed={watched}
                      aria-label={`${watched ? r.watching : r.watch}: ${item.title}`}
                      title={watched ? r.watching : r.watch}
                    >
                      {watched ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
                    </button>
                    {isReleased && (
                      <button
                        type="button"
                        className={`btn btn-sm ${completed ? 'btn-success-active' : ''}`}
                        onClick={() => onToggleReleaseCompleted(item.id)}
                        aria-pressed={completed}
                        aria-label={`${completed ? t.btnCompleted : r.markBeatenTitle}: ${item.title}`}
                        title={completed ? t.btnCompleted : r.markBeatenTitle}
                      >
                        <Check size={14} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm grid-details-btn"
                      onClick={() => setSelectedItem(item)}
                    >
                      <Info size={13} aria-hidden="true" />
                      {t.detailsLabel}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      );
    }

    return (
      <div className="releases-grid" onPointerMove={glow.onPointerMove} onPointerLeave={glow.onPointerLeave}>
        {items.map((item) => {
          const cls = clsById.get(item.id) ?? classifyRelease(item);
          const badge = getReleaseStatusBadge(item, cls, lang);
          const statusNote = getReleaseDetailNote(item, cls, lang);
          const watched = watchSet.has(item.id);
          const completed = isItemCompleted(item);
          const isReleased = cls.effectiveKind === 'released';
          const synopsis = pickLocalized(lang, item.synopsis, item.synopsisEn, item.synopsisRu);
          return (
            <article
              key={item.id}
              data-glow-card
              className={`release-card ${watched ? 'is-watched' : ''}`}
              data-release-status={cls.effectiveKind}
            >
              <button
                type="button"
                className="release-cover-wrap release-cover-clickable"
                onClick={() => setSelectedItem(item)}
                aria-label={t.viewDetailsAria(item.title)}
              >
                <ReleaseCover item={item} lang={lang} />
                <span className={`release-countdown tone-${badge.tone}`}>
                  {badge.icon === 'released' ? (
                    <CheckCircle2 size={12} aria-hidden="true" />
                  ) : (
                    <Clock size={12} aria-hidden="true" />
                  )}{' '}
                  {badge.text}
                </span>
                {item.wishlistRank && !isReleased && (
                  <span className="release-wish-rank">
                    <Sparkles size={11} aria-hidden="true" /> #{item.wishlistRank}
                  </span>
                )}
              </button>

              <div className="release-body">
                <div className="release-top-row">
                  <div>
                    <h3 className="release-title">
                      <button type="button" className="grid-title-btn" onClick={() => setSelectedItem(item)}>
                        {item.title}
                      </button>
                    </h3>
                    <div className="game-meta-line">
                      <span>{formatGenres(item.genre, lang)}</span>
                      {(item.developer || item.publisher) && <span>· {item.developer || item.publisher}</span>}
                      <span>· {item.platforms.join(', ')}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexShrink: 0, flexWrap: 'wrap' }}>
                    {isReleased && (
                      <button
                        type="button"
                        className={`btn btn-sm ${completed ? 'btn-success-active' : ''}`}
                        aria-pressed={completed}
                        onClick={() => onToggleReleaseCompleted(item.id)}
                      >
                        <Check size={14} aria-hidden="true" />
                        {completed ? t.btnCompleted : t.btnMarkCompleted}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`btn btn-sm ${watched ? 'btn-primary' : ''}`}
                      aria-pressed={watched}
                      onClick={() => onToggleWatchlist(item.id)}
                    >
                      {watched ? <BookmarkCheck size={14} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
                      {watched ? r.watching : r.watch}
                    </button>
                  </div>
                </div>

                <div className="score-badges" style={{ marginTop: '6px' }}>
                  <span className={`badge ${isReleased ? 'badge-released' : 'badge-upcoming'}`}>
                    {isReleased ? (
                      <CheckCircle2 size={12} aria-hidden="true" />
                    ) : (
                      <Clock size={12} aria-hidden="true" />
                    )}{' '}
                    {statusNote}
                  </span>
                  {item.metascore !== null && (
                    <span className="badge badge-meta">
                      {t.scoreCritics} {item.metascore}
                    </span>
                  )}
                  {Boolean(item.userScore) && item.userScore !== null && (
                    <span className="badge badge-user">
                      {t.scoreUsers} {formatScore(item.userScore, lang)}
                    </span>
                  )}
                  {item.ptBr && (
                    <span className="badge badge-ptbr">
                      {item.ptBr === 'dubbed' ? t.ptBrDubbed : t.ptBrSubtitled}
                    </span>
                  )}
                </div>

                {synopsis && <p className="release-synopsis">{synopsis}</p>}

                <div className="quick-links-list" style={{ marginTop: 'auto', paddingTop: '8px' }}>
                  <a href={item.storeUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                    {item.steamAppId ? 'Steam' : 'Metacritic'} <ExternalLink size={11} aria-hidden="true" />
                  </a>
                  {item.itadUrl && (
                    <a href={item.itadUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      IsThereAnyDeal <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                  <a href={item.trailerUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-emulator">
                    <Play size={11} aria-hidden="true" /> Trailer
                  </a>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => setSelectedItem(item)}
                  >
                    <Info size={13} aria-hidden="true" />
                    {t.expandLabel}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  const selectedCls = selectedItem ? (clsById.get(selectedItem.id) ?? classifyRelease(selectedItem)) : null;
  const selectedIsReleased = selectedCls?.effectiveKind === 'released';

  return (
    <section ref={sectionRef} aria-label={r.sectionAria}>
      <div className="filter-panel">
        <div className="releases-header-row">
          <div>
            <h2 className="section-title display">{r.title}</h2>
            <p className="section-intro">{r.intro}</p>
          </div>
        </div>

        <div className="toggles-row" style={{ marginTop: 0 }}>
          <div
            ref={tabsRef}
            className={`sync-tabs ${tabsIndicator.visible ? 'has-indicator' : ''}`}
            role="tablist"
            aria-label={r.sectionAria}
            style={{ marginBottom: 0 }}
          >
            {tabsIndicator.visible && (
              <span
                className="sync-tabs-indicator"
                data-animated={tabsIndicator.animated}
                style={{
                  transform: `translate3d(${tabsIndicator.x}px, ${tabsIndicator.y}px, 0)`,
                  width: `${tabsIndicator.width}px`,
                  height: `${tabsIndicator.height}px`,
                }}
                aria-hidden="true"
              />
            )}
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`sync-tab ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="filter-right-actions">
            <label className="toggle-chip">
              <input
                type="checkbox"
                checked={hideCompleted}
                onChange={(e) => setHideCompleted(e.target.checked)}
              />
              {r.hideBeaten}
            </label>

            <ViewModeToggle value={viewMode} lang={lang} onChange={setViewMode} />
          </div>
        </div>

        <div className="filter-row filter-row-split">
          <input
            type="search"
            className="input"
            aria-label={r.searchAria}
            placeholder={r.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="select"
            aria-label={r.platformAria}
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
          >
            <option value="all">{t.allPlatforms}</option>
            <option value="PC">PC</option>
            <option value="PS5">PS5</option>
            <option value="Xbox Series X|S">Xbox Series X|S</option>
            <option value="Switch 2">Nintendo Switch 2</option>
            <option value="Switch">Nintendo Switch</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-note">
          {tab === 'watchlist' ? (
            <>
              <p style={{ margin: 0 }}>{r.emptyWatchlist}</p>
              <div className="empty-note-actions">
                <button type="button" className="btn btn-sm btn-primary" onClick={() => setTab('all')}>
                  {r.browseAll(liveCounts.totalActive)}
                </button>
              </div>
            </>
          ) : (
            r.emptyFilter
          )}
        </div>
      ) : tab === 'all' && releasedSorted.length > 0 && upcomingSorted.length > 0 ? (
        <div key={`all-${viewMode}`} className="releases-stage">
          <section className="release-group" aria-labelledby="release-group-upcoming">
            <header className="release-group-head">
              <div className="release-group-title-row">
                <Clock size={16} className="release-group-icon" aria-hidden="true" />
                <h3 id="release-group-upcoming" className="release-group-title display">
                  {r.sectionUpcomingTitle}
                </h3>
                <span className="badge badge-upcoming">{upcomingSorted.length}</span>
              </div>
              <p className="release-group-sub">{r.sectionUpcomingSub}</p>
            </header>
            {renderItemsCollection(upcomingSorted)}
          </section>

          <section className="release-group" aria-labelledby="release-group-released">
            <header className="release-group-head" data-scroll-reveal>
              <div className="release-group-title-row">
                <span className="release-status-dot is-released" aria-hidden="true" />
                <h3 id="release-group-released" className="release-group-title display">
                  {r.sectionReleasedTitle(currentYear)}
                </h3>
                <span className="badge badge-released">{releasedSorted.length}</span>
              </div>
              <p className="release-group-sub">{r.sectionReleasedSub}</p>
            </header>
            {renderItemsCollection(releasedSorted)}
          </section>
        </div>
      ) : tab === 'upcoming' ? (
        <div key={`upcoming-${viewMode}`} className="releases-stage">
          {renderItemsCollection(upcomingSorted)}
        </div>
      ) : tab === 'recent' ? (
        <div key={`recent-${viewMode}`} className="releases-stage">
          {renderItemsCollection(releasedSorted)}
        </div>
      ) : (
        <div key={`watchlist-${viewMode}`} className="releases-stage">
          {renderItemsCollection([...upcomingSorted, ...releasedSorted])}
        </div>
      )}

      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        labelledBy="release-modal-title"
        cardStyle={{ width: 'min(780px, 100%)' }}
      >
        {selectedItem && selectedCls && (
          <>
            <div className="modal-header">
              <h3 id="release-modal-title" style={{ margin: 0 }}>
                {selectedItem.title}
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setSelectedItem(null)} aria-label={t.close}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="edition-box" style={{ marginTop: 0 }}>
              <div className="edition-cover-frame">
                <ReleaseCover item={selectedItem} lang={lang} />
              </div>

              <div className="edition-body">
                <div className="score-badges" style={{ marginBottom: '10px' }}>
                  <span className={`badge ${selectedIsReleased ? 'badge-released' : 'badge-upcoming'}`}>
                    {selectedIsReleased ? (
                      <CheckCircle2 size={12} aria-hidden="true" />
                    ) : (
                      <Clock size={12} aria-hidden="true" />
                    )}{' '}
                    {getReleaseDetailNote(selectedItem, selectedCls, lang)}
                  </span>
                  {selectedItem.wishlistRank && !selectedIsReleased && (
                    <span className="badge badge-recomp">
                      <Sparkles size={12} aria-hidden="true" /> #{selectedItem.wishlistRank} Steam Wishlist
                    </span>
                  )}
                  {selectedItem.metascore !== null && (
                    <span className="badge badge-meta">
                      {t.scoreCritics} {selectedItem.metascore}
                    </span>
                  )}
                  {Boolean(selectedItem.userScore) && selectedItem.userScore !== null && (
                    <span className="badge badge-user">
                      {t.scoreUsers} {formatScore(selectedItem.userScore, lang)}
                    </span>
                  )}
                  {selectedItem.ptBr && (
                    <span className="badge badge-ptbr">
                      {selectedItem.ptBr === 'dubbed' ? t.ptBrDubbed : t.ptBrSubtitled}
                    </span>
                  )}
                </div>

                <dl className="game-origin-dl">
                  <dt>{t.platforms}</dt>
                  <dd>{selectedItem.platforms.join(', ')}</dd>
                  <dt>{r.genreLabel}</dt>
                  <dd>{formatGenres(selectedItem.genre, lang)}</dd>
                  {(selectedItem.developer || selectedItem.publisher) && (
                    <>
                      <dt>{r.studioLabel}</dt>
                      <dd>
                        {selectedItem.developer && selectedItem.publisher && selectedItem.developer !== selectedItem.publisher
                          ? `${selectedItem.developer} / ${selectedItem.publisher}`
                          : selectedItem.developer || selectedItem.publisher}
                      </dd>
                    </>
                  )}
                  {(selectedItem.synopsis || selectedItem.synopsisEn || selectedItem.synopsisRu) && (
                    <>
                      <dt>{t.synopsis}</dt>
                      <dd>{pickLocalized(lang, selectedItem.synopsis, selectedItem.synopsisEn, selectedItem.synopsisRu)}</dd>
                    </>
                  )}
                </dl>

                <GameAwardsDetails title={selectedItem.title} lang={lang} compact />

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
                  {selectedIsReleased && (
                    <button
                      type="button"
                      className={`btn btn-sm ${isItemCompleted(selectedItem) ? 'btn-success-active' : ''}`}
                      aria-pressed={isItemCompleted(selectedItem)}
                      onClick={() => onToggleReleaseCompleted(selectedItem.id)}
                    >
                      <Check size={14} aria-hidden="true" />
                      {isItemCompleted(selectedItem) ? t.btnCompleted : t.btnMarkCompleted}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn btn-sm ${watchSet.has(selectedItem.id) ? 'btn-primary' : ''}`}
                    aria-pressed={watchSet.has(selectedItem.id)}
                    onClick={() => onToggleWatchlist(selectedItem.id)}
                  >
                    {watchSet.has(selectedItem.id) ? (
                      <BookmarkCheck size={14} aria-hidden="true" />
                    ) : (
                      <Bookmark size={14} aria-hidden="true" />
                    )}
                    {watchSet.has(selectedItem.id) ? r.inWatchlist : r.addToWatchlist}
                  </button>
                  <a href={selectedItem.storeUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                    {selectedItem.steamAppId ? 'Steam' : 'Metacritic'} <ExternalLink size={11} aria-hidden="true" />
                  </a>
                  {selectedItem.itadUrl && (
                    <a href={selectedItem.itadUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-store">
                      IsThereAnyDeal <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                  {selectedItem.metacriticUrl && selectedItem.steamAppId && (
                    <a href={selectedItem.metacriticUrl} target="_blank" rel="noreferrer" className="quick-link-pill">
                      Metacritic <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                  <a href={selectedItem.trailerUrl} target="_blank" rel="noreferrer" className="quick-link-pill kind-emulator">
                    <Play size={11} aria-hidden="true" /> {r.trailerLabel}
                  </a>
                </div>
              </div>
            </div>
          </>
        )}
      </Modal>
    </section>
  );
}

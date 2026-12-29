import { useMemo, type CSSProperties } from 'react';
import { BarChart3, Clock, Gamepad2, Star, Trophy, X } from 'lucide-react';
import { genreLabel, getGenreIds } from '../lib/genres';
import { formatHoursCompact, formatScore, getTranslations, type Language } from '../lib/i18n';
import type { CatalogGame, UserState } from '../types/catalog';
import { Modal } from './Modal';

interface PersonalStatsModalProps {
  open: boolean;
  games: CatalogGame[];
  top100Ids: Set<string>;
  userState: UserState;
  lang: Language;
  onClose: () => void;
}

export function PersonalStatsModal({
  open,
  games,
  top100Ids,
  userState,
  lang,
  onClose,
}: PersonalStatsModalProps) {
  const t = getTranslations(lang);
  const s = t.stats;

  const stats = useMemo(() => {
    const completedGames: CatalogGame[] = [];
    const ratedGames: Array<{ game: CatalogGame; rating: number; note?: string }> = [];
    const decadeTotals: Record<string, { label: string; done: number; total: number }> = {
      '1990s': { label: s.d1990s, done: 0, total: 0 },
      '2000s': { label: '2000 – 2009', done: 0, total: 0 },
      '2010s': { label: '2010 – 2019', done: 0, total: 0 },
      '2020s': { label: '2020+', done: 0, total: 0 },
    };
    const genreCounts = new Map<string, number>();
    const sourceCounts = new Map<string, number>();

    let completedTop100 = 0;
    let totalHours = 0;

    for (const g of games) {
      const decKey =
        g.year === null
          ? null
          : g.year <= 1999
            ? '1990s'
            : g.year <= 2009
              ? '2000s'
              : g.year <= 2019
                ? '2010s'
                : '2020s';
      if (decKey) decadeTotals[decKey].total++;

      const entry = userState.entries[g.id];
      if (entry?.personalRating) {
        ratedGames.push({ game: g, rating: entry.personalRating, note: entry.personalNote });
      }
      if (entry?.status === 'completed') {
        completedGames.push(g);
        if (top100Ids.has(g.id)) completedTop100++;
        totalHours += g.mainHours ?? 0;
        if (decKey) decadeTotals[decKey].done++;

        const primaryGenre = genreLabel(getGenreIds(g.genre)[0], lang);
        genreCounts.set(primaryGenre, (genreCounts.get(primaryGenre) ?? 0) + 1);
        const src = entry.source || 'manual';
        sourceCounts.set(src, (sourceCounts.get(src) ?? 0) + 1);
      }
    }

    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const maxGenre = topGenres[0]?.[1] ?? 1;

    const sources = Array.from(sourceCounts.entries()).sort((a, b) => b[1] - a[1]);

    const avgRating =
      ratedGames.length > 0 ? ratedGames.reduce((acc, r) => acc + r.rating, 0) / ratedGames.length : null;

    ratedGames.sort((a, b) => b.rating - a.rating || a.game.title.localeCompare(b.game.title));

    return {
      completedCount: completedGames.length,
      completedTop100,
      totalHours: Math.round(totalHours),
      decades: Object.values(decadeTotals),
      topGenres,
      maxGenre,
      sources,
      avgRating,
      ratedCount: ratedGames.length,
      topRated: ratedGames.slice(0, 5),
    };
  }, [games, top100Ids, userState.entries, s.d1990s, lang]);

  return (
    <Modal open={open} onClose={onClose} labelledBy="personal-stats-title" cardClassName="modal-card stats-modal-card">
      <div className="modal-header">
        <h3 id="personal-stats-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart3 size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          {s.title}
        </h3>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label={t.close}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="personal-kpi-grid">
        <div className="personal-kpi" style={{ '--i': 0 } as CSSProperties}>
          <span className="personal-kpi-label">
            <Trophy size={13} aria-hidden="true" /> {s.beatenCatalog}
          </span>
          <strong>{stats.completedCount}</strong>
          <small>
            {games.length > 0 ? Math.round((stats.completedCount / games.length) * 100) : 0}% {s.ofTotal(games.length)}
          </small>
        </div>
        <div className="personal-kpi" style={{ '--i': 1 } as CSSProperties}>
          <span className="personal-kpi-label">
            <Gamepad2 size={13} aria-hidden="true" /> Top 100
          </span>
          <strong>{stats.completedTop100}%</strong>
          <small>{stats.completedTop100} / 100</small>
        </div>
        <div className="personal-kpi" style={{ '--i': 2 } as CSSProperties}>
          <span className="personal-kpi-label">
            <Clock size={13} aria-hidden="true" /> {s.hoursCompleted}
          </span>
          <strong>{stats.totalHours > 0 ? formatHoursCompact(stats.totalHours, lang) : lang === 'ru' ? '0\u00A0ч' : '0 h'}</strong>
          <small>HowLongToBeat</small>
        </div>
        <div className="personal-kpi" style={{ '--i': 3 } as CSSProperties}>
          <span className="personal-kpi-label">
            <Star size={13} aria-hidden="true" /> {s.avgRating}
          </span>
          <strong>{stats.avgRating !== null ? `${formatScore(stats.avgRating, lang)}/10` : '–'}</strong>
          <small>{s.ratedGames(stats.ratedCount)}</small>
        </div>
      </div>

      <div className="personal-charts-grid">
        <section className="personal-chart-box">
          <h4>{s.byDecade}</h4>
          <div className="bar-list">
            {stats.decades.map((d, idx) => {
              const pct = d.total > 0 ? Math.round((d.done / d.total) * 100) : 0;
              return (
                <div key={d.label} className="bar-row" style={{ '--i': idx } as CSSProperties}>
                  <div className="bar-row-head">
                    <span>{d.label}</span>
                    <strong>
                      {d.done} / {d.total} ({pct}%)
                    </strong>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill stats-bar-fill tone-blue" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="personal-chart-box">
          <h4>{s.topGenres}</h4>
          {stats.topGenres.length === 0 ? (
            <p className="personal-empty">{s.emptyGenres}</p>
          ) : (
            <div className="bar-list">
              {stats.topGenres.map(([genre, count], idx) => {
                const pct = Math.round((count / stats.maxGenre) * 100);
                return (
                  <div key={genre} className="bar-row" style={{ '--i': idx } as CSSProperties}>
                    <div className="bar-row-head">
                      <span>{genre}</span>
                      <strong>{count}</strong>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill stats-bar-fill tone-green" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {stats.sources.length > 0 && (
        <section className="personal-chart-box" style={{ marginTop: '12px' }}>
          <h4>{s.bySource}</h4>
          <div className="personal-source-pills">
            {stats.sources.map(([src, count]) => (
              <span key={src} className="badge badge-source">
                {src === 'text' ? s.importedList : t.sourceLabels[src] ?? src}: <strong>{count}</strong>
              </span>
            ))}
          </div>
        </section>
      )}

      {stats.topRated.length > 0 && (
        <section className="personal-chart-box" style={{ marginTop: '12px' }}>
          <h4>{s.topRated}</h4>
          <ul className="personal-rated-list">
            {stats.topRated.map((item) => (
              <li key={item.game.id}>
                <span className="badge badge-combined">★ {item.rating}/10</span>
                <strong>{item.game.title}</strong>
                {item.note && <span className="personal-rated-note">«{item.note}»</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Modal>
  );
}

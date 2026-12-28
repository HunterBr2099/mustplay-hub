import { useMemo } from 'react';
import { BarChart3, Clock, Gamepad2, Star, Trophy, X } from 'lucide-react';
import { genreLabel, getGenreIds } from '../lib/genres';
import type { Language } from '../lib/i18n';
import type { CatalogGame, UserState } from '../types/catalog';

interface PersonalStatsModalProps {
  open: boolean;
  games: CatalogGame[];
  top100Ids: Set<string>;
  userState: UserState;
  lang: Language;
  onClose: () => void;
}

const SOURCE_DISPLAY: Record<string, string> = {
  ygp: 'Your Gamer Profile (YGP)',
  exophase: 'Exophase',
  steam: 'Steam',
  xbox: 'Xbox',
  retroachievements: 'RetroAchievements',
  recompachievements: 'RecompLauncher',
  manual: 'Manual',
  text: 'Lista importada',
};

export function PersonalStatsModal({
  open,
  games,
  top100Ids,
  userState,
  lang,
  onClose,
}: PersonalStatsModalProps) {
  const isEn = lang === 'en';

  const stats = useMemo(() => {
    const completedGames: CatalogGame[] = [];
    const ratedGames: Array<{ game: CatalogGame; rating: number; note?: string }> = [];
    const decadeTotals: Record<string, { label: string; done: number; total: number }> = {
      '1990s': { label: isEn ? '1990s & earlier' : 'Anos 90 e antes', done: 0, total: 0 },
      '2000s': { label: '2000 - 2009', done: 0, total: 0 },
      '2010s': { label: '2010 - 2019', done: 0, total: 0 },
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
      ratedGames.length > 0
        ? ratedGames.reduce((acc, r) => acc + r.rating, 0) / ratedGames.length
        : null;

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
  }, [games, top100Ids, userState.entries, isEn, lang]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Personal Statistics' : 'Estatísticas Pessoais'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card stats-modal-card">
        <div className="modal-header">
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BarChart3 size={18} style={{ color: 'var(--accent)' }} />
            {isEn ? 'Personal Gaming Dashboard' : 'Painel de Estatísticas Pessoais'}
          </h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label={isEn ? 'Close' : 'Fechar'}>
            <X size={16} />
          </button>
        </div>

        <div className="personal-kpi-grid">
          <div className="personal-kpi">
            <span className="personal-kpi-label">
              <Trophy size={13} /> {isEn ? 'Beaten (Catalog)' : 'Zerados (Catálogo)'}
            </span>
            <strong>{stats.completedCount}</strong>
            <small>
              {games.length > 0 ? Math.round((stats.completedCount / games.length) * 100) : 0}%{' '}
              {isEn ? `of ${games.length}` : `de ${games.length}`}
            </small>
          </div>
          <div className="personal-kpi">
            <span className="personal-kpi-label">
              <Gamepad2 size={13} /> Top 100
            </span>
            <strong>{stats.completedTop100}%</strong>
            <small>{stats.completedTop100} / 100</small>
          </div>
          <div className="personal-kpi">
            <span className="personal-kpi-label">
              <Clock size={13} /> {isEn ? 'Hours Completed' : 'Horas Zeradas'}
            </span>
            <strong>{stats.totalHours.toLocaleString(isEn ? 'en-US' : 'pt-BR')} h</strong>
            <small>HowLongToBeat (Main)</small>
          </div>
          <div className="personal-kpi">
            <span className="personal-kpi-label">
              <Star size={13} /> {isEn ? 'Personal Avg Rating' : 'Sua Nota Média'}
            </span>
            <strong>{stats.avgRating !== null ? `${stats.avgRating.toFixed(1)}/10` : '--'}</strong>
            <small>
              {stats.ratedCount} {isEn ? 'rated games' : 'jogos avaliados'}
            </small>
          </div>
        </div>

        <div className="personal-charts-grid">
          <section className="personal-chart-box">
            <h4>{isEn ? 'Progress by Decade' : 'Progresso por Década'}</h4>
            <div className="bar-list">
              {stats.decades.map((d) => {
                const pct = d.total > 0 ? Math.round((d.done / d.total) * 100) : 0;
                return (
                  <div key={d.label} className="bar-row">
                    <div className="bar-row-head">
                      <span>{d.label}</span>
                      <strong>
                        {d.done} / {d.total} ({pct}%)
                      </strong>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill tone-blue" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="personal-chart-box">
            <h4>{isEn ? 'Top Beaten Genres' : 'Gêneros mais zerados'}</h4>
            {stats.topGenres.length === 0 ? (
              <p className="personal-empty">
                {isEn
                  ? 'Mark or sync beaten games to see your favorite genres.'
                  : 'Marque ou sincronize jogos zerados para ver seus gêneros favoritos.'}
              </p>
            ) : (
              <div className="bar-list">
                {stats.topGenres.map(([genre, count]) => {
                  const pct = Math.round((count / stats.maxGenre) * 100);
                  return (
                    <div key={genre} className="bar-row">
                      <div className="bar-row-head">
                        <span>{genre}</span>
                        <strong>{count}</strong>
                      </div>
                      <div className="bar-track">
                        <div className="bar-fill tone-green" style={{ width: `${pct}%` }} />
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
            <h4>{isEn ? 'Completed Games by Source' : 'Origem dos jogos zerados'}</h4>
            <div className="personal-source-pills">
              {stats.sources.map(([src, count]) => (
                <span key={src} className="badge badge-source">
                  {SOURCE_DISPLAY[src] || src}: <strong>{count}</strong>
                </span>
              ))}
            </div>
          </section>
        )}

        {stats.topRated.length > 0 && (
          <section className="personal-chart-box" style={{ marginTop: '12px' }}>
            <h4>{isEn ? 'Your Top Rated Games' : 'Suas maiores notas pessoais'}</h4>
            <ul className="personal-rated-list">
              {stats.topRated.map((item) => (
                <li key={item.game.id}>
                  <span className="badge badge-combined">★ {item.rating}/10</span>
                  <strong>{item.game.title}</strong>
                  {item.note && <span className="personal-rated-note">"{item.note}"</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Award, Check, LayoutGrid, List, Search, ShieldCheck, Trophy } from 'lucide-react';
import { getAchievementSupport } from '../lib/achievementsInfo';
import type { AwardItem, AwardsCatalog } from '../lib/awards';
import type { Language } from '../lib/i18n';
import { normalizeTitle } from '../lib/matching';
import type { GameStatus, UserGameEntry } from '../types/catalog';

interface AwardsViewProps {
  data: AwardsCatalog | null;
  loading: boolean;
  lang: Language;
  entries: Record<string, UserGameEntry>;
  completedTitles?: Set<string>;
  onSetStatus: (gameId: string, status: GameStatus) => void;
}

const EVENT_FILTERS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'Todas as premiações' },
  { id: 'tga', label: 'The Game Awards' },
  { id: 'bafta', label: 'BAFTA Games' },
  { id: 'dice', label: 'D.I.C.E. Awards' },
  { id: 'gdc', label: 'GDC Awards' },
  { id: 'gja', label: 'Golden Joystick' },
  { id: 'steam', label: 'Steam Awards' },
  { id: 'vga', label: 'Spike VGA / VGX' },
];

export function AwardsView({
  data,
  loading,
  entries,
  completedTitles,
  onSetStatus,
}: AwardsViewProps) {
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [onlyGoty, setOnlyGoty] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const items = data?.items ?? [];

  const years = useMemo(() => {
    const s = new Set<number>();
    for (const item of items) s.add(item.year);
    return Array.from(s).sort((a, b) => b - a);
  }, [items]);

  const isCompleted = (item: AwardItem): boolean => {
    if (item.catalogId && entries[item.catalogId]?.status === 'completed') return true;
    if (completedTitles && completedTitles.has(normalizeTitle(item.gameTitle))) return true;
    return false;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (eventFilter !== 'all' && item.eventId !== eventFilter) return false;
      if (yearFilter !== 'all' && String(item.year) !== yearFilter) return false;
      if (onlyGoty && !item.isGoty) return false;
      if (q) {
        const hay = `${item.gameTitle} ${item.eventName} ${item.category} ${item.developer} ${item.publisher} ${item.year}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, eventFilter, yearFilter, onlyGoty, search]);

  const stats = useMemo(() => {
    const uniqueGames = new Set<string>();
    const beatenGames = new Set<string>();
    const counts = new Map<string, number>();
    for (const item of items) {
      const k = normalizeTitle(item.gameTitle);
      uniqueGames.add(k);
      counts.set(item.gameTitle, (counts.get(item.gameTitle) ?? 0) + 1);
      if (isCompleted(item)) beatenGames.add(k);
    }
    const topGames = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    return {
      totalAwards: items.length,
      uniqueCount: uniqueGames.size,
      beatenCount: beatenGames.size,
      topGames,
    };
  }, [items, entries, completedTitles]);

  if (loading && !data) {
    return (
      <div className="empty-state" style={{ padding: '48px 16px', textAlign: 'center' }}>
        Carregando registro de premiações anuais...
      </div>
    );
  }

  return (
    <section className="releases-view awards-view" aria-label="Premiações Anuais de Jogos">
      <div className="releases-hero" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Trophy size={24} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <h2 style={{ margin: 0 }}>Premiações Anuais de Jogos</h2>
          <span className="badge badge-combined">{stats.totalAwards} prêmios</span>
          <span className="badge badge-meta">
            {stats.beatenCount} / {stats.uniqueCount} jogos premiados zerados
          </span>
        </div>
        <p style={{ margin: '8px 0 0', color: 'var(--muted)', maxWidth: '78ch' }}>
          Histórico consolidado dos maiores prêmios anuais da indústria (The Game Awards, BAFTA, D.I.C.E., GDC, Golden
          Joystick, Steam Awards e Spike VGA), com desenvolvedora, publicadora e suporte a conquistas.
        </p>

        {stats.topGames.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--muted)', fontWeight: 600 }}>Mais premiados:</span>
            {stats.topGames.map(([title, count]) => (
              <button
                key={title}
                type="button"
                className="badge badge-source"
                style={{ cursor: 'pointer', border: '1px solid var(--border)' }}
                onClick={() => setSearch(title)}
              >
                <Award size={12} aria-hidden="true" /> {title} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filtros */}
      <div className="releases-toolbar" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '16px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '200px' }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            className="input"
            style={{ paddingLeft: '32px', width: '100%' }}
            placeholder="Buscar jogo, estúdio, categoria ou ano..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="input"
          aria-label="Filtrar por premiação"
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
        >
          {EVENT_FILTERS.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.label}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label="Filtrar por ano"
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
        >
          <option value="all">Todos os anos</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={onlyGoty} onChange={(e) => setOnlyGoty(e.target.checked)} />
          Só Jogo do Ano (GOTY)
        </label>

        <div style={{ display: 'inline-flex', gap: '4px', marginLeft: 'auto' }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'grid' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('grid')}
            aria-label="Visualizar em grade"
          >
            <LayoutGrid size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'list' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('list')}
            aria-label="Visualizar em lista"
          >
            <List size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state" style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--muted)' }}>
          Nenhuma premiação encontrada com esses filtros.
        </div>
      ) : (
        <div className={viewMode === 'grid' ? 'awards-grid' : 'awards-list'}>
          {filtered.map((item) => {
            const done = isCompleted(item);
            const ach = getAchievementSupport({
              officialPlatforms: item.officialPlatforms,
              year: item.year,
              hasRecomp: item.hasRecomp,
            });
            return (
              <article
                key={item.id}
                className={`award-card ${item.isGoty ? 'is-goty' : ''} ${done ? 'is-completed' : ''}`}
              >
                <div className="award-card-cover">
                  {item.coverUrl ? (
                    <img src={item.coverUrl} alt={item.gameTitle} loading="lazy" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="cover-placeholder">Sem capa</div>
                  )}
                  <span className="award-year-pill">{item.year}</span>
                </div>

                <div className="award-card-body">
                  <div className="award-badges-row">
                    <span className={`badge ${item.isGoty ? 'badge-goty' : 'badge-combined'}`}>
                      <Trophy size={11} aria-hidden="true" /> {item.eventName}
                    </span>
                    <span className="badge badge-source">{item.category}</span>
                  </div>

                  <h3 className="award-game-title">{item.gameTitle}</h3>

                  <div className="award-meta-credits">
                    <span>
                      <strong>Dev:</strong> {item.developer}
                    </span>
                    <span>
                      <strong>Pub:</strong> {item.publisher}
                    </span>
                  </div>

                  <div className="award-ach-line" title={ach.detail}>
                    <ShieldCheck size={13} aria-hidden="true" />
                    <span className={`ach-pill kind-${ach.kind}`}>{ach.label}</span>
                  </div>

                  {item.catalogId && (
                    <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${done ? 'btn-success-active' : ''}`}
                        onClick={() => onSetStatus(item.catalogId!, done ? 'unplayed' : 'completed')}
                      >
                        <Check size={13} aria-hidden="true" />
                        {done ? 'Zerado' : 'Marcar como zerado'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

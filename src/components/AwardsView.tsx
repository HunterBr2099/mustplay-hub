import { useMemo, useState } from 'react';
import { Award, Check, LayoutGrid, List, Search, ShieldCheck, Star, Trophy } from 'lucide-react';
import { getAchievementSupport } from '../lib/achievementsInfo';
import { translateAwardCategory, type AwardItem, type AwardsCatalog } from '../lib/awards';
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
];

const PAGE_STEP = 40;

export function AwardsView({
  data,
  loading,
  lang,
  entries,
  completedTitles,
  onSetStatus,
}: AwardsViewProps) {
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('2026');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [onlyGoty, setOnlyGoty] = useState<boolean>(false);
  const [search, setSearch] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_STEP);

  const items = data?.items ?? [];

  const years = useMemo(() => {
    const s = new Set<number>();
    for (const item of items) s.add(item.year);
    return Array.from(s).sort((a, b) => b - a);
  }, [items]);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      if (eventFilter !== 'all' && item.eventId !== eventFilter) continue;
      if (yearFilter !== 'all' && String(item.year) !== yearFilter) continue;
      const label = translateAwardCategory(item.category, lang);
      if (!map.has(label)) map.set(label, label);
    }
    return Array.from(map.keys()).sort((a, b) => a.localeCompare(b, lang));
  }, [items, eventFilter, yearFilter, lang]);

  const isTitleCompleted = (title: string, catalogId?: string | null): boolean => {
    if (catalogId && entries[catalogId]?.status === 'completed') return true;
    if (completedTitles && completedTitles.has(normalizeTitle(title))) return true;
    return false;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (eventFilter !== 'all' && item.eventId !== eventFilter) return false;
      if (yearFilter !== 'all' && String(item.year) !== yearFilter) return false;
      if (categoryFilter !== 'all' && translateAwardCategory(item.category, lang) !== categoryFilter) return false;
      if (onlyGoty && !item.isGoty) return false;
      if (q) {
        const nomText = (item.nominees ?? []).map((n) => `${n.gameTitle} ${n.display}`).join(' ');
        const catLocalized = translateAwardCategory(item.category, lang);
        const hay = `${item.gameTitle} ${item.winner?.display ?? ''} ${nomText} ${item.eventName} ${item.category} ${catLocalized} ${item.developer} ${item.publisher} ${item.year}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, eventFilter, yearFilter, categoryFilter, onlyGoty, search]);

  const visibleItems = filtered.slice(0, visibleLimit);

  const stats = useMemo(() => {
    const uniqueWinners = new Set<string>();
    const beatenWinners = new Set<string>();
    const counts = new Map<string, number>();
    let totalNominees = 0;
    for (const item of items) {
      const k = normalizeTitle(item.gameTitle);
      uniqueWinners.add(k);
      counts.set(item.gameTitle, (counts.get(item.gameTitle) ?? 0) + 1);
      if (isTitleCompleted(item.gameTitle, item.catalogId)) beatenWinners.add(k);
      totalNominees += (item.nominees ?? []).length;
    }
    const topGames = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    return {
      totalAwards: items.length,
      totalNominees,
      uniqueCount: uniqueWinners.size,
      beatenCount: beatenWinners.size,
      topGames,
    };
  }, [items, entries, completedTitles]);

  if (loading && !data) {
    return (
      <div className="empty-state" style={{ padding: '48px 16px', textAlign: 'center' }}>
        Carregando registro completo de premiações anuais...
      </div>
    );
  }

  return (
    <section className="releases-view awards-view" aria-label="Premiações Anuais de Jogos">
      <div className="releases-hero" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <Trophy size={24} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <h2 style={{ margin: 0 }}>Premiações Anuais de Jogos</h2>
          <span className="badge badge-combined">{stats.totalAwards} categorias</span>
          <span className="badge badge-source">{stats.totalNominees} indicados</span>
          <span className="badge badge-meta">
            {stats.beatenCount} / {stats.uniqueCount} vencedores zerados
          </span>
        </div>
        <p style={{ margin: '8px 0 0', color: 'var(--muted)', maxWidth: '82ch' }}>
          Registro oficial de todas as categorias, vencedores e indicados das maiores premiações anuais (The Game Awards,
          BAFTA Games, D.I.C.E. Awards, GDC Awards, Golden Joystick e Steam Awards), atualizado até 2026.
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
                onClick={() => {
                  setYearFilter('all');
                  setEventFilter('all');
                  setCategoryFilter('all');
                  setSearch(title);
                  setVisibleLimit(PAGE_STEP);
                }}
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
            placeholder="Buscar vencedor, indicado, categoria, estúdio..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleLimit(PAGE_STEP);
            }}
          />
        </div>

        <select
          className="input"
          aria-label="Filtrar por premiação"
          value={eventFilter}
          onChange={(e) => {
            setEventFilter(e.target.value);
            setCategoryFilter('all');
            setVisibleLimit(PAGE_STEP);
          }}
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
          onChange={(e) => {
            setYearFilter(e.target.value);
            setCategoryFilter('all');
            setVisibleLimit(PAGE_STEP);
          }}
        >
          <option value="all">Todos os anos</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>

        <select
          className="input"
          aria-label="Filtrar por categoria"
          style={{ maxWidth: '240px' }}
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setVisibleLimit(PAGE_STEP);
          }}
        >
          <option value="all">Todas as categorias ({categories.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={onlyGoty}
            onChange={(e) => {
              setOnlyGoty(e.target.checked);
              if (e.target.checked) setYearFilter('all');
              setVisibleLimit(PAGE_STEP);
            }}
          />
          Só GOTY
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

      <div style={{ marginBottom: '12px', fontSize: '0.84rem', color: 'var(--muted)' }}>
        Exibindo <strong>{visibleItems.length}</strong> de <strong>{filtered.length}</strong> categorias encontradas.
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state" style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--muted)' }}>
          Nenhuma premiação encontrada com esses filtros.
        </div>
      ) : (
        <>
          <div className={viewMode === 'grid' ? 'awards-grid' : 'awards-list'}>
            {visibleItems.map((item: AwardItem) => {
              const done = isTitleCompleted(item.gameTitle, item.catalogId);
              const ach = getAchievementSupport({
                officialPlatforms: item.officialPlatforms,
                year: item.year,
                hasRecomp: item.hasRecomp,
              });
              const nominees = item.nominees ?? [];

              return (
                <article
                  key={item.id}
                  className={`award-card ${item.isGoty ? 'is-goty' : ''} ${done ? 'is-completed' : ''}`}
                >
                  <div className="award-card-cover">
                    {item.coverUrl ? (
                      <img src={item.coverUrl} alt={item.gameTitle} loading="lazy" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="cover-placeholder" style={{ fontSize: '0.72rem', textAlign: 'center', padding: '6px' }}>
                        <Trophy size={20} style={{ opacity: 0.5, marginBottom: '4px' }} />
                        <span>{item.eventName}</span>
                      </div>
                    )}
                    <span className="award-year-pill">{item.year}</span>
                  </div>

                  <div className="award-card-body">
                    <div className="award-badges-row">
                      <span className={`badge ${item.isGoty ? 'badge-goty' : 'badge-combined'}`}>
                        <Trophy size={11} aria-hidden="true" /> {item.eventName}
                      </span>
                      <span className="badge badge-source">{translateAwardCategory(item.category, lang)}</span>
                    </div>

                    <div className="award-winner-block">
                      <span className="award-winner-tag">VENCEDOR</span>
                      <h3 className="award-game-title">{item.winner?.display || item.gameTitle}</h3>
                    </div>

                    {(item.developer || item.publisher) && (
                      <div className="award-meta-credits">
                        {item.developer && (
                          <span>
                            <strong>Dev:</strong> {item.developer}
                          </span>
                        )}
                        {item.publisher && (
                          <span>
                            <strong>Pub:</strong> {item.publisher}
                          </span>
                        )}
                      </div>
                    )}

                    {item.officialPlatforms && (
                      <div className="award-ach-line" title={ach.detail}>
                        <ShieldCheck size={13} aria-hidden="true" />
                        <span className={`ach-pill kind-${ach.kind}`}>{ach.label}</span>
                      </div>
                    )}

                    {nominees.length > 0 && (
                      <div className="award-nominees-box">
                        <div className="award-nominees-label">
                          <Star size={11} aria-hidden="true" /> Indicados ({nominees.length}):
                        </div>
                        <ul className="award-nominees-list">
                          {nominees.map((nom, idx) => {
                            const nomDone = isTitleCompleted(nom.gameTitle, nom.catalogId);
                            return (
                              <li key={`${item.id}-nom-${idx}`} className={nomDone ? 'is-nom-done' : ''}>
                                <span>{nom.display || nom.gameTitle}</span>
                                {nomDone && (
                                  <span className="badge badge-meta" style={{ fontSize: '0.66rem', padding: '1px 5px' }}>
                                    <Check size={10} aria-hidden="true" /> Zerado
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {item.catalogId && (
                      <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${done ? 'btn-success-active' : ''}`}
                          onClick={() => onSetStatus(item.catalogId!, done ? 'unplayed' : 'completed')}
                        >
                          <Check size={13} aria-hidden="true" />
                          {done ? 'Zerado' : 'Marcar vencedor como zerado'}
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {visibleItems.length < filtered.length && (
            <div style={{ textAlign: 'center', marginTop: '20px' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setVisibleLimit((n) => n + PAGE_STEP)}
              >
                Mostrar mais ({filtered.length - visibleItems.length} restantes)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

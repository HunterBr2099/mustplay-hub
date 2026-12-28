import { useState } from 'react';
import { Dices, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import type { GenreId } from '../lib/genres';
import { getTranslations, type Language } from '../lib/i18n';
import type { DecadeOption, FilterState, SortByOption } from '../types/catalog';

interface FilterBarProps {
  filters: FilterState;
  genres: Array<{ id: GenreId; label: string }>;
  lang: Language;
  viewMode: 'list' | 'grid';
  onChangeViewMode: (mode: 'list' | 'grid') => void;
  onChange: (next: FilterState) => void;
  onReset: () => void;
  onPickRandom: () => void;
}

const PLATFORM_OPTIONS = [
  'PC',
  'Switch',
  'Switch 2',
  'PS5',
  'PS4',
  'PS3',
  'PS2',
  'PS1',
  'Xbox',
  'Nintendo 64',
  'GameCube',
  'Wii',
  'SNES',
  'Dreamcast',
  'DS',
  '3DS',
];

/** O controle vai até 100 h, a escala das barras da lista; no fim da escala não há limite. */
const NO_TIME_LIMIT = 100;
const MIN_TIME_LIMIT = 5;

export function FilterBar({
  filters,
  genres,
  lang,
  viewMode,
  onChangeViewMode,
  onChange,
  onReset,
  onPickRandom,
}: FilterBarProps) {
  const t = getTranslations(lang);
  const [open, setOpen] = useState(false);
  const update = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    onChange({ ...filters, [key]: value });
  };

  const activeFilterCount = [
    filters.genre !== 'all',
    filters.platform !== 'all',
    Boolean(filters.decade && filters.decade !== 'all'),
    Boolean(filters.sortBy && filters.sortBy !== 'score'),
    filters.statusFilter !== 'all',
    filters.onlyRecomp,
    Boolean(filters.onlyPtBr),
    Boolean(filters.onlyOwned),
    filters.onlyOfficialMustPlay,
    filters.topLimit === 'all',
  ].filter(Boolean).length;

  const toggles: Array<{ label: string; checked: boolean; set: (checked: boolean) => void }> = [
    { label: t.hideCompleted, checked: filters.hideCompleted, set: (v) => update('hideCompleted', v) },
    { label: t.hideHidden, checked: filters.hideHidden, set: (v) => update('hideHidden', v) },
    { label: t.onlyOwned, checked: Boolean(filters.onlyOwned), set: (v) => update('onlyOwned', v) },
    { label: t.onlyPtBr, checked: Boolean(filters.onlyPtBr), set: (v) => update('onlyPtBr', v) },
    { label: t.onlyRecomp, checked: filters.onlyRecomp, set: (v) => update('onlyRecomp', v) },
    { label: t.officialMustPlay, checked: filters.onlyOfficialMustPlay, set: (v) => update('onlyOfficialMustPlay', v) },
    { label: t.showBeyondTop100, checked: filters.topLimit === 'all', set: (v) => update('topLimit', v ? 'all' : 100) },
  ];

  return (
    <section className="filters" aria-label={t.filtersLabel}>
      <div className="filters-top">
        <p className="filters-time display">
          {filters.maxHours === null ? t.anyDuration : t.upToHours(filters.maxHours)}
        </p>
        <button type="button" className="btn" onClick={onPickRandom}>
          <Dices size={16} aria-hidden="true" /> {t.randomPick}
        </button>
        <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <SlidersHorizontal size={16} aria-hidden="true" /> {t.filters}
          {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
        <div className="segmented" role="group" aria-label={t.viewModeLabel}>
          <button type="button" aria-pressed={viewMode === 'list'} onClick={() => onChangeViewMode('list')}>
            {t.viewList}
          </button>
          <button type="button" aria-pressed={viewMode === 'grid'} onClick={() => onChangeViewMode('grid')}>
            {t.viewCovers}
          </button>
        </div>
      </div>

      <div className={`time-range ${viewMode === 'list' ? 'is-aligned' : ''}`}>
        <input
          type="range"
          min={0}
          max={NO_TIME_LIMIT}
          value={Math.min(filters.maxHours ?? NO_TIME_LIMIT, NO_TIME_LIMIT)}
          aria-label={t.timeRangeLabel}
          title={t.timeLineHint}
          aria-valuetext={filters.maxHours === null ? t.anyDuration : t.upToHours(filters.maxHours)}
          onChange={(e) => {
            const hours = Number(e.target.value);
            update('maxHours', hours >= NO_TIME_LIMIT ? null : Math.max(MIN_TIME_LIMIT, hours));
          }}
        />
      </div>

      <label className="search-field">
        <Search size={18} aria-hidden="true" />
        <span className="visually-hidden">{t.searchPlaceholder}</span>
        <input
          type="search"
          placeholder={t.searchPlaceholder}
          value={filters.search}
          onChange={(e) => update('search', e.target.value)}
        />
      </label>

      {open && (
        <div className="filters-more">
          <div className="filter-row">
            <select
              className="select"
              value={filters.genre}
              onChange={(e) => update('genre', e.target.value)}
              aria-label={t.allGenres}
            >
              <option value="all">{t.allGenres}</option>
              {genres.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={filters.platform}
              onChange={(e) => update('platform', e.target.value)}
              aria-label={t.allPlatforms}
            >
              <option value="all">{t.allPlatforms}</option>
              {PLATFORM_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={filters.decade ?? 'all'}
              onChange={(e) => update('decade', e.target.value as DecadeOption)}
              aria-label={lang === 'en' ? 'Decade' : 'Década'}
            >
              <option value="all">{lang === 'en' ? 'All decades' : 'Todas as décadas'}</option>
              <option value="1990s">{lang === 'en' ? '1990s & earlier' : 'Anos 90 e antes'}</option>
              <option value="2000s">{lang === 'en' ? '2000s (2000–2009)' : 'Anos 2000 (2000–2009)'}</option>
              <option value="2010s">{lang === 'en' ? '2010s (2010–2019)' : 'Anos 2010 (2010–2019)'}</option>
              <option value="2020s">{lang === 'en' ? '2020s (2020+)' : 'Anos 2020 (2020+)'}</option>
            </select>

            <select
              className="select"
              value={filters.sortBy ?? 'score'}
              onChange={(e) => update('sortBy', e.target.value as SortByOption)}
              aria-label={lang === 'en' ? 'Sort order' : 'Ordenação'}
            >
              <option value="score">{lang === 'en' ? 'Sort: Highest score' : 'Ordem: Maior nota'}</option>
              <option value="most_reviewed">{lang === 'en' ? 'Sort: Most reviewed' : 'Ordem: Mais avaliados'}</option>
              <option value="shortest">{lang === 'en' ? 'Sort: Shortest first (HLTB)' : 'Ordem: Mais curto (HLTB)'}</option>
              <option value="newest">{lang === 'en' ? 'Sort: Newest first' : 'Ordem: Mais novo'}</option>
              <option value="oldest">{lang === 'en' ? 'Sort: Chronological (oldest)' : 'Ordem: Cronológica (antigos)'}</option>
            </select>

            <select
              className="select"
              value={filters.statusFilter}
              onChange={(e) => update('statusFilter', e.target.value as FilterState['statusFilter'])}
              aria-label={t.anyStatus}
            >
              <option value="all">{t.anyStatus}</option>
              <option value="unplayed">{t.unplayed}</option>
              <option value="playing">{t.playing}</option>
              <option value="completed">{t.completed}</option>
              <option value="hidden">{t.hidden}</option>
              <option value="completed_or_hidden">
                {lang === 'en' ? 'Completed & hidden only' : 'Só zerados e ignorados'}
              </option>
            </select>
          </div>

          <div className="toggle-group">
            {toggles.map((item) => (
              <label key={item.label} className="toggle-chip">
                <input type="checkbox" checked={item.checked} onChange={(e) => item.set(e.target.checked)} />
                {item.label}
              </label>
            ))}
            <button type="button" className="btn btn-sm" onClick={onReset}>
              <RotateCcw size={14} aria-hidden="true" /> {t.clearFilters}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

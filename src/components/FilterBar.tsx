import { useState } from 'react';
import { Dices, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import type { GenreId } from '../lib/genres';
import { getTranslations, type Language } from '../lib/i18n';
import { MOTION, useExitPresence } from '../lib/motion';
import type { DecadeOption, FilterState, SortByOption } from '../types/catalog';
import { ViewModeToggle } from './ViewModeToggle';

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
  'Switch 2',
  'Switch',
  'PS5',
  'PS4',
  'PS3',
  'PS2',
  'PS1',
  'PS Vita',
  'PSP',
  'Xbox Series X|S',
  'Xbox One',
  'Xbox 360',
  'Xbox',
  'Nintendo 64',
  'GameCube',
  'Wii',
  'SNES',
  'Dreamcast',
  'GBA',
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
  const { mounted: moreMounted, state: moreState } = useExitPresence(open, MOTION.accordion);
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
        <button
          type="button"
          className={`btn ${open ? 'is-open' : ''}`}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" /> {t.filters}
          {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
        <ViewModeToggle value={viewMode} lang={lang} onChange={onChangeViewMode} />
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

      {moreMounted && (
        <div className="accordion-collapse" data-state={moreState}>
          <div className="accordion-collapse-inner">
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
                  aria-label={t.decadeLabels.aria}
                >
                  <option value="all">{t.decadeLabels.all}</option>
                  <option value="1990s">{t.decadeLabels.d1990s}</option>
                  <option value="2000s">{t.decadeLabels.d2000s}</option>
                  <option value="2010s">{t.decadeLabels.d2010s}</option>
                  <option value="2020s">{t.decadeLabels.d2020s}</option>
                </select>

                <select
                  className="select"
                  value={filters.sortBy ?? 'score'}
                  onChange={(e) => update('sortBy', e.target.value as SortByOption)}
                  aria-label={t.sortLabels.aria}
                >
                  <option value="score">{t.sortLabels.score}</option>
                  <option value="most_reviewed">{t.sortLabels.mostReviewed}</option>
                  <option value="shortest">{t.sortLabels.shortest}</option>
                  <option value="newest">{t.sortLabels.newest}</option>
                  <option value="oldest">{t.sortLabels.oldest}</option>
                </select>

                <select
                  className="select"
                  value={filters.statusFilter}
                  onChange={(e) => {
                    const nextStatus = e.target.value as FilterState['statusFilter'];
                    if (nextStatus === 'all') {
                      onChange({ ...filters, statusFilter: nextStatus, hideCompleted: false, hideHidden: false });
                    } else {
                      update('statusFilter', nextStatus);
                    }
                  }}
                  aria-label={t.anyStatus}
                >
                  <option value="all">{t.anyStatus}</option>
                  <option value="unplayed">{t.unplayed}</option>
                  <option value="playing">{t.playing}</option>
                  <option value="completed">{t.completed}</option>
                  <option value="hidden">{t.hidden}</option>
                  <option value="completed_or_hidden">{t.statusCompletedOrHidden}</option>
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
          </div>
        </div>
      )}
    </section>
  );
}

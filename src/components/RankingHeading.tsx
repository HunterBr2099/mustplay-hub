import { getTranslations, type Language } from '../lib/i18n';
import type { RankingMode } from '../types/catalog';

interface RankingHeadingProps {
  mode: RankingMode;
  completedCount: number;
  completedHours: number;
  lang: Language;
  onChangeMode: (mode: RankingMode) => void;
}

/** O título da página é o próprio seletor de ranking. */
export function RankingHeading({ mode, completedCount, completedHours, lang, onChangeMode }: RankingHeadingProps) {
  const t = getTranslations(lang);
  const modes: Array<{ id: RankingMode; label: string; hint: string }> = [
    { id: 'combined', label: t.scoreAverage, hint: t.rankCombinedDesc },
    { id: 'critics', label: t.scoreCritics, hint: t.rankCriticsDesc },
    { id: 'users', label: t.scoreUsers, hint: t.rankUsersDesc },
  ];

  return (
    <div className="ranking-heading">
      <h2 className="mode-switch">
        {modes.map((item) => (
          <button
            key={item.id}
            type="button"
            className="display"
            aria-pressed={mode === item.id}
            title={item.hint}
            onClick={() => onChangeMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </h2>
      {completedCount > 0 && (
        <p className="ranking-progress">
          <strong>{completedCount}</strong> {t.progressBeaten(completedCount)},{' '}
          <strong>{Math.round(completedHours).toLocaleString(lang)} h</strong> {t.progressHours}
        </p>
      )}
    </div>
  );
}

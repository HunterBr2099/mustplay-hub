import { LayoutGrid, LayoutList } from 'lucide-react';
import { getTranslations, type Language } from '../lib/i18n';

interface ViewModeToggleProps {
  value: 'list' | 'grid';
  lang: Language;
  onChange: (mode: 'list' | 'grid') => void;
}

export function ViewModeToggle({ value, lang, onChange }: ViewModeToggleProps) {
  const t = getTranslations(lang);
  return (
    <div className="segmented" role="group" aria-label={t.viewModeLabel}>
      <button type="button" aria-pressed={value === 'list'} onClick={() => onChange('list')}>
        <LayoutList size={15} aria-hidden="true" />
        <span>{t.viewList}</span>
      </button>
      <button type="button" aria-pressed={value === 'grid'} onClick={() => onChange('grid')}>
        <LayoutGrid size={15} aria-hidden="true" />
        <span>{t.viewCovers}</span>
      </button>
    </div>
  );
}

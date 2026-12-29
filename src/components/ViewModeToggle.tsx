import { useRef } from 'react';
import { LayoutGrid, LayoutList } from 'lucide-react';
import { getTranslations, type Language } from '../lib/i18n';
import { useSlidingIndicator } from '../lib/motion';

interface ViewModeToggleProps {
  value: 'list' | 'grid';
  lang: Language;
  onChange: (mode: 'list' | 'grid') => void;
}

export function ViewModeToggle({ value, lang, onChange }: ViewModeToggleProps) {
  const t = getTranslations(lang);
  const groupRef = useRef<HTMLDivElement | null>(null);
  const indicator = useSlidingIndicator(groupRef, "[aria-pressed='true']", [value, lang]);

  return (
    <div
      ref={groupRef}
      className={`segmented ${indicator.visible ? 'has-indicator' : ''}`}
      role="group"
      aria-label={t.viewModeLabel}
    >
      {indicator.visible && (
        <span
          className="segmented-indicator"
          data-animated={indicator.animated}
          style={{
            transform: `translate3d(${indicator.x}px, ${indicator.y}px, 0)`,
            width: `${indicator.width}px`,
            height: `${indicator.height}px`,
          }}
          aria-hidden="true"
        />
      )}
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

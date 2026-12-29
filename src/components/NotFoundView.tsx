import { ArrowLeft } from 'lucide-react';
import { getTranslations, type Language } from '../lib/i18n';

interface NotFoundViewProps {
  path: string;
  lang: Language;
  onGoHome: () => void;
}

export function NotFoundView({ path, lang, onGoHome }: NotFoundViewProps) {
  const t = getTranslations(lang);
  return (
    <section className="not-found-view" aria-labelledby="not-found-heading">
      <p className="not-found-code display" aria-hidden="true">
        404
      </p>
      <h2 id="not-found-heading" className="section-title display">
        {t.notFoundTitle}
      </h2>
      <p className="section-intro">{t.notFoundDesc(path)}</p>
      <div className="empty-note-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={onGoHome}>
          <ArrowLeft size={16} aria-hidden="true" />
          {t.notFoundBack}
        </button>
      </div>
    </section>
  );
}

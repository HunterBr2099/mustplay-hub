import { useState } from 'react';
import { MessageSquarePlus, Send, X } from 'lucide-react';
import { getTranslations, translateApiError, type Language } from '../lib/i18n';
import { Modal } from './Modal';

interface FeedbackModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
}

export function FeedbackModal({ open, lang, onClose }: FeedbackModalProps) {
  const t = getTranslations(lang);
  const f = t.feedbackModal;
  const [categoryIndex, setCategoryIndex] = useState(0);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const selectedCategory = f.categories[categoryIndex] ?? f.categories[0];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 5) {
      setStatus({ kind: 'error', text: f.tooShort });
      return;
    }

    setSending(true);
    setStatus(null);
    try {
      const resp = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: selectedCategory,
          message: message.trim(),
          contact: contact.trim(),
          pageUrl: window.location.href,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string; note?: string };
      if (!resp.ok || !data.ok) {
        setStatus({ kind: 'error', text: translateApiError(data.error, lang) || f.sendError });
        return;
      }

      try {
        const prev = JSON.parse(localStorage.getItem('mustplay_feedback_history') || '[]') as unknown[];
        prev.unshift({ category: selectedCategory, message: message.trim(), sentAt: new Date().toISOString() });
        localStorage.setItem('mustplay_feedback_history', JSON.stringify(prev.slice(0, 20)));
      } catch {
        // Ignora erro de storage
      }

      setMessage('');
      setStatus({
        kind: 'success',
        text: data.note && lang === 'pt-BR' ? data.note : f.sentOk,
      });
    } catch {
      setStatus({ kind: 'error', text: f.connError });
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="feedback-modal-title"
      cardStyle={{ width: 'min(540px, 100%)' }}
      closeOnBackdrop={message.trim().length === 0}
    >
      <div className="modal-header">
        <h3 id="feedback-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <MessageSquarePlus size={18} aria-hidden="true" />
          {f.title}
        </h3>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label={t.close}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <p style={{ margin: '0 0 14px', color: 'var(--muted)' }}>
        {f.introBefore}
        <a href="https://github.com/HunterBr2099/mustplay-hub/issues" target="_blank" rel="noreferrer">
          {f.introLink}
        </a>
        .
      </p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <label htmlFor="feedback-category" style={{ fontWeight: 600 }}>
          {f.subject}
          <select
            id="feedback-category"
            className="select"
            style={{ marginTop: '4px' }}
            value={String(categoryIndex)}
            onChange={(e) => setCategoryIndex(Number(e.target.value))}
          >
            {f.categories.map((cat, idx) => (
              <option key={cat} value={String(idx)}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <label htmlFor="feedback-message" style={{ fontWeight: 600 }}>
          {f.message}
          <textarea
            id="feedback-message"
            className="textarea"
            style={{ marginTop: '4px' }}
            rows={4}
            placeholder={f.messagePlaceholder}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
          />
        </label>

        <label htmlFor="feedback-contact" style={{ fontWeight: 600 }}>
          {f.contact}
          <input
            id="feedback-contact"
            type="text"
            className="input"
            style={{ marginTop: '4px' }}
            placeholder={f.contactPlaceholder}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
          <button type="button" className="btn" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="btn btn-primary" disabled={sending}>
            <Send size={15} aria-hidden="true" />
            {sending ? f.sending : f.send}
          </button>
        </div>
      </form>

      {status && (
        <div className={`alert-box alert-${status.kind}`} role="status">
          {status.text}
        </div>
      )}
    </Modal>
  );
}

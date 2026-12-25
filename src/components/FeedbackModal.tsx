import { useState } from 'react';
import { MessageSquarePlus, Send, X } from 'lucide-react';

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORIES = [
  'Sugestão de recurso',
  'Reportar bug',
  'Jogo faltando ou nota desatualizada',
  'Trailer quebrado ou novo Recomp/Decomp',
  'Outro',
];

export function FeedbackModal({ open, onClose }: FeedbackModalProps) {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 5) {
      setStatus({ kind: 'error', text: 'Escreva pelo menos 5 caracteres na mensagem.' });
      return;
    }

    setSending(true);
    setStatus(null);
    try {
      const resp = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          message: message.trim(),
          contact: contact.trim(),
          pageUrl: window.location.href,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string; note?: string };
      if (!resp.ok || !data.ok) {
        setStatus({ kind: 'error', text: data.error || 'Não foi possível enviar seu feedback.' });
        return;
      }

      // Salva cópia local para o usuário ter registro
      try {
        const prev = JSON.parse(localStorage.getItem('mustplay_feedback_history') || '[]') as unknown[];
        prev.unshift({ category, message: message.trim(), sentAt: new Date().toISOString() });
        localStorage.setItem('mustplay_feedback_history', JSON.stringify(prev.slice(0, 20)));
      } catch {
        // Ignora erro de storage
      }

      setMessage('');
      setStatus({
        kind: 'success',
        text: data.note || 'Feedback enviado com sucesso! Obrigado por ajudar a melhorar o Must-Play Hub.',
      });
    } catch {
      setStatus({ kind: 'error', text: 'Erro de conexão ao enviar o feedback.' });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title">
      <div className="modal-card" style={{ width: 'min(540px, 100%)' }}>
        <div className="modal-header">
          <h3 id="feedback-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MessageSquarePlus size={18} />
            Enviar Feedback
          </h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0 0 14px', color: 'var(--muted)', fontSize: '0.88rem' }}>
          Achou algum bug, trailer fora do ar, jogo faltando ou tem uma ideia para melhorar o site? Manda aqui:
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
            Assunto
            <select
              className="select"
              style={{ marginTop: '4px' }}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
            Mensagem
            <textarea
              className="textarea"
              style={{ marginTop: '4px' }}
              rows={4}
              placeholder="Conte o que você achou ou o que podemos melhorar..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
            />
          </label>

          <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
            Seu Discord ou e-mail (opcional)
            <input
              type="text"
              className="input"
              style={{ marginTop: '4px' }}
              placeholder="Ex.: @seu_usuario no Discord"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={sending}>
              <Send size={15} />
              {sending ? 'Enviando...' : 'Enviar feedback'}
            </button>
          </div>
        </form>

        {status && <div className={`alert-box alert-${status.kind}`}>{status.text}</div>}
      </div>
    </div>
  );
}

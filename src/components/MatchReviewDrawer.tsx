import { Check, X } from 'lucide-react';
import type { SyncMatchCandidate, SyncMatchReport } from '../types/catalog';

interface MatchReviewDrawerProps {
  report: SyncMatchReport | null;
  onApprove: (candidate: SyncMatchCandidate) => void;
  onDismiss: (gameId: string) => void;
  onClose: () => void;
}

export function MatchReviewDrawer({ report, onApprove, onDismiss, onClose }: MatchReviewDrawerProps) {
  if (!report) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Resumo da sincronização">
      <div className="modal-card">
        <div className="modal-header">
          <h3>Resumo da sincronização ({(report.sources ?? [report.source]).join(' + ').toUpperCase()})</h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <div className="alert-box alert-success" style={{ marginTop: 0 }}>
          Recebemos <strong>{report.totalImported}</strong> títulos.{' '}
          <strong>{report.autoMatched.length}</strong> jogos do catálogo foram marcados automaticamente como zerados!
        </div>

        {report.needsReview.length > 0 && (
          <div style={{ marginTop: '14px' }}>
            <h4 style={{ margin: '0 0 8px' }}>Confirmar correspondências parciais ({report.needsReview.length})</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {report.needsReview.map((cand) => (
                <div
                  key={`${cand.externalTitle}-${cand.gameId}`}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    {cand.gameCoverUrl && (
                      <img
                        src={cand.gameCoverUrl}
                        alt={cand.gameTitle}
                        referrerPolicy="no-referrer"
                        style={{
                          width: '40px',
                          height: '54px',
                          objectFit: 'cover',
                          borderRadius: '6px',
                          border: '1px solid var(--border)',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <div style={{ fontSize: '0.88rem', minWidth: 0 }}>
                      <div>
                        <strong>{cand.externalTitle}</strong> →{' '}
                        <strong style={{ color: 'var(--accent)' }}>
                          {cand.gameTitle}
                          {cand.gameYear ? ` (${cand.gameYear})` : ''}
                        </strong>
                      </div>
                      <small style={{ color: 'var(--muted)', display: 'block', marginTop: '2px' }}>
                        {cand.gamePlatforms ? `${cand.gamePlatforms} · ` : ''}
                        Confiança: {Math.round(cand.confidence * 100)}%
                      </small>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" className="btn btn-sm btn-success-active" onClick={() => onApprove(cand)}>
                      <Check size={14} />
                      Confirmar
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => onDismiss(cand.gameId)}>
                      Ignorar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}

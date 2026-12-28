import { Check, X } from 'lucide-react';
import type { SyncMatchCandidate, SyncMatchReport } from '../types/catalog';

interface MatchReviewDrawerProps {
  report: SyncMatchReport | null;
  onApprove: (candidate: SyncMatchCandidate) => void;
  onApproveAll: () => void;
  onDismiss: (gameId: string) => void;
  onClose: () => void;
}

export function MatchReviewDrawer({ report, onApprove, onApproveAll, onDismiss, onClose }: MatchReviewDrawerProps) {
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
          <strong>{report.autoMatched.length}</strong>{' '}
          {report.autoMatched.length === 1 ? 'jogo foi marcado' : 'jogos foram marcados'} automaticamente como{' '}
          {report.autoMatched.length === 1 ? 'zerado' : 'zerados'}.
          {report.ownedCount ? (
            <>
              {' '}
              Do ranking, <strong>{report.ownedCount}</strong> {report.ownedCount === 1 ? 'está' : 'estão'} na sua Steam,
              com a etiqueta "Já tenho".
            </>
          ) : null}
        </div>
        {report.demotedCount ? (
          <div className="alert-box">
            {report.demotedCount === 1
              ? 'Um jogo tinha sido marcado como zerado só pelo tempo de jogo e voltou'
              : `${report.demotedCount} jogos tinham sido marcados como zerados só pelo tempo de jogo e voltaram`}{' '}
            para "Já tenho". Confirme os que você realmente terminou.
          </div>
        ) : null}

        {report.needsReview.length > 0 && (
          <div style={{ marginTop: '14px' }}>
            <div
              style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px' }}
            >
              <h4 style={{ margin: 0 }}>Você zerou estes? ({report.needsReview.length})</h4>
              {report.needsReview.length > 1 && (
                <button type="button" className="btn btn-sm" onClick={onApproveAll}>
                  <Check size={14} />
                  Confirmar todos
                </button>
              )}
            </div>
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
                          border: '1px solid var(--border)',
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div>
                        <strong>{cand.externalTitle}</strong> →{' '}
                        <strong style={{ color: 'var(--accent)' }}>
                          {cand.gameTitle}
                          {cand.gameYear ? ` (${cand.gameYear})` : ''}
                        </strong>
                      </div>
                      <small style={{ color: 'var(--muted)', display: 'block', marginTop: '2px' }}>
                        {cand.gamePlatforms ? `${cand.gamePlatforms} · ` : ''}
                        {cand.playedHours !== undefined && cand.mainHours !== undefined
                          ? `Você jogou ${Math.round(cand.playedHours)} h; a história leva ${Math.round(cand.mainHours)} h`
                          : `Confiança: ${Math.round(cand.confidence * 100)}%`}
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

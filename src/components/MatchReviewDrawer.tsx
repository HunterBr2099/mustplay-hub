import { Check, X } from 'lucide-react';
import { getTranslations, type Language } from '../lib/i18n';
import type { SyncMatchCandidate, SyncMatchReport } from '../types/catalog';
import { Modal } from './Modal';

interface MatchReviewDrawerProps {
  report: SyncMatchReport | null;
  lang: Language;
  onApprove: (candidate: SyncMatchCandidate) => void;
  onApproveAll: () => void;
  onDismiss: (gameId: string) => void;
  onClose: () => void;
}

export function MatchReviewDrawer({
  report,
  lang,
  onApprove,
  onApproveAll,
  onDismiss,
  onClose,
}: MatchReviewDrawerProps) {
  const t = getTranslations(lang);
  const r = t.sync.review;

  if (!report) return null;

  const sourcesText = (report.sources ?? [report.source]).join(' + ').toUpperCase();

  return (
    <Modal open={Boolean(report)} onClose={onClose} labelledBy="sync-review-title">
      <div className="modal-header">
        <h3 id="sync-review-title">{r.title(sourcesText)}</h3>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label={t.close}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="alert-box alert-success" style={{ marginTop: 0 }}>
        {r.received(report.totalImported, report.autoMatched.length)}
        {report.ownedCount ? r.ownedNote(report.ownedCount) : null}
      </div>
      {report.demotedCount ? <div className="alert-box">{r.demotedNote(report.demotedCount)}</div> : null}

      {report.needsReview.length > 0 && (
        <div style={{ marginTop: '14px' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              marginBottom: '10px',
            }}
          >
            <h4 style={{ margin: 0 }}>{r.askTitle(report.needsReview.length)}</h4>
            {report.needsReview.length > 1 && (
              <button type="button" className="btn btn-sm" onClick={onApproveAll}>
                <Check size={14} aria-hidden="true" />
                {r.confirmAll}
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
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: '1 1 200px' }}>
                  {cand.gameCoverUrl && (
                    <img
                      src={cand.gameCoverUrl}
                      alt=""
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
                        ? r.playedVsMain(Math.round(cand.playedHours), Math.round(cand.mainHours))
                        : r.confidence(Math.round(cand.confidence * 100))}
                    </small>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" className="btn btn-sm btn-success-active" onClick={() => onApprove(cand)}>
                    <Check size={14} aria-hidden="true" />
                    {r.confirm}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onDismiss(cand.gameId)}>
                    {r.ignore}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {r.done}
        </button>
      </div>
    </Modal>
  );
}

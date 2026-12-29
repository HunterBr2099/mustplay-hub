import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, ImageDown, X } from 'lucide-react';
import { getTranslations } from '../lib/i18n';
import { downloadDataUrlPng, renderProgressCardDataUrl, type ShareCardStats } from '../lib/shareCard';
import { Modal } from './Modal';

interface ShareCardModalProps {
  open: boolean;
  stats: Omit<ShareCardStats, 'playerName'>;
  defaultName: string;
  onClose: () => void;
}

export function ShareCardModal({ open, stats, defaultName, onClose }: ShareCardModalProps) {
  const [playerName, setPlayerName] = useState(defaultName);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);
  const t = getTranslations(stats.lang);
  const s = t.shareCard;

  useEffect(() => {
    if (defaultName && !playerName) {
      setPlayerName(defaultName);
    }
  }, [defaultName, playerName]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void renderProgressCardDataUrl({ ...stats, playerName }).then((url) => {
      if (active) setPreviewUrl(url);
    });
    return () => {
      active = false;
    };
  }, [open, stats, playerName]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  async function handleCopyImage() {
    if (!previewUrl) return;
    try {
      const resp = await fetch(previewUrl);
      const blob = await resp.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 2500);
    } catch {
      downloadDataUrlPng(previewUrl);
    }
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="share-card-title" cardClassName="modal-card share-card-modal">
      <div className="modal-header">
        <h3 id="share-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ImageDown size={18} aria-hidden="true" />
          {s.title}
        </h3>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label={t.close}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
        <label htmlFor="share-card-player-name" style={{ color: 'var(--muted)', fontWeight: 600 }}>
          {s.nameLabel}
        </label>
        <input
          id="share-card-player-name"
          type="text"
          className="input"
          style={{ flex: 1, minWidth: '180px' }}
          placeholder={s.namePlaceholder}
          maxLength={28}
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
        />
      </div>

      {previewUrl && (
        <div className="share-preview-frame">
          <img src={previewUrl} alt={s.previewAlt} />
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
        <button type="button" className="btn" onClick={() => void handleCopyImage()} disabled={!previewUrl}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          {copied ? s.imageCopied : s.copyImage}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => previewUrl && downloadDataUrlPng(previewUrl)}
          disabled={!previewUrl}
        >
          <Download size={15} aria-hidden="true" />
          {s.downloadPng}
        </button>
      </div>
    </Modal>
  );
}

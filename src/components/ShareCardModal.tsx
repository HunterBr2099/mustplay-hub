import { useEffect, useState } from 'react';
import { Check, Copy, Download, ImageDown, X } from 'lucide-react';
import { downloadDataUrlPng, renderProgressCardDataUrl, type ShareCardStats } from '../lib/shareCard';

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
  const isEn = stats.lang === 'en';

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

  if (!open) return null;

  async function handleCopyImage() {
    if (!previewUrl) return;
    try {
      const resp = await fetch(previewUrl);
      const blob = await resp.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback: apenas baixa se o navegador bloquear clipboard de imagem
      downloadDataUrlPng(previewUrl);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card share-card-modal">
        <div className="modal-header">
          <h3 id="share-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ImageDown size={18} />
            {isEn ? 'Shareable Progress Card (PNG)' : 'Prévia do Cartão de Progresso (PNG)'}
          </h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label={isEn ? 'Close' : 'Fechar'}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
          <label style={{ color: 'var(--muted)', fontWeight: 600 }}>
            {isEn ? 'Your name / nickname (optional):' : 'Seu nome / apelido no cartão (opcional):'}
          </label>
          <input
            type="text"
            className="input"
            style={{ flex: 1, minWidth: '180px' }}
            placeholder={isEn ? 'e.g. Hunter' : 'Ex.: Hunter'}
            maxLength={28}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
          />
        </div>

        {previewUrl && (
          <div className="share-preview-frame">
            <img src={previewUrl} alt={isEn ? 'Progress card preview' : 'Prévia do cartão de progresso'} />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px', flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={() => void handleCopyImage()} disabled={!previewUrl}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied
              ? isEn
                ? 'Image copied!'
                : 'Imagem copiada!'
              : isEn
                ? 'Copy image'
                : 'Copiar imagem'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => previewUrl && downloadDataUrlPng(previewUrl)}
            disabled={!previewUrl}
          >
            <Download size={15} />
            {isEn ? 'Download PNG' : 'Baixar PNG'}
          </button>
        </div>
      </div>
    </div>
  );
}

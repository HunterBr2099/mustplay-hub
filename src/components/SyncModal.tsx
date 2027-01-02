import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Puzzle,
  RefreshCw,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { buildUniversalSyncBookmarklet } from '../lib/bookmarklet';
import { getTranslations, translateApiError, type Language } from '../lib/i18n';
import { useSlidingIndicator } from '../lib/motion';
import { exportUserStateJson, parseImportedBackup } from '../lib/storage';
import type { SteamLibraryPayload } from '../lib/steamLibrary';
import type { BackupExtras, ImportedBackup, SyncSource, UserState } from '../types/catalog';
import { Modal } from './Modal';

const MIN_EXTENSION_VERSION = '0.1.6';

interface SyncModalProps {
  open: boolean;
  lang: Language;
  showBookmarklet?: boolean;
  userState: UserState;
  backupExtras: BackupExtras;
  onClose: () => void;
  onImportTitles: (titles: string[], source: SyncSource) => void;
  /** Devolve quantos jogos do ranking estão na biblioteca. */
  onImportSteam: (payload: SteamLibraryPayload) => number;
  onSaveProfile: (platform: keyof UserState['profiles'], value: string) => void;
  onRestoreBackup: (backup: ImportedBackup) => void;
}

type SyncTab = 'connections' | 'ygp' | 'recomp' | 'backup';

const YGP_BRIDGED_PLATFORMS = [
  'PlayStation (PSN)',
  'Nintendo Switch',
  'GOG',
  'Epic Games',
  'Battle.net',
  'Ubisoft',
  'EA',
  'Google Play Games',
  'Game Center',
  'RPCS3 (via YGP Launcher)',
];

interface SyncApiResponse {
  ok?: boolean;
  titles?: string[];
  owned?: SteamLibraryPayload['owned'];
  beaten?: string[];
  total?: number;
  error?: string;
  profile?: {
    username: string;
    name: string;
    image?: string | null;
  };
}

interface SyncStatusResponse {
  steam: boolean;
  retroachievements: boolean;
  xbox: boolean;
  psn: boolean;
  recompachievements: boolean;
}

export function SyncModal({
  open,
  lang,
  showBookmarklet = true,
  userState,
  backupExtras,
  onClose,
  onImportTitles,
  onImportSteam,
  onSaveProfile,
  onRestoreBackup,
}: SyncModalProps) {
  const t = getTranslations(lang);
  const s = t.sync;
  const [tab, setTab] = useState<SyncTab>('connections');
  const [ygpLink, setYgpLink] = useState(userState.profiles.ygp ?? '');
  const [exophaseLink, setExophaseLink] = useState(userState.profiles.exophase ?? '');
  const [recompUser, setRecompUser] = useState(userState.profiles.recompachievements ?? '');
  const [steamProfile, setSteamProfile] = useState(userState.profiles.steam ?? '');
  const [gogUser, setGogUser] = useState(userState.profiles.gog ?? '');
  const [raUser, setRaUser] = useState(userState.profiles.retroachievements ?? '');
  const [xboxUser, setXboxUser] = useState(userState.profiles.xbox ?? '');
  const [pastedText, setPastedText] = useState('');
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [extReady, setExtReady] = useState(false);
  const [apiStatus, setApiStatus] = useState<SyncStatusResponse | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [bookmarkletFallback, setBookmarkletFallback] = useState(false);
  const [tabsEl, setTabsEl] = useState<HTMLDivElement | null>(null);
  const tabsIndicator = useSlidingIndicator(tabsEl, "[aria-selected='true']", [tab, lang, open]);
  const [syncResults, setSyncResults] = useState<
    Array<{ label: string; ok: boolean; count: number; owned?: boolean; error?: string }> | null
  >(null);

  const bookmarkletHref =
    typeof window !== 'undefined' ? buildUniversalSyncBookmarklet(window.location.origin, lang) : '#';

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== window || !event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'MUSTPLAY_EXT_READY') {
        setExtReady(true);
      }
    }
    window.addEventListener('message', onMessage);
    window.postMessage({ type: 'MUSTPLAY_EXT_PING' }, '*');
    if (open) {
      fetch('/api/sync/status', { cache: 'no-store' })
        .then((r) => (r.ok ? (r.json() as Promise<SyncStatusResponse>) : null))
        .then((data) => {
          if (data) setApiStatus(data);
        })
        .catch(() => {
          // Ignora falha silenciosa de status
        });
    }
    return () => window.removeEventListener('message', onMessage);
  }, [open]);

  function importResponse(data: SyncApiResponse, source: SyncSource): { count: number; owned?: boolean } {
    if (source === 'steam') {
      return { count: onImportSteam({ owned: data.owned ?? [], beaten: data.beaten ?? [] }), owned: true };
    }
    const titles = data.titles ?? [];
    if (titles.length > 0) onImportTitles(titles, source);
    return { count: titles.length };
  }

  async function runServerSync(key: string, endpoint: string, source: SyncSource) {
    setLoadingKey(key);
    setFeedback(null);
    setSyncResults(null);
    const labelMap: Record<string, string> = {
      ygp: 'YGP',
      steam: 'Steam',
      gog: 'GOG',
      ra: 'RetroAchievements',
      recomp: 'RecompLauncher',
      xbox: 'Xbox',
    };
    const label = labelMap[key] || source.toUpperCase();
    try {
      const resp = await fetch(endpoint);
      const data = (await resp.json()) as SyncApiResponse;
      if (!resp.ok) {
        setSyncResults([{ label, ok: false, count: 0, error: translateApiError(data.error, lang) }]);
        return;
      }
      setSyncResults([{ label, ok: true, ...importResponse(data, source) }]);
    } catch {
      setSyncResults([{ label, ok: false, count: 0, error: s.serverConnError }]);
    } finally {
      setLoadingKey(null);
    }
  }

  function syncYgpViaExtension(profileUrl: string): Promise<SyncApiResponse> {
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        window.removeEventListener('message', handler);
        resolve({ ok: false, error: s.extTimeoutYgp });
      }, 60_000);

      function handler(event: MessageEvent) {
        if (event.source !== window || event.data?.type !== 'MUSTPLAY_YGP_SYNC_RESPONSE') return;
        window.clearTimeout(timeout);
        window.removeEventListener('message', handler);
        resolve(event.data as SyncApiResponse);
      }

      window.addEventListener('message', handler);
      window.postMessage({ type: 'MUSTPLAY_YGP_SYNC_REQUEST', profileUrl }, '*');
    });
  }

  function syncExophaseViaExtension(profileUrl: string): Promise<SyncApiResponse> {
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        window.removeEventListener('message', handler);
        resolve({ ok: false, error: s.extTimeoutExophase });
      }, 60_000);

      function handler(event: MessageEvent) {
        if (event.source !== window || event.data?.type !== 'MUSTPLAY_EXOPHASE_SYNC_RESPONSE') return;
        window.clearTimeout(timeout);
        window.removeEventListener('message', handler);
        resolve(event.data as SyncApiResponse);
      }

      window.addEventListener('message', handler);
      window.postMessage({ type: 'MUSTPLAY_EXOPHASE_SYNC_REQUEST', profileUrl }, '*');
    });
  }

  async function handleSyncExophase() {
    const clean = exophaseLink.trim();
    if (!clean) return;
    onSaveProfile('exophase', clean);

    if (!extReady) {
      setSyncResults([
        {
          label: 'Exophase',
          ok: false,
          count: 0,
          error: s.exophaseNeedExtError(MIN_EXTENSION_VERSION),
        },
      ]);
      return;
    }

    setLoadingKey('exophase');
    setFeedback(null);
    setSyncResults(null);
    const data = await syncExophaseViaExtension(clean);
    setLoadingKey(null);

    if (!data.ok) {
      setSyncResults([
        { label: 'Exophase', ok: false, count: 0, error: translateApiError(data.error, lang) || s.exophaseReadError },
      ]);
      return;
    }
    const titles = data.titles ?? [];
    if (titles.length > 0) onImportTitles(titles, 'exophase');
    setSyncResults([{ label: 'Exophase', ok: true, count: titles.length }]);
  }

  async function handleSyncYgp() {
    const clean = ygpLink.trim();
    if (!clean) return;
    onSaveProfile('ygp', clean);

    if (extReady) {
      setLoadingKey('ygp');
      setFeedback(null);
      setSyncResults(null);
      const data = await syncYgpViaExtension(clean);
      setLoadingKey(null);

      if (!data.ok) {
        setSyncResults([
          { label: 'YGP', ok: false, count: 0, error: translateApiError(data.error, lang) || s.ygpReadError },
        ]);
        return;
      }
      const titles = data.titles ?? [];
      if (titles.length > 0) onImportTitles(titles, 'ygp');
      setSyncResults([{ label: 'YGP', ok: true, count: titles.length }]);
      return;
    }

    await runServerSync('ygp', `/api/sync/ygp?profile=${encodeURIComponent(clean)}`, 'ygp');
  }

  const filledCount = [ygpLink, exophaseLink, steamProfile, gogUser, raUser, recompUser, xboxUser].filter(
    (v) => v.trim().length > 0,
  ).length;

  async function handleSyncAll() {
    if (filledCount === 0) {
      setFeedback({ kind: 'info', text: s.fillAtLeastOne });
      return;
    }
    setLoadingKey('all');
    setFeedback(null);
    setSyncResults(null);

    const tasks: Array<Promise<{ label: string; ok: boolean; count: number; owned?: boolean; error?: string }>> = [];

    const ygpClean = ygpLink.trim();
    if (ygpClean) {
      onSaveProfile('ygp', ygpClean);
      tasks.push(
        (async () => {
          try {
            const data = extReady
              ? await syncYgpViaExtension(ygpClean)
              : ((await (
                  await fetch(`/api/sync/ygp?profile=${encodeURIComponent(ygpClean)}`)
                ).json()) as SyncApiResponse);
            const titles = data.titles ?? [];
            if ((extReady && !data.ok) || (data.error && titles.length === 0)) {
              return { label: 'YGP', ok: false, count: 0, error: translateApiError(data.error, lang) || s.ygpReadError };
            }
            if (titles.length > 0) onImportTitles(titles, 'ygp');
            return { label: 'YGP', ok: true, count: titles.length };
          } catch {
            return { label: 'YGP', ok: false, count: 0, error: s.networkError };
          }
        })(),
      );
    }

    const exophaseClean = exophaseLink.trim();
    if (exophaseClean) {
      onSaveProfile('exophase', exophaseClean);
      tasks.push(
        (async () => {
          if (!extReady) {
            return { label: 'Exophase', ok: false, count: 0, error: s.exophaseReqExtBadge(MIN_EXTENSION_VERSION) };
          }
          try {
            const data = await syncExophaseViaExtension(exophaseClean);
            const titles = data.titles ?? [];
            if (!data.ok) {
              return {
                label: 'Exophase',
                ok: false,
                count: 0,
                error: translateApiError(data.error, lang) || s.exophaseReadError,
              };
            }
            if (titles.length > 0) onImportTitles(titles, 'exophase');
            return { label: 'Exophase', ok: true, count: titles.length };
          } catch {
            return { label: 'Exophase', ok: false, count: 0, error: s.networkError };
          }
        })(),
      );
    }

    const runOne = (label: string, endpoint: string, source: SyncSource) =>
      (async () => {
        try {
          const resp = await fetch(endpoint);
          const data = (await resp.json()) as SyncApiResponse;
          if (!resp.ok) {
            return { label, ok: false, count: 0, error: translateApiError(data.error, lang) || `HTTP ${resp.status}` };
          }
          return { label, ok: true, ...importResponse(data, source) };
        } catch {
          return { label, ok: false, count: 0, error: s.networkError };
        }
      })();

    const steamClean = steamProfile.trim();
    if (steamClean) {
      onSaveProfile('steam', steamClean);
      tasks.push(runOne('Steam', `/api/sync/steam?profile=${encodeURIComponent(steamClean)}`, 'steam'));
    }

    const gogClean = gogUser.trim();
    if (gogClean) {
      onSaveProfile('gog', gogClean);
      tasks.push(runOne('GOG', `/api/sync/gog?user=${encodeURIComponent(gogClean)}`, 'gog'));
    }

    const raClean = raUser.trim();
    if (raClean) {
      onSaveProfile('retroachievements', raClean);
      tasks.push(
        runOne(
          'RetroAchievements',
          `/api/sync/retroachievements?user=${encodeURIComponent(raClean)}`,
          'retroachievements',
        ),
      );
    }

    const recompClean = recompUser.trim();
    if (recompClean) {
      onSaveProfile('recompachievements', recompClean);
      tasks.push(
        runOne(
          'Recomp',
          `/api/sync/recompachievements?user=${encodeURIComponent(recompClean)}`,
          'recompachievements',
        ),
      );
    }

    const xboxClean = xboxUser.trim();
    if (xboxClean) {
      onSaveProfile('xbox', xboxClean);
      tasks.push(runOne('Xbox', `/api/sync/xbox?user=${encodeURIComponent(xboxClean)}`, 'xbox'));
    }

    const results = await Promise.all(tasks);
    setLoadingKey(null);
    setSyncResults(results);
  }

  function handlePasteImport(source: SyncSource) {
    const lines = pastedText
      .split(/\r?\n|,|;/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 2);
    if (lines.length === 0) {
      setFeedback({ kind: 'error', text: s.backupEmptyError });
      return;
    }
    onImportTitles(lines, source);
    setPastedText('');
    setFeedback({ kind: 'success', text: s.backupProcessed(lines.length) });
  }

  function handleCopyBookmarklet() {
    navigator.clipboard.writeText(bookmarkletHref).then(
      () => {
        setBookmarkletFallback(false);
        setFeedback({ kind: 'success', text: s.bookmarkletCodeCopied });
      },
      () => {
        setBookmarkletFallback(true);
      },
    );
  }

  function handleDownloadBackup() {
    const blob = new Blob([exportUserStateJson(userState, backupExtras)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mustplay-hub-progresso-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleUploadBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseImportedBackup(String(reader.result || ''));
      if (!parsed) {
        setFeedback({ kind: 'error', text: s.backupInvalidFile });
        return;
      }
      onRestoreBackup(parsed);
      setFeedback({ kind: 'success', text: s.backupRestoredOk });
    };
    reader.readAsText(file);
  }

  const tabs: Array<{ id: SyncTab; label: string }> = [
    { id: 'connections', label: s.tabs.connections },
    { id: 'ygp', label: s.tabs.ygp },
    { id: 'recomp', label: s.tabs.recomp },
    { id: 'backup', label: s.tabs.backup },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="sync-modal-title"
      closeOnBackdrop={pastedText.trim().length === 0}
    >
      <div className="modal-header">
        <h3 id="sync-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Link2 size={18} aria-hidden="true" />
          {s.title}
        </h3>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label={t.close}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <div
        ref={setTabsEl}
        className={`sync-tabs ${tabsIndicator.visible ? 'has-indicator' : ''}`}
        role="tablist"
        aria-label={s.title}
      >
        {tabsIndicator.visible && (
          <span
            className="sync-tabs-indicator"
            data-animated={tabsIndicator.animated}
            style={{
              transform: `translate3d(${tabsIndicator.x}px, ${tabsIndicator.y}px, 0)`,
              width: `${tabsIndicator.width}px`,
              height: `${tabsIndicator.height}px`,
            }}
            aria-hidden="true"
          />
        )}
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`sync-tab ${tab === item.id ? 'active' : ''}`}
            onClick={() => {
              setTab(item.id);
              setFeedback(null);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {syncResults && syncResults.length > 0 && (
        <div className="sync-results-box" role="status" aria-live="polite" style={{ marginBottom: '12px' }}>
          <div className="sync-results-header">
            <strong>{s.resultsHeader}</strong>
            <span>
              {s.resultsOk(syncResults.filter((r) => r.ok).length)}
              {syncResults.some((r) => !r.ok) && ` · ${s.resultsError(syncResults.filter((r) => !r.ok).length)}`}
            </span>
          </div>
          <ul className="sync-results-list">
            {syncResults.map((res) => {
              const state = !res.ok ? 'error' : res.count > 0 ? 'success' : 'empty';
              return (
                <li key={res.label} className={`sync-result-row state-${state}`}>
                  <span className="sync-result-icon" aria-hidden="true">
                    {state === 'success' ? (
                      <CheckCircle2 size={15} />
                    ) : state === 'error' ? (
                      <XCircle size={15} />
                    ) : (
                      <AlertCircle size={15} />
                    )}
                  </span>
                  <strong className="sync-result-label">{res.label}</strong>
                  <span className={`sync-result-badge state-${state}`}>
                    {state === 'success' ? 'OK' : state === 'empty' ? '0 JOGOS' : 'ERRO'}
                  </span>
                  <span className="sync-result-detail">
                    {state === 'success'
                      ? res.owned
                        ? s.resultOwned(res.count)
                        : s.resultImported(res.count)
                      : state === 'empty'
                        ? res.owned
                          ? s.resultEmptyOwned
                          : s.resultEmptyBeaten
                        : res.error}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tab === 'connections' && (
        <div className="connections-list">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
              flexWrap: 'wrap',
              marginBottom: '4px',
            }}
          >
            <p style={{ margin: 0, color: 'var(--muted)', flex: 1, minWidth: '220px' }}>{s.intro}</p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={loadingKey !== null || filledCount === 0}
              onClick={() => void handleSyncAll()}
            >
              <RefreshCw size={14} className={loadingKey === 'all' ? 'dice-spin' : ''} aria-hidden="true" />
              {loadingKey === 'all' ? s.syncingAll : s.syncAll(filledCount)}
            </button>
          </div>

          {/* YGP */}
          <div className="connection-row connection-row-featured" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            <div className="connection-title">
              Your Gamer Profile (YGP)
              {extReady ? (
                <span className="badge badge-meta">{s.ygpExtReadyBadge}</span>
              ) : (
                <span className="badge badge-combined">{s.ygpRecommendedBadge}</span>
              )}
              <a
                href="https://yourgamerprofile.com/"
                target="_blank"
                rel="noreferrer"
                className="connection-open-link"
              >
                {s.openSite} <ExternalLink size={12} aria-hidden="true" />
              </a>
            </div>
            <div className="connection-sub">{s.ygpSub}</div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: '200px' }}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-label={s.ariaLabels.ygp}
                placeholder={s.placeholders.ygp}
                value={ygpLink}
                onChange={(e) => setYgpLink(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={loadingKey === 'ygp' || !ygpLink.trim()}
                onClick={() => void handleSyncYgp()}
              >
                <RefreshCw size={14} className={loadingKey === 'ygp' ? 'dice-spin' : ''} aria-hidden="true" />
                {loadingKey === 'ygp' ? s.syncing : s.syncNow}
              </button>
            </div>
            {!extReady && (
              <div style={{ color: 'var(--muted)', marginTop: '6px' }}>
                <Puzzle size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} aria-hidden="true" />
                {s.ygpExtHintBefore}{' '}
                <button
                  type="button"
                  style={{
                    background: 'none',
                    border: 0,
                    color: 'var(--accent)',
                    cursor: 'pointer',
                    padding: 0,
                    fontWeight: 600,
                  }}
                  onClick={() => setTab('ygp')}
                >
                  {s.ygpExtHintLink}
                </button>
                {s.ygpExtHintAfter}
              </div>
            )}
          </div>

          {/* Exophase */}
          <div className="connection-row">
            <div style={{ flex: 1 }}>
              <div className="connection-title">
                Exophase
                {extReady ? (
                  <span className="badge badge-meta">{s.exophaseExtReadyBadge(MIN_EXTENSION_VERSION)}</span>
                ) : (
                  <span className="badge badge-combined">{s.exophaseReqExtBadge(MIN_EXTENSION_VERSION)}</span>
                )}
                <a
                  href="https://www.exophase.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="connection-open-link"
                >
                  {s.openSite} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
              <div className="connection-sub">{s.exophaseSub}</div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: 1, minWidth: '200px' }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label={s.ariaLabels.exophase}
                  placeholder={s.placeholders.exophase}
                  value={exophaseLink}
                  onChange={(e) => setExophaseLink(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={loadingKey === 'exophase' || !exophaseLink.trim()}
                  onClick={() => void handleSyncExophase()}
                >
                  <RefreshCw size={14} className={loadingKey === 'exophase' ? 'dice-spin' : ''} aria-hidden="true" />
                  {loadingKey === 'exophase' ? s.syncing : s.syncBtn}
                </button>
              </div>
            </div>
          </div>

          {/* Steam */}
          <div className="connection-row">
            <div style={{ flex: 1 }}>
              <div className="connection-title">
                Steam
                {apiStatus?.steam ? (
                  <span className="badge badge-meta">{s.steamReadyBadge}</span>
                ) : (
                  <span className="badge badge-combined">{s.steamKeyBadge}</span>
                )}
                <a
                  href="https://steamcommunity.com/my/profile"
                  target="_blank"
                  rel="noreferrer"
                  className="connection-open-link"
                >
                  {s.openMyProfile} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
              <div className="connection-sub">
                {s.steamSub}
                {!apiStatus?.steam && (
                  <>
                    {' '}
                    <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noreferrer">
                      {s.steamGetKey} <ExternalLink size={11} style={{ verticalAlign: 'middle' }} aria-hidden="true" />
                    </a>
                  </>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: 2, minWidth: '180px' }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label={s.ariaLabels.steam}
                  placeholder={s.placeholders.steam}
                  value={steamProfile}
                  onChange={(e) => setSteamProfile(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={loadingKey === 'steam' || !steamProfile.trim()}
                  onClick={() => {
                    onSaveProfile('steam', steamProfile.trim());
                    void runServerSync(
                      'steam',
                      `/api/sync/steam?profile=${encodeURIComponent(steamProfile.trim())}`,
                      'steam',
                    );
                  }}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {loadingKey === 'steam' ? s.reading : s.syncBtn}
                </button>
              </div>
            </div>
          </div>

          {/* RetroAchievements */}
          <div className="connection-row">
            <div style={{ flex: 1 }}>
              <div className="connection-title">
                RetroAchievements
                {apiStatus?.retroachievements ? (
                  <span className="badge badge-meta">{s.raReadyBadge}</span>
                ) : (
                  <span className="badge badge-combined">{s.raKeyBadge}</span>
                )}
                <a
                  href="https://retroachievements.org/"
                  target="_blank"
                  rel="noreferrer"
                  className="connection-open-link"
                >
                  {s.openSite} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
              <div className="connection-sub">
                {s.raSub}
                {!apiStatus?.retroachievements && (
                  <>
                    {' '}
                    <a href="https://retroachievements.org/controlpanel.php" target="_blank" rel="noreferrer">
                      {s.raGetKey} <ExternalLink size={11} style={{ verticalAlign: 'middle' }} aria-hidden="true" />
                    </a>
                  </>
                )}
              </div>
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: 1, minWidth: '180px' }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label={s.ariaLabels.ra}
                  placeholder={s.placeholders.ra}
                  value={raUser}
                  onChange={(e) => setRaUser(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={loadingKey === 'ra' || !raUser.trim()}
                  onClick={() => {
                    onSaveProfile('retroachievements', raUser.trim());
                    void runServerSync(
                      'ra',
                      `/api/sync/retroachievements?user=${encodeURIComponent(raUser.trim())}`,
                      'retroachievements',
                    );
                  }}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {loadingKey === 'ra' ? s.reading : s.syncBtn}
                </button>
              </div>
            </div>
          </div>

          {/* RecompLauncher / RecompAchievements */}
          <div className="connection-row">
            <div style={{ flex: 1 }}>
              <div className="connection-title">
                RecompLauncher / RecompAchievements
                <span className="badge badge-meta">{s.recompAutoBadge}</span>
                <a
                  href="https://recompachievements.org/"
                  target="_blank"
                  rel="noreferrer"
                  className="connection-open-link"
                >
                  RecompAchievements <ExternalLink size={12} aria-hidden="true" />
                </a>
                <a
                  href="https://recomplauncher.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="connection-open-link"
                >
                  RecompLauncher <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
              <div className="connection-sub">{s.recompSub}</div>
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: 1, minWidth: '180px' }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label={s.ariaLabels.recomp}
                  placeholder={s.placeholders.recomp}
                  value={recompUser}
                  onChange={(e) => setRecompUser(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={loadingKey === 'recomp' || !recompUser.trim()}
                  onClick={() => {
                    onSaveProfile('recompachievements', recompUser.trim());
                    void runServerSync(
                      'recomp',
                      `/api/sync/recompachievements?user=${encodeURIComponent(recompUser.trim())}`,
                      'recompachievements',
                    );
                  }}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {loadingKey === 'recomp' ? s.reading : s.syncBtn}
                </button>
              </div>
            </div>
          </div>

          {/* Xbox */}
          <div className="connection-row">
            <div style={{ flex: 1 }}>
              <div className="connection-title">
                Xbox
                {apiStatus?.xbox ? (
                  <span className="badge badge-meta">{s.xboxReadyBadge}</span>
                ) : (
                  <span className="badge badge-source">{s.xboxYgpBadge}</span>
                )}
                <a
                  href="https://www.xbox.com/play/user"
                  target="_blank"
                  rel="noreferrer"
                  className="connection-open-link"
                >
                  {s.openXboxProfile} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
              <div className="connection-sub">{apiStatus?.xbox ? s.xboxSubReady : s.xboxSubYgp}</div>
              <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: 1, minWidth: '180px' }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label={s.ariaLabels.xbox}
                  placeholder={s.placeholders.xbox}
                  value={xboxUser}
                  onChange={(e) => setXboxUser(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={loadingKey === 'xbox' || !xboxUser.trim()}
                  onClick={() => {
                    onSaveProfile('xbox', xboxUser.trim());
                    void runServerSync('xbox', `/api/sync/xbox?user=${encodeURIComponent(xboxUser.trim())}`, 'xbox');
                  }}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {loadingKey === 'xbox' ? s.reading : s.syncBtn}
                </button>
              </div>
            </div>
          </div>

          {/* GOG (direto por nick/link, sem extensão, funciona no celular) */}
          <div className="connection-row">
            <div style={{ flex: 1 }}>
              <div className="connection-title">
                GOG
                <span className="badge badge-meta">Direto (PC e celular)</span>
                <a
                  href="https://www.gog.com/u"
                  target="_blank"
                  rel="noreferrer"
                  className="connection-open-link"
                >
                  {s.openMyProfile} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
              <div className="connection-sub">
                Sincroniza jogos públicos da GOG por usuário ou link (sem extensão e sem chave de API).
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  className="input"
                  style={{ flex: 2, minWidth: '180px' }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="Usuário ou link público da GOG"
                  placeholder="seu_usuario ou https://www.gog.com/u/seu_usuario"
                  value={gogUser}
                  onChange={(e) => setGogUser(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={loadingKey === 'gog' || !gogUser.trim()}
                  onClick={() => {
                    onSaveProfile('gog', gogUser.trim());
                    void runServerSync('gog', `/api/sync/gog?user=${encodeURIComponent(gogUser.trim())}`, 'gog');
                  }}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  {loadingKey === 'gog' ? s.reading : s.syncBtn}
                </button>
              </div>
            </div>
          </div>

          {/* Demais plataformas via YGP / Celular */}
          <div className="connection-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
            <div className="connection-title">{s.otherStoresTitle}</div>
            <div className="connection-sub">
              No celular (sem extensão), Steam, GOG, Xbox, RetroAchievements e Recomp funcionam direto pelo nick/link acima. Para Switch, PlayStation, Epic, Battle.net, Ubisoft e EA, use o seu perfil público do YGP acima ou cole a lista na aba Backup/Texto.
            </div>
            <div className="platform-pill-grid">
              {YGP_BRIDGED_PLATFORMS.map((plat) => (
                <span key={plat} className="badge badge-source">
                  {plat}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'ygp' && (
        <div>
          <p style={{ marginTop: 0, color: 'var(--muted)' }}>{s.ygpTabIntro}</p>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: '220px' }}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-label={s.ariaLabels.ygp}
              placeholder={s.placeholders.ygp}
              value={ygpLink}
              onChange={(e) => setYgpLink(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-primary"
              disabled={loadingKey === 'ygp' || !ygpLink.trim()}
              onClick={() => void handleSyncYgp()}
            >
              <RefreshCw size={15} className={loadingKey === 'ygp' ? 'dice-spin' : ''} aria-hidden="true" />
              {loadingKey === 'ygp' ? s.ygpReadingProfile : s.ygpAutoSyncBtn}
            </button>
          </div>

          {extReady ? (
            <div className="alert-box alert-success">{s.ygpExtDetected}</div>
          ) : (
            <div className="bookmarklet-box">
              <div
                style={{
                  fontWeight: 700,
                  marginBottom: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Puzzle size={16} aria-hidden="true" />
                  {s.ygpInstallTitle}
                </span>
                <a
                  href="/mustplay-hub-extension.zip"
                  download="mustplay-hub-extension.zip"
                  className="btn btn-sm btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={14} aria-hidden="true" />
                  {s.ygpDownloadExt}
                </a>
              </div>
              <ol style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--muted)' }}>
                <li>{s.ygpStep1}</li>
                <li>{s.ygpStep2}</li>
                <li>
                  {s.ygpStep3Before}{' '}
                  <a href="https://yourgamerprofile.com/" target="_blank" rel="noreferrer">
                    Your Gamer Profile <ExternalLink size={12} style={{ verticalAlign: 'middle' }} aria-hidden="true" />
                  </a>{' '}
                  {s.ygpStep3After}
                </li>
              </ol>
            </div>
          )}

          {showBookmarklet && (
            <details className="bookmarklet-alt">
              <summary>{s.bookmarkletSummary}</summary>
              <div className="bookmarklet-alt-body">
                <p className="bookmarklet-drag-only" style={{ margin: '0 0 8px', color: 'var(--muted)' }}>
                  {s.bookmarkletDragHint}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <a
                    href={bookmarkletHref}
                    className="btn btn-sm btn-primary bookmarklet-drag-only"
                    onClick={(e) => e.preventDefault()}
                  >
                    <BookmarkPlus size={14} aria-hidden="true" />
                    {s.bookmarkletDragLabel}
                  </a>
                  <button type="button" className="btn btn-sm" onClick={handleCopyBookmarklet}>
                    <Copy size={14} aria-hidden="true" />
                    {s.bookmarkletCopyCode}
                  </button>
                </div>
                <p className="bookmarklet-mobile-only" style={{ margin: '8px 0 0', color: 'var(--muted)' }}>
                  {s.bookmarkletMobileHint}
                </p>
                {bookmarkletFallback && (
                  <textarea
                    className="textarea"
                    readOnly
                    rows={3}
                    style={{ marginTop: '8px' }}
                    aria-label={s.bookmarkletCopyCode}
                    value={bookmarkletHref}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                )}
              </div>
            </details>
          )}
        </div>
      )}

      {tab === 'recomp' && (
        <div>
          <p style={{ marginTop: 0, color: 'var(--muted)' }}>{s.recompTabIntro}</p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="input"
              style={{ flex: 1, minWidth: '220px' }}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-label={s.ariaLabels.recomp}
              placeholder={s.placeholders.recomp}
              value={recompUser}
              onChange={(e) => {
                setRecompUser(e.target.value);
                onSaveProfile('recompachievements', e.target.value.trim());
              }}
            />
            <button
              type="button"
              className="btn btn-primary"
              disabled={loadingKey === 'recomp' || !recompUser.trim()}
              onClick={() =>
                void runServerSync(
                  'recomp',
                  `/api/sync/recompachievements?user=${encodeURIComponent(recompUser.trim())}`,
                  'recompachievements',
                )
              }
            >
              <RefreshCw size={15} aria-hidden="true" />
              {loadingKey === 'recomp' ? s.searching : s.recompSyncProfile}
            </button>
          </div>
        </div>
      )}

      {tab === 'backup' && (
        <div>
          <p style={{ marginTop: 0, color: 'var(--muted)' }}>{s.backupTabIntro}</p>
          <textarea
            className="textarea"
            rows={5}
            aria-label={s.ariaLabels.paste}
            placeholder={s.placeholders.paste}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
          />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
              marginTop: '10px',
            }}
          >
            <button type="button" className="btn btn-primary" onClick={() => handlePasteImport('text')}>
              <CheckCircle2 size={15} aria-hidden="true" />
              {s.backupPasteBtn}
            </button>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={handleDownloadBackup}>
                <Download size={15} aria-hidden="true" />
                {s.backupDownload}
              </button>
              <label className="btn" style={{ cursor: 'pointer' }}>
                <Upload size={15} aria-hidden="true" />
                {s.backupRestore}
                <input type="file" accept="application/json" hidden onChange={handleUploadBackup} />
              </label>
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div className={`alert-box alert-${feedback.kind}`} role="status">
          {feedback.text}
        </div>
      )}
    </Modal>
  );
}

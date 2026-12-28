import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Link2,
  Puzzle,
  RefreshCw,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { exportUserStateJson, parseImportedBackup } from '../lib/storage';
import type { BackupExtras, ImportedBackup, SyncSource, UserState } from '../types/catalog';

interface SyncModalProps {
  open: boolean;
  userState: UserState;
  backupExtras: BackupExtras;
  onClose: () => void;
  onImportTitles: (titles: string[], source: SyncSource) => void;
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
  userState,
  backupExtras,
  onClose,
  onImportTitles,
  onSaveProfile,
  onRestoreBackup,
}: SyncModalProps) {
  const [tab, setTab] = useState<SyncTab>('connections');
  const [ygpLink, setYgpLink] = useState(userState.profiles.ygp ?? '');
  const [exophaseLink, setExophaseLink] = useState(userState.profiles.exophase ?? '');
  const [recompUser, setRecompUser] = useState(userState.profiles.recompachievements ?? '');
  const [steamProfile, setSteamProfile] = useState(userState.profiles.steam ?? '');
  const [steamMinHours, setSteamMinHours] = useState('2');
  const [raUser, setRaUser] = useState(userState.profiles.retroachievements ?? '');
  const [xboxUser, setXboxUser] = useState(userState.profiles.xbox ?? '');
  const [pastedText, setPastedText] = useState('');
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [extReady, setExtReady] = useState(false);
  const [apiStatus, setApiStatus] = useState<SyncStatusResponse | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [syncResults, setSyncResults] = useState<
    Array<{ label: string; ok: boolean; count: number; error?: string }> | null
  >(null);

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

  if (!open) return null;

  async function runServerSync(key: string, endpoint: string, source: SyncSource) {
    setLoadingKey(key);
    setFeedback(null);
    setSyncResults(null);
    const labelMap: Record<string, string> = {
      ygp: 'YGP',
      steam: 'Steam',
      ra: 'RetroAchievements',
      recomp: 'RecompLauncher',
      xbox: 'Xbox',
    };
    const label = labelMap[key] || source.toUpperCase();
    try {
      const resp = await fetch(endpoint);
      const data = (await resp.json()) as SyncApiResponse;
      if (!resp.ok) {
        setSyncResults([{ label, ok: false, count: 0, error: data.error || 'Falha ao consultar a integração.' }]);
        return;
      }
      const titles = data.titles ?? [];
      if (titles.length > 0) onImportTitles(titles, source);
      setSyncResults([{ label, ok: true, count: titles.length }]);
    } catch {
      setSyncResults([
        { label, ok: false, count: 0, error: 'Erro de conexão com o servidor de sincronização. Tente novamente.' },
      ]);
    } finally {
      setLoadingKey(null);
    }
  }

  function syncYgpViaExtension(profileUrl: string): Promise<SyncApiResponse> {
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        window.removeEventListener('message', handler);
        resolve({ ok: false, error: 'Tempo esgotado ao aguardar resposta da extensão.' });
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
        resolve({ ok: false, error: 'Tempo esgotado ao aguardar resposta da extensão para o Exophase.' });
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
          error: 'Instale ou atualize a extensão do navegador (v0.1.3) na aba YGP para sincronizar o Exophase sem bloqueio do Cloudflare.',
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
        { label: 'Exophase', ok: false, count: 0, error: data.error || 'Não foi possível ler o perfil do Exophase pela extensão.' },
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
          { label: 'YGP', ok: false, count: 0, error: data.error || 'Não foi possível ler o perfil do YGP pela extensão.' },
        ]);
        return;
      }
      const titles = data.titles ?? [];
      if (titles.length > 0) onImportTitles(titles, 'ygp');
      setSyncResults([{ label: 'YGP', ok: true, count: titles.length }]);
      return;
    }

    // Sem extensão instalada: tenta servidor (que explicará se Cloudflare bloquear)
    await runServerSync('ygp', `/api/sync/ygp?profile=${encodeURIComponent(clean)}`, 'ygp');
  }

  const filledCount = [ygpLink, exophaseLink, steamProfile, raUser, recompUser, xboxUser].filter((v) => v.trim().length > 0).length;

  async function handleSyncAll() {
    if (filledCount === 0) {
      setFeedback({ kind: 'info', text: 'Preencha pelo menos um perfil abaixo para sincronizar.' });
      return;
    }
    setLoadingKey('all');
    setFeedback(null);
    setSyncResults(null);

    const tasks: Array<Promise<{ label: string; ok: boolean; count: number; error?: string }>> = [];

    const ygpClean = ygpLink.trim();
    if (ygpClean) {
      onSaveProfile('ygp', ygpClean);
      tasks.push(
        (async () => {
          try {
            const data = extReady
              ? await syncYgpViaExtension(ygpClean)
              : ((await (await fetch(`/api/sync/ygp?profile=${encodeURIComponent(ygpClean)}`)).json()) as SyncApiResponse);
            const titles = data.titles ?? [];
            if ((extReady && !data.ok) || (data.error && titles.length === 0)) {
              return { label: 'YGP', ok: false, count: 0, error: data.error || 'Falha no YGP' };
            }
            if (titles.length > 0) onImportTitles(titles, 'ygp');
            return { label: 'YGP', ok: true, count: titles.length };
          } catch {
            return { label: 'YGP', ok: false, count: 0, error: 'Erro de rede' };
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
            return { label: 'Exophase', ok: false, count: 0, error: 'Ative/atualize a extensão (v0.1.3)' };
          }
          try {
            const data = await syncExophaseViaExtension(exophaseClean);
            const titles = data.titles ?? [];
            if (!data.ok) {
              return { label: 'Exophase', ok: false, count: 0, error: data.error || 'Falha no Exophase' };
            }
            if (titles.length > 0) onImportTitles(titles, 'exophase');
            return { label: 'Exophase', ok: true, count: titles.length };
          } catch {
            return { label: 'Exophase', ok: false, count: 0, error: 'Erro de rede' };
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
            return { label, ok: false, count: 0, error: data.error || `HTTP ${resp.status}` };
          }
          const titles = data.titles ?? [];
          if (titles.length > 0) onImportTitles(titles, source);
          return { label, ok: true, count: titles.length };
        } catch {
          return { label, ok: false, count: 0, error: 'Erro de rede' };
        }
      })();

    const steamClean = steamProfile.trim();
    if (steamClean) {
      const mins = Math.max(0, Math.round(Number(steamMinHours || '0') * 60));
      onSaveProfile('steam', steamClean);
      tasks.push(
        runOne(
          'Steam',
          `/api/sync/steam?profile=${encodeURIComponent(steamClean)}&minMinutes=${mins}`,
          'steam',
        ),
      );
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
      setFeedback({ kind: 'error', text: 'Cole pelo menos um nome de jogo (um por linha).' });
      return;
    }
    onImportTitles(lines, source);
    setPastedText('');
    setFeedback({ kind: 'success', text: `${lines.length} linhas processadas e cruzadas com o catálogo.` });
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
        setFeedback({ kind: 'error', text: 'Arquivo de backup inválido.' });
        return;
      }
      onRestoreBackup(parsed);
      setFeedback({ kind: 'success', text: 'Backup restaurado com sucesso!' });
    };
    reader.readAsText(file);
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sync-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <h3 id="sync-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Link2 size={18} />
            Conexões e Sincronização de Backlog
          </h3>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Fechar">
            <X size={16} />
          </button>
        </div>

        <div className="sync-tabs" role="tablist">
          <button
            type="button"
            className={`sync-tab ${tab === 'connections' ? 'active' : ''}`}
            onClick={() => {
              setTab('connections');
              setFeedback(null);
            }}
          >
            Plataformas de Jogos
          </button>
          <button
            type="button"
            className={`sync-tab ${tab === 'ygp' ? 'active' : ''}`}
            onClick={() => {
              setTab('ygp');
              setFeedback(null);
            }}
          >
            Your Gamer Profile (YGP)
          </button>
          <button
            type="button"
            className={`sync-tab ${tab === 'recomp' ? 'active' : ''}`}
            onClick={() => {
              setTab('recomp');
              setFeedback(null);
            }}
          >
            RecompLauncher
          </button>
          <button
            type="button"
            className={`sync-tab ${tab === 'backup' ? 'active' : ''}`}
            onClick={() => {
              setTab('backup');
              setFeedback(null);
            }}
          >
            Colar Lista / Backup
          </button>
        </div>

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
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.86rem', flex: 1, minWidth: '220px' }}>
                Seus perfis e jogos marcados ficam <strong>salvos automaticamente neste navegador</strong> para você não precisar preencher toda hora.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={loadingKey !== null || filledCount === 0}
                onClick={() => void handleSyncAll()}
              >
                <RefreshCw size={14} className={loadingKey === 'all' ? 'dice-spin' : ''} />
                {loadingKey === 'all'
                  ? 'Sincronizando tudo...'
                  : `Sincronizar todas (${filledCount})`}
              </button>
            </div>

            {/* YGP */}
            <div className="connection-row connection-row-featured" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="connection-title">
                Your Gamer Profile (YGP)
                {extReady ? (
                  <span className="badge badge-meta">Extensão ativa · 100% automático</span>
                ) : (
                  <span className="badge badge-combined">Recomendado · Todas as plataformas</span>
                )}
                <a
                  href="https://yourgamerprofile.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="connection-open-link"
                >
                  Abrir site <ExternalLink size={12} />
                </a>
              </div>
              <div className="connection-sub">
                Lê toda a aba <strong>Finished</strong> do seu perfil público (PlayStation, Xbox, Steam, Switch, GOG, Epic, Battle.net, Ubisoft, EA e RPCS3).
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                <input
                  type="url"
                  className="input"
                  style={{ flex: 1, minWidth: '220px' }}
                  placeholder="https://yourgamerprofile.com/Hunter"
                  value={ygpLink}
                  onChange={(e) => setYgpLink(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={loadingKey === 'ygp' || !ygpLink.trim()}
                  onClick={() => void handleSyncYgp()}
                >
                  <RefreshCw size={14} className={loadingKey === 'ygp' ? 'dice-spin' : ''} />
                  {loadingKey === 'ygp' ? 'Sincronizando...' : 'Sincronizar agora'}
                </button>
              </div>
              {!extReady && (
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: '6px' }}>
                  <Puzzle size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                  Para leitura automática sem bloqueio do Cloudflare no YGP, ative a extensão na aba{' '}
                  <button
                    type="button"
                    style={{ background: 'none', border: 0, color: 'var(--accent)', cursor: 'pointer', padding: 0, fontWeight: 600 }}
                    onClick={() => setTab('ygp')}
                  >
                    Your Gamer Profile (YGP)
                  </button>
                  .
                </div>
              )}
            </div>

            {/* Exophase */}
            <div className="connection-row">
              <div style={{ flex: 1 }}>
                <div className="connection-title">
                  Exophase
                  {extReady ? (
                    <span className="badge badge-meta">Extensão v0.1.3 · Automático</span>
                  ) : (
                    <span className="badge badge-combined">Requer extensão v0.1.3</span>
                  )}
                  <a
                    href="https://www.exophase.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="connection-open-link"
                  >
                    Abrir site <ExternalLink size={12} />
                  </a>
                </div>
                <div className="connection-sub">
                  Lê seus jogos concluídos (35%+ ou platinados) no perfil público do Exophase (PSN, Xbox, Steam, RetroAchievements, Nintendo, GOG, Epic, Ubisoft e EA).
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="url"
                    className="input"
                    style={{ flex: 1, minWidth: '220px' }}
                    placeholder="https://www.exophase.com/user/HunterBr2099/"
                    value={exophaseLink}
                    onChange={(e) => setExophaseLink(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={loadingKey === 'exophase' || !exophaseLink.trim()}
                    onClick={() => void handleSyncExophase()}
                  >
                    <RefreshCw size={14} className={loadingKey === 'exophase' ? 'dice-spin' : ''} />
                    {loadingKey === 'exophase' ? 'Sincronizando...' : 'Sincronizar'}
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
                    <span className="badge badge-meta">API pronta</span>
                  ) : (
                    <span className="badge badge-combined">Requer STEAM_API_KEY (grátis)</span>
                  )}
                  <a
                    href="https://steamcommunity.com/my/profile"
                    target="_blank"
                    rel="noreferrer"
                    className="connection-open-link"
                  >
                    Abrir meu perfil <ExternalLink size={12} />
                  </a>
                </div>
                <div className="connection-sub">
                  API oficial (perfil público). Informe o link do perfil e o mínimo de horas jogadas para contar como zerado.
                  {!apiStatus?.steam && (
                    <>
                      {' '}
                      <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noreferrer">
                        Gerar chave grátis <ExternalLink size={11} style={{ verticalAlign: 'middle' }} />
                      </a>
                    </>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="url"
                    className="input"
                    style={{ flex: 2, minWidth: '180px' }}
                    placeholder="https://steamcommunity.com/id/seu_perfil"
                    value={steamProfile}
                    onChange={(e) => setSteamProfile(e.target.value)}
                  />
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: 'var(--muted)' }}>
                    Mín. horas:
                    <input
                      type="number"
                      className="input"
                      style={{ width: '72px' }}
                      min={0}
                      step={1}
                      value={steamMinHours}
                      onChange={(e) => setSteamMinHours(e.target.value)}
                      title="Mínimo de horas jogadas na Steam para considerar o jogo"
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={loadingKey === 'steam' || !steamProfile.trim()}
                    onClick={() => {
                      const mins = Math.max(0, Math.round(Number(steamMinHours || '0') * 60));
                      onSaveProfile('steam', steamProfile.trim());
                      void runServerSync(
                        'steam',
                        `/api/sync/steam?profile=${encodeURIComponent(steamProfile.trim())}&minMinutes=${mins}`,
                        'steam',
                      );
                    }}
                  >
                    <RefreshCw size={14} />
                    {loadingKey === 'steam' ? 'Lendo...' : 'Sincronizar'}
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
                    <span className="badge badge-meta">API pronta</span>
                  ) : (
                    <span className="badge badge-combined">Requer RA_API_KEY (grátis)</span>
                  )}
                  <a
                    href="https://retroachievements.org/"
                    target="_blank"
                    rel="noreferrer"
                    className="connection-open-link"
                  >
                    Abrir site <ExternalLink size={12} />
                  </a>
                </div>
                <div className="connection-sub">
                  API oficial. Cole o link do seu perfil para puxar jogos clássicos com selo Beaten ou Mastered.
                  {!apiStatus?.retroachievements && (
                    <>
                      {' '}
                      <a href="https://retroachievements.org/controlpanel.php" target="_blank" rel="noreferrer">
                        Pegar chave grátis <ExternalLink size={11} style={{ verticalAlign: 'middle' }} />
                      </a>
                    </>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="url"
                    className="input"
                    style={{ flex: 1, minWidth: '180px' }}
                    placeholder="https://retroachievements.org/user/Hunter2099"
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
                    <RefreshCw size={14} />
                    {loadingKey === 'ra' ? 'Lendo...' : 'Sincronizar'}
                  </button>
                </div>
              </div>
            </div>

            {/* RecompLauncher / RecompAchievements */}
            <div className="connection-row">
              <div style={{ flex: 1 }}>
                <div className="connection-title">
                  RecompLauncher / RecompAchievements
                  <span className="badge badge-meta">Automático · Sem chave</span>
                  <a
                    href="https://recompachievements.org/"
                    target="_blank"
                    rel="noreferrer"
                    className="connection-open-link"
                  >
                    RecompAchievements <ExternalLink size={12} />
                  </a>
                  <a
                    href="https://recomplauncher.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="connection-open-link"
                  >
                    RecompLauncher <ExternalLink size={12} />
                  </a>
                </div>
                <div className="connection-sub">
                  Cole o link do seu perfil em <strong>recompachievements.org</strong> ou <strong>recomplauncher.com</strong> (ou só o usuário) para puxar jogos Beaten e Mastered.
                </div>
                <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="input"
                    style={{ flex: 1, minWidth: '180px' }}
                    placeholder="https://recompachievements.org/account/seu_usuario"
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
                    <RefreshCw size={14} />
                    {loadingKey === 'recomp' ? 'Lendo...' : 'Sincronizar'}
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
                    <span className="badge badge-meta">API pronta</span>
                  ) : (
                    <span className="badge badge-source">Já incluído via YGP (ou chave OpenXBL)</span>
                  )}
                  <a
                    href="https://www.xbox.com/play/user"
                    target="_blank"
                    rel="noreferrer"
                    className="connection-open-link"
                  >
                    Abrir perfil Xbox <ExternalLink size={12} />
                  </a>
                </div>
                <div className="connection-sub">
                  {apiStatus?.xbox
                    ? 'Informe sua Gamertag do Xbox (perfil público) para puxar jogos com progresso em conquistas.'
                    : 'Informe sua Gamertag do Xbox (perfil público). Sem chave OpenXBL, seus jogos de Xbox já entram automaticamente pelo YGP.'}
                </div>
                <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="input"
                    style={{ flex: 1, minWidth: '180px' }}
                    placeholder="Ex.: HunterBr#1991"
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
                    <RefreshCw size={14} />
                    {loadingKey === 'xbox' ? 'Lendo...' : 'Sincronizar'}
                  </button>
                </div>
              </div>
            </div>

            {/* Demais plataformas via YGP */}
            <div className="connection-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
              <div className="connection-title">Outras lojas (sincronizadas automaticamente via YGP)</div>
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
            <p style={{ marginTop: 0, color: 'var(--muted)' }}>
              Cole o <strong>link do seu perfil público no Your Gamer Profile</strong> e clique em sincronizar.
            </p>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <input
                type="url"
                className="input"
                style={{ flex: 1, minWidth: '240px' }}
                placeholder="https://yourgamerprofile.com/Hunter"
                value={ygpLink}
                onChange={(e) => setYgpLink(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                disabled={loadingKey === 'ygp' || !ygpLink.trim()}
                onClick={() => void handleSyncYgp()}
              >
                <RefreshCw size={15} className={loadingKey === 'ygp' ? 'dice-spin' : ''} />
                {loadingKey === 'ygp' ? 'Lendo perfil...' : 'Sincronizar automaticamente'}
              </button>
            </div>

            {extReady ? (
              <div className="alert-box alert-success">
                <strong>Extensão Must-Play Hub Sync detectada!</strong> Basta clicar em <em>Sincronizar automaticamente</em> acima para ler todos os seus jogos zerados do YGP sem sair desta tela.
              </div>
            ) : (
              <div className="bookmarklet-box">
                <div style={{ fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Puzzle size={16} />
                    Ativar a extensão Must-Play Hub Sync (1 única vez, ~15 segundos):
                  </span>
                  <a
                    href="/mustplay-hub-extension.zip"
                    download="mustplay-hub-extension.zip"
                    className="btn btn-sm btn-primary"
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={14} />
                    Baixar extensão (.zip)
                  </a>
                </div>
                <ol style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.86rem', color: 'var(--muted)' }}>
                  <li>
                    Baixe o arquivo <code>mustplay-hub-extension.zip</code> acima e extraia em uma pasta.
                  </li>
                  <li>
                    Abra <code>chrome://extensions</code> (ou <code>brave://extensions</code> / <code>edge://extensions</code>), ative o <strong>Modo do desenvolvedor</strong>, clique em <strong>Carregar sem compactação</strong> e selecione a pasta extraída.
                  </li>
                  <li>
                    Recarregue esta página: o aviso ficará verde e o botão <strong>Sincronizar automaticamente</strong> vai ler todo o seu{' '}
                    <a href="https://yourgamerprofile.com/" target="_blank" rel="noreferrer">
                      Your Gamer Profile <ExternalLink size={12} style={{ verticalAlign: 'middle' }} />
                    </a>{' '}
                    em 1 clique!
                  </li>
                </ol>
              </div>
            )}
          </div>
        )}

        {tab === 'recomp' && (
          <div>
            <p style={{ marginTop: 0, color: 'var(--muted)' }}>
              Integra seus jogos com selo <strong>Beaten</strong> ou <strong>Mastered</strong> do{' '}
              <strong>RecompLauncher / RecompAchievements</strong>.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: '220px' }}
                placeholder="Usuário no RecompAchievements"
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
                <RefreshCw size={15} />
                {loadingKey === 'recomp' ? 'Buscando...' : 'Sincronizar Perfil'}
              </button>
            </div>
          </div>
        )}

        {tab === 'backup' && (
          <div>
            <p style={{ marginTop: 0, color: 'var(--muted)' }}>
              Cole uma lista de jogos que você já zerou (um por linha ou separados por vírgula) para cruzar automaticamente com o catálogo:
            </p>
            <textarea
              className="textarea"
              rows={5}
              placeholder={'Ex.:\nThe Legend of Zelda: Ocarina of Time\nElden Ring\nChrono Trigger'}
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
                <CheckCircle2 size={15} />
                Marcar lista como zerada
              </button>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn" onClick={handleDownloadBackup}>
                  <Download size={15} />
                  Baixar Backup JSON
                </button>
                <label className="btn" style={{ cursor: 'pointer' }}>
                  <Upload size={15} />
                  Restaurar JSON
                  <input type="file" accept="application/json" hidden onChange={handleUploadBackup} />
                </label>
              </div>
            </div>
          </div>
        )}

        {syncResults && syncResults.length > 0 && (
          <div className="sync-results-box" role="status" aria-live="polite">
            <div className="sync-results-header">
              <strong>Resultado da sincronização</strong>
              <span>
                {syncResults.filter((r) => r.ok).length} OK
                {syncResults.some((r) => !r.ok) && ` · ${syncResults.filter((r) => !r.ok).length} com erro`}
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
                    <span className="sync-result-detail">
                      {state === 'success'
                        ? `${res.count} jogo${res.count === 1 ? '' : 's'} importado${res.count === 1 ? '' : 's'}`
                        : state === 'empty'
                          ? 'Conectado, mas nenhum jogo zerado encontrado'
                          : res.error}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {feedback && <div className={`alert-box alert-${feedback.kind}`}>{feedback.text}</div>}
      </div>
    </div>
  );
}

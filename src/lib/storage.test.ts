import { describe, expect, it } from 'vitest';
import { exportUserStateJson, parseImportedBackup } from './storage';
import type { BackupExtras, UserState } from '../types/catalog';

const state: UserState = {
  entries: { 'elden-ring': { status: 'completed', source: 'manual', updatedAt: '2026-01-01', personalRating: 10 } },
  profiles: { steam: 'teste' },
  lastSyncAt: { steam: '2026-01-01' },
  dismissedMatches: ['halo-2'],
  syncedTitles: ['Hades II'],
  syncedBySource: { ygp: ['Hades'] },
  library: { 'elden-ring': { source: 'steam', hours: 80 } },
};
const extras: BackupExtras = {
  watchlist: ['gta-vi'],
  completedReleaseIds: ['hades-ii'],
  timelineDoneIds: ['halo::1'],
  timelineDismissedIds: ['halo::2'],
};

describe('backup', () => {
  it('restaura tudo o que foi exportado', () => {
    expect(parseImportedBackup(exportUserStateJson(state, extras))).toEqual({ state, extras });
  });

  it('aceita backups antigos sem inventar listas vazias para as outras abas', () => {
    const parsed = parseImportedBackup(JSON.stringify({ schema: 'mustplay-hub-backup-v1', ...state }));
    expect(parsed).toEqual({ state, extras: {} });
  });

  it.each(['null', '[]', '{}', '{"entries":null}', '{"entries":[1]}', 'não é json'])('recusa arquivo inválido: %s', (raw) => {
    expect(parseImportedBackup(raw)).toBeNull();
  });
});

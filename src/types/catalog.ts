export type RankingMode = 'combined' | 'critics' | 'users';

export type GameStatus = 'unplayed' | 'completed' | 'playing' | 'hidden';

export type SyncSource =
  | 'manual'
  | 'ygp'
  | 'exophase'
  | 'recompachievements'
  | 'steam'
  | 'gog'
  | 'retroachievements'
  | 'psn'
  | 'xbox'
  | 'text';

export interface ExternalLink {
  label: string;
  url: string;
}

export interface CommunityProject {
  name: string;
  url: string;
  description: string;
  descriptionEn?: string;
  descriptionRu?: string;
}

export interface HltbData {
  main: string;
  mainHours: number | null;
  mainSides: string;
  mainSidesHours: number | null;
  completionist: string;
  completionistHours: number | null;
  allPlayStyles: string;
  allPlayStylesHours: number | null;
  url: string | null;
  note: string | null;
}

export interface TrailerData {
  mode: 'iframe' | 'video' | 'file' | 'link' | string;
  src: string;
  title: string;
  summary: string;
  sourceUrl: string;
}

/** O que a lista de jogos traz de cada edição (busca, links e emuladores). */
export interface EditionSummary {
  type: string;
  title: string;
  year: number | null;
  coverUrl: string | null;
  howToPlay: string;
  howToPlayEn?: string;
  howToPlayRu?: string;
  sourceUrl: string | null;
  communityProjects: Array<Pick<CommunityProject, 'name' | 'url'>>;
}

/** Edição completa, carregada quando a ficha abre (src/lib/editions.ts). */
export interface GameEdition extends EditionSummary {
  coverAlt: string;
  synopsis: string;
  synopsisEn?: string;
  synopsisRu?: string;
  communityProjects: CommunityProject[];
  hltb: HltbData;
  trailer: TrailerData | null;
}

export interface GameScores {
  metascore: number | null;
  criticPlatform: string | null;
  criticCount: number | null;
  userScore: number | null;
  userPlatform: string | null;
  userCount: number | null;
  combinedScore: number | null;
  criticRankOrigin: number | null;
  userRankOrigin: number | null;
  originLabel: string;
  criticUrl: string | null;
  userUrl: string | null;
}

export interface CatalogGame {
  id: string;
  legacyOrder?: number | null;
  title: string;
  aliases?: string[];
  year: number | null;
  genre: string;
  developer?: string;
  publisher?: string;
  ptBr?: 'dubbed' | 'subtitled';
  statusNote?: string;
  officialPlatforms: string;
  officialPlatformsEn?: string;
  officialPlatformsRu?: string;
  officialLinks: ExternalLink[];
  coverUrl: string | null;
  scores: GameScores;
  mainHours: number | null;
  hasRecomp: boolean;
  recompCount: number;
  editions: EditionSummary[];
  /** Outros ids unificados neste card, para buscar também as edições deles. */
  mergedIds?: string[];
  source: 'curated-legacy' | 'metacritic-sync' | string;
}

export interface CatalogMeta {
  version: string;
  updatedAt: string;
  totalGames: number;
  withRecomp: number;
  withHltb: number;
  metacriticSyncedAt?: string;
  sourceNote: string;
}

export interface CatalogData {
  meta: CatalogMeta;
  games: CatalogGame[];
}

export interface UserGameEntry {
  status: GameStatus;
  source: SyncSource;
  updatedAt: string;
  matchedTitle?: string;
  personalRating?: number | null;
  personalNote?: string;
}

/** Jogo que a pessoa tem. É independente do status: dá para ter sem ter zerado, e vice-versa. */
export interface LibraryEntry {
  source: 'steam';
  /** Horas jogadas; null quando o jogo vem dentro de uma coletânea, que só tem o tempo total. */
  hours: number | null;
}

export interface UserState {
  entries: Record<string, UserGameEntry>;
  library?: Record<string, LibraryEntry>;
  profiles: {
    ygp?: string;
    exophase?: string;
    recompachievements?: string;
    steam?: string;
    gog?: string;
    retroachievements?: string;
    psn?: string;
    xbox?: string;
  };
  lastSyncAt?: Record<string, string>;
  dismissedMatches?: string[];
  /** Títulos zerados de antes de syncedBySource existir; só diminui. */
  syncedTitles?: string[];
  /** Títulos zerados informados por cada plataforma, inclusive os que não estão no ranking. */
  syncedBySource?: Partial<Record<SyncSource, string[]>>;
}

/** Progresso salvo fora do UserState (abas Grandes Lançamentos e Ordem Cronológica). */
export interface BackupExtras {
  watchlist: string[];
  completedReleaseIds: string[];
  timelineDoneIds: string[];
  timelineDismissedIds: string[];
}

export interface ImportedBackup {
  state: UserState;
  /** Contém só as listas presentes no arquivo: backups antigos não as têm. */
  extras: Partial<BackupExtras>;
}

export type SortByOption = 'score' | 'most_reviewed' | 'shortest' | 'newest' | 'oldest';
export type DecadeOption = 'all' | '1990s' | '2000s' | '2010s' | '2020s';

export interface FilterState {
  rankingMode: RankingMode;
  sortBy?: SortByOption;
  decade?: DecadeOption;
  topLimit: 'all' | 100;
  search: string;
  genre: string;
  platform: string;
  maxHours: number | null;
  onlyRecomp: boolean;
  onlyPtBr?: boolean;
  onlyOwned?: boolean;
  onlyOfficialMustPlay: boolean;
  hideCompleted: boolean;
  hideHidden: boolean;
  statusFilter: 'all' | GameStatus | 'completed_or_hidden';
}

export interface SyncMatchCandidate {
  externalTitle: string;
  gameId: string;
  gameTitle: string;
  gameYear?: number | null;
  gamePlatforms?: string;
  gameCoverUrl?: string | null;
  confidence: number;
  reason: 'exact' | 'normalized' | 'token';
  /** Preenchidos quando a pergunta é "você zerou?", com base no tempo jogado. */
  playedHours?: number;
  mainHours?: number;
}

export interface SyncMatchReport {
  source: SyncSource;
  /** Todas as plataformas reunidas neste relatório (ex.: "Sincronizar todas"). */
  sources?: SyncSource[];
  totalImported: number;
  autoMatched: SyncMatchCandidate[];
  needsReview: SyncMatchCandidate[];
  unmatched: string[];
  /** Jogos do ranking encontrados na biblioteca da pessoa. */
  ownedCount?: number;
  /** Marcações antigas por tempo de jogo que deixaram de contar como zeradas. */
  demotedCount?: number;
}

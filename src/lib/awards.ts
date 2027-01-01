import type { Language } from './i18n';
import { normalizeTitle } from './matching';

export interface AwardNominee {
  gameTitle: string;
  display: string;
  catalogId?: string | null;
  coverUrl?: string | null;
  developer?: string | null;
  publisher?: string | null;
  officialPlatforms?: string | null;
  hasRecomp?: boolean;
}

export interface AwardItem {
  id: string;
  year: number;
  eventId: 'tga' | 'vga' | 'bafta' | 'dice' | 'gdc' | 'gja' | 'steam' | string;
  eventName: string;
  category: string;
  isGoty: boolean;
  gameTitle: string;
  catalogId: string | null;
  coverUrl: string | null;
  developer: string;
  publisher: string;
  officialPlatforms: string | null;
  hasRecomp: boolean;
  winner?: AwardNominee | null;
  nominees?: AwardNominee[];
}

export interface AwardsCatalog {
  meta: {
    updatedAt: string;
    totalAwards: number;
    totalNominees?: number;
    events: string[];
  };
  items: AwardItem[];
}

export type AwardsIndex = Map<string, AwardItem[]>;

const EVENT_SHORT_LABELS: Record<string, string> = {
  tga: 'TGA',
  vga: 'VGA',
  bafta: 'BAFTA',
  dice: 'D.I.C.E.',
  gdc: 'GDC',
  gja: 'Golden Joystick',
  steam: 'Steam Awards',
};

const CATEGORY_PT_BR: Record<string, string> = {
  'game of the year': 'Jogo do Ano',
  'best game': 'Melhor Jogo',
  'ultimate game of the year': 'Jogo do Ano (Ultimate)',
  'ultimate game of all time': 'Melhor Jogo de Todos os Tempos',
  'ultimate hardware of all time': 'Melhor Hardware de Todos os Tempos',
  'action game of the year': 'Jogo de Ação do Ano',
  'adventure game of the year': 'Jogo de Aventura do Ano',
  'family game of the year': 'Jogo Familiar do Ano',
  'fighting game of the year': 'Jogo de Luta do Ano',
  'racing game of the year': 'Jogo de Corrida do Ano',
  'role-playing game of the year': 'RPG do Ano',
  'role-playing/massively multiplayer game of the year': 'RPG / MMO do Ano',
  'sports game of the year': 'Jogo de Esporte do Ano',
  'strategy/simulation game of the year': 'Jogo de Estratégia / Simulação do Ano',
  'mobile game of the year': 'Jogo Mobile do Ano',
  'handheld game of the year': 'Jogo Portátil do Ano',
  'handheld/mobile game of the year': 'Jogo Portátil / Mobile do Ano',
  'portable game of the year': 'Jogo Portátil do Ano',
  'online game of the year': 'Jogo Online do Ano',
  'immersive reality game of the year': 'Jogo de Realidade Imersiva (VR/AR) do Ano',
  'immersive reality technical achievement': 'Realização Técnica em Realidade Imersiva (VR/AR)',
  'pc game of the year': 'Jogo de PC do Ano',
  'console game of the year': 'Jogo de Console do Ano',
  'playstation game of the year': 'Jogo de PlayStation do Ano',
  'xbox game of the year': 'Jogo de Xbox do Ano',
  'nintendo game of the year': 'Jogo de Nintendo do Ano',
  'studio of the year': 'Estúdio do Ano',
  'developer of the year': 'Desenvolvedora do Ano',
  'content creator of the year': 'Criador de Conteúdo do Ano',
  'gaming personality of the year': 'Personalidade Gamer do Ano',
  'esports game of the year': 'Jogo de Esports do Ano',
  'esports player of the year': 'Jogador de Esports do Ano',
  'esports team of the year': 'Time de Esports do Ano',
  'esports play of the year': 'Jogada de Esports do Ano',
  'competitive game of the year': 'Jogo Competitivo do Ano',
  'competitive play of the year': 'Jogada Competitiva do Ano',
  'innovation of the year': 'Inovação do Ano',
  'ee game of the year': 'Jogo do Ano (Voto Popular EE)',
  'ee mobile game': 'Jogo Mobile (Voto Popular EE)',
  'ee mobile game of the year': 'Jogo Mobile do Ano (Voto Popular EE)',
  "ee player's choice award": 'Escolha dos Jogadores (EE)',
  'best game direction': 'Melhor Direção de Jogo',
  'best narrative': 'Melhor Narrativa',
  'best storytelling': 'Melhor Narrativa / História',
  'best art direction': 'Melhor Direção de Arte',
  'best visual design': 'Melhor Design Visual',
  'best visual art': 'Melhor Arte Visual',
  'best audio': 'Melhor Áudio',
  'best audio design': 'Melhor Design de Áudio',
  'best music/sound design': 'Melhor Música / Design de Som',
  'best score and music': 'Melhor Trilha Sonora e Música',
  'best score/music': 'Melhor Trilha Sonora e Música',
  'best score/soundtrack': 'Melhor Trilha Sonora',
  'best soundtrack': 'Melhor Trilha Sonora',
  'best performance': 'Melhor Atuação',
  'best performer': 'Melhor Atuação',
  'best gaming performance': 'Melhor Atuação em Jogos',
  'best lead performer': 'Melhor Atuação Principal',
  'best supporting performer': 'Melhor Atuação Coadjuvante',
  'performer': 'Atuação',
  'performer in a leading role': 'Atuação em Papel Principal',
  'performer in a supporting role': 'Atuação em Papel Coadjuvante',
  'best action game': 'Melhor Jogo de Ação',
  'best action/adventure': 'Melhor Jogo de Ação e Aventura',
  'best action/adventure game': 'Melhor Jogo de Ação e Aventura',
  'best action / adventure game': 'Melhor Jogo de Ação e Aventura',
  'best role playing game': 'Melhor RPG',
  'best fighting game': 'Melhor Jogo de Luta',
  'best family game': 'Melhor Jogo Familiar',
  'best sim/strategy game': 'Melhor Jogo de Simulação / Estratégia',
  'best sim / strategy game': 'Melhor Jogo de Simulação / Estratégia',
  'best strategy game': 'Melhor Jogo de Estratégia',
  'best sports/racing game': 'Melhor Jogo de Esporte / Corrida',
  'best sports / racing game': 'Melhor Jogo de Esporte / Corrida',
  'best shooter': 'Melhor Jogo de Tiro (Shooter)',
  'best multiplayer': 'Melhor Multiplayer',
  'best multiplayer game': 'Melhor Jogo Multiplayer',
  'best cooperative game': 'Melhor Jogo Cooperativo',
  'best competitive game': 'Melhor Jogo Competitivo',
  'best online experience': 'Melhor Experiência Online',
  'best independent game': 'Melhor Jogo Independente (Indie)',
  'best indie game': 'Melhor Jogo Indie',
  'best indie game - self published': 'Melhor Jogo Indie (Autopublicado)',
  'fresh indie game': 'Revelação Indie',
  'best debut': 'Melhor Estreia',
  'best debut game': 'Melhor Jogo de Estreia',
  'best debut indie game': 'Melhor Jogo Indie de Estreia',
  'best debut developer': 'Melhor Estúdio Estreante',
  'debut game': 'Jogo de Estreia',
  'best design': 'Melhor Game Design',
  'game design': 'Design de Jogo',
  'best technology': 'Melhor Tecnologia',
  'technical achievement': 'Realização Técnica',
  'outstanding technical achievement': 'Excelência em Realização Técnica',
  'artistic achievement': 'Realização Artística',
  'audio achievement': 'Realização em Áudio',
  'animation': 'Animação',
  'narrative': 'Narrativa',
  'story': 'História',
  'music': 'Música',
  'multiplayer': 'Multiplayer',
  'family': 'Família',
  'mobile': 'Mobile',
  'mobile & handheld': 'Mobile e Portáteis',
  'mobile game': 'Jogo Mobile',
  'sport': 'Esporte',
  'best mobile': 'Melhor Jogo Mobile',
  'best mobile game': 'Melhor Jogo Mobile',
  'best mobile/handheld game': 'Melhor Jogo Mobile / Portátil',
  'best handheld game': 'Melhor Jogo Portátil',
  'best vr/ar game': 'Melhor Jogo VR / AR',
  'best vr / ar game': 'Melhor Jogo VR / AR',
  'best vr game': 'Melhor Jogo VR',
  'best virtual reality game': 'Melhor Jogo de Realidade Virtual',
  'best ongoing game': 'Melhor Jogo Contínuo',
  'evolving game': 'Jogo em Evolução',
  'persistent game': 'Jogo Persistente',
  'still playing award': 'Prêmio Ainda Jogando',
  'still playing award (mobile)': 'Prêmio Ainda Jogando (Mobile)',
  'still playing award (pc & console)': 'Prêmio Ainda Jogando (PC e Console)',
  'best community support': 'Melhor Suporte à Comunidade',
  'best gaming community': 'Melhor Comunidade Gamer',
  'best adaptation': 'Melhor Adaptação',
  'best game adaptation': 'Melhor Adaptação de Jogo',
  'best game expansion': 'Melhor Expansão / DLC',
  'best game trailer': 'Melhor Trailer de Jogo',
  'best gaming hardware': 'Melhor Hardware Gamer',
  'best gaming platform': 'Melhor Plataforma Gamer',
  'best gaming moment': 'Melhor Momento nos Jogos',
  'best original game': 'Melhor Jogo Original',
  'best remake / remaster': 'Melhor Remake / Remaster',
  'best remaster': 'Melhor Remaster',
  'best early access game': 'Melhor Jogo em Acesso Antecipado',
  'best early access launch': 'Melhor Lançamento em Acesso Antecipado',
  'best fan creation': 'Melhor Criação de Fãs',
  'best user creation': 'Melhor Criação da Comunidade',
  'best student game': 'Melhor Jogo Estudantil',
  'student game award': 'Prêmio de Jogo Estudantil',
  'best streamer/broadcaster': 'Melhor Streamer',
  'best new streamer/broadcaster': 'Melhor Novo Streamer',
  'best streaming game': 'Melhor Jogo para Streaming',
  'best esports game': 'Melhor Jogo de Esports',
  'best esports athlete': 'Melhor Atleta de Esports',
  'best esports player': 'Melhor Jogador de Esports',
  'best esports team': 'Melhor Time de Esports',
  'best esports coach': 'Melhor Técnico de Esports',
  'best esports event': 'Melhor Evento de Esports',
  'best esports host': 'Melhor Apresentador de Esports',
  'best esports moment': 'Melhor Momento de Esports',
  'games for impact': 'Jogos de Impacto',
  'games for change': 'Jogos para Mudança Social',
  'game beyond entertainment': 'Jogo Além do Entretenimento',
  'social impact': 'Impacto Social',
  'social impact award': 'Prêmio de Impacto Social',
  'innovation in accessibility': 'Inovação em Acessibilidade',
  'innovation award': 'Prêmio de Inovação',
  'game innovation': 'Inovação em Jogos',
  'most anticipated game': 'Jogo Mais Aguardado',
  'most wanted game': 'Jogo Mais Desejado',
  'most wanted award': 'Prêmio Mais Desejado',
  "players' voice": 'Voz dos Jogadores',
  "player's voice": 'Voz dos Jogadores',
  'audience award': 'Prêmio do Público',
  "critics' choice": 'Escolha da Crítica',
  "critics' choice award": 'Escolha da Crítica',
  "developers' choice": 'Escolha dos Desenvolvedores',
  "streamers' choice": 'Escolha dos Streamers',
  'british game': 'Melhor Jogo Britânico',
  'original property': 'Propriedade Intelectual Original',
  'new intellectual property': 'Nova Propriedade Intelectual',
  'breakthrough': 'Revelação',
  'breakthrough award': 'Prêmio Revelação',
  'ambassador award': 'Prêmio Embaixador',
  'pioneer award': 'Prêmio Pioneiro',
  'the pioneer award': 'Prêmio Pioneiro',
  'lifetime achievement': 'Conjunto da Obra',
  'lifetime achievement award': 'Prêmio Conjunto da Obra',
  'hall of fame': 'Hall da Fama',
  'industry icon award': 'Ícone da Indústria',
  'bafta fellowship': 'BAFTA Fellowship (Homenagem)',
  'outstanding contribution': 'Contribuição Extraordinária',
  'outstanding contribution to the uk games industry': 'Contribuição Extraordinária à Indústria do Reino Unido',
  'global gaming citizens': 'Cidadãos Globais dos Games',
  'trending gamer': 'Gamer em Alta',
  'youtube - upcoming personality of the year': 'Personalidade Revelação do YouTube',
  'chinese fan game award': 'Escolha dos Fãs Chineses',
  'd.i.c.e. sprite award': 'Prêmio D.I.C.E. Sprite',
  'outstanding achievement for an independent game': 'Excelência em Jogo Independente',
  'outstanding achievement in animation': 'Excelência em Animação',
  'outstanding achievement in art direction': 'Excelência em Direção de Arte',
  'outstanding achievement in audio design': 'Excelência em Design de Áudio',
  'outstanding achievement in character': 'Excelência em Personagem',
  'outstanding achievement in game design': 'Excelência em Game Design',
  'outstanding achievement in game direction': 'Excelência em Direção de Jogo',
  'outstanding achievement in online gameplay': 'Excelência em Gameplay Online',
  'outstanding achievement in original music composition': 'Excelência em Composição Musical Original',
  'outstanding achievement in sound design': 'Excelência em Design de Som',
  'outstanding achievement in story': 'Excelência em História',
  'labor of love award': 'Feito com Carinho (Steam)',
  'the "labor of love" award': 'Feito com Carinho (Steam)',
  "the 'labor of love' award": 'Feito com Carinho (Steam)',
  'outstanding visual style award': 'Estilo Visual Excepcional (Steam)',
  'outstanding story-rich award': 'Trama Excepcional (Steam)',
  'best game you suck at award': 'Melhor Jogo que Você Joga Mal (Steam)',
  'the "best game you suck at" award': 'Melhor Jogo que Você Joga Mal (Steam)',
  'the "most innovative gameplay" award': 'Jogabilidade Mais Inovadora (Steam)',
  'the "best environment" award': 'Melhor Ambiente (Steam)',
  'the "best alternate history" award': 'Melhor História Alternativa (Steam)',
  "the 'test of time' award": 'Teste do Tempo (Steam)',
  "the 'sit back and relax' award (community created)": 'Relaxe e Aproveite (Steam)',
  "the 'boom boom' award (community created)": 'Prêmio Boom Boom (Steam)',
  "the 'defies description' award": 'Indescritível (Steam)',
  "the 'haunts my dreams' award": 'Assombra Meus Sonhos (Steam)',
  "the 'i'm not crying, there's something in my eye' award": 'Não Estou Chorando, Caiu Algo no Olho (Steam)',
  "the 'whoooaaaaaaa, dude!' award": 'Caramba, Cara! (Steam)',
  "the 'whoooaaaaaaa, dude! 2.0' award": 'Caramba, Cara! 2.0 (Steam)',
  "'the world is grim enough let's just all get along' award": 'O Mundo Já É Sombrio Demais (Steam)',
};

const CATEGORY_RU: Record<string, string> = {
  'game of the year': 'Игра года',
  'best game': 'Лучшая игра',
  'ultimate game of the year': 'Главная игра года',
  'best game direction': 'Лучшая режиссура',
  'best narrative': 'Лучший сюжет',
  'best storytelling': 'Лучшее повествование',
  'best art direction': 'Лучший арт-дирекшн',
  'best visual design': 'Лучший визуальный дизайн',
  'best audio': 'Лучший звук',
  'best audio design': 'Лучший звуковой дизайн',
  'best score and music': 'Лучший саундтрек и музыка',
  'best score/music': 'Лучший саундтрек и музыка',
  'best soundtrack': 'Лучший саундтрек',
  'best performance': 'Лучшая актёрская игра',
  'best action game': 'Лучший экшен',
  'best action/adventure': 'Лучший приключенческий экшен',
  'best action/adventure game': 'Лучший приключенческий экшен',
  'best role playing game': 'Лучшая RPG',
  'role-playing game of the year': 'RPG года',
  'action game of the year': 'Экшен года',
  'adventure game of the year': 'Приключение года',
  'best indie game': 'Лучшая инди-игра',
  'best independent game': 'Лучшая инди-игра',
  'best debut indie game': 'Лучший инди-дебют',
  'best multiplayer': 'Лучший мультиплеер',
  'best multiplayer game': 'Лучший мультиплеер',
  'best ongoing game': 'Лучшая поддерживаемая игра',
  'best family game': 'Лучшая семейная игра',
  'best fighting game': 'Лучший файтинг',
  'best sports/racing game': 'Лучшая спортивная / гоночная игра',
  'best sim/strategy game': 'Лучшая стратегия / симулятор',
  'best mobile game': 'Лучшая мобильная игра',
  'best vr/ar game': 'Лучшая VR/AR-игра',
  'most anticipated game': 'Самая ожидаемая игра',
  "players' voice": 'Выбор игроков',
  "player's voice": 'Выбор игроков',
  'audience award': 'Приз зрительских симпатий',
  'best adaptation': 'Лучшая адаптация',
  'studio of the year': 'Студия года',
  'pc game of the year': 'ПК-игра года',
  'console game of the year': 'Консольная игра года',
};

export function translateAwardCategory(category: string, lang: Language): string {
  if (lang === 'en') return category;
  const key = category.trim().toLowerCase();
  if (lang === 'ru') {
    return CATEGORY_RU[key] ?? category;
  }
  return CATEGORY_PT_BR[key] ?? category;
}

export function getAwardShortLabel(item: AwardItem, lang: Language = 'pt-BR'): string {
  const shortEv = EVENT_SHORT_LABELS[item.eventId] || item.eventName;
  if (item.isGoty) {
    return `GOTY ${shortEv} ${item.year}`;
  }
  return `${shortEv} ${item.year} (${translateAwardCategory(item.category, lang)})`;
}

let cachedWinsIndex: AwardsIndex = new Map();
let cachedNomsIndex: AwardsIndex = new Map();

function addToIndex(map: AwardsIndex, title: string, catalogId: string | null | undefined, item: AwardItem) {
  const keys = new Set<string>([normalizeTitle(title)]);
  if (catalogId) keys.add(`id:${catalogId}`);
  const stripped = normalizeTitle(title.replace(/\s*\(\d{4}\)/g, ''));
  if (stripped) keys.add(stripped);

  for (const key of keys) {
    if (!key) continue;
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
}

export function setGlobalAwardsIndex(items: AwardItem[]): AwardsIndex {
  const wins: AwardsIndex = new Map();
  const noms: AwardsIndex = new Map();
  for (const item of items) {
    if (item.winner?.gameTitle || item.gameTitle) {
      addToIndex(wins, item.winner?.gameTitle || item.gameTitle, item.winner?.catalogId ?? item.catalogId, item);
    }
    for (const nom of item.nominees ?? []) {
      if (nom?.gameTitle) {
        addToIndex(noms, nom.gameTitle, nom.catalogId, item);
      }
    }
  }
  cachedWinsIndex = wins;
  cachedNomsIndex = noms;
  return wins;
}

export function getAwardsForGame(title: string, catalogId?: string | null): AwardItem[] {
  if (cachedWinsIndex.size === 0) return [];
  if (catalogId) {
    const byId = cachedWinsIndex.get(`id:${catalogId}`);
    if (byId && byId.length > 0) return byId;
  }
  const byTitle = cachedWinsIndex.get(normalizeTitle(title));
  if (byTitle && byTitle.length > 0) return byTitle;
  const stripped = normalizeTitle(title.replace(/\s*\(\d{4}\)/g, ''));
  return cachedWinsIndex.get(stripped) ?? [];
}

export function getNominationsForGame(title: string, catalogId?: string | null): AwardItem[] {
  if (cachedNomsIndex.size === 0) return [];
  if (catalogId) {
    const byId = cachedNomsIndex.get(`id:${catalogId}`);
    if (byId && byId.length > 0) return byId;
  }
  const byTitle = cachedNomsIndex.get(normalizeTitle(title));
  if (byTitle && byTitle.length > 0) return byTitle;
  const stripped = normalizeTitle(title.replace(/\s*\(\d{4}\)/g, ''));
  return cachedNomsIndex.get(stripped) ?? [];
}

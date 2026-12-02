export const ROUTES = {
  INDEX: '/',
  CREATE_LINEUP: '/create-lineup',
  CREATE_FORMATION: '/create-formation',
  MATCHES: '/matches',
  CAREER: '/career',
  HIGHER_LOWER: '/higher-lower',
  GRID: '/grid',
  QUICK_QUIZ: '/quiz',
  PARTY: '/party',
  PARTY_ROOM: '/party/:code',
  MATCH: '/match/:gameId/:side',
  GUESS: '/guess',
  GUESS_ID: '/guess/:id',
} as const;

export const guessPath = (id: string) => `${ROUTES.GUESS}/${encodeURIComponent(id)}`;

export const partyPath = (code: string) => `/party/${code.toUpperCase()}`;

export const matchPath = (gameId: number, side: 'home' | 'away') => `/match/${gameId}/${side}`;

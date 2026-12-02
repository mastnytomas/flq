export const ROUTES = {
  INDEX: '/',
  CREATE_LINEUP: '/create-lineup',
  CREATE_FORMATION: '/create-formation',
  MATCHES: '/matches',
  CAREER: '/career',
  HIGHER_LOWER: '/higher-lower',
  GRID: '/grid',
  MATCH: '/match/:gameId/:side',
  GUESS: '/guess',
  GUESS_ID: '/guess/:id',
} as const;

export const guessPath = (id: string) => `${ROUTES.GUESS}/${encodeURIComponent(id)}`;

export const matchPath = (gameId: number, side: 'home' | 'away') => `/match/${gameId}/${side}`;

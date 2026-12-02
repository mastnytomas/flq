import type { Formation } from '../types';

// Nastav VITE_API_URL v .env (viz .env.example); výchozí je lokální Flask backend.
const SERVER_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');

// API Endpoints
const API_ENDPOINTS = {
  // Data endpoints (uživatelské lineupy)
  SAVE_DATA: `${SERVER_URL}/api/data/save`,
  LOAD_DATA: `${SERVER_URL}/api/data/load`,
  GET_LINEUP: (id: string) => `${SERVER_URL}/api/data/${id}`,
  UPDATE_LINEUP: (id: string) => `${SERVER_URL}/api/data/${id}`,
  DELETE_LINEUP: (id: string) => `${SERVER_URL}/api/data/${id}`,

  // Skutečné zápasy (fb_* tabulky naplněné pipeline)
  GAME_COMPETITIONS: `${SERVER_URL}/api/games/competitions`,
  GAMES: `${SERVER_URL}/api/games`,
  GAME_RANDOM: `${SERVER_URL}/api/games/random`,
  CAREER_PUZZLE: `${SERVER_URL}/api/quiz/career`,
  HIGHER_LOWER: `${SERVER_URL}/api/quiz/higher-lower`,
  GRID: `${SERVER_URL}/api/quiz/grid`,
  GRID_CHECK: `${SERVER_URL}/api/quiz/grid/check`,
  GRID_SOLUTIONS: `${SERVER_URL}/api/quiz/grid/solutions`,
  QUESTIONS: `${SERVER_URL}/api/quiz/questions`,
  ROOMS: `${SERVER_URL}/api/rooms`,
  PLAYER_SEARCH: `${SERVER_URL}/api/quiz/players/search`,
  GAME_LINEUP: (gameId: number, side: string) => `${SERVER_URL}/api/games/${gameId}/lineup/${side}`,
};

const PLAYER_POSITIONS: {
  value: string;
  players: Record<string, { top: string; left: string }>;
}[] = [
  {
    value: '4-3-3',
    players: {
      GK: { top: '50%', left: '16%' },
      CB1: { top: '40%', left: '25%' },
      CB2: { top: '60%', left: '25%' },
      LB: { top: '20%', left: '25%' },
      RB: { top: '80%', left: '25%' },
      CM1: { top: '30%', left: '45%' },
      CM2: { top: '50%', left: '45%' },
      CM3: { top: '70%', left: '45%' },
      LW: { top: '20%', left: '72%' },
      ST: { top: '50%', left: '72%' },
      RW: { top: '80%', left: '72%' },
    },
  },
  {
    value: '4-4-2',
    players: {
      GK: { top: '50%', left: '16%' },
      CB1: { top: '40%', left: '25%' },
      CB2: { top: '60%', left: '25%' },
      LB: { top: '20%', left: '25%' },
      RB: { top: '80%', left: '25%' },
      CM1: { top: '40%', left: '45%' },
      CM2: { top: '60%', left: '45%' },
      RM: { top: '80%', left: '45%' },
      LM: { top: '20%', left: '45%' },
      ST1: { top: '40%', left: '72%' },
      ST2: { top: '60%', left: '72%' },
    },
  },
];

const FORMATIONS: Formation[] = [
  {
    value: '4-3-3',
    players: ['GK', 'CB1', 'CB2', 'RB', 'LB', 'CM1', 'CM2', 'CM3', 'LW', 'ST', 'RW'],
  },
  {
    value: '4-4-2',
    players: ['GK', 'CB1', 'CB2', 'RB', 'LB', 'CM1', 'CM2', 'LM', 'RM', 'ST1', 'ST2'],
  },
];

export { API_ENDPOINTS, FORMATIONS, PLAYER_POSITIONS, SERVER_URL };

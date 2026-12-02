import { API_ENDPOINTS } from '../config/config';
import type { Squad } from '../types';

export type Side = 'home' | 'away';

export interface Competition {
  id: string;
  name: string;
  country: string | null;
  type: string | null;
  featured: boolean;
  games: number;
  seasons: { value: number; label: string }[];
}

export interface GameTeam {
  id: number;
  name: string;
  formation: string | null;
}

export interface GameSummary {
  id: number;
  competitionId: string;
  competition: string;
  season: number;
  seasonLabel: string;
  round: string | null;
  date: string | null;
  home: GameTeam;
  away: GameTeam;
  score: string | null;
}

export interface GamesPage {
  data: GameSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface GamesQuery {
  competition?: string;
  season?: number;
  q?: string;
  page?: number;
  pageSize?: number;
}

const getJson = async <T>(url: string, signal?: AbortSignal): Promise<T> => {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Server vrátil chybu ${response.status}`);
  return response.json() as Promise<T>;
};

export const fetchCompetitions = async (signal?: AbortSignal) =>
  (await getJson<{ data: Competition[] }>(API_ENDPOINTS.GAME_COMPETITIONS, signal)).data;

export const fetchGames = (query: GamesQuery, signal?: AbortSignal) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  return getJson<GamesPage>(`${API_ENDPOINTS.GAMES}?${params}`, signal);
};

export const fetchRandomGame = async (competition?: string) => {
  const url = competition
    ? `${API_ENDPOINTS.GAME_RANDOM}?competition=${encodeURIComponent(competition)}`
    : API_ENDPOINTS.GAME_RANDOM;
  return (await getJson<{ data: { id: number; side: Side } }>(url)).data;
};

export const fetchGameLineup = async (gameId: number, side: Side) =>
  (await getJson<{ data: Squad }>(API_ENDPOINTS.GAME_LINEUP(gameId, side))).data;

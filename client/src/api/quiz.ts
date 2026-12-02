import { API_ENDPOINTS } from '../config/config';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'czech';
export type PuzzleMode = 'random' | 'daily';

export interface CareerStep {
  team: string;
  clubId: number | null;
  from: number | null;
  to: number | null;
}

export interface Hint {
  key: string;
  label: string;
  value: string | number;
}

export interface CareerPuzzle {
  mode: PuzzleMode;
  difficulty: Difficulty;
  date: string | null;
  career: CareerStep[];
  hints: Hint[];
  answer: { id: number; name: string; imageUrl: string | null; highestMarketValue: number | null };
}

export interface PlayerOption {
  id: number;
  name: string;
  country: string | null;
  born: number | null;
}

const getJson = async <T>(url: string, signal?: AbortSignal): Promise<T> => {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Server vrátil chybu ${response.status}`);
  return response.json() as Promise<T>;
};

export const fetchCareerPuzzle = async (
  difficulty: Difficulty,
  mode: PuzzleMode,
  exclude: number[] = [],
) => {
  const params = new URLSearchParams({ difficulty, mode });
  if (exclude.length) params.set('exclude', exclude.slice(-50).join(','));
  return (await getJson<{ data: CareerPuzzle }>(`${API_ENDPOINTS.CAREER_PUZZLE}?${params}`)).data;
};

export const searchPlayers = async (q: string, signal?: AbortSignal) =>
  (
    await getJson<{ data: PlayerOption[] }>(
      `${API_ENDPOINTS.PLAYER_SEARCH}?q=${encodeURIComponent(q)}`,
      signal,
    )
  ).data;

export type HigherLowerCategory = 'market' | 'czech' | 'transfer';

export interface HigherLowerItem {
  key: string;
  playerId: number | null;
  title: string;
  subtitle: string;
  detail: string | null;
  imageUrl: string | null;
  value: number;
}

export const fetchHigherLower = async (category: HigherLowerCategory) =>
  (
    await getJson<{ data: { category: string; metric: string; items: HigherLowerItem[] } }>(
      `${API_ENDPOINTS.HIGHER_LOWER}?category=${category}`,
    )
  ).data;

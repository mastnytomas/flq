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

export type GridVariant = 'world' | 'czech';

export interface GridClub {
  id: string;
  name: string;
  logoUrl: string | null;
}

export interface ClubGridPuzzle {
  variant: GridVariant;
  mode: PuzzleMode;
  date: string | null;
  rows: GridClub[];
  cols: GridClub[];
  /** Počet správných odpovědí pro každé políčko [řádek][sloupec]. */
  answers: number[][];
}

export const fetchGrid = async (variant: GridVariant, mode: PuzzleMode) =>
  (
    await getJson<{ data: ClubGridPuzzle }>(
      `${API_ENDPOINTS.GRID}?${new URLSearchParams({ variant, mode })}`,
    )
  ).data;

export const checkGridGuess = async (row: string, col: string, player: number) =>
  (
    await getJson<{ data: { correct: boolean; answers: number } }>(
      `${API_ENDPOINTS.GRID_CHECK}?${new URLSearchParams({ row, col, player: String(player) })}`,
    )
  ).data;

export const fetchGridSolutions = async (row: string, col: string) =>
  (
    await getJson<{ data: Pick<PlayerOption, 'id' | 'name'>[] }>(
      `${API_ENDPOINTS.GRID_SOLUTIONS}?${new URLSearchParams({ row, col })}`,
    )
  ).data;

export type QuestionType = 'market' | 'career' | 'shared' | 'transfer';

export interface QuestionOption {
  id: string;
  label: string;
  sub: string | null;
  imageUrl: string | null;
}

/** Otázka s výběrem odpovědí; `answer` a `explanation` chybí, dokud server odpověď neodkryje. */
export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  detail: string[];
  imageUrl: string | null;
  options: QuestionOption[];
  answer?: string;
  explanation?: string;
}

export const fetchQuestions = async (count = 10) =>
  (await getJson<{ data: Question[] }>(`${API_ENDPOINTS.QUESTIONS}?count=${count}`)).data;

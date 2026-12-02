import { API_ENDPOINTS } from '../config/config';
import type { ClubGridPuzzle, GridVariant, Question } from './quiz';

export type RoomMode = 'quiz' | 'grid';
export type RoomPhase = 'lobby' | 'question' | 'reveal' | 'playing' | 'finished';

export interface RoomPlayer {
  id: string;
  name: string;
  score: number;
  correct: number;
  online: boolean;
  answered: boolean;
  /** Body získané v právě vyhodnocené otázce. */
  gain: number | null;
}

export interface RoomSettings {
  rounds: number;
  variant: GridVariant;
}

export interface GridLogEntry {
  by: string;
  name: string;
  cell: string;
  correct: boolean;
  at: number;
}

export interface RoomState {
  code: string;
  mode: RoomMode;
  phase: RoomPhase;
  version: number;
  settings: RoomSettings;
  you: string;
  hostId: string;
  remainingMs: number | null;
  players: RoomPlayer[];
  question?: Question & { index: number; total: number };
  yourAnswer?: string | null;
  reveal?: { answer: string; explanation: string; picks: Record<string, string> };
  grid?: Pick<ClubGridPuzzle, 'rows' | 'cols' | 'answers' | 'variant'> & {
    cells: Record<string, { playerId: number; name: string; by: string }>;
    guessesLeft: number;
    log: GridLogEntry[];
  };
  lastGuess?: { correct: boolean };
}

/** Chyba z API místností – nese HTTP status (404 = místnost neexistuje, 403 = nejsi členem). */
export class RoomApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const request = async <T>(path: string, init: RequestInit & { token?: string } = {}) => {
  const { token, ...rest } = init;
  const response = await fetch(`${API_ENDPOINTS.ROOMS}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'X-Room-Token': token } : {}),
    },
  });
  const body = (await response.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!response.ok)
    throw new RoomApiError(body.error ?? `Chyba serveru ${response.status}`, response.status);
  return body.data as T;
};

type Joined = { code: string; token: string; state: RoomState };

export const createRoom = (mode: RoomMode, name: string, settings: Partial<RoomSettings>) =>
  request<Joined>('', { method: 'POST', body: JSON.stringify({ mode, name, settings }) });

export const joinRoom = (code: string, name: string) =>
  request<Joined>(`/${code}/join`, { method: 'POST', body: JSON.stringify({ name }) });

export const getRoom = (code: string, token: string) => request<RoomState>(`/${code}`, { token });

export const startRoom = (code: string, token: string) =>
  request<RoomState>(`/${code}/start`, { method: 'POST', token });

export const answerRoom = (code: string, token: string, option: string) =>
  request<RoomState>(`/${code}/answer`, {
    method: 'POST',
    token,
    body: JSON.stringify({ option }),
  });

export const guessRoom = (
  code: string,
  token: string,
  row: number,
  col: number,
  playerId: number,
) =>
  request<RoomState>(`/${code}/guess`, {
    method: 'POST',
    token,
    body: JSON.stringify({ row, col, playerId }),
  });

export const leaveRoom = (code: string, token: string) =>
  request<object>(`/${code}/leave`, { method: 'POST', token });

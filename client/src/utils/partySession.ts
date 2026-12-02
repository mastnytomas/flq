import { readJson, writeJson } from './storage';

/*
 * Token hráče v místnosti držíme v sessionStorage: přežije obnovení stránky,
 * ale každá karta prohlížeče je samostatný hráč (hodí se i pro hru na jednom PC).
 */
const tokenKey = (code: string) => `party-token-${code.toUpperCase()}`;
const NAME_KEY = 'party-name';

export const getRoomToken = (code: string): string | null => {
  try {
    return sessionStorage.getItem(tokenKey(code));
  } catch {
    return null;
  }
};

export const setRoomToken = (code: string, token: string) => {
  try {
    sessionStorage.setItem(tokenKey(code), token);
  } catch {
    // Bez úložiště se po obnovení stránky jen znovu připojíš.
  }
};

export const clearRoomToken = (code: string) => {
  try {
    sessionStorage.removeItem(tokenKey(code));
  } catch {
    // nic
  }
};

export const getPartyName = () => readJson<string>(NAME_KEY) ?? '';
export const setPartyName = (name: string) => writeJson(NAME_KEY, name);

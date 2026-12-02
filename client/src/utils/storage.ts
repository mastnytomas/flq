/** localStorage může v anonymním režimu nebo při zablokovaných cookies vyhazovat výjimky. */
export const readJson = <T>(key: string): T | undefined => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
};

export const writeJson = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Postup hry se jen neuloží – hra funguje dál.
  }
};

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Na dotykových zařízeních otevře systémové sdílení, jinak text zkopíruje do schránky. */
export const shareText = async (text: string): Promise<ShareOutcome> => {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (touch && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
};

/** Odkaz na stránku hry pro sdílený text. */
export const appLink = (path: string) => `${window.location.origin}${path}`;

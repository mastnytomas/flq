import { useCallback, useEffect, useState } from 'react';
import { getRoom, RoomApiError, type RoomState } from '../api/party';

const POLL_MS = 1000;

interface Snapshot {
  state: RoomState;
  /** Kdy klient stav dostal – z toho a `remainingMs` se počítá odpočet bez závislosti na hodinách serveru. */
  receivedAt: number;
}

/**
 * Stav místnosti s pravidelným dotazováním serveru (polling).
 * Starší odpověď nikdy nepřepíše novější stav (porovnává se `version`).
 */
export const usePartyRoom = (code: string, token: string | null) => {
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [failure, setFailure] = useState<{ token: string; error: RoomApiError }>();

  const apply = useCallback((state: RoomState) => {
    setSnapshot((prev) =>
      prev && prev.state.code === state.code && prev.state.version > state.version
        ? prev
        : { state, receivedAt: Date.now() },
    );
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const poll = () =>
      getRoom(code, token)
        .then((state) => {
          if (cancelled) return;
          apply(state);
          setFailure(undefined);
        })
        .catch((e: unknown) => {
          if (!cancelled && e instanceof RoomApiError) setFailure({ token, error: e });
        });
    poll();
    const timer = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [code, token, apply]);

  const state = snapshot?.state.code === code.toUpperCase() ? snapshot.state : undefined;
  const deadline =
    state && snapshot && state.remainingMs !== null
      ? snapshot.receivedAt + state.remainingMs
      : null;
  const error = failure && failure.token === token ? failure.error : undefined;
  return { state, deadline, error, apply };
};

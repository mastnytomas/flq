import { useEffect, useState } from 'react';

/** Zbývající milisekundy do `deadline` (epoch ms); přepočítává se několikrát za sekundu. */
export const useCountdown = (deadline: number | null, tickMs = 200) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === null) return;
    const timer = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(timer);
  }, [deadline, tickMs]);
  return deadline === null ? null : Math.max(0, deadline - now);
};

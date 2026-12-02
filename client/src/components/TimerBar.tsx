interface TimerBarProps {
  /** Zbývající čas v ms, `null` = časomíra neběží. */
  remainingMs: number | null;
  totalMs: number;
}

/** Plochý ukazatel zbývajícího času s odpočtem v sekundách. */
const TimerBar = ({ remainingMs, totalMs }: TimerBarProps) => {
  const ratio = remainingMs === null ? 0 : Math.min(1, remainingMs / totalMs);
  const seconds = remainingMs === null ? 0 : Math.ceil(remainingMs / 1000);
  return (
    <div className='timer' role='timer' aria-label={`Zbývá ${seconds} s`}>
      <div className='timer-track'>
        <div
          className={`timer-fill${ratio < 0.25 ? ' low' : ''}`}
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
      <span className='timer-seconds' aria-hidden='true'>
        {seconds}
      </span>
    </div>
  );
};

export default TimerBar;

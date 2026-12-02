import { CrownFilled } from '@ant-design/icons';
import type { RoomState } from '../../api/party';

interface ScoreboardProps {
  state: RoomState;
  /** Co ukazovat jako skóre: body (kvíz), nebo počet vyplněných políček (mřížka). */
  unit?: string;
}

/** Průběžné pořadí hráčů v místnosti. */
const Scoreboard = ({ state, unit = 'b.' }: ScoreboardProps) => (
  <ol className='scoreboard' aria-label='Pořadí hráčů'>
    {state.players.map((p, i) => (
      <li key={p.id} className={`scoreboard-row${p.id === state.you ? ' me' : ''}`}>
        <span className='scoreboard-rank'>{i + 1}.</span>
        <span className={`presence${p.online ? ' online' : ''}`} aria-hidden='true' />
        <span className='scoreboard-name'>
          {p.name}
          {p.id === state.hostId && <CrownFilled className='host-icon' aria-label='zakladatel' />}
          {p.id === state.you && <span className='scoreboard-you'> (ty)</span>}
        </span>
        {p.gain ? <span className='scoreboard-gain'>+{p.gain}</span> : null}
        <span className='scoreboard-score'>
          {p.score} {unit}
        </span>
      </li>
    ))}
  </ol>
);

export default Scoreboard;

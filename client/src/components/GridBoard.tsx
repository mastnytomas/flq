import { Statistic } from 'antd';
import type { GridClub } from '../api/quiz';
import { answersLabel, cellKey, type GridCell } from '../utils/grid';

export interface FilledCell {
  name: string;
  /** Kdo políčko vyplnil (ve společné mřížce). */
  by?: string;
}

const ClubLabel = ({ club }: { club: GridClub }) => (
  <div className='grid-club'>
    {club.logoUrl && (
      <img
        src={club.logoUrl}
        alt=''
        onError={(e) => {
          e.currentTarget.style.display = 'none';
        }}
      />
    )}
    <span>{club.name}</span>
  </div>
);

interface GridBoardProps {
  rows: GridClub[];
  cols: GridClub[];
  /** Počet správných odpovědí v každém políčku [řádek][sloupec]. */
  answers: number[][];
  cells: Record<string, FilledCell>;
  guessesLeft: number;
  /** Hra skončila: prázdná políčka ukazují řešení a nejdou otevřít. */
  over: boolean;
  solutions?: Record<string, { id: number; name: string }[]>;
  onPick: (cell: GridCell) => void;
}

/** Mřížka 3 × 3 klubů – sdílená samostatnou i společnou (co-op) mřížkou. */
const GridBoard = ({
  rows,
  cols,
  answers,
  cells,
  guessesLeft,
  over,
  solutions,
  onPick,
}: GridBoardProps) => (
  <div className='club-grid' role='grid' aria-label='Mřížka klubů'>
    <div role='row' className='club-grid-row'>
      <div className='grid-corner' role='columnheader'>
        <Statistic title='Pokusy' value={guessesLeft} />
      </div>
      {cols.map((club) => (
        <div key={club.id} role='columnheader' className='grid-header'>
          <ClubLabel club={club} />
        </div>
      ))}
    </div>
    {rows.map((rowClub, row) => (
      <div key={rowClub.id} role='row' className='club-grid-row'>
        <div role='rowheader' className='grid-header'>
          <ClubLabel club={rowClub} />
        </div>
        {cols.map((colClub, col) => {
          const key = cellKey({ row, col });
          const filled = cells[key];
          const label = `${rowClub.name} a ${colClub.name}`;
          return (
            <div key={colClub.id} role='gridcell'>
              {filled ? (
                <div className='grid-cell grid-cell-correct' aria-label={label}>
                  <strong>{filled.name}</strong>
                  {filled.by && <span className='grid-cell-by'>{filled.by}</span>}
                </div>
              ) : over ? (
                <div className='grid-cell grid-cell-missed' aria-label={label}>
                  {solutions?.[key]?.slice(0, 3).map((p) => (
                    <span key={p.id}>{p.name}</span>
                  ))}
                </div>
              ) : (
                <button
                  type='button'
                  className='grid-cell'
                  aria-label={`Hráč pro ${label}`}
                  onClick={() => onPick({ row, col })}
                >
                  <span className='grid-cell-hint'>{answersLabel(answers[row][col])}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    ))}
  </div>
);

export default GridBoard;

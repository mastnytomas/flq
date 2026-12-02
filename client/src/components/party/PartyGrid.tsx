import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { App, Card, Modal, Spin, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { guessRoom, type RoomState } from '../../api/party';
import { fetchGridSolutions, type PlayerOption } from '../../api/quiz';
import { cellKey, type GridCell } from '../../utils/grid';
import GridBoard, { type FilledCell } from '../GridBoard';
import PlayerSearch from '../PlayerSearch';
import Scoreboard from './Scoreboard';

interface PartyGridProps {
  state: RoomState;
  token: string;
  onState: (state: RoomState) => void;
}

/** Společná mřížka: tým vyplňuje jednu mřížku se sdílenými pokusy. */
const PartyGrid = ({ state, token, onState }: PartyGridProps) => {
  const { message } = App.useApp();
  const [active, setActive] = useState<GridCell>();
  const [checking, setChecking] = useState(false);
  const [solutions, setSolutions] = useState<{
    key: string;
    data: Record<string, { id: number; name: string }[]>;
  }>();
  const grid = state.grid;
  const over = state.phase === 'finished';
  // Řešení patří ke konkrétní mřížce (po „Nové mřížce“ se načtou znovu).
  const gridKey = grid ? [...grid.rows, ...grid.cols].map((c) => c.id).join(',') : '';

  const cells = useMemo<Record<string, FilledCell>>(
    () =>
      Object.fromEntries(
        Object.entries(grid?.cells ?? {}).map(([key, c]) => [key, { name: c.name, by: c.by }]),
      ),
    [grid?.cells],
  );

  useEffect(() => {
    if (!over || !grid || solutions?.key === gridKey) return;
    let cancelled = false;
    const all = grid.rows.flatMap((_, row) => grid.cols.map((_, col) => ({ row, col })));
    Promise.all(all.map((c) => fetchGridSolutions(grid.rows[c.row].id, grid.cols[c.col].id)))
      .then((lists) => {
        if (!cancelled)
          setSolutions({
            key: gridKey,
            data: Object.fromEntries(all.map((c, i) => [cellKey(c), lists[i]])),
          });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [over, grid, gridKey, solutions?.key]);

  if (!grid) return null;

  const guess = async (player: PlayerOption) => {
    if (!active || checking) return;
    setChecking(true);
    try {
      const next = await guessRoom(state.code, token, active.row, active.col, player.id);
      onState(next);
      if (next.lastGuess?.correct) message.success(`${player.name} – správně!`);
      else message.error(`${player.name} za oba kluby nehrál.`);
      setActive(undefined);
    } catch (e) {
      message.warning(e instanceof Error ? e.message : 'Tip se nepodařilo odeslat');
    } finally {
      setChecking(false);
    }
  };

  const clubName = (key: string) => {
    const [row, col] = key.split('-').map(Number);
    return `${grid.rows[row]?.name} × ${grid.cols[col]?.name}`;
  };

  return (
    <div className='party-game'>
      <div className='grid-layout party-main'>
        <GridBoard
          rows={grid.rows}
          cols={grid.cols}
          answers={grid.answers}
          cells={cells}
          guessesLeft={grid.guessesLeft}
          over={over}
          solutions={solutions?.key === gridKey ? solutions.data : undefined}
          onPick={(cell) => {
            // Políčko mezitím mohl vyplnit spoluhráč.
            if (!grid.cells[cellKey(cell)]) setActive(cell);
          }}
        />
      </div>
      <div className='party-side'>
        <Card size='small' title='Tým'>
          <Scoreboard state={state} unit='✓' />
        </Card>
        <Card size='small' title='Poslední tipy'>
          {grid.log.length === 0 ? (
            <Typography.Text type='secondary'>Zatím nikdo netipoval.</Typography.Text>
          ) : (
            <ul className='activity'>
              {grid.log.slice(0, 8).map((entry) => (
                <li key={`${entry.at}-${entry.cell}-${entry.name}`}>
                  {entry.correct ? (
                    <CheckOutlined className='activity-ok' aria-label='správně' />
                  ) : (
                    <CloseOutlined className='activity-bad' aria-label='špatně' />
                  )}
                  <span>
                    <strong>{entry.by}</strong>: {entry.name}
                    <span className='activity-cell'>{clubName(entry.cell)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Modal
        open={!!active && !over}
        onCancel={() => setActive(undefined)}
        footer={null}
        destroyOnHidden
        title={active ? `${grid.rows[active.row].name} × ${grid.cols[active.col].name}` : undefined}
      >
        <Typography.Paragraph type='secondary'>
          Hráč, který působil v obou klubech. Týmu zbývá pokusů: {grid.guessesLeft}.
        </Typography.Paragraph>
        <Spin spinning={checking}>
          <PlayerSearch onPick={guess} focusOnMount />
        </Spin>
      </Modal>
    </div>
  );
};

export default PartyGrid;

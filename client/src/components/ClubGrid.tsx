import { App, Button, Flex, Modal, Result, Segmented, Spin, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  checkGridGuess,
  type ClubGridPuzzle,
  fetchGrid,
  fetchGridSolutions,
  type GridVariant,
  type PlayerOption,
  type PuzzleMode,
} from '../api/quiz';
import { readJson, writeJson } from '../utils/storage';
import { appLink } from '../utils/share';
import PlayerSearch from './PlayerSearch';
import { cellKey, type GridCell } from '../utils/grid';
import GridBoard from './GridBoard';
import ShareButton from './ShareButton';

const MAX_GUESSES = 9;
const VARIANTS: { value: GridVariant; label: string }[] = [
  { value: 'world', label: 'Evropské kluby' },
  { value: 'czech', label: 'Česká liga' },
];

type Guessed = Pick<PlayerOption, 'id' | 'name'>;
interface Progress {
  /** Uhodnutí hráči podle klíče „řádek-sloupec“. */
  cells: Record<string, Guessed>;
  guessesLeft: number;
}

const dailyKey = (g: ClubGridPuzzle) => `grid-daily-${g.date}-${g.variant}`;
const emptyProgress = (): Progress => ({ cells: {}, guessesLeft: MAX_GUESSES });

/** Mód „Fotbalová mřížka“: do každého políčka hráč, který hrál za oba kluby. */
const ClubGrid = () => {
  const { message } = App.useApp();
  const [params, setParams] = useSearchParams();
  const variant = (params.get('variant') as GridVariant) || 'world';
  const mode: PuzzleMode = params.get('mode') === 'random' ? 'random' : 'daily';

  const [round, setRound] = useState(0);
  const requestKey = `${variant}|${mode}|${round}`;
  const [loaded, setLoaded] = useState<{ key: string; grid?: ClubGridPuzzle; error?: string }>();
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [active, setActive] = useState<GridCell>();
  const [checking, setChecking] = useState(false);
  const [solutions, setSolutions] = useState<Record<string, Guessed[]>>();

  const grid = loaded?.key === requestKey ? loaded.grid : undefined;
  const loading = loaded?.key !== requestKey;

  useEffect(() => {
    let cancelled = false;
    fetchGrid(variant, mode)
      .then((g) => {
        if (cancelled) return;
        // Denní mřížku lze hrát jen jednou – obnovíme rozehranou hru.
        setProgress(
          g.mode === 'daily'
            ? (readJson<Progress>(dailyKey(g)) ?? emptyProgress())
            : emptyProgress(),
        );
        setSolutions(undefined);
        setActive(undefined);
        setLoaded({ key: requestKey, grid: g });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setLoaded({ key: requestKey, error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [variant, mode, requestKey]);

  const filled = Object.keys(progress.cells).length;
  const over = progress.guessesLeft <= 0 || filled === MAX_GUESSES;

  // Po konci hry načti nejznámější správné odpovědi pro všechna políčka.
  useEffect(() => {
    if (!over || !grid || solutions) return;
    let cancelled = false;
    const cells = grid.rows.flatMap((_, row) => grid.cols.map((_, col) => ({ row, col })));
    Promise.all(cells.map((c) => fetchGridSolutions(grid.rows[c.row].id, grid.cols[c.col].id)))
      .then((lists) => {
        if (!cancelled)
          setSolutions(Object.fromEntries(cells.map((c, i) => [cellKey(c), lists[i]])));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [over, grid, solutions]);

  const save = (next: Progress) => {
    setProgress(next);
    if (grid?.mode === 'daily') writeJson(dailyKey(grid), next);
  };

  const guess = async (player: PlayerOption) => {
    if (!grid || !active || checking) return;
    if (Object.values(progress.cells).some((p) => p.id === player.id)) {
      message.warning(`${player.name} už v mřížce je – každého hráče lze použít jen jednou.`);
      return;
    }
    setChecking(true);
    try {
      const { correct } = await checkGridGuess(
        grid.rows[active.row].id,
        grid.cols[active.col].id,
        player.id,
      );
      const next: Progress = {
        guessesLeft: progress.guessesLeft - 1,
        cells: correct
          ? { ...progress.cells, [cellKey(active)]: { id: player.id, name: player.name } }
          : progress.cells,
      };
      save(next);
      if (correct) message.success(`${player.name} – správně!`);
      else message.error(`${player.name} za oba kluby nehrál.`);
      setActive(undefined);
    } catch {
      message.error('Tip se nepodařilo ověřit. Běží server?');
    } finally {
      setChecking(false);
    }
  };

  const shareResult = () => {
    if (!grid) return '';
    const label = VARIANTS.find((v) => v.value === grid.variant)?.label;
    const rows = grid.rows.map((_, row) =>
      grid.cols.map((_, col) => (progress.cells[cellKey({ row, col })] ? '🟩' : '⬛')).join(''),
    );
    return [
      ['⚽ FLQ Fotbalová mřížka', grid.date, `(${label})`].filter(Boolean).join(' '),
      `${filled}/9`,
      ...rows,
      appLink(`/grid?variant=${grid.variant}`),
    ].join('\n');
  };

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) next.set(k, v);
    setParams(next, { replace: true });
  };

  return (
    <>
      <h1 className='page-title'>Fotbalová mřížka</h1>
      <Typography.Paragraph type='secondary' style={{ textAlign: 'center', marginTop: -16 }}>
        Do každého políčka napiš hráče, který hrál za klub v řádku i ve sloupci. Máš {MAX_GUESSES}{' '}
        pokusů a každého hráče můžeš použít jen jednou.
      </Typography.Paragraph>

      <Flex gap={12} wrap justify='center' style={{ marginBottom: 24 }}>
        <Segmented options={VARIANTS} value={variant} onChange={(v) => update({ variant: v })} />
        <Segmented
          options={[
            { value: 'daily', label: 'Denní výzva' },
            { value: 'random', label: 'Náhodná' },
          ]}
          value={mode}
          onChange={(v) => update({ mode: v })}
        />
      </Flex>

      {loading ? (
        <Spin size='large' className='page-spinner' />
      ) : !grid ? (
        <Result
          status='warning'
          title='Mřížku se nepodařilo načíst'
          subTitle={loaded?.error}
          extra={<Button onClick={() => setRound((r) => r + 1)}>Zkusit znovu</Button>}
        />
      ) : (
        <div className='grid-layout'>
          <GridBoard
            rows={grid.rows}
            cols={grid.cols}
            answers={grid.answers}
            cells={progress.cells}
            guessesLeft={progress.guessesLeft}
            over={over}
            solutions={solutions}
            onPick={setActive}
          />

          {over && (
            <Result
              status={filled === MAX_GUESSES ? 'success' : 'info'}
              title={filled === MAX_GUESSES ? 'Perfektní mřížka!' : `Hotovo – ${filled} / 9`}
              subTitle='V prázdných políčkách vidíš nejznámější správné odpovědi.'
              extra={
                <Flex gap={8} wrap justify='center'>
                  <ShareButton type='primary' getText={shareResult} />
                  {mode === 'random' ? (
                    <Button onClick={() => setRound((r) => r + 1)}>Nová mřížka</Button>
                  ) : (
                    <Button onClick={() => update({ mode: 'random' })}>Hrát náhodnou mřížku</Button>
                  )}
                </Flex>
              }
            />
          )}
          {!over && (
            <Flex justify='center' style={{ marginTop: 16 }}>
              <Button type='link' danger onClick={() => save({ ...progress, guessesLeft: 0 })}>
                Vzdát se a ukázat řešení
              </Button>
            </Flex>
          )}
        </div>
      )}

      <Modal
        open={!!active && !!grid}
        onCancel={() => setActive(undefined)}
        footer={null}
        destroyOnHidden
        title={
          active && grid
            ? `${grid.rows[active.row].name} × ${grid.cols[active.col].name}`
            : undefined
        }
      >
        <Typography.Paragraph type='secondary'>
          Hráč, který působil v obou klubech. Zbývá pokusů: {progress.guessesLeft}.
        </Typography.Paragraph>
        <Spin spinning={checking}>
          <PlayerSearch onPick={guess} focusOnMount />
        </Spin>
      </Modal>
    </>
  );
};

export default ClubGrid;

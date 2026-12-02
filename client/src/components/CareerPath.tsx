import {
  AutoComplete,
  Button,
  Card,
  Flex,
  Image,
  Result,
  Segmented,
  Spin,
  Statistic,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  type CareerPuzzle,
  type Difficulty,
  fetchCareerPuzzle,
  type PlayerOption,
  type PuzzleMode,
  searchPlayers,
} from '../api/quiz';
import { readJson, writeJson } from '../utils/storage';

const MAX_GUESSES = 6;
const DIFFICULTY_OPTIONS: { value: Difficulty; label: string }[] = [
  { value: 'easy', label: 'Hvězdy' },
  { value: 'medium', label: 'Střední' },
  { value: 'hard', label: 'Těžká' },
  { value: 'czech', label: 'Čeští hráči' },
];

type Guess = Pick<PlayerOption, 'id' | 'name'>;
type Outcome = 'playing' | 'won' | 'lost';

interface Stats {
  played: number;
  won: number;
  streak: number;
  best: number;
}
const STATS_KEY = 'career-stats';
const SEEN_KEY = 'career-seen';
const dailyKey = (p: CareerPuzzle) => `career-daily-${p.date}-${p.difficulty}`;

const years = (from: number | null, to: number | null) =>
  from === null ? '?' : to === null ? `${from}–` : from === to ? `${from}` : `${from}–${to}`;

const outcomeOf = (guesses: Guess[], answerId: number): Outcome =>
  guesses.some((g) => g.id === answerId)
    ? 'won'
    : guesses.length >= MAX_GUESSES
      ? 'lost'
      : 'playing';

/** Mód „Kariérní cesta“: podle klubů hráče uhodni, o koho jde. */
const CareerPath = () => {
  const [params, setParams] = useSearchParams();
  const difficulty = (params.get('difficulty') as Difficulty) || 'medium';
  const mode: PuzzleMode = params.get('mode') === 'daily' ? 'daily' : 'random';

  const [round, setRound] = useState(0);
  const requestKey = `${difficulty}|${mode}|${round}`;
  const [loaded, setLoaded] = useState<{ key: string; puzzle?: CareerPuzzle; error?: string }>();
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [stats, setStats] = useState<Stats>(
    () => readJson<Stats>(STATS_KEY) ?? { played: 0, won: 0, streak: 0, best: 0 },
  );

  const puzzle = loaded?.key === requestKey ? loaded.puzzle : undefined;
  const loading = loaded?.key !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const seen = readJson<number[]>(SEEN_KEY) ?? [];
    fetchCareerPuzzle(difficulty, mode, seen)
      .then((p) => {
        if (cancelled) return;
        // Denní výzvu lze dohrát jen jednou – obnovíme uložený stav.
        setGuesses(p.mode === 'daily' ? (readJson<Guess[]>(dailyKey(p)) ?? []) : []);
        setLoaded({ key: requestKey, puzzle: p });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setLoaded({ key: requestKey, error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [difficulty, mode, requestKey]);

  const outcome: Outcome = puzzle ? outcomeOf(guesses, puzzle.answer.id) : 'playing';
  const wrongGuesses = guesses.filter((g) => g.id !== puzzle?.answer.id).length;
  const revealed = puzzle?.hints.slice(0, outcome === 'playing' ? wrongGuesses : undefined) ?? [];

  const guess = (player: Guess) => {
    if (guesses.some((g) => g.id === player.id)) return;
    submit([...guesses, player]);
  };

  // Vzdání = vyčerpání zbývajících pokusů (záporná id se v seznamu tipů nezobrazují).
  const giveUp = () =>
    submit([
      ...guesses,
      ...Array.from({ length: MAX_GUESSES - guesses.length }, (_, i) => ({ id: -1 - i, name: '' })),
    ]);

  const submit = (next: Guess[]) => {
    if (!puzzle || outcome !== 'playing') return;
    setGuesses(next);
    if (puzzle.mode === 'daily') writeJson(dailyKey(puzzle), next);

    const result = outcomeOf(next, puzzle.answer.id);
    if (result === 'playing') return;
    const won = result === 'won';
    const streak = won ? stats.streak + 1 : 0;
    const updated = {
      played: stats.played + 1,
      won: stats.won + (won ? 1 : 0),
      streak,
      best: Math.max(stats.best, streak),
    };
    setStats(updated);
    writeJson(STATS_KEY, updated);
    if (puzzle.mode === 'random') {
      const seen = readJson<number[]>(SEEN_KEY) ?? [];
      writeJson(SEEN_KEY, [...seen, puzzle.answer.id].slice(-200));
    }
  };

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) next.set(k, v);
    setParams(next, { replace: true });
  };

  return (
    <>
      <h1 className='page-title'>Kariérní cesta</h1>
      <Typography.Paragraph type='secondary' style={{ textAlign: 'center', marginTop: -16 }}>
        Podle klubů, kterými hráč prošel, uhodni, o koho jde. Máš {MAX_GUESSES} pokusů, každý špatný
        odkryje nápovědu.
      </Typography.Paragraph>

      <Flex gap={12} wrap justify='center' style={{ marginBottom: 24 }}>
        <Segmented
          options={DIFFICULTY_OPTIONS}
          value={difficulty}
          onChange={(value) => update({ difficulty: value })}
        />
        <Segmented
          options={[
            { value: 'random', label: 'Náhodná' },
            { value: 'daily', label: 'Denní výzva' },
          ]}
          value={mode}
          onChange={(value) => update({ mode: value })}
        />
      </Flex>

      {loading ? (
        <Spin size='large' className='page-spinner' />
      ) : !puzzle ? (
        <Result
          status='warning'
          title='Hádanku se nepodařilo načíst'
          subTitle={loaded?.error}
          extra={<Button onClick={() => setRound((r) => r + 1)}>Zkusit znovu</Button>}
        />
      ) : (
        <div className='career-layout'>
          <Card title={`Kariéra (${puzzle.career.length} klubů)`} className='career-card'>
            <Timeline
              items={puzzle.career.map((step) => ({
                key: `${step.team}-${step.from}`,
                content: (
                  <Flex justify='space-between' gap={12}>
                    <strong>{step.team}</strong>
                    <Typography.Text type='secondary' style={{ whiteSpace: 'nowrap' }}>
                      {years(step.from, step.to)}
                    </Typography.Text>
                  </Flex>
                ),
              }))}
            />
          </Card>

          <Flex vertical gap={16} className='career-side'>
            {outcome === 'playing' ? (
              <Card title={`Tip ${guesses.length + 1} / ${MAX_GUESSES}`}>
                <PlayerSearch onPick={guess} />
                <Button type='link' danger onClick={giveUp} style={{ paddingLeft: 0 }}>
                  Vzdát se
                </Button>
              </Card>
            ) : (
              <Card>
                <Result
                  status={outcome === 'won' ? 'success' : 'error'}
                  icon={
                    puzzle.answer.imageUrl ? (
                      <Image
                        src={puzzle.answer.imageUrl}
                        alt={puzzle.answer.name}
                        width={96}
                        preview={false}
                        style={{ borderRadius: 8 }}
                      />
                    ) : undefined
                  }
                  title={puzzle.answer.name}
                  subTitle={
                    outcome === 'won'
                      ? `Správně na ${guesses.length}. pokus!`
                      : 'Tentokrát to nevyšlo.'
                  }
                  extra={
                    mode === 'random' ? (
                      <Button type='primary' onClick={() => setRound((r) => r + 1)}>
                        Další hráč
                      </Button>
                    ) : (
                      <Typography.Text type='secondary'>
                        Další denní výzva zítra. Zkus náhodné hádanky.
                      </Typography.Text>
                    )
                  }
                />
              </Card>
            )}

            {(revealed.length > 0 || guesses.length > 0) && (
              <Card size='small' title='Nápovědy a tipy'>
                <Flex vertical gap={8}>
                  {revealed.map((h) => (
                    <div key={h.key}>
                      <Typography.Text type='secondary'>{h.label}: </Typography.Text>
                      <strong>{h.value}</strong>
                    </div>
                  ))}
                  <Flex gap={6} wrap>
                    {guesses
                      .filter((g) => g.id > 0)
                      .map((g) => (
                        <Tag key={g.id} color={g.id === puzzle.answer.id ? 'success' : 'error'}>
                          {g.name}
                        </Tag>
                      ))}
                  </Flex>
                </Flex>
              </Card>
            )}

            <Card size='small' title='Tvoje statistiky'>
              <Flex justify='space-between' wrap gap={12}>
                <Statistic title='Odehráno' value={stats.played} />
                <Statistic
                  title='Úspěšnost'
                  value={stats.played ? Math.round((stats.won / stats.played) * 100) : 0}
                  suffix='%'
                />
                <Statistic title='Série' value={stats.streak} />
                <Statistic title='Nejlepší' value={stats.best} />
              </Flex>
            </Card>
          </Flex>
        </div>
      )}
    </>
  );
};

/** Našeptávač hráčů – dotazuje server s malým zpožděním. */
const PlayerSearch = ({ onPick }: { onPick: (p: Guess) => void }) => {
  const [text, setText] = useState('');
  const [options, setOptions] = useState<PlayerOption[]>([]);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    const q = text.trim();
    const timer = setTimeout(() => {
      controller.current?.abort();
      if (q.length < 2) {
        setOptions([]);
        return;
      }
      controller.current = new AbortController();
      searchPlayers(q, controller.current.signal)
        .then(setOptions)
        .catch(() => undefined);
    }, 200);
    return () => clearTimeout(timer);
  }, [text]);

  const items = useMemo(
    () =>
      options.map((p) => ({
        value: String(p.id),
        label: (
          <Flex justify='space-between' gap={8}>
            <span>{p.name}</span>
            <Typography.Text type='secondary'>
              {[p.country, p.born].filter(Boolean).join(', ')}
            </Typography.Text>
          </Flex>
        ),
        player: p,
      })),
    [options],
  );

  return (
    <AutoComplete
      value={text}
      options={items}
      filterOption={false}
      onChange={setText}
      onSelect={(_, option) => {
        onPick({ id: option.player.id, name: option.player.name });
        setText('');
        setOptions([]);
      }}
      placeholder='Začni psát jméno hráče…'
      style={{ width: '100%' }}
      aria-label='Jméno hráče'
    />
  );
};

export default CareerPath;

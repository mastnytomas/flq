import { Button, Card, Flex, Result, Segmented, Spin, Statistic, Typography } from 'antd';
import { type ReactNode, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { fetchHigherLower, type HigherLowerCategory, type HigherLowerItem } from '../api/quiz';
import { appLink } from '../utils/share';
import { readJson, writeJson } from '../utils/storage';
import ShareButton from './ShareButton';

const CATEGORIES: { value: HigherLowerCategory; label: string; metric: string }[] = [
  { value: 'market', label: 'Tržní hodnota', metric: 'nejvyšší tržní hodnota v kariéře' },
  { value: 'czech', label: 'Čeští hráči', metric: 'nejvyšší tržní hodnota v kariéře' },
  { value: 'transfer', label: 'Přestupy', metric: 'přestupová částka' },
];
const REVEAL_MS = 1400;
const REFILL_BELOW = 5;
const bestKey = (c: HigherLowerCategory) => `higher-lower-best-${c}`;

const euro = new Intl.NumberFormat('cs-CZ', {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

type Phase = 'guessing' | 'revealed' | 'over';

interface ItemCardProps {
  item: HigherLowerItem;
  metric: string;
  showValue: boolean;
  correct?: boolean;
  children?: ReactNode;
}

const ItemCard = ({ item, metric, showValue, correct, children }: ItemCardProps) => (
  <Card
    className={`hl-card${correct === true ? ' hl-correct' : correct === false ? ' hl-wrong' : ''}`}
  >
    <Flex vertical align='center' gap={8} style={{ textAlign: 'center' }}>
      {item.imageUrl ? (
        <img className='hl-photo' src={item.imageUrl} alt='' />
      ) : (
        <div className='hl-photo' />
      )}
      <Typography.Title level={4} style={{ margin: 0 }}>
        {item.title}
      </Typography.Title>
      <Typography.Text type='secondary'>{item.subtitle}</Typography.Text>
      {item.detail && <Typography.Text type='secondary'>{item.detail}</Typography.Text>}
      <Typography.Text type='secondary' style={{ fontSize: 12, marginTop: 8 }}>
        {metric}
      </Typography.Text>
      <div className='hl-value' aria-live='polite'>
        {showValue ? euro.format(item.value) : '?'}
      </div>
      {children}
    </Flex>
  </Card>
);

/** Mód „Vyšší / nižší“: má druhý hráč (přestup) vyšší, nebo nižší hodnotu? */
const HigherLower = () => {
  const [params, setParams] = useSearchParams();
  const category = (params.get('category') as HigherLowerCategory) || 'market';
  const meta = CATEGORIES.find((c) => c.value === category) ?? CATEGORIES[0];

  const [round, setRound] = useState(0);
  const requestKey = `${category}|${round}`;
  const [game, setGame] = useState<{ key: string; queue: HigherLowerItem[]; error?: string }>();
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [phase, setPhase] = useState<Phase>('guessing');
  const [lastCorrect, setLastCorrect] = useState<boolean>();
  const [best, setBest] = useState(() => readJson<number>(bestKey(category)) ?? 0);

  const loading = game?.key !== requestKey;
  const queue = game?.key === requestKey ? game.queue : [];
  const current = queue[index];
  const next = queue[index + 1];

  // Nová hra: načti první dávku a vynuluj stav.
  useEffect(() => {
    let cancelled = false;
    fetchHigherLower(category)
      .then((data) => {
        if (cancelled) return;
        setGame({ key: requestKey, queue: data.items });
        setIndex(0);
        setScore(0);
        setPhase('guessing');
        setLastCorrect(undefined);
        setBest(readJson<number>(bestKey(category)) ?? 0);
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setGame({
            key: requestKey,
            queue: [],
            error: e instanceof Error ? e.message : String(e),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [category, requestKey]);

  // Po odkrytí hodnoty chvíli počkej a pak posuň hru dál nebo ji ukonči.
  useEffect(() => {
    if (phase !== 'revealed') return;
    const timer = setTimeout(() => {
      if (!lastCorrect) {
        setPhase('over');
        return;
      }
      setIndex((i) => i + 1);
      setPhase('guessing');
      setLastCorrect(undefined);
    }, REVEAL_MS);
    return () => clearTimeout(timer);
  }, [phase, lastCorrect]);

  // Dopiň frontu, než dojde.
  const remaining = queue.length - index;
  useEffect(() => {
    if (loading || remaining > REFILL_BELOW) return;
    let cancelled = false;
    fetchHigherLower(category)
      .then((data) => {
        if (cancelled) return;
        setGame((g) => {
          if (!g || g.key !== requestKey) return g;
          const seen = new Set(g.queue.map((i) => i.key));
          return { ...g, queue: [...g.queue, ...data.items.filter((i) => !seen.has(i.key))] };
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [loading, remaining, category, requestKey]);

  const answer = (higher: boolean) => {
    if (!current || !next || phase !== 'guessing') return;
    const correct = higher ? next.value >= current.value : next.value <= current.value;
    setLastCorrect(correct);
    setPhase('revealed');
    if (correct) {
      setScore((s) => s + 1);
    } else if (score > best) {
      setBest(score);
      writeJson(bestKey(category), score);
    }
  };

  return (
    <>
      <h1 className='page-title'>Vyšší, nebo nižší?</h1>

      <Flex justify='center' style={{ marginBottom: 16 }}>
        <Segmented
          options={CATEGORIES.map(({ value, label }) => ({ value, label }))}
          value={category}
          onChange={(value) => setParams({ category: value }, { replace: true })}
        />
      </Flex>

      <Flex justify='center' gap={48} style={{ marginBottom: 24 }}>
        <Statistic title='Skóre' value={score} />
        <Statistic title='Rekord' value={Math.max(best, score)} />
      </Flex>

      {loading ? (
        <Spin size='large' className='page-spinner' />
      ) : game?.error || !current || !next ? (
        <Result
          status='warning'
          title='Hru se nepodařilo načíst'
          subTitle={game?.error}
          extra={<Button onClick={() => setRound((r) => r + 1)}>Zkusit znovu</Button>}
        />
      ) : phase === 'over' ? (
        <Result
          status={score > 0 && score >= best ? 'success' : 'info'}
          title={`Konec hry – skóre ${score}`}
          subTitle={
            score > 0 && score >= best
              ? 'Nový rekord!'
              : `${next.title}: ${euro.format(next.value)} vs. ${current.title}: ${euro.format(current.value)}`
          }
          extra={
            <Flex gap={8} wrap justify='center'>
              <Button type='primary' onClick={() => setRound((r) => r + 1)}>
                Hrát znovu
              </Button>
              <ShareButton
                getText={() =>
                  [
                    `⚽ FLQ Vyšší, nebo nižší? (${meta.label})`,
                    `Série ${score} 🔥 · rekord ${Math.max(best, score)}`,
                    appLink(`/higher-lower?category=${category}`),
                  ].join('\n')
                }
              />
            </Flex>
          }
        />
      ) : (
        <div className='hl-layout'>
          <ItemCard item={current} metric={meta.metric} showValue />
          <div className='hl-vs' aria-hidden='true'>
            VS
          </div>
          <ItemCard
            key={next.key}
            item={next}
            metric={meta.metric}
            showValue={phase !== 'guessing'}
            correct={phase === 'revealed' ? lastCorrect : undefined}
          >
            {phase === 'guessing' && (
              <Flex gap={8} style={{ marginTop: 8 }}>
                <Button type='primary' size='large' onClick={() => answer(true)}>
                  ▲ Vyšší
                </Button>
                <Button size='large' onClick={() => answer(false)}>
                  ▼ Nižší
                </Button>
              </Flex>
            )}
          </ItemCard>
        </div>
      )}
    </>
  );
};

export default HigherLower;

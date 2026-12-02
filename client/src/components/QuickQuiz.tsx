import { Button, Flex, Result, Spin, Statistic } from 'antd';
import { useEffect, useEffectEvent, useState } from 'react';
import { fetchQuestions, type Question } from '../api/quiz';
import { useCountdown } from '../hooks/useCountdown';
import { appLink } from '../utils/share';
import { readJson, writeJson } from '../utils/storage';
import QuestionCard from './QuestionCard';
import ShareButton from './ShareButton';
import TimerBar from './TimerBar';

const QUESTION_COUNT = 10;
const QUESTION_MS = 15_000;
const BASE_POINTS = 500;
const SPEED_POINTS = 500;
const BEST_KEY = 'quick-quiz-best';

type Phase = 'question' | 'reveal' | 'done';

/** Body za správnou odpověď: základ + bonus za rychlost (stejně jako v Párty kvízu). */
const pointsFor = (remainingMs: number) =>
  BASE_POINTS + Math.round(SPEED_POINTS * Math.max(0, remainingMs / QUESTION_MS));

/** Mód „Rychlý kvíz“: 10 otázek s výběrem odpovědí na čas. */
const QuickQuiz = () => {
  const [round, setRound] = useState(0);
  const [loaded, setLoaded] = useState<{ round: number; questions?: Question[]; error?: string }>();
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('question');
  const [picked, setPicked] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [best, setBest] = useState(() => readJson<number>(BEST_KEY) ?? 0);

  const loading = loaded?.round !== round;
  const questions = loaded?.round === round ? (loaded.questions ?? []) : [];
  const question = questions[index];
  const remaining = useCountdown(phase === 'question' ? deadline : null);

  useEffect(() => {
    let cancelled = false;
    fetchQuestions(QUESTION_COUNT)
      .then((qs) => {
        if (cancelled) return;
        setLoaded({ round, questions: qs });
        setIndex(0);
        setPhase('question');
        setPicked(null);
        setScore(0);
        setResults([]);
        setDeadline(Date.now() + QUESTION_MS);
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoaded({ round, error: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [round]);

  const reveal = (option: string | null) => {
    if (!question || phase !== 'question') return;
    const correct = option !== null && option === question.answer;
    setPicked(option);
    setPhase('reveal');
    setResults((r) => [...r, correct]);
    if (correct) setScore((s) => s + pointsFor(Math.max(0, (deadline ?? 0) - Date.now())));
  };

  // Vypršel čas → vyhodnoť bez odpovědi.
  const onTimeout = useEffectEvent(() => reveal(null));
  useEffect(() => {
    if (phase !== 'question' || deadline === null) return;
    const timer = setTimeout(onTimeout, Math.max(0, deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [phase, deadline]);

  const next = () => {
    if (index + 1 >= questions.length) {
      setPhase('done');
      if (score > best) {
        setBest(score);
        writeJson(BEST_KEY, score);
      }
      return;
    }
    setIndex((i) => i + 1);
    setPicked(null);
    setPhase('question');
    setDeadline(Date.now() + QUESTION_MS);
  };

  const correctCount = results.filter(Boolean).length;

  return (
    <>
      <h1 className='page-title'>Rychlý kvíz</h1>

      {loading ? (
        <Spin size='large' className='page-spinner' />
      ) : !question ? (
        <Result
          status='warning'
          title='Otázky se nepodařilo načíst'
          subTitle={loaded?.error}
          extra={<Button onClick={() => setRound((r) => r + 1)}>Zkusit znovu</Button>}
        />
      ) : phase === 'done' ? (
        <Result
          status={score > 0 && score >= best ? 'success' : 'info'}
          title={`${score} bodů`}
          subTitle={`Správně ${correctCount} z ${questions.length}${score > 0 && score >= best ? ' · nový rekord!' : ` · rekord ${best}`}`}
          extra={
            <Flex gap={8} wrap justify='center'>
              <Button type='primary' onClick={() => setRound((r) => r + 1)}>
                Hrát znovu
              </Button>
              <ShareButton
                getText={() =>
                  [
                    `⚽ FLQ Rychlý kvíz: ${score} bodů`,
                    results.map((ok) => (ok ? '🟩' : '🟥')).join(''),
                    appLink('/quiz'),
                  ].join('\n')
                }
              />
            </Flex>
          }
        />
      ) : (
        <div className='quiz-layout'>
          <div className='quiz-meta'>
            <span>
              Otázka {index + 1} / {questions.length}
            </span>
            <Statistic value={score} suffix='b.' />
          </div>
          <TimerBar remainingMs={phase === 'question' ? remaining : 0} totalMs={QUESTION_MS} />
          <QuestionCard
            key={question.id}
            question={question}
            selected={picked}
            answer={phase === 'reveal' ? question.answer : undefined}
            explanation={question.explanation}
            onSelect={reveal}
          />
          {phase === 'reveal' && (
            <Flex justify='flex-end'>
              <Button type='primary' size='large' onClick={next}>
                {index + 1 >= questions.length ? 'Výsledky' : 'Další otázka'}
              </Button>
            </Flex>
          )}
        </div>
      )}
    </>
  );
};

export default QuickQuiz;

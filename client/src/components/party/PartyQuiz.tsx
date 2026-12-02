import { App, Card, Flex, Typography } from 'antd';
import { useMemo, useState } from 'react';
import { answerRoom, type RoomState } from '../../api/party';
import { useCountdown } from '../../hooks/useCountdown';
import QuestionCard from '../QuestionCard';
import TimerBar from '../TimerBar';
import Scoreboard from './Scoreboard';

const QUESTION_MS = 15_000;

interface PartyQuizProps {
  state: RoomState;
  token: string;
  deadline: number | null;
  onState: (state: RoomState) => void;
}

/** Párty kvíz během hry: otázka s časomírou, potom vyhodnocení a pořadí. */
const PartyQuiz = ({ state, token, deadline, onState }: PartyQuizProps) => {
  const { message } = App.useApp();
  const [sending, setSending] = useState(false);
  const remaining = useCountdown(deadline);
  const question = state.question;
  const reveal = state.phase === 'reveal' ? state.reveal : undefined;

  // Kdo zvolil kterou možnost – ukazuje se po vyhodnocení.
  const pickers = useMemo(() => {
    if (!reveal) return undefined;
    const names = Object.fromEntries(state.players.map((p) => [p.id, p.name]));
    const byOption: Record<string, string[]> = {};
    for (const [playerId, option] of Object.entries(reveal.picks)) {
      (byOption[option] ??= []).push(names[playerId] ?? '?');
    }
    return byOption;
  }, [reveal, state.players]);

  if (!question) return null;

  const pick = async (option: string) => {
    if (sending) return;
    setSending(true);
    try {
      onState(await answerRoom(state.code, token, option));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Odpověď se nepodařilo odeslat');
    } finally {
      setSending(false);
    }
  };

  const answered = state.players.filter((p) => p.answered).length;
  const me = state.players.find((p) => p.id === state.you);

  return (
    <div className='party-game'>
      <div className='quiz-layout party-main'>
        <div className='quiz-meta'>
          <span>
            Otázka {question.index + 1} / {question.total}
          </span>
          <span>{reveal ? 'Vyhodnocení' : `Odpovědělo ${answered} / ${state.players.length}`}</span>
        </div>
        <TimerBar remainingMs={reveal ? 0 : remaining} totalMs={QUESTION_MS} />
        <QuestionCard
          key={question.id}
          question={question}
          selected={state.yourAnswer}
          answer={reveal?.answer}
          explanation={reveal?.explanation}
          disabled={sending}
          onSelect={pick}
          pickers={pickers}
        />
        {!reveal && state.yourAnswer && (
          <Typography.Text type='secondary'>Odpověď odeslána – čekáme na ostatní…</Typography.Text>
        )}
        {reveal && (
          <Typography.Text strong>
            {me?.gain
              ? `Správně! +${me.gain} bodů`
              : state.yourAnswer
                ? 'Tentokrát vedle.'
                : 'Nestihl jsi odpovědět.'}
          </Typography.Text>
        )}
      </div>
      <Card size='small' title='Pořadí' className='party-side'>
        <Flex vertical>
          <Scoreboard state={state} />
        </Flex>
      </Card>
    </div>
  );
};

export default PartyQuiz;

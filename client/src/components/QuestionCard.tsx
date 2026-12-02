import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import type { Question } from '../api/quiz';

const LETTERS = ['A', 'B', 'C', 'D'];

interface QuestionCardProps {
  question: Question;
  /** Možnost, kterou zvolil tento hráč. */
  selected?: string | null;
  /** Správná odpověď – jakmile je známá, karta ukáže vyhodnocení. */
  answer?: string;
  explanation?: string;
  disabled?: boolean;
  onSelect?: (optionId: string) => void;
  /** Kdo zvolil kterou možnost (párty kvíz po vyhodnocení). */
  pickers?: Record<string, string[]>;
}

/** Otázka s výběrem ze 2–4 možností – společná pro Rychlý kvíz i Párty kvíz. */
const QuestionCard = ({
  question,
  selected,
  answer,
  explanation,
  disabled,
  onSelect,
  pickers,
}: QuestionCardProps) => {
  const revealed = answer !== undefined;
  return (
    <div className='question'>
      <div className='question-head'>
        {question.imageUrl && <img className='question-photo' src={question.imageUrl} alt='' />}
        <h2 className='question-prompt'>{question.prompt}</h2>
      </div>

      {question.detail.length > 0 && (
        <ol className='question-detail'>
          {question.detail.map((line, i) => (
            <li key={`${i}-${line}`}>{line}</li>
          ))}
        </ol>
      )}

      <div className={`question-options${question.options.length === 2 ? ' two' : ''}`}>
        {question.options.map((option, i) => {
          const isCorrect = revealed && option.id === answer;
          const isWrongPick = revealed && option.id === selected && option.id !== answer;
          const state = isCorrect
            ? ' correct'
            : isWrongPick
              ? ' wrong'
              : option.id === selected
                ? ' selected'
                : '';
          const names = pickers?.[option.id] ?? [];
          return (
            <button
              key={option.id}
              type='button'
              className={`q-option${state}`}
              disabled={disabled || revealed || !!selected}
              aria-pressed={option.id === selected}
              onClick={() => onSelect?.(option.id)}
            >
              {option.imageUrl ? (
                <img className='q-option-photo' src={option.imageUrl} alt='' />
              ) : (
                <span className='q-option-letter' aria-hidden='true'>
                  {LETTERS[i]}
                </span>
              )}
              <span className='q-option-text'>
                <span className='q-option-label'>{option.label}</span>
                {option.sub && <span className='q-option-sub'>{option.sub}</span>}
                {names.length > 0 && <span className='q-option-pickers'>{names.join(', ')}</span>}
              </span>
              {isCorrect && <CheckCircleFilled className='q-option-icon' aria-label='Správně' />}
              {isWrongPick && <CloseCircleFilled className='q-option-icon' aria-label='Špatně' />}
            </button>
          );
        })}
      </div>

      {revealed && explanation && <p className='question-explanation'>{explanation}</p>}
    </div>
  );
};

export default QuestionCard;

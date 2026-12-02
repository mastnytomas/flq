import { Alert, Button, Card, Descriptions, Flex, Result, Space, Spin, Typography } from 'antd';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { PLAYER_POSITIONS } from '../config/config';
import { ROUTES } from '../constants/routes';
import { useLineupStore } from '../store/lineupStore';
import type { Player, Squad } from '../types';
import { maskName, normalizeName } from '../utils/names';
import { readJson, writeJson } from '../utils/storage';

const KEYBOARD_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((row) => row.split(''));
const storageKey = (id: string) => `lineup${id}`;

/** Vlastní sestava uložená v databázi – `key` zajistí čistý stav při změně sestavy. */
const FieldPage = () => {
  const { id = '' } = useParams<{ id: string }>();
  const fetchLineupById = useLineupStore((s) => s.fetchLineupById);
  const load = useCallback(() => fetchLineupById(id), [fetchLineupById, id]);
  return <FieldGame key={id} id={id} load={load} />;
};

interface FieldGameProps {
  /** Klíč pro uložení rozehrané hry. */
  id: string;
  load: () => Promise<Squad | undefined>;
  /** Doplňková tlačítka v záhlaví (např. další zápas). */
  actions?: ReactNode;
}

export const FieldGame = ({ id, load, actions }: FieldGameProps) => {
  // Rozehraná hra z localStorage má přednost před serverem.
  const [lineup, setLineup] = useState<Squad | undefined>(() => {
    const saved = readJson<Squad>(storageKey(id));
    return saved?.players?.length ? saved : undefined;
  });
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(() =>
    lineup ? 'ready' : 'loading',
  );
  const [selectedId, setSelectedId] = useState<number>();
  const [guess, setGuess] = useState('');
  const [lastGuessCorrect, setLastGuessCorrect] = useState(false);

  useEffect(() => {
    if (status !== 'loading') return;
    let cancelled = false;
    load()
      .catch(() => undefined)
      .then((data) => {
        if (cancelled) return;
        setLineup(data);
        setStatus(data ? 'ready' : 'error');
      });
    return () => {
      cancelled = true;
    };
  }, [status, load]);

  useEffect(() => {
    if (lineup) writeJson(storageKey(id), lineup);
  }, [id, lineup]);

  const players = useMemo(() => lineup?.players ?? [], [lineup]);
  const selected = players.find((p) => p.id === selectedId);
  const target = selected ? normalizeName(selected.name) : '';
  const allGuessed = players.length > 0 && players.every((p) => p.guessed);
  const configured = PLAYER_POSITIONS.find((f) => f.value === lineup?.formation)?.players;
  const coordsOf = (p: Player) =>
    p.top && p.left ? { top: p.top, left: p.left } : configured?.[p.position];
  const unplaced = players.some((p) => !coordsOf(p));

  const selectPlayer = (player: Player) => {
    setSelectedId(player.id);
    setGuess('');
    setLastGuessCorrect(false);
  };

  const typeKey = useCallback(
    (key: string) => {
      if (!selected || selected.wrongChars.includes(key)) return;
      setGuess((g) => (g.length < target.length ? g + key : g));
    },
    [selected, target.length],
  );

  const submitGuess = useCallback(() => {
    if (!selected || !guess) return;
    const correct = guess === target;
    const letters = [...new Set(guess)];
    setLineup(
      (prev) =>
        prev && {
          ...prev,
          players: prev.players.map((p) =>
            p.id !== selected.id
              ? p
              : {
                  ...p,
                  guessed: p.guessed || correct,
                  correctChars: [
                    ...new Set([...p.correctChars, ...letters.filter((c) => target.includes(c))]),
                  ],
                  wrongChars: [
                    ...new Set([...p.wrongChars, ...letters.filter((c) => !target.includes(c))]),
                  ],
                },
          ),
        },
    );
    setLastGuessCorrect(correct);
    setGuess('');
  }, [selected, guess, target]);

  // Fyzická klávesnice: písmena, Backspace, Enter.
  useEffect(() => {
    if (!selected || selected.guessed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = normalizeName(e.key);
      if (e.key === 'Enter') submitGuess();
      else if (e.key === 'Backspace') setGuess((g) => g.slice(0, -1));
      else if (key.length === 1) typeKey(key);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, submitGuess, typeKey]);

  const resetGame = () => {
    setLineup(
      (prev) =>
        prev && {
          ...prev,
          players: prev.players.map((p) => ({
            ...p,
            guessed: false,
            correctChars: [],
            wrongChars: [],
          })),
        },
    );
    setSelectedId(undefined);
  };

  const saveAsImage = async () => {
    const field = document.getElementById('field');
    if (!field || !lineup) return;
    const { default: html2canvas } = await import('html2canvas');
    const canvas = await html2canvas(field);
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${lineup.name}_${lineup.year}.png`;
    link.click();
  };

  if (status === 'loading') return <Spin size='large' className='page-spinner' />;
  if (status === 'error' || !lineup) {
    return (
      <Result
        status='warning'
        title='Sestavu se nepodařilo načíst'
        extra={<Link to={ROUTES.INDEX}>Zpět na úvod</Link>}
      />
    );
  }

  return (
    <>
      <Flex justify='space-between' align='center' wrap gap={8}>
        <Link to={ROUTES.INDEX}>← Zpět</Link>
        {actions && <Space wrap>{actions}</Space>}
      </Flex>
      <h1 className='page-title' style={{ marginBottom: 8 }}>
        {lineup.name}
      </h1>
      <Descriptions
        size='small'
        column={{ xs: 1, sm: 3 }}
        style={{ maxWidth: 720, margin: '0 auto 24px' }}
        items={[
          { key: 'opponent', label: 'Soupeř', children: lineup.opponent },
          { key: 'year', label: 'Rok', children: lineup.year },
          ...(lineup.formation
            ? [{ key: 'formation', label: 'Formace', children: lineup.formation }]
            : []),
          { key: 'coach', label: 'Trenér', children: lineup.coach },
          ...(lineup.description
            ? [
                {
                  key: 'desc',
                  label: 'Zápas',
                  children: lineup.description,
                  span: 'filled' as const,
                },
              ]
            : []),
        ]}
      />

      {allGuessed && (
        <Alert
          type='success'
          showIcon
          title='Výborně, uhodl(a) jsi celou sestavu!'
          action={<Button onClick={saveAsImage}>Uložit jako obrázek</Button>}
          style={{ marginBottom: 24 }}
        />
      )}
      {unplaced && (
        <Alert
          type='warning'
          showIcon
          title={`Formace ${lineup.formation} zatím není podporovaná.`}
          style={{ marginBottom: 24 }}
        />
      )}

      <div className='guess-layout'>
        <div id='field' className='pitch'>
          {players.map((player) => {
            const pos = coordsOf(player);
            if (!pos) return null;
            return (
              <button
                key={player.id}
                type='button'
                className='pitch-player'
                style={{ top: pos.top, left: pos.left }}
                onClick={() => selectPlayer(player)}
                aria-pressed={player.id === selectedId}
                aria-label={
                  player.guessed
                    ? `${player.position}: ${player.fullName ?? player.name}`
                    : `Hádat ${player.position}`
                }
              >
                <span className='pitch-player-jersey'>
                  <img src='/jersey.png' alt='' />
                  <span>{player.number ?? player.position}</span>
                </span>
                <span className='pitch-player-name'>
                  {player.guessed ? player.name : maskName(player.name)}
                </span>
              </button>
            );
          })}
        </div>

        <Card
          className='guess-panel'
          title={
            selected
              ? `Pozice ${selected.positionName ?? selected.position}${selected.number ? ` · č. ${selected.number}` : ''}`
              : 'Vyber hráče'
          }
        >
          {!selected ? (
            <Typography.Paragraph type='secondary'>
              Klikni na dres na hřišti a zkus uhodnout jméno hráče.
            </Typography.Paragraph>
          ) : selected.guessed ? (
            <Result
              status='success'
              title={selected.fullName ?? selected.name}
              subTitle={lastGuessCorrect ? 'Správně!' : 'Už uhodnuto'}
            />
          ) : (
            <>
              <Typography.Text type='secondary'>
                {selected.fullName ? 'Hádej příjmení' : 'Hádej jméno'} · {target.length} písmen ·
                piš na klávesnici nebo klikej
              </Typography.Text>
              <p className='guess-preview' aria-live='polite'>
                {guess.padEnd(target.length, '_')}
              </p>
              <div className='keyboard'>
                {KEYBOARD_ROWS.map((row) => (
                  <div key={row.join('')} className='keyboard-row'>
                    {row.map((key) => {
                      const wrong = selected.wrongChars.includes(key);
                      const correct = selected.correctChars.includes(key);
                      return (
                        <Button
                          key={key}
                          size='small'
                          className={correct ? 'key-correct' : wrong ? 'key-wrong' : undefined}
                          disabled={wrong || guess.length >= target.length}
                          onClick={() => typeKey(key)}
                        >
                          {key}
                        </Button>
                      );
                    })}
                  </div>
                ))}
                <div className='keyboard-row keyboard-actions'>
                  <Button onClick={() => setGuess((g) => g.slice(0, -1))} aria-label='Smazat znak'>
                    ⌫
                  </Button>
                  <Button onClick={() => setGuess('')}>Smazat</Button>
                  <Button type='primary' onClick={submitGuess} disabled={!guess}>
                    Potvrdit
                  </Button>
                </div>
              </div>
            </>
          )}
          <Button type='link' danger size='small' onClick={resetGame} style={{ marginTop: 16 }}>
            Začít sestavu znovu
          </Button>
        </Card>
      </div>
    </>
  );
};

export default FieldPage;

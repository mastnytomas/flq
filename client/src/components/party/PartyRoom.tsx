import { CrownFilled, LogoutOutlined, TrophyFilled } from '@ant-design/icons';
import { App, Button, Card, Flex, Input, Result, Spin, Tag, Typography } from 'antd';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { joinRoom, leaveRoom, type RoomState, startRoom } from '../../api/party';
import { partyPath, ROUTES } from '../../constants/routes';
import { usePartyRoom } from '../../hooks/usePartyRoom';
import {
  clearRoomToken,
  getPartyName,
  getRoomToken,
  setPartyName,
  setRoomToken,
} from '../../utils/partySession';
import { appLink } from '../../utils/share';
import ShareButton from '../ShareButton';
import PartyGrid from './PartyGrid';
import PartyQuiz from './PartyQuiz';
import Scoreboard from './Scoreboard';

const MODE_LABEL = { quiz: 'Párty kvíz', grid: 'Společná mřížka' } as const;

/** Formulář pro připojení do místnosti (otevřený odkaz od kamaráda). */
const JoinForm = ({
  code,
  onJoined,
}: {
  code: string;
  onJoined: (token: string, state: RoomState) => void;
}) => {
  const { message } = App.useApp();
  const [name, setName] = useState(getPartyName);
  const [joining, setJoining] = useState(false);

  const join = async () => {
    if (!name.trim()) {
      message.warning('Zadej přezdívku');
      return;
    }
    setJoining(true);
    try {
      const joined = await joinRoom(code, name.trim());
      setPartyName(name.trim());
      onJoined(joined.token, joined.state);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Připojení se nepodařilo');
    } finally {
      setJoining(false);
    }
  };

  return (
    <Card className='join-card'>
      <Flex vertical gap={16}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Připojit se do místnosti <span className='room-code'>{code}</span>
        </Typography.Title>
        <Input
          size='large'
          value={name}
          maxLength={20}
          placeholder='Tvoje přezdívka'
          onChange={(e) => setName(e.target.value)}
          onPressEnter={join}
          aria-label='Přezdívka'
        />
        <Button type='primary' size='large' loading={joining} onClick={join}>
          Připojit se
        </Button>
      </Flex>
    </Card>
  );
};

/** Čekárna: kód místnosti, pozvánka, hráči a spuštění hry. */
const Lobby = ({
  state,
  isHost,
  onStart,
  starting,
}: {
  state: RoomState;
  isHost: boolean;
  onStart: () => void;
  starting: boolean;
}) => (
  <div className='lobby'>
    <Card>
      <Flex vertical align='center' gap={12} style={{ textAlign: 'center' }}>
        <span className='eyebrow'>Kód místnosti</span>
        <span className='room-code big' aria-label={`Kód místnosti ${state.code}`}>
          {state.code}
        </span>
        <Typography.Text type='secondary'>
          Kamarádi zadají kód v sekci Hra s přáteli, nebo jim pošli odkaz.
        </Typography.Text>
        <ShareButton
          getText={() =>
            [
              `⚽ Pojď si zahrát FLQ – ${MODE_LABEL[state.mode]}!`,
              `Kód: ${state.code}`,
              appLink(partyPath(state.code)),
            ].join('\n')
          }
        />
      </Flex>
    </Card>
    <Card title={`Hráči (${state.players.length})`}>
      <Flex vertical gap={16}>
        <Flex gap={8} wrap>
          {state.players.map((p) => (
            <Tag key={p.id} className='player-tag' color={p.id === state.you ? 'lime' : undefined}>
              {p.id === state.hostId && (
                <CrownFilled className='host-icon' aria-label='zakladatel' />
              )}
              {p.name}
            </Tag>
          ))}
        </Flex>
        <Typography.Text type='secondary'>
          {state.mode === 'quiz'
            ? `${MODE_LABEL.quiz} · ${state.settings.rounds} otázek · 15 s na odpověď`
            : `${MODE_LABEL.grid} · ${state.settings.variant === 'czech' ? 'Česká liga' : 'Evropské kluby'} · ${Math.min(15, 9 + 2 * (state.players.length - 1))} společných pokusů`}
        </Typography.Text>
        {isHost ? (
          <Button type='primary' size='large' loading={starting} onClick={onStart}>
            Spustit hru
          </Button>
        ) : (
          <Typography.Text>Čekáme, až zakladatel spustí hru…</Typography.Text>
        )}
      </Flex>
    </Card>
  </div>
);

/** Konec hry: pořadí (kvíz) nebo výsledek týmu (mřížka) a odveta. */
const Finished = ({
  state,
  isHost,
  onStart,
  starting,
}: {
  state: RoomState;
  isHost: boolean;
  onStart: () => void;
  starting: boolean;
}) => {
  const rank = state.players.findIndex((p) => p.id === state.you) + 1;
  const me = state.players[rank - 1];
  const filled = Object.keys(state.grid?.cells ?? {}).length;
  const shareText = () =>
    state.mode === 'quiz'
      ? [
          `⚽ FLQ Párty kvíz: ${rank}. místo z ${state.players.length} (${me?.score ?? 0} b.)`,
          appLink('/party'),
        ].join('\n')
      : [
          `⚽ FLQ Společná mřížka: tým ${state.players.length} hráčů vyplnil ${filled}/9`,
          appLink('/party'),
        ].join('\n');
  return (
    <Result
      icon={<TrophyFilled className='trophy' />}
      title={
        state.mode === 'quiz'
          ? `Vítěz: ${state.players[0]?.name ?? '–'}`
          : filled === 9
            ? 'Tým vyplnil celou mřížku!'
            : `Tým vyplnil ${filled} / 9`
      }
      subTitle={
        state.mode === 'quiz' ? `Skončil jsi ${rank}. z ${state.players.length}.` : undefined
      }
      extra={
        <Flex vertical gap={16} align='center'>
          {state.mode === 'quiz' && (
            <Card size='small' style={{ width: 'min(420px, 100%)', textAlign: 'left' }}>
              <Scoreboard state={state} />
            </Card>
          )}
          <Flex gap={8} wrap justify='center'>
            {isHost ? (
              <Button type='primary' loading={starting} onClick={onStart}>
                {state.mode === 'quiz' ? 'Odveta' : 'Nová mřížka'}
              </Button>
            ) : (
              <Typography.Text type='secondary'>Odvetu spouští zakladatel.</Typography.Text>
            )}
            <ShareButton getText={shareText} />
          </Flex>
        </Flex>
      }
    />
  );
};

/** Místnost multiplayeru – připojení, čekárna, hra a výsledky. */
const PartyRoom = () => {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const code = (useParams().code ?? '').toUpperCase();
  const [token, setToken] = useState(() => getRoomToken(code));
  const [starting, setStarting] = useState(false);
  const { state, deadline, error, apply } = usePartyRoom(code, token);

  const joined = (newToken: string, newState: RoomState) => {
    setRoomToken(code, newToken);
    setToken(newToken);
    apply(newState);
  };

  const start = async () => {
    if (!token) return;
    setStarting(true);
    try {
      apply(await startRoom(code, token));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Hru se nepodařilo spustit');
    } finally {
      setStarting(false);
    }
  };

  const leave = async () => {
    if (token) await leaveRoom(code, token).catch(() => undefined);
    clearRoomToken(code);
    navigate(ROUTES.PARTY);
  };

  if (error?.status === 404) {
    return (
      <Result
        status='404'
        title='Místnost neexistuje'
        subTitle='Zkontroluj kód, nebo už hra skončila.'
        extra={<Link to={ROUTES.PARTY}>Zpět do lobby</Link>}
      />
    );
  }
  if (!token || error?.status === 403) return <JoinForm code={code} onJoined={joined} />;
  if (!state) return <Spin size='large' className='page-spinner' />;

  const isHost = state.you === state.hostId;
  const playing = state.phase !== 'lobby' && state.phase !== 'finished';

  return (
    <>
      <div className='room-bar'>
        <Flex gap={12} align='center' wrap>
          <span className='room-code'>{state.code}</span>
          <Typography.Text strong>{MODE_LABEL[state.mode]}</Typography.Text>
          <Typography.Text type='secondary'>{state.players.length} hráčů</Typography.Text>
        </Flex>
        <Button icon={<LogoutOutlined />} onClick={leave}>
          Odejít
        </Button>
      </div>

      {error && (
        <Typography.Text type='danger'>Spojení se serverem kolísá: {error.message}</Typography.Text>
      )}

      {state.phase === 'lobby' ? (
        <Lobby state={state} isHost={isHost} onStart={start} starting={starting} />
      ) : state.mode === 'grid' ? (
        <>
          <PartyGrid state={state} token={token} onState={apply} />
          {state.phase === 'finished' && (
            <Finished state={state} isHost={isHost} onStart={start} starting={starting} />
          )}
        </>
      ) : playing ? (
        <PartyQuiz state={state} token={token} deadline={deadline} onState={apply} />
      ) : (
        <Finished state={state} isHost={isHost} onStart={start} starting={starting} />
      )}
    </>
  );
};

export default PartyRoom;

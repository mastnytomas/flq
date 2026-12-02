import { AppstoreOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { App, Button, Card, Flex, Input, Segmented, Typography } from 'antd';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import type { RoomMode } from '../api/party';
import { createRoom } from '../api/party';
import type { GridVariant } from '../api/quiz';
import { partyPath } from '../constants/routes';
import { getPartyName, setPartyName, setRoomToken } from '../utils/partySession';

const MODES: { value: RoomMode; label: string; icon: ReactNode; description: string }[] = [
  {
    value: 'quiz',
    label: 'Párty kvíz',
    icon: <ThunderboltOutlined />,
    description:
      'Všichni dostanou stejnou otázku a 15 sekund. Body za správnost i rychlost, průběžné pořadí.',
  },
  {
    value: 'grid',
    label: 'Společná mřížka',
    icon: <AppstoreOutlined />,
    description:
      'Kooperace: celý tým vyplňuje jednu mřížku klubů se společnými pokusy. Každý přidaný hráč = 2 pokusy navíc.',
  },
];

/** Lobby multiplayeru: založení místnosti nebo připojení kódem. */
const Party = () => {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [name, setName] = useState(getPartyName);
  const [mode, setMode] = useState<RoomMode>('quiz');
  const [rounds, setRounds] = useState(10);
  const [variant, setVariant] = useState<GridVariant>('world');
  const [code, setCode] = useState('');
  const [creating, setCreating] = useState(false);

  const create = async () => {
    if (!name.trim()) {
      message.warning('Nejdřív zadej přezdívku');
      return;
    }
    setCreating(true);
    try {
      setPartyName(name.trim());
      const room = await createRoom(mode, name.trim(), { rounds, variant });
      setRoomToken(room.code, room.token);
      navigate(partyPath(room.code));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Místnost se nepodařilo založit');
    } finally {
      setCreating(false);
    }
  };

  const join = () => {
    const clean = code.trim().toUpperCase();
    if (clean.length !== 4) {
      message.warning('Kód místnosti má 4 písmena');
      return;
    }
    if (name.trim()) setPartyName(name.trim());
    navigate(partyPath(clean));
  };

  const selected = MODES.find((m) => m.value === mode) ?? MODES[0];

  return (
    <>
      <h1 className='page-title'>Hra s přáteli</h1>
      <Typography.Paragraph type='secondary' style={{ textAlign: 'center', marginTop: -16 }}>
        Založ místnost a pošli kamarádům kód. Každý hraje na svém telefonu nebo počítači.
      </Typography.Paragraph>

      <div className='party-layout'>
        <Card title='Tvoje přezdívka' className='party-name'>
          <Input
            size='large'
            value={name}
            maxLength={20}
            placeholder='např. Karel z hospody'
            onChange={(e) => setName(e.target.value)}
            aria-label='Přezdívka'
          />
        </Card>

        <Card title='Založit místnost'>
          <Flex vertical gap={16}>
            <Segmented
              block
              value={mode}
              onChange={(v) => setMode(v)}
              options={MODES.map((m) => ({
                value: m.value,
                label: (
                  <Flex gap={8} justify='center' align='center'>
                    {m.icon}
                    {m.label}
                  </Flex>
                ),
              }))}
            />
            <Typography.Text type='secondary'>{selected.description}</Typography.Text>
            {mode === 'quiz' ? (
              <Flex gap={12} align='center' wrap>
                <span className='field-label' style={{ margin: 0 }}>
                  Počet otázek
                </span>
                <Segmented
                  value={rounds}
                  onChange={(v) => setRounds(v)}
                  options={[5, 10, 15].map((n) => ({ value: n, label: String(n) }))}
                />
              </Flex>
            ) : (
              <Flex gap={12} align='center' wrap>
                <span className='field-label' style={{ margin: 0 }}>
                  Kluby
                </span>
                <Segmented<GridVariant>
                  value={variant}
                  onChange={(v) => setVariant(v)}
                  options={[
                    { value: 'world', label: 'Evropské' },
                    { value: 'czech', label: 'Česká liga' },
                  ]}
                />
              </Flex>
            )}
            <Button type='primary' size='large' loading={creating} onClick={create}>
              Založit místnost
            </Button>
          </Flex>
        </Card>

        <Card title='Připojit se'>
          <Flex vertical gap={12}>
            <Typography.Text type='secondary'>
              Zadej kód, který ti poslal zakladatel.
            </Typography.Text>
            <Input
              size='large'
              className='room-code-input'
              value={code}
              maxLength={4}
              placeholder='ABCD'
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
              onPressEnter={join}
              aria-label='Kód místnosti'
            />
            <Button size='large' onClick={join}>
              Připojit se
            </Button>
          </Flex>
        </Card>
      </div>
    </>
  );
};

export default Party;

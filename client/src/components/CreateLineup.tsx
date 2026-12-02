import { Button, Card, Input, Modal, Select, Typography } from 'antd';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ROUTES } from '../constants/routes';
import { FORMATIONS, PLAYER_POSITIONS } from '../config/config';
import { useLineupStore } from '../store/lineupStore';
import transformData from '../utils/transformData';
import type { Player } from '../types';

const { Text } = Typography;

interface FormData {
  id: string;
  name: string;
  coach: string;
  description: string;
  year: number;
  opponent: string;
  formation: string;
  players: Player[];
}

interface PlayerPosition {
  top: string;
  left: string;
}

const Create = () => {
  const navigate = useNavigate();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const defaulFormation = '4-3-3';
  const [playerData, setPlayerData] = useState<{ [key: string]: string }>({});
  const [formation, setFormation] = useState(defaulFormation);
  const [data, setData] = useState<FormData>({
    id: '',
    name: '',
    coach: '',
    description: '',
    year: 0,
    opponent: '',
    formation: '',
    players: [],
  });

  const handleChangePlayers = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setPlayerData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
  };

  const handleModalOk = () => {
    setIsModalOpen(false);
    navigate(ROUTES.INDEX);
  };

  // Při změně formace ponech jen jména na pozicích, které v nové formaci existují.
  const changeFormation = (value: string) => {
    const slots = FORMATIONS.find((f) => f.value === value)?.players ?? [];
    setFormation(value);
    setPlayerData((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([slot]) => slots.includes(slot))),
    );
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    attribute: keyof FormData,
  ) => {
    const { value } = e.target;
    setData((prevData) => ({
      ...prevData,
      [attribute]: value,
    }));
  };

  const { createLineup } = useLineupStore();
  const handleSave = async () => {
    const cpy = {
      ...data,
      year: Number(data.year),
      formation,
      players: transformData(playerData),
    };
    try {
      await createLineup(cpy);
      setIsModalOpen(true);
    } catch (error) {
      console.error('Error saving data:', error);
    }
  };

  const isFormValid = () => {
    return (
      data.name !== '' &&
      data.coach !== '' &&
      data.description !== '' &&
      Number(data.year) > 0 &&
      data.opponent !== '' &&
      (FORMATIONS.find((f) => f.value === formation)?.players ?? []).every((slot) =>
        playerData[slot]?.trim(),
      )
    );
  };

  const renderPlayers = () => {
    const positions = PLAYER_POSITIONS.find((p) => p.value === formation);
    if (!positions || !positions.players) {
      return null;
    }
    const playerKeys = Object.keys(positions.players);
    return playerKeys.map((playerKey) => {
      const player: PlayerPosition = positions.players[playerKey];
      const { top, left } = player;
      return (
        <div
          key={playerKey}
          style={{
            position: 'absolute',
            top,
            left,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div aria-hidden='true'>
              <div
                style={{ textAlign: 'center', marginTop: -1, color: 'black', fontWeight: 'bold' }}
              >
                {playerKey}
              </div>
              <img src='/jersey.png' alt='Dres ikona' style={{ width: 40, height: 40 }} />
            </div>
            <Input
              style={{ marginTop: 4, width: 80, textAlign: 'center' }}
              name={playerKey}
              placeholder={playerKey}
              value={playerData[playerKey] || ''}
              onChange={handleChangePlayers}
            />
          </div>
        </div>
      );
    });
  };

  return (
    <>
      <Modal
        title='Sestava uložena'
        open={isModalOpen}
        onOk={handleModalOk}
        cancelButtonProps={{ style: { display: 'none' } }}
      >
        <h2 style={{ color: 'lime' }}>Successfully!</h2>
        <h3>You have created a new squad lineup.</h3>
        <h4>
          Lets hope people sweat when they remember who played for <Text strong>{data.name}</Text>{' '}
          against <Text strong>{data.opponent}</Text> in {data.year}
        </h4>
      </Modal>
      <Link to={ROUTES.INDEX}>← Zpět</Link>
      <div style={{ marginTop: 16 }}>
        <Card title='Team configuration' variant='borderless' style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
            <label style={{ minWidth: 200 }}>
              Formation
              <Select
                defaultValue={defaulFormation}
                style={{ width: '100%' }}
                onChange={changeFormation}
                options={FORMATIONS}
              />
            </label>
            <label style={{ minWidth: 200 }}>
              Team
              <Input onChange={(e) => handleChange(e, 'name')} placeholder='Chelsea FC' />
            </label>
            <label style={{ minWidth: 200 }}>
              Coach
              <Input onChange={(e) => handleChange(e, 'coach')} placeholder='Roberto Di Matteo' />
            </label>
            <label style={{ minWidth: 120 }}>
              Year
              <Input type='number' onChange={(e) => handleChange(e, 'year')} placeholder='2012' />
            </label>
            <label style={{ minWidth: 200 }}>
              Opponent
              <Input onChange={(e) => handleChange(e, 'opponent')} placeholder='Bayern Munchen' />
            </label>
          </div>
          <label style={{ display: 'block', marginTop: 16 }}>
            Description
            <Input.TextArea
              onChange={(e) => handleChange(e, 'description')}
              placeholder='UEFA Champions League final'
              rows={2}
              style={{ width: '100%', resize: 'none' }}
            />
          </label>
        </Card>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, justifyContent: 'center' }}>
          <div id='field' style={{ flex: '1 1 600px', minWidth: 320, maxWidth: 900 }}>
            <div
              style={{
                position: 'relative',
                width: '100%',
                paddingTop: '77.7%', // 700/900 for aspect ratio
                backgroundImage: 'url(/field.jpg)',
                backgroundRepeat: 'no-repeat',
                backgroundSize: 'cover',
                borderRadius: 16,
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
              }}
            >
              <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}>
                {renderPlayers()}
              </div>
            </div>
          </div>
        </div>
        <div style={{ textAlign: 'center', marginTop: 32 }}>
          <Button type='primary' onClick={handleSave} disabled={!isFormValid()}>
            Save squad
          </Button>
        </div>
      </div>
    </>
  );
};

export default Create;

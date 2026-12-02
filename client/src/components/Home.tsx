import { App, Button, Card, Empty, Flex, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { fetchRandomGame } from '../api/games';
import { matchPath, ROUTES } from '../constants/routes';
import { useLineupStore } from '../store/lineupStore';
import TeamListTable from './TeamListTable';

const Home = () => {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const lineups = useLineupStore((s) => s.lineups);
  const loading = useLineupStore((s) => s.loading);
  const fetchLineups = useLineupStore((s) => s.fetchLineups);
  const [loadingRandom, setLoadingRandom] = useState(false);

  useEffect(() => {
    fetchLineups();
  }, [fetchLineups]);

  const handleRandomMatch = async () => {
    setLoadingRandom(true);
    try {
      const game = await fetchRandomGame();
      navigate(matchPath(game.id, game.side));
    } catch {
      message.error('Náhodný zápas se nepodařilo načíst. Běží server?');
    } finally {
      setLoadingRandom(false);
    }
  };

  return (
    <>
      <h1 className='page-title'>Football Lineup Quizzer</h1>
      <Typography.Paragraph type='secondary' style={{ textAlign: 'center', marginTop: -16 }}>
        Poznáš základní sestavu z desítek tisíc skutečných zápasů?
      </Typography.Paragraph>

      <Flex gap={12} wrap justify='center' style={{ marginBottom: 32 }}>
        <Button type='primary' size='large' onClick={handleRandomMatch} loading={loadingRandom}>
          Náhodný zápas
        </Button>
        <Button size='large' onClick={() => navigate(ROUTES.MATCHES)}>
          Procházet zápasy
        </Button>
        <Button size='large' onClick={() => navigate(ROUTES.CREATE_LINEUP)}>
          Vytvořit vlastní sestavu
        </Button>
      </Flex>

      <Card title='Vlastní sestavy'>
        {!loading && lineups.length === 0 ? (
          <Empty description='Zatím tu nejsou žádné vlastní sestavy' />
        ) : (
          <TeamListTable />
        )}
      </Card>
    </>
  );
};

export default Home;

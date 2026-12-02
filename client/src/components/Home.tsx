import {
  AppstoreOutlined,
  ThunderboltOutlined,
  UsergroupAddOutlined,
  BranchesOutlined,
  EditOutlined,
  RiseOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { App, Button, Card, Empty, Flex, Typography } from 'antd';
import { type ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { fetchRandomGame } from '../api/games';
import { matchPath, ROUTES } from '../constants/routes';
import { useLineupStore } from '../store/lineupStore';
import TeamListTable from './TeamListTable';

interface ModeCardProps {
  icon: ReactNode;
  tag: string;
  title: string;
  description: string;
  children: ReactNode;
}

const ModeCard = ({ icon, tag, title, description, children }: ModeCardProps) => (
  <Card className='mode-card'>
    <Flex vertical gap={16} style={{ height: '100%' }}>
      <Flex justify='space-between' align='center'>
        <span className='mode-icon' aria-hidden='true'>
          {icon}
        </span>
        <span className='eyebrow'>{tag}</span>
      </Flex>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          {title}
        </Typography.Title>
        <Typography.Paragraph type='secondary' style={{ margin: '6px 0 0' }}>
          {description}
        </Typography.Paragraph>
      </div>
      <Flex gap={8} wrap style={{ marginTop: 'auto' }}>
        {children}
      </Flex>
    </Flex>
  </Card>
);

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
      <section className='hero'>
        <span className='eyebrow'>Fotbalový vědomostní kvíz</span>
        <h1 className='hero-title'>
          Jak dobře znáš <span className='accent'>fotbal</span>?
        </h1>
        <p className='hero-lead'>
          Sestavy z tisíců skutečných zápasů, kariéry hráčů a tržní hodnoty od Chance Ligy po Ligu
          mistrů.
        </p>
      </section>

      <Card className='party-banner'>
        <Flex justify='space-between' align='center' gap={24} wrap>
          <Flex gap={16} align='center'>
            <span className='mode-icon' aria-hidden='true'>
              <UsergroupAddOutlined />
            </span>
            <div>
              <span className='eyebrow'>Nové · multiplayer</span>
              <Typography.Title level={3} style={{ margin: '2px 0 4px' }}>
                Hra s přáteli
              </Typography.Title>
              <Typography.Text type='secondary'>
                Párty kvíz na čas proti sobě, nebo společná mřížka v týmu. Každý na svém telefonu.
              </Typography.Text>
            </div>
          </Flex>
          <Button type='primary' size='large' onClick={() => navigate(ROUTES.PARTY)}>
            Založit místnost
          </Button>
        </Flex>
      </Card>

      <div className='mode-grid'>
        <ModeCard
          icon={<ThunderboltOutlined />}
          tag='Na čas'
          title='Rychlý kvíz'
          description='Deset otázek, patnáct sekund na každou. Tržní hodnoty, kariéry, přestupy i spoluhráči.'
        >
          <Button type='primary' onClick={() => navigate(ROUTES.QUICK_QUIZ)}>
            Spustit kvíz
          </Button>
        </ModeCard>
        <ModeCard
          icon={<TeamOutlined />}
          tag='Zápasy'
          title='Hádej sestavu'
          description='Doplň základní jedenáctku ze skutečného zápasu – od Chance Ligy po Ligu mistrů.'
        >
          <Button type='primary' onClick={handleRandomMatch} loading={loadingRandom}>
            Náhodný zápas
          </Button>
          <Button onClick={() => navigate(ROUTES.MATCHES)}>Vybrat zápas</Button>
        </ModeCard>
        <ModeCard
          icon={<BranchesOutlined />}
          tag='Denní výzva'
          title='Kariérní cesta'
          description='Podle klubů, kterými hráč prošel, uhodni, o koho jde. Každý den nová výzva.'
        >
          <Button type='primary' onClick={() => navigate(`${ROUTES.CAREER}?mode=daily`)}>
            Denní výzva
          </Button>
          <Button onClick={() => navigate(ROUTES.CAREER)}>Náhodný hráč</Button>
          <Button onClick={() => navigate(`${ROUTES.CAREER}?difficulty=czech`)}>Čeští hráči</Button>
        </ModeCard>
        <ModeCard
          icon={<AppstoreOutlined />}
          tag='Denní výzva'
          title='Fotbalová mřížka'
          description='Devět políček, šest klubů. Najdi hráče, kteří oblékali dres obou týmů.'
        >
          <Button type='primary' onClick={() => navigate(ROUTES.GRID)}>
            Denní mřížka
          </Button>
          <Button onClick={() => navigate(`${ROUTES.GRID}?variant=czech`)}>Česká liga</Button>
        </ModeCard>
        <ModeCard
          icon={<RiseOutlined />}
          tag='Série'
          title='Vyšší, nebo nižší?'
          description='Má další hráč vyšší tržní hodnotu? Byl přestup dražší? Jak dlouhou sérii uděláš?'
        >
          <Button type='primary' onClick={() => navigate(ROUTES.HIGHER_LOWER)}>
            Tržní hodnota
          </Button>
          <Button onClick={() => navigate(`${ROUTES.HIGHER_LOWER}?category=transfer`)}>
            Přestupy
          </Button>
          <Button onClick={() => navigate(`${ROUTES.HIGHER_LOWER}?category=czech`)}>
            Čeští hráči
          </Button>
        </ModeCard>
        <ModeCard
          icon={<EditOutlined />}
          tag='Komunita'
          title='Vlastní sestava'
          description='Vytvoř sestavu, kterou si pamatuješ, a nech ostatní hádat.'
        >
          <Button onClick={() => navigate(ROUTES.CREATE_LINEUP)}>Vytvořit sestavu</Button>
        </ModeCard>
      </div>

      <h2 className='section-title'>Vlastní sestavy</h2>
      <Card>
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

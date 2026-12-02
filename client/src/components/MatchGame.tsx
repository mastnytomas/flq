import { Button } from 'antd';
import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { fetchGameLineup, fetchRandomGame, type Side } from '../api/games';
import { matchPath } from '../constants/routes';
import { FieldGame } from './FieldComponent';

/** Hádání sestavy ze skutečného zápasu (/match/:gameId/:side). */
const MatchGame = () => {
  const params = useParams<{ gameId: string; side: string }>();
  const navigate = useNavigate();
  const [loadingRandom, setLoadingRandom] = useState(false);

  const gameId = Number(params.gameId);
  const side: Side = params.side === 'away' ? 'away' : 'home';
  const other: Side = side === 'home' ? 'away' : 'home';
  const load = useCallback(() => fetchGameLineup(gameId, side), [gameId, side]);

  const randomGame = async () => {
    setLoadingRandom(true);
    try {
      const game = await fetchRandomGame();
      navigate(matchPath(game.id, game.side));
    } finally {
      setLoadingRandom(false);
    }
  };

  const key = `game-${gameId}-${side}`;
  return (
    <FieldGame
      key={key}
      id={key}
      load={load}
      actions={
        <>
          <Link to={matchPath(gameId, other)}>
            Sestava {other === 'home' ? 'domácích' : 'hostů'}
          </Link>
          <Button onClick={randomGame} loading={loadingRandom}>
            Náhodný zápas
          </Button>
        </>
      }
    />
  );
};

export default MatchGame;

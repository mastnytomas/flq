"""Nahrání Transfermarkt datasetu z data/raw do databáze.

Každý běh tabulky fb_* (kromě kariér z Wikidat) celé přepíše, takže je
krok idempotentní. Data jsou zmražená k 6. 7. 2026 – viz README datasetu.
"""
import logging
from datetime import date

import pandas as pd
from sqlalchemy import delete, text

from football_models import (
    Club, Competition, Game, GameLineup, Player, PlayerValuation, Transfer,
)
from pipeline.db import app_context, db
from pipeline.download import RAW_DIR

logger = logging.getLogger(__name__)

CHUNK = 20_000


def _read(table: str, **kwargs) -> pd.DataFrame:
    return pd.read_csv(RAW_DIR / f'{table}.csv.gz', encoding='utf-8', low_memory=False, **kwargs)


def _to_date(series: pd.Series) -> pd.Series:
    return pd.to_datetime(series, errors='coerce').dt.date


def _int(series: pd.Series) -> pd.Series:
    return pd.to_numeric(series, errors='coerce').round().astype('Int64')


def _strip(series: pd.Series) -> pd.Series:
    return series.astype('string').str.strip().replace('', pd.NA)


def _write(model, df: pd.DataFrame) -> None:
    """Smaže tabulku modelu a nahraje do ní DataFrame (jen sloupce modelu)."""
    columns = [c.name for c in model.__table__.columns if c.name in df.columns]
    df = df[columns].astype(object).where(df[columns].notna(), None)
    with db.engine.begin() as conn:
        conn.execute(delete(model.__table__))
        df.to_sql(model.__tablename__, conn, if_exists='append', index=False,
                  chunksize=CHUNK, method='multi' if db.engine.dialect.name != 'sqlite' else None)
    logger.info('%-22s %9d řádků', model.__tablename__, len(df))


def load_competitions() -> None:
    df = _read('competitions').rename(columns={'competition_id': 'id'})
    df['name'] = df['name'].str.replace('-', ' ').str.title()
    _write(Competition, df)


def load_clubs(games: pd.DataFrame, transfers: pd.DataFrame) -> None:
    clubs = _read('clubs').rename(columns={'club_id': 'id'})
    clubs['is_national_team'] = False

    nt = _read('national_teams').rename(columns={'national_team_id': 'id', 'team_image_url': 'image_url'})
    nt['is_national_team'] = True

    known = pd.concat([clubs, nt], ignore_index=True)

    # Soupeři z pohárů, nižších soutěží apod. nejsou v tabulce clubs – doplníme je
    # jako „pahýly“ se jménem z tabulek zápasů a přestupů.
    seen = pd.concat([
        games[['home_club_id', 'home_club_name']].set_axis(['id', 'name'], axis=1),
        games[['away_club_id', 'away_club_name']].set_axis(['id', 'name'], axis=1),
        transfers[['from_club_id', 'from_club_name']].set_axis(['id', 'name'], axis=1),
        transfers[['to_club_id', 'to_club_name']].set_axis(['id', 'name'], axis=1),
    ]).dropna()
    seen['id'] = _int(seen['id'])
    stubs = (seen[~seen['id'].isin(known['id'])]
             .groupby('id')['name'].agg(lambda s: s.mode().iat[0]).reset_index())
    stubs['is_national_team'] = False

    df = pd.concat([known, stubs], ignore_index=True).drop_duplicates('id')
    df['name'] = _strip(df['name'])
    df = df[df['name'].notna()]
    df['last_season'] = _int(df['last_season'])
    logger.info('kluby: %d z datasetu, %d reprezentací, %d doplněno ze zápasů/přestupů',
                len(clubs), len(nt), len(stubs))
    _write(Club, df)


def load_players() -> None:
    df = _read('players').rename(columns={'player_id': 'id'})
    df['date_of_birth'] = _to_date(df['date_of_birth'])
    for col in ['city_of_birth', 'name', 'first_name', 'last_name']:
        df[col] = _strip(df[col])
    for col in ['height_in_cm', 'current_club_id', 'last_season', 'market_value_in_eur',
                'highest_market_value_in_eur', 'international_caps', 'international_goals']:
        df[col] = _int(df[col])
    _write(Player, df)
    # Tabulka hráčů se přepsala – vrátíme propojení na Wikidata z předchozích běhů.
    with db.engine.begin() as conn:
        conn.execute(text(
            'UPDATE fb_players SET wikidata_id = '
            '(SELECT s.wikidata_id FROM fb_wikidata_sync s WHERE s.player_id = fb_players.id)'
        ))


def load_games(games: pd.DataFrame) -> None:
    df = games.rename(columns={'game_id': 'id'}).copy()
    df['date'] = _to_date(df['date'])
    for col in ['home_club_goals', 'away_club_goals', 'attendance', 'season']:
        df[col] = _int(df[col])
    _write(Game, df)


def load_lineups() -> None:
    df = _read('game_lineups', usecols=['game_id', 'player_id', 'club_id', 'player_name',
                                        'type', 'position', 'number', 'team_captain'])
    before = len(df)
    df = df.drop_duplicates(['game_id', 'player_id'])
    if before != len(df):
        logger.info('sestavy: odstraněno %d duplicit', before - len(df))
    df['starting'] = df['type'].eq('starting_lineup')
    df['team_captain'] = df['team_captain'].fillna(0).astype(int).astype(bool)
    df['number'] = df['number'].astype('string').replace({'-': pd.NA})
    _write(GameLineup, df)


def load_transfers(transfers: pd.DataFrame) -> None:
    df = transfers.copy()
    df['transfer_date'] = _to_date(df['transfer_date'])
    # V datasetu je pár set přestupů s datem daleko v budoucnosti (chybná data).
    future = df['transfer_date'] > date.today()
    if future.any():
        logger.info('přestupy: vynechávám %d záznamů s budoucím datem', int(future.sum()))
        df = df[~future]
    for col in ['transfer_fee', 'market_value_in_eur', 'from_club_id', 'to_club_id']:
        df[col] = _int(df[col])
    _write(Transfer, df)


def load_valuations() -> None:
    df = _read('player_valuations').rename(columns={'current_club_id': 'club_id'})
    df['date'] = _to_date(df['date'])
    df['market_value_in_eur'] = _int(df['market_value_in_eur'])
    df = df.dropna(subset=['date', 'market_value_in_eur'])
    _write(PlayerValuation, df)


def run() -> None:
    with app_context():
        games = _read('games')
        transfers = _read('transfers')
        load_competitions()
        load_clubs(games, transfers)
        load_players()
        load_games(games)
        load_transfers(transfers)
        load_valuations()
        load_lineups()

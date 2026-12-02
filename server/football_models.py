"""Fotbalová data pro herní módy (plní je pipeline, viz pipeline/).

ID hráčů, klubů, zápasů a soutěží jsou převzatá z Transfermarktu, takže se
dají snadno propojit mezi sebou i s Wikidaty (vlastnosti P2446 / P7223).
"""
from models import db


class Competition(db.Model):
    __tablename__ = 'fb_competitions'

    id = db.Column(db.String(10), primary_key=True)          # např. 'TS1', 'GB1', 'CL'
    name = db.Column(db.String(120), nullable=False)
    type = db.Column(db.String(40))                          # domestic_league, international_cup…
    sub_type = db.Column(db.String(60))
    country_name = db.Column(db.String(80))


class Club(db.Model):
    """Kluby i reprezentace (Transfermarkt je vede ve stejném číselníku)."""
    __tablename__ = 'fb_clubs'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(160), nullable=False, index=True)
    domestic_competition_id = db.Column(db.String(10), index=True)
    is_national_team = db.Column(db.Boolean, default=False, nullable=False)
    country_name = db.Column(db.String(80))
    stadium_name = db.Column(db.String(160))
    coach_name = db.Column(db.String(120))
    last_season = db.Column(db.Integer)
    image_url = db.Column(db.String(300))


class Player(db.Model):
    __tablename__ = 'fb_players'

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(160), nullable=False, index=True)
    first_name = db.Column(db.String(80))
    last_name = db.Column(db.String(100), index=True)
    date_of_birth = db.Column(db.Date)
    country_of_citizenship = db.Column(db.String(80), index=True)
    country_of_birth = db.Column(db.String(80))
    position = db.Column(db.String(30))                      # Goalkeeper/Defender/Midfield/Attack
    sub_position = db.Column(db.String(40))
    foot = db.Column(db.String(10))
    height_in_cm = db.Column(db.Integer)
    current_club_id = db.Column(db.Integer, index=True)
    last_season = db.Column(db.Integer, index=True)
    market_value_in_eur = db.Column(db.BigInteger)
    highest_market_value_in_eur = db.Column(db.BigInteger, index=True)
    international_caps = db.Column(db.Integer)
    international_goals = db.Column(db.Integer)
    image_url = db.Column(db.String(300))
    wikidata_id = db.Column(db.String(20), index=True)       # doplní krok wikidata


class Game(db.Model):
    __tablename__ = 'fb_games'

    id = db.Column(db.Integer, primary_key=True)
    competition_id = db.Column(db.String(10), index=True)
    season = db.Column(db.Integer, index=True)
    round = db.Column(db.String(80))
    date = db.Column(db.Date, index=True)
    home_club_id = db.Column(db.Integer, index=True)
    away_club_id = db.Column(db.Integer, index=True)
    home_club_name = db.Column(db.String(160))
    away_club_name = db.Column(db.String(160))
    home_club_goals = db.Column(db.Integer)
    away_club_goals = db.Column(db.Integer)
    home_club_formation = db.Column(db.String(40))
    away_club_formation = db.Column(db.String(40))
    home_club_manager_name = db.Column(db.String(120))
    away_club_manager_name = db.Column(db.String(120))
    stadium = db.Column(db.String(160))
    attendance = db.Column(db.Integer)
    referee = db.Column(db.String(120))


class GameLineup(db.Model):
    __tablename__ = 'fb_game_lineups'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    game_id = db.Column(db.Integer, nullable=False, index=True)
    club_id = db.Column(db.Integer, nullable=False)
    player_id = db.Column(db.Integer, index=True)
    player_name = db.Column(db.String(160))
    starting = db.Column(db.Boolean, nullable=False)          # základní sestava vs. lavička
    position = db.Column(db.String(40))
    number = db.Column(db.String(5))
    team_captain = db.Column(db.Boolean, default=False)


class Transfer(db.Model):
    __tablename__ = 'fb_transfers'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    player_id = db.Column(db.Integer, nullable=False, index=True)
    player_name = db.Column(db.String(160))
    transfer_date = db.Column(db.Date, index=True)
    transfer_season = db.Column(db.String(10))
    from_club_id = db.Column(db.Integer, index=True)
    to_club_id = db.Column(db.Integer, index=True)
    from_club_name = db.Column(db.String(160))
    to_club_name = db.Column(db.String(160))
    transfer_fee = db.Column(db.BigInteger)                  # None = neznámá částka
    market_value_in_eur = db.Column(db.BigInteger)


class PlayerValuation(db.Model):
    __tablename__ = 'fb_player_valuations'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    player_id = db.Column(db.Integer, nullable=False, index=True)
    date = db.Column(db.Date, nullable=False)
    market_value_in_eur = db.Column(db.BigInteger, nullable=False)
    club_id = db.Column(db.Integer)


class CareerStint(db.Model):
    """Působení hráče v týmu podle Wikidat (vč. mládeže a reprezentací)."""
    __tablename__ = 'fb_career_stints'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    player_id = db.Column(db.Integer, nullable=False, index=True)
    team_wikidata_id = db.Column(db.String(20), nullable=False)
    team_name = db.Column(db.String(200))
    club_id = db.Column(db.Integer, index=True)              # Transfermarkt ID týmu, pokud ho Wikidata znají
    is_national_team = db.Column(db.Boolean, default=False, nullable=False)
    start_year = db.Column(db.Integer)
    end_year = db.Column(db.Integer)


class WikidataSync(db.Model):
    """Které hráče už krok wikidata zpracoval (kvůli navazování a obnově)."""
    __tablename__ = 'fb_wikidata_sync'

    player_id = db.Column(db.Integer, primary_key=True)
    wikidata_id = db.Column(db.String(20))                   # None = hráč na Wikidatech nenalezen
    fetched_at = db.Column(db.DateTime, nullable=False)

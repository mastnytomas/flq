"""Sdílená data pro kvízové módy: výběr hráčů, kariéry a mřížky klubů."""
import random
import unicodedata
from functools import lru_cache

from sqlalchemy import func, select

from football_models import CareerStint, Club, Player
from models import db

MIN_CLUBS = 3
FOCUS_COUNTRY = 'Czech Republic'
DIFFICULTIES = {
    # obtížnost → (min. nejvyšší tržní hodnota, filtr národnosti)
    'easy': (50_000_000, None),
    'medium': (15_000_000, None),
    'hard': (3_000_000, None),
    'czech': (1_000_000, FOCUS_COUNTRY),
}

POSITIONS_CS = {
    'Goalkeeper': 'brankář', 'Centre-Back': 'stoper', 'Left-Back': 'levý obránce',
    'Right-Back': 'pravý obránce', 'Defender': 'obránce', 'Sweeper': 'libero',
    'Defensive Midfield': 'defenzivní záložník', 'Central Midfield': 'střední záložník',
    'Left Midfield': 'levý záložník', 'Right Midfield': 'pravý záložník',
    'Attacking Midfield': 'ofenzivní záložník', 'Midfield': 'záložník',
    'Left Winger': 'levé křídlo', 'Right Winger': 'pravé křídlo',
    'Second Striker': 'podhrotový útočník', 'Centre-Forward': 'centrální útočník',
    'Attack': 'útočník',
}


def normalize(text: str) -> str:
    decomposed = unicodedata.normalize('NFKD', text or '')
    return ''.join(c for c in decomposed if not unicodedata.combining(c)).casefold()



# --- Hráči a kariéry -------------------------------------------------------------------

def player_pool(difficulty: str) -> list[int]:
    min_value, country = DIFFICULTIES[difficulty]
    clubs = (select(CareerStint.player_id)
             .where(CareerStint.is_national_team.is_(False))
             .group_by(CareerStint.player_id)
             .having(func.count(func.distinct(CareerStint.team_wikidata_id)) >= MIN_CLUBS))
    stmt = (select(Player.id)
            .where(Player.highest_market_value_in_eur >= min_value, Player.id.in_(clubs))
            .order_by(Player.id))
    if country:
        stmt = stmt.where(Player.country_of_citizenship == country)
    return list(db.session.scalars(stmt))


def player_career(player_id: int) -> list[dict]:
    stints = db.session.execute(
        select(CareerStint.team_name, CareerStint.start_year, CareerStint.end_year,
               CareerStint.club_id)
        .where(CareerStint.player_id == player_id, CareerStint.is_national_team.is_(False))
        .order_by(CareerStint.start_year.is_(None), CareerStint.start_year,
                  CareerStint.end_year.is_(None), CareerStint.end_year)
    ).all()

    career: list[dict] = []
    for name, start, end, club_id in stints:
        prev = career[-1] if career else None
        # Navazující působení ve stejném klubu (např. hostování → přestup) sloučíme.
        if prev and prev['team'] == name:
            if prev['to'] is not None:
                prev['to'] = None if end is None else max(end, prev['to'])
            continue
        career.append({'team': name, 'clubId': club_id, 'from': start, 'to': end})
    return career


def national_team(player_id: int) -> str | None:
    return db.session.scalar(
        select(CareerStint.team_name)
        .where(CareerStint.player_id == player_id, CareerStint.is_national_team.is_(True))
        .order_by(CareerStint.start_year.desc().nulls_last())
        .limit(1))


# --- Mřížka klubů ----------------------------------------------------------------------
# 3 × 3 kluby: do každého políčka patří hráč, který působil v klubu řádku i sloupce.

GRID_SIZE = 3
GRID_MIN_ANSWERS = 3
GRID_ATTEMPTS = 3000
GRID_VARIANTS = {
    # varianta → (počet klubů v nabídce, filtr soutěže klubu)
    'world': 48,
    'czech': 14,
}
CLUB_LOGO = 'https://tmssl.akamaized.net/images/wappen/head/{}.png'


@lru_cache(maxsize=1)
def grid_members() -> dict[str, frozenset[int]]:
    """Klub (Wikidata QID) → množina hráčů, kteří v něm kdy působili."""
    members: dict[str, set[int]] = {}
    for qid, pid in db.session.execute(
            select(CareerStint.team_wikidata_id, CareerStint.player_id)
            .where(CareerStint.is_national_team.is_(False))):
        members.setdefault(qid, set()).add(pid)
    return {qid: frozenset(pids) for qid, pids in members.items()}


@lru_cache(maxsize=len(GRID_VARIANTS))
def grid_pool(variant: str) -> tuple[dict, ...]:
    """Nejznámější kluby varianty – podle počtu hráčů s vyšší tržní hodnotou."""
    stmt = (select(CareerStint.team_wikidata_id, func.min(CareerStint.team_name),
                   func.max(CareerStint.club_id),
                   func.count(func.distinct(CareerStint.player_id)).label('n'))
            .join(Player, Player.id == CareerStint.player_id)
            .where(CareerStint.is_national_team.is_(False))
            .group_by(CareerStint.team_wikidata_id)
            .order_by(func.count(func.distinct(CareerStint.player_id)).desc())
            .limit(GRID_VARIANTS[variant]))
    if variant == 'czech':
        czech_clubs = select(Club.id).where(Club.domestic_competition_id == 'TS1')
        stmt = stmt.where(CareerStint.club_id.in_(czech_clubs))
    else:
        stmt = stmt.where(Player.highest_market_value_in_eur >= 5_000_000)
    return tuple({'id': qid, 'name': name, 'logoUrl': CLUB_LOGO.format(club_id) if club_id else None}
                 for qid, name, club_id, _n in db.session.execute(stmt).all())


def generate_grid(variant: str, rng: random.Random) -> tuple[list[dict], list[dict]] | None:
    pool = list(grid_pool(variant))
    members = grid_members()
    for _ in range(GRID_ATTEMPTS):
        clubs = rng.sample(pool, GRID_SIZE * 2)
        rows, cols = clubs[:GRID_SIZE], clubs[GRID_SIZE:]
        if all(len(members[r['id']] & members[c['id']]) >= GRID_MIN_ANSWERS
               for r in rows for c in cols):
            return rows, cols
    return None


def grid_puzzle(variant: str, rng: random.Random) -> dict | None:
    """Mřížka připravená pro klienta: kluby řádků a sloupců + počty správných odpovědí."""
    generated = generate_grid(variant, rng)
    if not generated:
        return None
    rows, cols = generated
    members = grid_members()
    return {
        'variant': variant,
        'rows': rows,
        'cols': cols,
        # počet správných odpovědí v každém políčku (řádek × sloupec)
        'answers': [[len(members[r['id']] & members[c['id']]) for c in cols] for r in rows],
    }


def grid_check(row: str, col: str, player_id: int) -> bool:
    members = grid_members()
    return player_id in members.get(row, frozenset()) & members.get(col, frozenset())

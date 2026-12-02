"""Kvízové módy nad fb_* daty: Kariérní cesta, Vyšší/nižší, Fotbalová mřížka a hledání hráčů."""
import hashlib
import random
import unicodedata
from datetime import date
from functools import lru_cache

from flask import Blueprint, abort, jsonify, request
from sqlalchemy import func, select

from football_models import CareerStint, Club, Player, Transfer
from models import db

quiz_bp = Blueprint('quiz', __name__, url_prefix='/api/quiz')

MIN_CLUBS = 3
FOCUS_COUNTRY = 'Czech Republic'
DIFFICULTIES = {
    # obtížnost → (min. nejvyšší tržní hodnota, filtr národnosti)
    'easy': (50_000_000, None),
    'medium': (15_000_000, None),
    'hard': (3_000_000, None),
    'czech': (1_000_000, FOCUS_COUNTRY),
}
SEARCH_LIMIT = 10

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


# --- Kariérní cesta --------------------------------------------------------------------

def _pool(difficulty: str) -> list[int]:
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


def _career(player_id: int) -> list[dict]:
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


def _national_team(player_id: int) -> str | None:
    return db.session.scalar(
        select(CareerStint.team_name)
        .where(CareerStint.player_id == player_id, CareerStint.is_national_team.is_(True))
        .order_by(CareerStint.start_year.desc().nulls_last())
        .limit(1))


@quiz_bp.route('/career', methods=['GET'])
def career_puzzle():
    """Hádanka: kariéra hráče + postupně odkrývané nápovědy.

    ?difficulty=easy|medium|hard|czech&mode=random|daily
    """
    difficulty = request.args.get('difficulty', 'medium')
    if difficulty not in DIFFICULTIES:
        abort(400, 'Neznámá obtížnost')
    mode = request.args.get('mode', 'random')

    pool = _pool(difficulty)
    if not pool:
        abort(404)
    if mode == 'daily':
        day = date.today().isoformat()
        digest = hashlib.sha256(f'{day}:{difficulty}'.encode()).digest()
        player_id = pool[int.from_bytes(digest[:8], 'big') % len(pool)]
    else:
        exclude = {int(x) for x in request.args.get('exclude', '').split(',') if x.isdigit()}
        candidates = [p for p in pool if p not in exclude] or pool
        player_id = db.session.scalar(
            select(Player.id).where(Player.id.in_(candidates)).order_by(func.random()).limit(1))

    player = db.session.get(Player, player_id)
    surname = player.last_name or player.name
    position = player.sub_position or player.position
    caps = player.international_caps
    hints = [
        {'key': 'position', 'label': 'Pozice', 'value': POSITIONS_CS.get(position, position)},
        {'key': 'born', 'label': 'Rok narození',
         'value': player.date_of_birth.year if player.date_of_birth else None},
        # Reprezentace z Wikidat má český název; jinak aspoň země z Transfermarktu.
        {'key': 'nationality', 'label': 'Reprezentace',
         'value': _national_team(player.id) or player.country_of_citizenship},
        {'key': 'caps', 'label': 'Starty za reprezentaci', 'value': caps if caps else None},
        {'key': 'initial', 'label': 'Příjmení začíná na', 'value': surname[:1].upper()},
    ]
    return jsonify({'success': True, 'data': {
        'mode': mode,
        'difficulty': difficulty,
        'date': date.today().isoformat() if mode == 'daily' else None,
        'career': _career(player.id),
        'hints': [h for h in hints if h['value']],
        'answer': {
            'id': player.id,
            'name': player.name,
            'imageUrl': player.image_url,
            'highestMarketValue': player.highest_market_value_in_eur,
        },
    }})


# --- Vyhledávání hráčů (našeptávač) ----------------------------------------------------

@lru_cache(maxsize=1)
def _search_index() -> list[tuple[int, str, str, int, str | None, int | None]]:
    rows = db.session.execute(
        select(Player.id, Player.name, Player.highest_market_value_in_eur,
               Player.country_of_citizenship, Player.date_of_birth)
    ).all()
    index = [(pid, name, normalize(name), mv or 0, country, dob.year if dob else None)
             for pid, name, mv, country, dob in rows]
    index.sort(key=lambda r: -r[3])  # známější hráči první
    return index


@quiz_bp.route('/players/search', methods=['GET'])
def search_players():
    """Našeptávač hráčů: ?q=souc → hráči, jejichž jméno nebo příjmení začíná na dotaz."""
    q = normalize(request.args.get('q', '').strip())
    if len(q) < 2:
        return jsonify({'success': True, 'data': []})

    results = []
    for pid, name, norm, _mv, country, born in _search_index():
        if norm.startswith(q) or any(part.startswith(q) for part in norm.split()) or (len(q) >= 4 and q in norm):
            results.append({'id': pid, 'name': name, 'country': country, 'born': born})
            if len(results) >= SEARCH_LIMIT:
                break
    return jsonify({'success': True, 'data': results})


# --- Vyšší / nižší ---------------------------------------------------------------------

HIGHER_LOWER = {
    # kategorie → popis hodnoty, která se porovnává
    'market': 'nejvyšší tržní hodnota v kariéře',
    'czech': 'nejvyšší tržní hodnota v kariéře',
    'transfer': 'přestupová částka',
}
HL_BATCH = 40


@quiz_bp.route('/higher-lower', methods=['GET'])
def higher_lower():
    """Náhodná řada položek s hodnotou v eurech: ?category=market|czech|transfer."""
    category = request.args.get('category', 'market')
    if category not in HIGHER_LOWER:
        abort(400, 'Neznámá kategorie')

    if category == 'transfer':
        rows = db.session.execute(
            select(Transfer.id, Transfer.player_name, Transfer.from_club_name,
                   Transfer.to_club_name, Transfer.transfer_season, Transfer.transfer_fee,
                   Player.image_url, Player.id)
            .outerjoin(Player, Player.id == Transfer.player_id)
            .where(Transfer.transfer_fee >= 5_000_000)
            .order_by(func.random()).limit(HL_BATCH)
        ).all()
        items = [{
            'key': f't{tid}', 'playerId': pid, 'title': name,
            'subtitle': f'{src} → {dst}', 'detail': f'sezóna {season}' if season else None,
            'imageUrl': image, 'value': fee,
        } for tid, name, src, dst, season, fee, image, pid in rows]
    else:
        min_value = 1_000_000 if category == 'czech' else 10_000_000
        stmt = (select(Player.id, Player.name, Player.sub_position, Player.position,
                       Player.country_of_citizenship, Player.date_of_birth,
                       Player.image_url, Player.highest_market_value_in_eur)
                .where(Player.highest_market_value_in_eur >= min_value)
                .order_by(func.random()).limit(HL_BATCH))
        if category == 'czech':
            stmt = stmt.where(Player.country_of_citizenship == FOCUS_COUNTRY)
        items = [{
            'key': f'p{pid}', 'playerId': pid, 'title': name,
            'subtitle': ' · '.join(filter(None, [
                POSITIONS_CS.get(sub or pos, sub or pos), country,
                f'nar. {dob.year}' if dob else None])),
            'detail': None, 'imageUrl': image, 'value': value,
        } for pid, name, sub, pos, country, dob, image, value in db.session.execute(stmt).all()]

    return jsonify({'success': True, 'data': {
        'category': category, 'metric': HIGHER_LOWER[category], 'items': items}})


# --- Fotbalová mřížka ------------------------------------------------------------------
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
def _grid_members() -> dict[str, frozenset[int]]:
    """Klub (Wikidata QID) → množina hráčů, kteří v něm kdy působili."""
    members: dict[str, set[int]] = {}
    for qid, pid in db.session.execute(
            select(CareerStint.team_wikidata_id, CareerStint.player_id)
            .where(CareerStint.is_national_team.is_(False))):
        members.setdefault(qid, set()).add(pid)
    return {qid: frozenset(pids) for qid, pids in members.items()}


@lru_cache(maxsize=len(GRID_VARIANTS))
def _grid_pool(variant: str) -> tuple[dict, ...]:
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


def _generate_grid(variant: str, rng: random.Random) -> tuple[list[dict], list[dict]] | None:
    pool = list(_grid_pool(variant))
    members = _grid_members()
    for _ in range(GRID_ATTEMPTS):
        clubs = rng.sample(pool, GRID_SIZE * 2)
        rows, cols = clubs[:GRID_SIZE], clubs[GRID_SIZE:]
        if all(len(members[r['id']] & members[c['id']]) >= GRID_MIN_ANSWERS
               for r in rows for c in cols):
            return rows, cols
    return None


@quiz_bp.route('/grid', methods=['GET'])
def grid():
    """Mřížka klubů: ?variant=world|czech&mode=random|daily."""
    variant = request.args.get('variant', 'world')
    if variant not in GRID_VARIANTS:
        abort(400, 'Neznámá varianta')
    mode = request.args.get('mode', 'random')
    today = date.today().isoformat()
    if mode == 'daily':
        seed = int.from_bytes(hashlib.sha256(f'grid:{today}:{variant}'.encode()).digest()[:8], 'big')
        rng = random.Random(seed)
    else:
        rng = random.Random()

    generated = _generate_grid(variant, rng)
    if not generated:
        abort(404)
    rows, cols = generated
    members = _grid_members()
    return jsonify({'success': True, 'data': {
        'variant': variant,
        'mode': mode,
        'date': today if mode == 'daily' else None,
        'rows': rows,
        'cols': cols,
        # počet správných odpovědí v každém políčku (řádek × sloupec)
        'answers': [[len(members[r['id']] & members[c['id']]) for c in cols] for r in rows],
    }})


def _grid_cell(row: str, col: str) -> frozenset[int]:
    members = _grid_members()
    if row not in members or col not in members:
        abort(400, 'Neznámý klub')
    return members[row] & members[col]


@quiz_bp.route('/grid/check', methods=['GET'])
def grid_check():
    """Ověří tip: ?row=QID&col=QID&player=ID → {correct, answers}."""
    cell = _grid_cell(request.args.get('row', ''), request.args.get('col', ''))
    player = request.args.get('player', type=int)
    return jsonify({'success': True, 'data': {'correct': player in cell, 'answers': len(cell)}})


@quiz_bp.route('/grid/solutions', methods=['GET'])
def grid_solutions():
    """Nejznámější správné odpovědi pro políčko: ?row=QID&col=QID."""
    cell = _grid_cell(request.args.get('row', ''), request.args.get('col', ''))
    rows = db.session.execute(
        select(Player.id, Player.name)
        .where(Player.id.in_(cell))
        .order_by(Player.highest_market_value_in_eur.desc().nulls_last())
        .limit(5)).all()
    return jsonify({'success': True, 'data': [{'id': pid, 'name': name} for pid, name in rows]})

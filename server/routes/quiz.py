"""Kvízové módy nad fb_* daty: Kariérní cesta, Vyšší/nižší, Mřížka, Rychlý kvíz a hledání hráčů."""
import hashlib
import random
from datetime import date
from functools import lru_cache

from flask import Blueprint, abort, jsonify, request
from sqlalchemy import func, select

from football_models import Player, Transfer
from services.quiz_data import (FOCUS_COUNTRY, GRID_VARIANTS, POSITIONS_CS, DIFFICULTIES,
                                grid_members, grid_puzzle, national_team, normalize,
                                player_career, player_pool)
from models import db
from services.questions import generate_questions

quiz_bp = Blueprint('quiz', __name__, url_prefix='/api/quiz')

SEARCH_LIMIT = 10


# --- Kariérní cesta --------------------------------------------------------------------

@quiz_bp.route('/career', methods=['GET'])
def career_puzzle():
    """Hádanka: kariéra hráče + postupně odkrývané nápovědy.

    ?difficulty=easy|medium|hard|czech&mode=random|daily
    """
    difficulty = request.args.get('difficulty', 'medium')
    if difficulty not in DIFFICULTIES:
        abort(400, 'Neznámá obtížnost')
    mode = request.args.get('mode', 'random')

    pool = player_pool(difficulty)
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
         'value': national_team(player.id) or player.country_of_citizenship},
        {'key': 'caps', 'label': 'Starty za reprezentaci', 'value': caps if caps else None},
        {'key': 'initial', 'label': 'Příjmení začíná na', 'value': surname[:1].upper()},
    ]
    return jsonify({'success': True, 'data': {
        'mode': mode,
        'difficulty': difficulty,
        'date': date.today().isoformat() if mode == 'daily' else None,
        'career': player_career(player.id),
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

    puzzle = grid_puzzle(variant, rng)
    if not puzzle:
        abort(404)
    return jsonify({'success': True, 'data': {
        **puzzle, 'mode': mode, 'date': today if mode == 'daily' else None}})


def _grid_cell(row: str, col: str) -> frozenset[int]:
    members = grid_members()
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


# --- Rychlý kvíz -----------------------------------------------------------------------

@quiz_bp.route('/questions', methods=['GET'])
def questions():
    """Sada otázek s výběrem odpovědí: ?count=10 (max. 20). Vyhodnocuje se na klientovi."""
    count = max(1, min(request.args.get('count', 10, type=int), 20))
    return jsonify({'success': True, 'data': generate_questions(count)})

"""Generátor otázek s výběrem odpovědí pro Rychlý kvíz a Párty kvíz.

Každá otázka je slovník:
    {id, type, prompt, detail: [str], imageUrl, options: [{id, label, sub, imageUrl}],
     answer: id správné možnosti, explanation: str}
"""
import random
import uuid
from collections.abc import Callable

from sqlalchemy import func, select

from football_models import Player, Transfer
from models import db
from services.quiz_data import (POSITIONS_CS, grid_members, grid_pool, player_career,
                                player_pool)

OPTION_IDS = 'abcd'
QuestionGen = Callable[[random.Random], dict | None]


def format_eur(value: int | None) -> str:
    if not value:
        return '–'
    if value >= 1_000_000:
        millions = value / 1_000_000
        text = f'{millions:.1f}'.rstrip('0').rstrip('.').replace('.', ',')
        return f'{text} mil. €'
    return f'{round(value / 1000)} tis. €'


def _years(start: int | None, end: int | None) -> str:
    if start is None:
        return '?'
    if end is None:
        return f'{start}–'
    return str(start) if start == end else f'{start}–{end}'


def _best_known(player_ids, limit: int) -> list:
    """Nejznámější hráči z množiny (podle nejvyšší tržní hodnoty)."""
    return db.session.execute(
        select(Player.id, Player.name).where(Player.id.in_(player_ids))
        .order_by(Player.highest_market_value_in_eur.desc().nulls_last()).limit(limit)).all()


def _player_sub(position: str | None, country: str | None) -> str:
    return ' · '.join(filter(None, [POSITIONS_CS.get(position or '', position), country]))


def _question(qtype: str, prompt: str, options: list[dict], answer_index: int,
              rng: random.Random, explanation: str, detail: list[str] | None = None,
              image_url: str | None = None) -> dict:
    """Zamíchá možnosti a přidělí jim id a–d."""
    order = list(range(len(options)))
    rng.shuffle(order)
    shuffled, answer = [], ''
    for new_index, old_index in enumerate(order):
        option = {'sub': None, 'imageUrl': None, **options[old_index], 'id': OPTION_IDS[new_index]}
        shuffled.append(option)
        if old_index == answer_index:
            answer = option['id']
    return {
        'id': uuid.uuid4().hex[:10], 'type': qtype, 'prompt': prompt, 'detail': detail or [],
        'imageUrl': image_url, 'options': shuffled, 'answer': answer, 'explanation': explanation,
    }


def _random_players(count: int, min_value: int, exclude: frozenset[int] = frozenset(),
                    where=None) -> list:
    """Náhodní hráči s nejvyšší tržní hodnotou aspoň `min_value`."""
    stmt = (select(Player.id, Player.name, Player.sub_position, Player.position,
                   Player.country_of_citizenship, Player.image_url,
                   Player.highest_market_value_in_eur, Player.date_of_birth)
            .where(Player.highest_market_value_in_eur >= min_value)
            .order_by(func.random()).limit(count + len(exclude)))
    if where is not None:
        stmt = stmt.where(where)
    rows = [r for r in db.session.execute(stmt).all() if r.id not in exclude]
    return rows[:count]


# --- Typy otázek -----------------------------------------------------------------------

def market_value_question(rng: random.Random) -> dict | None:
    """Kdo z dvojice měl vyšší nejvyšší tržní hodnotu?"""
    players = _random_players(2, 10_000_000)
    if len(players) < 2 or players[0].highest_market_value_in_eur == players[1].highest_market_value_in_eur:
        return None
    options = [{'label': p.name, 'sub': _player_sub(p.sub_position or p.position, p.country_of_citizenship),
                'imageUrl': p.image_url} for p in players]
    winner = 0 if players[0].highest_market_value_in_eur > players[1].highest_market_value_in_eur else 1
    explanation = ' · '.join(f'{p.name}: {format_eur(p.highest_market_value_in_eur)}' for p in players)
    return _question('market', 'Kdo měl v kariéře vyšší tržní hodnotu?', options, winner, rng,
                     explanation)


def career_question(rng: random.Random) -> dict | None:
    """Čí je to kariéra? Čtyři hráči na podobném postu."""
    pool = player_pool('easy')
    if not pool:
        return None
    player = db.session.get(Player, rng.choice(pool))
    career = player_career(player.id)
    if len(career) < 3:
        return None
    position = player.position
    distractors = _random_players(3, 15_000_000, exclude=frozenset({player.id}),
                                  where=Player.position == position if position else None)
    if len(distractors) < 3:
        return None
    options = [{'label': player.name}] + [{'label': d.name} for d in distractors]
    detail = [f"{step['team']} ({_years(step['from'], step['to'])})" for step in career[-6:]]
    if len(career) > 6:
        detail.insert(0, '…')
    return _question('career', 'Čí je to kariéra?', options, 0, rng,
                     f'Byl to {player.name}.', detail=detail)


def shared_club_question(rng: random.Random) -> dict | None:
    """Kdo hrál za oba kluby? Ostatní hráli jen za první z nich."""
    clubs = list(grid_pool('world'))
    members = grid_members()
    for _ in range(30):
        a, b = rng.sample(clubs, 2)
        both = members[a['id']] & members[b['id']]
        only_a = members[a['id']] - members[b['id']]
        if not both or len(only_a) < 3:
            continue
        correct = _best_known(both, 3)
        wrong = _best_known(only_a, 12)
        if not correct or len(wrong) < 3:
            continue
        answer = rng.choice(correct)
        options = [{'label': answer.name}] + [{'label': w.name} for w in rng.sample(wrong, 3)]
        return _question('shared', f"Kdo hrál za {a['name']} i {b['name']}?", options, 0, rng,
                         f"{answer.name} prošel oběma kluby.")
    return None


def transfer_question(rng: random.Random) -> dict | None:
    """Kam přestoupil hráč za danou částku?"""
    rows = db.session.execute(
        select(Transfer.player_name, Transfer.from_club_name, Transfer.to_club_name,
               Transfer.transfer_season, Transfer.transfer_fee, Player.image_url)
        .outerjoin(Player, Player.id == Transfer.player_id)
        .where(Transfer.transfer_fee >= 10_000_000)
        .order_by(func.random()).limit(12)).all()
    if not rows:
        return None
    pick = rows[0]
    others = []
    for r in rows[1:]:
        if r.to_club_name not in (pick.to_club_name, pick.from_club_name) and r.to_club_name not in others:
            others.append(r.to_club_name)
    if len(others) < 3:
        return None
    options = [{'label': pick.to_club_name}] + [{'label': name} for name in others[:3]]
    prompt = f'Kam přestoupil {pick.player_name} v sezóně {pick.transfer_season} za {format_eur(pick.transfer_fee)}?'
    return _question('transfer', prompt, options, 0, rng,
                     f'{pick.from_club_name} → {pick.to_club_name}', image_url=pick.image_url)


GENERATORS: dict[str, QuestionGen] = {
    'market': market_value_question,
    'career': career_question,
    'shared': shared_club_question,
    'transfer': transfer_question,
}


def generate_questions(count: int, rng: random.Random | None = None,
                       types: list[str] | None = None) -> list[dict]:
    """Promíchaná sada otázek; typy se střídají rovnoměrně."""
    rng = rng or random.Random()
    kinds = [GENERATORS[t] for t in (types or list(GENERATORS))]
    questions: list[dict] = []
    attempts = 0
    while len(questions) < count and attempts < count * 10:
        attempts += 1
        question = kinds[attempts % len(kinds)](rng)
        if question:
            questions.append(question)
    rng.shuffle(questions)
    return questions


def public_question(question: dict) -> dict:
    """Otázka bez správné odpovědi a vysvětlení (pro hráče během kola)."""
    return {k: v for k, v in question.items() if k not in ('answer', 'explanation')}

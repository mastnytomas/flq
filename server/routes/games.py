"""Skutečné zápasy a sestavy z fb_* tabulek (plní je pipeline)."""
from flask import Blueprint, abort, jsonify, request
from sqlalchemy import and_, exists, func, or_, select

from football_models import Club, Competition, Game, GameLineup, Player
from models import db
from services.lineups import LineupPlayer, layout

games_bp = Blueprint('games', __name__, url_prefix='/api/games')

# Soutěže, které nabídneme nahoře (česká liga a top 5).
FEATURED = ['TS1', 'GB1', 'ES1', 'IT1', 'L1', 'FR1', 'CL']
DISPLAY_NAMES = {
    'TS1': 'Chance Liga', 'GB1': 'Premier League', 'ES1': 'LaLiga', 'IT1': 'Serie A',
    'L1': 'Bundesliga', 'FR1': 'Ligue 1', 'CL': 'Liga mistrů', 'EL': 'Evropská liga',
    'UCOL': 'Konferenční liga', 'FIWC': 'Mistrovství světa', 'EURO': 'Mistrovství Evropy',
}
MAX_PAGE_SIZE = 100


def _has_lineup():
    return exists().where(GameLineup.game_id == Game.id, GameLineup.starting.is_(True))


def _season_label(season: int | None) -> str | None:
    return f'{season}/{(season + 1) % 100:02d}' if season else None


def _competition_name(comp: Competition | None, comp_id: str) -> str:
    if comp_id in DISPLAY_NAMES:
        return DISPLAY_NAMES[comp_id]
    return comp.name if comp else comp_id


def _game_dict(g: Game, comp_names: dict[str, str]) -> dict:
    return {
        'id': g.id,
        'competitionId': g.competition_id,
        'competition': comp_names.get(g.competition_id, g.competition_id),
        'season': g.season,
        'seasonLabel': _season_label(g.season),
        'round': g.round,
        'date': g.date.isoformat() if g.date else None,
        'home': {'id': g.home_club_id, 'name': g.home_club_name, 'formation': g.home_club_formation},
        'away': {'id': g.away_club_id, 'name': g.away_club_name, 'formation': g.away_club_formation},
        'score': None if g.home_club_goals is None else f'{g.home_club_goals}:{g.away_club_goals}',
    }


@games_bp.route('/competitions', methods=['GET'])
def competitions():
    """Soutěže, ke kterým máme sestavy, s dostupnými sezónami."""
    rows = db.session.execute(
        select(Game.competition_id, Game.season, func.count())
        .where(_has_lineup())
        .group_by(Game.competition_id, Game.season)
    ).all()
    comps = {c.id: c for c in db.session.scalars(select(Competition))}

    result: dict[str, dict] = {}
    for comp_id, season, count in rows:
        comp = comps.get(comp_id)
        item = result.setdefault(comp_id, {
            'id': comp_id,
            'name': _competition_name(comp, comp_id),
            'country': comp.country_name if comp else None,
            'type': comp.type if comp else None,
            'featured': comp_id in FEATURED,
            'games': 0,
            'seasons': [],
        })
        item['games'] += count
        item['seasons'].append({'value': season, 'label': _season_label(season)})

    for item in result.values():
        item['seasons'].sort(key=lambda s: s['value'], reverse=True)
    data = sorted(result.values(), key=lambda c: (
        FEATURED.index(c['id']) if c['featured'] else len(FEATURED), -c['games']))
    return jsonify({'success': True, 'data': data})


@games_bp.route('', methods=['GET'])
def list_games():
    """Zápasy se sestavou. Filtry: competition, season, q (název týmu), page, pageSize."""
    page = max(request.args.get('page', 1, type=int), 1)
    size = min(max(request.args.get('pageSize', 20, type=int), 1), MAX_PAGE_SIZE)

    conditions = [_has_lineup()]
    if comp := request.args.get('competition'):
        conditions.append(Game.competition_id == comp)
    if (season := request.args.get('season', type=int)) is not None:
        conditions.append(Game.season == season)
    if q := request.args.get('q', '').strip():
        like = f'%{q}%'
        conditions.append(or_(Game.home_club_name.ilike(like), Game.away_club_name.ilike(like)))

    where = and_(*conditions)
    total = db.session.scalar(select(func.count()).select_from(Game).where(where))
    games = db.session.scalars(
        select(Game).where(where).order_by(Game.date.desc(), Game.id.desc())
        .limit(size).offset((page - 1) * size)
    ).all()
    comp_names = _comp_names({g.competition_id for g in games})
    return jsonify({
        'success': True,
        'data': [_game_dict(g, comp_names) for g in games],
        'total': total, 'page': page, 'pageSize': size,
    })


@games_bp.route('/random', methods=['GET'])
def random_game():
    """Náhodný zápas se sestavou (volitelně z dané soutěže)."""
    conditions = [_has_lineup()]
    if comp := request.args.get('competition'):
        conditions.append(Game.competition_id == comp)
    else:
        conditions.append(Game.competition_id.in_(FEATURED))
    game_id = db.session.scalar(
        select(Game.id).where(and_(*conditions)).order_by(func.random()).limit(1))
    if game_id is None:
        abort(404)
    return jsonify({'success': True, 'data': {'id': game_id, 'side': 'home' if game_id % 2 else 'away'}})


@games_bp.route('/<int:game_id>/lineup/<side>', methods=['GET'])
def game_lineup(game_id: int, side: str):
    """Základní sestava jednoho týmu ve formátu hry (Squad)."""
    if side not in ('home', 'away'):
        abort(404)
    game = db.session.get(Game, game_id)
    if game is None:
        abort(404)

    home = side == 'home'
    club_id = game.home_club_id if home else game.away_club_id
    rows = db.session.execute(
        select(GameLineup, Player.name, Player.last_name)
        .outerjoin(Player, Player.id == GameLineup.player_id)
        .where(GameLineup.game_id == game_id, GameLineup.club_id == club_id,
               GameLineup.starting.is_(True))
    ).all()
    if not rows:
        abort(404)

    players = [
        LineupPlayer(
            player_id=lineup.player_id,
            name=full_name or lineup.player_name,
            answer=last_name or (lineup.player_name or '').split(' ')[-1],
            position=lineup.position,
            number=lineup.number,
            captain=bool(lineup.team_captain),
        )
        for lineup, full_name, last_name in rows
    ]
    formation = game.home_club_formation if home else game.away_club_formation
    placed = layout(players, formation)

    comp_name = _comp_names({game.competition_id}).get(game.competition_id, game.competition_id)
    club_names = dict(db.session.execute(
        select(Club.id, Club.name).where(Club.id.in_([game.home_club_id, game.away_club_id]))).all())
    team = club_names.get(club_id) or (game.home_club_name if home else game.away_club_name)
    opponent_id = game.away_club_id if home else game.home_club_id
    opponent = club_names.get(opponent_id) or (game.away_club_name if home else game.home_club_name)

    description = ' · '.join(filter(None, [
        comp_name, game.round, game.date.strftime('%d. %m. %Y') if game.date else None,
        f'{game.home_club_name} {game.home_club_goals}:{game.away_club_goals} {game.away_club_name}'
        if game.home_club_goals is not None else None,
    ]))

    return jsonify({'success': True, 'data': {
        'id': f'game-{game_id}-{side}',
        'gameId': game_id,
        'side': side,
        'name': team,
        'opponent': opponent,
        'coach': game.home_club_manager_name if home else game.away_club_manager_name,
        'year': game.date.year if game.date else game.season,
        'description': description,
        'formation': (formation or '').strip() or None,
        'source': 'transfermarkt',
        'players': [
            {**p, 'id': i + 1, 'position': p['slot'], 'guessed': False,
             'correctChars': [], 'wrongChars': []}
            for i, p in enumerate(placed)
        ],
    }})


def _comp_names(ids: set[str]) -> dict[str, str]:
    comps = {c.id: c for c in db.session.scalars(select(Competition).where(Competition.id.in_(ids)))}
    return {i: _competition_name(comps.get(i), i) for i in ids}

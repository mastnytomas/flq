"""Multiplayer: místnosti pro Párty kvíz a Společnou mřížku (/api/rooms).

Hráč se v místnosti prokazuje tokenem v hlavičce X-Room-Token, který dostane při
založení nebo připojení. Klient stav místnosti zhruba každou sekundu načítá znovu.
"""
import random

from flask import Blueprint, jsonify, request

from football_models import Player
from models import db
from services.questions import generate_questions
from services.quiz_data import grid_check, grid_puzzle
from services.rooms import RoomError, RoomManager

party_bp = Blueprint('party', __name__, url_prefix='/api/rooms')


def _grid_for_room(variant: str) -> dict:
    puzzle = grid_puzzle(variant, random.Random())
    if not puzzle:
        raise RoomError('Nepodařilo se připravit mřížku', 503)
    return puzzle


rooms = RoomManager(questions=generate_questions, grid=_grid_for_room, check=grid_check)


@party_bp.errorhandler(RoomError)
def room_error(error: RoomError):
    return jsonify({'success': False, 'error': str(error)}), error.status


def _body() -> dict:
    return request.get_json(silent=True) or {}


def _token() -> str:
    return request.headers.get('X-Room-Token', '')


def _ok(data: dict, status: int = 200):
    return jsonify({'success': True, 'data': data}), status


@party_bp.route('', methods=['POST'])
def create_room():
    """Založí místnost: {mode: quiz|grid, name, settings: {rounds, variant}}."""
    body = _body()
    room, host = rooms.create(body.get('mode', ''), body.get('name', ''), body.get('settings'))
    return _ok({'code': room.code, 'token': host.token, 'state': rooms.state(room.code, host.token)}, 201)


@party_bp.route('/<code>/join', methods=['POST'])
def join_room(code: str):
    """Připojí hráče: {name} → token."""
    room, player = rooms.join(code, _body().get('name', ''))
    return _ok({'code': room.code, 'token': player.token, 'state': rooms.state(room.code, player.token)})


@party_bp.route('/<code>', methods=['GET'])
def room_state(code: str):
    return _ok(rooms.state(code, _token()))


@party_bp.route('/<code>/start', methods=['POST'])
def start_game(code: str):
    return _ok(rooms.start(code, _token()))


@party_bp.route('/<code>/answer', methods=['POST'])
def answer(code: str):
    return _ok(rooms.answer(code, _token(), str(_body().get('option', ''))))


@party_bp.route('/<code>/guess', methods=['POST'])
def guess(code: str):
    """Tip do společné mřížky: {row, col, playerId}. Jméno hráče dohledá server."""
    body = _body()
    try:
        row, col, player_id = int(body['row']), int(body['col']), int(body['playerId'])
    except (KeyError, TypeError, ValueError):
        raise RoomError('Neplatný tip') from None
    name = db.session.scalar(db.select(Player.name).where(Player.id == player_id))
    if not name:
        raise RoomError('Neznámý hráč')
    return _ok(rooms.guess(code, _token(), row, col, player_id, name))


@party_bp.route('/<code>/leave', methods=['POST'])
def leave_room(code: str):
    rooms.leave(code, _token())
    return _ok({})

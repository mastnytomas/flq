"""Multiplayerové místnosti: Párty kvíz (soutěž) a Společná mřížka (kooperace).

Stav drží proces v paměti – stačí pro jeden serverový proces (vývoj, malý hosting).
Fáze se posouvají „líně“ při každém přístupu podle času, takže není potřeba
žádné vlákno na pozadí; klienti se dotazují (polling) zhruba každou sekundu.
"""
from __future__ import annotations

import random
import secrets
import string
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass, field

QUIZ = 'quiz'
GRID = 'grid'
MODES = (QUIZ, GRID)

CODE_ALPHABET = ''.join(c for c in string.ascii_uppercase if c not in 'IO')
CODE_LENGTH = 4
MAX_PLAYERS = 12
NAME_MAX = 20
QUESTION_MS = 15_000
REVEAL_MS = 5_000
ONLINE_MS = 10_000
ROOM_TTL_MS = 3 * 60 * 60 * 1000
ROUNDS = (5, 10, 15)
BASE_POINTS = 500
SPEED_POINTS = 500
GRID_BASE_GUESSES = 9
GRID_GUESSES_PER_PLAYER = 2
GRID_MAX_GUESSES = 15
GRID_LOG = 30


class RoomError(Exception):
    """Chyba požadavku (neplatný kód, akce v nesprávné fázi…), status pro HTTP odpověď."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def now_ms() -> int:
    return int(time.time() * 1000)


@dataclass
class RoomPlayer:
    id: str
    token: str
    name: str
    joined: int
    last_seen: int
    score: int = 0
    correct: int = 0


@dataclass
class Room:
    code: str
    mode: str
    host_id: str
    settings: dict
    created: int
    players: dict[str, RoomPlayer] = field(default_factory=dict)
    phase: str = 'lobby'          # lobby | question | reveal | finished (kvíz), lobby | playing | finished (mřížka)
    phase_ends: int | None = None
    version: int = 0
    # Párty kvíz
    questions: list[dict] = field(default_factory=list)
    index: int = -1
    answers: dict[str, tuple[str, int]] = field(default_factory=dict)  # hráč → (možnost, čas v ms)
    gains: dict[str, int] = field(default_factory=dict)
    # Společná mřížka
    grid: dict | None = None
    cells: dict[str, dict] = field(default_factory=dict)
    guesses_left: int = 0
    log: list[dict] = field(default_factory=list)

    def touch(self) -> None:
        self.version += 1


QuestionSource = Callable[[int], list[dict]]
GridSource = Callable[[str], dict]
GridChecker = Callable[[str, str, int], bool]


class RoomManager:
    """Vlákně bezpečný registr místností s „líným“ posouváním fází."""

    def __init__(self, questions: QuestionSource, grid: GridSource, check: GridChecker,
                 clock: Callable[[], int] = now_ms, rng: random.Random | None = None):
        self._questions = questions
        self._grid = grid
        self._check = check
        self._clock = clock
        self._rng = rng or random.Random()
        self._rooms: dict[str, Room] = {}
        self._lock = threading.RLock()

    # --- Pomocné ----------------------------------------------------------------------

    def _new_code(self) -> str:
        for _ in range(1000):
            code = ''.join(self._rng.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
            if code not in self._rooms:
                return code
        raise RoomError('Nepodařilo se vytvořit místnost', 503)

    def _cleanup(self, now: int) -> None:
        stale = [c for c, r in self._rooms.items()
                 if now - max((p.last_seen for p in r.players.values()), default=r.created) > ROOM_TTL_MS]
        for code in stale:
            del self._rooms[code]

    def _room(self, code: str) -> Room:
        room = self._rooms.get((code or '').upper())
        if not room:
            raise RoomError('Místnost neexistuje nebo už skončila', 404)
        return room

    def _player(self, room: Room, token: str) -> RoomPlayer:
        for player in room.players.values():
            if player.token == token:
                return player
        raise RoomError('Nejsi členem této místnosti', 403)

    @staticmethod
    def _clean_name(name: str) -> str:
        name = ' '.join((name or '').split())[:NAME_MAX]
        if not name:
            raise RoomError('Zadej přezdívku')
        return name

    def _add_player(self, room: Room, name: str, now: int) -> RoomPlayer:
        name = self._clean_name(name)
        if len(room.players) >= MAX_PLAYERS:
            raise RoomError('Místnost je plná')
        if any(p.name.casefold() == name.casefold() for p in room.players.values()):
            raise RoomError('Tahle přezdívka už v místnosti je')
        player = RoomPlayer(id=secrets.token_hex(4), token=secrets.token_urlsafe(16), name=name,
                            joined=now, last_seen=now)
        room.players[player.id] = player
        room.touch()
        return player

    # --- Veřejné API ------------------------------------------------------------------

    def create(self, mode: str, name: str, settings: dict | None = None) -> tuple[Room, RoomPlayer]:
        if mode not in MODES:
            raise RoomError('Neznámý herní mód')
        settings = settings or {}
        rounds = settings.get('rounds', 10)
        clean = {
            'rounds': rounds if rounds in ROUNDS else 10,
            'variant': settings.get('variant') if settings.get('variant') in ('world', 'czech') else 'world',
        }
        with self._lock:
            now = self._clock()
            self._cleanup(now)
            room = Room(code=self._new_code(), mode=mode, host_id='', settings=clean, created=now)
            host = self._add_player(room, name, now)
            room.host_id = host.id
            self._rooms[room.code] = room
            return room, host

    def join(self, code: str, name: str) -> tuple[Room, RoomPlayer]:
        with self._lock:
            room = self._room(code)
            if room.mode == QUIZ and room.phase not in ('lobby', 'finished'):
                raise RoomError('Hra už běží – počkej na další kolo')
            return room, self._add_player(room, name, self._clock())

    def leave(self, code: str, token: str) -> None:
        with self._lock:
            room = self._room(code)
            player = self._player(room, token)
            del room.players[player.id]
            if not room.players:
                del self._rooms[room.code]
                return
            if room.host_id == player.id:
                room.host_id = min(room.players.values(), key=lambda p: p.joined).id
            room.touch()

    def state(self, code: str, token: str) -> dict:
        with self._lock:
            room = self._room(code)
            player = self._player(room, token)
            now = self._clock()
            player.last_seen = now
            self._advance(room, now)
            return self._view(room, player, now)

    def start(self, code: str, token: str) -> dict:
        with self._lock:
            room = self._room(code)
            player = self._player(room, token)
            if player.id != room.host_id:
                raise RoomError('Hru spouští zakladatel místnosti', 403)
            if room.phase not in ('lobby', 'finished'):
                raise RoomError('Hra už běží')
            now = self._clock()
            for p in room.players.values():
                p.score = p.correct = 0
            if room.mode == QUIZ:
                room.questions = self._questions(room.settings['rounds'])
                if not room.questions:
                    raise RoomError('Nepodařilo se připravit otázky', 503)
                room.index = -1
                self._next_question(room, now)
            else:
                room.grid = self._grid(room.settings['variant'])
                room.cells, room.log = {}, []
                room.guesses_left = min(GRID_MAX_GUESSES, GRID_BASE_GUESSES
                                        + GRID_GUESSES_PER_PLAYER * (len(room.players) - 1))
                room.phase, room.phase_ends = 'playing', None
            room.touch()
            return self._view(room, player, now)

    def answer(self, code: str, token: str, option: str) -> dict:
        with self._lock:
            room = self._room(code)
            player = self._player(room, token)
            now = self._clock()
            self._advance(room, now)
            if room.mode != QUIZ or room.phase != 'question':
                raise RoomError('Teď se neodpovídá')
            if player.id in room.answers:
                raise RoomError('Už jsi odpověděl')
            if option not in {o['id'] for o in room.questions[room.index]['options']}:
                raise RoomError('Neplatná odpověď')
            elapsed = QUESTION_MS - max(0, (room.phase_ends or now) - now)
            room.answers[player.id] = (option, elapsed)
            room.touch()
            if len(room.answers) >= len(room.players):
                self._reveal(room, now)
            return self._view(room, player, now)

    def guess(self, code: str, token: str, row: int, col: int, player_id: int, player_name: str) -> dict:
        with self._lock:
            room = self._room(code)
            player = self._player(room, token)
            now = self._clock()
            if room.mode != GRID or room.phase != 'playing' or not room.grid:
                raise RoomError('Teď se netipuje')
            if not (0 <= row < 3 and 0 <= col < 3):
                raise RoomError('Neplatné políčko')
            key = f'{row}-{col}'
            if key in room.cells:
                raise RoomError('Políčko už je vyplněné')
            if any(c['playerId'] == player_id for c in room.cells.values()):
                raise RoomError(f'{player_name} už v mřížce je')
            correct = self._check(room.grid['rows'][row]['id'], room.grid['cols'][col]['id'], player_id)
            room.guesses_left -= 1
            if correct:
                room.cells[key] = {'playerId': player_id, 'name': player_name, 'by': player.name}
                player.score += 1
                player.correct += 1
            room.log = ([{'by': player.name, 'name': player_name, 'cell': key, 'correct': correct,
                          'at': now}] + room.log)[:GRID_LOG]
            if room.guesses_left <= 0 or len(room.cells) == 9:
                room.phase = 'finished'
            room.touch()
            view = self._view(room, player, now)
            view['lastGuess'] = {'correct': correct}
            return view

    # --- Průběh kvízu -----------------------------------------------------------------

    def _next_question(self, room: Room, now: int) -> None:
        room.index += 1
        room.answers, room.gains = {}, {}
        if room.index >= len(room.questions):
            room.phase, room.phase_ends = 'finished', None
        else:
            room.phase, room.phase_ends = 'question', now + QUESTION_MS
        room.touch()

    def _reveal(self, room: Room, now: int) -> None:
        question = room.questions[room.index]
        for pid, (option, elapsed) in room.answers.items():
            player = room.players.get(pid)
            if not player or option != question['answer']:
                continue
            speed = max(0.0, 1 - elapsed / QUESTION_MS)
            gain = BASE_POINTS + round(SPEED_POINTS * speed)
            player.score += gain
            player.correct += 1
            room.gains[pid] = gain
        room.phase, room.phase_ends = 'reveal', now + REVEAL_MS
        room.touch()

    def _advance(self, room: Room, now: int) -> None:
        # Smyčka dožene i několik fází, pokud se dlouho nikdo neozval.
        while room.mode == QUIZ and room.phase_ends is not None and now >= room.phase_ends:
            if room.phase == 'question':
                self._reveal(room, room.phase_ends)
            elif room.phase == 'reveal':
                self._next_question(room, room.phase_ends)

    # --- Pohled pro klienta -----------------------------------------------------------

    def _view(self, room: Room, me: RoomPlayer, now: int) -> dict:
        players = sorted(room.players.values(), key=lambda p: (-p.score, p.joined))
        view: dict = {
            'code': room.code,
            'mode': room.mode,
            'phase': room.phase,
            'version': room.version,
            'settings': room.settings,
            'you': me.id,
            'hostId': room.host_id,
            'remainingMs': max(0, room.phase_ends - now) if room.phase_ends else None,
            'players': [{
                'id': p.id, 'name': p.name, 'score': p.score, 'correct': p.correct,
                'online': now - p.last_seen < ONLINE_MS,
                'answered': p.id in room.answers,
                'gain': room.gains.get(p.id) if room.phase == 'reveal' else None,
            } for p in players],
        }
        if room.mode == QUIZ and 0 <= room.index < len(room.questions):
            question = room.questions[room.index]
            public = {k: v for k, v in question.items() if k not in ('answer', 'explanation')}
            view['question'] = {**public, 'index': room.index, 'total': len(room.questions)}
            mine = room.answers.get(me.id)
            view['yourAnswer'] = mine[0] if mine else None
            if room.phase == 'reveal':
                view['reveal'] = {
                    'answer': question['answer'],
                    'explanation': question['explanation'],
                    'picks': {pid: option for pid, (option, _t) in room.answers.items()},
                }
        if room.mode == GRID and room.grid:
            view['grid'] = {**room.grid, 'cells': room.cells, 'guessesLeft': room.guesses_left,
                            'log': room.log}
        return view

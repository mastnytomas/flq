import pytest

from services import rooms as R


class Clock:
    def __init__(self):
        self.t = 1_000_000

    def __call__(self):
        return self.t


def _question(i):
    return {'id': f'q{i}', 'type': 'market', 'prompt': f'Otázka {i}', 'detail': [], 'imageUrl': None,
            'options': [{'id': 'a', 'label': 'A'}, {'id': 'b', 'label': 'B'}],
            'answer': 'a', 'explanation': 'A je správně'}


GRID = {'variant': 'world', 'rows': [{'id': f'R{i}', 'name': f'R{i}'} for i in range(3)],
        'cols': [{'id': f'C{i}', 'name': f'C{i}'} for i in range(3)], 'answers': [[3] * 3] * 3}


@pytest.fixture
def setup():
    clock = Clock()
    manager = R.RoomManager(questions=lambda n: [_question(i) for i in range(n)],
                            grid=lambda variant: GRID,
                            check=lambda row, col, pid: pid == 7, clock=clock)
    return manager, clock


def test_quiz_flow_scores_by_speed_and_advances(setup):
    manager, clock = setup
    room, host = manager.create('quiz', 'Pavel', {'rounds': 5})
    _, guest = manager.join(room.code.lower(), 'Jana')
    assert len(room.code) == R.CODE_LENGTH

    state = manager.start(room.code, host.token)
    assert state['phase'] == 'question'
    assert 'answer' not in state['question']
    assert state['question']['total'] == 5

    manager.answer(room.code, host.token, 'a')            # hned → plný bonus
    clock.t += 7_500
    state = manager.answer(room.code, guest.token, 'b')   # špatně
    assert state['phase'] == 'reveal'                      # odpověděli všichni → hned vyhodnocení
    assert state['reveal']['answer'] == 'a'
    scores = {p['name']: p['score'] for p in state['players']}
    assert scores == {'Pavel': R.BASE_POINTS + R.SPEED_POINTS, 'Jana': 0}

    clock.t += R.REVEAL_MS
    state = manager.state(room.code, guest.token)
    assert state['phase'] == 'question' and state['question']['index'] == 1


def test_quiz_timeout_and_catch_up_to_finish(setup):
    manager, clock = setup
    room, host = manager.create('quiz', 'Pavel', {'rounds': 5})
    manager.start(room.code, host.token)
    clock.t += 5 * (R.QUESTION_MS + R.REVEAL_MS)           # nikdo nic – smyčka dožene konec
    assert manager.state(room.code, host.token)['phase'] == 'finished'


def test_quiz_rejects_double_answer_and_late_join(setup):
    manager, _ = setup
    room, host = manager.create('quiz', 'Pavel', {'rounds': 5})
    manager.join(room.code, 'Jana')
    manager.start(room.code, host.token)
    manager.answer(room.code, host.token, 'a')
    with pytest.raises(R.RoomError):
        manager.answer(room.code, host.token, 'b')
    with pytest.raises(R.RoomError):
        manager.join(room.code, 'Pozdní')


def test_only_host_starts_and_names_are_unique(setup):
    manager, _ = setup
    room, _host = manager.create('quiz', 'Pavel')
    _, guest = manager.join(room.code, 'Jana')
    with pytest.raises(R.RoomError) as err:
        manager.start(room.code, guest.token)
    assert err.value.status == 403
    with pytest.raises(R.RoomError):
        manager.join(room.code, 'jana')
    with pytest.raises(R.RoomError):
        manager.join(room.code, '   ')
    with pytest.raises(R.RoomError) as err:
        manager.state('ZZZZ', guest.token)
    assert err.value.status == 404


def test_host_leaving_passes_host_role(setup):
    manager, _ = setup
    room, host = manager.create('quiz', 'Pavel')
    _, guest = manager.join(room.code, 'Jana')
    manager.leave(room.code, host.token)
    assert manager.state(room.code, guest.token)['hostId'] == guest.id


def test_coop_grid_shares_guesses_and_cells(setup):
    manager, _ = setup
    room, host = manager.create('grid', 'Pavel', {'variant': 'czech'})
    _, guest = manager.join(room.code, 'Jana')
    state = manager.start(room.code, host.token)
    assert state['grid']['guessesLeft'] == R.GRID_BASE_GUESSES + R.GRID_GUESSES_PER_PLAYER

    state = manager.guess(room.code, guest.token, 0, 0, 7, 'Správný')
    assert state['lastGuess'] == {'correct': True}
    assert state['grid']['cells']['0-0'] == {'playerId': 7, 'name': 'Správný', 'by': 'Jana'}

    state = manager.guess(room.code, host.token, 1, 1, 8, 'Špatný')
    assert state['lastGuess'] == {'correct': False}
    assert state['grid']['guessesLeft'] == R.GRID_BASE_GUESSES + R.GRID_GUESSES_PER_PLAYER - 2
    assert [entry['by'] for entry in state['grid']['log']] == ['Pavel', 'Jana']

    with pytest.raises(R.RoomError):                       # stejný hráč podruhé
        manager.guess(room.code, host.token, 2, 2, 7, 'Správný')
    with pytest.raises(R.RoomError):                       # obsazené políčko
        manager.guess(room.code, host.token, 0, 0, 7, 'Správný')


def test_coop_grid_ends_when_guesses_run_out(setup):
    manager, _ = setup
    room, host = manager.create('grid', 'Pavel')
    manager.start(room.code, host.token)
    state = None
    for i in range(R.GRID_BASE_GUESSES):
        state = manager.guess(room.code, host.token, i // 3, i % 3, 100 + i, f'H{i}')
    assert state['phase'] == 'finished'

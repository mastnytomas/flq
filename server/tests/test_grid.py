import random

from services import quiz_data as quiz


def _setup(monkeypatch, members):
    pool = tuple({'id': qid, 'name': qid, 'logoUrl': None} for qid in members)
    monkeypatch.setattr(quiz, 'grid_pool', lambda _variant: pool)
    monkeypatch.setattr(quiz, 'grid_members', lambda: members)


def test_generated_grid_has_enough_answers_in_every_cell(monkeypatch):
    shared = frozenset(range(10))
    members = {f'Q{i}': shared | {100 + i} for i in range(8)}
    members['LONELY'] = frozenset({999})  # s nikým nesdílí hráče – nesmí se objevit
    _setup(monkeypatch, members)

    for seed in range(20):
        rows, cols = quiz.generate_grid('world', random.Random(seed))
        ids = [c['id'] for c in rows + cols]
        assert len(set(ids)) == 6
        assert 'LONELY' not in ids
        for r in rows:
            for c in cols:
                assert len(members[r['id']] & members[c['id']]) >= quiz.GRID_MIN_ANSWERS


def test_daily_seed_is_deterministic(monkeypatch):
    _setup(monkeypatch, {f'Q{i}': frozenset(range(5)) for i in range(10)})
    a = quiz.generate_grid('world', random.Random(42))
    b = quiz.generate_grid('world', random.Random(42))
    assert a == b


def test_impossible_grid_returns_none(monkeypatch):
    _setup(monkeypatch, {f'Q{i}': frozenset({i}) for i in range(8)})
    monkeypatch.setattr(quiz, 'GRID_ATTEMPTS', 50)
    assert quiz.generate_grid('world', random.Random(0)) is None

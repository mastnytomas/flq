"""Převod zápasu z fb_* tabulek na sestavu pro hru „Hádej sestavu“.

Transfermarkt uvádí formaci textem („4-3-3 Attacking“) a pozici hráče slovně
(„Left-Back“). Hráče rozřadíme do řad podle formace a v řadě zleva doprava,
takže rozmístění funguje pro libovolnou formaci bez ruční konfigurace.
"""
import re
from dataclasses import dataclass

# pozice → (hloubka od brankáře, strana: -1 levá, 0 střed, 1 pravá, zkratka)
POSITIONS: dict[str, tuple[float, int, str]] = {
    'Goalkeeper': (0, 0, 'GK'),
    'Sweeper': (0.9, 0, 'SW'),
    'Centre-Back': (1, 0, 'CB'),
    'Defender': (1, 0, 'DF'),
    'Left-Back': (1.1, -1, 'LB'),
    'Right-Back': (1.1, 1, 'RB'),
    'Defensive Midfield': (2, 0, 'DM'),
    'Central Midfield': (3, 0, 'CM'),
    'Midfield': (3, 0, 'MF'),
    'midfield': (3, 0, 'MF'),
    'Left Midfield': (3, -1, 'LM'),
    'Right Midfield': (3, 1, 'RM'),
    'Attacking Midfield': (4, 0, 'AM'),
    'Left Winger': (4.5, -1, 'LW'),
    'Right Winger': (4.5, 1, 'RW'),
    'Second Striker': (5, 0, 'SS'),
    'Attack': (5.5, 0, 'FW'),
    'Centre-Forward': (6, 0, 'CF'),
}
UNKNOWN_POSITION = (3, 0, 'MF')

# Rozsah hřiště v procentech (brankář vlevo, útok vpravo; levá strana týmu nahoře).
GK_X = 8
FIRST_ROW_X, LAST_ROW_X = 24, 76
Y_MARGIN = 8


@dataclass
class LineupPlayer:
    player_id: int | None
    name: str           # celé jméno (zobrazí se po uhodnutí)
    answer: str         # co se hádá – příjmení
    position: str       # slovní pozice z Transfermarktu
    number: str | None = None
    captain: bool = False


def parse_formation(formation: str | None) -> list[int] | None:
    """'4-3-3 Attacking' → [4, 3, 3]; None, pokud řady nedávají 10 hráčů v poli."""
    match = re.match(r'\s*(\d(?:-\d)+)', formation or '')
    if not match:
        return None
    rows = [int(n) for n in match.group(1).split('-')]
    return rows if sum(rows) == 10 else None


def _rows_by_depth(outfield: list[LineupPlayer]) -> list[int]:
    """Náhradní řady, když formace chybí: obrana / záloha / útok podle pozic."""
    groups = {0: 0, 1: 0, 2: 0}
    for p in outfield:
        depth = POSITIONS.get(p.position, UNKNOWN_POSITION)[0]
        groups[0 if depth < 2 else 1 if depth < 4.5 else 2] += 1
    return [n for n in groups.values() if n]


def layout(players: list[LineupPlayer], formation: str | None) -> list[dict]:
    """Vrátí hráče se souřadnicemi `top`/`left` v % a zkratkou pozice."""
    def info(p):
        return POSITIONS.get(p.position, UNKNOWN_POSITION)

    keepers = [p for p in players if info(p)[2] == 'GK']
    keeper = keepers[0] if keepers else None
    outfield = sorted((p for p in players if p is not keeper), key=lambda p: info(p)[0])

    rows = parse_formation(formation)
    if not rows or sum(rows) != len(outfield):
        rows = _rows_by_depth(outfield)

    placed: list[dict] = []
    if keeper:
        placed.append(_placed(keeper, 'GK', GK_X, 50))

    start = 0
    for r, size in enumerate(rows):
        row = sorted(outfield[start:start + size], key=lambda p: info(p)[1])
        start += size
        x = FIRST_ROW_X if len(rows) == 1 else FIRST_ROW_X + (LAST_ROW_X - FIRST_ROW_X) * r / (len(rows) - 1)
        for i, p in enumerate(row):
            y = Y_MARGIN + (100 - 2 * Y_MARGIN) * (i + 1) / (size + 1)
            placed.append(_placed(p, info(p)[2], x, y))
    return placed


def _placed(p: LineupPlayer, slot: str, x: float, y: float) -> dict:
    return {
        'slot': slot,
        'positionName': p.position,
        'name': p.answer,
        'fullName': p.name,
        'number': p.number,
        'captain': p.captain,
        'left': f'{x:.1f}%',
        'top': f'{y:.1f}%',
    }

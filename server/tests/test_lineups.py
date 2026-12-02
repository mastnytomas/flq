from services.lineups import LineupPlayer, layout, parse_formation


def _p(position, name='X'):
    return LineupPlayer(player_id=None, name=name, answer=name, position=position)


def test_parse_formation():
    assert parse_formation('4-3-3 Attacking') == [4, 3, 3]
    assert parse_formation('4-4-2 double 6') == [4, 4, 2]
    assert parse_formation('3-4-2-1') == [3, 4, 2, 1]
    assert parse_formation(None) is None
    assert parse_formation('4-4-3') is None  # 11 hráčů v poli – neplatné


def test_layout_4231_orders_rows_and_sides():
    players = [
        _p('Centre-Forward', 'cf'), _p('Right-Back', 'rb'), _p('Goalkeeper', 'gk'),
        _p('Left Winger', 'lw'), _p('Centre-Back', 'cb1'), _p('Defensive Midfield', 'dm1'),
        _p('Attacking Midfield', 'am'), _p('Left-Back', 'lb'), _p('Right Winger', 'rw'),
        _p('Centre-Back', 'cb2'), _p('Defensive Midfield', 'dm2'),
    ]
    placed = {p['name']: p for p in layout(players, '4-2-3-1')}
    x = lambda n: float(placed[n]['left'].rstrip('%'))
    y = lambda n: float(placed[n]['top'].rstrip('%'))

    assert placed['gk']['slot'] == 'GK' and x('gk') < x('lb')
    assert x('lb') == x('cb1') == x('rb') < x('dm1') < x('am') < x('cf')
    assert x('lw') == x('am') == x('rw')
    # levá strana nahoře, pravá dole
    assert y('lb') < y('cb1') < y('rb')
    assert y('lw') < y('am') < y('rw')


def test_layout_without_formation_falls_back_to_positions():
    players = [_p('Goalkeeper')] + [_p('Centre-Back')] * 4 + [_p('Central Midfield')] * 4 + [_p('Centre-Forward')] * 2
    placed = layout(players, None)
    assert len(placed) == 11
    assert len({p['left'] for p in placed}) == 4  # GK + 3 řady

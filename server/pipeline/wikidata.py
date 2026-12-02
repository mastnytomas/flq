"""Kariéry hráčů z Wikidat (CC0) – podklad pro módy „Kariérní cesta“ a „Mřížka“.

Hráče páruje přes Transfermarkt ID (P2446), týmy přes Transfermarkt ID klubu
(P7223). Zpracovává jen „zajímavé“ hráče (viz select_players) a pamatuje si,
koho už stáhl (fb_wikidata_sync), takže přerušený běh jen naváže.
"""
import logging
import time
from datetime import datetime, timezone

import requests
from sqlalchemy import delete, or_, select, update

from football_models import CareerStint, Game, GameLineup, Player, WikidataSync
from pipeline.db import app_context, db

logger = logging.getLogger(__name__)

ENDPOINT = 'https://query.wikidata.org/sparql'
USER_AGENT = 'flq-pipeline/0.1 (football quiz data import; python-requests)'
BATCH_SIZE = 150
PAUSE_S = 1.0          # zdvořilá pauza mezi dotazy
MIN_MARKET_VALUE = 500_000
FOCUS_COUNTRY = 'Czech Republic'
FOCUS_COMPETITION = 'TS1'   # česká liga

QUERY = """
SELECT ?tm ?player ?st (SAMPLE(?team) AS ?teamId) (SAMPLE(?labelCs) AS ?cs) (SAMPLE(?labelEn) AS ?en)
       (SAMPLE(?tmClub) AS ?club) (MIN(?start) AS ?from) (MAX(?end) AS ?to) (MAX(?nat) AS ?national)
WHERE {
  VALUES ?tm { %s }
  ?player wdt:P2446 ?tm .
  OPTIONAL {
    ?player p:P54 ?st . ?st ps:P54 ?team .
    FILTER NOT EXISTS { ?st wikibase:rank wikibase:DeprecatedRank }
    OPTIONAL { ?st pq:P580 ?start }
    OPTIONAL { ?st pq:P582 ?end }
    OPTIONAL { ?team wdt:P7223 ?tmClub }
    OPTIONAL { ?team rdfs:label ?labelCs FILTER(LANG(?labelCs) = "cs") }
    OPTIONAL { ?team rdfs:label ?labelEn FILTER(LANG(?labelEn) = "en") }
    BIND(EXISTS { ?team wdt:P31/wdt:P279* wd:Q6979593 } AS ?nat)
  }
}
GROUP BY ?tm ?player ?st
"""


def _qid(uri: str | None) -> str | None:
    return uri.rsplit('/', 1)[-1] if uri else None


def _year(binding: dict, key: str) -> int | None:
    value = binding.get(key, {}).get('value')
    try:
        return int(value[:4]) if value else None
    except ValueError:
        return None


def _int(value: str | None) -> int | None:
    return int(value) if value and value.isdigit() else None


def _query(session: requests.Session, tm_ids: list[int]) -> list[dict]:
    values = ' '.join(f'"{i}"' for i in tm_ids)
    for attempt in range(6):
        r = session.post(ENDPOINT, data={'query': QUERY % values},
                         headers={'Accept': 'application/sparql-results+json'}, timeout=90)
        if r.status_code in (429, 500, 502, 503, 504):
            wait = int(r.headers.get('Retry-After', 0) or 0) or 2 ** (attempt + 2)
            logger.warning('Wikidata HTTP %s, čekám %d s', r.status_code, wait)
            time.sleep(wait)
            continue
        r.raise_for_status()
        return r.json()['results']['bindings']
    raise RuntimeError('Wikidata opakovaně neodpovídá, zkus to později (běh naváže).')


def select_players(limit: int | None = None, refresh: bool = False) -> list[int]:
    """Hráči s vyšší tržní hodnotou + všichni Češi + všichni z české ligy."""
    czech_league = (select(GameLineup.player_id)
                    .join(Game, Game.id == GameLineup.game_id)
                    .where(Game.competition_id == FOCUS_COMPETITION))
    stmt = (select(Player.id)
            .where(or_(Player.highest_market_value_in_eur >= MIN_MARKET_VALUE,
                       Player.country_of_citizenship == FOCUS_COUNTRY,
                       Player.id.in_(czech_league)))
            .order_by(Player.highest_market_value_in_eur.desc().nulls_last()))
    if not refresh:
        stmt = stmt.where(Player.id.not_in(select(WikidataSync.player_id)))
    if limit:
        stmt = stmt.limit(limit)
    return list(db.session.scalars(stmt))


def _store_batch(tm_ids: list[int], bindings: list[dict]) -> tuple[int, int]:
    qids: dict[int, str] = {}
    stints = []
    for b in bindings:
        pid = int(b['tm']['value'])
        qids[pid] = _qid(b['player']['value'])
        if 'teamId' not in b:
            continue
        stints.append({
            'player_id': pid,
            'team_wikidata_id': _qid(b['teamId']['value']),
            'team_name': (b.get('cs') or b.get('en') or {}).get('value') or _qid(b['teamId']['value']),
            'club_id': _int(b.get('club', {}).get('value')),
            'is_national_team': b.get('national', {}).get('value') == 'true',
            'start_year': _year(b, 'from'),
            'end_year': _year(b, 'to'),
        })

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    s = db.session
    s.execute(delete(CareerStint).where(CareerStint.player_id.in_(tm_ids)))
    s.execute(delete(WikidataSync).where(WikidataSync.player_id.in_(tm_ids)))
    if stints:
        s.execute(CareerStint.__table__.insert(), stints)
    s.execute(WikidataSync.__table__.insert(),
              [{'player_id': pid, 'wikidata_id': qids.get(pid), 'fetched_at': now} for pid in tm_ids])
    for pid, qid in qids.items():
        s.execute(update(Player).where(Player.id == pid).values(wikidata_id=qid))
    s.commit()
    return len(qids), len(stints)


def run(limit: int | None = None, refresh: bool = False) -> None:
    with app_context():
        players = select_players(limit, refresh)
        logger.info('ke zpracování: %d hráčů (%d dotazů)', len(players), -(-len(players) // BATCH_SIZE))
        found = total_stints = 0
        with requests.Session() as session:
            session.headers['User-Agent'] = USER_AGENT
            for i in range(0, len(players), BATCH_SIZE):
                batch = players[i:i + BATCH_SIZE]
                n_found, n_stints = _store_batch(batch, _query(session, batch))
                found += n_found
                total_stints += n_stints
                done = i + len(batch)
                if done % (BATCH_SIZE * 10) == 0 or done == len(players):
                    logger.info('%6d / %d hráčů, na Wikidatech %d, působení %d',
                                done, len(players), found, total_stints)
                time.sleep(PAUSE_S)

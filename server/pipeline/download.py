"""Stažení Transfermarkt datasetu (https://github.com/dcaribou/transfermarkt-datasets, CC0).

Stahuje jen tabulky, které hra potřebuje. Soubor se stáhne znovu jen tehdy,
když se na serveru změnil (porovnává ETag / velikost uložené v .meta souboru).
"""
import json
import logging
from pathlib import Path

import requests

logger = logging.getLogger(__name__)

BASE_URL = 'https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data'

TABLES = [
    'competitions',
    'countries',
    'national_teams',
    'clubs',
    'players',
    'games',
    'game_lineups',
    'transfers',
    'player_valuations',
]

RAW_DIR = Path(__file__).resolve().parent.parent / 'data' / 'raw'


def _remote_meta(session: requests.Session, url: str) -> dict:
    r = session.head(url, timeout=30, allow_redirects=True)
    r.raise_for_status()
    return {
        'etag': r.headers.get('ETag'),
        'size': int(r.headers.get('Content-Length', 0)),
        'last_modified': r.headers.get('Last-Modified'),
    }


def download_table(session: requests.Session, table: str, force: bool = False) -> Path:
    url = f'{BASE_URL}/{table}.csv.gz'
    target = RAW_DIR / f'{table}.csv.gz'
    meta_file = RAW_DIR / f'{table}.meta.json'

    remote = _remote_meta(session, url)
    if not force and target.exists() and meta_file.exists():
        local = json.loads(meta_file.read_text())
        if local.get('etag') == remote['etag'] and target.stat().st_size == remote['size']:
            logger.info('%-18s aktuální, přeskakuji', table)
            return target

    logger.info('%-18s stahuji %.1f MB', table, remote['size'] / 1e6)
    tmp = target.with_suffix('.part')
    with session.get(url, stream=True, timeout=60) as r:
        r.raise_for_status()
        with open(tmp, 'wb') as f:
            for chunk in r.iter_content(chunk_size=1 << 20):
                f.write(chunk)
    if remote['size'] and tmp.stat().st_size != remote['size']:
        tmp.unlink()
        raise IOError(f'{table}: stažená velikost nesedí, zkus to znovu')
    tmp.replace(target)
    meta_file.write_text(json.dumps(remote, indent=2))
    return target


def run(force: bool = False, tables: list[str] | None = None) -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    with requests.Session() as session:
        session.headers['User-Agent'] = 'flq-pipeline/0.1'
        for table in tables or TABLES:
            download_table(session, table, force=force)

"""CLI pipeline.

Příklady (spouštěj ze složky server/):
  python -m pipeline.run                       # všechny kroky
  python -m pipeline.run download              # jen stažení
  python -m pipeline.run transfermarkt wikidata
  python -m pipeline.run wikidata --limit 500  # rychlý test na 500 hráčích
"""
import argparse
import logging
import sys
import time

STEPS = ['download', 'transfermarkt', 'wikidata']


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description='FLQ datová pipeline')
    parser.add_argument('steps', nargs='*', choices=STEPS, help='kroky ke spuštění (výchozí: všechny)')
    parser.add_argument('--force', action='store_true', help='stáhnout znovu i nezměněné soubory')
    parser.add_argument('--limit', type=int, help='wikidata: max. počet hráčů (pro testování)')
    parser.add_argument('--refresh', action='store_true', help='wikidata: stáhnout znovu i už zpracované hráče')
    args = parser.parse_args(argv)

    # Windows konzole jinak padá na jménech typu „Mbappé“.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8', errors='replace')

    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(name)s: %(message)s')
    steps = args.steps or STEPS

    for step in steps:
        started = time.time()
        logging.info('=== %s ===', step)
        if step == 'download':
            from pipeline import download
            download.run(force=args.force)
        elif step == 'transfermarkt':
            from pipeline import transfermarkt
            transfermarkt.run()
        elif step == 'wikidata':
            from pipeline import wikidata
            wikidata.run(limit=args.limit, refresh=args.refresh)
        logging.info('=== %s hotovo za %.0f s ===', step, time.time() - started)
    return 0


if __name__ == '__main__':
    sys.exit(main())

"""Přístup k databázi aplikace z pipeline (stejné DATABASE_URL jako Flask)."""
import logging
from contextlib import contextmanager

from models import db


@contextmanager
def app_context():
    from app import create_app  # import až tady – create_app vytváří tabulky
    from config import config

    # SQL echo z DEBUG režimu by u milionů řádků zahltil výstup.
    for cfg in config.values():
        cfg.SQLALCHEMY_ECHO = False

    app = create_app()
    # Knihovna soccerdata (importuje ji Flask app) přepisuje logging na rich – vrátíme prostý formát.
    logging.basicConfig(level=logging.INFO, force=True,
                        format='%(asctime)s %(levelname)s %(name)s: %(message)s')
    with app.app_context():
        yield app


__all__ = ['app_context', 'db']

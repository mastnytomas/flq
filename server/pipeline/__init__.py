"""Datová pipeline FLQ: stahuje free fotbalová data a plní z nich herní databázi.

Kroky (viz `python -m pipeline.run --help`):
  download      – stáhne tabulky Transfermarkt datasetu (CC0) do data/raw
  transfermarkt – nahraje je do databáze (DATABASE_URL, výchozí SQLite)
  wikidata      – doplní kariéry hráčů z Wikidat (CC0) přes Transfermarkt ID
"""

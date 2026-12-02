# Datová pipeline FLQ

Stáhne volně dostupná fotbalová data a nahraje je do databáze aplikace
(`DATABASE_URL`, výchozí `instance/flq.db`). Hra pak čte jen z vlastní DB,
nezávisí na limitech cizích API.

## Spuštění

Ze složky `server/` s aktivním venv:

```powershell
python -m pipeline.run                         # vše: download → transfermarkt → wikidata
python -m pipeline.run download                # jen stažení (přeskočí nezměněné soubory)
python -m pipeline.run transfermarkt           # znovu nahrát CSV do DB (~1 min)
python -m pipeline.run wikidata --limit 500    # rychlý test kariér na 500 hráčích
python -m pipeline.run wikidata --refresh      # stáhnout kariéry znovu pro všechny
```

| Krok | Co dělá | Doba |
|---|---|---|
| `download` | 9 tabulek `*.csv.gz` (~145 MB) do `data/raw/` (gitignored) | ~20 s |
| `transfermarkt` | přepíše tabulky `fb_*` (idempotentní) | ~1 min |
| `wikidata` | kariéry ~27 tis. hráčů, po dávkách 150; přerušený běh naváže | ~20 min |

## Zdroje

| Zdroj | Licence | Poznámka |
|---|---|---|
| [transfermarkt-datasets](https://github.com/dcaribou/transfermarkt-datasets) | CC0 | **Zmražený k 6. 7. 2026** – autor pozastavil aktualizace. Česká liga (`TS1`) jen sezóny 2024/25 a 2025/26. |
| [Wikidata](https://www.wikidata.org) SPARQL | CC0 | Hráč ↔ Transfermarkt ID (`P2446`), tým ↔ Transfermarkt ID (`P7223`). Roky působení bývají jen orientační. |

## Tabulky

| Tabulka | Obsah | Řádků (cca) |
|---|---|---|
| `fb_competitions` | 65 soutěží (ligy, poháry, MS, EURO…) | 65 |
| `fb_clubs` | kluby + reprezentace (`is_national_team`) + „pahýly“ soupeřů z pohárů | 18 600 |
| `fb_players` | profily, pozice, tržní hodnoty, starty za reprezentaci, `wikidata_id` | 50 000 |
| `fb_games` | zápasy 2005–2026, skóre, rozestavení, trenéři | 89 000 |
| `fb_game_lineups` | základní sestavy a lavičky (`starting`) | 3 200 000 |
| `fb_transfers` | přestupy; `transfer_fee` 0 = zadarmo, NULL = neznámá částka | 175 000 |
| `fb_player_valuations` | historie tržních hodnot | 656 000 |
| `fb_career_stints` | kariéra z Wikidat vč. mládeže a reprezentací, `club_id` kde jde spárovat | — |
| `fb_wikidata_sync` | koho už krok `wikidata` zpracoval | — |

## Na co se data hodí

- **Hádej sestavu** – `fb_games` + `fb_game_lineups` (`starting = 1`); `position` je slovní
  (např. „Centre-Back“), na sloty formace se musí mapovat.
- **Kariérní cesta / Kdo jsem?** – `fb_career_stints` (bez `is_national_team`), seřazeno dle `start_year`.
- **Mřížka** – průnik `fb_career_stints.club_id` (nebo `fb_transfers`) dvou klubů.
- **Vyšší / nižší** – `fb_players.highest_market_value_in_eur`, `fb_transfers.transfer_fee`.

Jména v sestavách z Transfermarktu často nemají diakritiku („Tomas Chory“) –
při porovnávání odpovědí normalizuj (bez diakritiky, malá písmena).

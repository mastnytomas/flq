# Projektový návod
Tento repozitář obsahuje serverovou a klientskou část projektu. Serverová část je napsaná v jazyce JavaScript s využitím frameworku Express, zatímco klientská část je postavená na Reactu s podporou TypeScriptu a používá knihovnu Ant Design.
# Popis projektu
Tento projekt je webová aplikace, která umožňuje uživatelům testovat své znalosti v oblasti fotbalu. Aplikace je rozdělena na serverovou a klientskou část.
# Serverová část
Serverová část zajišťuje zpracování požadavků z klientu a ukládání dat do souboru data.json. Používá framework Express pro vytvoření serveru a knihovnu fs pro práci se soubory.

Serverová část poskytuje následující API endpointy:

```POST /saveData```: Ukládá zaslaná data do souboru data.json. Přijímá JSON objekt a přidává ho do stávajícího seznamu dat.

```GET /loadData```: Načítá data ze souboru data.json. Vrací seznam načtených dat v transformovaném formátu.
# Klientská část
Klientská část aplikace je zodpovědná za interakci s uživatelem. Uživatel může v aplikaci vybírat z různých kvízů, ve kterých hádá základní sestavy fotbalových týmů. Kromě hádání sestav má také možnost vytvářet vlastní sestavy. Formace, které lze pro sestavu vybrat, jsou definovány v souboru client/config/config.tsx. Přidání dalších sestav je velmi jednoduché a provádí se úpravou tohoto konfiguračního souboru.
Klientská část je postavena na frameworku React s TypeScriptem a využitím knihovny Ant Design.

# Live Demo-Aplikace
Klientská část dema je dostupná zde: flq-client.vercel.app.
Serverová část dema běží na: https://flq-server.onrender.com.

Demo-Aplikace znázorňuje veškeré funkce, nemá však sloužit jako plnohodnotná aplikace.
(Nově vámi vytvořené týmy v demu ukládají pouze po dobu vaší přímé aktivity nebo aktivity dalších návštěvníků dema.)

!Upozornění! - Při prvnotím spuštění dema se spouští server, tudíž je prodleva, než se načtou příslušná data ze serveru.

# Instalace a spuštění

Požadavky: Node.js 20.19+ (nebo 22+), Python 3.11+.

### Server (Flask, port 3001)
```
cd server
python -m venv venv
venv\Scripts\activate           # Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
python -m pipeline.run          # naplní DB fotbalovými daty, viz server/pipeline/README.md
python app.py
```

### Klient (React + Vite, port 3018)
```
cd client
npm install
cp .env.example .env            # VITE_API_URL = adresa serveru
npm run dev
```

Užitečné příkazy klienta: `npm run build`, `npm run lint`, `npm run typecheck`, `npm run format`.

# Další informace
Pro více informací a detaily o implementaci si prohlédněte kód projektu.

Obrázek dresu je k dispozici zde: https://cdn-icons-png.flaticon.com/256/1031/1031435.png
Obrázek hřiště dostupný zde: https://all-free-download.com/free-vector/download/soccer_field_311115.html
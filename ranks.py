"""Expertenränge für den Draft-Helfer: FantasyPros (Saison und Dynasty je Position) aus dem öffentlichen dynastyprocess-Archiv -> ranks.json
{asof, p:{Sleeper-ID:{r:{Position:Rang}, d:{Position:Dynasty-Rang}, a:Alter}}}. Läuft als Action (.github/workflows/ranks.yml) oder: python3 ranks.py"""
import csv, io, json, re, sys, urllib.request, datetime as dt
B = 'https://raw.githubusercontent.com/dynastyprocess/data/master/files/'
get = lambda f: list(csv.DictReader(io.StringIO(urllib.request.urlopen(B + f, timeout=120).read().decode('utf-8'))))
G = {'DE': 'DL', 'DT': 'DL', 'NT': 'DL', 'OLB': 'LB', 'ILB': 'LB', 'MLB': 'LB', 'CB': 'DB', 'S': 'DB', 'SS': 'DB', 'FS': 'DB', 'DST': 'DEF', 'PK': 'K'}
TM = {'JAC': 'JAX', 'LA': 'LAR', 'WSH': 'WAS', 'ARZ': 'ARI', 'BLT': 'BAL', 'CLV': 'CLE', 'HST': 'HOU'}
nk = lambda n: re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv|v)\b\.?', '', n.lower()))
R, I = get('db_fpecr_latest.csv'), get('db_playerids.csv'); ok = lambda v: v and v != 'NA'
f2s = {r['fantasypros_id']: r['sleeper_id'] for r in I if ok(r['fantasypros_id']) and ok(r['sleeper_id'])}; bd = {r['sleeper_id']: r['birthdate'] for r in I if ok(r['sleeper_id'])}
nm = {}
for r in I:
    if ok(r['sleeper_id']): nm.setdefault((nk(r['name']), G.get(r['position'], r['position'])), set()).add(r['sleeper_id'])
# Rookies fehlen im Archiv oft: Namen und Geburtstage zusätzlich von Sleeper
SL = json.load(urllib.request.urlopen(urllib.request.Request('https://api.sleeper.app/v1/players/nfl', headers={'User-Agent': 'draft-helper'}), timeout=120)); S2 = {}
for i, x in SL.items():
    if x.get('birth_date'): bd[i] = x['birth_date']
    for q in {G.get(q, q) for q in (x.get('fantasy_positions') or [x.get('position')]) if q}: S2.setdefault((nk(f"{x.get('first_name') or ''} {x.get('last_name') or ''}"), q), []).append((bool(x.get('team')), i))
for k, v in S2.items():
    akt = [i for t, i in v if t] or [i for _, i in v]
    if k not in nm or len(nm[k]) != 1: nm[k] = set(akt)
P, miss, asof = {}, 0, max(r['scrape_date'] for r in R)
for kind, key in (('redraft', 'r'), ('dynasty', 'd')):
    for pos in ('qb', 'rb', 'wr', 'te', 'k', 'dst', 'dl', 'lb', 'db'):
        p = G.get(pos.upper(), pos.upper()); z = [r for r in R if r['page_type'] == f'{kind}-{pos}' and ok(r['ecr'])]; z.sort(key=lambda r: float(r['ecr']))
        for k, r in enumerate(z):
            t = r['tm'] if ok(r['tm']) else r['team']; c = nm.get((nk(r['player']), p), ()); i = TM.get(t, t) if p == 'DEF' else f2s.get(r['id']) or (next(iter(c)) if len(c) == 1 else None)
            if not i:
                if k < 60: miss += 1; print('ohne Zuordnung', kind, p, k + 1, r['player'])
                continue
            P.setdefault(i, {}).setdefault(key, {})[p] = k + 1
now = dt.date.today()
for i, e in P.items():
    b = bd.get(i)
    if ok(b): e['a'] = round((now - dt.date.fromisoformat(b)).days / 365.25, 1)
n = {k: sum(k in e for e in P.values()) for k in 'rd'}; print('Stand', asof, 'Saison-Ränge', n['r'], 'Dynasty-Ränge', n['d'], 'Top 60 ohne Zuordnung', miss)
if n['d'] < 500 or miss > 25: sys.exit('Zu wenige Ränge, Datei bleibt unverändert')
json.dump({'asof': asof, 'p': P}, open('ranks.json', 'w'), separators=(',', ':'), sort_keys=True)

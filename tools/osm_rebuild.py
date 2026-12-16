#!/usr/bin/env python3
"""Rebuild Mageza geography from OpenStreetMap.

Pipeline (the same steps you'd do in QGIS: load OSM -> filter highway classes ->
reproject/rescale into the game template -> simplify/snap -> export):
  1. Place coordinates from Nominatim (OSM), cached in data/osm_places.json.
  2. Per-region affine fit (lon/lat -> game x/z) anchored on the current PLACES
     positions, so real relative geography replaces hand-placed coordinates
     without changing the game's compressed scale or route distances.
  3. Numbered-route corridors (N/M/R refs) from Overpass (preferred) or a
     Geofabrik South Africa PBF parsed with a small stdlib reader, chained
     between place pairs and emitted as src/osm_corridors.js polylines that
     buildGraph() adopts as the real road alignments.
QGIS equivalent: tools/qgis_osm_rebuild.py (PyQGIS) does steps 3 with ogr.
Licence: OSM data (c) OpenStreetMap contributors, ODbL.
"""
import json, math, os, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = {"User-Agent": "MagezaOSMRebuild/1.0 (open-source game; ODbL)"}

# Current game positions (anchors for the affine fit) — mirrors src/world.js PLACES.
ANCHORS = {
    'katlehong': (-620, 470), 'germiston': (-330, 240), 'joburg': (-90, -60),
    'soweto': (-560, -70), 'alberton': (-430, 360), 'tembisa': (290, -640),
    'pretoria': (430, -940), 'alexandra': (60, -340), 'sandton': (-10, -460),
    'benoni': (-40, 340), 'boksburg': (-190, 340), 'kempton': (210, -500),
    'randburg': (-360, -360), 'durban': (680, 1480), 'umlazi': (610, 1620),
    'pietermaritzburg': (300, 1330), 'richardsbay': (1450, 980),
}
QUERIES = {
    'katlehong': 'Katlehong, Gauteng, South Africa', 'germiston': 'Germiston, Gauteng, South Africa',
    'joburg': 'Johannesburg, Gauteng, South Africa', 'soweto': 'Soweto, Gauteng, South Africa',
    'alberton': 'Alberton, Gauteng, South Africa', 'tembisa': 'Tembisa, Gauteng, South Africa',
    'pretoria': 'Pretoria, Gauteng, South Africa', 'alexandra': 'Alexandra, Gauteng, South Africa',
    'sandton': 'Sandton, Gauteng, South Africa', 'benoni': 'Benoni, Gauteng, South Africa',
    'boksburg': 'Boksburg, Gauteng, South Africa', 'kempton': 'Kempton Park, Gauteng, South Africa',
    'randburg': 'Randburg, Gauteng, South Africa', 'durban': 'Durban, KwaZulu-Natal, South Africa',
    'umlazi': 'Umlazi, KwaZulu-Natal, South Africa',
    'pietermaritzburg': 'Pietermaritzburg, KwaZulu-Natal, South Africa',
    'richardsbay': 'Richards Bay, KwaZulu-Natal, South Africa',
}
KZN = {'durban', 'umlazi', 'pietermaritzburg', 'richardsbay'}
# Corridor junction towns (extraNodes in buildGraph) fitted with the same affine
EXTRA_ANCHORS = {'midrand': (120, -720), 'roodepoort': (-700, -250), 'edenvale': (300, -380), 'diepsloot': (-180, -790)}
EXTRA_QUERIES = {'midrand': 'Midrand, Gauteng, South Africa', 'roodepoort': 'Roodepoort, Gauteng, South Africa',
                 'edenvale': 'Edenvale, Gauteng, South Africa', 'diepsloot': 'Diepsloot, Gauteng, South Africa',
                 'empangeni': 'Empangeni, KwaZulu-Natal, South Africa'}
EXTRA_CURRENT = dict(EXTRA_ANCHORS); EXTRA_CURRENT['empangeni'] = (1120, 1180)


def fetch_places():
    cache = os.path.join(ROOT, 'data', 'osm_places.json')
    out = json.load(open(cache)) if os.path.exists(cache) else {}
    for pid, q in {**QUERIES, **EXTRA_QUERIES}.items():
        if pid in out: continue
        url = 'https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode(
            {'q': q, 'format': 'json', 'limit': 1})
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=30) as r:
            res = json.load(r)
        if not res:
            raise SystemExit(f'no Nominatim result for {pid}: {q}')
        out[pid] = {'lat': float(res[0]['lat']), 'lon': float(res[0]['lon']), 'name': res[0].get('display_name', '')}
        print(f"{pid}: {out[pid]['lat']:.4f}, {out[pid]['lon']:.4f}  ({res[0].get('name')})")
        time.sleep(1.1)  # Nominatim usage policy: max 1 req/s
    os.makedirs(os.path.dirname(cache), exist_ok=True)
    json.dump(out, open(cache, 'w'), indent=1)
    return out


def solve3(A, b):
    # Gaussian elimination 3x3
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for c in range(3):
        piv = max(range(c, 3), key=lambda r: abs(M[r][c]))
        M[c], M[piv] = M[piv], M[c]
        for r in range(3):
            if r != c:
                f = M[r][c] / M[c][c]
                for k in range(c, 4):
                    M[r][k] -= f * M[c][k]
    return [M[i][3] / M[i][i] for i in range(3)]


def affine_fit(ids, places, anchors=None):
    anchors = anchors or ANCHORS
    # least squares: x = a*lon + b*lat + c ; z = d*lon + e*lat + f
    def fit(target_idx):
        A = [[0.0] * 3 for _ in range(3)]; b = [0.0] * 3
        for pid in ids:
            lon, lat = places[pid]['lon'], places[pid]['lat']
            row = [lon, lat, 1.0]; y = anchors[pid][target_idx]
            for i in range(3):
                b[i] += row[i] * y
                for j in range(3):
                    A[i][j] += row[i] * row[j]
        return solve3(A, b)
    cx, cz = fit(0), fit(1)
    fitted = {}
    for pid in ids:
        lon, lat = places[pid]['lon'], places[pid]['lat']
        x = cx[0] * lon + cx[1] * lat + cx[2]
        z = cz[0] * lon + cz[1] * lat + cz[2]
        fitted[pid] = (round(x), round(z))
    return fitted


def main():
    places = fetch_places()
    gauteng = [p for p in ANCHORS if p not in KZN]
    kzn = [p for p in ANCHORS if p in KZN]
    fitted = {}
    g_all = gauteng + list(EXTRA_ANCHORS)
    anchors_g = {**ANCHORS, **EXTRA_CURRENT}
    fitted_g = affine_fit(g_all, places, anchors_g)
    fitted.update(fitted_g)
    fitted.update(affine_fit(kzn + ['empangeni'], places, {**ANCHORS, **EXTRA_CURRENT}))
    for pid in EXTRA_CURRENT:
        print(f"  extra {pid:12s} {EXTRA_CURRENT[pid]} -> {fitted.get(pid)}")
    print('\nFitted PLACES (game coords):')
    for pid in ANCHORS:
        ox, oz = ANCHORS[pid]; fx, fz = fitted[pid]
        print(f"  {pid:18s} ({ox:5d},{oz:5d}) -> ({fx:5d},{fz:5d})  shift {math.hypot(fx-ox, fz-oz):5.1f}u")
    json.dump(fitted, open(os.path.join(ROOT, 'data', 'osm_fitted_places.json'), 'w'), indent=1)
    print('\nwrote data/osm_places.json + data/osm_fitted_places.json')


if __name__ == '__main__':
    main()

# ---------------- Corridor extraction (Overpass preferred, PBF fallback) ----------------
ARTERIALS = [
    ('katlehong', 'alberton', 'M17'), ('germiston', 'joburg', 'R29'), ('soweto', 'joburg', 'M2'),
    ('tembisa', 'pretoria', 'R101'), ('joburg', 'pretoria', 'N1'), ('joburg', 'sandton', 'M1'),
    ('sandton', 'midrand', 'M1'), ('midrand', 'pretoria', 'N1'), ('pretoria', 'n1north', 'N1'),
    ('germiston', 'benoni', 'N3'), ('benoni', 'n3exit', 'N3'), ('boksburg', 'edenvale', 'N12'),
    ('edenvale', 'n12east', 'N12'), ('kempton', 'boksburg', 'R21'), ('boksburg', 'germiston', 'R21'),
    ('soweto', 'roodepoort', 'N1'), ('roodepoort', 'randburg', 'N1'), ('roodepoort', 'n7west', 'N7'),
    ('roodepoort', 'r28west', 'R28'), ('randburg', 'diepsloot', 'R512'), ('diepsloot', 'midrand', 'R512'),
    ('alberton', 'r59south', 'R59'), ('alexandra', 'tembisa', 'R101'), ('randburg', 'joburg', 'M5'),
    ('soweto', 'randburg', 'M11'), ('n3exit', 'n3kzn', 'N3'), ('n3kzn', 'pietermaritzburg', 'N3'),
    ('pietermaritzburg', 'durban', 'N3'), ('n3kzn', 'durban', 'N3'),
    ('durban', 'empangeni', 'N2'), ('empangeni', 'richardsbay', 'N2'),
]
# Game coords for exit/junction nodes not in PLACES (mirrors buildGraph extraNodes after the OSM fit)
EXTRA_GAME = {'midrand': (79, -552), 'roodepoort': (-527, -295), 'edenvale': (-97, -138), 'diepsloot': (11, -841),
              'n1north': (655, -1589), 'n7west': (-947, -375), 'r28west': (-847, -105), 'n3exit': (372, 570),
              'r59south': (-292, 652), 'n12east': (523, -188), 'n3kzn': (446, 1156), 'empangeni': (1235, 1064)}


def affine_coeffs(ids, places, anchors):
    def fit(ti):
        A = [[0.0] * 3 for _ in range(3)]; b = [0.0] * 3
        for pid in ids:
            row = [places[pid]['lon'], places[pid]['lat'], 1.0]; y = anchors[pid][ti]
            for i in range(3):
                b[i] += row[i] * y
                for j in range(3): A[i][j] += row[i] * row[j]
        return solve3(A, b)
    return fit(0), fit(1)


def project(lat, lon, coeffs_g, coeffs_k):
    cx, cz = coeffs_k if lat < -28.7 else coeffs_g
    return (cx[0] * lon + cx[1] * lat + cx[2], cz[0] * lon + cz[1] * lat + cz[2])


def chain_corridors(ways_by_ref, coords, coeffs_g, coeffs_k, node_xy):
    """Global point-bucket graph over the whole fetched numbered network, then per-arterial
    shortest path (multi-source Dijkstra from the buckets nearest each place). Per-ref
    candidate sets kept disconnecting at interchanges (ref-less pieces, slip roads);
    the shortest motorway path between places IS the real corridor alignment."""
    import heapq
    def bucket(pt):
        return (round(pt[0] / 12), round(pt[1] / 12))  # 12u cells bridge ref-less junction pieces
    buckets = {}; adj = {}
    for w in ways_by_ref.values():
        pts = [coords[n] for n in w['refs'] if n in coords]
        for pt in pts:
            b = bucket(pt)
            c = buckets.setdefault(b, [0.0, 0.0, 0]); c[0] += pt[0]; c[1] += pt[1]; c[2] += 1
        for i in range(len(pts) - 1):
            u, v = bucket(pts[i]), bucket(pts[i + 1])
            if u == v: continue
            length = math.hypot(pts[i+1][0]-pts[i][0], pts[i+1][1]-pts[i][1])
            adj.setdefault(u, []).append((v, length)); adj.setdefault(v, []).append((u, length))
    reps = {b: (sx / n, sz / n) for b, (sx, sz, n) in buckets.items()}
    print(f'  global graph: {len(reps)} buckets')
    def nearest(pt, k=16, maxd=400):
        ranked = sorted((math.hypot(x-pt[0], z-pt[1]), b) for b, (x, z) in reps.items())
        return [(b, d) for d, b in ranked[:k] if d <= maxd]
    out = {}
    for a_id, b_id, ref in ARTERIALS:
        if a_id not in node_xy or b_id not in node_xy:
            continue
        starts = nearest(node_xy[a_id]); goals = nearest(node_xy[b_id])
        if not starts or not goals:
            continue
        goal_set = {c for c, _ in goals}
        dist = {}; prev = {}; pq = []
        for c, d0 in starts:
            dist[c] = d0; heapq.heappush(pq, (d0, c))
        goal_c = None
        while pq:
            du, u = heapq.heappop(pq)
            if u in goal_set:
                goal_c = u; break
            if du > dist.get(u, 1e18): continue
            for v, length in adj.get(u, []):
                nd = du + length
                if nd < dist.get(v, 1e18):
                    dist[v] = nd; prev[v] = u; heapq.heappush(pq, (nd, v))
        if goal_c is None:
            continue
        path = []; cur = goal_c
        while True:
            path.append(reps[cur])
            if cur not in prev: break
            cur = prev[cur]
        path.reverse()
        if len(path) < 3:
            continue
        simp = [path[0]]
        for pt in path[1:-1]:
            if math.hypot(pt[0]-simp[-1][0], pt[1]-simp[-1][1]) >= 7: simp.append(pt)
        simp.append(path[-1])
        while len(simp) > 90:
            simp = simp[::2] + ([] if len(simp) % 2 else [simp[-1]])
        key = '|'.join(sorted([a_id, b_id]))
        out[key] = [[round(x), round(z)] for x, z in simp]
        print(f'  {key} ({ref}): {len(path)} buckets -> {len(simp)} pts')
    return out


def build_corridors(pbf_path):
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from osm_pbf import iter_pbf
    places = json.load(open(os.path.join(ROOT, 'data', 'osm_places.json')))
    fitted = json.load(open(os.path.join(ROOT, 'data', 'osm_fitted_places.json')))
    node_xy = {k: tuple(v) for k, v in fitted.items() if not k.startswith('_')}
    node_xy.update(EXTRA_GAME)
    g_ids = [p for p in ANCHORS if p not in KZN] + list(EXTRA_ANCHORS)
    k_ids = [p for p in ANCHORS if p in KZN] + ['empangeni']
    anchors_all = {**ANCHORS, **EXTRA_CURRENT}
    coeffs_g = affine_coeffs(g_ids, places, anchors_all)
    coeffs_k = affine_coeffs(k_ids, places, anchors_all)
    wanted_refs = {r for _, _, r in ARTERIALS}
    print('pass 1: collecting numbered-route ways from PBF ...')
    ways_by_ref = {}; needed_nodes = set()
    for nodes, ways in iter_pbf(pbf_path):
        for w in ways:
            ref = w['tags'].get('ref', '')
            hw = w['tags'].get('highway', '')
            if ref in wanted_refs and hw in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'):
                ways_by_ref[w['id']] = {'ref': ref, 'refs': w['refs']}
                needed_nodes.update(w['refs'])
    print(f'  {len(ways_by_ref)} ways, {len(needed_nodes)} nodes needed')
    print('pass 2: collecting node coordinates ...')
    coords_raw = {}
    for nodes, ways in iter_pbf(pbf_path):
        for nid, la, lo in nodes:
            if nid in needed_nodes:
                coords_raw[nid] = (la, lo)
    coords = {nid: project(la, lo, coeffs_g, coeffs_k) for nid, (la, lo) in coords_raw.items()}
    print('chaining corridors ...')
    corridors = chain_corridors(ways_by_ref, coords, coeffs_g, coeffs_k, node_xy)
    dest = os.path.join(ROOT, 'src', 'osm_corridors.js')
    with open(dest, 'w') as f:
        f.write('// Generated by tools/osm_rebuild.py from OpenStreetMap data (ODbL). Do not edit by hand.\n')
        f.write('export const OSM_CORRIDORS = ' + json.dumps(corridors) + ';\n')
    print(f'wrote {dest} with {len(corridors)} corridors')
    return corridors


def build_corridors_overpass(json_paths):
    """Same chaining as the PBF path, fed from Overpass JSON (out geom)."""
    places = json.load(open(os.path.join(ROOT, 'data', 'osm_places.json')))
    fitted = json.load(open(os.path.join(ROOT, 'data', 'osm_fitted_places.json')))
    node_xy = {k: tuple(v) for k, v in fitted.items() if not k.startswith('_')}
    node_xy.update(EXTRA_GAME)
    g_ids = [p for p in ANCHORS if p not in KZN] + list(EXTRA_ANCHORS)
    k_ids = [p for p in ANCHORS if p in KZN] + ['empangeni']
    anchors_all = {**ANCHORS, **EXTRA_CURRENT}
    coeffs_g = affine_coeffs(g_ids, places, anchors_all)
    coeffs_k = affine_coeffs(k_ids, places, anchors_all)
    wanted_refs = {r for _, _, r in ARTERIALS}
    ways_by_ref = {}; coords = {}
    for path in json_paths:
        data = json.load(open(path))
        for el in data.get('elements', []):
            if el.get('type') != 'way':
                continue
            tags = el.get('tags', {}); ref = tags.get('ref', ''); hw = tags.get('highway', '')
            if hw.endswith('_link') or hw in ('motorway', 'trunk'):
                # motorway/trunk skeleton is routable regardless of ref (e.g. M1 links Joburg CBD to the N1 at Buccleuch);
                # keep the wanted route ref when present (incl. multi-refs like 'N1;N4'), else wildcard connector
                ref = next((r.strip() for r in ref.split(';') if r.strip() in wanted_refs), '__link__')
            elif ref not in wanted_refs or hw not in ('primary', 'secondary', 'tertiary'):
                continue
            geom = el.get('geometry', [])
            if len(geom) < 2:
                continue
            refs = []
            node_ids = el.get('nodes') or []
            for pi, pt in enumerate(geom):
                nid = node_ids[pi] if pi < len(node_ids) else (el['id'] << 12) | pi
                if nid not in coords:
                    coords[nid] = project(pt['lat'], pt['lon'], coeffs_g, coeffs_k)
                refs.append(nid)
            ways_by_ref[el['id']] = {'ref': ref, 'refs': refs}
    print(f'overpass: {len(ways_by_ref)} numbered-route ways')
    corridors = chain_corridors(ways_by_ref, coords, coeffs_g, coeffs_k, node_xy)
    dest = os.path.join(ROOT, 'src', 'osm_corridors.js')
    with open(dest, 'w') as f:
        f.write('// Generated by tools/osm_rebuild.py from OpenStreetMap data (ODbL, Overpass). Do not edit by hand.\n')
        f.write('export const OSM_CORRIDORS = ' + json.dumps(corridors) + ';\n')
    print(f'wrote {dest} with {len(corridors)} corridors')
    return corridors


# ---------------- Railways from OSM (stations + track graph) ----------------
RAIL_SERVICES = [
    # id, name, train type, chain of station-name queries (tried in order per leg)
    ('gautrain_main', 'Gautrain - Johannesburg Park to Pretoria', 'gautrain',
     [['Johannesburg Park Station', 'Park Station'], ['Rosebank'], ['Sandton'], ['Midrand'], ['Pretoria Gautrain Station', 'Pretoria']]),
    ('gautrain_airport', 'Gautrain - Sandton to OR Tambo', 'gautrain',
     [['Sandton'], ['Rhodesfield'], ['O.R. Tambo']]),
    ('metro_soweto', 'Metrorail - Johannesburg to Soweto', 'metro',
     [['Park Station', 'Johannesburg Park Station'], ['Crown'], ['Naledi', 'Meadowlands', 'Orlando']]),
    ('metro_east', 'Metrorail - East Rand line', 'metro',
     [['Park Station', 'Johannesburg Park Station'], ['Germiston'], ['Benoni'], ['Daveyton']]),
    ('metro_tembisa', 'Metrorail - Johannesburg to Pretoria', 'metro',
     [['Park Station', 'Johannesburg Park Station'], ['Kaalfontein'], ['Tembisa'], ['Pretoria']]),
    ('metro_randfontein', 'Metrorail - Randfontein line', 'metro',
     [['Park Station', 'Johannesburg Park Station'], ['Roodepoort'], ['Randfontein']]),
    ('metro_vereeniging', 'Metrorail - Vereeniging line', 'metro',
     [['Park Station', 'Johannesburg Park Station'], ['Lenasia'], ['Vereeniging']]),
    ('metro_katlehong', 'Metrorail - Germiston to Katlehong', 'metro',
     [['Germiston'], ['Katlehong']]),
    ('shosholoza_kruger', 'Shosholoza Meyl - Johannesburg to Komatiipoort', 'shosholoza',
     [['Johannesburg Park Station', 'Park Station'], ['Pretoria'], ['Komatipoort','Komatiipoort']]),
    ('shosholoza_durban', 'Shosholoza Meyl - Johannesburg to Durban', 'shosholoza',
     [['Park Station', 'Johannesburg Park Station'], ['Germiston'], ['Berea Road']]),
    ('shosholoza_durban', 'Shosholoza Meyl - Johannesburg to Durban', 'shosholoza',
     [['Park Station', 'Johannesburg Park Station'], ['Germiston'], ['Berea Road']]),
    ('metro_northcoast', 'Metrorail - Durban North Coast line', 'metro',
     [['Berea Road'], ['Empangeni'], ['Richards Bay']]),
]
# Hand alignments retained where the OSM graph is not (yet) fetched (KZN rail ways pending)
RAIL_FALLBACK = {
    'shosholoza_durban': {'name': 'Shosholoza Meyl - Johannesburg to Durban', 'type': 'shosholoza',
        'pts': [[-355,-24],[-240,80],[-196,152],[120,320],[372,570],[400,900],[276,1356],[480,1460],[689,1524]],
        'stations': [['Johannesburg',-355,-24],['Germiston',-196,152],['Pietermaritzburg',276,1356],['Durban',689,1524]]},
    'metro_northcoast': {'name': 'Metrorail - Durban North Coast line', 'type': 'metro',
        'pts': [[689,1524],[950,1300],[1235,1064],[1339,1087]],
        'stations': [['Durban',689,1524],['Empangeni',1235,1064],['Richards Bay',1339,1087]]},
    'gautrain_airport': {'name': 'Gautrain - Sandton to OR Tambo', 'type': 'gautrain',
        'pts': [[-146,-417],[30,-360],[180,-300],[330,-240]],
        'stations': [['Sandton',-146,-417],['Rhodesfield',30,-360],['OR Tambo',330,-240]]},
    'shosholoza_kruger': {'name': 'Shosholoza Meyl - Johannesburg to Komatiipoort', 'type': 'shosholoza',
        'pts': [[-355,-24],[79,-552],[565,-1229],[900,-1050],[1250,-820],[1500,-620]],
        'stations': [['Johannesburg',-355,-24],['Midrand',79,-552],['Pretoria',565,-1229],['Komatiipoort',1500,-620]]},
}


def _load_osm_stations(paths, coeffs_g, coeffs_k):
    stations = []
    for path in paths:
        try:
            data = json.load(open(path))
        except Exception as e:
            print('  skip unreadable', path, e); continue
        for el in data.get('elements', []):
            tags = el.get('tags', {}); name = tags.get('name', '')
            if not name:
                continue
            if el['type'] == 'node':
                la, lo = el['lat'], el['lon']
            elif el.get('geometry'):
                g = el['geometry']; la = sum(p['lat'] for p in g)/len(g); lo = sum(p['lon'] for p in g)/len(g)
            else:
                continue
            stations.append({'name': name, 'xy': project(la, lo, coeffs_g, coeffs_k), 'lat': la, 'lon': lo})
    return stations


def _find_station(stations, queries):
    for q in queries:
        ql = q.lower()
        exact = [s for s in stations if s['name'].lower() == ql]
        if exact: return exact[0]
        contains = [s for s in stations if ql in s['name'].lower()]
        if contains:
            contains.sort(key=lambda s: len(s['name']))
            return contains[0]
    return None


def build_rail_overpass(rail_json_paths, station_json_paths):
    import heapq
    places = json.load(open(os.path.join(ROOT, 'data', 'osm_places.json')))
    g_ids = [p for p in ANCHORS if p not in KZN] + list(EXTRA_ANCHORS)
    k_ids = [p for p in ANCHORS if p in KZN] + ['empangeni']
    anchors_all = {**ANCHORS, **EXTRA_CURRENT}
    coeffs_g = affine_coeffs(g_ids, places, anchors_all)
    coeffs_k = affine_coeffs(k_ids, places, anchors_all)
    stations = _load_osm_stations(station_json_paths, coeffs_g, coeffs_k)
    print(f'OSM stations loaded: {len(stations)}')
    # global point-bucket graph over all fetched rail ways (12u cells bridge junction gaps)
    def bucket(pt): return (round(pt[0]/12), round(pt[1]/12))
    buckets = {}; adj = {}
    nways = 0
    for path in rail_json_paths:
        try:
            data = json.load(open(path))
        except Exception as e:
            print('  skip unreadable', path, e); continue
        for el in data.get('elements', []):
            if el.get('type') != 'way':
                continue
            geom = el.get('geometry', [])
            if len(geom) < 2:
                continue
            nways += 1
            pts = [project(p['lat'], p['lon'], coeffs_g, coeffs_k) for p in geom]
            for pt in pts:
                b = bucket(pt); c = buckets.setdefault(b, [0.0, 0.0, 0]); c[0] += pt[0]; c[1] += pt[1]; c[2] += 1
            for i in range(len(pts)-1):
                u, v = bucket(pts[i]), bucket(pts[i+1])
                if u == v: continue
                length = math.hypot(pts[i+1][0]-pts[i][0], pts[i+1][1]-pts[i][1])
                adj.setdefault(u, []).append((v, length)); adj.setdefault(v, []).append((u, length))
    reps = {b: (sx/n, sz/n) for b, (sx, sz, n) in buckets.items()}
    print(f'rail graph: {nways} ways, {len(reps)} buckets')
    def nearest(pt, k=16, maxd=400):
        ranked = sorted((math.hypot(x-pt[0], z-pt[1]), b) for b, (x, z) in reps.items())
        return [(b, d) for d, b in ranked[:k] if d <= maxd]
    def path_between(pa, pb):
        starts = nearest(pa); goals = nearest(pb)
        if not starts or not goals: return None
        goal_set = {c for c, _ in goals}
        dist = {}; prev = {}; pq = []
        for c, d0 in starts:
            dist[c] = d0; heapq.heappush(pq, (d0, c))
        goal_c = None
        while pq:
            du, u = heapq.heappop(pq)
            if u in goal_set:
                goal_c = u; break
            if du > dist.get(u, 1e18): continue
            for v, length in adj.get(u, []):
                nd = du + length
                if nd < dist.get(v, 1e18):
                    dist[v] = nd; prev[v] = u; heapq.heappush(pq, (nd, v))
        if goal_c is None: return None
        path = []; cur = goal_c
        while True:
            path.append(reps[cur])
            if cur not in prev: break
            cur = prev[cur]
        path.reverse()
        return path
    out_lines = []
    seen_sids = set()
    for sid, sname, stype, chain in RAIL_SERVICES:
        if sid in seen_sids: continue
        seen_sids.add(sid)
        pts_all = None; ok = True
        for i in range(len(chain)-1):
            sa = _find_station(stations, chain[i]); sb = _find_station(stations, chain[i+1])
            if not sa or not sb:
                print(f'  {sid}: station not found for leg {chain[i]} -> {chain[i+1]}'); ok = False; break
            seg = path_between(sa['xy'], sb['xy'])
            if not seg or len(seg) < 2:
                print(f'  {sid}: no OSM path {chain[i]} -> {chain[i+1]}'); ok = False; break
            pts_all = seg if pts_all is None else pts_all + seg[1:]
        if not ok or not pts_all:
            if sid in RAIL_FALLBACK:
                fb = RAIL_FALLBACK[sid]
                out_lines.append({'id': sid, 'name': fb['name'], 'type': fb['type'], 'pts': fb['pts'], 'stations': fb['stations']})
                print(f'  {sid}: using hand fallback alignment')
            continue
        simp = [pts_all[0]]
        for pt in pts_all[1:-1]:
            if math.hypot(pt[0]-simp[-1][0], pt[1]-simp[-1][1]) >= 7: simp.append(pt)
        simp.append(pts_all[-1])
        while len(simp) > 140:
            simp = simp[::2] + ([] if len(simp) % 2 else [simp[-1]])
        # stations on/near this alignment (from OSM station data, within 14u of the path)
        st_list = []
        for s in stations:
            sx, sz = s['xy']
            dmin = min(math.hypot(sx-px, sz-pz) for px, pz in simp)
            if dmin < 14:
                st_list.append([s['name'], round(sx), round(sz)])
        # ensure chain stations are present even if their OSM point sits a bit off the path
        for qchain in chain:
            s_found = _find_station(stations, qchain)
            if s_found and not any(abs(sx-s_found['xy'][0]) < 20 and abs(sz-s_found['xy'][1]) < 20 for _, sx, sz in st_list):
                st_list.append([s_found['name'], round(s_found['xy'][0]), round(s_found['xy'][1])])
        out_lines.append({'id': sid, 'name': sname, 'type': stype,
                          'pts': [[round(x), round(z)] for x, z in simp], 'stations': st_list})
        print(f'  {sid}: {len(simp)} pts, {len(st_list)} stations')
    for sid, fb in RAIL_FALLBACK.items():
        if not any(l['id'] == sid for l in out_lines):
            out_lines.append({'id': sid, 'name': fb['name'], 'type': fb['type'], 'pts': fb['pts'], 'stations': fb['stations']})
            print(f'  {sid}: hand fallback alignment')
    dest = os.path.join(ROOT, 'src', 'rail_data.js')
    with open(dest, 'w') as f:
        f.write('// Generated by tools/osm_rebuild.py from OpenStreetMap rail data (ODbL). Do not edit by hand.\n')
        f.write('export const RAIL_LINES = ' + json.dumps(out_lines) + ';\n')
    print(f'wrote {dest} with {len(out_lines)} rail lines')
    return out_lines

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
    """Dijkstra over way-endpoint clusters per route ref; emits one simplified polyline per arterial."""
    import heapq
    out = {}
    refs = {}
    for w in ways_by_ref.values():
        refs.setdefault(w['ref'], []).append(w)
    for a_id, b_id, ref in ARTERIALS:
        cand = refs.get(ref, [])
        if not cand or a_id not in node_xy or b_id not in node_xy:
            continue
        # endpoint clustering (union-find over endpoints within 18u)
        eps = []
        for wi, w in enumerate(cand):
            for end_i, nid in ((0, w['refs'][0]), (1, w['refs'][-1])):
                if nid in coords:
                    eps.append((wi, end_i, coords[nid]))
        parent = list(range(len(eps)))

        def find(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]; i = parent[i]
            return i
        grid = {}
        for i, (_, _, (x, z)) in enumerate(eps):
            key = (int(x // 18), int(z // 18))
            for dx in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    for j in grid.get((key[0] + dx, key[1] + dz), []):
                        if math.hypot(eps[j][2][0] - x, eps[j][2][1] - z) < 18:
                            ra, rb = find(i), find(j)
                            if ra != rb: parent[ra] = rb
            grid.setdefault(key, []).append(i)
        cluster_of_ep = [find(i) for i in range(len(eps))]
        way_ends = {}
        for ei, (wi, end_i, pt) in enumerate(eps):
            way_ends.setdefault(wi, [None, None])[end_i] = cluster_of_ep[ei]
        adj = {}
        for wi, w in enumerate(cand):
            if wi not in way_ends or None in way_ends[wi]: continue
            u, v = way_ends[wi]
            pts = [coords[n] for n in w['refs'] if n in coords]
            if len(pts) < 2: continue
            length = sum(math.hypot(pts[i+1][0]-pts[i][0], pts[i+1][1]-pts[i][1]) for i in range(len(pts)-1))
            adj.setdefault(u, []).append((v, wi, length)); adj.setdefault(v, []).append((u, wi, length))
        def nearest_cluster(pt):
            best, bd = None, 1e18
            cents = {}
            for ei, (_, _, p) in enumerate(eps):
                c = cluster_of_ep[ei]; cents[c] = cents.get(c, (0, 0, 0)); x0, z0, n0 = cents[c]; cents[c] = (x0+p[0], z0+p[1], n0+1)
            for c, (sx, sz, n0) in cents.items():
                d = math.hypot(sx/n0-pt[0], sz/n0-pt[1])
                if d < bd: bd, best = d, c
            return best
        start_c, goal_c = nearest_cluster(node_xy[a_id]), nearest_cluster(node_xy[b_id])
        if start_c is None or goal_c is None: continue
        dist = {start_c: 0}; prev = {}; pq = [(0, start_c)]
        while pq:
            du, u = heapq.heappop(pq)
            if u == goal_c: break
            if du > dist.get(u, 1e18): continue
            for v, wi, length in adj.get(u, []):
                nd = du + length
                if nd < dist.get(v, 1e18):
                    dist[v] = nd; prev[v] = (u, wi); heapq.heappush(pq, (nd, v))
        if goal_c not in dist: continue
        chain = []; cur = goal_c
        while cur != start_c:
            pu, wi = prev[cur]; chain.append(wi); cur = pu
        chain.reverse()
        # stitch polylines head-to-tail
        line = []; at = start_c
        for wi in chain:
            w = cand[wi]; pts = [coords[n] for n in w['refs'] if n in coords]
            ends = way_ends[wi]
            if ends[1] == at: pts = pts[::-1]
            if line and pts and math.hypot(pts[0][0]-line[-1][0], pts[0][1]-line[-1][1]) < 20:
                pts = pts[1:]
            line.extend(pts)
            at = ends[1] if ends[0] == at else ends[0]
        # simplify: keep points at least 13u apart (plus endpoints), cap ~64 pts
        simp = [line[0]]
        for p in line[1:-1]:
            if math.hypot(p[0]-simp[-1][0], p[1]-simp[-1][1]) >= 13: simp.append(p)
        simp.append(line[-1])
        while len(simp) > 64:
            simp = simp[::2] + ([] if len(simp) % 2 else [simp[-1]])
        key = '|'.join(sorted([a_id, b_id]))
        out[key] = [[round(x), round(z)] for x, z in simp]
        print(f'  {key}: {len(chain)} ways -> {len(simp)} pts')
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

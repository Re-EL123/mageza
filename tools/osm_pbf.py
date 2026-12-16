"""Minimal stdlib OSM PBF reader (protobuf wire format + zlib blobs).

Yields (nodes, ways) per PrimitiveBlock:
  nodes: list of (id, lat, lon) from DenseNodes (cumulative deltas already applied)
  ways:  list of {'id', 'refs': [node ids], 'tags': {k: v}}
Only what the corridor rebuild needs; relations are ignored.
"""
import struct, zlib


def _varint(data, i):
    shift = 0; result = 0
    while True:
        b = data[i]; i += 1
        result |= (b & 0x7F) << shift
        if not (b & 0x80):
            return result, i
        shift += 7


def _fields(data):
    i = 0; n = len(data)
    while i < n:
        key, i = _varint(data, i)
        fn, wt = key >> 3, key & 7
        if wt == 0:
            v, i = _varint(data, i); yield fn, wt, v
        elif wt == 2:
            ln, i = _varint(data, i); yield fn, wt, data[i:i + ln]; i += ln
        elif wt == 5:
            yield fn, wt, data[i:i + 4]; i += 4
        elif wt == 1:
            yield fn, wt, data[i:i + 8]; i += 8
        else:
            raise ValueError(f'bad wire type {wt}')


def _packed_unsigned(buf):
    out = []; i = 0
    while i < len(buf):
        v, i = _varint(buf, i); out.append(v)
    return out


def _zigzag(v):
    return (v >> 1) ^ -(v & 1)


def _packed_sint(buf):
    return [_zigzag(v) for v in _packed_unsigned(buf)]


def _accumulate(vals):
    out = []; s = 0
    for v in vals:
        s += v; out.append(s)
    return out


def _parse_block(data):
    strings = []; granularity = 100; lat_off = 0; lon_off = 0; groups = []
    for fn, wt, val in _fields(data):
        if fn == 1:  # StringTable
            strings = [v.decode('utf-8', 'replace') for f2, w2, v in _fields(val) if f2 == 1]
        elif fn == 17:
            granularity = val
        elif fn == 19:
            lat_off = _zigzag(val)
        elif fn == 20:
            lon_off = _zigzag(val)
        elif fn == 2:
            groups.append(val)
    nodes, ways = [], []
    scale = granularity * 1e-9
    for gdata in groups:
        for fn, wt, gval in _fields(gdata):
            if fn == 2:  # DenseNodes
                ids = lats = lons = None
                for f2, w2, v2 in _fields(gval):
                    if f2 == 1: ids = _accumulate(_packed_sint(v2))
                    elif f2 == 8: lats = _accumulate(_packed_sint(v2))
                    elif f2 == 9: lons = _accumulate(_packed_sint(v2))
                if ids:
                    for nid, la, lo in zip(ids, lats, lons):
                        nodes.append((nid, la * scale + lat_off * 1e-9, lo * scale + lon_off * 1e-9))
            elif fn == 1:  # Node (non-dense, rare in extracts)
                nid = la = lo = 0
                for f2, w2, v2 in _fields(gval):
                    if f2 == 1: nid = v2
                    elif f2 == 2: la = _zigzag(v2)
                    elif f2 == 3: lo = _zigzag(v2)
                nodes.append((nid, la * scale + lat_off * 1e-9, lo * scale + lon_off * 1e-9))
            elif fn == 3:  # Way
                wid = 0; refs = []; keys = []; vals = []
                for f2, w2, v2 in _fields(gval):
                    if f2 == 1: wid = v2
                    elif f2 == 2: keys = _packed_unsigned(v2)
                    elif f2 == 3: vals = _packed_unsigned(v2)
                    elif f2 == 8: refs = _accumulate(_packed_sint(v2))
                tags = {}
                for k, v in zip(keys, vals):
                    if k < len(strings) and v < len(strings):
                        tags[strings[k]] = strings[v]
                ways.append({'id': wid, 'refs': refs, 'tags': tags})
    return nodes, ways


def iter_pbf(path):
    """Yield (nodes, ways) per data block; stops cleanly at a truncated tail/head."""
    with open(path, 'rb') as f:
        while True:
            lb = f.read(4)
            if len(lb) < 4:
                return
            hlen = struct.unpack('>I', lb)[0]
            header = f.read(hlen)
            if len(header) < hlen:
                return
            datasize = None; btype = None
            for fn, wt, val in _fields(header):
                if fn == 1: btype = val.decode('utf-8', 'replace')
                elif fn == 3: datasize = val
            if datasize is None:
                return
            blobdata = f.read(datasize)
            if len(blobdata) < datasize:
                return  # truncated download tail
            if btype != 'OSMData':
                continue
            raw = None
            for fn, wt, val in _fields(blobdata):
                if fn == 1: raw = val
                elif fn == 3: raw = zlib.decompress(val)
            if raw is None:
                continue
            yield _parse_block(raw)

"""QGIS (PyQGIS) equivalent of the corridor extraction in osm_rebuild.py.

Run inside QGIS (Script Editor / `qgis_process` python) with a South Africa
OSM extract (e.g. Geofabrik south-africa-latest.osm.pbf). It loads the lines
layer, keeps numbered-route highways, reprojects to EPSG:3857, simplifies,
and writes data/osm_corridors.geojson — the same intermediate the stdlib
pipeline in osm_rebuild.py consumes to chain polylines between game nodes.
(No QGIS in the build environment, so osm_rebuild.py's stdlib PBF reader is
what actually produced src/osm_corridors.js; this script is the GUI path.)
"""
from qgis.core import QgsProject, QgsVectorLayer, QgsCoordinateReferenceSystem
from processing.core import Processing
import processing

PBF = 'south-africa-latest.osm.pbf'   # Geofabrik extract
OUT = 'data/osm_corridors.geojson'

# 1. Load OSM lines via GDAL/OGR (the same driver QGIS uses for PBF)
lyr = QgsVectorLayer(PBF + '|layername=lines', 'osm_lines', 'ogr')
assert lyr.isValid(), 'OSM lines layer failed to load'
QgsProject.instance().addMapLayer(lyr)

# 2. Keep numbered routes: motorways/trunk/primary/secondary/tertiary with a ref (N1, M2, R21...)
sel = lyr.getFeatures()
keep = [f.id() for f in sel if f['highway'] in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')
        and str(f['ref'] or '').strip()]
lyr.selectByIds(keep)
processing.run('native:saveselectedfeatures', {
    'INPUT': lyr, 'OUTPUT': 'memory:numbered_routes'})

# 3. Reproject to a metre CRS and simplify for the compressed game scale
processing.run('native:reprojectlayer', {
    'INPUT': 'memory:numbered_routes', 'TARGET_CRS': QgsCoordinateReferenceSystem('EPSG:3857'),
    'OUTPUT': 'memory:routes_3857'})
processing.run('native:simplifygeometries', {
    'INPUT': 'memory:routes_3857', 'METHOD': 0, 'TOLERANCE': 60,  # ~60 m in source space
    'OUTPUT': OUT.replace('.geojson', '_3857.geojson')})

# 4. Export GeoJSON (attributes highway/ref/name ride along for the chainer)
processing.run('native:exporttofile', {
    'INPUT': OUT.replace('.geojson', '_3857.geojson'), 'OUTPUT': OUT,
    'DRIVER_NAME': 'GeoJSON', 'LAYER_NAME': 'osm_corridors'})
print('wrote', OUT, '— now run: python3 tools/osm_rebuild.py --corridors data/osm_corridors.geojson')

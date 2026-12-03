#!/usr/bin/env python3
"""Build a Texas-only Census Gazetteer snapshot; no third-party dependencies.
Usage: python3 scripts/build-texas-geography.py [download-cache-directory]
"""
from pathlib import Path
import csv, hashlib, io, json, re, sys, urllib.request, zipfile
ROOT = Path(__file__).resolve().parents[1]
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/tmp/meshtexas-gazetteer')
CACHE.mkdir(parents=True, exist_ok=True)
BASE = 'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/'
records, sources = [], []
for kind, filename in [('place', '2025_Gaz_place_national.zip'), ('county', '2025_Gaz_counties_national.zip')]:
    path = CACHE / filename
    if not path.exists():
        urllib.request.urlretrieve(BASE + filename, path)
    raw = path.read_bytes()
    sources.append({'url': BASE + filename, 'sha256': hashlib.sha256(raw).hexdigest()})
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        names = [name for name in archive.namelist() if name.endswith('.txt')]
        if len(names) != 1: raise ValueError('Unexpected Gazetteer archive')
        rows = csv.DictReader(io.StringIO(archive.read(names[0]).decode('utf-8-sig')), delimiter='|')
        for row in rows:
            if row['USPS'] != 'TX': continue
            name = re.sub(r' (city|town|village|CDP)$', '', row['NAME']) if kind == 'place' else row['NAME']
            lat, lon = round(float(row['INTPTLAT']), 5), round(float(row['INTPTLONG']), 5)
            if not (25 < lat < 37 and -107 < lon < -93): raise ValueError('Invalid Texas coordinate')
            records.append([row['GEOID'], name, kind, lat, lon])
if sum(row[2] == 'county' for row in records) != 254: raise ValueError('Expected all 254 Texas counties')
records.sort(key=lambda row: (row[1], row[0]))
output = ROOT / 'src/data/texas-geography.json'
output.write_text(json.dumps({'year': 2025, 'sources': sources, 'records': records}, separators=(',', ':'), ensure_ascii=False) + '\n')
print(f'{len(records)} Texas geographic records; {output.stat().st_size:,} bytes')

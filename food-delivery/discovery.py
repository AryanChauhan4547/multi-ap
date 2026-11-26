"""Address lookup and distance-ranked OpenStreetMap restaurants."""
import json
import math
import re
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

RADIUS = 5
SOURCE = Path(__file__).with_name('chandigarh.json')


@lru_cache(maxsize=1)
def city():
    return json.loads(SOURCE.read_text())


def remote(url, params, timeout=9):
    request = Request(url + '?' + urlencode(params), headers={'User-Agent': 'DashDish-local/1.0 (food discovery)', 'Accept': 'application/json'})
    with urlopen(request, timeout=timeout) as response:
        return json.load(response)


@lru_cache(maxsize=256)
def lookup(address):
    sector = re.search(r'\bsec(?:tor)?[\s-]*(\d{1,2})\b', address, re.I)
    local = 'chandigarh' in address.lower()
    area = 'Sector ' + sector[1] if sector and local else None
    known = city()['sectors'].get(area)
    if known and re.fullmatch(r'(?:chandigarh[\s,]+)?sec(?:tor)?[\s-]*\d{1,2}(?:[\s,]+chandigarh)?', address, re.I):
        return dict(point=known, label=area + ', Chandigarh', precision='Area centre')
    try:
        features = remote('https://photon.komoot.io/api/', {'q': address, 'limit': 4})['features']
    except (OSError, ValueError):
        if not known:
            raise
        features = []
    for feature in features:
        props = feature['properties']
        if local and 'chandigarh' not in str(props).lower():
            continue
        if area and (props.get('type') in ('city', 'state', 'country') or (known and distance(*known, *reversed(feature['geometry']['coordinates'])) > 2.5)):
            continue
        lng, lat = feature['geometry']['coordinates']
        label = ', '.join(dict.fromkeys(str(v) for v in (props.get('housenumber'), props.get('name'), props.get('city'), props.get('state')) if v))
        return dict(point=[lat,lng], label=label, precision='Area centre' if props.get('type') in ('city','district','locality','state','county') else 'Address match')
    if known:
        return dict(point=known, label=area + ', Chandigarh', precision='Area centre')
    return None


def distance(a, b, lat, lon):
    rad = math.radians
    h = math.sin(rad(lat-a)/2)**2 + math.cos(rad(a))*math.cos(rad(lat))*math.sin(rad(lon-b)/2)**2
    return 12742 * math.asin(min(1, math.sqrt(h)))


def osm_places(elements):
    for item in elements:
        tags = item['tags']
        pos = item.get('center', item)
        if not tags.get('name') or 'lat' not in pos:
            continue
        yield dict(id=f"{item['type']}/{item['id']}", name=tags.get('name:en', tags['name']),
                   lat=pos['lat'], lon=pos['lon'], kind=tags.get('cuisine', tags['amenity']).replace('_',' ').replace(';',', '),
                   area=tags.get('addr:suburb', tags.get('addr:street', '')))


@lru_cache(maxsize=128)
def remote_places(lat, lon):
    query = f'[out:json][timeout:12];nwr(around:5200,{lat},{lon})["amenity"~"^(restaurant|cafe|fast_food)$"]["name"];out center;'
    try:
        return list(osm_places(remote('https://overpass-api.de/api/interpreter', {'data':query}, 7)['elements']))
    except (OSError, ValueError):
        # A bounded Photon search keeps discovery usable when Overpass is busy.
        dy = 5.2 / 111
        dx = dy / max(0.01, math.cos(math.radians(lat)))
        bounds = [max(-180,lon-dx),max(-90,lat-dy),min(180,lon+dx),min(90,lat+dy)]
        features = remote('https://photon.komoot.io/api/', {
            'q':'restaurant','osm_tag':'amenity:restaurant','lat':lat,'lon':lon,'limit':40,
            'bbox':','.join(f'{v:.6f}' for v in bounds)
        })['features']
        places = []
        for f in features:
            tags = f['properties']
            x,y = f['geometry']['coordinates']
            if tags.get('name'):
                places.append(dict(id=f"{tags['osm_type']}/{tags['osm_id']}", name=tags['name'],
                                   lat=y,lon=x,kind=tags['osm_value'],area=tags.get('district','')))
        return places


def nearby(lat, lon):
    if 30.675 <= lat <= 30.775 and 76.72 <= lon <= 76.83:
        places = city()['places']
    else:
        places = remote_places(round(lat,3), round(lon,3))
    ranked = sorted((dict(p,km=round(distance(lat,lon,p['lat'],p['lon']),3)) for p in places),key=lambda p:p['km'])
    found = []
    for place in ranked:
        if place['km'] > RADIUS or len(found) == 20:
            break
        if any(p['name'].casefold()==place['name'].casefold() and distance(p['lat'],p['lon'],place['lat'],place['lon'])<0.10 for p in found):
            continue
        found.append(place)
    return found


@lru_cache(maxsize=512)
def road(start, end):
    path = ';'.join(f'{lon},{lat}' for lat,lon in (start,end))
    data = remote('https://router.project-osrm.org/route/v1/driving/' + path,
                  {'overview':'simplified','geometries':'geojson','radiuses':'250;250'}, 12)
    routes = data.get('routes') or []
    if data.get('code') != 'Ok' or not routes:
        return None
    return [[lat,lon] for lon,lat in routes[0]['geometry']['coordinates']]

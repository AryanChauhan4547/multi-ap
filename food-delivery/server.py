#!/usr/bin/env python3
"""Serve the DashDish storefront and persist local orders and courier updates."""
import argparse
import hashlib
import json
import math
import os
import re
import secrets
import sqlite3
import ssl
import time
from contextlib import closing
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

import discovery

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / 'public'
STATES = ('placed', 'preparing', 'on_the_way', 'delivered')


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def connect(path):
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    return db


def initialize(path):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(connect(path)) as db:
        db.executescript('''
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY, read_token TEXT NOT NULL UNIQUE,
                driver_token TEXT NOT NULL UNIQUE, request_key TEXT UNIQUE,
                fingerprint TEXT NOT NULL, name TEXT NOT NULL, address TEXT NOT NULL,
                items TEXT NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL,
                created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
                latitude REAL, longitude REAL, accuracy REAL, located_at INTEGER
            );
        ''')
        columns = {col[1] for col in db.execute('PRAGMA table_info(orders)')}
        for column in ('route', 'destination', 'pickup'):
            if column not in columns:
                db.execute(f'ALTER TABLE orders ADD COLUMN {column} TEXT')
        db.commit()


def now():
    return int(time.time() * 1000)


def text_field(value, label, maximum, minimum=1):
    if not isinstance(value, str) or not minimum <= len(value.strip()) <= maximum:
        raise RequestError(400, f'Enter a valid {label} (up to {maximum} characters).')
    return value.strip()


def order_payload(payload):
    address = text_field(payload.get('address'), 'delivery address', 600)
    name = text_field(payload.get('name', ''), 'name', 100, 0)
    lines = payload.get('items')
    if not isinstance(lines, list) or not 1 <= len(lines) <= 100:
        raise RequestError(400, 'Add at least one menu item to your order.')
    catalogue = json.loads((PUBLIC / 'catalog.json').read_text(encoding='utf-8'))
    menu = {item['id']: (brand['name'], item) for brand in catalogue for item in brand['items']}
    items = []
    seen = set()
    total = 0
    for line in lines:
        if not isinstance(line, dict):
            raise RequestError(400, 'Invalid menu item.')
        item_id, qty = line.get('id'), line.get('quantity')
        if not isinstance(item_id, str) or item_id not in menu or item_id in seen:
            raise RequestError(400, 'One or more menu items are invalid.')
        if type(qty) is not int or not 1 <= qty <= 99:
            raise RequestError(400, 'Use a quantity from 1 to 99.')
        brand, item = menu[item_id]
        items.append(dict(id=item_id, brand=brand, name=item['name'], price=item['price'], quantity=qty))
        seen.add(item_id)
        total += item['price'] * qty
    return name, address, items, total


def receipt(row):
    return dict(id=row['id'], trackingUrl='/track.html#customer=' + row['read_token'],
                driverUrl='/track.html#driver=' + row['driver_token'], total=row['total'])


def snapshot(row, role):
    location = None
    if row['latitude'] is not None:
        location = dict(latitude=row['latitude'], longitude=row['longitude'],
                        accuracy=row['accuracy'], timestamp=row['located_at'])
    return dict(id=row['id'], role=role, name=row['name'], address=row['address'],
                pickup=json.loads(row['pickup']) if row['pickup'] else None,
                destination=json.loads(row['destination']) if row['destination'] else None,
                items=json.loads(row['items']), total=row['total'], status=row['status'],
                createdAt=row['created_at'], updatedAt=row['updated_at'], location=location, route=json.loads(row['route']) if row['route'] else None)


class Handler(SimpleHTTPRequestHandler):
    server_version = 'DashDish'
    sys_version = ''

    def list_directory(self, path):
        self.send_error(404)
        return None

    def end_headers(self):
        if urlsplit(self.path).path.endswith(('.html','.js','.css')) or self.path == '/':
            self.send_header('Cache-Control','no-cache')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def reply(self, status, value):
        raw = json.dumps(value, allow_nan=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def body(self):
        if self.headers.get_content_type() != 'application/json':
            raise RequestError(415, 'Send JSON to this endpoint.')
        try:
            length = int(self.headers.get('Content-Length', '-1'))
        except ValueError:
            length = -1
        if not 0 < length <= 131072:
            raise RequestError(400, 'Invalid request length.')
        try:
            value = json.loads(self.rfile.read(length))
        except (ValueError, UnicodeError, RecursionError):
            raise RequestError(400, 'Invalid JSON.')
        if not isinstance(value, dict):
            raise RequestError(400, 'Expected a JSON object.')
        return value

    def authorize(self, db, driver_only=False):
        auth = self.headers.get('Authorization', '')
        match = re.fullmatch(r'Bearer ([A-Za-z0-9_-]{43})', auth)
        if not match:
            raise RequestError(403, 'A valid private tracking link is required.')
        token = match.group(1)
        row = db.execute('SELECT * FROM orders WHERE driver_token=?', (token,)).fetchone()
        if row:
            return row, 'driver'
        if not driver_only:
            row = db.execute('SELECT * FROM orders WHERE read_token=?', (token,)).fetchone()
            if row:
                return row, 'customer'
        raise RequestError(403, 'This link does not grant access.')

    def create(self, db, payload):
        name, address, items, total = order_payload(payload)
        coupon = payload.get('coupon') or ''
        if coupon and (coupon != 'LOCAL50' or total < 299):
            raise RequestError(400, 'LOCAL50 applies to local orders of ₹299 or more.')
        if coupon:
            total -= 50
        key = self.headers.get('Idempotency-Key')
        if key is not None and not re.fullmatch(r'[a-zA-Z0-9_-]{20,128}', key):
            raise RequestError(400, 'Invalid order request key.')
        identity = [name, address, sorted((x['id'], x['quantity']) for x in items)]
        if coupon:
            identity.append(coupon)
        destination = payload.get('destination')
        pickup = payload.get('pickup')
        for pin in (destination, pickup):
            if pin is None:
                continue
            if (not isinstance(pin, list) or len(pin) != 2 or
                    any(type(v) not in (float, int) or not math.isfinite(v) or abs(v) > limit
                        for v, limit in zip(pin, (90, 180)))):
                raise RequestError(400, 'Invalid map pin.')
        if destination is not None or pickup is not None:
            identity.extend((destination, pickup))
        fingerprint = hashlib.sha256(json.dumps(identity).encode()).hexdigest()
        if key:
            existing = db.execute('SELECT * FROM orders WHERE request_key=?', (key,)).fetchone()
            if existing:
                if existing['fingerprint'] != fingerprint:
                    raise RequestError(409, 'This order request was already used for a different cart.')
                return 200, receipt(existing)
        oid = secrets.token_hex(4).upper()
        stamp = now()
        db.execute('''INSERT INTO orders (id, read_token, driver_token, request_key, fingerprint,
                  name, address, items, total, status, created_at, updated_at, destination, pickup)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
                   (oid, secrets.token_urlsafe(32), secrets.token_urlsafe(32), key, fingerprint,
                    name, address, json.dumps(items), total, STATES[0], stamp, stamp, json.dumps(destination), json.dumps(pickup)))
        return 201, receipt(db.execute('SELECT * FROM orders WHERE id=?', (oid,)).fetchone())

    def update(self, db, payload):
        row, role = self.authorize(db, driver_only=True)
        action = payload.get('action')
        if action == 'status':
            status = payload.get('status')
            current = STATES.index(row['status'])
            if status != row['status']:
                if current + 1 >= len(STATES) or status != STATES[current + 1]:
                    raise RequestError(409, 'Refresh and follow the delivery steps in order.')
                db.execute('UPDATE orders SET status=?, updated_at=? WHERE id=?',
                           (status, now(), row['id']))
                if status == 'delivered':
                    self.clear_location(db, row['id'])
        elif action == 'route':
            route = payload.get('route')
            if row['status'] == 'delivered':
                raise RequestError(409, 'Delivery is complete.')
            if not isinstance(route, list) or not 2 <= len(route) <= 2000:
                raise RequestError(400, 'Invalid route length.')
            for point in route:
                if (not isinstance(point, list) or len(point) != 2 or
                    any(type(v) not in (int, float) for v in point) or
                    not (-90 <= point[0] <= 90 and -180 <= point[1] <= 180)):
                    raise RequestError(400, 'Invalid route coordinate.')
            db.execute('UPDATE orders SET route=? WHERE id=?', (json.dumps(route), row['id']))
        elif action == 'stop':
            self.clear_location(db, row['id'])
        elif action == 'location':
            if row['status'] == 'delivered':
                raise RequestError(409, 'This delivery has finished.')
            fields = [('latitude', -90, 90), ('longitude', -180, 180),
                      ('accuracy', 0, 1000000), ('timestamp', now() - 300000, now() + 60000)]
            for key, low, high in fields:
                value = payload.get(key)
                if type(value) not in (float, int) or not low <= value <= high or not math.isfinite(value):
                    raise RequestError(400, 'The GPS reading is invalid or out of date.')
            stamp = int(min(payload['timestamp'], now()))
            if row['located_at'] is None or stamp >= row['located_at']:
                db.execute('UPDATE orders SET latitude=?, longitude=?, accuracy=?, located_at=? WHERE id=?',
                           (payload['latitude'], payload['longitude'], payload['accuracy'], stamp, row['id']))
        else:
            raise RequestError(400, 'Unknown driver action.')
        row = db.execute('SELECT * FROM orders WHERE id=?', (row['id'],)).fetchone()
        return 200, snapshot(row, role)

    @staticmethod
    def clear_location(db, oid):
        db.execute('UPDATE orders SET latitude=NULL, longitude=NULL, accuracy=NULL, located_at=NULL WHERE id=?',
                   (oid,))

    def api(self, method):
        path = urlsplit(self.path).path
        try:
            if method == 'GET' and path == '/api/road':
                params = parse_qs(urlsplit(self.path).query)
                points = []
                try:
                    for key in ('from','to'):
                        lat,lon = map(float,params[key][0].split(','))
                        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                            raise ValueError()
                        points.append((lat,lon))
                except (KeyError,ValueError):
                    raise RequestError(400,'Enter valid pickup and delivery coordinates.')
                road = discovery.road(*points)
                if not road:
                    raise RequestError(404,'No road found between the pins.')
                self.reply(200,{'route':road})
                return
            if method == 'GET' and path in ('/api/places','/api/address'):
                params = parse_qs(urlsplit(self.path).query)
                if path == '/api/address':
                    address = text_field(params.get('q', [''])[0], 'address', 600, 2)
                    result = discovery.lookup(address)
                    if not result:
                        raise RequestError(404, 'Address not found. Try a sector, landmark and city.')
                else:
                    try:
                        lat, lon = (float(params[k][0]) for k in ('lat','lon'))
                        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                            raise ValueError()
                    except (ValueError, KeyError):
                        raise RequestError(400, 'Invalid map coordinates.')
                    result = discovery.nearby(lat,lon)
                self.reply(200,result)
                return
            with closing(connect(self.server.db_path)) as db:
                if method == 'GET' and path == '/api/tracking':
                    row, role = self.authorize(db)
                    result = 200, snapshot(row, role)
                elif method == 'POST' and path in ('/api/orders', '/api/tracking'):
                    payload = self.body()
                    with db:
                        db.execute('BEGIN IMMEDIATE')
                        result = self.create(db, payload) if path == '/api/orders' else self.update(db, payload)
                else:
                    raise RequestError(404, 'Endpoint unavailable.')
            self.reply(*result)
        except RequestError as error:
            self.reply(error.status, {'error': str(error)})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except (sqlite3.Error, OSError, ValueError, KeyError) as error:
            self.log_error('Operation failed (%s)', type(error).__name__)
            self.reply(503, {'error': 'The service is unavailable. Please try again.'})

    def do_GET(self):
        if urlsplit(self.path).path.startswith('/api/'):
            self.api('GET')
        else:
            super().do_GET()

    def do_POST(self):
        self.api('POST')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=4173)
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--db', type=Path, default=ROOT / '.local' / 'orders.sqlite3')
    parser.add_argument('--cert', help='TLS certificate chain for HTTPS')
    parser.add_argument('--key', help='TLS private key')
    args = parser.parse_args()
    if bool(args.cert) != bool(args.key):
        parser.error('Use --cert and --key together.')
    os.umask(0o077)
    initialize(args.db)
    with ThreadingHTTPServer((args.host, args.port), partial(Handler, directory=str(PUBLIC))) as httpd:
        httpd.db_path = args.db
        scheme = 'http'
        if args.cert:
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(args.cert, args.key)
            httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
            scheme = 'https'
        print(f'DashDish running at {scheme}://{args.host}:{httpd.server_port}', flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()

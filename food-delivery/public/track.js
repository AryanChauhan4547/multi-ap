'use strict';

const byId = id => document.getElementById(id);
window.addEventListener('hashchange', () => location.reload());
const params = new URLSearchParams(location.hash.slice(1));
const token = params.get('driver') || params.get('customer');
const states = ['placed', 'preparing', 'on_the_way', 'delivered'];
const stepLabels = ['Placed', 'Preparing', 'On the way', 'Delivered'];
const descriptions = [
  ['Order placed', 'Your order is ready for the delivery team to review.'],
  ['Getting your food ready', 'Preparation has started. Your courier will update this page after pickup.'],
  ['Your food is on the way', 'The courier has picked up your order.'],
  ['Delivery complete', 'Your order has arrived.'],
];
const nextLabels = ['Start preparation', 'Confirm pickup', 'Mark delivered'];
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
let order;
let previewMap = false;
let watchId = null;
let pollTimer;
let inFlight = Promise.resolve();

async function request(method, body) {
  const response = await fetch('/api/tracking', {
    method, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || 'Unable to reach the delivery service.');
    error.status = response.status;
    throw error;
  }
  return result;
}

// Serialize writes and reads so a delayed poll cannot overwrite a newer GPS update.
function sync(method = 'GET', body) {
  const job = inFlight.then(async () => {
    order = await request(method, body);
    render();
    return order;
  });
  inFlight = job.catch(() => {});
  return job;
}

let oldDestination = null, inferredPickup = null, suggestedRoad = null;
let oldPrecision = '', pickupName = '', mapIssue = '';
let resolving = false, nextLookup = 0;
const brandKey = name => name.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/pizza$/,'');

async function mapData(path) {
  const response = await fetch(path,{signal:AbortSignal.timeout(18000)});
  if (!response.ok) throw Error('Map lookup unavailable');
  return response.json();
}

async function resolveMapDetails() {
  if (resolving || Date.now()<nextLookup || order.route || suggestedRoad || order.status==='delivered') return;
  resolving = true;
  nextLookup = Infinity;
  try {
    if (!order.destination && !oldDestination) {
      const area = await mapData('/api/address?'+new URLSearchParams({q:order.address}));
      oldDestination = area.point;
      oldPrecision = area.precision;
      renderMap(order.location);
    }
    const drop = order.destination || oldDestination;
    if (!order.pickup && !inferredPickup) {
      const names = new Set(order.items.map(item=>brandKey(item.brand)));
      if (names.size !== 1) return;
      const places = await mapData('/api/places?'+new URLSearchParams({lat:drop[0],lon:drop[1]}));
      const match = places.find(place=>names.has(brandKey(place.name)));
      if (!match) return;
      inferredPickup = [match.lat,match.lon];
      pickupName = match.name;
      renderMap(order.location);
    }
    const pickup = order.pickup || inferredPickup;
    const result = await mapData('/api/road?'+new URLSearchParams({from:pickup.join(','),to:drop.join(',')}));
    suggestedRoad = result.route;
    mapIssue = '';
  } catch {
    nextLookup = Date.now()+60000;
    mapIssue = 'Map lookup will retry. The courier can also set the route pins below.';
  } finally {
    resolving = false;
    renderMap(order.location);
  }
}

function renderMap(point) {
  const onTheWay = order.status === 'on_the_way';
  const finished = order.status === 'delivered';
  resolveMapDetails();
  const road = order.route || suggestedRoad;
  const destination = order.destination || oldDestination;
  const show = !finished && Boolean(onTheWay || destination || road || (point && previewMap));
  byId('order').classList.toggle('in-transit', onTheWay);
  byId('map-heading').textContent = point ? 'Courier location' : 'Delivery map';
  byId('map-toggle').hidden = !point || Boolean(destination || road) || onTheWay || finished;
  byId('map-toggle').textContent = previewMap ? 'Hide map' : 'Show map';
  byId('map-toggle').setAttribute('aria-expanded', String(show));
  byId('map-panel').hidden = !show;
  byId('map-waiting').hidden = !show || Boolean(point);
  byId('map-waiting').textContent = road && onTheWay ? 'Route preview · Awaiting courier GPS' : 'Awaiting courier GPS';
  window.courierMap.update(point, show, road, destination, order.pickup || inferredPickup, onTheWay);
  byId('route-editor').hidden = finished || order.role !== 'driver';
  if (window.fillRoutePins) fillRoutePins();
  const dropLabel = !order.route && oldPrecision === 'Area centre' ? order.address + ' (area centre)' : order.address;
  const routeLabel = !order.route && pickupName ? pickupName + ' (suggested pickup)' : 'Restaurant';
  byId('route-caption').textContent = road ? routeLabel + ' → ' + dropLabel :
    [destination ? 'Deliver to ' + dropLabel : 'Locating the delivery address…', mapIssue && (order.role==='driver' ? mapIssue : 'Waiting for route details.')].filter(Boolean).join(' · ');
}

let generation = 0;
let pendingFix = null;
let retryFixTimer;

function stopWatch() {
  generation++;
  pendingFix = null;
  clearTimeout(retryFixTimer);
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  byId('share').textContent = 'Share my location';
}

function render() {
  const index = states.indexOf(order.status);
  const driver = order.role === 'driver';
  const finished = index === states.length - 1;
  byId('order').hidden = false;
  byId('network').textContent = '';
  byId('order-ref').textContent = 'Order #' + order.id;
  byId('title').textContent = driver ? 'Courier dashboard' : 'Track your delivery';
  byId('progress-title').textContent = descriptions[index][0];
  byId('progress-body').textContent = descriptions[index][1];
  byId('steps').replaceChildren(...stepLabels.map((label, i) => {
    const li = document.createElement('li');
    li.textContent = label;
    li.className = i < index ? 'complete' : i === index ? 'current' : '';
    if (i === index) li.setAttribute('aria-current', 'step');
    return li;
  }));
  byId('actions').hidden = !driver || finished;
  byId('next').textContent = nextLabels[index] || '';
  byId('driver-gps').hidden = !driver || finished;
  const savings=order.items.reduce((sum,item)=>sum+item.quantity*item.price,0)-order.total;
  byId('receipt-savings').hidden=savings<=0;
  byId('receipt-savings').textContent='Coupon savings · '+money.format(savings);
  byId('total').textContent = money.format(order.total);
  byId('customer').textContent = order.name;
  byId('address').textContent = order.address;
  byId('lines').replaceChildren(...order.items.map(item => {
    const li = document.createElement('li');
    const title = document.createElement('span');
    title.textContent = item.quantity + ' × ' + item.name;
    const brand = document.createElement('small');
    brand.textContent = item.brand;
    title.appendChild(brand);
    const price = document.createElement('strong');
    price.textContent = money.format(item.quantity * item.price);
    li.append(title, price);
    return li;
  }));
  const point = order.location;
  byId('location').hidden = !point;
  byId('location-state').textContent = finished ? 'Location sharing has ended.' :
    point ? (Date.now() - point.timestamp < 60000 ? 'Latest courier GPS reading' : 'Last known courier location') :
    'Waiting for the courier to share their location.';
  if (point) {
    byId('coordinates').textContent = point.latitude.toFixed(5) + ', ' + point.longitude.toFixed(5);
    byId('timestamp').textContent = 'Updated ' + new Date(point.timestamp).toLocaleTimeString() +
      ' · Accuracy about ' + Math.round(point.accuracy) + ' m';
  }
  renderMap(point);
  if (finished) {
    stopWatch();
    clearTimeout(pollTimer);
  }
}

byId('map-toggle').addEventListener('click', () => {
  previewMap = !previewMap;
  renderMap(order.location);
});

byId('next').addEventListener('click', async () => {
  const button = byId('next');
  button.disabled = true;
  byId('action-error').textContent = '';
  try {
    await sync('POST', { action: 'status', status: states[states.indexOf(order.status) + 1] });
  } catch (error) {
    byId('action-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

let sendingFix = false;

async function sendLatestFix() {
  if (sendingFix || watchId === null || !pendingFix) return;
  const fix = pendingFix;
  const session = generation;
  pendingFix = null;
  sendingFix = true;
  let delay = 0;
  try {
    await sync('POST', fix);
    if (session === generation) byId('share-status').textContent = 'Sharing this device’s GPS with the customer.';
  } catch (error) {
    if (session === generation) {
      byId('share-status').textContent = 'GPS update failed. ' + error.message;
      if ((!error.status || error.status >= 500) && Date.now() - fix.timestamp < 290000) {
        pendingFix ??= fix;
        delay = 3000;
      }
    }
  } finally {
    sendingFix = false;
    if (watchId !== null && pendingFix) {
      clearTimeout(retryFixTimer);
      retryFixTimer = setTimeout(sendLatestFix, delay);
    }
  }
}

async function endSharing() {
  stopWatch();
  const button = byId('share');
  button.disabled = true;
  try {
    await sync('POST', { action: 'stop' });
    byId('share-status').textContent = 'Location sharing stopped.';
  } catch (error) {
    byId('share-status').textContent = 'GPS stopped. The last location is still visible until the service reconnects.';
    button.textContent = 'Clear last location';
    button.dataset.clear = 'true';
  } finally {
    button.disabled = false;
  }
}

byId('share').addEventListener('click', () => {
  const button = byId('share');
  if (watchId !== null || button.dataset.clear) {
    delete button.dataset.clear;
    void endSharing();
    return;
  }
  if (!window.isSecureContext || !navigator.geolocation) {
    byId('share-status').textContent = 'Open your private driver link over trusted HTTPS or localhost to enable device GPS.';
    return;
  }
  const session = ++generation;
  byId('share-status').textContent = 'Waiting for GPS permission and a device location…';
  button.textContent = 'Stop sharing';
  watchId = navigator.geolocation.watchPosition(position => {
    if (watchId === null || generation !== session) return;
    pendingFix = { action: 'location', latitude: position.coords.latitude,
      longitude: position.coords.longitude, accuracy: position.coords.accuracy, timestamp: position.timestamp };
    clearTimeout(retryFixTimer);
    void sendLatestFix();
  }, error => {
    if (session !== generation) return;
    if (error.code === 1) stopWatch();
    byId('share-status').textContent = error.code === 1
      ? 'Location permission was denied. Allow location in your browser, then try again.'
      : 'Waiting for a GPS signal. Keep this page open.';
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
});

async function poll() {
  let retry = true;
  try {
    await sync();
  } catch (error) {
    retry = error.status !== 403;
    byId('network').textContent = retry ? 'Could not refresh delivery details. Reconnecting…' : error.message;
  } finally {
    if (retry && order?.status !== 'delivered') pollTimer = setTimeout(poll, 2500);
  }
}

if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) void poll();
else byId('network').textContent = 'Open the private tracking link saved with your order to see its delivery progress.';

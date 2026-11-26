/* global L */
(() => {
  'use strict';

  const box = document.getElementById('map-box');
  const recenter = document.getElementById('map-recenter');
  const error = document.getElementById('map-error');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const failures = new Set();
  let map, tiles, marker, trail, last, sizeObserver;
  let history = [];
  let following = true;
  let retryTimer, animation;
  let retryDelay = 8000;

  function message(text) {
    if (error.textContent !== text) error.textContent = text;
    error.hidden = !text;
  }

  function clearRetry() {
    clearTimeout(retryTimer);
    retryTimer = undefined;
  }

  function retryTiles() {
    clearRetry();
    if (!tiles || !failures.size || navigator.onLine === false) return;
    tiles.redraw();
  }

  function checkTiles() {
    if (!failures.size) {
      clearRetry();
      retryDelay = 8000;
      message('');
      return;
    }
    message(last ? 'Some map tiles are unavailable. The latest reported coordinates are shown below.'
                 : 'Some map tiles are unavailable. Delivery updates will still appear here.');
    if (!retryTimer && navigator.onLine !== false) {
      retryTimer = setTimeout(retryTiles, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 120000);
    }
  }

  function createMap() {
    map = L.map(box, { zoomControl: true, scrollWheelZoom: false, maxZoom: 19, minZoom: 2,
      zoomAnimation: !reducedMotion.matches, markerZoomAnimation: !reducedMotion.matches });
    addChandigarhStreets(map);
    tiles = L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.de/">OSM Germany</a>',
      referrerPolicy: 'strict-origin-when-cross-origin', maxNativeZoom: 18, maxZoom: 19,
    });
    tiles.on('tileerror', event => { failures.add(event.tile); checkTiles(); });
    tiles.on('tileunload', event => { failures.delete(event.tile); });
    tiles.on('load', checkTiles);
    map.on('dragstart', () => { following = false; });
    const keyboardPan = event => {
      if (event.key.startsWith('Arrow')) following = false;
    };
    box.addEventListener('keydown', keyboardPan);
    map.once('unload', () => box.removeEventListener('keydown', keyboardPan));
    if (typeof ResizeObserver !== 'undefined') {
      sizeObserver = new ResizeObserver(() => map?.invalidateSize({ pan: false }));
      sizeObserver.observe(box);
    }
  }

  let previewRider, previewLine, previewFrame;
  let routeLayers, routeKey, previewRoute;
  function drawRoute(road, destination, pickup) {
    const key = JSON.stringify([road,destination,pickup]);
    if (key === routeKey) return;
    routeKey = key;
    stopPreview();
    routeLayers?.remove();
    routeLayers = L.layerGroup().addTo(map);
    previewRoute = road;
    if (!road) {
      const pins = [[destination,'Delivery location'],[pickup,'Restaurant']].filter(([pos])=>pos);
      for (const [pos,label] of pins) L.circleMarker(pos,{radius:8,color:'#fff',weight:3,fillColor:'#8c302b',fillOpacity:1})
        .bindTooltip(label,{permanent:true,direction:'top'}).addTo(routeLayers);
      if (pins.length) map.fitBounds(pins.map(([pos])=>pos),{maxZoom:15,padding:[45,45],animate:false});
      return;
    }
    const line = L.polyline(road, {color:'#3575aa', weight:5}).addTo(routeLayers);
    for (const [pos,label] of [[road[0],'Restaurant'],[road[road.length-1],'Delivery location']]) {
      L.circleMarker(pos,{radius:7,color:'#fff',weight:3,fillColor:'#17412f',fillOpacity:1})
        .bindTooltip(label,{permanent:true,direction:'top'}).addTo(routeLayers);
    }
    map.fitBounds(line.getBounds(),{padding:[50,55],maxZoom:17,animate:false});
  }

  function stopPreview() {
    cancelAnimationFrame(previewFrame);
    previewRider?.remove();
    previewLine?.remove();
    previewRider = previewLine = null;
  }

  function showPreview() {
    if (previewRider) return;
    previewRider = L.marker(previewRoute[0], { icon: riderIcon(), title: 'Simulated delivery rider',
      interactive: false, keyboard: false }).addTo(map);
    previewRider.getElement().classList.add('preview-rider');
    const started = performance.now();
    function ride(time) {
      const progress = (Math.max(0, time - started) / 32000 * (previewRoute.length - 1)) % (previewRoute.length - 1);
      const index = Math.floor(progress);
      const fraction = progress - index;
      const pos = previewRoute[index].map((v, axis) => v + (previewRoute[index + 1][axis] - v) * fraction);
      previewRider.setLatLng(pos);
      previewFrame = requestAnimationFrame(ride);
    }
    if (!reducedMotion.matches) previewFrame = requestAnimationFrame(ride);
  }

  function removeRider() {
    stopPreview();
    cancelAnimationFrame(animation);
    marker?.remove();
    trail?.remove();
    last = marker = trail = null;
    history = [];
    following = true;
    recenter.disabled = true;
  }

  function destroy() {
    removeRider();
    sizeObserver?.disconnect();
    sizeObserver = null;
    tiles?.off();
    map?.remove();
    routeKey = routeLayers = null;
    map = tiles = null;
    failures.clear();
    clearRetry();
    retryDelay = 8000;
    message('');
  }

  function riderIcon() {
    return L.divIcon({
      className: 'courier-scooter-marker', iconSize: [48, 48], iconAnchor: [24, 24],
      html: '<svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">' +
        '<g fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="13" cy="32" r="4"/><circle cx="36" cy="32" r="4"/>' +
        '<path d="M8 27h14l4-7h4l5 11M11 26v-3h9l4 4-2 5h-5m5 0h6l3-5M21 22l2-6 6 4h4"/>' +
        '<path d="M6 23v-7h10v7z" fill="#f9db77"/>' +
        '<circle cx="24" cy="12" r="3.1"/><path d="M20 12c0-5 7-6 8 0z" fill="#f9db77"/>' +
        '</g></svg>',
    });
  }

  function animateRider(target) {
    cancelAnimationFrame(animation);
    const start = marker.getLatLng();
    if (reducedMotion.matches || start.distanceTo(target) > 1000) {
      marker.setLatLng(target);
      return;
    }
    const began = performance.now();
    const dx = ((target.lng - start.lng + 540) % 360) - 180;
    function move(time) {
      const t = Math.min(1, (time - began) / 1800);
      marker.setLatLng(t === 1 ? target :
        [start.lat + (target.lat - start.lat) * t, start.lng + dx * t]);
      if (t < 1) animation = requestAnimationFrame(move);
    }
    animation = requestAnimationFrame(move);
  }

  function follow() {
    if (!last || !map) return;
    following = true;
    map.panTo(last, { animate: !reducedMotion.matches, duration: 0.55 });
  }

  function update(point, visible = true, road = null, destination = null, pickup = null, preview = false) {
    if (!visible) {
      destroy();
      return;
    }
    if (!window.L) {
      recenter.disabled = true;
      message('The map could not start. Delivery updates and reported coordinates remain available.');
      return;
    }
    const valid = Number.isFinite(point?.latitude) && Math.abs(point.latitude) <= 90 &&
      Number.isFinite(point?.longitude) && Math.abs(point.longitude) <= 180;
    const fresh = !map;
    if (fresh) {
      createMap();
      if (!road && !destination && !pickup && !valid) map.setView([22.5,79],4);
    }
    drawRoute(road,destination,pickup);
    if (!valid) {
      if (fresh || last) {
        removeRider();

      }
      if (road && preview) showPreview();
    } else {
      stopPreview();
      const next = L.latLng(point.latitude, point.longitude);
      if (!marker) {
        last = next;
        if (!road) map.setView(next, 16, { animate: false });
        marker = L.marker(next, { icon: riderIcon(), title: 'Courier GPS location',
          alt: 'Courier GPS location', keyboard: false, interactive: false }).addTo(map);
        history = [next];
        trail = L.polyline(history, { color: '#17412f', weight: 4, opacity: 0.7,
          dashArray: '5 6', interactive: false }).addTo(map);
      } else if (!last.equals(next, 0)) {
        last = next;
        history.push(next);
        if (history.length > 300) history.shift();
        trail.setLatLngs(history);
        animateRider(next);
        if (following) follow();
      }
      recenter.disabled = false;
    }
    if (fresh) tiles.addTo(map);
  }

  recenter.addEventListener('click', follow);
  window.addEventListener('online', retryTiles);
  window.courierMap = { update };
})();

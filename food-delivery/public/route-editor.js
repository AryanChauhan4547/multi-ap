// The courier chooses the branch and entrance because an order address is free text.
const routeEditor = document.getElementById('route-editor');
let pinMap;
const pins = [];
const feedback = document.getElementById('road-feedback');
const saveRoad = document.getElementById('save-road');
function addPin(position) {
  const label = pins.length ? 'Delivery location' : 'Restaurant';
  const pin = L.marker(position, {draggable:true, icon:L.divIcon({className:'endpoint-pin', html:pins.length?'B':'A',iconSize:[28,28]})})
    .addTo(pinMap).bindTooltip(label);
  pins.push(pin);
  feedback.textContent = pins.length === 1 ? 'Now select the delivery location.' : 'Check both pins, then save the route.';
  saveRoad.disabled = pins.length !== 2;
}
function fillRoutePins() {
  if (!pinMap || pins.length || !routeEditor.open) return;
  if (order.route) {
    addPin(order.route[0]); addPin(order.route.at(-1));
    pinMap.fitBounds(order.route);
  }
  else if ((order.pickup || inferredPickup) && (order.destination || oldDestination)) {
    const endpoints=[order.pickup || inferredPickup,order.destination || oldDestination];
    addPin(endpoints[0]); addPin(endpoints[1]); pinMap.fitBounds(endpoints,{padding:[40,40],maxZoom:16});
  }
}
routeEditor.addEventListener('toggle', () => {
  if (!routeEditor.open) return;
  if (pinMap) { pinMap.invalidateSize(); fillRoutePins(); return; }
  pinMap = L.map('pin-map').setView(order.destination || oldDestination || (order.location ? [order.location.latitude,order.location.longitude] : [22,79]),order.location || order.destination || oldDestination ? 15 : 4);
  addChandigarhStreets(pinMap);
  L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png',{maxNativeZoom:18,referrerPolicy:'strict-origin-when-cross-origin',attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · OSM Germany'}).addTo(pinMap);
  fillRoutePins();
  pinMap.on('click', e=>{
    if(pins.length>=2)return;
    addPin(e.latlng);
    if(pins.length===1 && (order.destination || oldDestination)) addPin(order.destination || oldDestination);
  });
});
saveRoad.addEventListener('click', async () => {
  saveRoad.disabled = true;
  feedback.textContent = 'Finding a road route…';
  try {
    const [from,to] = pins.map(pin=>{const p=pin.getLatLng();return p.lat+','+p.lng;});
    const {route} = await mapData('/api/road?'+new URLSearchParams({from,to}));
    await sync('POST',{action:'route',route});
    feedback.textContent = 'Route saved for the customer and courier.';
  } catch(e) {feedback.textContent = 'Could not save the route. '+e.message;}
  finally {saveRoad.disabled=false;}
});

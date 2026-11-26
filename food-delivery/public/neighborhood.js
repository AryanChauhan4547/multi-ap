'use strict';

const startArea = {point:[30.7400652,76.7825889],label:'Sector 17, Chandigarh',precision:'Explore'};
let currentArea = startArea;
let selectedBranch = storage.read('selectedBranch',null);
function matchingBrand(place) {
  return brands.find(brand=>brandKey(brand.name)===brandKey(place.name));
}
function venueImage(place) {
  const match=matchingBrand(place);
  if(match)return match.image;
  const name=(place.kind+' '+place.name).toLowerCase();
  const choices=[[/cafe|coffee|tea house/,'coffee'],[/bakery|cake|patisserie/,'cake'],[/pizza/,'pizza2'],[/burger/,'burger'],[/dessert|sweets|ice cream/,'dessert'],[/chicken/,'chicken'],[/biryani/,'biryani'],[/noodle|chinese/,'noodles'],[/indian|dhaba|kulcha|paratha/,'curry']];
  const hit=choices.find(([pattern])=>pattern.test(name));
  return hit ? '/photos/'+hit[1]+'.jpg' : '';
}
let places = [], shown = 6, placesVersion = 0, searchVersion = 0;
let areaMap, areaPins, markers = new Map(), adjusting = false, placesReady;
const feedback = byId('area-feedback');

async function getJSON(url) {
  const response = await fetch(url, {signal:AbortSignal.timeout(23000)});
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Lookup unavailable. Try again.');
  return result;
}
function resolvedArea(address) {
  if (profile.address === address && profile.area?.point) return Promise.resolve(profile.area);
  return getJSON('/api/address?' + new URLSearchParams({q:address}));
}
function saveArea(area, address, name = profile.name) {
  if (JSON.stringify(profile.area?.point)!==JSON.stringify(area.point)) {
    selectedBranch=null;storage.write('selectedBranch',null);
  }
  profile = {name,address,area};
  storage.write('profile',profile);
  byId('area-query').value = address;
  updateHeader();
  placesReady = loadArea(area);
}
function showMap(visible) {
  byId('area-map-wrap').hidden = !visible;
  byId('map-view').setAttribute('aria-pressed',String(visible));
  byId('list-view').setAttribute('aria-pressed',String(!visible));
  if (!visible) return;
  if (!areaMap) {
    areaMap = L.map('area-map',{scrollWheelZoom:false});
    addChandigarhStreets(areaMap);
    L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png',{maxNativeZoom:18,referrerPolicy:'strict-origin-when-cross-origin',attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(areaMap);
    areaPins = L.layerGroup().addTo(areaMap);
    areaMap.on('click',event=>{
      if (!adjusting) return;
      adjusting = false;
      const {lat,lng} = event.latlng;
      const address = profile.address || currentArea.label;
      saveArea({point:[lat,lng],label:address,precision:'Selected pin'},address);
      byId('pin-hint').textContent='Delivery pin saved.';
    });
  }
  areaMap.invalidateSize();
  drawPins();
}
function drawPins() {
  if (!areaMap || byId('area-map-wrap').hidden) return;
  areaPins.clearLayers(); markers.clear();
  areaMap.setView(currentArea.point,14,{animate:false});
  for (const place of places) {
    const marker=L.circleMarker([place.lat,place.lon],{radius:7,color:'#fff',weight:2,fillColor:'#8c302b',fillOpacity:1}).addTo(areaPins);
    const content=document.createElement('div');
    content.innerHTML='<strong>'+esc(place.name)+'</strong><br>'+esc(place.kind)+' · '+place.km.toFixed(1)+' km';
    const brand=matchingBrand(place);
    if(brand){
      const menuButton=document.createElement('button');
      menuButton.type='button';menuButton.className='popup-menu';menuButton.textContent='Browse sample menu';
      menuButton.onclick=()=>{selectedBranch=place;storage.write('selectedBranch',place);renderMenu(brand);};
      content.appendChild(menuButton);
    }
    marker.bindPopup(content);
    markers.set(place.id,marker);
  }
  L.circleMarker(currentArea.point,{radius:9,color:'#fff',weight:3,fillColor:'#2553ab',fillOpacity:1})
    .addTo(areaPins).bindTooltip(currentArea.precision==='Explore'?'Search area':'Delivery pin',{permanent:true,direction:'top'});
}
function renderPlaces() {
  byId('near-list').innerHTML=places.slice(0,shown).map(p=>
    '<button type="button" class="place-card" data-place="'+esc(p.id)+'"><span class="card-icon">'+(venueImage(p)?'<img alt="" src="'+esc(venueImage(p))+'">':icon(categoryIcon(p.kind+' '+p.name)))+'</span><span><strong>'+esc(p.name)+'</strong><small>'+esc(p.kind)+' · '+p.km.toFixed(1)+' km</small></span><b aria-hidden="true">↗</b></button>'
  ).join('')||'<p>No mapped restaurants within 5 km. Try another area.</p>';
  byId('more-places').hidden=places.length<=shown;
}
async function loadArea(area) {
  const version=++placesVersion;
  const cityName = area.label.split(',').map(part=>part.trim()).find(part=>part.toLowerCase()==='chandigarh');
  byId('chains-title').textContent='Top restaurant chains'+(cityName?' in '+cityName:'');
  byId('restaurants-title').textContent='Restaurants with online food delivery'+(cityName?' in '+cityName:'');
  currentArea=area; places=[]; shown=6; adjusting=false;
  byId('near-sub').textContent=(area.precision==='Explore'?'Exploring ':area.precision+' · ')+area.label+' · Within 5 km';
  byId('near-list').textContent='Finding nearby restaurants…';
  byId('more-places').hidden=true;
  byId('pin-hint').textContent=area.precision==='Area centre'?'Select your entrance for a precise drop-off.':'';
  drawPins();
  try {
    const result=await getJSON('/api/places?'+new URLSearchParams({lat:area.point[0],lon:area.point[1]}));
    if (version!==placesVersion) return;
    places=result; renderPlaces(); drawPins(); if(brands.length) renderBrands();
  } catch {
    if (version===placesVersion) byId('near-list').innerHTML='<p>Restaurant lookup is unavailable. <button class="outline-button" id="retry-places">Retry</button></p>';
  }
}
function viewArea() {
  showMap(true);
  byId('nearby').scrollIntoView({block:'start'});
}
byId('area-search').addEventListener('submit',async event=>{
  event.preventDefault();
  const version=++searchVersion, address=byId('area-query').value.trim();
  if (!address) return;
  feedback.textContent='Finding your address…';
  try {
    const area=await resolvedArea(address);
    if(version!==searchVersion)return;
    saveArea(area,address); feedback.textContent=''; viewArea();
  } catch(e) { if(version===searchVersion)feedback.textContent=e.message; }
});
byId('locate-me').addEventListener('click',()=>{
  const version=++searchVersion;
  if (!navigator.geolocation) {feedback.textContent='Enter an address to search this area.';return;}
  feedback.textContent='Locating your device…';
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if(version!==searchVersion)return;
    const label='Current location ('+coords.latitude.toFixed(4)+', '+coords.longitude.toFixed(4)+')';
    saveArea({point:[coords.latitude,coords.longitude],label,precision:'Device GPS'},label);
    feedback.textContent='';viewArea();
  },()=>{if(version===searchVersion)feedback.textContent='Could not access your location. Enter your address above.';},{enableHighAccuracy:true,timeout:12000});
});
byId('list-view').onclick=()=>showMap(false);
byId('map-view').onclick=()=>showMap(true);
byId('adjust-pin').onclick=()=>{
  adjusting=!adjusting;
  byId('pin-hint').textContent=adjusting?'Tap the map at your delivery entrance.':'';
};
byId('more-places').onclick=()=>{shown+=6;renderPlaces();};
byId('near-list').onclick=event=>{
  if(event.target.id==='retry-places'){placesReady=loadArea(currentArea);return;}
  const button=event.target.closest('[data-place]');
  if(!button)return;
  showMap(true);
  const marker=markers.get(button.dataset.place);
  if(marker){areaMap.setView(marker.getLatLng(),16);marker.openPopup();}
  byId('area-map-wrap').scrollIntoView({block:'center'});
};
function brandKey(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/pizza$/,'');
}
async function nearestPickup(items) {
  await placesReady;
  const names=new Set(items.map(item=>brandKey(menu.get(item.id).brand)));
  if(names.size!==1)return null;
  if(selectedBranch && names.has(brandKey(selectedBranch.name)) && places.some(p=>p.id===selectedBranch.id))
    return [selectedBranch.lat,selectedBranch.lon];
  const place=places.find(p=>names.has(brandKey(p.name)));
  return place ? [place.lat,place.lon] : null;
}
async function startNeighborhood() {
  if(profile.address){
    byId('area-query').value=profile.address;
    try {const area=await resolvedArea(profile.address);if(!searchVersion)saveArea(area,profile.address);return;}
    catch {feedback.textContent='Enter your city and sector to locate your saved address.';}
  }
  if(!searchVersion)placesReady=loadArea(startArea);
}
void startNeighborhood();

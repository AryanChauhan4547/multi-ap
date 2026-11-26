/* global L */
// A local street layer keeps Chandigarh legible while online map tiles load.
let streetExtract;
function addChandigarhStreets(map) {
  const coverage = L.latLngBounds([30.665,76.695],[30.795,76.855]);
  let started=false, active=true;
  async function load() {
    if(started || map.getZoom()<11 || !map.getBounds().intersects(coverage)) return;
    started=true;
    try {
      streetExtract ??= fetch('/chandigarh-streets.json').then(response=>{
        if(!response.ok)throw Error('Street data unavailable');
        return response.json();
      }).catch(error=>{streetExtract=null;throw error;});
      const data=await streetExtract;
      if(!active)return;
      const pane=map.createPane('chandigarhStreets');
      pane.setAttribute('aria-hidden','true');
      pane.style.zIndex='190';
      pane.style.pointerEvents='none';
      const renderer=L.canvas({pane:'chandigarhStreets',padding:0.25});
      for(const [type,points] of data.streets){
        const major=['primary','tertiary','trunk','secondary'].includes(type);
        L.polyline(points,{renderer,interactive:false,color:major?'#ccae81':'#b8c1b5',weight:major?3:1.5,opacity:1}).addTo(map);
      }
      for(const [name,pos] of Object.entries(data.sectors)){
        L.marker(pos,{pane:'chandigarhStreets',interactive:false,keyboard:false,
          icon:L.divIcon({className:'local-sector-name',iconSize:[76,18],html:name})}).addTo(map);
      }
      map.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
    } catch {started=false;}
  }
  map.on('moveend zoomend',load);
  map.on('unload',()=>{active=false;map.off('moveend zoomend',load);});
  map.whenReady(load);
}

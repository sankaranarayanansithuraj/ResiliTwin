import { Marker, type Map as MapView, type GeoJSONSource } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import type { NetworkResponse, SimulationResponse } from '../../types/contracts'

const labels: [string,number,number,number][] = [
  ['Bellandur Lake',77.672,12.9371,11],
  ['Iblur',77.6633,12.9225,13],
  ['Green Glen Layout',77.6702,12.9269,15],
  ['Ambalipura',77.6672,12.9173,13],
  ['Bellanduru',77.677,12.9292,13],
  ['Yemaluru',77.6815,12.9463,12],
  ['Devarabeesanahalli',77.6895,12.9269,13],
  ['Kaikondrahalli',77.6775,12.9138,13],
  ['Iblur Lake',77.6674,12.9224,15],
  ['Saul Kere',77.6805,12.9182,13],
  ['Sarjapura Road',77.671,12.9179,15],
  ['Outer Ring Road',77.6735,12.9246,15],
]

export function installContext(map: MapView) {
  const data: FeatureCollection = {type:'FeatureCollection', features:[]}
  map.addSource('context',{type:'geojson', data})
  for (const [kind,color] of Object.entries({green:'#d7e9ce',buildings:'#dedfd9',water:'#add6ea'})) {
    map.addLayer({id:kind,type:'fill',source:'context',filter:['==',['get','kind'],kind],
      paint:{'fill-color':color}})
  }
  for(const kind of ['streets','major']){
    const major=kind==='major'
    map.addLayer({id:kind,type:'line',source:'context',filter:['==',['get','kind'],kind],
      paint:{'line-color':major?'#f7dca2':'#ffffff',
        'line-width':['interpolate',['linear'],['zoom'],12,major?2:1,16,major?12:5]}})
  }
  map.addSource('utilities',{type:'geojson',data})
  map.addLayer({id:'areas',source:'utilities',type:'fill',filter:['==',['geometry-type'],'Polygon'],
    paint:{'fill-color':'#287fd3','fill-opacity':['get','opacity']}})
  map.addLayer({id:'links',source:'utilities',type:'line',filter:['==',['geometry-type'],'LineString'],
    paint:{'line-color':'#564770','line-dasharray':[4,3],'line-width':2}})
  map.addLayer({id:'grids',source:'utilities',type:'circle',filter:['==',['geometry-type'],'Point'],
    paint:{'circle-color':['get','color'],'circle-radius':8,'circle-stroke-color':'white','circle-stroke-width':2}})
}

export function loadContext(map: MapView, signal:AbortSignal) {
  const markers=labels.map(([name,x,y,min])=>{
    const element=document.createElement('div')
    element.textContent=name
    element.style.cssText='pointer-events:none;font:600 12px Inter,sans-serif;color:#59635c;text-shadow:0 0 3px white,0 0 5px white,0 0 6px white'
    if(/Lake|Kere/.test(name))element.style.color='#27688b'
    return {marker:new Marker({element}).setLngLat([x,y]).addTo(map),min}
  })
  function update(){
    for(const {marker,min} of markers)marker.getElement().hidden=map.getZoom()<min
  }
  update()
  map.on('zoom',update)
  const source=map.getSource('context') as GeoJSONSource
  void (async()=>{
    const response=await fetch('/bellandur.geojson.gz',{signal})
    if(!response.ok || !response.body)throw Error('Missing local context')
    const data=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json()
    if(!signal.aborted)source.setData(data)
  })().catch(err=>{if(!signal.aborted)console.warn('Basemap unavailable',err)})
  return ()=>{
    markers.forEach(({marker})=>marker.remove())
    if(map.getSource('context')){
      map.off('zoom',update)
      source.setData({type:'FeatureCollection',features:[]})
    }
  }
}

export function utilities(network:NetworkResponse|null,result:SimulationResponse|null):FeatureCollection{
  const features:FeatureCollection['features']=[]
  const flood=result?.input_snapshot.flood_severity??0
  for(const asset of network?.assets??[]){
    if(!asset.center)continue
    if(asset.kind==='supply'){
      const color=result?.failed_assets.includes(asset.id)?'#c13f3f':'#564770'
      features.push({type:'Feature',properties:{color},geometry:{type:'Point',coordinates:asset.center}})
      continue
    }
    for(const id of asset.upstream_ids){
      const grid=network?.assets.find(a=>a.id===id)
      if(grid?.center)features.push({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:[grid.center,asset.center]}})
    }
    if(!flood)continue
    const [x,y]=asset.center
    const ring=Array.from({length:64},(_,i)=>[x+400*Math.cos(i*Math.PI/32)/108500,y+400*Math.sin(i*Math.PI/32)/110600])
    ring.push(ring[0])
    features.push({type:'Feature',properties:{opacity:0.2*flood},geometry:{type:'Polygon',coordinates:[ring]}})
  }
  return {type:'FeatureCollection',features}
}

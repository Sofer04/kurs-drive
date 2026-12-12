import L from 'leaflet'
import {VectorTile} from '@mapbox/vector-tile'
import {PbfReader} from 'pbf'
const cache=new Map()
async function read(url){
 const r=await fetch(url)
 if(!r.ok)throw Error('map '+r.status)
 return new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer())))
}
const roads={motorway:12,trunk:11,primary:9,secondary:7,tertiary:5,minor:3.6,service:2,path:1,track:1}
function paint(ctx,tile,z,scale,x,y){
 const size=512*scale
 ctx.fillStyle='#f1f0eb';ctx.fillRect(0,0,512,512)
 ctx.translate(-x,-y)
 function each(name,callback){
 const l=tile.layers[name]
 if(!l)return
 for(let i=0;i<l.length;i++){
 const f=l.feature(i),a=size/f.extent,b=f.bbox()
 if(b[0]*a>x+512||b[1]*a>y+512||b[2]*a<x||b[3]*a<y)continue
 callback(f.properties,f,a)
 }}
 function shape(f,a){
 const path=new Path2D()
 for(const line of f.loadGeometry()){
 path.moveTo(line[0].x*a,line[0].y*a)
 for(let j=1;j<line.length;j++)path.lineTo(line[j].x*a,line[j].y*a)
 }
 return path
 }
 function fill(name,colors){
 each(name,(p,f,a)=>{const c=colors[p.class]||colors.all;if(c){ctx.fillStyle=c;ctx.fill(shape(f,a),'evenodd')}})}
 fill('landuse',{industrial:'#e6e5e3',commercial:'#efebe7',hospital:'#fbe6e5',school:'#efe8df',cemetery:'#d2e7c4',pitch:'#bee3a4',stadium:'#d3ebc4'})
 fill('landcover',{wood:'#b1e49b',grass:'#c4edac',farmland:'#e0ecbd',sand:'#fff0c8',wetland:'#ceedcf'})
 if(z>=14)fill('building',{all:z>15?'#dcdad4':'#e6e4de'})
 fill('water',{all:'#94d5ff'})
 ctx.lineJoin=ctx.lineCap='round'
 const ways=[]
 each('transportation',(p,f,a)=>{
 const k=p.class,w=roads[k]
 if(!w||z<15&&w<3||z<13&&w<5||z<12&&w<7||z<16&&w===1)return
 ways.push({line:shape(f,a),w:w*Math.min(2.8,Math.pow(1.34,z-14))*(p.ramp?.68:1),rank:w,bridge:p.brunnel==='bridge',tunnel:p.brunnel==='tunnel'})
 })
 ways.sort((a,b)=>a.rank-b.rank)
 for(const bridge of [false,true])for(const casing of [true,false])for(const road of ways){
 if(road.bridge!==bridge)continue
 const {line,w,rank,tunnel}=road
 ctx.lineWidth=w+(casing?1.6:0)
 ctx.strokeStyle=casing?(rank>=9?'#edbd5b':'#dfddd6'):rank>=9?'#ffda78':rank>=7?'#ffecb4':'white'
 ctx.globalAlpha=tunnel?.52:1;ctx.stroke(line)
 }
 ctx.globalAlpha=1
 const used=[]
 function label(name,u,v,angle,font,color){
 if(!name||u<x||v<y||u>x+512||v>y+512)return
 ctx.font=font+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
 const w=ctx.measureText(name).width/2+3
 const dx=Math.abs(w*Math.cos(angle))+7,dy=Math.abs(w*Math.sin(angle))+8
 if(u-dx<x||u+dx>x+512||v-dy<y||v+dy>y+512||used.some(([i,j,r,h,t])=>Math.abs(i-u)<dx+r+6&&Math.abs(j-v)<dy+h+6||t===name&&Math.hypot(i-u,j-v)<270))return
 used.push([u,v,dx,dy,name])
 ctx.save();ctx.translate(u,v);ctx.rotate(angle);ctx.lineWidth=3.5;ctx.strokeStyle='#fffffff2';ctx.strokeText(name,0,0);ctx.fillStyle=color;ctx.fillText(name,0,0);ctx.restore()
 }
 each('place',(p,f,a)=>{
 if(z>15||z>=12&&p.class==='city'||z<12&&p.class==='suburb')return
 const b=f.loadGeometry()[0][0];label(p['name:ru']||p.name,b.x*a,b.y*a,0,z>=12?16:19,'#777781')
 })
 each('transportation_name',(p,f,a)=>{
 if(!p.name||!(p.class in roads)||roads[p.class]<3.5)return
 const name=p.name.replace('улица ','ул. ').replace('набережная','наб.').replace('проспект','пр-т').replace('переулок','пер.')
 for(const line of f.loadGeometry()){
 let start=line[0]
 for(const end of line){
 const dx=(end.x-start.x)*a,dy=(end.y-start.y)*a
 if(Math.hypot(dx,dy)<Math.min(140,5*name.length+25))continue
 label(name,(start.x+end.x)*a/2,(start.y+end.y)*a/2,Math.atan(dy/(dx||.001)),z>=15?14:12,'#62616a')
 start=end
 }
 }
 })
 each('poi',(p,f,a)=>{
 if(!p.name||!(p.subclass==='subway'||p.class==='railway'||(z>=16&&['hospital','fuel','park','parking'].includes(p.class))))return
 const b=f.loadGeometry()[0][0];label(p.name,b.x*a,b.y*a,0,13,'#586b9b')
 })
}
export function atlas(map,toast){
 const source=fetch('https://tiles.openfreemap.org/planet').then(r=>r.json()).then(j=>j.tiles[0]).catch(()=>null)
 const layer=L.gridLayer({tileSize:512,keepBuffer:1,updateWhenIdle:true,className:'base',attribution:'© OpenFreeMap · OpenMapTiles · <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})
 let alerted=false
 layer.createTile=function({x,y,z},done){
 const el=document.createElement('canvas'),d=Math.min(devicePixelRatio,2)
 el.width=el.height=512*d
 const ctx=el.getContext('2d');ctx.scale(d,d)
 const scale=2**Math.max(0,z-15)
 source.then(async template=>{
 if(!template)throw Error()
 const url=template.replace('{z}',Math.min(z-1,14)).replace('{x}',Math.floor(x/scale)).replace('{y}',Math.floor(y/scale))
 if(!cache.has(url))cache.set(url,read(url).catch(e=>{cache.delete(url);throw e}))
 if(cache.size>32)cache.delete(cache.keys().next().value)
 const tile=await cache.get(url)
 paint(ctx,tile,z,scale,x%scale*512,y%scale*512)
 done(null,el)
 }).catch(e=>{
 if(!alerted){alerted=true;toast('Векторная карта недоступна. Включена резервная карта OSM.');layer.remove();L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{className:'base',attribution:'© OpenStreetMap'}).addTo(map)}
 done(e,el)
 })
 return el
 }
 layer.addTo(map)
 return layer
}

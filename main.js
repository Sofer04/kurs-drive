import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import '@fontsource/manrope/latin-800.css'
import '@fontsource/manrope/cyrillic-800.css'
import '@fontsource/manrope/cyrillic-600.css'
import '@fontsource/manrope/latin-600.css'
import './style.css'
import example from './example.json'
import signals from './signals.json'
import {createElement,Volume2,VolumeX,Settings2,ArrowDownUp,Layers,TrafficCone,Plus,Minus,LocateFixed,Navigation,SkipBack,SkipForward,Play,Pause,X,List,Route,MapPin,Check,Music,MapPinned,Sun,Moon,TrafficCone as Traffic,Flag,ArrowUp,ArrowLeft,ArrowRight} from 'lucide'
const $=id=>document.getElementById(id),dialog=document.querySelector('dialog'),main=document.querySelector('main')
const icon=(i,size=21)=>createElement(i,{width:size,height:size,'stroke-width':2.2}).outerHTML
for(const [id,i] of Object.entries({sound:Volume2,options:Settings2,swap:ArrowDownUp,layers:Layers,traffic:TrafficCone,plus:Plus,minus:Minus,center:Route,gps:LocateFixed,prev:SkipBack,next:SkipForward,toggle:Play,close:X}))$(id).innerHTML=icon(i)
let timer
function toast(s){clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=s;timer=setTimeout(()=>$('toast').hidden=true,4200)}
function modal(title){dialog.querySelector('b').textContent=title;main.replaceChildren();if(!dialog.open)dialog.showModal()}
$('close').onclick=()=>dialog.close()
function item(parent,i,title,sub,fn){
 const b=document.createElement('button');b.className='item';b.innerHTML=icon(i)+'<span></span>';b.lastChild.textContent=title
 if(sub){const s=document.createElement('small');s.textContent=sub;b.lastChild.append(s)}
 b.onclick=fn;parent.append(b)
}
async function api(url,opts){const r=await fetch(url,opts);if(!r.ok)throw Error();return r.json()}
const map=L.map('map',{zoomSnap:0.25,zoomControl:false,attributionControl:true,maxZoom:19,minZoom:3})
map.attributionControl.setPrefix(false)
import {atlas} from './atlas.js'
const nativeMap=!!window.Kurs?.yandex?.()
let useYandex=nativeMap,jams=true,reserve,frame=0

function showBase(){
 const show=useYandex
 if(show&&reserve&&map.hasLayer(reserve))map.removeLayer(reserve)
 if(!show&&reserve&&!map.hasLayer(reserve))reserve.addTo(map)
 document.body.classList.toggle('yandex',show)
 $('traffic').classList.toggle('active',show&&jams)
 $('traffic').title=show&&jams?'Выключить пробки':'Пробки'
}
function syncMap(){
 if(!useYandex||frame)return
 frame=requestAnimationFrame(()=>{
 frame=0
 const p=map.getCenter()
 window.Kurs.move(p.lat,p.lng,map.getZoom(),devicePixelRatio)
 })
}
function layers(){
 showBase()
 if(nativeMap)window.Kurs.layers(useYandex,jams,document.body.classList.contains('night'))
 if(!useYandex&&!reserve)reserve=atlas(map,toast)
 if(map._loaded)syncMap()
}
layers()
map.on('move zoom resize',syncMap)
const ll=([x,y])=>L.latLng(y,x),xy=p=>[p.lng,p.lat],small=()=>innerWidth<innerHeight
const lines=L.layerGroup().addTo(map),lights=L.layerGroup().addTo(map)
let points=[{name:'Москва-Сити',c:[37.5395,55.749]},{name:'Парк Горького',c:[37.6014,55.731]}],routes=[],chosen=0,path=[],steps=[],remaining=[],version=0,watch=null,voice=true,marker,follow=true
const fields=[$('from'),$('to')]
function fit(){
 if(!path.length)return
 map.invalidateSize({pan:false})
 const b=small()?[[36,140],[75,$('panel').offsetHeight+52]]:[[$("panel").offsetWidth+55,70],[95,65]]
 map.fitBounds(L.latLngBounds(path),{paddingTopLeft:b[0],paddingBottomRight:b[1],maxZoom:17,animate:false})
}
$('plus').onclick=()=>map.zoomIn();$('minus').onclick=()=>map.zoomOut()
$('center').onclick=()=>{follow=false;fit()}
map.on('dragstart',()=>follow=false)
function pin(p,end){L.marker(p,{icon:L.divIcon({className:'',iconSize:[36,36],iconAnchor:[18,42],html:'<div class="pin '+(end?'finish':'')+'"><span>'+(end?'Б':'А')+'</span></div>'}),zIndexOffset:1000}).addTo(lines)}
const dist=m=>m<1000?Math.round(m)+' м':(m/1000).toFixed(1).replace('.',',')+' км'
function duration(s){const m=Math.max(1,Math.round(s/60));return (m>=60?Math.floor(m/60)+' ч ':'')+m%60+' мин'}
function stats(s,m){return '<div class="stats">'+[[duration(s),'В пути'],[dist(m),'Расстояние'],[new Date(Date.now()+s*1000).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'}),'Прибытие']].map(([v,k])=>'<div><b>'+v+'</b><small>'+k+'</small></div>').join('')+'</div>'}
function directions(step){
 if(step.text)return step.text
 const {type,modifier:m='',exit}=step.maneuver
 const action=type==='arrive'?'Вы на месте':type==='depart'?'Начните движение':type.includes('roundabout')||type==='rotary'?'На круге '+(exit?'съезд № '+exit:'продолжайте движение'):m==='uturn'?'Развернитесь':m.includes('left')?(m.includes('slight')?'Держитесь левее':'Поверните налево'):m.includes('right')?(m.includes('slight')?'Держитесь правее':'Поверните направо'):'Прямо'
 return action+(step.name&&type!=='arrive'?' · '+step.name:'')
}
function showSteps(){
 modal('Манёвры')
 for(const step of steps)item(main,step.maneuver.type==='arrive'?Flag:step.maneuver.modifier?.includes('left')?ArrowLeft:step.maneuver.modifier?.includes('right')?ArrowRight:ArrowUp,directions(step),step.distance?dist(step.distance):'',()=>{dialog.close();follow=false;map.setView(ll(step.maneuver.location),17)})
}
function draw(index=0){
 chosen=index;lines.clearLayers()
 const r=routes[index];path=r.geometry.coordinates.map(ll);steps=r.legs?.flatMap(l=>l.steps)||[]
 remaining=Array(path.length).fill(0);for(let j=path.length-2;j>=0;j--)remaining[j]=remaining[j+1]+path[j].distanceTo(path[j+1])
 let k=0
 for(const step of steps){step.at=remaining[k]??0;k+=step.geometry.coordinates.length-1}
 if(r.instructions){
 const last=path.length-1
 const atStart=r.instructions[r.instructions.length-1]?.action!=='FINISH'
 const add=(j,type,a={})=>steps.push({at:remaining[j],text:a.text,name:a.name,maneuver:{type,location:r.geometry.coordinates[j],modifier:(a.action||'').toLowerCase().replace(/^uturn.*/,'uturn')}})
 add(0,'depart')
 for(const a of r.instructions){
 const j=atStart?a.start:a.end
 if(j>0&&j<last&&a.action!=='FINISH')add(j,'turn',a)
 }
 add(last,'arrive')
 for(let i=1;i<steps.length;i++)steps[i-1].distance=steps[i-1].at-steps[i].at
 }
 routes.forEach((v,i)=>{if(i!==index)L.polyline(v.geometry.coordinates.map(ll),{color:'#8792ab',weight:7}).addTo(lines).on('click',()=>{if(watch===null)draw(i)})})
 for(const [color,weight] of [['white',12],['#1743cd',9],['#3675ff',6]])L.polyline(path,{color,weight,opacity:1,interactive:false}).addTo(lines)
 pin(path[0],false);pin(path[path.length-1],true)
 renderLights()
 if(watch!==null)return
 $('fields').hidden=false
 $('summary').innerHTML=(routes.length>1?routes.map((v,i)=>'<button class="alt '+(i===index?'active':'')+'">'+duration(v.duration)+'</button>').join(''):'')+stats(r.duration,r.distance)+'<div class="row"><button id="go" class="primary">'+icon(Navigation)+'Поехали</button><button id="steps" class="secondary" title="Манёвры">'+icon(List)+'</button></div>'
 document.querySelectorAll('.alt').forEach((el,i)=>el.onclick=()=>draw(i))
 $('steps').onclick=showSteps;$('go').onclick=start
 const source=document.createElement('button');source.className='source'
 source.textContent=r.instructions?'Яндекс · с учётом пробок ↻':r===example.routes[0]?'Пример · обновить маршрут ↻':'OSRM · без пробок ↻'
 source.onclick=build;$('summary').append(source);fit()
}
const queries=new Map()
window.routeAnswer=(id,data)=>{queries.get(id)?.(data);queries.delete(id)}
function yandexRoutes(id){
 return new Promise(resolve=>{
 queries.set(id,resolve)
 setTimeout(()=>window.routeAnswer(id,null),12500)
 window.Kurs.route(id,...points[0].c,...points[1].c)
 })
}
function sync(){fields.forEach((f,i)=>f.value=points[i].name);$('results').hidden=true}
async function build(){
 const v=++version;sync()
 if(watch===null){lines.clearLayers();path=[];$('summary').innerHTML='<p>Строим маршрут…</p>'}
 try{
 const ya=useYandex?await yandexRoutes(v):null
 if(v!==version)return
 if(!ya?.length&&useYandex)toast('Маршруты Яндекса недоступны. Расчёт без пробок.')
 const data=ya?.length?{routes:ya}:await api('/route?a='+points[0].c+'&b='+points[1].c)
 if(v!==version)return
 if(!data.routes?.length)throw Error()
 if(data.waypoints?.[1]?.distance>100)toast('До выбранного места от конца маршрута по прямой '+dist(data.waypoints[1].distance))
 routes=data.routes;draw()
 }catch{if(v!==version)return
 if(watch!==null){toast('Не удалось перестроить маршрут');return}
 $('summary').innerHTML='<p>Маршрут недоступен. Проверьте адреса и подключение.</p><button class="item">Повторить</button>';$('summary').lastChild.onclick=build}
}
function select(i,p){points[i]=p;map.closePopup();build()}
$('swap').onclick=()=>{points.reverse();build()}
let pending=null
function position(fn){
 pending=fn;toast('Определяем местоположение…');window.Kurs?.locate(true)
}
window.noGps=()=>{pending=null;if(watch!==null)stop();else window.Kurs?.locate(false);toast('Включите GPS и разрешите точное местоположение')}
window.fix=(longitude,latitude,accuracy,speed,bearing)=>{
 if(pending){const cb=pending;pending=null;cb([longitude,latitude]);if(watch===null)window.Kurs?.locate(false)}
 if(watch!==null){$('speed').textContent=Math.round(speed*3.6);update({coords:{longitude,latitude,accuracy,bearing}})}
}
let editing=1,searchId=0
const results=$('results')
fields.forEach((field,i)=>{
 field.onfocus=()=>{editing=i;field.select();results.hidden=false;results.replaceChildren();item(results,LocateFixed,'Моё местоположение','',()=>position(c=>select(i,{name:'Моя позиция',c})));item(results,MapPin,'Указать на карте','Нажмите на нужное место',()=>{sync();toast('Выберите точку на карте')})}
 field.onkeydown=async e=>{
 if(e.key==='Escape'){sync();field.blur();return}
 if(e.key!=='Enter')return
 const q=field.value.trim(),id=++searchId
 if(!q)return
 results.hidden=false;results.textContent='Ищем…'
 try{
 field.blur()
 if(useYandex){
 const places=await new Promise(resolve=>{
 const c=map.getCenter()
 queries.set(-id,resolve)
 setTimeout(()=>window.routeAnswer(-id,null),9000)
 window.Kurs.search(-id,q,c.lat,c.lng)
 })
 if(id!==searchId||field.value.trim()!==q)return
 if(places?.length){
 results.replaceChildren()
 for(const p of places)item(results,MapPin,p.name,p.description||'Яндекс Карты',()=>select(i,p))
 return
 }
 }
 const data=await api('/search?q='+encodeURIComponent(q))
 if(id!==searchId||field.value.trim()!==q)return
 results.replaceChildren()
 for(const f of data.features){
 const p=f.properties,name=p.name||[p.street,p.housenumber].filter(Boolean).join(' ')||p.city||p.country||'Точка'
 item(results,MapPin,name,[p.city,p.district,p.country].filter(Boolean).join(', '),()=>select(i,{name,c:f.geometry.coordinates}))
 }
 if(!results.children.length)results.textContent='Ничего не найдено. Уточните адрес.'
 }catch{results.textContent='Поиск недоступен. Выберите точку на карте.'}
 }
 field.oninput=()=>{results.replaceChildren();item(results,MapPin,'Найти адрес','Или нажмите Enter',()=>field.onkeydown({key:'Enter'}))}
})
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#fields,#results'))sync()})
map.on('click',({latlng:p})=>{
 if(watch!==null)return
 const box=document.createElement('div')
 for(const i of [editing,1-editing])item(box,i?Flag:MapPin,i?'Сюда':'Отсюда','',()=>select(i,{name:p.lat.toFixed(5)+', '+p.lng.toFixed(5),c:xy(p)}))
 L.popup().setLatLng(p).setContent(box).openOn(map)
})
let lastReroute=0,lastSpoken='',misses=0
function say(text){if(voice)window.Kurs?.speak(text)}
$('sound').onclick=()=>{voice=!voice;$('sound').innerHTML=icon(voice?Volume2:VolumeX);window.Kurs?.speak('');toast(voice?'Голосовые подсказки включены':'Звук выключен')}
function locate(p){
 if(!marker)marker=L.marker(p,{zIndexOffset:2000,interactive:false,icon:L.divIcon({className:'car',iconSize:[48,48],html:'<svg viewBox="0 0 48 48"><path d="M24 3L43 44 24 35 5 44Z" fill="#ffca22" stroke="white" stroke-width="4" stroke-linejoin="round"/></svg>'})}).addTo(map)
 marker.setLatLng(p)
 const center=map.project(p,17).subtract([Math.round($('panel').offsetWidth*.45),0])
 map.setView(map.unproject(center,17),17,{animate:false})
}
$('gps').onclick=()=>position(c=>{follow=true;locate(ll(c))})
function stop(){
 if(marker){marker.remove();marker=null}
 window.Kurs?.locate(false);$('speed').hidden=true;watch=null;version++;window.Kurs?.speak('');draw(chosen)
}
function start(){
 $('speed').hidden=false
 toast('Определяем ваше местоположение…');follow=true;lastReroute=0;misses=0;lastSpoken=''
 map.closePopup();$('fields').hidden=true
 $('summary').innerHTML='<div class="turn">Ожидаем GPS…</div><div id="progress"></div><div class="row"><button id="stop" class="primary">Завершить</button><button id="list" class="secondary">'+icon(List)+'</button></div>'
 $('stop').onclick=stop;$('list').onclick=showSteps
 watch=1;window.Kurs?.locate(true)
}
function update({coords}){
 if(watch===null)return
 const p=L.latLng(coords.latitude,coords.longitude),turn=document.querySelector('.turn')
 if(follow)locate(p);else marker?.setLatLng(p)
 if(marker?.getElement())marker.getElement().firstChild.style.transform='rotate('+coords.bearing+'deg)'
 $('toast').hidden=true
 if(coords.accuracy>90){turn.textContent='Низкая точность GPS';return}
 let nearest=Infinity,left=0
 const scale=Math.cos(p.lat*Math.PI/180)
 for(let j=1;j<path.length;j++){
 const a=path[j-1],b=path[j],dx=(b.lng-a.lng)*scale,dy=b.lat-a.lat
 const t=Math.max(0,Math.min(1,((p.lng-a.lng)*scale*dx+(p.lat-a.lat)*dy)/(dx*dx+dy*dy||1)))
 const d=p.distanceTo([a.lat+t*dy,a.lng+t*(b.lng-a.lng)])
 if(d<nearest){nearest=d;left=remaining[j]+(1-t)*(remaining[j-1]-remaining[j])}
 }
 if(nearest>Math.max(55,coords.accuracy*1.5)){
 turn.textContent='Вне маршрута'
 if((++misses>=2||nearest>60)&&Date.now()-lastReroute>15000){lastReroute=Date.now();points[0]={name:'Моя позиция',c:xy(p)};turn.textContent='Перестраиваем…';build().then(()=>{if(watch!==null)update({coords})})}
 return
 }
 misses=0
 if(left<25&&p.distanceTo(path[path.length-1])<35){stop();say('Вы на месте');toast('Вы на месте');return}
 const next=steps.slice(1).find(s=>s.at<left-10)||steps[steps.length-1],d=left-next.at
 const msg='Через '+dist(d)+' · '+(next.maneuver.type==='arrive'?'конец маршрута':directions(next))
 turn.textContent=msg
 const r=routes[chosen];$('progress').innerHTML=stats(r.duration*left/(remaining[0]||1),left)
 const tag=next.at+'-'+(d<70?1:d<350?2:3)
 if(tag!==lastSpoken){lastSpoken=tag;say(msg.replace(' км ',' километров ').replace(' м ',' метров '))}
}
let enabled=true,extra=[],lightTimeout,boxLoaded
const localBox=L.latLngBounds([55.71,37.51],[55.80,37.69])
function renderLights(){
 lights.clearLayers();clearTimeout(lightTimeout)
 if(!map._loaded||!enabled||map.getZoom()<12)return
 const area=map.getBounds(),seen=[],ids=new Set()
 const nativeLights=routes[chosen]?.lights?.map((j,id)=>({id,lat:path[j]?.lat,lon:path[j]?.lng})).filter(n=>n.lat!=null)
 for(const n of nativeLights?.length?nativeLights:[...signals.elements,...extra]){
 if(ids.has(n.id)||!area.contains([n.lat,n.lon]))continue
 ids.add(n.id)
 if(map.getZoom()<15&&path.length&&!path.some(p=>Math.abs(p.lat-n.lat)<.0008&&Math.abs(p.lng-n.lon)<.0014))continue
 const pt=map.latLngToLayerPoint([n.lat,n.lon])
 if(seen.some(a=>a.distanceTo(pt)<(map.getZoom()<14?160:map.getZoom()<16?100:38)))continue
 seen.push(pt)
 L.marker([n.lat,n.lon],{interactive:false,icon:L.divIcon({className:'',iconSize:[13,26],html:'<div class="light"><i></i><i></i><i></i></div>'})}).addTo(lights)
 }
 if(!nativeLights?.length&&!localBox.contains(area)&&!boxLoaded?.contains(area)&&map.getZoom()>=13&&!(map.getZoom()<15&&path.length&&localBox.contains(L.latLngBounds(path)))){
 lightTimeout=setTimeout(async()=>{
 const b=area.pad(.1)
 if(b.getNorth()-b.getSouth()>.16||b.getEast()-b.getWest()>.32)return
 try{extra=(await api('/lights?box='+[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(v=>v.toFixed(5)))).elements;boxLoaded=b;renderLights()}catch{toast('Не удалось обновить светофоры за пределами центра Москвы')}
 },1300)
 }
}
map.on('moveend',renderLights)
function settings(){
 modal('Карта и маршрут')
 if(window.Kurs?.configureMapKit)item(main,MapPinned,'Ключ Яндекс MapKit',nativeMap?'Заменить или удалить ключ':'Подключить Яндекс Карты и пробки',()=>{dialog.close();window.Kurs.configureMapKit()})
 if(nativeMap)item(main,Layers,useYandex?'Яндекс Карты':'OpenStreetMap',useYandex?'Оставить только резервную карту':'Включить карту Яндекса',()=>{useYandex=!useYandex;layers();settings()})
 item(main,enabled?Check:Traffic,'Светофоры '+(enabled?'включены':'выключены'),'Данные Яндекса или OpenStreetMap. Цвет сигнала не транслируется. При отдалении видна только часть значков.',()=>{enabled=!enabled;renderLights();settings()})
 item(main,Moon,'Ночной режим',document.body.classList.contains('night')?'Включён':'Выключен',()=>{document.body.classList.toggle('night');layers();settings()})
 item(main,Music,'Яндекс Музыка','Управление на магнитоле',musicMenu)
 item(main,Traffic,'Дорожная обстановка',routes[chosen]?.instructions?'Пробки на момент расчёта':'Время рассчитано без пробок',()=>{dialog.close();$('traffic').click()})
 const info=document.createElement('small');info.textContent='Маршруты и адреса — Яндекс. Резервные сервисы — OSRM и Photon. Для расчёта координаты передаются внешним сервисам. Расчёт времени приблизительный. Соблюдайте дорожные знаки.';main.append(info)
}
$('layers').onclick=$('options').onclick=settings
$('traffic').onclick=()=>{
 if(useYandex){jams=!jams;layers();toast(jams?'Пробки Яндекса на карте':'Слой пробок выключен');return}
 modal('Пробки')
 const {lat,lng}=map.getCenter()
 main.innerHTML='<p>Время в пути рассчитано без пробок.</p><a href="https://yandex.ru/maps/?ll='+lng+'%2C'+lat+'&z='+Math.round(map.getZoom())+'&l=map%2Ctrf">Посмотреть пробки в Яндекс Картах ↗</a>'
}
const openMusic=()=>window.Kurs?.launch()
$('openMusic').onclick=openMusic
function musicMenu(){
 modal('Яндекс Музыка')
 main.innerHTML='<p>Запустите трек в приложении Яндекс Музыки на магнитоле. Для управления плеером Android требует доступ к уведомлениям. Курс использует его для поиска медиасеанса Яндекс Музыки.</p>'
 item(main,Music,'Открыть Яндекс Музыку','',openMusic)
 item(main,Settings2,'Доступ к уведомлениям','Выберите «Курс» в настройках Android',()=>window.Kurs?.settings())
}
function poll(action='list'){
 const s=JSON.parse(window.Kurs?.player(action)||'{}')
 $('track').firstChild.textContent=s.title||'Яндекс Музыка'
 $('track').lastChild.textContent=s.artist||(s.connected?'На магнитоле':s.allowed?'Включите трек':'Подключить плеер')
 $('toggle').innerHTML=icon(s.playing?Pause:Play,21)
 if(action!=='list'&&!s.connected)musicMenu()
}
$('track').onclick=musicMenu
for(const id of ['prev','toggle','next'])$(id).onclick=()=>{poll(id);setTimeout(()=>poll(),400)}
setInterval(()=>{if(!document.hidden)poll()},2300)
setInterval(()=>{if(watch===null&&$('go'))$('summary').querySelector('.stats').outerHTML=stats(routes[chosen].duration,routes[chosen].distance)},30000)

sync();routes=example.routes;draw();poll()
window.addEventListener('resize',()=>{if(watch===null)fit()})







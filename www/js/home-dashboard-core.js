(function(){
"use strict";
const SE=window.SE=window.SE||{};
const $=id=>document.getElementById(id);
const DEFAULT_CITY={lat:35.6892,lng:51.3890,tz:"Asia/Tehran",city:"تهران",cityEn:"Tehran",country:"IR",countryName:"ایران",source:"default"};
const names=[["fajr","نماز صبح"],["sunrise","طلوع خورشید"],["dhuhr","نماز ظهر"],["asr","نماز عصر"],["maghrib","نماز مغرب"],["isha","نماز عشا"],["nightEnd","پایان شب"],["night1","یک‌سوم شب"],["night2","دوسوم شب"]];
const nightKeys=["nightEnd","night1","night2"];
const nightLabels={nightEnd:"پایان شب",night1:"یک‌سوم شب",night2:"دوسوم شب"};
const DEFAULT_HOME_ALARMS=Object.fromEntries(names.map(([key])=>[key,{enabled:false,minutes:5,sound:"adhan"}]));
function homeAlarmPrefs(){
 const saved=SE.store&&SE.store.prefs?SE.store.prefs.get("homeEventAlarms",null):null;
 const legacy=SE.store&&SE.store.prefs?SE.store.prefs.get("nightEventAlarms",{}):{};
 const oldEnabled=SE.alarms&&SE.alarms.getEnabled?SE.alarms.getEnabled():{};
 const out={};
 names.forEach(([key])=>{
  const hasSaved=!!(saved&&saved[key]&&typeof saved[key].enabled==="boolean");
  out[key]=Object.assign({},DEFAULT_HOME_ALARMS[key],{enabled:hasSaved?saved[key].enabled:!!oldEnabled[key]},saved&&saved[key]||{});
 });
 nightKeys.forEach(k=>{if(!saved&&legacy[k])out[k]=Object.assign({},out[k],legacy[k]);});
 let migrated=false;
 names.forEach(([key])=>{
  if(!["adhan","happy-chime","notification-bell","cheerful-piano","custom-ringtone"].includes(out[key].sound)){
   out[key].sound="adhan";migrated=true;
  }
  out[key].minutes=Math.max(1,Math.min(60,Math.round(Number(out[key].minutes)||5)));
 });
 if(migrated&&SE.store&&SE.store.prefs)SE.store.prefs.set("homeEventAlarms",out);
 return out;
}
function saveHomeAlarm(key,patch){
 const p=homeAlarmPrefs();
 p[key]=Object.assign({enabled:false,minutes:5,sound:"adhan"},p[key]||{},patch);
 p[key].minutes=Math.max(1,Math.min(60,Math.round(Number(p[key].minutes)||5)));
 if(!["adhan","happy-chime","notification-bell","cheerful-piano","custom-ringtone"].includes(p[key].sound))p[key].sound="adhan";
 if(SE.store&&SE.store.prefs)SE.store.prefs.set("homeEventAlarms",p);
 scheduleHomeAlarms();
}
const fa=s=>String(s).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[d]);
let activeCity=null;
let homeAlarmScheduleStatus="";
function partsAt(date,tz){
 const p=new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).formatToParts(date);
 const o={};p.forEach(x=>{if(x.type!=="literal")o[x.type]=Number(x.value)});return o;
}
function todayAt(tz){const p=partsAt(new Date(),tz);return {year:p.year,month:p.month,day:p.day,hour:p.hour,minute:p.minute,second:p.second};}
function dateValue(y,m,d){return [y,String(m).padStart(2,"0"),String(d).padStart(2,"0")].join("-");}
function selectedDate(){const t=todayAt((activeCity&&activeCity.tz)||"Asia/Tehran");return {year:t.year,month:t.month,day:t.day};}

function instantAt(y,m,d,h,mi,tz){
 // Use the same timezone conversion as the monthly prayer-alarm scheduler.
 // A single offset correction can be wrong around daylight-saving changes
 // and can shift an alarm by an hour when the first UTC guess is on the
 // opposite side of a timezone transition.
 const wallTime=String(h).padStart(2,"0")+":"+String(mi).padStart(2,"0");
 const dateOnly=new Date(Date.UTC(y,m-1,d,0,0,0,0));
 if(SE.alarms&&typeof SE.alarms.timeToDate==="function"){
  const converted=SE.alarms.timeToDate(wallTime,dateOnly,false,tz);
  if(converted)return converted;
 }
 // Defensive fallback for startup order: iteratively solve the local wall
 // time instead of applying a single potentially stale timezone offset.
 const desired=Date.UTC(y,m-1,d,h,mi,0,0);
 let guess=desired;
 for(let i=0;i<4;i++){
  const p=partsAt(new Date(guess),tz);
  const represented=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
  const correction=desired-represented;
  if(!correction)break;
  guess+=correction;
 }
 return new Date(guess);
}
function fmtDate(d){const noon=new Date(d.year,d.month-1,d.day,12);try{return new Intl.DateTimeFormat("fa-IR-u-ca-persian",{weekday:"long",year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(d.year,d.month-1,d.day,12)))}catch(e){return noon.toLocaleDateString("fa-IR")}}
function cityLabel(c){return SE.place&&SE.place.label?SE.place.label(c,"fa"):(c.city||c.name||"مکان انتخاب‌شده")}
function setCity(city){
 activeCity=Object.assign({},city);
 if(SE.store&&SE.store.prefs)SE.store.prefs.set("homeCity",activeCity);
 const label=$("home-city-label");if(label)label.textContent=cityLabel(activeCity);
 const input=$("home-city-search");if(input)input.value=cityLabel(activeCity);
 render();
 scheduleHomeAlarms();
}
let leafletPromise=null;
function loadLeaflet(){
 if(window.L)return Promise.resolve(window.L);
 if(leafletPromise)return leafletPromise;
 leafletPromise=new Promise((resolve,reject)=>{
  if(!document.querySelector("link[data-leaflet-css]")){const link=document.createElement("link");link.rel="stylesheet";link.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";link.dataset.leafletCss="1";document.head.appendChild(link)}
  const script=document.createElement("script");script.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";script.onload=()=>resolve(window.L);script.onerror=()=>{leafletPromise=null;reject(new Error("Leaflet load failed"))};document.head.appendChild(script);
 });
 return leafletPromise;
}
function injectPicker(){
 const card=document.querySelector(".home-date-card");if(!card||$("home-city-picker"))return;
 const wrap=document.createElement("div");wrap.id="home-city-picker";wrap.innerHTML='<label for="home-city-search">شهر محاسبهٔ اوقات شرعی</label><div class="home-city-control"><input id="home-city-search" type="search" autocomplete="off" placeholder="نام شهر را جست‌وجو کنید (آنلاین)"> <button id="home-city-gps" type="button">موقعیت من</button><button id="home-map-toggle" type="button">انتخاب روی نقشه</button></div><div id="home-city-label" class="home-city-current" aria-live="polite"></div><div id="home-city-results" class="home-city-results" role="listbox" hidden></div><div id="home-map-panel" class="home-map-panel" hidden><p>روی نقشه نقطهٔ دلخواه را لمس کنید یا نشانگر را جابه‌جا کنید.</p><div id="home-location-map" role="application" aria-label="نقشه انتخاب مکان"></div><div class="home-map-actions"><span id="home-map-coords"></span><button id="home-map-confirm" type="button">محاسبه اوقات این نقطه</button></div></div>';
 const dateLabel=card.querySelector('label[for="home-date"]');card.insertBefore(wrap,dateLabel);
 const style=document.createElement("style");style.textContent='#home-city-picker{margin:0 0 18px}#home-city-picker>label{display:block;color:#657384;font-size:.9rem;margin-bottom:8px}.home-city-control{display:flex;gap:8px}.home-city-control input{flex:1;min-width:0;padding:11px;border:1px solid #dce2e8;border-radius:12px;font:inherit}.home-city-control button{border:0;border-radius:12px;background:#eaf3fa;color:#236b9a;padding:8px 12px;font:inherit;white-space:nowrap}.home-city-current{font-size:.82rem;color:#718092;margin-top:6px}.home-map-panel{margin-top:12px;padding:10px;border:1px solid #dce5ec;border-radius:14px;background:#f8fbfd}.home-map-panel p{font-size:.85rem;color:#657384;margin:0 0 8px}#home-location-map{height:280px;border-radius:10px;z-index:1}.home-map-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:9px}.home-map-actions span{font-size:.75rem;color:#657384;direction:ltr}.home-map-actions button{border:0;border-radius:10px;background:#246f9e;color:#fff;padding:10px 12px;font:inherit;font-size:.85rem}.home-city-control #home-map-toggle{background:#e9f3ec;color:#287548}.home-city-results{position:relative;z-index:5;background:#fff;border:1px solid #e1e6ea;border-radius:12px;overflow:hidden;box-shadow:0 5px 16px #20304012}.home-city-results button{display:block;width:100%;padding:11px 13px;text-align:right;border:0;border-bottom:1px solid #edf0f2;background:#fff;font:inherit;color:#263746}.home-city-results button:last-child{border-bottom:0}';
 document.head.appendChild(style);
 let map=null,mapMarker=null,mapPoint=null;
 const mapPanel=$("home-map-panel"),mapToggle=$("home-map-toggle");
 async function showMap(){
  mapPanel.hidden=false;
  $("home-map-coords").textContent="در حال آماده‌سازی نقشه…";
  try{await loadLeaflet()}catch(e){$("home-map-coords").textContent="نقشه بارگذاری نشد؛ اتصال اینترنت را بررسی کنید.";return}
  if(!map){
   const start=activeCity||DEFAULT_CITY;
   map=L.map("home-location-map").setView([start.lat,start.lng],12);
   L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
   map.on("click",e=>setMapPoint(e.latlng.lat,e.latlng.lng));
   map.on("locationfound",e=>setMapPoint(e.latitude,e.longitude));
   map.on("locationerror",()=>{$("home-map-coords").textContent="موقعیت فعلی در دسترس نیست؛ نقطه را روی نقشه انتخاب کنید."});
  }
  const center=activeCity||DEFAULT_CITY;
  map.setView([center.lat,center.lng],Math.max(map.getZoom(),12));
  if(!mapPoint)setMapPoint(center.lat,center.lng);
  setTimeout(()=>map.invalidateSize(),100);
 }
 function setMapPoint(lat,lng){
  mapPoint={lat:Number(lat),lng:Number(lng)};
  if(mapMarker)mapMarker.setLatLng([lat,lng]);
  else mapMarker=L.marker([lat,lng],{draggable:true}).addTo(map).on("dragend",e=>{const p=e.target.getLatLng();setMapPoint(p.lat,p.lng)});
  $("home-map-coords").textContent=lat.toFixed(5)+", "+lng.toFixed(5);
 }
 mapToggle.addEventListener("click",()=>{if(mapPanel.hidden)showMap();else mapPanel.hidden=true});
 $("home-map-confirm").addEventListener("click",()=>{
  if(!mapPoint)return;
  if(liveWatch!=null&&navigator.geolocation){navigator.geolocation.clearWatch(liveWatch);liveWatch=null}
  const place=SE.place.fromCoords(mapPoint.lat,mapPoint.lng,{source:"gps-confirmed",label:"موقعیت تأییدشده"});
  setCity(place);mapPanel.hidden=true;mapPoint=null;
 });
 const input=$("home-city-search"),results=$("home-city-results");
 let searchTimer=null,searchController=null,lastSearch="",liveWatch=null;
 function renderCityResults(hits){
  results.replaceChildren();
  hits.forEach(c=>{
   const b=document.createElement("button");b.type="button";b.setAttribute("role","option");
   const title=c.city||c.name||"مکان";const country=c.countryName||c.country||"";
   b.textContent=title+(country?" · "+country:"");
   b.addEventListener("click",()=>{if(liveWatch!=null&&navigator.geolocation){navigator.geolocation.clearWatch(liveWatch);liveWatch=null}setCity(c);results.hidden=true;input.value=cityLabel(c)});
   results.appendChild(b);
  });
  results.hidden=!hits.length;
 }
 async function searchGlobalCities(q){
  if(searchController)searchController.abort();
  searchController=new AbortController();const signal=searchController.signal;
  const local=SE.place&&SE.place.search?SE.place.search(q,20):[];
  renderCityResults(local);
  const seen=new Set(local.map(c=>Number(c.lat).toFixed(3)+","+Number(c.lng).toFixed(3)));
  let remote=[];
  try{
   const url="https://photon.komoot.io/api/?q="+encodeURIComponent(q)+"&limit=12&lang=fa";
   const response=await fetch(url,{signal,headers:{Accept:"application/json"}});
   if(response.ok){
    const data=await response.json();
    if(input.value.trim()!==q)return;
    remote=(data.features||[]).map(feature=>{
     const p=feature.properties||{},xy=feature.geometry&&feature.geometry.coordinates||[];
     const lng=Number(xy[0]),lat=Number(xy[1]);if(!Number.isFinite(lat)||!Number.isFinite(lng))return null;
     const city=p.city||p.name||p.locality||p.district||p.county||p.state||"مکان انتخاب‌شده";
     const key=lat.toFixed(3)+","+lng.toFixed(3);if(seen.has(key))return null;seen.add(key);
     return {lat,lng,city,cityEn:p.name||p.city||city,country:p.countrycode||p.country||null,countryName:p.country||"",tz:SE.place.detectTimezone(lat,lng),source:"geocoder",label:[city,p.state,p.country].filter(Boolean).join("، ")};
    }).filter(Boolean);
   }
  }catch(e){if(e.name==="AbortError")return}
  if(remote.length<5){
   try{
    const url2="https://geocoding-api.open-meteo.com/v1/search?name="+encodeURIComponent(q)+"&count=12&language=fa&format=json";
    const r2=await fetch(url2,{signal,headers:{Accept:"application/json"}});
    if(r2.ok){
     const data2=await r2.json();
     if(input.value.trim()!==q)return;
     const extra=(data2.results||[]).map(p=>{
      const lat=Number(p.latitude),lng=Number(p.longitude);if(!Number.isFinite(lat)||!Number.isFinite(lng))return null;
      const key=lat.toFixed(3)+","+lng.toFixed(3);if(seen.has(key))return null;seen.add(key);
      const city=p.name||p.admin1||"مکان انتخاب‌شده";
      return {lat,lng,city,cityEn:p.name||city,country:p.country_code||null,countryName:p.country||"",tz:p.timezone||SE.place.detectTimezone(lat,lng),source:"open-meteo",label:[city,p.admin1,p.country].filter(Boolean).join("، ")};
     }).filter(Boolean);
     remote=remote.concat(extra);
    }
   }catch(e){if(e.name==="AbortError")return}
  }
  if(input.value.trim()===q)renderCityResults(local.concat(remote));
  else if(!local.length&&!remote.length)results.hidden=true;
 }
 input.addEventListener("input",()=>{
  const q=input.value.trim();if(q.length<2){if(searchController)searchController.abort();results.hidden=true;return}
  clearTimeout(searchTimer);searchTimer=setTimeout(()=>searchGlobalCities(q),450);
 });
 input.addEventListener("keydown",e=>{if(e.key==="Escape"){results.hidden=true;if(searchController)searchController.abort()}if(e.key==="Enter"){const first=results.querySelector("button");if(first)first.click()}});
 $("home-city-gps").addEventListener("click",async()=>{
  const b=$("home-city-gps");b.disabled=true;const old=b.textContent;b.textContent="در حال یافتن موقعیت آنلاین…";
  try{
   const p=await SE.locate.gps(true,25000);
   await showMap();
   setMapPoint(p.lat,p.lng);
   if(map)map.setView([p.lat,p.lng],16);
   mapPanel.hidden=false;
   const coordLabel=$("home-map-coords");coordLabel.textContent="موقعیت زنده GPS · "+p.lat.toFixed(5)+", "+p.lng.toFixed(5)+" · برای تأیید دکمه پایین را بزنید";
   if(liveWatch!=null&&navigator.geolocation)navigator.geolocation.clearWatch(liveWatch);
   if(navigator.geolocation&&map){
    liveWatch=navigator.geolocation.watchPosition(pos=>{
     setMapPoint(pos.coords.latitude,pos.coords.longitude);
     coordLabel.textContent="موقعیت زنده GPS · دقت ±"+Math.round(pos.coords.accuracy)+" متر · برای تأیید دکمه پایین را بزنید";
    },()=>{}, {enableHighAccuracy:true,maximumAge:2000,timeout:20000});
   }
  }catch(e){alert("دسترسی به موقعیت مکانی ممکن نیست. لطفاً GPS و مجوز مکان‌یابی را بررسی کنید.")}
  finally{b.disabled=false;b.textContent=old}
 });
}
function render(){
 if(!activeCity)return;
 const d=selectedDate(),tz=activeCity.tz||"Asia/Tehran";
 $("home-date-label").textContent=fmtDate(d);
 let ev;
 try{ev=SE.place.timesFor(activeCity,d.year,d.month,d.day,SE.methods&&SE.methods.getCurrentMethod?SE.methods.getCurrentMethod():"legacy")}
 catch(e){$("home-times").innerHTML="<p>محاسبهٔ اوقات در دسترس نیست.</p>";return}
 const nightTimes={nightEnd:ev.nauticalBegin,night1:ev.night1,night2:ev.night2};
 const list=names.map(([key,label])=>({key,label,time:nightKeys.includes(key)?nightTimes[key]:ev[key]})).filter(x=>x.time);
 $("home-times").innerHTML='<div id="home-alarm-schedule-status" role="status" aria-live="polite" '+(homeAlarmScheduleStatus?'':'hidden')+' style="font-size:.82rem;padding:6px 2px">'+homeAlarmScheduleStatus+'</div><button id="home-stop-ringing" type="button" hidden aria-label="توقف اذان و آلارم" style="margin:4px 0 10px;padding:10px 14px;border:0;border-radius:10px;background:#b42318;color:#fff;font:inherit;cursor:pointer">توقف اذان/آلارم</button>'+list.map(x=>{
  const p=homeAlarmPrefs()[x.key]||{enabled:false,minutes:5,sound:"adhan"};
  const soundLabels=[["adhan","اذان"],["happy-chime","زنگ شاد"],["notification-bell","زنگ اعلان"],["cheerful-piano","پیانوی شاد"],["custom-ringtone","انتخاب از زنگ‌های گوشی…"]];
  const soundOptions=soundLabels.map(([id,label])=>'<option value="'+id+'" '+((p.sound||"adhan")===id?'selected':'')+'>'+label+'</option>').join("");
  const controls='<div class="home-alarm-controls"><button type="button" class="home-alarm-toggle '+(p.enabled?'is-on':'')+'" aria-label="آلارم '+x.label+'" role="switch" aria-checked="'+(p.enabled?'true':'false')+'" data-home-alarm="'+x.key+'"><span class="alarm-name">آلارم</span><span class="home-alarm-state">'+(p.enabled?'روشن':'خاموش')+'</span><span class="switch" aria-hidden="true"></span></button><div class="home-alarm-options" '+(!p.enabled?'hidden':'')+'><label>اعلان قبل از زمان<select data-home-minutes="'+x.key+'">'+Array.from({length:60},(_,i)=>i+1).map(n=>'<option value="'+n+'" '+(Number(p.minutes)===n?'selected':'')+'>'+fa(n)+' دقیقه قبل</option>').join('')+'</select></label><label>صدای آلارم<select data-home-sound="'+x.key+'">'+soundOptions+'</select></label></div></div>';
  return '<div class="home-prayer-row home-prayer-row-alarm"><div class="home-prayer-name">'+x.label+'</div><time>'+fa(x.time)+'</time>'+controls+'</div>';
 }).join("");
 $("home-times").querySelectorAll("[data-home-alarm]").forEach(el=>el.addEventListener("click",()=>{
  const enabled=el.getAttribute("aria-checked")!=="true";
  el.setAttribute("aria-checked",enabled?"true":"false");
  el.classList.toggle("is-on",enabled);
  const stateLabel=el.querySelector(".home-alarm-state");if(stateLabel)stateLabel.textContent=enabled?"روشن":"خاموش";
  const options=el.closest(".home-alarm-controls").querySelector(".home-alarm-options");
  saveHomeAlarm(el.dataset.homeAlarm,{enabled});
  if(options)options.hidden=!enabled;
 }));
 $("home-times").querySelectorAll("[data-home-minutes]").forEach(el=>el.addEventListener("change",()=>saveHomeAlarm(el.dataset.homeMinutes,{minutes:Number(el.value)})));
 $("home-times").querySelectorAll("[data-home-sound]").forEach(el=>el.addEventListener("change",async()=>{
  const key=el.dataset.homeSound,sound=el.value;
  if(sound==="custom-ringtone"){
   const picker=SE.native&&SE.native.plugin?SE.native.plugin("RingtonePicker"):null;
   if(!picker||!picker.pickPhoneRingtone){el.value=homeAlarmPrefs()[key].sound||"adhan";return;}
   el.disabled=true;
   try{
    const result=await picker.pickPhoneRingtone();
    if(!result||result.cancelled){el.value=homeAlarmPrefs()[key].sound||"adhan";return;}
    if(SE.store&&SE.store.prefs)SE.store.prefs.set("customRingtoneChannelId",result.channelId);
    saveHomeAlarm(key,{sound:"custom-ringtone"});
   }catch(error){el.value=homeAlarmPrefs()[key].sound||"adhan";}
   finally{el.disabled=false;}
   return;
  }
  saveHomeAlarm(key,{sound});
 }));
 bindHomeStopRingingButton();
 if(!render._homeAlarmInteractions){const root=$("home-times");["pointerdown","touchstart","click"].forEach(type=>root.addEventListener(type,e=>{if(e.target.closest(".home-alarm-options"))e.stopPropagation()},true));render._homeAlarmInteractions=true;}
 if(!render._homeAlarmStyle){const st=document.createElement("style");st.textContent=".home-prayer-row-alarm{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px}.home-prayer-row-alarm .home-alarm-controls{grid-column:1/-1;display:flex;align-items:center;gap:10px;flex-wrap:wrap;border-top:1px solid #edf0f2;padding-top:10px}.home-alarm-toggle{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:9px;min-width:150px;min-height:44px;border:1px solid #e1e8ef;border-radius:999px;background:linear-gradient(135deg,#f5f7fa,#edf1f5);padding:7px 12px;color:#667085;font:inherit;font-size:.84rem;font-weight:650;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-tap-highlight-color:transparent;transition:background .22s,border-color .22s,box-shadow .22s,transform .18s}.home-alarm-toggle:active{transform:scale(.97)}.home-alarm-toggle .alarm-name{font-size:.82rem}.home-alarm-state{min-width:35px;text-align:center;font-size:.78rem;font-weight:750;color:#667085}.home-alarm-toggle .switch{width:42px;height:24px;border-radius:999px;background:#c5ccd5;position:relative;transition:background .22s;flex-shrink:0;pointer-events:none;box-shadow:inset 0 1px 2px rgba(16,24,40,.12)}.home-alarm-toggle .switch::after{content:\\"\\\";position:absolute;width:18px;height:18px;border-radius:50%;background:#fff;top:3px;inset-inline-start:3px;transition:transform .22s cubic-bezier(.2,.8,.2,1);box-shadow:0 1px 3px rgba(0,0,0,.22)}.home-alarm-toggle.is-on{color:#176b4a;background:linear-gradient(135deg,#e9f8ef,#d9f3e5);border-color:#b9e6ca;box-shadow:0 3px 10px rgba(22,163,74,.10)}.home-alarm-toggle.is-on .home-alarm-state{color:#16834f}.home-alarm-toggle.is-on .switch{background:#20a464}.home-alarm-toggle.is-on .switch::after{transform:translateX(-18px)}html[dir=\\"ltr\\"] .home-alarm-toggle.is-on .switch::after{transform:translateX(18px)}.home-alarm-toggle:focus-visible{outline:3px solid rgba(36,111,158,.35);outline-offset:3px}.home-alarm-options[hidden]{display:none!important}.home-alarm-options{display:flex;flex:1;gap:10px;flex-wrap:wrap}.home-alarm-options label{display:flex;flex:1;min-width:135px;flex-direction:column;gap:5px;color:#657384;font-size:.8rem}.home-alarm-options select{width:100%;min-height:42px;border:1px solid #dce2e8;border-radius:12px;padding:8px;background:#fff;color:#35495a;font:inherit;font-size:.88rem}@media(max-width:420px){.home-alarm-toggle{min-width:132px;gap:7px;padding-inline:10px}.home-prayer-row-alarm .home-alarm-controls{gap:8px}}@media(prefers-reduced-motion:reduce){.home-alarm-toggle,.home-alarm-toggle .switch,.home-alarm-toggle .switch::after{transition:none}}";document.head.appendChild(st);render._homeAlarmStyle=true;}
}
function refreshHomeStopRingingButton(){
 const button=$("home-stop-ringing");
 if(!button)return;
 const plugin=SE.native&&SE.native.plugin?SE.native.plugin("RingingAlarm"):null;
 if(!plugin||typeof plugin.isRinging!=="function"){button.hidden=true;return;}
 Promise.resolve().then(()=>plugin.isRinging()).then(state=>{
  button.hidden=!(state&&state.ringing);
 }).catch(error=>{
  button.hidden=true;
  console.warn("[YomTime] Could not read native alarm state:",error);
 });
}
function bindHomeStopRingingButton(){
 const button=$("home-stop-ringing");
 if(!button)return;
 if(!button.dataset.stopBound){
  button.dataset.stopBound="1";
  button.addEventListener("click",async()=>{
   button.disabled=true;
   try{
    const result=SE.alarms&&SE.alarms.stopRinging?await SE.alarms.stopRinging():{ok:false};
    if(result&&result.ok){
     button.hidden=true;
     setHomeAlarmScheduleStatus("صدای اذان/آلارم متوقف شد.",false);
    }else{
     setHomeAlarmScheduleStatus("توقف آلارم انجام نشد. دوباره تلاش کنید.",true);
    }
   }catch(error){
    setHomeAlarmScheduleStatus("خطا در توقف آلارم: "+String(error&&error.message||error),true);
   }finally{
    button.disabled=false;
   }
  });
 }
 refreshHomeStopRingingButton();
}
let homeAlarmScheduleInFlight=null;
let homeAlarmScheduleAgain=false;
function setHomeAlarmScheduleStatus(message,isError){
 homeAlarmScheduleStatus=message||"";
 const host=$("home-alarm-schedule-status");
 if(!host)return;
 host.textContent=homeAlarmScheduleStatus;
 host.hidden=!homeAlarmScheduleStatus;
 host.style.color=isError?"#b42318":"#287548";
}
async function scheduleHomeAlarms(){
 if(!activeCity||!SE.alarms||!SE.alarms.scheduleHomeEvents)return {ok:false,reason:"not_ready"};
 if(homeAlarmScheduleInFlight){
  homeAlarmScheduleAgain=true;
  return homeAlarmScheduleInFlight;
 }
 homeAlarmScheduleInFlight=(async()=>{
  try{
   const tz=activeCity.tz||"Asia/Tehran",now=todayAt(tz),events=[],prefs=homeAlarmPrefs();
   for(let offset=0;offset<30;offset++){
    const dt=new Date(Date.UTC(now.year,now.month-1,now.day+offset)),y=dt.getUTCFullYear(),m=dt.getUTCMonth()+1,d=dt.getUTCDate();
    const ev=SE.place.timesFor(activeCity,y,m,d,SE.methods&&SE.methods.getCurrentMethod?SE.methods.getCurrentMethod():"legacy");
    const nightTimes={nightEnd:ev.nauticalBegin,night1:ev.night1,night2:ev.night2};
    for(const [key,label] of names){
     const p=prefs[key]||{};if(!p.enabled)continue;
     const tm=nightKeys.includes(key)?nightTimes[key]:ev[key];if(!tm)continue;
     const hm=tm.split(":").map(Number);
     events.push({key,label,at:instantAt(y,m,d,hm[0],hm[1],tz),minutes:Number.isFinite(Number(p.minutes))?Math.max(1,Math.min(60,Number(p.minutes))):5,sound:p.sound||"adhan"});
    }
   }
   const result=await SE.alarms.scheduleHomeEvents(events,cityLabel(activeCity));
   if(!result||!result.ok){
    const reason=result&&(result.reason||result.error)||"schedule_failed";
    console.error("[YomTime] Home alarm scheduling failed:",reason);
    setHomeAlarmScheduleStatus("ثبت آلارم ناموفق بود. مجوز اعلان و آلارم دقیق گوشی را بررسی کنید.",true);
    return result||{ok:false,reason};
   }
   setHomeAlarmScheduleStatus(events.length?"آلارم‌ها برای ۳۰ روز آینده ثبت شدند و با باز شدن برنامه دوباره تمدید می‌شوند.":"هیچ آلارم فعالی انتخاب نشده است.",false);
   return result;
  }catch(e){
   console.error("[YomTime] Home alarm scheduling error:",e);
   setHomeAlarmScheduleStatus("خطا در ثبت آلارم: "+String(e&&e.message||e),true);
   return {ok:false,error:String(e&&e.message||e)};
  }finally{
   homeAlarmScheduleInFlight=null;
   if(homeAlarmScheduleAgain){
    homeAlarmScheduleAgain=false;
    Promise.resolve().then(()=>scheduleHomeAlarms());
   }
  }
 })();
 return homeAlarmScheduleInFlight;
}
SE.homeAlarmScheduler=scheduleHomeAlarms;
function init(){
 if(!init._stopRingingRefreshBound && typeof document!=="undefined"){
  init._stopRingingRefreshBound=true;
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshHomeStopRingingButton();});
  if(typeof window!=="undefined"&&typeof window.setInterval==="function"){
   init._stopRingingRefreshTimer=window.setInterval(()=>{if(!document.hidden)refreshHomeStopRingingButton();},2000);
  }
 }
 // Rebuild alarms when Android brings the app back after exact-alarm access
 // changes or a long period without opening the app.
 if(!init._alarmResumeBound && SE.native && SE.native.plugin){
  const app=SE.native.plugin("App");
  if(app && app.addListener){
   init._alarmResumeBound=true;
   app.addListener("appStateChange",state=>{
    if(state && state.isActive){scheduleHomeAlarms();refreshHomeStopRingingButton();}
   });
  }
 }
 const saved=SE.store&&SE.store.prefs?SE.store.prefs.get("homeCity",null):null;
 const isOldDefault=saved&&(saved.source==="default"||saved.city==="مریوان"||saved.cityEn==="Marivan");
 setCity(saved&&saved.lat!=null&&!isOldDefault?saved:DEFAULT_CITY);
 const settingsButton=$("home-reminder-settings");
 if(settingsButton&&!settingsButton.dataset.settingsNavigationBound){
  settingsButton.dataset.settingsNavigationBound="1";
  settingsButton.addEventListener("click",()=>{
   const settingsView=$("view-settings");
   document.querySelectorAll(".view").forEach(view=>{view.hidden=view!==settingsView;});
   location.hash="#/settings";
   if(window.SE_settingsUI&&typeof window.SE_settingsUI.showView==="function")window.SE_settingsUI.showView("settings");
   if(settingsView){settingsView.hidden=false;setTimeout(()=>settingsView.scrollIntoView({behavior:"smooth",block:"start"}),120);}
  });
 }
 // bind custom daily reminder (moved to home)
 if(window.SE_settingsUI){
  try{
   const bindOnce=()=>{
    if(document.getElementById("custom-reminder-save")&&!document.getElementById("custom-reminder-save").dataset.bound){
     const prefs=SE.store&&SE.store.prefs;
     const cfg=prefs?prefs.get("customDailyReminder",{enabled:false,time:"09:00",text:"زمان انجام کار دلخواه شماست",sound:"system"}):{enabled:false,time:"09:00",text:"زمان انجام کار دلخواه شماست",sound:"system"};
     const enabled=document.getElementById("custom-reminder-enabled"),time=document.getElementById("custom-reminder-time"),text=document.getElementById("custom-reminder-text"),sound=document.getElementById("custom-reminder-sound");
     if(enabled)enabled.checked=!!cfg.enabled;if(time)time.value=cfg.time||"09:00";if(text)text.value=cfg.text||"";if(sound)sound.value=cfg.sound||"system";
     const save=document.getElementById("custom-reminder-save"),test=document.getElementById("custom-reminder-test"),status=document.getElementById("custom-reminder-status");
     const read=()=>({enabled:!!document.getElementById("custom-reminder-enabled").checked,time:document.getElementById("custom-reminder-time").value,text:document.getElementById("custom-reminder-text").value.trim(),sound:document.getElementById("custom-reminder-sound").value});
     if(save&&!save.dataset.bound){save.dataset.bound="1";save.addEventListener("click",async()=>{
      const c=read();if(!c.time||!c.text){if(status)status.textContent="ساعت و متن یادآوری را وارد کنید.";return;}
      if(SE.store&&SE.store.prefs)SE.store.prefs.set("customDailyReminder",c);
      const r=await SE.alarms.scheduleCustomReminder(c);
      if(status)status.textContent=r.ok?(c.enabled?"یادآوری روزانه ذخیره شد و برای ۳۰ روز آینده زمان‌بندی شد.":"یادآوری خاموش شد."):(r.reason==="native_required"?"برای زمان‌بندی پایدار، از نسخه نصب‌شده اندروید استفاده کنید.":r.reason==="denied"?"اجازه اعلان را در تنظیمات گوشی فعال کنید.":"زمان‌بندی یادآوری انجام نشد.");
     });}
     if(test&&!test.dataset.bound){test.dataset.bound="1";test.addEventListener("click",async()=>{
      const c=read();if(!c.text){if(status)status.textContent="متن یادآوری را وارد کنید.";return;}
      const permission=SE.notify&&SE.notify.ensurePermission?await SE.notify.ensurePermission():"denied";
      if(permission!=="granted"){if(status)status.textContent="برای آزمایش، اجازه اعلان را فعال کنید.";return;}
      if(SE.notify&&SE.notify.show)await SE.notify.show("یادآوری دلخواه",c.text,"custom-reminder",true);
      if(SE.sounds&&SE.sounds.onAlarmFire)await SE.sounds.onAlarmFire("custom-reminder","یادآوری دلخواه",c.text,{soundMode:c.sound||"system"});
      if(status)status.textContent="اعلان آزمایشی ارسال شد.";
     });}
    }
   };
   setTimeout(bindOnce,80);
  }catch(e){}
 }
 // Do not rebuild the alarm controls every second: replacing innerHTML while a
 // checkbox is being tapped can discard the native change event on Android.
 // Prayer times only need a full render when the selected city's calendar day
 // changes; city changes already call render() directly.
 let renderedDay="";
 const refreshDayIfNeeded=()=>{
  const d=selectedDate();
  const key=d.year+"-"+d.month+"-"+d.day;
  if(key!==renderedDay){renderedDay=key;render();}
 };
 refreshDayIfNeeded();
 setInterval(refreshDayIfNeeded,30000);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

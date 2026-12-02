(function () {
  "use strict";
  var api = "https://api.alquran.cloud/v1";
  var arEdition = "quran-uthmani";
  var faEdition = "fa.moezzi";
  var input = document.getElementById("quran-assistant-input");
  var send = document.getElementById("quran-assistant-send");
  var status = document.getElementById("quran-assistant-status");
  var answer = document.getElementById("quran-assistant-answer");
  var allPromise = null;
  function offlineDb(){return new Promise(function(resolve,reject){if(!window.indexedDB){reject(new Error("IndexedDB unavailable"));return;}var req=indexedDB.open("yomtime-quran-cache",1);req.onupgradeneeded=function(){req.result.createObjectStore("responses");};req.onsuccess=function(){resolve(req.result);};req.onerror=function(){reject(req.error);};});}
  async function cachedResponse(url){try{var db=await offlineDb();return await new Promise(function(resolve,reject){var tx=db.transaction("responses","readonly"),r=tx.objectStore("responses").get(url);r.onsuccess=function(){resolve(r.result||null);};r.onerror=function(){reject(r.error);};});}catch(_){return null;}}
  async function saveResponse(url,payload){try{var db=await offlineDb();await new Promise(function(resolve,reject){var tx=db.transaction("responses","readwrite");tx.objectStore("responses").put(payload,url);tx.oncomplete=resolve;tx.onerror=function(){reject(tx.error);};});}catch(e){console.warn("Quran cache:",e);}}
  function msg(fa,en){return document.documentElement.lang==="en"?en:fa;}
  function setStatus(s){if(status)status.textContent=s;}
  function normalize(s){
    return String(s||"").toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g,"")
      .replace(/[إأآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه")
      .replace(/[يىی]/g,"ي").replace(/[كک]/g,"ك").replace(/[ـ۞۩]/g,"")
      .replace(/[^\u0600-\u06FFa-z0-9\s]/gi," ")
      .replace(/\s+/g," ").trim();
  }
  function words(s){
    var stop=new Set(["من","في","على","الى","عن","ما","لا","ان","إن","هو","هي","و","يا","قد","ثم","او","كل","كان","لم","لن","له","به","هذا","هذه","را","از","به","برای","چه","کدام","است","هست","شود","می","کند","کن","آیه","آیات","قرآن","سوره","پیدا","کن","کنید","لطفا","لطفاً"]);
    return normalize(s).split(" ").filter(function(w){return w.length>1&&!stop.has(w);});
  }
  async function getJson(url){
    if (window.YomQuranData) { try { return await window.YomQuranData.getJson(url); } catch (e) { console.info("Local Quran corpus unavailable; using online/cache fallback."); } }
    try{
      var r=await fetch(url,{headers:{Accept:"application/json"}});
      if(!r.ok)throw new Error("HTTP "+r.status);
      var p=await r.json();if(p.code!==200||!p.data)throw new Error("Quran API error");
      await saveResponse(url,p);return p.data;
    }catch(networkError){
      var cached=await cachedResponse(url);
      if(cached&&cached.code===200&&cached.data)return cached.data;
      throw networkError;
    }
  }
  function loadAll(){
    if(!allPromise)allPromise=Promise.all([getJson(api+"/quran/"+arEdition),getJson(api+"/quran/"+faEdition)]).then(function(sets){
      var ars=sets[0].surahs||[],fas=sets[1].surahs||[],out=[];
      ars.forEach(function(s,i){var ts=fas[i];s.ayahs.forEach(function(a,j){out.push({surahNumber:s.number,surahName:s.name,ayahNumber:a.numberInSurah,arabic:a.text,translation:ts&&ts.ayahs[j]?ts.ayahs[j].text:""});});});
      if(out.length!==6236)throw new Error("Unexpected Quran corpus size");return out;
    }).catch(function(e){allPromise=null;throw e;});
    return allPromise;
  }
  var topics = [
    {name:"توحید و خداشناسی",keys:["توحید","خدا","الله","پروردگار","یگانگی"]},
    {name:"نماز و عبادت",keys:["نماز","صلاة","صلوة","عبادت","سجده","رکوع"]},
    {name:"صبر و شکیبایی",keys:["صبر","صابر","شکیبایی","استقامت"]},
    {name:"رحمت و بخشایش",keys:["رحمت","مغفرت","بخشش","آمرزش","غفور"]},
    {name:"عدالت و دادگری",keys:["عدالت","قسط","عدل","ظلم","ستم"]},
    {name:"خانواده و والدین",keys:["خانواده","والدین","پدر","مادر","والد","فرزند"]},
    {name:"بهشت و دوزخ",keys:["بهشت","جهنم","دوزخ","جنت","نار","آتش"]},
    {name:"علم و دانایی",keys:["علم","دانش","دانایی","تعقل","تفکر","حکمت"]},
    {name:"انفاق و کمک به نیازمندان",keys:["انفاق","صدقه","زکات","فقیر","مسکین","نیازمند"]},
    {name:"پیامبران",keys:["پیامبر","رسول","موسی","عیسی","ابراهیم","نوح"]}
  ];
  function findTopic(query){
    var q=normalize(query);
    return topics.find(function(t){return t.keys.some(function(k){return q.includes(normalize(k));});})||null;
  }
  function parseRef(text){
    var normalized=String(text).replace(/[۰-۹٠-٩]/g,function(d){return String(d.charCodeAt(0)>=1632&&d.charCodeAt(0)<=1641?d.charCodeAt(0)-1632:d.charCodeAt(0)-1776);});
    var m=normalized.match(/(?:^|\s)(\d{1,3})\s*[:：/٫،-]\s*(\d{1,3})(?:\s|$)/);
    if(!m)return null;var s=Number(m[1]),a=Number(m[2]);return s>=1&&s<=114&&a>=1?{surah:s,ayah:a}:null;
  }
  function score(item,queryWords,phrase){
    var ar=words(item.arabic),fa=words(item.translation),set=new Set(ar.concat(fa)),common=0;
    queryWords.forEach(function(w){if(set.has(w)||Array.from(set).some(function(token){return token.length>3&&(token.indexOf(w)===0||w.indexOf(token)===0);}))common++;});
    var value=common/Math.max(1,queryWords.length);
    if(phrase&&normalize(item.arabic+" "+item.translation).includes(phrase))value+=1;
    return {item:item,score:value,common:common};
  }
  function openVerse(item){
    if(window.SE_QuranReader&&window.SE_QuranReader.navigateToVerse){window.SE_QuranReader.navigateToVerse(item);return;}
    var select=document.getElementById("quran-surah-select");if(select){select.value=String(item.surahNumber);select.dispatchEvent(new Event("change"));}
  }
  function render(title,items,intro){
    if(!answer)return;answer.replaceChildren();answer.hidden=false;
    var note=document.createElement("div");note.className="quran-assistant-intro";note.textContent=intro;answer.appendChild(note);
    if(!items.length){var empty=document.createElement("p");empty.className="quran-loading";empty.textContent=msg("آیهٔ مرتبطی با این عبارت پیدا نشد. واژهٔ دیگری را امتحان کنید.","No matching verse found. Try another word.");answer.appendChild(empty);return;}
    items.forEach(function(v){
      var card=document.createElement("div");card.className="quran-assistant-result";card.tabIndex=0;card.setAttribute("role","button");
      var ref=document.createElement("div");ref.className="quran-result-ref";ref.textContent=v.surahName+" · "+v.surahNumber+":"+v.ayahNumber;
      var ar=document.createElement("div");ar.className="quran-result-ar";ar.lang="ar";ar.textContent=v.arabic;
      var fa=document.createElement("div");fa.className="quran-result-fa";fa.lang="fa";fa.textContent=v.translation;
      card.append(ref,ar,fa);card.addEventListener("click",function(){openVerse(v);});
      card.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();openVerse(v);}});
      answer.appendChild(card);
    });
  }
  async function ask(){
    var query=input?input.value.trim():"";if(!query){setStatus(msg("لطفاً سؤال یا واژه‌ای قرآنی بنویسید.","Enter a Quran-related question or word."));return;}
    setStatus(msg("در حال بررسی متن کامل قرآن و ترجمهٔ معزی…","Searching the Quran and Moezzi translation…"));
    if(answer){answer.hidden=false;answer.textContent=msg("در حال جست‌وجو…","Searching…");}
    if(send)send.disabled=true;
    try{
      var all=await loadAll(),ref=parseRef(query),topic=findTopic(query),isSimilar=/متشابه|مثاني|مثانی|مشابه|شبیه|همانند|نظیر/i.test(query);
      if(ref){
        var source=all.find(function(v){return v.surahNumber===ref.surah&&v.ayahNumber===ref.ayah;});
        if(source){
          var sourceWords=new Set(words(source.arabic)),ranked=all.filter(function(v){return v!==source;}).map(function(v){
            var ws=new Set(words(v.arabic)),common=0;sourceWords.forEach(function(w){if(ws.has(w))common++;});
            return {v:v,common:common,score:common/Math.max(1,sourceWords.size+ws.size-common)};
          }).filter(function(x){return x.common>=2;}).sort(function(a,b){return b.score-a.score||b.common-a.common;}).slice(0,12);
          render("",ranked.map(function(x){return x.v;}),msg("آیات دارای واژگان مشترک با "+source.surahName+"، آیهٔ "+source.ayahNumber+" (سوره "+source.surahNumber+")؛ این رتبه‌بندی واژگانی است و حکم تفسیری ندارد.","Verses sharing wording with "+source.surahName+" "+source.surahNumber+":"+source.ayahNumber+". Lexical matching only, not a scholarly classification."));
          setStatus(msg("نتایج آیات مشابه آماده است.","Similar-wording results are ready."));return;
        }
      }
      if(topic){
        var topicWords=topic.keys.map(normalize);
        var topicMatches=all.filter(function(v){var text=normalize(v.translation+" "+v.arabic);return topicWords.some(function(k){return text.includes(k);});});
        render("",topicMatches.slice(0,40),msg("آیات یافت‌شده برای موضوع «"+topic.name+"» بر پایهٔ واژه‌های موجود در متن و ترجمه؛ این فهرست، نمایهٔ موضوعی ساده است.","Verses matched for topic: "+topic.name+". This is a simple keyword index."));
        setStatus(msg(topicMatches.length+" آیه برای این موضوع پیدا شد.","Found "+topicMatches.length+" verses for this topic."));return;
      }
      var queryWords=words(query),phrase=normalize(query),ranked=all.map(function(v){return score(v,queryWords,phrase);})
        .filter(function(x){return x.common>0||x.score>0;}).sort(function(a,b){return b.score-a.score||b.common-a.common;}).slice(0,12);
      if(isSimilar)render("",ranked.map(function(x){return x.item;}),msg("نزدیک‌ترین آیات بر پایهٔ واژه‌های پرسش پیدا شدند. برای مقایسهٔ دقیق‌تر، شمارهٔ آیه را مانند 2:2 وارد کنید. این نتایج به‌تنهایی تعیین‌کنندهٔ متشابهات اصطلاحی یا تفسیر آیات نیستند.","Closest verses by wording are shown. For verse-to-verse comparison, enter a reference such as 2:2. This is not a definitive scholarly classification."));
      else render("",ranked.map(function(x){return x.item;}),msg("این آیات از نظر واژگان به پرسش شما نزدیک‌اند. برای پرسش‌های تفسیری، این نسخه فقط منابع قرآنی مرتبط را بازیابی می‌کند و تفسیر مستقل تولید نمی‌کند.","These verses are lexically related to your question. This version retrieves Quranic sources but does not generate independent tafsir."));
      setStatus(msg(ranked.length+" آیهٔ مرتبط پیدا شد.","Found "+ranked.length+" related verses."));
    }catch(e){setStatus(msg("متن قرآن در حافظهٔ آفلاین پیدا نشد. یک‌بار با اینترنت وارد بخش قرآن شوید تا متن ذخیره شود.","Quran data is not cached yet. Open the Quran section once while online to save it for offline use."));if(answer){answer.hidden=false;answer.textContent=status.textContent;}console.error("Quran assistant:",e);}
    finally{if(send)send.disabled=false;}
  }
  function fill(text){if(input){input.value=text;input.focus();}}
  if(send)send.addEventListener("click",ask);
  if(input)input.addEventListener("keydown",function(e){if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();ask();}});
  var word=document.getElementById("quran-assistant-word");if(word)word.addEventListener("click",function(){fill("");setStatus(msg("واژه یا عبارت موردنظر را بنویسید؛ مثلاً صبر، رحمت یا نور.","Enter a word or phrase, such as patience, mercy, or light."));});
  var mathani=document.getElementById("quran-assistant-mathani");if(mathani)mathani.addEventListener("click",function(){fill("مثاني متشابه");ask();});
})();
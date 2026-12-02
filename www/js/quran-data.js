(function () {
  "use strict";
  var corpusPromise = null, AR = "quran-uthmani", FA = "fa.moezzi";
  function loadCorpus() {
    if (!corpusPromise) corpusPromise = fetch("./data/quran-corpus.json", {headers:{Accept:"application/json"}})
      .then(function(r){if(!r.ok)throw new Error("Bundled Quran corpus is not installed");return r.json();})
      .then(function(c){
        if(!c||c.version!==1||!Array.isArray(c.surahs)||c.surahs.length!==114)throw new Error("Invalid local Quran corpus schema");
        var count=0;
        c.surahs.forEach(function(s,i){
          if(s.number!==i+1||!Array.isArray(s.ayahs))throw new Error("Invalid surah ordering");
          count+=s.ayahs.length;
          s.ayahs.forEach(function(a,j){
            if(a.numberInSurah!==j+1||typeof a.text!=="string"||!a.text||typeof a.translation!=="string")throw new Error("Invalid or unaligned ayah data");
          });
        });
        if(count!==6236)throw new Error("Local Quran corpus must contain exactly 6236 ayahs");
        return c;
      }).catch(function(e){corpusPromise=null;throw e;});
    return corpusPromise;
  }
  function surahsFor(c,id){return c.surahs.map(function(s){return {number:s.number,name:s.name,englishName:s.englishName||"",ayahs:s.ayahs.map(function(a,j){return {number:a.number||null,numberInSurah:a.numberInSurah||j+1,text:id===AR?a.text:a.translation,juz:a.juz||null};})};});}
  async function getJson(url){
    var c=await loadCorpus(), path=url.replace(/^https?:\/\/api\.alquran\.cloud\/v1/,"");
    if(path==="/surah")return c.surahs.map(function(s){return {number:s.number,name:s.name,englishName:s.englishName||""};});
    if(path==="/quran/"+AR)return {surahs:surahsFor(c,AR)};
    if(path==="/quran/"+FA)return {surahs:surahsFor(c,FA)};
    var m=path.match(/^\/surah\/(\d+)\/editions\/(.+)$/);
    if(m){
      var s=c.surahs[Number(m[1])-1];if(!s)throw new Error("Unknown surah");
      return decodeURIComponent(m[2]).split(",").map(function(id){
        if(id!==AR&&id!==FA)throw new Error("Unsupported local edition");
        return {edition:{identifier:id},number:s.number,name:s.name,ayahs:s.ayahs.map(function(a,j){return {number:a.number||null,numberInSurah:a.numberInSurah||j+1,text:id===AR?a.text:a.translation,juz:a.juz||null};})};
      });
    }
    throw new Error("Unsupported local Quran endpoint");
  }
  window.YomQuranData={getJson:getJson,loadCorpus:loadCorpus};
})();
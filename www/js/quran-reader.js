(function () {
  "use strict";
  var api = "https://api.alquran.cloud/v1";
  var arabicEdition = "quran-uthmani";
  var translationEdition = "fa.moezzi";
  var select = document.getElementById("quran-surah-select");
  var versesRoot = document.getElementById("quran-verses");
  var status = document.getElementById("quran-reader-status");
  var translationToggle = document.getElementById("quran-translation-visible");
  var surahs = [];
  var requestId = 0;
  var allVersesPromise = null;
  function offlineDb(){return new Promise(function(resolve,reject){if(!window.indexedDB){reject(new Error("IndexedDB unavailable"));return;}var req=indexedDB.open("yomtime-quran-cache",1);req.onupgradeneeded=function(){req.result.createObjectStore("responses");};req.onsuccess=function(){resolve(req.result);};req.onerror=function(){reject(req.error);};});}
  async function cachedResponse(url){try{var db=await offlineDb();return await new Promise(function(resolve,reject){var tx=db.transaction("responses","readonly"),r=tx.objectStore("responses").get(url);r.onsuccess=function(){resolve(r.result||null);};r.onerror=function(){reject(r.error);};});}catch(_){return null;}}
  async function saveResponse(url,payload){try{var db=await offlineDb();await new Promise(function(resolve,reject){var tx=db.transaction("responses","readwrite");tx.objectStore("responses").put(payload,url);tx.oncomplete=resolve;tx.onerror=function(){reject(tx.error);};});}catch(e){console.warn("Quran cache:",e);}}

  function language() { return document.documentElement.lang === "en" ? "en" : "fa"; }
  function message(fa, en) { return language() === "en" ? en : fa; }
  function setStatus(text) { if (status) status.textContent = text; }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[ch];
    });
  }
  async function getJson(url) {
    if (window.YomQuranData) { try { return await window.YomQuranData.getJson(url); } catch (e) { console.info("Local Quran corpus unavailable; using online/cache fallback."); } }
    try {
      var response = await fetch(url, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("HTTP " + response.status);
      var payload = await response.json();
      if (payload.code !== 200 || !payload.data) throw new Error("Invalid Quran response");
      await saveResponse(url, payload);
      return payload.data;
    } catch (networkError) {
      var cached = await cachedResponse(url);
      if (cached && cached.code === 200 && cached.data) return cached.data;
      throw networkError;
    }
  }
  function renderVerses(arabic, translation) {
    var showTranslation = !translationToggle || translationToggle.checked;
    var translated = new Map(translation.ayahs.map(function (ayah) {
      return [ayah.numberInSurah, ayah.text];
    }));
    versesRoot.replaceChildren();
    arabic.ayahs.forEach(function (ayah) {
      var article = document.createElement("article");
      article.className = "quran-verse";
      article.id = "quran-ayah-" + ayah.numberInSurah;
      var translatedText = translated.get(ayah.numberInSurah);
      article.innerHTML =
        '<div class="quran-verse-head"><span class="quran-verse-number">' + ayah.numberInSurah + '</span><span>' +
        escapeHtml(ayah.juz ? message("جزء ", "Juz ") + ayah.juz : "") + '</span></div>' +
        '<div class="quran-arabic" lang="ar">' + escapeHtml(ayah.text) + '</div>' +
        '<div class="quran-translation" lang="fa"' + (showTranslation ? "" : " hidden") + '>' +
        escapeHtml(translatedText || message("ترجمه در دسترس نیست.", "Translation unavailable.")) + '</div>';
      var similarButton = document.createElement("button");
      similarButton.type = "button";
      similarButton.className = "quran-similar-btn";
      similarButton.textContent = message("آیات مشابه", "Similar verses");
      article.appendChild(similarButton);
      versesRoot.appendChild(article);
    });
  }
  async function loadSurahFromOfflineCorpus(number) {
    var urls=[api+"/quran/"+arabicEdition,api+"/quran/"+translationEdition];
    var cached=await Promise.all(urls.map(cachedResponse));
    if(!cached[0]||!cached[1]||!cached[0].data||!cached[1].data) return false;
    var ar=(cached[0].data.surahs||[]).find(function(s){return s.number===number;});
    var fa=(cached[1].data.surahs||[]).find(function(s){return s.number===number;});
    if(!ar||!fa||ar.ayahs.length!==fa.ayahs.length) return false;
    renderVerses(ar,fa);
    setStatus(message("نمایش از نسخهٔ ذخیره‌شدهٔ آفلاین · "+ar.ayahs.length+" آیه","Showing saved offline text · "+ar.ayahs.length+" verses"));
    return true;
  }
  async function loadSurah(number) {
    var current = ++requestId;
    versesRoot.innerHTML = '<div class="quran-loading">' + message("در حال دریافت آیات…", "Loading verses…") + '</div>';
    setStatus(message("در حال بارگذاری متن عربی و ترجمهٔ معزی…", "Loading Arabic text and Moezzi translation…"));
    try {
      var editions = encodeURIComponent(arabicEdition + "," + translationEdition);
      var data = await getJson(api + "/surah/" + number + "/editions/" + editions);
      if (current !== requestId) return;
      if (!Array.isArray(data) || data.length !== 2) throw new Error("Edition response incomplete");
      var arabic = data.find(function (item) { return item.edition.identifier === arabicEdition; });
      var translation = data.find(function (item) { return item.edition.identifier === translationEdition; });
      if (!arabic || !translation || arabic.ayahs.length !== translation.ayahs.length) throw new Error("Verse alignment failed");
      renderVerses(arabic, translation);
      setStatus(message("ترجمهٔ محمدکاظم معزی · " + arabic.ayahs.length + " آیه", "Mohammad Kazem Moezzi translation · " + arabic.ayahs.length + " verses"));
    } catch (error) {
      if (current !== requestId) return;
      versesRoot.replaceChildren();
      setStatus(message("دریافت قرآن ممکن نشد. اتصال اینترنت را بررسی کنید و دوباره سوره را انتخاب کنید.", "Could not load Quran. Check your internet connection and select the surah again."));
      console.error("Quran reader:", error);
    }
  }

  function normalizeArabic(text) {
    return String(text || "").toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
      .replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/[ـ۞۩]/g, "").replace(/[^\u0600-\u06FF\s]/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function tokens(text) {
    var stop = new Set(["من","في","على","الى","عن","ما","لا","ان","إن","هو","هي","و","يا","قد","ثم","او","كل","كان","لم","لن","له","به","هذا","هذه"]);
    return normalizeArabic(text).split(" ").filter(function (word) { return word.length > 1 && !stop.has(word); });
  }
  function loadAllVerses() {
    if (!allVersesPromise) {
      // Read the bundled, validated Quran corpus directly. This avoids depending
      // on two separate API-shaped requests when the app is running in Android.
      allVersesPromise = (window.YomQuranData && typeof window.YomQuranData.loadCorpus === "function"
        ? window.YomQuranData.loadCorpus().then(function (corpus) {
            var out = [];
            (corpus.surahs || []).forEach(function (surah) {
              (surah.ayahs || []).forEach(function (ayah) {
                out.push({ surahNumber:surah.number, surahName:surah.name, ayahNumber:ayah.numberInSurah,
                  arabic:ayah.text, translation:ayah.translation });
              });
            });
            if (out.length !== 6236) throw new Error("Bundled Quran corpus must contain 6,236 verses");
            return out;
          })
        : Promise.all([
            getJson(api + "/quran/" + arabicEdition),
            getJson(api + "/quran/" + translationEdition)
          ]).then(function (sets) {
            var ar = sets[0].surahs || [], fa = sets[1].surahs || [], out = [];
            if (ar.length !== 114 || fa.length !== 114) throw new Error("Complete Quran corpus is required");
            ar.forEach(function (surah, index) {
              var translatedSurah = fa[index];
              if (!translatedSurah || translatedSurah.number !== surah.number ||
                  !Array.isArray(surah.ayahs) || !Array.isArray(translatedSurah.ayahs) ||
                  translatedSurah.ayahs.length !== surah.ayahs.length) throw new Error("Arabic and translation are not aligned");
              surah.ayahs.forEach(function (ayah, ayahIndex) {
                out.push({ surahNumber:surah.number, surahName:surah.name, ayahNumber:ayah.numberInSurah,
                  arabic:ayah.text, translation:translatedSurah.ayahs[ayahIndex].text });
              });
            });
            if (out.length !== 6236) throw new Error("Quran corpus must contain 6,236 verses");
            return out;
          })
      ).catch(function (error) { allVersesPromise = null; throw error; });
    }
    return allVersesPromise;
  }
  function showResults(title, items, emptyText, targetRoot) {
    var root = targetRoot || document.getElementById("quran-search-results");
    if (!root) return;
    root.hidden = false;
    root.replaceChildren();
    var heading = document.createElement("p");
    heading.className = "hint";
    heading.textContent = title;
    root.appendChild(heading);
    if (!items.length) {
      var empty = document.createElement("p"); empty.className = "quran-loading"; empty.textContent = emptyText; root.appendChild(empty); return;
    }
    items.forEach(function (item) {
      var card = document.createElement("div"); card.className = "quran-result quran-result-clickable";
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", message("رفتن به آیه " + item.surahNumber + ":" + item.ayahNumber, "Go to verse " + item.surahNumber + ":" + item.ayahNumber));
      card.addEventListener("click", function () { navigateToVerse(item); });
      card.addEventListener("keydown", function (event) { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); navigateToVerse(item); } });
      card.innerHTML = '<div class="quran-result-ref">' + escapeHtml(item.surahName) + ' · ' + item.surahNumber + ':' + item.ayahNumber + '</div>' +
        '<div class="quran-result-ar" lang="ar">' + escapeHtml(item.arabic) + '</div>' +
        '<div class="quran-result-fa" lang="fa">' + escapeHtml(item.translation) + '</div>';
      root.appendChild(card);
    });
  }
  async function navigateToVerse(item) {
    if (!select || !item) return;
    select.value = String(item.surahNumber);
    await loadSurah(Number(item.surahNumber));
    var target = document.getElementById("quran-ayah-" + item.ayahNumber);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.remove("quran-verse-highlight");
    void target.offsetWidth;
    target.classList.add("quran-verse-highlight");
    setStatus(message("آیهٔ " + item.surahNumber + ":" + item.ayahNumber + " نمایش داده شد.", "Opened verse " + item.surahNumber + ":" + item.ayahNumber + "."));
  }
  async function searchQuran() {
    var input = document.getElementById("quran-search-input");
    var query = input ? input.value.trim() : "";
    if (!query) { setStatus(message("لطفاً کلمه یا عبارت موردنظر را بنویسید.", "Enter a word or phrase to search.")); return; }
    var root = document.getElementById("quran-search-results");
    if (root) { root.hidden = false; root.textContent = message("در حال جست‌وجو در کل قرآن…", "Searching the whole Quran…"); }
    try {
      var all = await loadAllVerses(), q = normalizeArabic(query);
      var matches = all.filter(function (v) { return normalizeArabic(v.arabic).includes(q) || normalizeArabic(v.translation).includes(q); });
      showResults(message("نتایج جست‌وجو (" + matches.length + " آیه)", "Search results (" + matches.length + " verses)"), matches.slice(0, 100),
        message("نتیجه‌ای پیدا نشد.", "No results found."));
      if (matches.length > 100) setStatus(message("۱۰۰ نتیجهٔ نخست نمایش داده شد؛ " + matches.length + " نتیجه پیدا شد.", "Showing first 100 of " + matches.length + " results."));
    } catch (error) { setStatus(message("جست‌وجو انجام نشد؛ اتصال اینترنت را بررسی کنید.", "Search failed. Check your internet connection.")); console.error(error); }
  }
  async function findSimilar(source, targetRoot) {
    var root = targetRoot || document.getElementById("quran-search-results");
    var currentSurah = Number(source && source.surahNumber);
    var currentAyah = Number(source && source.ayahNumber);
    if (root) { root.hidden = false; root.textContent = message("در حال جست‌وجوی آیات مشابه در متن کامل قرآن…", "Searching the full Quran for similar verses…"); }
    setStatus(message("در حال مقایسهٔ واژگان آیه با ۶۲۳۶ آیهٔ قرآن…", "Comparing this verse with all 6,236 Quran verses…"));
    try {
      var all = await loadAllVerses();
      var sourceSet = new Set(tokens(source && source.arabic));
      if (sourceSet.size < 2) {
        showResults(message("آیات مشابه", "Similar verses"), [], message("واژگان کافی برای مقایسهٔ این آیه وجود ندارد.", "This verse does not contain enough distinct words to compare."), root);
        setStatus(message("برای این آیه واژگان کافی جهت مقایسه پیدا نشد.", "Not enough distinct words were found to compare this verse."));
        return;
      }
      var scored = all.filter(function (v) {
        return !(v.surahNumber === currentSurah && v.ayahNumber === currentAyah);
      }).map(function (v) {
        var set = new Set(tokens(v.arabic)), common = 0;
        sourceSet.forEach(function (word) { if (set.has(word)) common++; });
        var union = sourceSet.size + set.size - common;
        return { verse:v, score:union ? common / union : 0, common:common };
      }).filter(function (x) { return x.common >= 2; })
        .sort(function (a,b) { return b.score-a.score || b.common-a.common; })
        .slice(0,20);
      showResults(message("آیات مشابه از نظر واژگان (" + scored.length + " نتیجه)", "Lexically similar verses (" + scored.length + " results)"),
        scored.map(function (x) { return x.verse; }),
        message("آیهٔ دیگری با دست‌کم دو واژهٔ مشترک پیدا نشد.", "No other verse with at least two shared words was found."), root);
      setStatus(message(scored.length + " آیهٔ مشابه بر اساس واژگان متن عربی پیدا شد.", scored.length + " lexically similar verses found."));
    } catch (error) {
      showResults(message("جست‌وجوی آیات مشابه انجام نشد", "Similar-verse search failed"), [],
        message("متن کامل قرآن در دسترس نیست. برنامه را یک‌بار ببندید و باز کنید؛ اگر مشکل ادامه داشت، نسخهٔ جدید را نصب کنید.", "The full Quran text is unavailable. Restart the app; if the problem continues, install the updated version."), root);
      setStatus(message("جست‌وجوی آیات مشابه ناموفق بود؛ جزئیات خطا ثبت شد.", "Similar-verse search failed; error details were logged."));
      console.error("Quran similar-verse search:", error);
    }
  }

  async function init() {
    if (!select || !versesRoot) return;
    try {
      surahs = await getJson(api + "/surah");
      select.replaceChildren();
      surahs.forEach(function (surah) {
        var option = document.createElement("option");
        option.value = surah.number;
        option.textContent = surah.number + " · " + surah.name + " — " + surah.englishName;
        select.appendChild(option);
      });
      select.addEventListener("change", function () { loadSurah(Number(select.value)); });
      if (!versesRoot.dataset.similarBound) {
        versesRoot.dataset.similarBound = "1";
        versesRoot.addEventListener("click", function (event) {
          var button = event.target.closest(".quran-similar-btn");
          if (!button || !versesRoot.contains(button) || button.disabled) return;
          var article = button.closest(".quran-verse");
          var arabicText = article && article.querySelector(".quran-arabic");
          if (!article || !arabicText || !select.value) return;
          var ayahNumber = Number((article.id || "").replace("quran-ayah-", ""));
          if (!ayahNumber) return;
          // Keep the result list attached to the verse whose button was pressed.
          versesRoot.querySelectorAll(".quran-similar-btn.is-active").forEach(function (other) {
            if (other !== button) {
              other.classList.remove("is-active");
              other.setAttribute("aria-expanded", "false");
              var oldResults = other.nextElementSibling;
              if (oldResults && oldResults.classList.contains("quran-inline-similar-results")) oldResults.remove();
            }
          });
          var inlineResults = button.nextElementSibling;
          if (!inlineResults || !inlineResults.classList.contains("quran-inline-similar-results")) {
            inlineResults = document.createElement("div");
            inlineResults.className = "quran-inline-similar-results quran-search-results";
            button.insertAdjacentElement("afterend", inlineResults);
          }
          button.classList.add("is-active");
          button.setAttribute("aria-expanded", "true");
          button.disabled = true;
          button.textContent = message("در حال جست‌وجو…", "Searching…");
          findSimilar({ surahNumber:Number(select.value), ayahNumber:ayahNumber, arabic:arabicText.textContent }, inlineResults)
            .finally(function () {
              button.disabled = false;
              button.textContent = message("آیات مشابه", "Similar verses");
            });
        });
      }
      var searchButton = document.getElementById("quran-search-button");
      var searchInput = document.getElementById("quran-search-input");
      if (searchButton) searchButton.addEventListener("click", searchQuran);
      if (searchInput) searchInput.addEventListener("keydown", function (event) { if (event.key === "Enter") searchQuran(); });
      var similarMode = document.getElementById("quran-similar-mode");
      if (similarMode) similarMode.addEventListener("click", function () {
        var firstAyah = versesRoot.querySelector(".quran-verse");
        var arabicText = firstAyah && firstAyah.querySelector(".quran-arabic");
        if (!firstAyah || !arabicText || !select.value) {
          setStatus(message("ابتدا یک سوره را بارگذاری کنید.", "Load a surah first."));
          return;
        }
        findSimilar({
          surahNumber: Number(select.value),
          ayahNumber: Number(firstAyah.id.replace("quran-ayah-", "")),
          arabic: arabicText.textContent
        });
      });
      if (translationToggle) translationToggle.addEventListener("change", function () {
        versesRoot.querySelectorAll(".quran-translation").forEach(function (el) { el.hidden = !translationToggle.checked; });
      });
      loadSurah(1);
    } catch (error) {
      setStatus(message("فهرست سوره‌ها بارگذاری نشد؛ اتصال اینترنت را بررسی کنید.", "Could not load surah list. Check your internet connection."));
      console.error("Quran surah list:", error);
    }
  }
  window.SE_QuranReader = { navigateToVerse: navigateToVerse, loadAllVerses: loadAllVerses };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
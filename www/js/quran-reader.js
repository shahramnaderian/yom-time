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

  function language() { return document.documentElement.lang === "en" ? "en" : "fa"; }
  function message(fa, en) { return language() === "en" ? en : fa; }
  function setStatus(text) { if (status) status.textContent = text; }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[ch];
    });
  }
  async function getJson(url) {
    var response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("HTTP " + response.status);
    var payload = await response.json();
    if (payload.code !== 200 || !payload.data) throw new Error("Invalid Quran response");
    return payload.data;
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
      var translatedText = translated.get(ayah.numberInSurah);
      article.innerHTML =
        '<div class="quran-verse-head"><span class="quran-verse-number">' + ayah.numberInSurah + '</span><span>' +
        escapeHtml(ayah.juz ? message("جزء ", "Juz ") + ayah.juz : "") + '</span></div>' +
        '<div class="quran-arabic" lang="ar">' + escapeHtml(ayah.text) + '</div>' +
        '<div class="quran-translation" lang="fa"' + (showTranslation ? "" : " hidden") + '>' +
        escapeHtml(translatedText || message("ترجمه در دسترس نیست.", "Translation unavailable.")) + '</div>';
      versesRoot.appendChild(article);
    });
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
      if (translationToggle) translationToggle.addEventListener("change", function () {
        versesRoot.querySelectorAll(".quran-translation").forEach(function (el) { el.hidden = !translationToggle.checked; });
      });
      loadSurah(1);
    } catch (error) {
      setStatus(message("فهرست سوره‌ها بارگذاری نشد؛ اتصال اینترنت را بررسی کنید.", "Could not load surah list. Check your internet connection."));
      console.error("Quran surah list:", error);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
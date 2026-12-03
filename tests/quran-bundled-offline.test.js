const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const corpusPath = path.join(root, "www", "data", "quran-corpus.json");
const corpus = JSON.parse(fs.readFileSync(corpusPath, "utf8"));
const adapterSource = fs.readFileSync(path.join(root, "www", "js", "quran-data.js"), "utf8");

function createAdapter() {
  const requested = [];
  const context = {
    console,
    fetch: async (url) => {
      requested.push(url);
      assert.equal(url, "./data/quran-corpus.json", "the adapter must load only its bundled corpus");
      return { ok: true, json: async () => corpus };
    }
  };
  context.window = context;
  vm.runInNewContext(adapterSource, context, { filename: "quran-data.js" });
  return { api: context.YomQuranData, requested };
}

test("bundled Quran corpus has all 114 surahs and 6,236 aligned ayahs", () => {
  assert.equal(corpus.version, 1);
  assert.equal(corpus.surahs.length, 114);
  let count = 0;
  corpus.surahs.forEach((surah, index) => {
    assert.equal(surah.number, index + 1);
    assert.ok(Array.isArray(surah.ayahs));
    surah.ayahs.forEach((ayah, ayahIndex) => {
      assert.equal(ayah.numberInSurah, ayahIndex + 1);
      assert.ok(typeof ayah.text === "string" && ayah.text.trim());
      assert.ok(typeof ayah.translation === "string" && ayah.translation.trim());
      count += 1;
    });
  });
  assert.equal(count, 6236);
  assert.ok(corpus.metadata?.arabic?.license);
  assert.ok(corpus.metadata?.translation?.license);
});

test("shared Quran adapter serves surah list, Arabic, translation and individual surahs locally", async () => {
  const { api, requested } = createAdapter();

  const list = await api.getJson("https://api.alquran.cloud/v1/surah");
  assert.equal(list.length, 114);
  assert.equal(list[0].number, 1);
  assert.equal(list[113].number, 114);

  const arabic = await api.getJson("https://api.alquran.cloud/v1/quran/quran-uthmani");
  const persian = await api.getJson("https://api.alquran.cloud/v1/quran/fa.moezzi");
  assert.equal(arabic.surahs.length, 114);
  assert.equal(persian.surahs.length, 114);
  assert.equal(arabic.surahs[1].ayahs.length, persian.surahs[1].ayahs.length);
  assert.equal(arabic.surahs[1].ayahs[0].text, corpus.surahs[1].ayahs[0].text);
  assert.equal(persian.surahs[1].ayahs[0].text, corpus.surahs[1].ayahs[0].translation);

  const individual = await api.getJson("https://api.alquran.cloud/v1/surah/2/editions/quran-uthmani%2Cfa.moezzi");
  assert.equal(individual.length, 2);
  assert.equal(individual[0].ayahs.length, individual[1].ayahs.length);
  assert.equal(individual[0].ayahs.length, corpus.surahs[1].ayahs.length);
  assert.deepEqual(requested, ["./data/quran-corpus.json"]);
});

test("Quran reader and lexical assistant prefer the bundled adapter before remote fetch", () => {
  const reader = fs.readFileSync(path.join(root, "www", "js", "quran-reader.js"), "utf8");
  const assistant = fs.readFileSync(path.join(root, "www", "js", "quran-assistant.js"), "utf8");
  const index = fs.readFileSync(path.join(root, "www", "index.html"), "utf8");
  const serviceWorker = fs.readFileSync(path.join(root, "www", "sw.js"), "utf8");

  assert.match(reader, /window\.YomQuranData[\s\S]{0,100}getJson\(url\)/);
  assert.match(reader, /window\.YomQuranData\.loadCorpus\(\)/);
  assert.match(assistant, /window\.YomQuranData[\s\S]{0,100}getJson\(url\)/);
  assert.match(index, /<script src="js\/quran-data\.js"><\/script>/);
  assert.match(serviceWorker, /'data\/quran-corpus\.json'/);
  assert.ok(serviceWorker.includes("'data/QURAN-NOTICE.txt'"));
  const notice = fs.readFileSync(path.join(root, "www", "data", "QURAN-NOTICE.txt"), "utf8");
  assert.match(notice, /Tanzil Project/);
  assert.match(notice, /Creative Commons Attribution 3.0/);
  assert.match(notice, /Mohammad Kazem Moezzi/);
});

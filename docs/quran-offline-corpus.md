# Bundled Quran corpus format

The shared adapter reads `www/data/quran-corpus.json` before the existing network/IndexedDB fallback.

Required JSON shape:
```json
{
  "version": 1,
  "meta": {
    "source": "Verified source name and URL",
    "attribution": "Required attribution and license reference",
    "arabicEdition": "quran-uthmani",
    "translationEdition": "fa.moezzi"
  },
  "surahs": [
    {
      "number": 1,
      "name": "الفاتحة",
      "englishName": "Al-Fatihah",
      "ayahs": [
        {"number": 1, "numberInSurah": 1, "text": "Arabic", "translation": "Persian", "juz": 1}
      ]
    }
  ]
}
```

Validation requires 114 surahs, exactly 6,236 ayahs, canonical ordering, and a non-empty Arabic text plus aligned translation for every ayah.

## Rights gate
Do not commit a translation corpus until redistribution permission for inclusion in an installable app is documented. Public availability on a website is not a redistribution license. Record the source, version, attribution, and license evidence in metadata.

## Acceptance test
A clean install in airplane mode must display every surah and support full-text search, similar-verse lookup, and the lexical assistant without network requests.

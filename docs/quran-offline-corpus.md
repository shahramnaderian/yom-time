# Bundled Quran corpus

The application bundles `www/data/quran-corpus.json` and loads it through `www/js/quran-data.js`. The reader and lexical assistant use the shared adapter before any network fallback. The service worker precaches both the corpus and `www/data/QURAN-NOTICE.txt`.

## Data shape

The current corpus uses `version`, `metadata`, and `surahs`:
- Arabic: Tanzil Uthmani text, source and attribution recorded in `metadata.arabic`.
- Persian: `fa.moezzi`, attributed to Mohammad Kazem Moezzi; its rights information is recorded in `metadata.translation`.
- 114 ordered surahs and 6,236 ordered ayahs.

The adapter validates the surah count, ayah ordering, non-empty Arabic text and translation, and total ayah count.

## Rights and attribution

See `www/data/QURAN-NOTICE.txt` for the attribution and license notices shipped with the app.

Tanzil's Arabic text license permits verbatim redistribution in applications with attribution and a link to Tanzil; it does not permit changing the text. The Persian translations page states that translations are for non-commercial use and that other use requires permission from the translator or publisher. The current corpus metadata records a maintainer confirmation of permission for Yom Time. Keep the written evidence in project records, particularly before any commercial distribution.

Sources:
- https://tanzil.net/docs/Text_License
- https://tanzil.net/trans/

## Acceptance tests

- Validate all 114 surahs and 6,236 aligned ayahs.
- Exercise local adapter endpoints for the surah list, Arabic Quran, Persian translation and an individual surah.
- Verify reader and assistant prefer the local adapter and the service worker caches the corpus and notice.
- A clean install in airplane mode must display every surah and support full-text search, similar-verse lookup and lexical assistant without network requests. Physical device verification is still required for the last criterion.

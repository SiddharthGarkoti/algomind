"""
AlgoMind Voice Package (copied from IMAIRA+).
Includes:
  - tts_engine.py         (Edge TTS neural voices + text sanitizer + caching)
  - stt_engine.py         (Dialect-neutral Gemini STT + glossary check)
  - accent_normalizer.py  (Sub-5ms N-gram Soundex/Metaphone/RapidFuzz phonic engine)
  - normalizer.py         (Accent substitution matrix + Double Metaphone normalizer)
  - glossary.py           (Hard-coded technical word glossary & suggestions)
  - catalog.py            (Hard-coded PHONETIC_CORRECTIONS & question keyword catalog)
"""

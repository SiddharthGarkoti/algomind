"""
speech.py — Unified STT/TTS facade backed by the copied IMAIRA+ voice package
in `ai_engine/voice/`:
  - voice/tts_engine.py         (Edge TTS neural voices + sanitizer + caching)
  - voice/stt_engine.py         (Gemini dialect-neutral STT + glossary check)
  - voice/accent_normalizer.py  (Sub-5ms N-gram Soundex/Metaphone/RapidFuzz phonic engine)
  - voice/normalizer.py         (Accent substitution matrix + Double Metaphone normalizer)
  - voice/glossary.py           (Hard-coded technical word glossary & suggestions)
  - voice/catalog.py            (Hard-coded PHONETIC_CORRECTIONS & keyword catalog)
"""

import os
import re
import uuid
from pathlib import Path

from django.conf import settings

from .voice.tts_engine import (
    INTERVIEWER_PROFILES,
    sanitize_interview_text,
    synthesize_interviewer_speech,
)
from .voice.accent_normalizer import normalize_accent_transcript
from .voice.normalizer import PhoneticNormalizer
from .voice.glossary import find_possible_corrections

try:
    from groq import Groq
    HAS_GROQ = True
except ImportError:
    HAS_GROQ = False

try:
    from .voice.stt_engine import transcribe_candidate_speech
    HAS_IMAIRA_STT = True
except Exception:
    HAS_IMAIRA_STT = False

SUPPORTED_AUDIO_EXTS = {'.wav', '.mp3', '.m4a', '.webm', '.ogg', '.flac', '.aac'}
_PHONETIC_NORMALIZER = PhoneticNormalizer()


def _apply_phonic_and_glossary(raw_transcript: str) -> dict:
    """Run IMAIRA+'s accent phonic normalizer + technical glossary suggestions."""
    text = (raw_transcript or '').strip()
    if not text:
        return {'transcript': '', 'raw_transcript': '', 'replacements': [], 'corrections': []}

    normalized, replacements = normalize_accent_transcript(text)
    deep_normalized, deep_repls = _PHONETIC_NORMALIZER.normalize(normalized)
    # Prefer deep normalized output while keeping full replacement trace
    final_text = deep_normalized or normalized
    all_repls = list(replacements) + [
        r for r in deep_repls if r not in replacements
    ]
    suggestions = find_possible_corrections(final_text)
    return {
        'transcript': final_text,
        'raw_transcript': text,
        'replacements': all_repls,
        'corrections': suggestions,
    }


def _humanize_for_speech(text: str) -> str:
    """Turn technical notation and markdown into smooth, natural spoken English."""
    s = str(text or '')
    s = re.sub(r'\bO\(\s*1\s*\)', 'O of 1', s)
    s = re.sub(r'\bO\(\s*n\s*\^\s*2\s*\)|O\(\s*n²\s*\)', 'O of n squared', s)
    s = re.sub(r'\bO\(\s*n\s*log\s*n\s*\)', 'O of n log n', s, flags=re.IGNORECASE)
    s = re.sub(r'\bO\(\s*log\s*n\s*\)', 'O of log n', s, flags=re.IGNORECASE)
    s = re.sub(r'\bO\(\s*n\s*\)', 'O of n', s)
    s = re.sub(r'\bO\(\s*([A-Za-z+\s]+?)\s*\)', r'O of \1', s)
    # Remove markdown bullets/numbering prefixes so voice flows naturally
    s = re.sub(r'^\s*[-*•]\s+', '', s, flags=re.MULTILINE)
    s = re.sub(r'^\s*\d+[.)]\s+', '', s, flags=re.MULTILINE)
    return sanitize_interview_text(s)


def synthesize_speech(text: str, voice: str = 'milo', pacing: float = 1.04) -> dict:
    voice_key = (voice or 'milo').lower().strip()
    if voice_key not in INTERVIEWER_PROFILES:
        voice_key = 'milo'

    clean_text = _humanize_for_speech(text)
    if not clean_text:
        return {'success': False, 'audio_url': None, 'clean_text': '', 'fallback_to_client': True}
    if len(clean_text) > 1800:
        clean_text = clean_text[:1800].rsplit(' ', 1)[0] + '.'

    # skip_mastering=True avoids slow FFmpeg subprocess so audio starts fast
    result = synthesize_interviewer_speech(
        clean_text,
        interviewer_name=voice_key,
        pacing=str(pacing),
        skip_mastering=True,
    )
    result.setdefault('clean_text', clean_text)
    return result


def transcribe_speech(uploaded_file, context: str = '') -> dict:
    temp_dir = Path(settings.MEDIA_ROOT) / 'voice_questions'
    temp_dir.mkdir(parents=True, exist_ok=True)

    ext = Path(getattr(uploaded_file, 'name', '') or 'audio.webm').suffix.lower()
    if ext not in SUPPORTED_AUDIO_EXTS:
        ext = '.webm'
    temp_path = temp_dir / f"q_{uuid.uuid4().hex[:10]}{ext}"

    try:
        with open(temp_path, 'wb') as f:
            for chunk in uploaded_file.chunks():
                f.write(chunk)

        if temp_path.stat().st_size < 200:
            return {'success': False, 'transcript': '', 'fallback_to_client': True, 'error': 'Audio clip too short.'}

        # 1. Primary: Groq Whisper + IMAIRA+ phonic & glossary pipeline
        groq_key = getattr(settings, 'GROQ_API_KEY', '') or os.getenv('GROQ_API_KEY', '')
        if HAS_GROQ and groq_key:
            try:
                client = Groq(api_key=groq_key)
                prompt = (
                    f"Technical DSA question about {context}. Preserve algorithm names, "
                    "data structures, Big-O notation, and variable names verbatim."
                    if context else
                    "Technical DSA question. Preserve algorithm names, data structures, and Big-O terms verbatim."
                )
                with open(temp_path, 'rb') as audio_fh:
                    result = client.audio.transcriptions.create(
                        file=(temp_path.name, audio_fh.read()),
                        model='whisper-large-v3-turbo',
                        language='en',
                        prompt=prompt,
                        temperature=0.0,
                    )
                raw = (getattr(result, 'text', '') or '').strip()
                if raw:
                    post = _apply_phonic_and_glossary(raw)
                    return {
                        'success': True,
                        **post,
                        'word_count': len(post['transcript'].split()),
                        'engine': 'groq-whisper+imaira-phonic',
                    }
            except Exception:
                pass

        # 2. Secondary: Copied IMAIRA+ Gemini STT engine + phonic & glossary pipeline
        gemini_key = getattr(settings, 'GEMINI_API_KEY', '') or os.getenv('GEMINI_API_KEY', '')
        if HAS_IMAIRA_STT and gemini_key:
            try:
                res = transcribe_candidate_speech(str(temp_path), question_context=context)
                raw = (res.get('transcript') or '').strip()
                if raw:
                    post = _apply_phonic_and_glossary(raw)
                    return {
                        'success': True,
                        **post,
                        'word_count': len(post['transcript'].split()),
                        'engine': 'imaira-gemini+phonic',
                    }
            except Exception:
                pass

        return {
            'success': False,
            'transcript': '',
            'fallback_to_client': True,
            'error': 'Server STT unavailable; using browser speech recognition.',
        }
    finally:
        try:
            temp_path.unlink(missing_ok=True)
        except Exception:
            pass

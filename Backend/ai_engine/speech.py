"""
speech.py — AlgoMind STT & TTS engine ported from IMAIRA+.

TTS:
  - Primary: Edge TTS neural human voices (cached MP3s in MEDIA_ROOT/audio_cache)
  - Text sanitizer adapted from IMAIRA+ (strips markdown, code blocks, XML/SSML, operators)
  - Fallback: returns fallback_to_client=True + clean_text for browser speechSynthesis

STT:
  - Primary: Groq Whisper (whisper-large-v3-turbo) using AlgoMind's GROQ_API_KEY
  - Secondary: Gemini Files API (google-genai) using IMAIRA+'s dialect-neutral prompt
  - Fallback: returns fallback_to_client=True for browser SpeechRecognition
"""

import asyncio
import hashlib
import os
import re
import uuid
from pathlib import Path

from django.conf import settings

try:
    import edge_tts
    HAS_EDGE_TTS = True
except ImportError:
    HAS_EDGE_TTS = False

try:
    from groq import Groq
    HAS_GROQ = True
except ImportError:
    HAS_GROQ = False

try:
    from google import genai
    HAS_GENAI = True
except ImportError:
    HAS_GENAI = False


VOICE_PROFILES = {
    'milo': {
        'name': 'Milo',
        'neural_voice': 'en-IN-PrabhatNeural',
        'bcp47': 'en-IN',
    },
    'kabir': {
        'name': 'Kabir',
        'neural_voice': 'en-IN-PrabhatNeural',
        'bcp47': 'en-IN',
    },
    'payal': {
        'name': 'Payal',
        'neural_voice': 'en-IN-NeerjaExpressiveNeural',
        'bcp47': 'en-IN',
    },
    'arthur': {
        'name': 'Arthur',
        'neural_voice': 'en-GB-ThomasNeural',
        'bcp47': 'en-GB',
    },
    'david': {
        'name': 'David',
        'neural_voice': 'en-US-ChristopherNeural',
        'bcp47': 'en-US',
    },
    'charlotte': {
        'name': 'Charlotte',
        'neural_voice': 'en-GB-MaisieNeural',
        'bcp47': 'en-GB',
    },
}

SUPPORTED_AUDIO_EXTS = {'.wav', '.mp3', '.m4a', '.webm', '.ogg', '.flac', '.aac'}


def sanitize_speech_text(text: str) -> str:
    """Clean markdown, code blocks, XML/SSML, and code operators for natural TTS."""
    if not text:
        return ''
    clean = re.sub(r'<\?xml[^>]*\?>', ' ', text, flags=re.IGNORECASE)
    clean = re.sub(
        r'</?(?:speak|voice|prosody|mstts:[^>]+|audio|break|emphasis|lang|phoneme|say-as|sub|p|s)[^>]*>',
        ' ',
        clean,
        flags=re.IGNORECASE,
    )
    clean = re.sub(r'<[^>]+>', ' ', clean)
    clean = re.sub(r'```[\s\S]*?```', ' code block omitted. ', clean)
    clean = re.sub(r'`([^`]*)`', r'\1', clean)
    clean = re.sub(r'[*_#~\[\]()\\<>=|{}]', ' ', clean)
    clean = re.sub(r'&(?:[a-z\d]+|#\d+|#x[a-f\d]+);', ' ', clean)
    clean = re.sub(r'https?://\S+', '', clean)
    clean = re.sub(r'\s+([.,?!:;])', r'\1', clean)
    clean = re.sub(r'\.{2,}', '.', clean)
    clean = re.sub(r'\s+', ' ', clean).strip()
    return clean


async def _run_edge_tts(clean_text: str, voice_name: str, output_path: str, rate_str: str = '+0%'):
    communicate = edge_tts.Communicate(clean_text, voice_name, rate=rate_str)
    await communicate.save(output_path)


def synthesize_speech(text: str, voice: str = 'milo', pacing: float = 1.0) -> dict:
    clean_text = sanitize_speech_text(text)
    if not clean_text:
        return {
            'success': False,
            'audio_url': None,
            'clean_text': '',
            'fallback_to_client': True,
        }

    # Cap length to keep synthesis fast and storage bounded
    if len(clean_text) > 1800:
        clean_text = clean_text[:1800].rsplit(' ', 1)[0] + '.'

    profile = VOICE_PROFILES.get((voice or 'milo').lower().strip(), VOICE_PROFILES['milo'])
    try:
        factor = max(0.75, min(1.35, float(pacing)))
    except (ValueError, TypeError):
        factor = 1.0
    delta = int((factor - 1.0) * 100)
    rate_str = f'+{delta}%' if delta >= 0 else f'{delta}%'

    cache_dir = Path(settings.MEDIA_ROOT) / 'audio_cache'
    cache_dir.mkdir(parents=True, exist_ok=True)
    digest = hashlib.md5(f"{profile['neural_voice']}_{rate_str}_{clean_text}".encode('utf-8')).hexdigest()
    filename = f"tts_{profile['name'].lower()}_{digest}.mp3"
    filepath = cache_dir / filename
    audio_url = f"{settings.MEDIA_URL}audio_cache/{filename}"

    if filepath.exists() and filepath.stat().st_size > 500:
        return {
            'success': True,
            'audio_url': audio_url,
            'voice': profile['name'],
            'bcp47': profile['bcp47'],
            'clean_text': clean_text,
            'engine': 'edge-tts',
            'cached': True,
        }

    if HAS_EDGE_TTS:
        try:
            asyncio.run(_run_edge_tts(clean_text, profile['neural_voice'], str(filepath), rate_str=rate_str))
            if filepath.exists() and filepath.stat().st_size > 500:
                return {
                    'success': True,
                    'audio_url': audio_url,
                    'voice': profile['name'],
                    'bcp47': profile['bcp47'],
                    'clean_text': clean_text,
                    'engine': 'edge-tts',
                    'cached': False,
                }
        except Exception:
            pass

    return {
        'success': False,
        'audio_url': None,
        'voice': profile['name'],
        'bcp47': profile['bcp47'],
        'clean_text': clean_text,
        'fallback_to_client': True,
        'error': 'Server TTS unavailable; using browser speech synthesis.',
    }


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

        # 1. Primary: Groq Whisper (already installed & configured in AlgoMind)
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
                        prompt=prompt,
                        temperature=0.0,
                    )
                transcript = (getattr(result, 'text', '') or '').strip()
                if transcript:
                    return {
                        'success': True,
                        'transcript': transcript,
                        'word_count': len(transcript.split()),
                        'engine': 'groq-whisper',
                    }
            except Exception:
                pass

        # 2. Secondary: Gemini dialect-neutral STT (exact IMAIRA+ strategy)
        gemini_key = getattr(settings, 'GEMINI_API_KEY', '') or os.getenv('GEMINI_API_KEY', '')
        if HAS_GENAI and gemini_key:
            try:
                client = genai.Client(api_key=gemini_key)
                uploaded = client.files.upload(file=str(temp_path))
                try:
                    prompt = (
                        "You are a dialect-neutral speech transcription engine for a technical tutoring session. "
                        f"Topic context: '{context}'. Transcribe verbatim, accurately capturing technical terms, "
                        "algorithms, and acronyms. Output the transcript only."
                    )
                    response = client.models.generate_content(
                        model='gemini-2.5-flash',
                        contents=[uploaded, prompt],
                    )
                    transcript = (response.text or '').strip()
                    if transcript:
                        return {
                            'success': True,
                            'transcript': transcript,
                            'word_count': len(transcript.split()),
                            'engine': 'gemini-2.5-flash',
                        }
                finally:
                    try:
                        client.files.delete(name=uploaded.name)
                    except Exception:
                        pass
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

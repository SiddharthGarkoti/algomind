import { useState, useRef, useEffect } from 'react';
import api from '../../utils/api.js';
import { API_BASE_URL } from '../../config.js';

const MEDIA_ORIGIN = (API_BASE_URL || '').replace(/\/api\/?$/, '').replace(/\/$/, '');

function humanizeTextForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\bO\(\s*1\s*\)/g, 'O of 1')
    .replace(/\bO\(\s*n\s*\^\s*2\s*\)|O\(\s*n²\s*\)/g, 'O of n squared')
    .replace(/\bO\(\s*n\s*log\s*n\s*\)/gi, 'O of n log n')
    .replace(/\bO\(\s*log\s*n\s*\)/gi, 'O of log n')
    .replace(/\bO\(\s*n\s*\)/g, 'O of n')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickNaturalEnglishVoice() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const preferredNames = [
    'Microsoft Andrew Online (Natural)',
    'Microsoft Ava Online (Natural)',
    'Microsoft Aria Online (Natural)',
    'Microsoft Brian Online (Natural)',
    'Google US English',
    'Google UK English Male',
    'Samantha',
    'Daniel',
  ];
  for (const name of preferredNames) {
    const found = voices.find((v) => v.name.includes(name) && v.lang.startsWith('en'));
    if (found) return found;
  }
  return (
    voices.find((v) => v.lang === 'en-US' && /natural|neural|online/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith('en-US')) ||
    voices.find((v) => v.lang.startsWith('en')) ||
    null
  );
}

function detectEndpoint(text) {
  const t = String(text || '').toLowerCase();
  if (/\b(hint|stuck|clue|nudge|tip)\b/.test(t)) return '/ai/hint/';
  if (/\b(debug|bug|error|wrong|fix|crash|exception|traceback)\b/.test(t)) return '/ai/debug/';
  return '/ai/explain/';
}

export default function TeachingMentorPanel({
  topic,
  isDark,
  user,
  embedded = false,
  inputRef = null,
  onTutorActivity = null,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState(null);
  const [loadingAudioIdx, setLoadingAudioIdx] = useState(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [pendingAudioUrl, setPendingAudioUrl] = useState(null);
  const [voiceNote, setVoiceNote] = useState('');

  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recognitionRef = useRef(null);
  const liveTranscriptRef = useRef('');
  const timerRef = useRef(null);
  const activeAudioElRef = useRef(null);
  const ttsCacheRef = useRef(new Map());
  const ttsAudioRef = useRef(new Map());
  const createdUrlsRef = useRef([]);
  const listRef = useRef(null);

  // Warm browser speechSynthesis voices immediately so the very first Listen click uses a natural English voice
  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.getVoices();
    const onVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
  }, []);

  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const surface = isDark ? '#121215' : '#FFFFFF';
  const surfaceLo = isDark ? '#18181B' : '#F4F4F6';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const btnBg = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg = isDark ? '#09090B' : '#18181B';
  const btnBorder = isDark ? 'none' : `1px solid ${border}`;

  const stopSpeech = () => {
    try {
      if (activeAudioElRef.current) {
        activeAudioElRef.current.pause();
        activeAudioElRef.current.currentTime = 0;
        activeAudioElRef.current = null;
      }
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch { }
    setSpeakingIdx(null);
    setLoadingAudioIdx(null);
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
    } catch { }
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch { }
    setRecording(false);
    setRecordSeconds(0);
  };

  const releaseTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    stopSpeech();
    stopRecording();
    releaseTracks();
    setMessages([]);
    setInput('');
    setPendingAudioUrl(null);
    setVoiceNote('');
  }, [topic?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      stopSpeech();
      stopRecording();
      releaseTracks();
      createdUrlsRef.current.forEach((u) => {
        try { URL.revokeObjectURL(u); } catch { }
      });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending]);

  /* Background prefetch TTS + preload actual MP3 bytes so Listen starts in 0ms */
  const fetchTtsAudioUrl = (text) => {
    const key = text.trim();
    if (!key) return Promise.resolve(null);
    if (ttsCacheRef.current.has(key)) return ttsCacheRef.current.get(key);

    const p = api.post('/ai/tts/', { text: key, voice: 'milo', pacing: 1.04 }, { skipClearCache: true })
      .then((res) => {
        if (res?.success && res?.audio_url) {
          const url = res.audio_url.startsWith('http') ? res.audio_url : `${MEDIA_ORIGIN}${res.audio_url}`;
          try {
            const pre = new Audio();
            pre.preload = 'auto';
            pre.src = url;
            pre.load();
            ttsAudioRef.current.set(key, { audio: pre, cleanText: res.clean_text || key });
          } catch { }
          return { url, cleanText: res.clean_text || key };
        }
        return { url: null, cleanText: res?.clean_text || key };
      })
      .catch(() => {
        ttsCacheRef.current.delete(key);
        return { url: null, cleanText: key };
      });

    ttsCacheRef.current.set(key, p);
    return p;
  };

  /* Zero-lag TTS: play preloaded neural MP3 immediately if ready; otherwise start fluent browser English voice in ~50ms (never stall waiting 3-5s) */
  const speakText = (text, idx) => {
    if (speakingIdx === idx || loadingAudioIdx === idx) {
      stopSpeech();
      return;
    }
    stopSpeech();
    // Clicking Listen automatically unmutes the side Audio Reply toggle
    setAutoSpeak(true);
    onTutorActivity?.({ message: 'Reading aloud.', persist: true });

    const key = text.trim();
    const speakBrowserInstant = (raw) => {
      setLoadingAudioIdx(null);
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        setVoiceNote('Audio playback is not supported in this browser.');
        setSpeakingIdx(null);
        return;
      }
      const cleaned = humanizeTextForSpeech(raw);
      if (!cleaned) { setSpeakingIdx(null); return; }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cleaned);
        utter.lang = 'en-US';
        utter.rate = 1.03;
        utter.pitch = 1.0;
        const bestVoice = pickNaturalEnglishVoice();
        if (bestVoice) utter.voice = bestVoice;
        utter.onend = () => {
          setSpeakingIdx(null);
          onTutorActivity?.({ message: 'Done.', persist: false });
        };
        utter.onerror = () => setSpeakingIdx(null);
        setSpeakingIdx(idx);
        window.speechSynthesis.speak(utter);
      } catch {
        setSpeakingIdx(null);
      }
    };

    const cachedEntry = ttsAudioRef.current.get(key);
    if (cachedEntry?.audio && cachedEntry.audio.readyState >= 2) {
      const audio = cachedEntry.audio;
      audio.currentTime = 0;
      activeAudioElRef.current = audio;
      setSpeakingIdx(idx);
      audio.onended = () => {
        activeAudioElRef.current = null;
        setSpeakingIdx(null);
        onTutorActivity?.({ message: 'Done.', persist: false });
      };
      audio.onerror = () => {
        activeAudioElRef.current = null;
        speakBrowserInstant(cachedEntry.cleanText || text);
      };
      audio.play().catch(() => {
        activeAudioElRef.current = null;
        speakBrowserInstant(cachedEntry.cleanText || text);
      });
      return;
    }

    // Kick off prefetch in background for future instant replays, and play NOW with zero delay
    fetchTtsAudioUrl(key);
    speakBrowserInstant(text);
  };

  /* STT: records audio clip + live browser preview; falls back to /api/ai/stt/ (Groq Whisper / Gemini from IMAIRA+) */
  const transcribeViaServer = async (blob) => {
    setTranscribing(true);
    try {
      const fd = new FormData();
      fd.append('audio', blob, 'question.webm');
      fd.append('context', topic?.name || '');
      const res = await api.postForm('/ai/stt/', fd);
      if (res?.success && res?.transcript) {
        setInput((prev) => (prev.trim() ? prev : res.transcript));
      }
    } catch {
      // Live SpeechRecognition transcript already populated if supported
    } finally {
      setTranscribing(false);
    }
  };

  const startRecording = async () => {
    setVoiceNote('');
    if (recording) {
      stopRecording();
      return;
    }

    liveTranscriptRef.current = '';
    let startedAny = false;

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        audioChunksRef.current = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size > 0) {
            const url = URL.createObjectURL(blob);
            createdUrlsRef.current.push(url);
            setPendingAudioUrl(url);
            // If browser live STT did not capture text, use IMAIRA+-ported backend STT
            if (!liveTranscriptRef.current.trim()) {
              transcribeViaServer(blob);
            }
          }
          releaseTracks();
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
        startedAny = true;
      } catch {
        setVoiceNote('Microphone access was blocked or unavailable.');
      }
    }

    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        const baseText = input.trim();
        rec.onresult = (event) => {
          let finalTranscript = '';
          let interimTranscript = '';
          for (let i = 0; i < event.results.length; i++) {
            const chunk = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) finalTranscript += `${chunk} `;
            else interimTranscript += chunk;
          }
          const spoken = [finalTranscript.trim(), interimTranscript.trim()].filter(Boolean).join(' ');
          liveTranscriptRef.current = spoken;
          const combined = [baseText, spoken].filter(Boolean).join(' ');
          setInput(combined);
        };
        rec.onerror = () => {
          if (!startedAny) setVoiceNote('Speech recognition unavailable. You can still type your question.');
        };
        rec.start();
        recognitionRef.current = rec;
        startedAny = true;
      } catch { }
    } else if (!startedAny) {
      setVoiceNote('Voice input is not supported in this browser. Please type your question.');
      return;
    }

    if (startedAny) {
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => setRecordSeconds((s) => s + 1), 1000);
      onTutorActivity?.({ message: 'Listening to your question.', persist: true });
    }
  };

  const handleSend = async (overrideText) => {
    if (recording) stopRecording();
    const rawText = (overrideText ?? input).trim();
    const hasAudio = Boolean(pendingAudioUrl) && overrideText === undefined;
    if (!rawText && !hasAudio) return;
    if (sending) return;

    const displayText = rawText || 'Voice question (audio attached)';
    const audioToAttach = hasAudio ? pendingAudioUrl : null;
    const promptForAi = rawText
      ? `Topic: ${topic?.name || 'DSA'}. Concept: ${topic?.theory?.title || ''}.\nStudent question: ${rawText}`
      : `Topic: ${topic?.name || 'DSA'}. Concept: ${topic?.theory?.title || ''}.\nThe student sent a voice question about this topic. Give a concise, clear explanation covering the core intuition and common pitfall.`;

    setVoiceNote('');
    setMessages((prev) => [...prev, { role: 'user', text: displayText, audioUrl: audioToAttach }]);
    if (overrideText === undefined) {
      setInput('');
      setPendingAudioUrl(null);
    }
    setSending(true);
    onTutorActivity?.({ message: `Thinking about ${topic?.name || 'your question'}...`, persist: true });

    try {
      const endpoint = detectEndpoint(rawText || topic?.name || '');
      const data = await api.post(endpoint, {
        message: promptForAi,
        mode: 'standard',
        tier: user?.plan_tier || 'basic',
      });
      const replyText = data?.response || data?.message
        || 'Focus on the core invariant first, then verify how each step moves toward the base case.';
      // Immediately warm TTS cache in the background so Listen plays with zero delay
      fetchTtsAudioUrl(replyText);
      setMessages((prev) => {
        const next = [...prev, { role: 'teacher', text: replyText }];
        if (autoSpeak) {
          const replyIndex = next.length - 1;
          setTimeout(() => speakText(replyText, replyIndex), 60);
        } else {
          onTutorActivity?.({ message: 'Reply ready.', persist: false });
        }
        return next;
      });
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'teacher', text: 'Could not reach the mentor right now. Try again in a moment.' },
      ]);
      onTutorActivity?.({ message: 'Connection paused. Try asking again.', persist: false });
    } finally {
      setSending(false);
    }
  };

  const quickPrompts = [
    'Explain the intuition simply',
    'Walk through one example',
    'What edge cases should I watch for?',
  ];

  const formatDuration = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div
      className={embedded ? 'pt-1' : 'mt-5 rounded-2xl overflow-hidden'}
      style={embedded ? undefined : { background: surface, border: `1px solid ${border}` }}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 sm:px-6 pt-4 pb-3">
        <div>
          <h3 className="text-sm font-semibold" style={{ color: textPri }}>
            Ask Question
          </h3>
          <p className="text-xs mt-0.5" style={{ color: textSec }}>
            Type or record a question about {topic?.name || 'this topic'}. Listen to replies aloud.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (autoSpeak) stopSpeech();
            setAutoSpeak((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
          style={{
            background: autoSpeak ? (isDark ? '#F4F4F5' : '#18181B') : surfaceLo,
            color: autoSpeak ? (isDark ? '#09090B' : '#FFFFFF') : textSec,
            border: `1px solid ${border}`,
          }}
          title="Automatically read teacher replies aloud"
        >
          <span className="material-symbols-outlined !text-[15px]">
            {autoSpeak ? 'volume_up' : 'volume_off'}
          </span>
          <span>{autoSpeak ? 'Audio Reply On' : 'Audio Reply Off'}</span>
        </button>
      </div>

      {/* Quick Prompts */}
      {messages.length === 0 && (
        <div className="px-5 sm:px-6 pb-1 flex flex-wrap gap-2">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => handleSend(prompt)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-gpu hover:opacity-80 whitespace-nowrap"
              style={{ background: surfaceLo, color: textSec, border: `1px solid ${border}` }}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Messages */}
      {(messages.length > 0 || sending) && (
        <div ref={listRef} className="px-5 sm:px-6 pt-2 pb-2 space-y-3 max-h-72 overflow-y-auto">
          {messages.map((m, idx) => {
            const isUser = m.role === 'user';
            const isSpeaking = speakingIdx === idx;
            return (
              <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  className="max-w-[85%] rounded-xl px-4 py-3 text-[13px] leading-relaxed"
                  style={{
                    background: isUser ? (isDark ? '#27272A' : '#18181B') : surfaceLo,
                    color: isUser ? '#F4F4F5' : textPri,
                    border: `1px solid ${isUser ? 'transparent' : border}`,
                  }}
                >
                  <p className="whitespace-pre-line">{m.text}</p>
                  {m.audioUrl && (
                    <audio controls src={m.audioUrl} className="mt-2.5 h-8 w-full max-w-[240px]" />
                  )}
                  {!isUser && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => speakText(m.text, idx)}
                        className="plan-btn-flow inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap"
                        style={{
                          background: isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                          color: isSpeaking || loadingAudioIdx === idx ? textPri : textSec,
                          border: `1px solid ${border}`,
                        }}
                      >
                        <span className="material-symbols-outlined !text-[14px]">
                          {isSpeaking ? 'stop' : loadingAudioIdx === idx ? 'hourglass_top' : 'volume_up'}
                        </span>
                        <span>{isSpeaking ? 'Stop' : loadingAudioIdx === idx ? 'Loading...' : 'Listen'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {sending && (
            <div className="flex justify-start">
              <div
                className="rounded-xl px-4 py-2.5 text-xs"
                style={{ background: surfaceLo, color: textSec, border: `1px solid ${border}` }}
              >
                Thinking...
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pending recorded audio chip */}
      {pendingAudioUrl && (
        <div
          className="mx-5 sm:mx-6 mt-2 px-3 py-2 rounded-xl flex items-center justify-between gap-3"
          style={{ background: surfaceLo, border: `1px solid ${border}` }}
        >
          <audio controls src={pendingAudioUrl} className="h-8 flex-1 min-w-0" />
          <button
            type="button"
            onClick={() => setPendingAudioUrl(null)}
            className="text-xs font-medium px-2 py-1 rounded-md cursor-pointer whitespace-nowrap"
            style={{ color: textSec, border: `1px solid ${border}` }}
          >
            Remove
          </button>
        </div>
      )}

      {transcribing && (
        <p className="px-5 sm:px-6 pt-2 text-xs" style={{ color: textSec }}>
          Transcribing audio...
        </p>
      )}
      {voiceNote && (
        <p className="px-5 sm:px-6 pt-2 text-xs" style={{ color: isDark ? '#D4A85E' : '#A16207' }}>
          {voiceNote}
        </p>
      )}

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="px-5 sm:px-6 py-4 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={startRecording}
          className="plan-btn-flow inline-flex items-center justify-center gap-1.5 px-3 h-10 rounded-lg text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
          style={{
            background: recording
              ? (isDark ? 'rgba(217,119,119,0.16)' : 'rgba(184,50,50,0.10)')
              : surfaceLo,
            color: recording ? (isDark ? '#D97777' : '#B83232') : textPri,
            border: `1px solid ${recording ? (isDark ? 'rgba(217,119,119,0.4)' : 'rgba(184,50,50,0.3)') : border}`,
          }}
          title={recording ? 'Stop recording' : 'Ask with voice'}
        >
          <span className="material-symbols-outlined !text-[16px]">
            {recording ? 'stop_circle' : 'mic'}
          </span>
          {recording ? <span className="font-mono">{formatDuration(recordSeconds)}</span> : <span>Speak</span>}
        </button>

        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={recording ? 'Listening... speak your question' : `Ask anything about ${topic?.name || 'this concept'}...`}
          className="flex-1 min-w-0 h-10 px-3.5 rounded-lg text-[13px] outline-none"
          style={{ background: surfaceLo, color: textPri, border: `1px solid ${border}` }}
        />

        <button
          type="submit"
          disabled={sending || (!input.trim() && !pendingAudioUrl)}
          className="plan-btn-flow inline-flex items-center justify-center gap-1.5 px-4 h-10 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 shrink-0 whitespace-nowrap"
          style={{ background: btnBg, color: btnFg, border: btnBorder }}
        >
          <span>Send</span>
          <span className="material-symbols-outlined !text-[15px]">send</span>
        </button>
      </form>
    </div>
  );
}

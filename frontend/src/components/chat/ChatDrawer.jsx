/**
 * ChatDrawer.jsx — Slide-in chat panel wired to real backend
 * GET /api/chat/<id>/ on open, POST to send, polls every 3s for new messages.
 */
import { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import { getInitials } from '../../utils/initials.js';

/* Play a short notification beep via Web Audio API */
function playNotifSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.35);
  } catch {}
}

function isChatSoundOn() {
  try {
    const s = JSON.parse(localStorage.getItem('algomind_notif_settings') || '{}');
    return s.chatSound === true;
  } catch { return false; }
}

const EMOJIS = ['😄','😂','🔥','💡','👍','🎉','🤔','😅','💯','🙏','😎','🤩','👾','🚀','💪','✅'];

function fmt(dateStr) {
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function ChatDrawer({ friend, onClose, isDark }) {
  const { user } = useAuth();

  const [messages,   setMessages]   = useState([]);
  const [input,      setInput]      = useState('');
  const [showEmoji,  setShowEmoji]  = useState(false);
  const [loading,    setLoading]    = useState(true);
  const [inFlight,   setInFlight]   = useState(0);
  const [sendError,  setSendError]  = useState('');

  const messagesEndRef = useRef(null);
  const inputRef       = useRef(null);
  const pollRef        = useRef(null);
  const fetchSeqRef    = useRef(0);
  const activeFriendId = useRef(friend?.id);

  const surface  = isDark ? '#141416' : '#FFFFFF';
  const surfLow  = isDark ? '#1E1E22' : '#EDEDEF';
  const border   = isDark ? 'rgba(70,69,84,0.2)' : 'rgba(0,0,0,0.08)';
  const textPri  = isDark ? '#e3e2e5' : '#0F172A';
  const textSec  = isDark ? '#908fa0' : '#64748B';

  const lastCountRef = useRef(0);

  /* Merge server messages with still-pending or failed optimistic messages so polling never wipes them */
  const mergeWithLocal = useCallback((serverMsgs, prevMsgs) => {
    const serverIds = new Set(serverMsgs.map(m => m.id));
    const localOnly = prevMsgs.filter(m =>
      (m.status === 'sending' || m.status === 'failed') &&
      !serverIds.has(m.id) &&
      // If a pending optimistic message matches a freshly saved server message from me with same text/timestamp window, drop the temp duplicate
      !(m.status === 'sending' && serverMsgs.some(s =>
        s.from === 'me' && s.text === m.text &&
        Math.abs((s.rawTs || 0) - (m.rawTs || 0)) < 15000
      ))
    );
    return [...serverMsgs, ...localOnly];
  }, []);

  /* Fetch messages from backend (always bypasses cache) */
  const fetchMessages = useCallback(async (silent = false) => {
    const fid = friend?.id;
    if (!fid) return;
    const seq = ++fetchSeqRef.current;
    if (!silent) setLoading(true);
    try {
      const data = await api.get(`/chat/${fid}/`, { noCache: true });
      // Ignore stale responses if friend changed or a newer fetch started
      if (activeFriendId.current !== fid || seq < fetchSeqRef.current) return;
      if (Array.isArray(data)) {
        const mapped = data.map(m => ({
          id:     m.id,
          from:   m.sender === user?.id ? 'me' : 'them',
          text:   m.text,
          time:   fmt(m.created_at),
          rawTs:  new Date(m.created_at).getTime(),
          status: 'sent',
        }));
        // Play sound + fire popup event if new messages arrived from the other person
        if (silent && mapped.length > lastCountRef.current) {
          const newMsgs = mapped.slice(lastCountRef.current);
          const newFromThem = newMsgs.filter(m => m.from === 'them');
          if (newFromThem.length > 0) {
            if (isChatSoundOn()) playNotifSound();
            window.dispatchEvent(new CustomEvent('algomind:chatmessage', {
              detail: {
                senderId: fid,
                sender: friend?.username ?? friend?.name ?? 'Friend',
                text: newFromThem[newFromThem.length - 1].text,
              },
            }));
          }
        }
        lastCountRef.current = mapped.length;
        setMessages(prev => mergeWithLocal(mapped, prev));
        // Clear any bell notification for this friend since we've opened & read the chat
        if (!silent) {
          window.dispatchEvent(new CustomEvent('algomind:chat-read', { detail: { friendId: fid } }));
        }
      }
    } catch { /* keep existing messages on polling jitter */ }
    finally {
      if (!silent && activeFriendId.current === fid) setLoading(false);
    }
  }, [friend?.id, friend?.username, friend?.name, user?.id, mergeWithLocal]);

  /* On open / friend switch: reset buffers, fetch immediately, start 3s poll */
  useEffect(() => {
    activeFriendId.current = friend?.id;
    lastCountRef.current = 0;
    fetchSeqRef.current = 0;
    setMessages([]);
    setSendError('');
    setInput('');
    setShowEmoji(false);
    fetchMessages(false);
    inputRef.current?.focus();
    clearInterval(pollRef.current);
    pollRef.current = setInterval(() => {
      if (document.visibilityState === 'visible') fetchMessages(true);
    }, 3000);
    return () => clearInterval(pollRef.current);
  }, [friend?.id, fetchMessages]);

  /* Scroll to bottom when messages change */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessageText = async (text, existingOptId = null) => {
    const fid = friend?.id;
    if (!fid || !text.trim()) return;
    const cleanText = text.trim();
    const nowMs = Date.now();
    const optId = existingOptId || `opt-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;

    setSendError('');
    if (existingOptId) {
      setMessages(prev => prev.map(m =>
        m.id === existingOptId ? { ...m, status: 'sending', error: null, rawTs: nowMs } : m
      ));
    } else {
      const optimistic = {
        id: optId,
        from: 'me',
        text: cleanText,
        time: fmt(nowMs),
        rawTs: nowMs,
        status: 'sending',
      };
      setMessages(prev => [...prev, optimistic]);
    }

    // Bump fetchSeq so any in-flight poll that started before this POST cannot overwrite it
    fetchSeqRef.current += 1;
    setInFlight(c => c + 1);
    try {
      const saved = await api.post(
        `/chat/${fid}/`,
        { text: cleanText },
        { invalidatePrefixes: ['/chat/', '/auth/notifications'] }
      );
      if (activeFriendId.current !== fid) return;
      if (saved && saved.id) {
        setMessages(prev => {
          const alreadyHasSaved = prev.some(m => m.id === saved.id);
          if (alreadyHasSaved) return prev.filter(m => m.id !== optId);
          return prev.map(m =>
            m.id === optId
              ? {
                  id: saved.id,
                  from: 'me',
                  text: saved.text,
                  time: fmt(saved.created_at),
                  rawTs: new Date(saved.created_at).getTime(),
                  status: 'sent',
                }
              : m
          );
        });
        lastCountRef.current += 1;
      } else {
        throw new Error('Empty response from server.');
      }
    } catch (err) {
      if (activeFriendId.current !== fid) return;
      const errMsg = err?.detail || err?.message || 'Message failed to send.';
      setSendError(errMsg);
      setMessages(prev => prev.map(m =>
        m.id === optId ? { ...m, status: 'failed', error: errMsg } : m
      ));
    } finally {
      setInFlight(c => Math.max(0, c - 1));
    }
  };

  const handleSend = () => {
    if (!input.trim()) return;
    const text = input;
    setInput('');
    setShowEmoji(false);
    sendMessageText(text);
  };

  const sending = inFlight > 0;

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  /* Derive initials for friend avatar */
  const friendName    = friend?.username ?? friend?.name ?? '??';
  const friendInitial = getInitials(friendName);
  const COLOURS = ['#6366F1','#7C3AED','#5FA885','#F59E0B','#EF4444','#06B6D4'];
  const friendColor = friend?.avatar_color ?? COLOURS[(friend?.id ?? 0) % COLOURS.length];

  return (
    <div
      className="fixed inset-y-0 right-0 z-[300] w-[360px] flex flex-col shadow-2xl chat-drawer"
      style={{ background: surface, borderLeft: `1px solid ${border}` }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 shrink-0"
        style={{ borderBottom: `1px solid ${border}` }}>
        {friend?.avatar
          ? <img src={friend.avatar} className="w-9 h-9 rounded-full object-cover shrink-0" alt="" />
          : (
            <div className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm text-white shrink-0"
              style={{ background: friendColor }}>
              {friendInitial}
            </div>
          )
        }
        <div className="flex-grow">
          <p className="text-sm font-bold" style={{ color: textPri }}>{friendName}</p>
          <p className="text-xs" style={{ color: textSec }}>
            {sending ? 'Sending…' : 'Direct message'}
          </p>
        </div>
        <button onClick={onClose}
          className="p-2 rounded-xl hover:opacity-70 transition-opacity"
          style={{ background: surfLow, color: textSec }}>
          <span className="material-symbols-outlined text-lg">close</span>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-grow overflow-y-auto p-4 space-y-3 custom-scrollbar">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full">
            <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <span className="material-symbols-outlined text-4xl mb-3 float-anim" style={{ color: '#6366F1' }}>chat_bubble</span>
            <p className="text-sm font-semibold" style={{ color: textSec }}>Say hi to {friendName}!</p>
          </div>
        ) : (
          messages.map((msg, i) => {
            const isMe = msg.from === 'me';
            return (
              <div key={msg.id ?? i} className={`flex ${isMe ? 'justify-end' : 'justify-start'} gap-2`}>
                {!isMe && (
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 mt-1"
                    style={{ background: friendColor }}>
                    {friendInitial}
                  </div>
                )}
                <div className="max-w-[75%]">
                  <div
                    className={`px-3.5 py-2.5 text-sm leading-relaxed ${isMe ? 'chat-bubble-user' : 'chat-bubble-other'}`}
                    style={
                      !isMe
                        ? { background: surfLow, border: `1px solid ${border}`, color: textPri }
                        : msg.status === 'failed'
                        ? { background: '#B91C1C', opacity: 0.92 }
                        : msg.status === 'sending'
                        ? { opacity: 0.78 }
                        : {}
                    }
                  >
                    {msg.text}
                  </div>
                  <div className={`flex items-center gap-2 mt-0.5 px-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <p className="text-[11px]" style={{ color: msg.status === 'failed' ? '#EF4444' : textSec }}>
                      {msg.status === 'sending' ? 'Sending…' : msg.status === 'failed' ? 'Not sent' : msg.time}
                    </p>
                    {msg.status === 'failed' && (
                      <button
                        type="button"
                        onClick={() => sendMessageText(msg.text, msg.id)}
                        className="text-[11px] font-semibold underline cursor-pointer"
                        style={{ color: '#EF4444' }}
                      >
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="px-4 py-3 shrink-0" style={{ borderTop: `1px solid ${border}` }}>
        {showEmoji && (
          <div className="emoji-picker p-3 rounded-2xl mb-3 grid grid-cols-8 gap-1.5"
            style={{ background: surfLow, border: `1px solid ${border}` }}>
            {EMOJIS.map(e => (
              <button key={e} className="text-xl hover:scale-125 transition-transform"
                onClick={() => setInput(p => p + e)}>{e}</button>
            ))}
          </div>
        )}
        {sendError && (
          <p className="text-[11px] mb-1.5 px-1 truncate" style={{ color: '#EF4444' }}>
            {sendError}
          </p>
        )}
        <div className="flex gap-2 items-end">
          <div className="flex-grow rounded-2xl flex items-end gap-2 px-4 py-3"
            style={{ background: surfLow, border: `1px solid ${border}` }}>
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Type a message..."
              className="flex-grow bg-transparent outline-none text-sm resize-none max-h-24"
              style={{ color: textPri }}
            />
            <button onClick={() => setShowEmoji(p => !p)}
              className="shrink-0 transition-gpu hover:scale-110"
              style={{ color: showEmoji ? '#6366F1' : textSec }}>
              <span className="material-symbols-outlined text-xl">emoji_emotions</span>
            </button>
          </div>
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-gpu active:scale-90 disabled:opacity-50"
            style={{ background: input.trim() ? '#6366F1' : surfLow, color: input.trim() ? '#fff' : textSec }}>
            <span className="material-symbols-outlined">send</span>
          </button>
        </div>
        {/* Attachment buttons — locked behind AlgoMind Plus */}
        <div className="flex items-center gap-2 mt-2">
          <button
            title="Send Image — AlgoMind Plus"
            onClick={() => alert('Image sharing is available with AlgoMind Plus. Upgrade in Settings → Plans.')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-gpu hover:opacity-80"
            style={{ background: isDark ? 'rgba(245,158,11,0.1)' : 'rgba(245,158,11,0.08)', color: '#F59E0B', border: '1px solid rgba(245,158,11,0.25)' }}>
            <span className="material-symbols-outlined text-sm">image</span>
            Image
            <span className="material-symbols-outlined text-xs">lock</span>
          </button>
          <button
            title="Send Audio — AlgoMind Plus"
            onClick={() => alert('Audio sharing is available with AlgoMind Plus. Upgrade in Settings → Plans.')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-gpu hover:opacity-80"
            style={{ background: isDark ? 'rgba(245,158,11,0.1)' : 'rgba(245,158,11,0.08)', color: '#F59E0B', border: '1px solid rgba(245,158,11,0.25)' }}>
            <span className="material-symbols-outlined text-sm">mic</span>
            Audio
            <span className="material-symbols-outlined text-xs">lock</span>
          </button>
          <span className="text-xs ml-auto" style={{ color: textSec }}>AlgoMind Plus</span>
        </div>
      </div>
    </div>
  );
}

export default ChatDrawer;

import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import api from '../utils/api.js';
import { getInitials } from '../utils/initials.js';

/* ─── helpers ─────────────────────────────────────────────────────── */
function timeAgo(dateStr) {
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (diff < 60)   return `${Math.round(diff)}s ago`;
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86400)return `${Math.round(diff / 3600)}h ago`;
  return `${Math.round(diff / 86400)}d ago`;
}

const TYPE_META = {
  friend_request:  { color: '#6366F1', icon: 'person' },
  friend_accepted: { color: '#5FA885', icon: 'how_to_reg' },
  system:          { color: '#7C3AED', icon: 'notifications' },
  achievement:     { color: '#F59E0B', icon: 'military_tech' },
  message:         { color: '#06B6D4', icon: 'chat' },
  party_invite:    { color: '#e63946', icon: 'group_add' },
};

/* ─── Component ──────────────────────────────────────────────────── */
function Header({ theme, toggleTheme, onOpenChat }) {
  const navigate  = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const isDark    = theme === 'dark';

  // ── streak (real AlgoMind in-app activity streak) ──────────────────
  const rawStreak = isAuthenticated ? (typeof user?.streak === 'number' ? user.streak : 0) : 0;
  // Authentic in-app practice streak (strictly isolated from 3rd party platforms)
  const streak = rawStreak > 100 ? 1 : rawStreak;

  useEffect(() => {
    // Purge old platform streak and stale storage caches
    try {
      localStorage.removeItem('algomind_streak_cache');
      localStorage.removeItem('algomind_app_streak');
      localStorage.removeItem('algomind_streak');
      sessionStorage.removeItem('algomind_streak_cache');
      sessionStorage.removeItem('algomind_app_streak');
    } catch {}
  }, []);

  // ── chat message popup ───────────────────────────────────────────
  const [chatPopup, setChatPopup] = useState(null); // { sender, text }
  const chatPopupTimer = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      try {
        const s = JSON.parse(localStorage.getItem('algomind_notif_settings') || '{}');
        if (s.notifChat === false) return;
      } catch {}
      setChatPopup(e.detail);
      clearTimeout(chatPopupTimer.current);
      chatPopupTimer.current = setTimeout(() => setChatPopup(null), 4000);
    };
    window.addEventListener('algomind:chatmessage', handler);
    return () => { window.removeEventListener('algomind:chatmessage', handler); clearTimeout(chatPopupTimer.current); };
  }, []);

  // ── notifications (real) ─────────────────────────────────────────
  const [notifications,   setNotifications]   = useState([]);
  const [unread,          setUnread]          = useState(0);
  const [streakAtRisk,    setStreakAtRisk]    = useState(false);
  const [showNotifDrop,   setShowNotifDrop]   = useState(false);
  const [loadingNotifs,   setLoadingNotifs]   = useState(false);
  const [onlineFriends,   setOnlineFriends]   = useState(() => {
    try {
      const scope = user?.id ? String(user.id) : 'anon';
      const c = JSON.parse(localStorage.getItem(`algomind_api_cache_v1:${scope}:/auth/friends/online/`) || localStorage.getItem('algomind_api_cache_v1:/auth/friends/online/') || 'null');
      return (c?.data?.friends ?? []).filter(f => f.is_online);
    } catch { return []; }
  });
  const [aiInsights,      setAiInsights]      = useState(() => {
    try {
      const scope = user?.id ? String(user.id) : 'anon';
      const c = JSON.parse(localStorage.getItem(`algomind_api_cache_v1:${scope}:/auth/ai-insight/`) || localStorage.getItem('algomind_api_cache_v1:/auth/ai-insight/') || 'null');
      if (Array.isArray(c?.data?.insights) && c.data.insights.length > 0) return c.data.insights;
    } catch {}
    return ['Loading insights...'];
  });
  const [friendToast,     setFriendToast]     = useState(null); // { username } — friend just came online
  const prevOnlineIds = useRef(new Set());  // track who was online last poll
  const friendToastTimer = useRef(null);

  // banner rotation
  const [notifIndex, setNotifIndex] = useState(0);
  const [showPlusOne, setShowPlusOne] = useState(false);
  const [socialExpanded, setSocialExpanded] = useState(false);
  const notifRef = useRef(null);
  const dropRef  = useRef(null);

  // ── fetch notifications from backend ─────────────────────────────
  const fetchNotifications = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingNotifs(true);
    try {
      const data = await api.get('/auth/notifications/?limit=30');
      setNotifications(data.notifications ?? []);
      setUnread(data.unread ?? 0);
      setStreakAtRisk(data.streak_at_risk ?? false);
    } catch {
      // silently fail — non-critical UI
    } finally {
      setLoadingNotifs(false);
    }
  }, [isAuthenticated]);

  // ── fetch friend online statuses (every 30 s) ─────────────────────
  const fetchOnlineFriends = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await api.get('/auth/friends/online/');
      const nowOnline = (data.friends ?? []).filter(f => f.is_online);
      setOnlineFriends(nowOnline);

      // Detect new transitions: friends who are online now but weren't before
      const nowOnlineIds = new Set(nowOnline.map(f => f.id));
      const newlyOnline = nowOnline.filter(f => !prevOnlineIds.current.has(f.id));
      // Only show toast if there was a previous poll (set not empty means we've polled before)
      if (prevOnlineIds.current.size > 0 && newlyOnline.length > 0) {
        const first = newlyOnline[0];
        clearTimeout(friendToastTimer.current);
        setFriendToast({ username: first.username });
        friendToastTimer.current = setTimeout(() => setFriendToast(null), 4000);
      }
      prevOnlineIds.current = nowOnlineIds;
    } catch { /* non-critical */ }
  }, [isAuthenticated]);

  // ── fetch AI insight (every 10 min, once on mount) ────────────────
  const fetchAiInsight = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await api.get('/auth/ai-insight/');
      if (data.insights && data.insights.length > 0) {
        setAiInsights(data.insights);
      }
    } catch { /* non-critical */ }
  }, [isAuthenticated]);

  // Fetch on mount + polling (paused while tab is hidden)
  useEffect(() => {
    fetchNotifications();
    fetchOnlineFriends();
    fetchAiInsight();
    const notifId   = setInterval(() => { if (document.visibilityState === 'visible') fetchNotifications(); }, 15_000);
    const onlineId  = setInterval(() => { if (document.visibilityState === 'visible') fetchOnlineFriends(); }, 30_000);
    const insightId = setInterval(() => { if (document.visibilityState === 'visible') fetchAiInsight(); }, 600_000);
    const onChatRead = (e) => {
      const fid = e?.detail?.friendId;
      if (!fid) return;
      setNotifications(prev => {
        const target = prev.filter(n => n.notif_type === 'message' && Number(n.related_id) === Number(fid));
        const unreadDrop = target.filter(n => !n.read).length;
        if (unreadDrop > 0) setUnread(u => Math.max(0, u - unreadDrop));
        return prev.filter(n => !(n.notif_type === 'message' && Number(n.related_id) === Number(fid)));
      });
    };
    window.addEventListener('algomind:chat-read', onChatRead);
    return () => {
      clearInterval(notifId);
      clearInterval(onlineId);
      clearInterval(insightId);
      clearTimeout(friendToastTimer.current);
      window.removeEventListener('algomind:chat-read', onChatRead);
    };
  }, [fetchNotifications, fetchOnlineFriends, fetchAiInsight]);

  // Show streak +1 pop if user just got a new streak day
  useEffect(() => {
    if (!user) return;
    const key = `algomind_streak_shown_${user.id}`;
    const lastShown = localStorage.getItem(key);
    const today = new Date().toDateString();
    if (lastShown !== today && streak > 0) {
      localStorage.setItem(key, today);
      setShowPlusOne(true);
      setTimeout(() => setShowPlusOne(false), 1500);
    }
  }, [user, streak]);

  // ── Banner notifications ──────────────────────────────────────────
  // Mix real-time state with the AI-generated actionable insights (monotone neutral styling)
  const emphColor = isDark ? '#FFFFFF' : '#09090B';
  const bodyColor = isDark ? '#A1A1AA' : '#52525B';

  const BANNER_NOTIFS = (() => {
    const items = [];

    if (streakAtRisk) {
      items.push(
        <span style={{ color: bodyColor }}>
          <span style={{ color: isDark ? '#D97777' : '#B83232', fontWeight: 600 }}>Action needed:</span>{' '}
          solve 1 question to keep your streak
        </span>
      );
    }

    if (onlineFriends.length > 0) {
      const name = onlineFriends[0].username;
      items.push(
        <span style={{ color: bodyColor }}>
          <span style={{ color: isDark ? '#6BBF97' : '#2F855A', fontWeight: 600 }}>{name}</span>{' '}
          is online practicing
        </span>
      );
    }

    // Add in the actionable tips (parsed for *keyword* emphasis in crisp neutral contrast)
    aiInsights.forEach(text => {
      if (text !== 'Loading insights...' || items.length === 0) {
        const cleanText = String(text).replace(/\s*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\s*/gu, ' ').trim();
        const parts = cleanText.split('*').map((part, i) =>
          i % 2 === 1
            ? <span key={i} style={{ color: emphColor, fontWeight: 600 }}>{part}</span>
            : part
        );
        items.push(<span style={{ color: bodyColor }}>{parts}</span>);
      }
    });

    return items;
  })();

  // Rotate banner (60fps GPU-composited transform & opacity only)
  useEffect(() => {
    if (BANNER_NOTIFS.length <= 1) return;
    let swapTimer = null;
    const id = setInterval(() => {
      const el = notifRef.current;
      if (el) {
        el.style.transition = 'opacity 220ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.opacity = '0';
        el.style.transform = 'translate3d(0, -6px, 0)';
      }
      swapTimer = setTimeout(() => {
        setNotifIndex(p => (p + 1) % BANNER_NOTIFS.length);
        if (notifRef.current) {
          notifRef.current.style.opacity = '1';
          notifRef.current.style.transform = 'translate3d(0, 0, 0)';
        }
      }, 240);
    }, 5000);
    return () => {
      clearInterval(id);
      if (swapTimer) clearTimeout(swapTimer);
    };
  }, [BANNER_NOTIFS.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close dropdown on outside click
  useEffect(() => {
    const fn = (e) => { if (dropRef.current && !dropRef.current.contains(e.target)) setShowNotifDrop(false); };
    window.addEventListener('mousedown', fn);
    return () => window.removeEventListener('mousedown', fn);
  }, []);

  // ── mark read helpers ─────────────────────────────────────────────
  const markRead = async (id) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    setUnread(prev => Math.max(0, prev - 1));
    try { await api.post(`/auth/notifications/${id}/read/`, {}); } catch { /* best-effort */ }
  };

  const deleteNotif = async (e, id, isRead) => {
    if (e) e.stopPropagation();
    setNotifications(prev => prev.filter(n => n.id !== id));
    if (!isRead) setUnread(prev => Math.max(0, prev - 1));
    try {
      await api.delete(`/auth/notifications/${id}/delete/`);
    } catch {
      try {
        await api.post(`/auth/notifications/${id}/delete/`, {});
      } catch {}
    }
  };

  const handleAcceptFriendRequest = async (e, notif) => {
    e.stopPropagation();
    markRead(notif.id);
    if (notif.related_id) {
      try {
        await api.post(`/friends/requests/${notif.related_id}/accept/`, {});
      } catch {}
    }
    deleteNotif(e, notif.id, true);
  };

  const handleDeclineFriendRequest = async (e, notif) => {
    e.stopPropagation();
    if (notif.related_id) {
      try {
        await api.post(`/friends/requests/${notif.related_id}/reject/`, {});
      } catch {}
    }
    deleteNotif(e, notif.id, notif.read);
  };

  const openFriendChat = (friendObj) => {
    if (!friendObj?.id) return;
    if (typeof onOpenChat === 'function') {
      onOpenChat(friendObj);
    } else {
      window.dispatchEvent(new CustomEvent('algomind:openchat', { detail: friendObj }));
    }
  };

  const getPartyCodeFromNotif = (notif) => {
    if (!notif) return null;
    if (notif.notif_type === 'party_invite' || (notif.notif_type === 'system' && (notif.body || '').includes('code: '))) {
      const match = (notif.body || '').match(/code:\s*([A-Za-z0-9]+)/i);
      return (match ? match[1] : (notif.body || '').split('code: ')[1]?.trim())?.toUpperCase() || null;
    }
    return null;
  };

  const handleOpenMessageNotif = async (notif) => {
    setShowNotifDrop(false);
    // Expire immediately locally + backend
    deleteNotif(null, notif.id, notif.read);
    const senderId = notif.related_id;
    const rawName = (notif.title || '').replace(/^New message from\s+/i, '').trim() || notif.avatar_text || 'Friend';
    const matched = onlineFriends.find(f => Number(f.id) === Number(senderId));
    if (senderId) {
      openFriendChat({
        id: Number(senderId),
        username: matched?.username || rawName,
        avatar: matched?.avatar || null,
      });
    }
  };

  const handleAcceptPartyInvite = async (e, notif, code) => {
    if (e) e.stopPropagation();
    setShowNotifDrop(false);
    // Expire invite immediately locally + backend so it cannot reappear after joining
    deleteNotif(null, notif.id, notif.read);
    let targetTab = 'casual';
    let joinedParty = null;
    try {
      joinedParty = await api.post(`/challenges/party/${code}/join/`, {});
      if (joinedParty?.match_type === 'versus') targetTab = 'versus';
      else if (joinedParty?.is_ranked) targetTab = 'ranked';
    } catch (err) {
      const msg = err?.detail || 'Could not join challenge (it may have expired or filled up).';
      setChatPopup({ sender: 'Challenge', text: msg });
      clearTimeout(chatPopupTimer.current);
      chatPopupTimer.current = setTimeout(() => setChatPopup(null), 4000);
      return;
    }
    navigate(`/challenges?join=${encodeURIComponent(code)}&tab=${targetTab}`, {
      state: { joinedParty },
    });
  };

  const handleNotifClick = (notif) => {
    if (notif.notif_type === 'message') {
      handleOpenMessageNotif(notif);
      return;
    }
    const code = getPartyCodeFromNotif(notif);
    if (code) {
      handleAcceptPartyInvite(null, notif, code);
      return;
    }
    if (!notif.read) markRead(notif.id);
  };

  const handleDeclinePartyInvite = async (e, notif) => {
    e.stopPropagation();
    deleteNotif(e, notif.id, notif.read);
  };

  const markAllRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnread(0);
    try { await api.post('/auth/notifications/read-all/', {}); } catch { /* best-effort */ }
  };

  // ── style tokens ─────────────────────────────────────────────────
  const surface = isDark ? '#111113' : '#FFFFFF';
  const border  = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.08)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const dropBg  = isDark ? '#141416' : '#FFFFFF';

  return (
    <>
    {/* Friend went online toast */}
    {friendToast && (
      <div
        className="fixed bottom-6 left-6 z-[400] flex items-center gap-3 px-4 py-3 rounded-2xl notification-fade-in"
        style={{
          background: isDark ? '#141416' : '#F5F5F7',
          border: `1px solid ${border}`,
          boxShadow: isDark ? '0 14px 32px -12px rgba(0,0,0,0.75)' : '0 14px 32px -12px rgba(9,9,11,0.16)',
          maxWidth: '268px',
        }}
      >
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0"
          style={{
            background: isDark ? 'rgba(95,168,133,0.16)' : 'rgba(47,133,90,0.12)',
            color: isDark ? '#6BBF97' : '#2F855A',
            border: `1px solid ${isDark ? 'rgba(95,168,133,0.35)' : 'rgba(47,133,90,0.28)'}`,
          }}
        >
          {getInitials(friendToast.username)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[12.5px] font-semibold leading-snug truncate" style={{ color: textPri }}>
            {friendToast.username} is online
          </p>
          <p className="text-[11px] leading-snug" style={{ color: textSec }}>Active on AlgoMind</p>
        </div>
        <button onClick={() => setFriendToast(null)} className="shrink-0 opacity-60 hover:opacity-100 cursor-pointer" style={{ color: textSec }}>
          <span className="material-symbols-outlined text-sm">close</span>
        </button>
      </div>
    )}
    {/* Chat message popup toast */}
    {chatPopup && (
      <div
        className="fixed bottom-6 right-6 z-[400] flex items-start gap-3 px-4 py-3 rounded-2xl notification-fade-in cursor-pointer"
        onClick={() => {
          const popup = chatPopup;
          setChatPopup(null);
          clearTimeout(chatPopupTimer.current);
          if (popup?.senderId) {
            openFriendChat({ id: Number(popup.senderId), username: popup.sender || 'Friend' });
          }
        }}
        style={{
          background: isDark ? '#141416' : '#F5F5F7',
          border: `1px solid ${border}`,
          boxShadow: isDark ? '0 14px 32px -12px rgba(0,0,0,0.75)' : '0 14px 32px -12px rgba(9,9,11,0.16)',
          maxWidth: '300px',
        }}
      >
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0"
          style={{
            background: isDark ? '#27272A' : '#E4E4E7',
            color: textPri,
            border: `1px solid ${border}`,
          }}
        >
          {getInitials(chatPopup.sender)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[12.5px] font-semibold leading-snug mb-0.5 truncate" style={{ color: textPri }}>
            {chatPopup.sender}
          </p>
          <p className="text-[11.5px] leading-snug truncate" style={{ color: textSec }}>
            {chatPopup.text}
          </p>
        </div>
        <button onClick={() => setChatPopup(null)} className="shrink-0 opacity-60 hover:opacity-100 cursor-pointer" style={{ color: textSec }}>
          <span className="material-symbols-outlined text-sm">close</span>
        </button>
      </div>
    )}
    <header className="w-full px-6 pt-6 pb-6 flex justify-end items-center shrink-0">
      <div className="flex items-center gap-3">

        <button
          type="button"
          className={`social-pill h-[48px] px-3.5 rounded-xl flex items-center gap-2.5 cursor-pointer transition-gpu${socialExpanded ? ' expanded' : ''}`}
          style={{ background: surface, border: `1px solid ${border}` }}
          onClick={() => {
            if (!socialExpanded) {
              setSocialExpanded(true);
            } else {
              navigate('/friends');
            }
          }}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider leading-none self-center" style={{ color: textSec }}>
            Social
          </span>
          <div className="social-avatars flex items-center -space-x-2">
            {[0, 1, 2].map((i) => {
              const f = onlineFriends[i];
              const bgColors = ['#6366F1', '#9333EA', '#0EA5E9'];
              const fallbackLetters = ['JD', 'SK', 'AR'];
              return (
                <div
                  key={f?.id ?? i}
                  data-idx={i}
                  className="social-avatar w-6 h-6 rounded-full border-2 flex items-center justify-center text-[10px] font-bold text-white overflow-hidden shrink-0"
                  style={{
                    borderColor: isDark ? '#111113' : '#FFFFFF',
                    background: bgColors[i],
                  }}
                >
                  {f?.avatar ? (
                    <img src={f.avatar} className="w-full h-full object-cover" alt="" />
                  ) : (
                    <span>{f ? getInitials(f.username) : fallbackLetters[i]}</span>
                  )}
                </div>
              );
            })}
          </div>
        </button>

        {/* Notification Banner */}
        <div
          className="rounded-xl px-4 py-2 flex flex-col justify-center min-w-[230px] max-w-[340px] h-[48px]"
          style={{ background: surface, border: `1px solid ${border}` }}
        >
          <p
            className="text-[10px] font-semibold uppercase tracking-[0.12em] leading-none mb-1"
            style={{ color: isDark ? '#71717A' : '#71717A' }}
          >
            Notification
          </p>
          <div className="h-[18px] overflow-hidden flex items-center">
            <p
              ref={notifRef}
              className="text-[12.5px] font-medium leading-[18px] whitespace-nowrap truncate notification-fade-in"
              style={{ color: bodyColor }}
            >
              {BANNER_NOTIFS[notifIndex % BANNER_NOTIFS.length]}
            </p>
          </div>
        </div>

        {/* Notification Bell with Dropdown */}
        <div className="relative" ref={dropRef}>
          <button
            className="w-[48px] h-[48px] rounded-xl flex items-center justify-center transition-gpu hover:opacity-80 relative"
            style={{ background: surface, border: `1px solid ${border}`, color: textPri }}
            onClick={() => { setShowNotifDrop(p => !p); if (!showNotifDrop) fetchNotifications(); }}
          >
            <span className="material-symbols-outlined text-xl">notifications</span>
            {unread > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-xs font-bold flex items-center justify-center text-white badge-pop"
                style={{ background: '#EF4444' }}>
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </button>

          {showNotifDrop && (
            <div
              className="notif-dropdown absolute right-0 top-14 w-80 rounded-2xl shadow-2xl overflow-hidden z-50"
              style={{ background: dropBg, border: `1px solid ${border}` }}
            >
              <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: `1px solid ${border}` }}>
                <p className="text-sm font-bold" style={{ color: textPri }}>Notifications</p>
                {unread > 0 && (
                  <button className="text-xs font-semibold hover:opacity-70" style={{ color: '#6366F1' }} onClick={markAllRead}>
                    Mark all read
                  </button>
                )}
              </div>



              <div className="max-h-72 overflow-y-auto custom-scrollbar">
                {loadingNotifs ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 gap-2">
                    <span className="material-symbols-outlined text-2xl" style={{ color: textSec }}>notifications_none</span>
                    <p className="text-xs" style={{ color: textSec }}>No notifications yet</p>
                  </div>
                ) : (
                  notifications.map(notif => {
                    const meta = TYPE_META[notif.notif_type] ?? TYPE_META.system;
                    const avatarDisplay = notif.avatar_text || meta.icon;
                    const isIconName = typeof avatarDisplay === 'string' && avatarDisplay.length > 2 && !avatarDisplay.includes(' ');
                    return (
                      <div
                        key={notif.id}
                        className="px-4 py-3 space-y-1 transition-gpu cursor-pointer"
                        style={{
                          background: notif.read ? 'transparent' : (isDark ? 'rgba(99,102,241,0.06)' : 'rgba(99,102,241,0.04)'),
                          borderBottom: `1px solid ${border}`,
                        }}
                        onClick={() => handleNotifClick(notif)}
                      >
                        <div className="flex items-start gap-3 relative group">
                          <div
                            className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                            style={{ background: notif.color || meta.color }}
                          >
                            {isIconName ? (
                              <span className="material-symbols-outlined text-[16px]">{avatarDisplay}</span>
                            ) : (
                              avatarDisplay
                            )}
                          </div>
                          <div className="flex-grow min-w-0 pr-8">
                            <p className="text-xs font-semibold" style={{ color: textPri }}>{notif.title}</p>
                            <p className="text-xs leading-tight mt-0.5" style={{ color: textSec }}>{notif.body}</p>
                            <p className="text-xs mt-0.5 mb-1.5" style={{ color: textSec }}>{timeAgo(notif.created_at)}</p>
                            {/* Action Buttons: Friend Request */}
                            {notif.notif_type === 'friend_request' && (
                              <div className="flex items-center gap-2 mb-1">
                                <button
                                  type="button"
                                  onClick={(e) => handleAcceptFriendRequest(e, notif)}
                                  className="text-xs font-bold px-3 py-1 rounded-lg transition-gpu hover:opacity-90 shadow-sm cursor-pointer"
                                  style={{ background: '#6366F1', color: '#fff' }}
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeclineFriendRequest(e, notif)}
                                  className="text-xs font-bold px-3 py-1 rounded-lg transition-gpu hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                                  style={{ background: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)', color: textSec }}
                                >
                                  Decline
                                </button>
                              </div>
                            )}
                            {/* Party invite - either party_invite type or legacy system with code: in body */}
                            {(notif.notif_type === 'party_invite' || (notif.notif_type === 'system' && notif.body.includes('code: '))) && (() => {
                              const match = notif.body.match(/code:\s*([A-Za-z0-9]+)/i);
                              const code = match ? match[1] : notif.body.split('code: ')[1]?.trim();
                              return code ? (
                                <div className="flex items-center gap-2 mb-1">
                                  <button
                                    type="button"
                                    onClick={(e) => handleAcceptPartyInvite(e, notif, code)}
                                    className="text-xs font-bold px-3 py-1 rounded-lg transition-gpu hover:opacity-90 shadow-sm cursor-pointer"
                                    style={{ background: '#7C3AED', color: '#fff' }}
                                  >
                                    Join
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleDeclinePartyInvite(e, notif)}
                                    className="text-xs font-bold px-3 py-1 rounded-lg transition-gpu hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                                    style={{ background: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)', color: textSec }}
                                  >
                                    Decline
                                  </button>
                                </div>
                              ) : null;
                            })()}
                          </div>
                          
                          {/* UI actions (Read & Delete) - Always accessible on all devices */}
                          <div className="shrink-0 flex items-center gap-1 self-start pt-0.5">
                            {!notif.read && (
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); markRead(notif.id); }}
                                className="p-1 rounded-lg hover:bg-emerald-500/15 text-emerald-400 transition-gpu cursor-pointer"
                                title="Mark as read"
                              >
                                <span className="material-symbols-outlined text-[15px]">done</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => deleteNotif(e, notif.id, notif.read)}
                              className="p-1 rounded-lg hover:bg-red-500/15 text-gray-400 hover:text-red-400 transition-gpu cursor-pointer"
                              title="Dismiss notification"
                            >
                              <span className="material-symbols-outlined text-[16px]">close</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          id="themeToggle"
          className="w-[48px] h-[48px] rounded-xl flex items-center justify-center transition-gpu hover:opacity-80"
          style={{ background: surface, border: `1px solid ${border}`, color: textPri }}
          onClick={toggleTheme}
        >
          <span className="material-symbols-outlined text-lg">{isDark ? 'dark_mode' : 'light_mode'}</span>
        </button>
      </div>
    </header>
    </>
  );
}

export default Header;

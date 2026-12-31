import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import { getInitials } from '../../utils/initials.js';
import { buildAchievements } from '../Profile/achievementsCatalog.js';

/* ── Local storage helpers ── */
const NOTIF_KEY = 'algomind_notif_settings';
const EDITOR_LANG_KEY = 'algomind_default_lang';
const EDITOR_FONT_KEY = 'algomind_editor_fontsize';
const EDITOR_TAB_KEY = 'algomind_editor_tabsize';
const EDITOR_BIND_KEY = 'algomind_editor_keybinding';

function loadNotifSettings() {
  try {
    const raw = localStorage.getItem(NOTIF_KEY);
    if (raw) return JSON.parse(raw);
  } catch { }
  return { notifPush: true, notifEmail: false, notifChat: true, chatSound: false, notifStreak: true };
}

/* ── Unified Monochrome Toggle Switch ── */
function ToggleSwitch({ checked, onChange, label, description, disabled = false, isDark, textPri, textSec, border }) {
  const isOn = Boolean(checked);
  const trackBg = isOn
    ? (isDark ? '#F4F4F5' : '#18181B')
    : (isDark ? '#27272A' : '#E4E4E7');
  const knobBg = isOn
    ? (isDark ? '#09090B' : '#FFFFFF')
    : (isDark ? '#A1A1AA' : '#FFFFFF');

  return (
    <div className="flex items-center justify-between gap-4 py-3.5 px-1">
      <div className="min-w-0 select-none">
        <p className="text-[13px] font-medium" style={{ color: textPri }}>{label}</p>
        {description && (
          <p className="text-xs mt-0.5 leading-relaxed" style={{ color: textSec }}>{description}</p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        disabled={disabled}
        onClick={() => !disabled && onChange(!isOn)}
        className="w-11 h-6 rounded-full relative shrink-0 cursor-pointer disabled:opacity-40 transition-colors duration-200"
        style={{ background: trackBg, border: `1px solid ${isOn ? 'transparent' : border}` }}
      >
        <span
          className="w-4 h-4 rounded-full absolute top-1/2 left-[3px] will-change-transform"
          style={{
            background: knobBg,
            boxShadow: '0 1px 2px rgba(0,0,0,0.18)',
            transform: isOn ? 'translate3d(20px, -50%, 0)' : 'translate3d(0, -50%, 0)',
            transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </button>
    </div>
  );
}

/* ── Unified Card Container ── */
function SettingCard({ title, subtitle, icon, children, isDark, surface, surfLow, border, textPri, textSec }) {
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        background: surface,
        border: `1px solid ${border}`,
        boxShadow: isDark ? 'none' : '0 1px 2px rgba(9,9,11,0.04)',
      }}
    >
      <div
        className="px-5 sm:px-6 py-4 flex items-center gap-3 border-b"
        style={{ borderColor: border }}
      >
        {icon && (
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
          >
            <span className="material-symbols-outlined !text-[17px]">{icon}</span>
          </div>
        )}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight" style={{ color: textPri }}>{title}</h2>
          {subtitle && <p className="text-xs mt-0.5" style={{ color: textSec }}>{subtitle}</p>}
        </div>
      </div>
      <div className="p-5 sm:p-6 space-y-4">{children}</div>
    </div>
  );
}

export default function SettingsPage({ theme, toggleTheme, embedded = false }) {
  const isDark = theme === 'dark';
  const navigate = useNavigate();
  const { user, updateUser, logout } = useAuth();

  // Active navigation tab
  const [activeTab, setActiveTab] = useState('account');
  const tabListRef = useRef(null);
  const [tabIndicatorY, setTabIndicatorY] = useState(0);

  // Featured badges
  const [pinnedBadges, setPinnedBadges] = useState(() => {
    try {
      const raw = localStorage.getItem(`algomind_pinned_badges_${user?.id}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
    } catch { return []; }
  });
  const [availableBadges, setAvailableBadges] = useState([]);
  const [loadingBadges, setLoadingBadges] = useState(false);
  const [badgeSaveMsg, setBadgeSaveMsg] = useState('');

  useEffect(() => {
    if (activeTab !== 'badges') return;
    let cancelled = false;
    setLoadingBadges(true);
    Promise.all([
      api.get('/analytics/dashboard/').catch(() => null),
      api.get('/analytics/weak-areas/').catch(() => null),
    ]).then(([dashData, topicData]) => {
      if (cancelled) return;
      const list = Array.isArray(dashData?.platforms) ? dashData.platforms : [];
      const topics = Array.isArray(topicData?.weak_areas) ? topicData.weak_areas : [];
      const totalSolved = list.reduce((s, p) => s + (p.stats?.problems_solved ?? 0), 0);
      const totalContests = list.reduce((s, p) => s + (p.stats?.contests ?? 0), 0);
      const maxRating = Math.max(0, ...list.map(p => p.stats?.rating ?? 0));
      const appStreak = typeof user?.streak === 'number' ? user.streak : 0;
      let savedPlan = {};
      try { savedPlan = JSON.parse(localStorage.getItem(`algomind_plan_progress_${user?.id}`) || '{}'); } catch { }
      const completedPlanTopics = new Set(savedPlan.completed || []);
      const getTopicSolved = (slugKeywords) => {
        const keywords = (Array.isArray(slugKeywords) ? slugKeywords : [slugKeywords])
          .map(k => String(k || '').toLowerCase())
          .filter(Boolean);
        if (keywords.length === 0) return 0;

        let count = 0;
        for (const t of topics) {
          const slug = (t.topic_slug || '').toLowerCase();
          const name = (t.topic_name || '').toLowerCase();
          if (keywords.some(k => slug.includes(k) || name.includes(k))) count += t.problems_solved || 0;
        }
        for (const p of list) {
          for (const ts of p.topic_stats || []) {
            const slug = (ts.topic_slug || '').toLowerCase();
            const name = (ts.topic_name || '').toLowerCase();
            if (keywords.some(k => slug.includes(k) || name.includes(k))) {
              count = Math.max(count, ts.problems_solved || 0);
            }
          }
        }
        return count;
      };
      const all = buildAchievements({ totalSolved, bestStreak: appStreak, totalContests, maxRating, completedPlanTopics, getTopicSolved, platforms: list, user });
      setAvailableBadges(all.filter(b => b.earned));
    }).catch(() => {
      if (!cancelled) setAvailableBadges([]);
    }).finally(() => {
      if (!cancelled) setLoadingBadges(false);
    });
    return () => { cancelled = true; };
  }, [activeTab, user]);

  const togglePinnedBadge = (id) => {
    setPinnedBadges(prev => {
      let next;
      if (prev.includes(id)) {
        next = prev.filter(x => x !== id);
      } else if (prev.length >= 5) {
        setBadgeSaveMsg('Up to 5 badges can be featured.');
        return prev;
      } else {
        next = [...prev, id];
      }
      try { localStorage.setItem(`algomind_pinned_badges_${user?.id}`, JSON.stringify(next)); } catch { }
      window.dispatchEvent(new CustomEvent('algomind:badges-updated', { detail: next }));
      setBadgeSaveMsg(`Saved (${next.length}/5)`);
      return next;
    });
  };

  useLayoutEffect(() => {
    const el = tabListRef.current?.querySelector('[data-active="true"]');
    if (el) setTabIndicatorY(el.offsetTop);
  }, [activeTab]);

  // Profile fields
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });

  // Connected platforms
  const [platforms, setPlatforms] = useState({
    leetcode: { handle: '', connected: false, stats: null },
    codeforces: { handle: '', connected: false, stats: null },
  });
  const [lcInput, setLcInput] = useState('');
  const [cfInput, setCfInput] = useState('');
  const [platLoading, setPlatLoading] = useState({ leetcode: false, codeforces: false });
  const [platFeedback, setPlatFeedback] = useState({ leetcode: null, codeforces: null });
  const [hidePlatforms, setHidePlatforms] = useState(user?.hide_connected_platforms ?? false);
  const [hidePlatformsSaving, setHidePlatformsSaving] = useState(false);

  // Notifications
  const [notifs, setNotifs] = useState(loadNotifSettings);

  // Editor Preferences
  const [editorLang, setEditorLang] = useState(() => localStorage.getItem(EDITOR_LANG_KEY) || 'cpp');
  const [editorFont, setEditorFont] = useState(() => localStorage.getItem(EDITOR_FONT_KEY) || '13');
  const [editorTab, setEditorTab] = useState(() => localStorage.getItem(EDITOR_TAB_KEY) || '4');
  const [editorBinding, setEditorBinding] = useState(() => localStorage.getItem(EDITOR_BIND_KEY) || 'standard');
  const [editorSaved, setEditorSaved] = useState(false);

  // Cache clear feedback
  const [cacheCleared, setCacheCleared] = useState(false);

  // Unified palette tokens (matches Dashboard / Analytics / Plan)
  const surface = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F8F8FA 52%, #F3F3F6 100%)';
  const surfLow = isDark ? '#18181B' : '#F4F4F6';
  const inputBg = isDark ? '#111113' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const btnBg = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg = isDark ? '#09090B' : '#18181B';
  const btnBorder = isDark ? '1px solid transparent' : `1px solid ${border}`;
  const accent = isDark ? '#A78BFA' : '#7C3AED';
  const accentBg = isDark ? 'rgba(167,139,250,0.12)' : 'rgba(124,58,237,0.08)';
  const accentBorder = isDark ? 'rgba(167,139,250,0.34)' : 'rgba(124,58,237,0.28)';
  const okColor = isDark ? '#6BBF97' : '#2F855A';
  const okBg = isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.09)';
  const okBorder = isDark ? 'rgba(95,168,133,0.30)' : 'rgba(47,133,90,0.24)';
  const errColor = isDark ? '#D97777' : '#B83232';
  const errBg = isDark ? 'rgba(217,119,119,0.10)' : 'rgba(184,50,50,0.07)';
  const errBorder = isDark ? 'rgba(217,119,119,0.28)' : 'rgba(184,50,50,0.22)';

  // Sync profile when user changes
  useEffect(() => {
    if (user) {
      setUsername(user.username || '');
      setBio(user.bio || '');
      setHidePlatforms(user.hide_connected_platforms ?? false);
    }
  }, [user]);

  const handleToggleHidePlatforms = async () => {
    const nextVal = !hidePlatforms;
    setHidePlatforms(nextVal);
    setHidePlatformsSaving(true);
    try {
      const res = await api.patch('/auth/profile/', { hide_connected_platforms: nextVal });
      if (updateUser) updateUser(res);
    } catch {
      setHidePlatforms(!nextVal);
    } finally {
      setHidePlatformsSaving(false);
    }
  };

  // Load platform connection statuses
  const fetchPlatformStatus = useCallback(async () => {
    try {
      const data = await api.get('/analytics/dashboard/');
      const list = data?.platforms || [];
      const updated = {
        leetcode: { handle: '', connected: false, stats: null },
        codeforces: { handle: '', connected: false, stats: null },
      };
      list.forEach(p => {
        const key = p.platform_name?.toLowerCase();
        if (key && updated[key] !== undefined) {
          updated[key] = {
            handle: p.handle,
            connected: true,
            stats: p.stats || null,
          };
          if (key === 'leetcode') setLcInput(p.handle);
          if (key === 'codeforces') setCfInput(p.handle);
        }
      });
      setPlatforms(updated);
    } catch { }
  }, []);

  useEffect(() => {
    fetchPlatformStatus();
  }, [fetchPlatformStatus]);

  // Update Notification settings
  const handleToggleNotif = (key, value) => {
    const next = { ...notifs, [key]: value };
    setNotifs(next);
    localStorage.setItem(NOTIF_KEY, JSON.stringify(next));

    if (key === 'notifPush' && value && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  };

  // Save Profile Info
  const handleSaveProfile = async (e) => {
    e?.preventDefault();
    setProfileSaving(true);
    setProfileMsg({ type: '', text: '' });
    try {
      const res = await api.patch('/auth/profile/', {
        username: username.trim(),
        bio: bio.trim(),
      });
      if (updateUser) updateUser(res);
      setProfileMsg({ type: 'success', text: 'Profile updated.' });
      setTimeout(() => setProfileMsg({ type: '', text: '' }), 3500);
    } catch (err) {
      const msg = err?.detail || err?.username?.[0] || 'Could not save profile changes.';
      setProfileMsg({ type: 'error', text: msg });
    } finally {
      setProfileSaving(false);
    }
  };

  // Connect platform
  const handleConnectPlatform = async (platform) => {
    const handle = platform === 'leetcode' ? lcInput.trim() : cfInput.trim();
    if (!handle) return;

    setPlatLoading(prev => ({ ...prev, [platform]: true }));
    setPlatFeedback(prev => ({ ...prev, [platform]: null }));

    try {
      const res = await api.post('/analytics/connect/', {
        platform_name: platform,
        handle,
      });
      await fetchPlatformStatus();
      setPlatFeedback(prev => ({
        ...prev,
        [platform]: {
          type: 'success',
          text: res?.warning ? 'Saved. Stats are syncing in the background.' : `Connected @${handle}`,
        },
      }));
    } catch (err) {
      const msg = err?.detail || 'Could not connect. Check the username and try again.';
      setPlatFeedback(prev => ({ ...prev, [platform]: { type: 'error', text: msg } }));
    } finally {
      setPlatLoading(prev => ({ ...prev, [platform]: false }));
      setTimeout(() => setPlatFeedback(prev => ({ ...prev, [platform]: null })), 4500);
    }
  };

  // Disconnect platform
  const handleDisconnectPlatform = async (platform) => {
    const label = platform === 'leetcode' ? 'LeetCode' : 'Codeforces';
    if (!window.confirm(`Disconnect ${label}? Your synced stats will be unlinked.`)) return;
    setPlatLoading(prev => ({ ...prev, [platform]: true }));
    try {
      await api.delete(`/analytics/connect/?platform_name=${encodeURIComponent(platform)}`);
      if (platform === 'leetcode') setLcInput('');
      if (platform === 'codeforces') setCfInput('');
      await fetchPlatformStatus();
      setPlatFeedback(prev => ({
        ...prev,
        [platform]: { type: 'success', text: `${label} disconnected.` },
      }));
    } catch (err) {
      setPlatFeedback(prev => ({
        ...prev,
        [platform]: { type: 'error', text: err?.detail || 'Could not disconnect platform.' },
      }));
    } finally {
      setPlatLoading(prev => ({ ...prev, [platform]: false }));
      setTimeout(() => setPlatFeedback(prev => ({ ...prev, [platform]: null })), 3500);
    }
  };

  // Save Editor Preferences
  const handleSaveEditor = (lang, font, tab, bind) => {
    setEditorLang(lang);
    setEditorFont(font);
    setEditorTab(tab);
    setEditorBinding(bind);
    localStorage.setItem(EDITOR_LANG_KEY, lang);
    localStorage.setItem(EDITOR_FONT_KEY, font);
    localStorage.setItem(EDITOR_TAB_KEY, tab);
    localStorage.setItem(EDITOR_BIND_KEY, bind);
    setEditorSaved(true);
    setTimeout(() => setEditorSaved(false), 2000);
  };

  // Clear local storage / cache
  const handleClearCache = () => {
    const token = localStorage.getItem('access_token');
    const refresh = localStorage.getItem('refresh_token');
    localStorage.clear();
    if (token) localStorage.setItem('access_token', token);
    if (refresh) localStorage.setItem('refresh_token', refresh);
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 3000);
  };

  // Export User Data
  const handleExportData = () => {
    const data = {
      user: {
        id: user?.id,
        username: user?.username,
        email: user?.email,
        streak: user?.streak,
        rating: user?.rating,
        level: user?.level,
        plan_tier: user?.plan_tier,
      },
      platforms,
      exported_at: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `algomind-data-${user?.username || 'user'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Delete Account
  const handleDeleteAccount = async () => {
    if (window.confirm('Delete your account permanently? This cannot be undone.')) {
      if (window.confirm('Confirm again: your rating, friends, and history will be removed permanently.')) {
        try {
          await api.delete('/auth/delete-account/');
          logout();
          navigate('/login');
        } catch {
          alert('Failed to delete account. Please try again or contact support.');
        }
      }
    }
  };

  // Plan tier formatting
  const planTier = (user?.plan_tier || 'basic').toLowerCase();
  const planLabel = planTier === 'pro' ? 'Pro' : planTier === 'starter' ? 'Plus' : 'Free';
  const planBadgeStyle = planTier === 'pro'
    ? { background: accentBg, color: accent, border: `1px solid ${accentBorder}` }
    : { background: surfLow, color: textSec, border: `1px solid ${border}` };

  // Navigation Items
  const navTabs = [
    { id: 'account', label: 'Account', icon: 'person' },
    { id: 'badges', label: 'Badges', icon: 'workspace_premium' },
    { id: 'platforms', label: 'Platforms', icon: 'hub' },
    { id: 'editor', label: 'Editor', icon: 'terminal' },
    { id: 'appearance', label: 'Appearance', icon: 'palette' },
    { id: 'notifications', label: 'Notifications', icon: 'notifications' },
    { id: 'danger', label: 'Data & Privacy', icon: 'shield' },
  ];

  const cardProps = { isDark, surface, surfLow, border, textPri, textSec };
  const activeTabBtn = { background: btnBg, color: btnFg, border: btnBorder };
  const idleTabBtn = { background: surfLow, color: textSec, border: `1px solid ${border}` };

  const inner = (
    <div className={embedded ? 'flex-1 min-h-0 flex flex-col space-y-5' : 'w-full space-y-6 pb-16'}>
      {/* Page Header */}
      <div className="pb-3 border-b shrink-0 pr-10" style={{ borderColor: border }}>
        <h1 className="font-headline font-bold tracking-tight" style={{ color: textPri }}>
          Settings
        </h1>
        <p className="text-xs mt-1" style={{ color: textSec }}>
          Manage your account, linked platforms, editor, and theme.
        </p>
      </div>

      {/* Split-View: Nav Rail + Content */}
      <div className={embedded ? 'flex-1 min-h-0 grid grid-cols-1 grid-rows-[auto_1fr] md:grid-cols-12 md:grid-rows-1 gap-6' : 'grid grid-cols-1 md:grid-cols-12 gap-6 items-start'}>
        {/* Left Navigation */}
        <div className="md:col-span-3 shrink-0">
          <div ref={tabListRef} className="relative flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0 scrollbar-none">
            <div
              className="hidden md:block absolute left-0 right-0 top-0 h-[38px] rounded-xl pointer-events-none z-0"
              style={{
                background: isDark ? '#1B1B1F' : '#FFFFFF',
                border: `1px solid ${border}`,
                boxShadow: isDark ? 'none' : '0 1px 2px rgba(9,9,11,0.05)',
                transform: `translate3d(0, ${tabIndicatorY}px, 0)`,
                transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                willChange: 'transform',
              }}
              aria-hidden="true"
            />
            {navTabs.map(tab => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  data-active={active ? 'true' : 'false'}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative z-10 w-full h-[38px] text-left px-3.5 rounded-xl text-xs flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 md:!bg-transparent`}
                  style={{
                    color: active ? textPri : textSec,
                    fontWeight: active ? 600 : 500,
                    background: active ? (isDark ? '#1B1B1F' : '#FFFFFF') : 'transparent',
                  }}
                >
                  <span
                    className="material-symbols-outlined !text-[16px]"
                    style={{ color: active ? textPri : textSec }}
                  >
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Main Content */}
        <div
          className={embedded
            ? 'md:col-span-9 min-w-0 min-h-0 overflow-y-auto custom-scrollbar pr-2 pb-2 space-y-5'
            : 'md:col-span-9 space-y-5 min-w-0'
          }
          style={embedded ? { scrollbarGutter: 'stable' } : undefined}
        >
          {/* ── 1. ACCOUNT ── */}
          {activeTab === 'account' && (
            <>
              <SettingCard
                title="Profile"
                subtitle="Your username, bio, and account details."
                icon="badge"
                {...cardProps}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-4 border-b" style={{ borderColor: border }}>
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center text-base font-bold font-mono tracking-wider shrink-0"
                    style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                  >
                    {getInitials(user?.username)}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold" style={{ color: textPri }}>
                        {user?.username || 'User'}
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md" style={planBadgeStyle}>
                        {planLabel}
                      </span>
                    </div>
                    <p className="text-xs truncate" style={{ color: textSec }}>
                      {user?.email || 'No email linked'}
                    </p>
                    <p className="text-xs" style={{ color: textSec }}>
                      Rating <span className="font-mono font-medium" style={{ color: textPri }}>{user?.rating || 1000}</span>
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: textSec }}>
                      Username
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg text-[13px] outline-none"
                      style={{ background: inputBg, border: `1px solid ${border}`, color: textPri }}
                      placeholder="Enter username"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{ color: textSec }}>
                      Bio
                    </label>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={e => setBio(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg text-[13px] outline-none resize-none"
                      style={{ background: inputBg, border: `1px solid ${border}`, color: textPri }}
                      placeholder="What are you focusing on right now?"
                    />
                  </div>

                  {profileMsg.text && (
                    <div
                      className="text-xs px-3.5 py-2 rounded-lg flex items-center gap-2"
                      style={{
                        background: profileMsg.type === 'success' ? okBg : errBg,
                        color: profileMsg.type === 'success' ? okColor : errColor,
                        border: `1px solid ${profileMsg.type === 'success' ? okBorder : errBorder}`,
                      }}
                    >
                      <span className="material-symbols-outlined !text-[15px]">
                        {profileMsg.type === 'success' ? 'check_circle' : 'error'}
                      </span>
                      <span>{profileMsg.text}</span>
                    </div>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="plan-btn-flow px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                      style={activeTabBtn}
                    >
                      {profileSaving && (
                        <span
                          className="w-3 h-3 border-2 border-t-transparent rounded-full animate-spin"
                          style={{ borderColor: btnFg, borderTopColor: 'transparent' }}
                        />
                      )}
                      <span>{profileSaving ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  </div>
                </form>
              </SettingCard>

              <SettingCard
                title="Membership"
                subtitle="Your current plan and access level."
                icon="workspace_premium"
                {...cardProps}
              >
                <div
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl"
                  style={{ background: surfLow, border: `1px solid ${border}` }}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold" style={{ color: textPri }}>
                        {planLabel} Plan
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md" style={planBadgeStyle}>
                        Active
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: textSec }}>
                      {planTier === 'pro'
                        ? 'Full access to Milo mentor, challenges, and analytics.'
                        : planTier === 'starter'
                          ? 'Expanded practice insights and study plans.'
                          : 'Core practice plan, analytics, and platform sync.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/plans')}
                    className="plan-btn-flow px-4 py-2 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                    style={activeTabBtn}
                  >
                    {planTier === 'pro' ? 'View Plan' : 'Upgrade'}
                  </button>
                </div>
              </SettingCard>
            </>
          )}

          {/* ── 2. BADGES ── */}
          {activeTab === 'badges' && (
            <SettingCard
              title="Featured Badges"
              subtitle="Choose up to 5 earned badges to pin on your profile."
              icon="workspace_premium"
              {...cardProps}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono" style={{ color: textSec }}>
                  {pinnedBadges.length} / 5 selected
                </span>
                {badgeSaveMsg && (
                  <span style={{ color: okColor }}>{badgeSaveMsg}</span>
                )}
              </div>

              {loadingBadges ? (
                <div className="flex items-center justify-center py-10 gap-2 text-xs" style={{ color: textSec }}>
                  <div
                    className="w-4 h-4 border-2 border-t-transparent rounded-full animate-spin"
                    style={{ borderColor: textPri, borderTopColor: 'transparent' }}
                  />
                  <span>Loading badges...</span>
                </div>
              ) : availableBadges.length === 0 ? (
                <p className="text-xs py-6 text-center" style={{ color: textSec }}>
                  No earned badges yet. Connect a platform and solve problems to unlock them.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto custom-scrollbar pr-1">
                  {availableBadges.map(badge => {
                    const selected = pinnedBadges.includes(badge.id);
                    return (
                      <button
                        key={badge.id}
                        type="button"
                        onClick={() => togglePinnedBadge(badge.id)}
                        className="p-3 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer"
                        style={{
                          background: selected ? accentBg : surfLow,
                          borderColor: selected ? accentBorder : border,
                        }}
                      >
                        <span
                          className="material-symbols-outlined !text-[18px] shrink-0"
                          style={{ color: selected ? accent : textSec, fontVariationSettings: "'FILL' 1" }}
                        >
                          {badge.icon}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate" style={{ color: textPri }}>{badge.title}</p>
                          <p className="text-[11px] truncate" style={{ color: textSec }}>{badge.subtitle}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </SettingCard>
          )}

          {/* ── 3. PLATFORMS ── */}
          {activeTab === 'platforms' && (
            <SettingCard
              title="Connected Platforms"
              subtitle="Link LeetCode or Codeforces to sync solves, streaks, and topic stats."
              icon="hub"
              {...cardProps}
            >
              {/* LeetCode */}
              <div className="p-4 rounded-xl space-y-3" style={{ background: surfLow, border: `1px solid ${border}` }}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold" style={{ color: textPri }}>LeetCode</p>
                    <p className="text-xs mt-0.5" style={{ color: textSec }}>
                      Syncs solved problems, streak, and weak topics.
                    </p>
                  </div>
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0"
                    style={
                      platforms.leetcode.connected
                        ? { background: okBg, color: okColor, border: `1px solid ${okBorder}` }
                        : { background: inputBg, color: textSec, border: `1px solid ${border}` }
                    }
                  >
                    {platforms.leetcode.connected ? 'Connected' : 'Not linked'}
                  </span>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    value={lcInput}
                    onChange={e => setLcInput(e.target.value)}
                    placeholder="LeetCode username"
                    className="flex-1 min-w-[160px] px-3.5 py-2 rounded-lg text-[13px] outline-none"
                    style={{ background: inputBg, border: `1px solid ${border}`, color: textPri }}
                    onKeyDown={e => { if (e.key === 'Enter') handleConnectPlatform('leetcode'); }}
                  />
                  <button
                    type="button"
                    onClick={() => handleConnectPlatform('leetcode')}
                    disabled={platLoading.leetcode || !lcInput.trim()}
                    className="plan-btn-flow px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
                    style={activeTabBtn}
                  >
                    {platLoading.leetcode && (
                      <span
                        className="w-3 h-3 border-2 border-t-transparent rounded-full animate-spin"
                        style={{ borderColor: btnFg, borderTopColor: 'transparent' }}
                      />
                    )}
                    <span>{platforms.leetcode.connected ? 'Sync' : 'Connect'}</span>
                  </button>
                  {platforms.leetcode.connected && (
                    <button
                      type="button"
                      onClick={() => handleDisconnectPlatform('leetcode')}
                      disabled={platLoading.leetcode}
                      className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer shrink-0 transition-opacity hover:opacity-80"
                      style={{ color: errColor, background: errBg, border: `1px solid ${errBorder}` }}
                    >
                      Disconnect
                    </button>
                  )}
                </div>

                {platFeedback.leetcode && (
                  <p className="text-xs" style={{ color: platFeedback.leetcode.type === 'success' ? okColor : errColor }}>
                    {platFeedback.leetcode.text}
                  </p>
                )}
              </div>

              {/* Codeforces */}
              <div className="p-4 rounded-xl space-y-3" style={{ background: surfLow, border: `1px solid ${border}` }}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold" style={{ color: textPri }}>Codeforces</p>
                    <p className="text-xs mt-0.5" style={{ color: textSec }}>
                      Syncs contest rating and accepted submissions.
                    </p>
                  </div>
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0"
                    style={
                      platforms.codeforces.connected
                        ? { background: okBg, color: okColor, border: `1px solid ${okBorder}` }
                        : { background: inputBg, color: textSec, border: `1px solid ${border}` }
                    }
                  >
                    {platforms.codeforces.connected ? 'Connected' : 'Not linked'}
                  </span>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <input
                    type="text"
                    value={cfInput}
                    onChange={e => setCfInput(e.target.value)}
                    placeholder="Codeforces handle"
                    className="flex-1 min-w-[160px] px-3.5 py-2 rounded-lg text-[13px] outline-none"
                    style={{ background: inputBg, border: `1px solid ${border}`, color: textPri }}
                    onKeyDown={e => { if (e.key === 'Enter') handleConnectPlatform('codeforces'); }}
                  />
                  <button
                    type="button"
                    onClick={() => handleConnectPlatform('codeforces')}
                    disabled={platLoading.codeforces || !cfInput.trim()}
                    className="plan-btn-flow px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shrink-0"
                    style={activeTabBtn}
                  >
                    {platLoading.codeforces && (
                      <span
                        className="w-3 h-3 border-2 border-t-transparent rounded-full animate-spin"
                        style={{ borderColor: btnFg, borderTopColor: 'transparent' }}
                      />
                    )}
                    <span>{platforms.codeforces.connected ? 'Sync' : 'Connect'}</span>
                  </button>
                  {platforms.codeforces.connected && (
                    <button
                      type="button"
                      onClick={() => handleDisconnectPlatform('codeforces')}
                      disabled={platLoading.codeforces}
                      className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer shrink-0 transition-opacity hover:opacity-80"
                      style={{ color: errColor, background: errBg, border: `1px solid ${errBorder}` }}
                    >
                      Disconnect
                    </button>
                  )}
                </div>

                {platFeedback.codeforces && (
                  <p className="text-xs" style={{ color: platFeedback.codeforces.type === 'success' ? okColor : errColor }}>
                    {platFeedback.codeforces.text}
                  </p>
                )}
              </div>

              {/* Visibility */}
              <div className="px-4 py-1 rounded-xl" style={{ background: surfLow, border: `1px solid ${border}` }}>
                <ToggleSwitch
                  label="Hide on public profile"
                  description="Keep linked LeetCode and Codeforces stats private when others inspect your profile."
                  checked={hidePlatforms}
                  disabled={hidePlatformsSaving}
                  onChange={handleToggleHidePlatforms}
                  isDark={isDark} textPri={textPri} textSec={textSec} border={border}
                />
              </div>
            </SettingCard>
          )}

          {/* ── 4. EDITOR ── */}
          {activeTab === 'editor' && (
            <SettingCard
              title="Code Editor"
              subtitle="Defaults for the built-in Arena editor."
              icon="terminal"
              {...cardProps}
            >
              <div className="divide-y" style={{ borderColor: border }}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0">
                  <div>
                    <p className="text-[13px] font-medium" style={{ color: textPri }}>Default language</p>
                    <p className="text-xs mt-0.5" style={{ color: textSec }}>Starter language when opening a problem.</p>
                  </div>
                  <select
                    value={editorLang}
                    onChange={e => handleSaveEditor(e.target.value, editorFont, editorTab, editorBinding)}
                    className="px-3 py-2 rounded-lg text-xs font-medium outline-none cursor-pointer"
                    style={{ background: inputBg, border: `1px solid ${border}`, color: textPri }}
                  >
                    <option value="cpp">C++ (GCC 14 / C++20)</option>
                    <option value="python">Python 3.12</option>
                    <option value="java">Java 21 (OpenJDK)</option>
                    <option value="javascript">JavaScript (Node.js)</option>
                    <option value="sql">SQL</option>
                  </select>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-[13px] font-medium" style={{ color: textPri }}>Font size</p>
                    <p className="text-xs mt-0.5" style={{ color: textSec }}>Editor text size in pixels.</p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {['12', '13', '14', '15', '16'].map(size => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => handleSaveEditor(editorLang, size, editorTab, editorBinding)}
                        className="plan-btn-flow px-3 py-1.5 rounded-lg text-xs font-mono cursor-pointer"
                        style={editorFont === size ? activeTabBtn : idleTabBtn}
                      >
                        {size}px
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-[13px] font-medium" style={{ color: textPri }}>Indentation</p>
                    <p className="text-xs mt-0.5" style={{ color: textSec }}>Spaces per tab stop.</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {['2', '4'].map(spaces => (
                      <button
                        key={spaces}
                        type="button"
                        onClick={() => handleSaveEditor(editorLang, editorFont, spaces, editorBinding)}
                        className="plan-btn-flow px-3.5 py-1.5 rounded-lg text-xs font-mono cursor-pointer"
                        style={editorTab === spaces ? activeTabBtn : idleTabBtn}
                      >
                        {spaces} spaces
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 last:pb-0">
                  <div>
                    <p className="text-[13px] font-medium" style={{ color: textPri }}>Keybindings</p>
                    <p className="text-xs mt-0.5" style={{ color: textSec }}>Standard editor controls or Vim mode.</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[
                      { id: 'standard', label: 'Standard' },
                      { id: 'vim', label: 'Vim' },
                    ].map(mode => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => handleSaveEditor(editorLang, editorFont, editorTab, mode.id)}
                        className="plan-btn-flow px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                        style={editorBinding === mode.id ? activeTabBtn : idleTabBtn}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {editorSaved && (
                <div
                  className="px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5"
                  style={{ background: okBg, color: okColor, border: `1px solid ${okBorder}` }}
                >
                  <span className="material-symbols-outlined !text-[15px]">check_circle</span>
                  <span>Editor settings saved.</span>
                </div>
              )}
            </SettingCard>
          )}

          {/* ── 5. APPEARANCE ── */}
          {activeTab === 'appearance' && (
            <SettingCard
              title="Appearance"
              subtitle="Switch between dark and light themes."
              icon="palette"
              {...cardProps}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-1">
                <div>
                  <p className="text-[13px] font-medium" style={{ color: textPri }}>Theme</p>
                  <p className="text-xs mt-0.5" style={{ color: textSec }}>
                    Saved in this browser and applied across all pages.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={e => { if (!isDark) toggleTheme(e); }}
                    className="plan-btn-flow px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    style={isDark ? activeTabBtn : idleTabBtn}
                  >
                    <span className="material-symbols-outlined !text-[15px]">dark_mode</span>
                    <span>Dark</span>
                  </button>
                  <button
                    type="button"
                    onClick={e => { if (isDark) toggleTheme(e); }}
                    className="plan-btn-flow px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    style={!isDark ? activeTabBtn : idleTabBtn}
                  >
                    <span className="material-symbols-outlined !text-[15px]">light_mode</span>
                    <span>Light</span>
                  </button>
                </div>
              </div>
            </SettingCard>
          )}

          {/* ── 6. NOTIFICATIONS ── */}
          {activeTab === 'notifications' && (
            <SettingCard
              title="Notifications"
              subtitle="Choose which alerts and reminders you want to receive."
              icon="notifications"
              {...cardProps}
            >
              <div className="divide-y" style={{ borderColor: border }}>
                <ToggleSwitch
                  label="Browser alerts"
                  description="Show alerts for challenge invites and streak updates."
                  checked={notifs.notifPush}
                  onChange={v => handleToggleNotif('notifPush', v)}
                  isDark={isDark} textPri={textPri} textSec={textSec} border={border}
                />
                <ToggleSwitch
                  label="Daily streak reminder"
                  description="Remind you at 8 PM if today's problem is still open."
                  checked={notifs.notifStreak}
                  onChange={v => handleToggleNotif('notifStreak', v)}
                  isDark={isDark} textPri={textPri} textSec={textSec} border={border}
                />
                <ToggleSwitch
                  label="Message popups"
                  description="Show a banner when a new friend message arrives."
                  checked={notifs.notifChat}
                  onChange={v => handleToggleNotif('notifChat', v)}
                  isDark={isDark} textPri={textPri} textSec={textSec} border={border}
                />
                <ToggleSwitch
                  label="Sound effects"
                  description="Play a short chime on submission and message events."
                  checked={notifs.chatSound}
                  onChange={v => handleToggleNotif('chatSound', v)}
                  isDark={isDark} textPri={textPri} textSec={textSec} border={border}
                />
                <ToggleSwitch
                  label="Weekly summary email"
                  description="Send a weekly recap of solved topics and streak progress."
                  checked={notifs.notifEmail}
                  onChange={v => handleToggleNotif('notifEmail', v)}
                  isDark={isDark} textPri={textPri} textSec={textSec} border={border}
                />
              </div>
            </SettingCard>
          )}

          {/* ── 7. DATA & PRIVACY ── */}
          {activeTab === 'danger' && (
            <>
              <SettingCard
                title="Data"
                subtitle="Export your account data or reset local cache."
                icon="database"
                {...cardProps}
              >
                <div className="divide-y" style={{ borderColor: border }}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 first:pt-0">
                    <div>
                      <p className="text-[13px] font-medium" style={{ color: textPri }}>Export data</p>
                      <p className="text-xs mt-0.5" style={{ color: textSec }}>
                        Download your profile, rating, and linked stats as JSON.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportData}
                      className="plan-btn-flow px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
                      style={idleTabBtn}
                    >
                      <span className="material-symbols-outlined !text-[15px]">download</span>
                      <span>Export JSON</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
                    <div>
                      <p className="text-[13px] font-medium" style={{ color: textPri }}>Clear local cache</p>
                      <p className="text-xs mt-0.5" style={{ color: textSec }}>
                        Remove saved editor drafts and cached API responses. You stay signed in.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearCache}
                      className="plan-btn-flow px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
                      style={idleTabBtn}
                    >
                      <span className="material-symbols-outlined !text-[15px]">cleaning_services</span>
                      <span>Clear Cache</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 last:pb-0">
                    <div>
                      <p className="text-[13px] font-medium" style={{ color: textPri }}>Log out</p>
                      <p className="text-xs mt-0.5" style={{ color: textSec }}>
                        Sign out of this device and return to the login screen.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { logout(); navigate('/'); }}
                      className="plan-btn-flow px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
                      style={idleTabBtn}
                    >
                      <span className="material-symbols-outlined !text-[15px]">logout</span>
                      <span>Log out</span>
                    </button>
                  </div>
                </div>

                {cacheCleared && (
                  <div
                    className="px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5"
                    style={{ background: okBg, color: okColor, border: `1px solid ${okBorder}` }}
                  >
                    <span className="material-symbols-outlined !text-[15px]">check_circle</span>
                    <span>Local cache cleared.</span>
                  </div>
                )}
              </SettingCard>

              <SettingCard
                title="Delete Account"
                subtitle="Permanently remove your account and all saved data."
                icon="shield"
                {...cardProps}
              >
                <div
                  className="p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{ background: errBg, border: `1px solid ${errBorder}` }}
                >
                  <div>
                    <p className="text-[13px] font-semibold" style={{ color: errColor }}>
                      Permanent action
                    </p>
                    <p className="text-xs mt-0.5 leading-relaxed" style={{ color: textSec }}>
                      Your ratings, friends, and solved history cannot be recovered after deletion.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    className="plan-btn-flow px-4 py-2 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                    style={{ background: errColor, color: '#FFFFFF' }}
                  >
                    Delete Account
                  </button>
                </div>
              </SettingCard>
            </>
          )}
        </div>
      </div>
    </div>
  );

  if (embedded) return inner;
  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      {inner}
    </DashboardLayout>
  );
}

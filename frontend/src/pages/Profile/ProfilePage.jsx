import { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import { buildAchievements } from './achievementsCatalog.js';
import { getInitials } from '../../utils/initials.js';

function ProfilePage({ theme, toggleTheme }) {
  const isDark   = theme === 'dark';
  const navigate = useNavigate();
  const fileRef  = useRef(null);

  const { user, updateUser } = useAuth();

  const [editing,       setEditing]       = useState(false);
  const [username,      setUsername]      = useState('');
  const [bio,           setBio]           = useState('');
  const [avatarSrc,     setAvatarSrc]     = useState(null);
  const [avatarFile,    setAvatarFile]    = useState(null);
  const [removeAvatar,  setRemoveAvatar]  = useState(false);
  const [avatarBroken,  setAvatarBroken]  = useState(false);
  const [saving,        setSaving]        = useState(false);
  const [saveError,     setSaveError]     = useState('');

  // Platform stats & weak topics
  const [platforms,     setPlatforms]     = useState([]);
  const [topics,        setTopics]        = useState([]);
  const [loadingData,   setLoadingData]   = useState(true);
  const [activeTab,     setActiveTab]     = useState('all');
  const [selectedBadge, setSelectedBadge] = useState(null);
  const [badgeSearch,   setBadgeSearch]   = useState('');
  const [unlockedOnly,  setUnlockedOnly]  = useState(false);
  const [showAllBadges, setShowAllBadges] = useState(false);
  const [pinnedIds,     setPinnedIds]     = useState([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`algomind_pinned_badges_${user?.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setPinnedIds(parsed.slice(0, 5));
      }
    } catch {}
    const onUpdated = (e) => {
      if (Array.isArray(e?.detail)) setPinnedIds(e.detail.slice(0, 5));
    };
    window.addEventListener('algomind:badges-updated', onUpdated);
    return () => window.removeEventListener('algomind:badges-updated', onUpdated);
  }, [user?.id]);

  useEffect(() => {
    if (user) {
      setUsername(user.username ?? '');
      setBio(user.bio ?? '');
      setAvatarSrc(prev => (avatarFile || removeAvatar) ? prev : (user.avatar ?? null));
      setAvatarBroken(false);
    }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    Promise.all([
      api.get('/analytics/dashboard/').catch(() => null),
      api.get('/analytics/weak-areas/').catch(() => null),
    ]).then(([dashData, topicData]) => {
      setPlatforms(Array.isArray(dashData?.platforms) ? dashData.platforms : []);
      setTopics(Array.isArray(topicData?.weak_areas) ? topicData.weak_areas : []);
    }).finally(() => setLoadingData(false));
  }, []);

  const surface   = isDark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(255, 255, 255, 0.85)';
  const surfaceLo = isDark ? 'rgba(255, 255, 255, 0.02)'  : 'rgba(241, 245, 249, 0.6)';
  const border    = isDark ? 'rgba(255, 255, 255, 0.08)'  : 'rgba(0, 0, 0, 0.07)';
  const textPri   = isDark ? '#F8FAFC' : '#0F172A';
  const textSec   = isDark ? '#94A3B8' : '#64748B';

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setAvatarFile(file);
    setRemoveAvatar(false);
    setAvatarBroken(false);
    const reader = new FileReader();
    reader.onload = (ev) => setAvatarSrc(ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setAvatarFile(null);
    setAvatarSrc(null);
    setRemoveAvatar(true);
    setAvatarBroken(false);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveError('');
    try {
      let updated;
      if (avatarFile) {
        const fd = new FormData();
        fd.append('username', username);
        fd.append('bio', bio);
        fd.append('avatar', avatarFile);
        updated = await api.patchForm('/auth/profile/', fd);
      } else {
        const payload = { username, bio };
        if (removeAvatar) payload.remove_avatar = true;
        updated = await api.patch('/auth/profile/', payload);
      }
      updateUser(updated);
      setAvatarSrc(updated?.avatar ?? null);
      setAvatarFile(null);
      setRemoveAvatar(false);
      setAvatarBroken(false);
      setEditing(false);
    } catch (err) {
      const msg = err?.username?.[0] ?? err?.bio?.[0] ?? err?.detail ?? 'Save failed.';
      setSaveError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setUsername(user?.username ?? '');
    setBio(user?.bio ?? '');
    setAvatarSrc(user?.avatar ?? null);
    setAvatarFile(null);
    setRemoveAvatar(false);
    setAvatarBroken(false);
    setSaveError('');
    setEditing(false);
  };

  const displayName    = user?.username ?? '...';
  const initials       = getInitials(displayName);
  const resolvedAvatar = removeAvatar ? null : (avatarSrc ?? user?.avatar ?? null);

  // Real data metrics
  const totalSolved   = platforms.reduce((s, p) => s + (p.stats?.problems_solved ?? 0), 0);
  const totalContests = platforms.reduce((s, p) => s + (p.stats?.contests ?? 0), 0);
  const maxRating     = Math.max(0, ...platforms.map(p => p.stats?.rating ?? 0));
  const appStreak     = typeof user?.streak === 'number' ? user.streak : 0;
  const bestStreak    = appStreak;

  // Study plan completions from localStorage
  const savedPlan = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(`algomind_plan_progress_${user?.id}`) || '{}');
    } catch {
      return {};
    }
  }, [user?.id]);
  const completedPlanTopics = useMemo(() => new Set(savedPlan.completed || []), [savedPlan]);

  // Topic solve helpers (accepts either a string slug or array of keywords)
  const getTopicSolved = (slugKeywords) => {
    const keywords = (Array.isArray(slugKeywords) ? slugKeywords : [slugKeywords])
      .map(k => String(k || '').toLowerCase())
      .filter(Boolean);
    if (keywords.length === 0) return 0;

    let count = 0;
    for (const t of topics) {
      const slug = (t.topic_slug || '').toLowerCase();
      const name = (t.topic_name || '').toLowerCase();
      if (keywords.some(k => slug.includes(k) || name.includes(k))) {
        count += t.problems_solved || 0;
      }
    }
    for (const p of platforms) {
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

  // Real verifiable achievements (180+ across DSA, Core CS, Solving, Streak, Contests, Skills)
  const allAchievements = useMemo(() => {
    return buildAchievements({
      totalSolved,
      bestStreak,
      totalContests,
      maxRating,
      completedPlanTopics,
      getTopicSolved,
      platforms,
      user,
    });
  }, [totalSolved, bestStreak, totalContests, maxRating, completedPlanTopics, topics, platforms, user]);

  const earnedCount = allAchievements.filter(a => a.earned).length;

  const categoryCounts = useMemo(() => {
    const counts = { all: allAchievements.length };
    allAchievements.forEach(a => {
      const cat = a.category.toLowerCase();
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [allAchievements]);

  const filteredAchievements = useMemo(() => {
    let list = allAchievements;
    if (activeTab !== 'all') {
      list = list.filter(a => a.category.toLowerCase() === activeTab.toLowerCase());
    }
    if (unlockedOnly) {
      list = list.filter(a => a.earned);
    }
    if (badgeSearch.trim()) {
      const q = badgeSearch.trim().toLowerCase();
      list = list.filter(a =>
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    }
    return list;
  }, [allAchievements, activeTab, unlockedOnly, badgeSearch]);

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      <div className="space-y-6 w-full pb-12">

        {/* ── Profile Header Card ── */}
        <div className="rounded-2xl p-6 sm:p-8 relative overflow-hidden border backdrop-blur-xl"
          style={{ background: surface, borderColor: border, boxShadow: isDark ? '0 4px 24px -2px rgba(0,0,0,0.3)' : '0 4px 20px -4px rgba(0,0,0,0.06)' }}>
          <div className="absolute top-0 left-0 right-0 h-24 pointer-events-none"
            style={{ background: isDark ? 'linear-gradient(180deg, rgba(99,102,241,0.08) 0%, transparent 100%)' : 'linear-gradient(180deg, rgba(99,102,241,0.05) 0%, transparent 100%)' }} />

          <div className="relative z-10 flex flex-col sm:flex-row gap-6 items-start">
            {/* Avatar */}
            <div className="shrink-0 flex flex-col items-center">
              <div
                className="relative group w-20 h-20 rounded-2xl overflow-hidden shadow-md cursor-pointer border"
                style={{ borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }}
                onClick={() => editing && fileRef.current?.click()}
              >
                {resolvedAvatar && !avatarBroken ? (
                  <img
                    src={resolvedAvatar}
                    alt="profile"
                    className="w-full h-full object-cover"
                    onError={() => setAvatarBroken(true)}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xl font-bold"
                    style={{ background: isDark ? '#27272A' : '#E4E4E7', color: isDark ? '#E4E4E7' : '#18181B' }}>
                    {initials}
                  </div>
                )}
                {editing && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="material-symbols-outlined text-white text-xl">photo_camera</span>
                  </div>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
              {editing && (
                <div className="flex items-center justify-center gap-1.5 mt-2">
                  <button
                    type="button"
                    className="text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap shadow-tinted-primary bg-eased-primary text-white"
                    onClick={() => fileRef.current?.click()}
                  >
                    Change
                  </button>
                  {resolvedAvatar && !avatarBroken && (
                    <button
                      type="button"
                      className="text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap bg-red-500/15 text-red-400 hover:bg-red-500/25 border border-red-500/30 transition-colors"
                      onClick={handleRemoveAvatar}
                    >
                      Remove
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* User Info */}
            <div className="flex-grow min-w-0">
              {editing ? (
                <div className="space-y-3">
                  <input
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder="Username"
                    className="w-full px-4 py-2.5 rounded-xl text-base font-semibold outline-none"
                    style={{ background: surfaceLo, border: `1px solid ${border}`, color: textPri }}
                  />
                  <textarea
                    value={bio}
                    onChange={e => setBio(e.target.value)}
                    rows={2}
                    placeholder="Tell us about yourself..."
                    className="w-full px-4 py-2.5 rounded-xl text-xs outline-none resize-none leading-relaxed"
                    style={{ background: surfaceLo, border: `1px solid ${border}`, color: textSec }}
                  />
                  {saveError && <p className="text-xs text-red-500">{saveError}</p>}
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={handleSave}
                      disabled={saving}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-2 cursor-pointer disabled:opacity-60"
                      style={{ background: '#6366F1' }}>
                      {saving && <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />}
                      Save Profile
                    </button>
                    <button
                      onClick={handleCancel}
                      className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                      style={{ background: surfaceLo, color: textSec, border: `1px solid ${border}` }}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h1 className="text-xl sm:text-2xl font-headline font-bold tracking-tight" style={{ color: textPri }}>
                        {displayName}
                      </h1>
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-md uppercase tracking-wider"
                          style={{
                            background: user?.plan_tier === 'pro'
                              ? 'rgba(167, 139, 250, 0.15)'
                              : user?.plan_tier === 'plus'
                                ? 'rgba(99, 102, 241, 0.15)'
                                : 'rgba(255, 255, 255, 0.06)',
                            color: user?.plan_tier === 'pro'
                              ? '#A78BFA'
                              : user?.plan_tier === 'plus'
                                ? '#818CF8'
                                : textSec,
                          }}>
                          {user?.plan_tier ? `${user.plan_tier.toUpperCase()} TIER` : 'BASIC TIER'}
                        </span>
                        {user?.plan_tier !== 'pro' && (
                          <button
                            className="text-xs font-semibold flex items-center gap-1 px-2.5 py-0.5 rounded-md transition-gpu hover:opacity-85 cursor-pointer"
                            style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#818CF8', border: '1px solid rgba(99, 102, 241, 0.2)' }}
                            onClick={() => navigate('/plans')}>
                            <span className="material-symbols-outlined text-[12px]">bolt</span>
                            Upgrade
                          </button>
                        )}
                        <span className="text-xs font-semibold" style={{ color: '#818CF8' }}>
                          {user?.rating ?? 1000} Elo
                        </span>
                        {user?.date_joined && (
                          <span className="text-xs" style={{ color: textSec }}>
                            · Joined {new Date(user.date_joined).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => setEditing(true)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-gpu hover:bg-white/[0.05] cursor-pointer"
                      style={{ background: surfaceLo, color: textPri, border: `1px solid ${border}` }}>
                      <span className="material-symbols-outlined text-sm">edit</span>
                      Edit Profile
                    </button>
                  </div>
                  <p className="text-xs mt-2.5 leading-relaxed max-w-xl" style={{ color: textSec }}>
                    {user?.bio || 'No bio provided. Click Edit Profile to add your background and goals.'}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Segmented Metrics Strip ── */}
        <div className="rounded-2xl p-5 border"
          style={{ background: isDark ? '#111113' : '#FFFFFF', borderColor: border }}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 divide-y sm:divide-y-0 sm:divide-x"
            style={{ borderColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.08)' }}>
            {[
              { label: 'Total Solved',   value: totalSolved.toLocaleString(), sub: 'Across platforms', color: textPri },
              { label: 'Contests',       value: totalContests,                sub: 'Rated appearances', color: textPri },
              { label: 'Contest Rating', value: maxRating > 0 ? maxRating : '—', sub: 'Peak rating', color: '#7C3AED' },
            ].map(({ label, value, sub, color }, idx) => (
              <div key={label} className={`flex flex-col ${idx > 0 ? 'sm:pl-6 pt-3 sm:pt-0' : ''}`}>
                <p className="text-xs font-medium" style={{ color: textSec }}>{label}</p>
                <p className="text-xl font-bold tracking-tight mt-0.5" style={{ color }}>{value}</p>
                <p className="text-xs mt-0.5" style={{ color: textSec }}>{sub}</p>
              </div>
            ))}
          </div>
        </div>

        {/* ── Connected Platforms ── */}
        <div className="rounded-2xl p-6 border backdrop-blur-xl"
          style={{ background: surface, borderColor: border }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: textSec }}>Connected Platforms</h2>
            <button
              onClick={() => navigate('/settings')}
              className="text-xs font-semibold hover:underline"
              style={{ color: '#818CF8' }}>
              Manage Connections →
            </button>
          </div>

          {loadingData ? (
            <div className="py-6 flex justify-center">
              <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : platforms.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {platforms.map(p => {
                const s = p.stats ?? {};
                const isLc = p.platform_name === 'leetcode';
                const profileUrl = isLc
                  ? `https://leetcode.com/${p.handle}/`
                  : `https://codeforces.com/profile/${p.handle}`;
                return (
                  <div key={p.id} className="rounded-xl p-4 border"
                    style={{ background: surfaceLo, borderColor: border }}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold"
                          style={{ background: isLc ? 'rgba(245, 158, 11, 0.15)' : 'rgba(99, 102, 241, 0.15)', color: isLc ? '#F59E0B' : '#818CF8' }}>
                          {isLc ? 'LC' : 'CF'}
                        </div>
                        <div>
                          <p className="text-sm font-semibold capitalize" style={{ color: textPri }}>{p.platform_name}</p>
                          <p className="text-xs" style={{ color: textSec }}>@{p.handle}</p>
                        </div>
                      </div>
                      <a href={profileUrl} target="_blank" rel="noopener noreferrer"
                        className="text-xs font-medium flex items-center gap-1 hover:underline"
                        style={{ color: '#818CF8' }}>
                        <span>Profile</span>
                        <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                      </a>
                    </div>
                    {s.rating > 0 && (
                      <div className="flex items-center justify-between text-xs px-1 mb-2">
                        <span className="text-xs uppercase font-semibold" style={{ color: textSec }}>Contest Rating</span>
                        <span className="font-bold text-amber-500 font-mono">{s.rating}</span>
                      </div>
                    )}
                    <div className="grid grid-cols-4 gap-1.5 text-center pt-2 border-t"
                      style={{ borderColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)' }}>
                      {[
                        { label: 'Solved', val: s.problems_solved ?? 0, color: textPri },
                        { label: 'Easy',   val: s.easy_solved ?? 0,     color: '#5FA885' },
                        { label: 'Medium', val: (s.medium_solved !== undefined && s.medium_solved !== null) ? s.medium_solved : Math.max(0, (s.problems_solved ?? 0) - (s.easy_solved ?? 0) - (s.hard_solved ?? 0)), color: '#F59E0B' },
                        { label: 'Hard',   val: s.hard_solved ?? 0,     color: '#EF4444' },
                      ].map(({ label, val, color }) => (
                        <div key={label} className="p-1.5 rounded-lg" style={{ background: surface }}>
                          <p className="text-xs font-bold" style={{ color }}>{val}</p>
                          <p className="text-xs uppercase font-medium mt-0.5" style={{ color: textSec }}>{label}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-6">
              <p className="text-xs mb-3" style={{ color: textSec }}>No platforms connected yet.</p>
              <button
                onClick={() => navigate('/settings')}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white"
                style={{ background: '#6366F1' }}>
                Connect LeetCode / Codeforces
              </button>
            </div>
          )}
        </div>

        {/* ── Badges (Top 5 + Show more) ── */}
        <div className="rounded-2xl p-6 border"
          style={{ background: isDark ? '#111113' : '#F5F5F7', borderColor: border }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold tracking-tight" style={{ color: textPri }}>Badges</h2>
              <p className="text-xs mt-0.5" style={{ color: textSec }}>
                {earnedCount} earned · showing top {Math.min(5, Math.max(earnedCount, 0))}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="text-xs font-medium hover:underline cursor-pointer"
                style={{ color: textSec }}
              >
                Customize
              </button>
              <button
                type="button"
                onClick={() => setShowAllBadges(true)}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                style={{ borderColor: border, color: textPri }}
              >
                Show more
              </button>
            </div>
          </div>

          {(() => {
            const earned = allAchievements.filter(a => a.earned);
            const selected = pinnedIds.length > 0
              ? pinnedIds.map(id => earned.find(a => a.id === id)).filter(Boolean)
              : [];
            const top5 = (selected.length > 0 ? selected : earned).slice(0, 5);

            if (top5.length === 0) {
              return (
                <p className="text-xs py-4 text-center" style={{ color: textSec }}>
                  No badges earned yet.
                </p>
              );
            }

            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {top5.map((badge) => (
                  <div
                    key={badge.id}
                    className="rounded-xl p-3.5 border flex flex-col items-center text-center"
                    style={{ background: isDark ? '#18181B' : '#EDEDEF', borderColor: border }}
                  >
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center mb-2"
                      style={{ background: isDark ? '#27272A' : '#E4E4E7', color: '#7C3AED' }}
                    >
                      <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: "'FILL' 1" }}>
                        {badge.icon}
                      </span>
                    </div>
                    <p className="text-xs font-semibold truncate w-full" style={{ color: textPri }}>{badge.title}</p>
                    <p className="text-xs truncate w-full mt-0.5" style={{ color: textSec }}>{badge.subtitle}</p>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* All Badges Modal */}
        {showAllBadges && (
          <div
            className="fixed inset-0 z-[260] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
            onClick={() => setShowAllBadges(false)}
          >
            <div
              className="modal-pop w-full max-w-3xl max-h-[82svh] rounded-2xl overflow-hidden flex flex-col border"
              style={{ background: isDark ? '#111113' : '#F5F5F7', borderColor: border }}
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: border }}>
                <div>
                  <h2 className="text-base font-semibold" style={{ color: textPri }}>All Badges</h2>
                  <p className="text-xs mt-0.5" style={{ color: textSec }}>{earnedCount} of {allAchievements.length} earned</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllBadges(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  style={{ color: textSec }}
                >
                  <span className="material-symbols-outlined text-lg">close</span>
                </button>
              </div>
              <div className="p-5 overflow-y-auto custom-scrollbar grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {allAchievements.map((badge) => (
                  <div
                    key={badge.id}
                    className="rounded-xl p-3 border flex flex-col items-center text-center"
                    style={{
                      background: isDark ? '#18181B' : '#EDEDEF',
                      borderColor: badge.earned ? 'rgba(124, 58, 237, 0.35)' : border,
                      opacity: badge.earned ? 1 : 0.45,
                    }}
                  >
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center mb-2"
                      style={{
                        background: isDark ? '#27272A' : '#E4E4E7',
                        color: badge.earned ? '#7C3AED' : textSec,
                      }}
                    >
                      <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: badge.earned ? "'FILL' 1" : "'FILL' 0" }}>
                        {badge.icon}
                      </span>
                    </div>
                    <p className="text-xs font-semibold truncate w-full" style={{ color: textPri }}>{badge.title}</p>
                    <p className="text-xs truncate w-full mt-0.5" style={{ color: textSec }}>{badge.subtitle}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>
    </DashboardLayout>
  );
}

export default ProfilePage;

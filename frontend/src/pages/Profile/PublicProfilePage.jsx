import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import { getInitials } from '../../utils/initials.js';
import { getUserAvatarStyle } from '../../utils/avatarColor.js';
import { buildAchievements } from '../Profile/achievementsCatalog.js';

function formatJoinedDate(dateStr) {
  if (!dateStr) return 'Joined recently';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Joined recently';
    return `Joined ${d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`;
  } catch {
    return 'Joined recently';
  }
}

function formatSyncDate(dateStr) {
  if (!dateStr) return 'Synced';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Synced';
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 3600) return 'Synced recently';
    if (diff < 86400) return 'Synced today';
    return `Synced ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  } catch {
    return 'Synced';
  }
}

function formatSubDate(ts) {
  if (!ts) return '—';
  try {
    const ms = ts > 1e12 ? ts : ts * 1000;
    return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return '—';
  }
}

function DifficultyBar({ easy, medium, hard, total, isDark, surfLow, textPri, textSec }) {
  const [hovered, setHovered] = useState(null); // 'easy' | 'medium' | 'hard' | null
  const segments = [
    { key: 'easy',   label: 'Easy',   val: easy,   color: isDark ? '#6BBF97' : '#2F855A' },
    { key: 'medium', label: 'Medium', val: medium, color: isDark ? '#D4A85E' : '#A16207' },
    { key: 'hard',   label: 'Hard',   val: hard,   color: isDark ? '#D97777' : '#B83232' },
  ];

  return (
    <div className="space-y-3 pt-1">
      {/* Single segmented bar with per-segment hover tooltip */}
      <div className="relative pt-1">
        <div
          className="flex h-2.5 w-full rounded-full gap-1"
          style={{ background: surfLow }}
          onMouseLeave={() => setHovered(null)}
        >
          {total > 0 && segments.map((seg, idx) => {
            if (seg.val <= 0) return null;
            const widthPct = (seg.val / total) * 100;
            const isActive = hovered === seg.key;
            const isDimmed = hovered !== null && !isActive;
            return (
              <div
                key={seg.key}
                className="relative h-full first:rounded-l-full last:rounded-r-full transition-opacity duration-150 cursor-default"
                style={{
                  width: `${widthPct}%`,
                  minWidth: '8px',
                  background: seg.color,
                  opacity: isDimmed ? 0.35 : 1,
                }}
                onMouseEnter={() => setHovered(seg.key)}
              >
                {isActive && (
                  <div
                    className={`pointer-events-none absolute -top-9 px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold whitespace-nowrap z-20 ${
                      idx === 0 ? 'left-0' : idx === segments.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'
                    }`}
                    style={{
                      background: isDark ? '#27272A' : '#09090B',
                      color: '#F4F4F5',
                      boxShadow: '0 8px 20px -6px rgba(0,0,0,0.45)',
                    }}
                  >
                    <span style={{ color: seg.color }}>{seg.label}</span>
                    <span className="ml-1.5">{seg.val}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Clean legend: no %, generous spacing so labels & counts never merge */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        {segments.map((seg) => (
          <div
            key={seg.key}
            className="inline-flex items-center gap-2 transition-opacity duration-150"
            style={{ opacity: hovered !== null && hovered !== seg.key ? 0.45 : 1 }}
            onMouseEnter={() => setHovered(seg.key)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: seg.color }} />
            <span className="font-medium" style={{ color: textSec }}>{seg.label}</span>
            <span className="font-mono font-semibold" style={{ color: textPri }}>{seg.val}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PublicProfilePage({ theme, toggleTheme }) {
  const { username } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const isDark = theme === 'dark';

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [friendActionLoading, setFriendActionLoading] = useState(false);
  const [friendActionMsg, setFriendActionMsg] = useState('');

  const cardBg = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F7F7F9 52%, #F1F1F4 100%)';
  const surfLow = isDark ? '#18181B' : '#EAEAEF';
  const border  = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(9, 9, 11, 0.08)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const accent  = isDark ? '#A78BFA' : '#7C3AED';
  const btnBg   = isDark ? '#F4F4F5' : '#09090B';
  const btnFg   = isDark ? '#09090B' : '#FFFFFF';

  const fetchProfile = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    try {
      const data = await api.get(`/auth/profile/${username}/`);
      setProfile(data);
      setNotFound(false);
    } catch (err) {
      if (err?.detail === 'Not found.' || err?.detail?.includes('404')) {
        setNotFound(true);
      }
    } finally {
      if (isInitial) setLoading(false);
    }
  }, [username]);

  // Fetch once on mount and on tab focus (no aggressive 5s polling!)
  useEffect(() => {
    fetchProfile(true);
    const onFocus = () => fetchProfile(false);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [fetchProfile]);

  const platList = profile?.platforms || [];
  const primaryPlat = platList.find(p => p.platform_name === 'leetcode') || platList[0] || null;
  const totalSolvedAcross = platList.reduce((s, p) => s + Number(p.problems_solved || 0), 0);
  const displayStreak = Math.max(
    Number(profile?.streak || 0),
    ...platList.map(p => Number(p.streak || 0))
  );
  const bestStreak = Math.max(
    displayStreak,
    ...platList.map(p => Number(p.max_streak || 0))
  );

  // Showcased badges (top 5 earned from the 300-badge catalog)
  const { earnedBadges, showcasedBadges } = useMemo(() => {
    if (!profile) return { earnedBadges: [], showcasedBadges: [] };
    const totalContests = platList.reduce((s, p) => s + Number(p.contests || 0), 0);
    const maxRating = Math.max(Number(profile.rating || 0), ...platList.map(p => Number(p.rating || 0)));
    const completedPlanTopics = new Set(
      Array.from({ length: profile.completed_plans_count || 0 }, (_, i) => `topic-${i}`)
    );
    const all = buildAchievements({
      totalSolved: totalSolvedAcross,
      bestStreak,
      totalContests,
      maxRating,
      completedPlanTopics,
      platforms: platList,
      user: profile,
    });
    const earned = all.filter(b => b.earned);
    // Prioritize highest-tier badges for showcase
    return { earnedBadges: earned, showcasedBadges: earned.slice(-5).reverse() };
  }, [profile, platList, totalSolvedAcross, bestStreak]);

  const handleAddFriend = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (!profile?.id || friendActionLoading) return;
    setFriendActionLoading(true);
    setFriendActionMsg('');
    try {
      const res = await api.post('/friends/send/', { receiver_id: profile.id });
      setProfile(prev => ({
        ...prev,
        friendship_status: res?.detail?.includes('accepted') ? 'friends' : 'request_sent',
      }));
      setFriendActionMsg('Request sent');
      setTimeout(() => setFriendActionMsg(''), 3000);
    } catch (e) {
      setFriendActionMsg(e?.detail || 'Could not send request');
      setTimeout(() => setFriendActionMsg(''), 3000);
    } finally {
      setFriendActionLoading(false);
    }
  };

  const initials = getInitials(profile?.username ?? username ?? '??');
  const avatarStyle = getUserAvatarStyle(profile?.username || profile?.id || username);
  const recentSubs = Array.isArray(profile?.recent_submissions) ? profile.recent_submissions.slice(0, 4) : [];

  const getPlatformUrl = (plat) => {
    if (!plat?.handle) return null;
    if (plat.platform_name === 'leetcode') return `https://leetcode.com/u/${plat.handle}/`;
    if (plat.platform_name === 'codeforces') return `https://codeforces.com/profile/${plat.handle}`;
    return null;
  };

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      <div className="w-full space-y-6 pb-12 page-enter">

        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-gpu cursor-pointer"
            style={{ background: surfLow, color: textSec }}
          >
            <span className="material-symbols-outlined !text-[15px]">arrow_back</span>
            <span>Back</span>
          </button>
          <span className="text-xs font-medium uppercase tracking-[0.14em]" style={{ color: textSec }}>
            Inspect
          </span>
        </div>

        {/* Loading */}
        {loading && (
          <div className="space-y-4">
            <div className="h-36 rounded-2xl shimmer" />
            <div className="h-44 rounded-2xl shimmer" />
          </div>
        )}

        {/* Not Found */}
        {!loading && notFound && (
          <section className="rounded-2xl p-12 text-center space-y-4" style={{ background: cardBg }}>
            <div className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center" style={{ background: surfLow, color: textSec }}>
              <span className="material-symbols-outlined !text-[24px]">person_off</span>
            </div>
            <div>
              <h2 className="font-semibold" style={{ color: textPri }}>User not found</h2>
              <p className="text-xs mt-1" style={{ color: textSec }}>
                No AlgoMind account exists for <strong>@{username}</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/friends')}
              className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: btnBg, color: btnFg }}
            >
              Back to Friends
            </button>
          </section>
        )}

        {/* Profile Content */}
        {!loading && profile && (
          <div className="space-y-6">

            {/* Identity Hero Card (fewer lines, clean spacing, unique muted avatar color) */}
            <section className="rounded-2xl p-6 sm:p-8" style={{ background: cardBg }}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                <div
                  className="w-20 h-20 rounded-2xl overflow-hidden flex items-center justify-center shrink-0"
                  style={{ background: avatarStyle.bg }}
                >
                  {profile.avatar ? (
                    <img src={profile.avatar} alt={profile.username} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-2xl font-bold tracking-wide" style={{ color: avatarStyle.fg }}>
                      {initials}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-bold font-headline tracking-tight" style={{ color: textPri }}>
                      {profile.username}
                    </h1>
                    {profile.is_admin && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                        style={{ background: surfLow, color: textSec }}>
                        Admin
                      </span>
                    )}
                    {profile.plan_tier === 'pro' && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                        style={{ background: isDark ? 'rgba(167,139,250,0.14)' : 'rgba(124,58,237,0.10)', color: accent }}>
                        Pro
                      </span>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed max-w-2xl" style={{ color: textSec }}>
                    {profile.bio || 'No bio added yet.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs font-mono" style={{ color: textSec }}>
                    <span>
                      <strong style={{ color: accent }}>{profile.rating ?? 1000}</strong> Elo
                    </span>
                    <span>
                      <strong style={{ color: textPri }}>{displayStreak}d</strong> streak
                    </span>
                    <span>
                      <strong style={{ color: textPri }}>{totalSolvedAcross}</strong> solved
                    </span>
                    {profile.date_joined && (
                      <span>{formatJoinedDate(profile.date_joined)}</span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 w-full sm:w-auto flex flex-col sm:items-end gap-1.5">
                  {profile.friendship_status === 'self' ? (
                    <button
                      type="button"
                      onClick={() => navigate('/settings')}
                      className="w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
                      style={{ background: surfLow, color: textPri }}
                    >
                      Edit Profile
                    </button>
                  ) : profile.friendship_status === 'friends' ? (
                    <span
                      className="w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-medium text-center"
                      style={{
                        background: isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.10)',
                        color: isDark ? '#6BBF97' : '#2F855A',
                      }}
                    >
                      Friends
                    </span>
                  ) : profile.friendship_status === 'request_sent' ? (
                    <span
                      className="w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-medium text-center"
                      style={{ background: surfLow, color: textSec }}
                    >
                      Request Sent
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={friendActionLoading}
                      onClick={handleAddFriend}
                      className="w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      style={{ background: btnBg, color: btnFg }}
                    >
                      {friendActionLoading ? 'Sending...' : 'Add Friend'}
                    </button>
                  )}
                  {friendActionMsg && (
                    <span className="text-[11px]" style={{ color: accent }}>{friendActionMsg}</span>
                  )}
                </div>
              </div>
            </section>

            {/* Platforms Section (spacious clean cards with direct profile link, streak & breakdown) */}
            {profile.platforms_hidden ? (
              <section className="rounded-2xl p-6 flex items-center gap-4" style={{ background: cardBg }}>
                <span className="material-symbols-outlined !text-[22px]" style={{ color: textSec }}>visibility_off</span>
                <div>
                  <h2 className="font-semibold" style={{ color: textPri }}>Connected platforms are private</h2>
                  <p className="text-xs mt-0.5" style={{ color: textSec }}>
                    This user has chosen to hide external platform statistics.
                  </p>
                </div>
              </section>
            ) : (
              <>
                {platList.length > 0 ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {platList.map((plat) => {
                      const isLc = plat.platform_name === 'leetcode';
                      const totalSolved = Number(plat.problems_solved || 0);
                      const easySolved  = Number(plat.easy_solved || 0);
                      const hardSolved  = Number(plat.hard_solved || 0);
                      const medSolved   = (plat.medium_solved !== undefined && plat.medium_solved !== null)
                        ? Number(plat.medium_solved)
                        : Math.max(0, totalSolved - easySolved - hardSolved);
                      const profileUrl = getPlatformUrl(plat);
                      const pStreak = Number(plat.streak || 0);
                      const pMaxStreak = Number(plat.max_streak || pStreak);

                      return (
                        <section
                          key={plat.platform_name}
                          className="rounded-2xl p-6 sm:p-7 space-y-6 dash-card-hover"
                          style={{ background: cardBg }}
                        >
                          {/* Header + Direct External Profile Link */}
                          <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                              <h2 className="font-semibold capitalize" style={{ color: textPri }}>
                                {isLc ? 'LeetCode' : plat.platform_name === 'codeforces' ? 'Codeforces' : plat.platform_name}
                              </h2>
                              <p className="text-xs font-mono mt-1 truncate" style={{ color: textSec }}>
                                @{plat.handle}
                                {plat.last_updated ? ` · ${formatSyncDate(plat.last_updated)}` : ''}
                              </p>
                            </div>

                            {profileUrl && (
                              <a
                                href={profileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium shrink-0"
                                style={{ background: surfLow, color: textPri }}
                              >
                                <span>Open Profile</span>
                                <span className="material-symbols-outlined !text-[14px]">open_in_new</span>
                              </a>
                            )}
                          </div>

                          {/* Primary Stats Row (open spacing, no inner heavy borders) */}
                          <div className="grid grid-cols-3 gap-4">
                            <div>
                              <p className="text-xs" style={{ color: textSec }}>Questions Done</p>
                              <p className="text-2xl font-bold font-mono tracking-tight mt-1" style={{ color: textPri }}>
                                {totalSolved}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs" style={{ color: textSec }}>Streak</p>
                              <p className="text-2xl font-bold font-mono tracking-tight mt-1" style={{ color: textPri }}>
                                {pStreak}d
                              </p>
                              <p className="text-[11px] font-mono mt-0.5" style={{ color: textSec }}>
                                Best {pMaxStreak}d
                              </p>
                            </div>
                            <div>
                              <p className="text-xs" style={{ color: textSec }}>Contest Rating</p>
                              <p className="text-2xl font-bold font-mono tracking-tight mt-1" style={{ color: plat.rating > 0 ? accent : textSec }}>
                                {plat.rating > 0 ? plat.rating : '—'}
                              </p>
                            </div>
                          </div>

                          <DifficultyBar
                            easy={easySolved}
                            medium={medSolved}
                            hard={hardSolved}
                            total={totalSolved}
                            isDark={isDark}
                            surfLow={surfLow}
                            textPri={textPri}
                            textSec={textSec}
                          />
                        </section>
                      );
                    })}
                  </div>
                ) : (
                  <section className="rounded-2xl p-8 text-center" style={{ background: cardBg }}>
                    <p className="text-xs" style={{ color: textSec }}>
                      No coding platforms connected yet.
                    </p>
                  </section>
                )}

                {/* Showcased Badges */}
                <section className="rounded-2xl p-6 sm:p-7 space-y-4" style={{ background: cardBg }}>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-semibold" style={{ color: textPri }}>Showcased Badges</h2>
                    <span className="text-xs font-mono" style={{ color: textSec }}>
                      {earnedBadges.length} earned
                    </span>
                  </div>

                  {showcasedBadges.length === 0 ? (
                    <p className="text-xs py-4" style={{ color: textSec }}>
                      No badges unlocked yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      {showcasedBadges.map((badge) => (
                        <div
                          key={badge.id}
                          className="rounded-xl p-4 flex flex-col gap-2"
                          style={{ background: surfLow }}
                        >
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center"
                            style={{ background: badge.gradient, color: badge.badgeColor }}
                          >
                            <span className="material-symbols-outlined !text-[18px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                              {badge.icon}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate" style={{ color: textPri }}>{badge.title}</p>
                            <p className="text-[11px] font-mono truncate mt-0.5" style={{ color: textSec }}>{badge.subtitle}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Recent Submissions (spacious table row format — NOT tightly packed) */}
                <section className="rounded-2xl overflow-hidden" style={{ background: cardBg }}>
                  <div className="flex items-baseline justify-between px-6 sm:px-7 py-5">
                    <h2 className="font-semibold" style={{ color: textPri }}>Recent Submissions</h2>
                    <span className="text-xs font-mono" style={{ color: textSec }}>
                      Latest {recentSubs.length}
                    </span>
                  </div>

                  {recentSubs.length === 0 ? (
                    <p className="text-xs px-6 sm:px-7 pb-8" style={{ color: textSec }}>
                      {primaryPlat ? 'No recent accepted submissions found.' : 'No platform connected to show submissions.'}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr style={{ borderBottom: `1px solid ${border}` }}>
                            <th className="py-3 pl-6 sm:pl-7 pr-4 text-xs font-medium w-12" style={{ color: textSec }}>#</th>
                            <th className="py-3 px-4 text-xs font-medium" style={{ color: textSec }}>Problem</th>
                            <th className="py-3 px-4 text-xs font-medium hidden sm:table-cell" style={{ color: textSec }}>Platform</th>
                            <th className="py-3 px-4 text-xs font-medium hidden md:table-cell" style={{ color: textSec }}>Language</th>
                            <th className="py-3 pl-4 pr-6 sm:pr-7 text-xs font-medium text-right" style={{ color: textSec }}>Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recentSubs.map((sub, idx) => (
                            <tr
                              key={sub.slug || `${sub.title}-${idx}`}
                              className="transition-colors"
                              style={{ borderBottom: idx < recentSubs.length - 1 ? `1px solid ${border}` : 'none' }}
                              onMouseEnter={e => { e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.025)' : 'rgba(9,9,11,0.02)'; }}
                              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                            >
                              <td className="py-4 pl-6 sm:pl-7 pr-4 text-xs font-mono" style={{ color: textSec }}>
                                {String(idx + 1).padStart(2, '0')}
                              </td>
                              <td className="py-4 px-4 max-w-[300px]">
                                {sub.url ? (
                                  <a
                                    href={sub.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-sm font-medium hover:underline truncate block"
                                    style={{ color: textPri }}
                                  >
                                    {sub.title}
                                  </a>
                                ) : (
                                  <span className="text-sm font-medium truncate block" style={{ color: textPri }}>
                                    {sub.title}
                                  </span>
                                )}
                              </td>
                              <td className="py-4 px-4 text-xs capitalize hidden sm:table-cell" style={{ color: textSec }}>
                                {sub.platform === 'leetcode' ? 'LeetCode' : sub.platform === 'codeforces' ? 'Codeforces' : sub.platform}
                              </td>
                              <td className="py-4 px-4 text-xs font-mono hidden md:table-cell" style={{ color: textSec }}>
                                {sub.language || '—'}
                              </td>
                              <td className="py-4 pl-4 pr-6 sm:pr-7 text-xs font-mono text-right" style={{ color: textSec }}>
                                {formatSubDate(sub.timestamp)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default PublicProfilePage;

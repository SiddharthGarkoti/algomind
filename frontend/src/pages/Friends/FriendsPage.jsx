import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';
import { getInitials } from '../../utils/initials.js';
import { getUserAvatarStyle } from '../../utils/avatarColor.js';

const initials = (name) => getInitials(name);

function FriendsPage({ theme, toggleTheme }) {
  const isDark = theme === 'dark';
  const { user } = useAuth();
  const navigate = useNavigate();

  const readCache = (path) => {
    const scope = user?.id ? String(user.id) : 'anon';
    try {
      const scoped = JSON.parse(localStorage.getItem(`algomind_api_cache_v1:${scope}:${path}`) || 'null')?.data;
      if (scoped !== undefined) return scoped;
      return JSON.parse(localStorage.getItem(`algomind_api_cache_v1:${path}`) || 'null')?.data ?? null;
    } catch { return null; }
  };
  const cachedLb = readCache('/auth/leaderboard/?limit=50');
  const cachedFriendsRaw = readCache('/friends/list/');
  const cachedFriends = Array.isArray(cachedFriendsRaw) ? cachedFriendsRaw : (cachedFriendsRaw?.results ?? null);

  const [tab,         setTab]         = useState('friends');
  const [lbMode,      setLbMode]      = useState('global');
  const [leaderboard, setLeaderboard] = useState(() => cachedLb?.leaderboard ?? []);
  const [friendsLb,   setFriendsLb]   = useState(() =>
    (cachedFriends || [])
      .map(f => f.friend)
      .filter(Boolean)
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
      .map((u, i) => ({ ...u, rank: i + 1 }))
  );
  const [friends,     setFriends]     = useState(() => cachedFriends ?? []);
  const [requests,    setRequests]    = useState([]);
  const [onlineIds,   setOnlineIds]   = useState(new Set());
  const [searchQ,     setSearchQ]     = useState('');
  const [searchRes,   setSearchRes]   = useState([]);
  const [searching,   setSearching]   = useState(false);
  const [loading,     setLoading]     = useState(() => !(cachedFriends || cachedLb));
  const [actionId,    setActionId]    = useState(null);

  const cardBg = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F7F7F9 52%, #F1F1F4 100%)';
  const surfLow = isDark ? '#18181B' : '#EAEAEF';
  const border  = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const accent  = isDark ? '#A78BFA' : '#7C3AED';
  const btnBg   = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg   = isDark ? '#09090B' : '#18181B';

  const loadLeaderboard = useCallback(() =>
    api.get('/auth/leaderboard/?limit=50').then(d => setLeaderboard(d.leaderboard ?? [])).catch(() => {}), []);
  const loadFriends = useCallback(() =>
    api.get('/friends/list/').then(d => {
      const list = Array.isArray(d) ? d : (d?.results ?? []);
      setFriends(list);
      const friendUsers = list
        .map(f => f.friend)
        .filter(Boolean)
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
        .map((u, i) => ({ ...u, rank: i + 1 }));
      setFriendsLb(friendUsers);
    }).catch(() => {}), []);
  const loadRequests = useCallback(() =>
    api.get('/friends/requests/').then(d => setRequests(Array.isArray(d) ? d : (d?.results ?? []))).catch(() => {}), []);
  const loadOnline = useCallback(() =>
    api.get('/auth/friends/online/').then(d => {
      setOnlineIds(new Set((d.friends ?? []).filter(f => f.is_online).map(f => f.id)));
    }).catch(() => {}), []);

  useEffect(() => {
    const hasInitial = Boolean(cachedFriends || cachedLb);
    if (!hasInitial) setLoading(true);
    // Load each slice independently so fast endpoints render right away instead of blocking on the slowest one
    Promise.allSettled([loadFriends(), loadLeaderboard(), loadRequests(), loadOnline()])
      .finally(() => setLoading(false));
  }, [loadLeaderboard, loadFriends, loadRequests, loadOnline]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!searchQ.trim() || searchQ.length < 2) { setSearchRes([]); return; }
    const t = setTimeout(() => {
      setSearching(true);
      api.get(`/auth/search/?q=${encodeURIComponent(searchQ)}`)
        .then(d => setSearchRes(d.results ?? []))
        .catch(() => setSearchRes([]))
        .finally(() => setSearching(false));
    }, 400);
    return () => clearTimeout(t);
  }, [searchQ]);

  const sendRequest = async (userId) => {
    setActionId(userId);
    try {
      await api.post('/friends/send/', { receiver_id: userId });
      setSearchRes(prev => prev.filter(u => u.id !== userId));
    } catch (e) { alert(e?.detail ?? 'Could not send request.'); }
    finally { setActionId(null); }
  };

  const acceptRequest = async (reqId) => {
    setActionId(reqId);
    try { await api.post(`/friends/requests/${reqId}/accept/`); loadRequests(); loadFriends(); }
    finally { setActionId(null); }
  };

  const declineRequest = async (reqId) => {
    setActionId(reqId);
    try { await api.post(`/friends/requests/${reqId}/reject/`); loadRequests(); }
    finally { setActionId(null); }
  };

  const removeFriend = async (friendUserId) => {
    if (!window.confirm('Remove this friend?')) return;
    setActionId(friendUserId);
    try { await api.delete(`/friends/remove/${friendUserId}/`); loadFriends(); }
    finally { setActionId(null); }
  };

  const openChat = (friendUser) =>
    window.dispatchEvent(new CustomEvent('algomind:openchat', { detail: { ...friendUser, id: friendUser.id } }));

  const onlineCount = friends.filter(f => onlineIds.has(f.friend?.id)).length;

  const TABS = [
    { id: 'friends',     label: 'Friends',     count: friends.length },
    { id: 'requests',    label: 'Requests',    count: requests.length },
    { id: 'add',         label: 'Find Users',  count: null },
    { id: 'leaderboard', label: 'Leaderboard', count: null },
  ];

  const Avatar = ({ userObj, size = 'w-9 h-9' }) => {
    const style = getUserAvatarStyle(userObj?.username || userObj?.id);
    return userObj?.avatar ? (
      <img
        src={userObj.avatar}
        alt={userObj.username || ''}
        className={`${size} rounded-lg object-cover shrink-0`}
        style={{ border: `1px solid ${border}` }}
      />
    ) : (
      <div
        className={`${size} rounded-lg flex items-center justify-center text-xs font-semibold shrink-0`}
        style={{
          background: style.bg,
          color: style.fg,
        }}
      >
        {initials(userObj?.username)}
      </div>
    );
  };

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      <div className="space-y-6 w-full pb-10 page-enter">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-bold font-headline tracking-tight" style={{ color: textPri }}>Friends</h1>
            <p className="text-sm mt-1 leading-relaxed" style={{ color: textSec }}>
              Connect, compare ratings, and track progress alongside peers.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg self-start sm:self-auto flex-wrap" style={{ background: surfLow, border: `1px solid ${border}` }}>
            {TABS.map(t => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className="px-3.5 py-1.5 rounded-md text-xs font-medium transition-gpu cursor-pointer flex items-center gap-1.5"
                  style={active ? {
                    background: btnBg,
                    color: btnFg,
                    border: isDark ? 'none' : '1px solid rgba(9,9,11,0.10)',
                    boxShadow: isDark ? 'none' : '0 2px 6px -2px rgba(9,9,11,0.10)',
                  } : { color: textSec }}
                >
                  <span>{t.label}</span>
                  {t.count !== null && t.count > 0 && (
                    <span
                      className="text-[11px] font-mono px-1.5 rounded"
                      style={
                        active
                          ? { background: isDark ? 'rgba(9,9,11,0.16)' : 'rgba(255,255,255,0.2)', color: btnFg }
                          : { background: isDark ? 'rgba(167,139,250,0.14)' : 'rgba(124,58,237,0.10)', color: accent }
                      }
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3-Column Matrix Summary */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Friends',  value: friends.length,  color: textPri },
            { label: 'Online',   value: onlineCount,     color: isDark ? '#6BBF97' : '#2F855A' },
            { label: 'Requests', value: requests.length, color: requests.length > 0 ? accent : textPri },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl p-4 sm:p-5 flex flex-col gap-1.5"
              style={{ background: cardBg, border: `1px solid ${border}` }}
            >
              <span className="text-xs font-medium uppercase tracking-[0.1em]" style={{ color: textSec }}>
                {stat.label}
              </span>
              <span className="text-2xl font-bold font-mono tracking-tight" style={{ color: stat.color }}>
                {stat.value}
              </span>
            </div>
          ))}
        </div>

        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-16 rounded-2xl shimmer" style={{ border: `1px solid ${border}` }} />
            ))}
          </div>
        )}

        {/* Leaderboard */}
        {!loading && tab === 'leaderboard' && (() => {
          const devUsernames = new Set(['siddharth', 'godninja']);
          const rawEntries = lbMode === 'friends'
            ? friendsLb.map((u, i) => ({ ...u, rank: i + 1, is_self: u.username === user?.username }))
            : leaderboard;
          const entries = rawEntries.filter(u => !u.is_admin && !devUsernames.has(u.username?.toLowerCase()));
          return (
            <section className="rounded-2xl overflow-hidden" style={{ background: cardBg, border: `1px solid ${border}` }}>
              <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: `1px solid ${border}` }}>
                <div>
                  <h2 className="font-semibold" style={{ color: textPri }}>Leaderboard</h2>
                  <p className="text-xs mt-0.5" style={{ color: textSec }}>Competitive rating standings</p>
                </div>
                <div className="flex items-center gap-1 p-0.5 rounded-lg" style={{ background: surfLow, border: `1px solid ${border}` }}>
                  {[
                    { id: 'global',  label: 'Global' },
                    { id: 'friends', label: 'Friends' },
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLbMode(m.id)}
                      className="px-3 py-1 rounded-md text-xs font-medium transition-gpu cursor-pointer"
                      style={lbMode === m.id ? { background: btnBg, color: btnFg } : { color: textSec }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {entries.length === 0 ? (
                <p className="text-xs py-14 text-center" style={{ color: textSec }}>
                  {lbMode === 'friends' ? 'Add friends to view a friends leaderboard.' : 'No standings available yet.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr style={{ borderBottom: `1px solid ${border}` }}>
                        <th className="py-2.5 pl-5 pr-3 text-xs font-medium w-16" style={{ color: textSec }}>Rank</th>
                        <th className="py-2.5 px-3 text-xs font-medium" style={{ color: textSec }}>Member</th>
                        <th className="py-2.5 pl-3 pr-5 text-xs font-medium text-right" style={{ color: textSec }}>Rating</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((entry, idx) => (
                        <tr
                          key={entry.id}
                          style={{
                            borderBottom: idx < entries.length - 1 ? `1px solid ${border}` : 'none',
                            background: entry.is_self ? (isDark ? 'rgba(167,139,250,0.06)' : 'rgba(124,58,237,0.05)') : 'transparent',
                          }}
                        >
                          <td className="py-3.5 pl-5 pr-3 text-xs font-mono font-semibold" style={{ color: entry.rank <= 3 ? accent : textSec }}>
                            {String(entry.rank).padStart(2, '0')}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-3">
                              <Avatar userObj={entry} size="w-8 h-8" />
                              <span className="text-sm font-medium" style={{ color: textPri }}>{entry.username}</span>
                              {entry.is_self && (
                                <span className="text-[11px] font-medium px-1.5 py-0.5 rounded" style={{ background: isDark ? 'rgba(167,139,250,0.14)' : 'rgba(124,58,237,0.10)', color: accent }}>
                                  You
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-sm font-mono font-semibold text-right" style={{ color: textPri }}>
                            {entry.rating}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })()}

        {/* Friends List */}
        {!loading && tab === 'friends' && (
          <section className="rounded-2xl overflow-hidden" style={{ background: cardBg, border: `1px solid ${border}` }}>
            <div className="px-5 py-4" style={{ borderBottom: `1px solid ${border}` }}>
              <h2 className="font-semibold" style={{ color: textPri }}>Your Friends</h2>
              <p className="text-xs mt-0.5" style={{ color: textSec }}>Message, inspect profiles, or remove connections</p>
            </div>

            {friends.length === 0 ? (
              <div className="py-16 text-center px-6">
                <p className="text-sm font-medium" style={{ color: textPri }}>No friends added yet</p>
                <p className="text-xs mt-1" style={{ color: textSec }}>Use Find Users to search by username and send requests.</p>
                <button
                  type="button"
                  onClick={() => setTab('add')}
                  className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{ background: btnBg, color: btnFg }}
                >
                  Find Users
                </button>
              </div>
            ) : (
              <div>
                {friends.map((f, idx) => {
                  const friend = f.friend;
                  const isOnline = onlineIds.has(friend?.id);
                  return (
                    <div
                      key={f.id}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                      style={{ borderBottom: idx < friends.length - 1 ? `1px solid ${border}` : 'none' }}
                      onMouseEnter={e => { e.currentTarget.style.background = isDark ? 'rgba(255,255,255,0.025)' : 'rgba(9,9,11,0.02)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <button
                        type="button"
                        onClick={() => navigate(`/profile/${friend?.username}`)}
                        className="flex items-center gap-3.5 text-left min-w-0 cursor-pointer"
                      >
                        <Avatar userObj={friend} size="w-10 h-10" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold truncate" style={{ color: textPri }}>{friend?.username}</span>
                            {isOnline && (
                              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                                style={{ background: isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.10)', color: isDark ? '#6BBF97' : '#2F855A' }}>
                                Online
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono mt-0.5" style={{ color: textSec }}>
                            Rating {friend?.rating ?? 0} · {friend?.streak ?? 0}d streak
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => navigate(`/profile/${friend?.username}`)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                          style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                        >
                          Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => openChat(friend)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                          style={{ background: btnBg, color: btnFg }}
                        >
                          Chat
                        </button>
                        <button
                          type="button"
                          disabled={actionId === friend?.id}
                          onClick={() => removeFriend(friend?.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 cursor-pointer"
                          style={{
                            background: 'transparent',
                            color: isDark ? '#D97777' : '#B83232',
                            border: `1px solid ${isDark ? 'rgba(217,119,119,0.28)' : 'rgba(184,50,50,0.22)'}`,
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Requests */}
        {!loading && tab === 'requests' && (
          <section className="rounded-2xl overflow-hidden" style={{ background: cardBg, border: `1px solid ${border}` }}>
            <div className="px-5 py-4" style={{ borderBottom: `1px solid ${border}` }}>
              <h2 className="font-semibold" style={{ color: textPri }}>Pending Requests</h2>
              <p className="text-xs mt-0.5" style={{ color: textSec }}>Accept or decline incoming invitations</p>
            </div>

            {requests.length === 0 ? (
              <p className="text-xs py-14 text-center" style={{ color: textSec }}>No pending friend requests.</p>
            ) : (
              requests.map((r, idx) => (
                <div
                  key={r.id}
                  className="px-5 py-4 flex items-center justify-between gap-3"
                  style={{ borderBottom: idx < requests.length - 1 ? `1px solid ${border}` : 'none' }}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Avatar userObj={r.sender_info} size="w-10 h-10" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: textPri }}>{r.sender_info?.username}</p>
                      <p className="text-xs font-mono mt-0.5" style={{ color: textSec }}>Rating {r.sender_info?.rating ?? 0}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={actionId === r.id}
                      onClick={() => acceptRequest(r.id)}
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      style={{ background: btnBg, color: btnFg }}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={actionId === r.id}
                      onClick={() => declineRequest(r.id)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 cursor-pointer"
                      style={{ background: 'transparent', color: textSec, border: `1px solid ${border}` }}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* Find Users */}
        {!loading && tab === 'add' && (
          <section className="rounded-2xl overflow-hidden" style={{ background: cardBg, border: `1px solid ${border}` }}>
            <div className="p-5" style={{ borderBottom: `1px solid ${border}` }}>
              <div
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5"
                style={{ background: surfLow, border: `1px solid ${border}` }}
              >
                <span className="material-symbols-outlined !text-[18px]" style={{ color: textSec }}>search</span>
                <input
                  value={searchQ}
                  onChange={e => setSearchQ(e.target.value)}
                  placeholder="Search by username..."
                  className="flex-1 bg-transparent outline-none text-sm"
                  style={{ color: textPri }}
                  autoFocus
                />
                {searching && <div className="w-4 h-4 border-2 border-zinc-400 border-t-transparent rounded-full animate-spin" />}
              </div>
            </div>

            {searchRes.length > 0 && (
              <div>
                {searchRes.map((u, idx) => (
                  <div
                    key={u.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                    style={{ borderBottom: idx < searchRes.length - 1 ? `1px solid ${border}` : 'none' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar userObj={u} size="w-9 h-9" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate" style={{ color: textPri }}>{u.username}</p>
                        <p className="text-xs font-mono" style={{ color: textSec }}>Rating {u.rating ?? 0}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={actionId === u.id}
                      onClick={() => sendRequest(u.id)}
                      className="px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      style={{ background: btnBg, color: btnFg }}
                    >
                      {actionId === u.id ? 'Sending...' : 'Add Friend'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {searchQ.length >= 2 && !searching && searchRes.length === 0 && (
              <p className="text-center text-xs py-12" style={{ color: textSec }}>No users found for "{searchQ}".</p>
            )}

            {searchQ.length < 2 && (
              <p className="text-center text-xs py-12" style={{ color: textSec }}>Type at least 2 characters to search.</p>
            )}
          </section>
        )}
      </div>
    </DashboardLayout>
  );
}

export default FriendsPage;

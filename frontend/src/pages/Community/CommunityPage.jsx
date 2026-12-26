import { useState, useEffect, useCallback } from 'react';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';

const TYPE_META = {
  update: { label: 'Update', icon: 'campaign' },
  tip:    { label: 'Tip',    icon: 'lightbulb' },
  note:   { label: 'Note',   icon: 'edit_note' },
};

const FILTERS = [
  { label: 'All',       value: '' },
  { label: 'Updates',   value: 'update' },
  { label: 'Tips',      value: 'tip' },
  { label: 'Dev Notes', value: 'note' },
];

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.max(0, Math.floor(diff / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function CommunityPage({ theme, toggleTheme }) {
  const isDark = theme === 'dark';
  const { user } = useAuth();

  const [posts,       setPosts]       = useState([]);
  const [filter,      setFilter]      = useState('');
  const [loading,     setLoading]     = useState(true);
  const [likeLoading, setLikeLoading] = useState({});

  /* Comments state per post */
  const [expandedComments,  setExpandedComments]  = useState({});
  const [postComments,      setPostComments]      = useState({});
  const [commentsLoading,   setCommentsLoading]   = useState({});
  const [newCommentBody,    setNewCommentBody]    = useState({});
  const [commentSubmitting, setCommentSubmitting] = useState({});

  /* Admin post creation state */
  const isAdmin = Boolean(user?.is_admin || user?.is_staff);
  const [showCreate, setShowCreate] = useState(false);
  const [newPost,    setNewPost]    = useState({ post_type: 'update', title: '', body: '', tags: '' });
  const [creating,   setCreating]   = useState(false);

  // Monotone design tokens
  const cardBg = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F7F7F9 52%, #F1F1F4 100%)';
  const surfLow  = isDark ? '#18181B' : '#EAEAEF';
  const border   = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(9, 9, 11, 0.10)';
  const textPri  = isDark ? '#F4F4F5' : '#09090B';
  const textSec  = isDark ? '#A1A1AA' : '#52525B';
  const primaryBtnBg = isDark ? '#F4F4F5' : '#09090B';
  const primaryBtnFg = isDark ? '#09090B' : '#FFFFFF';

  const getTypeStyle = (type) => {
    if (type === 'tip') {
      return {
        color: isDark ? '#6BBF97' : '#2F855A',
        bg: isDark ? 'rgba(95, 168, 133, 0.12)' : 'rgba(47, 133, 90, 0.10)',
      };
    }
    return {
      color: textPri,
      bg: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(9, 9, 11, 0.06)',
    };
  };

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const url = filter ? `/community/posts/?type=${filter}` : '/community/posts/';
      const data = await api.get(url);
      const rawPosts = Array.isArray(data) ? data : (data?.results ?? []);
      setPosts(rawPosts);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { fetchPosts(); }, [fetchPosts]);

  const handleLike = async (postId) => {
    if (likeLoading[postId]) return;
    setLikeLoading(l => ({ ...l, [postId]: true }));
    try {
      const res = await api.post(`/community/posts/${postId}/like/`);
      setPosts(prev => prev.map(p =>
        p.id === postId
          ? { ...p, liked_by_me: res.liked, like_count: res.like_count }
          : p
      ));
    } catch { /* ignore */ }
    finally { setLikeLoading(l => ({ ...l, [postId]: false })); }
  };

  const toggleComments = async (postId) => {
    const nextState = !expandedComments[postId];
    setExpandedComments(prev => ({ ...prev, [postId]: nextState }));

    if (nextState && !postComments[postId]) {
      setCommentsLoading(c => ({ ...c, [postId]: true }));
      try {
        const data = await api.get(`/community/posts/${postId}/comments/`);
        setPostComments(prev => ({ ...prev, [postId]: data }));
      } catch {
        setPostComments(prev => ({ ...prev, [postId]: [] }));
      } finally {
        setCommentsLoading(c => ({ ...c, [postId]: false }));
      }
    }
  };

  const handleAddComment = async (postId, e) => {
    e.preventDefault();
    const text = (newCommentBody[postId] || '').trim();
    if (!text) return;

    setCommentSubmitting(c => ({ ...c, [postId]: true }));
    try {
      const added = await api.post(`/community/posts/${postId}/comments/`, { body: text });
      setPostComments(prev => ({
        ...prev,
        [postId]: [...(prev[postId] || []), added],
      }));
      setNewCommentBody(prev => ({ ...prev, [postId]: '' }));
      setPosts(prev => prev.map(p =>
        p.id === postId
          ? { ...p, comment_count: (p.comment_count ?? 0) + 1 }
          : p
      ));
    } catch { /* ignore */ }
    finally { setCommentSubmitting(c => ({ ...c, [postId]: false })); }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newPost.title.trim() || !newPost.body.trim()) return;
    setCreating(true);
    try {
      await api.post('/community/posts/create/', newPost);
      setNewPost({ post_type: 'update', title: '', body: '', tags: '' });
      setShowCreate(false);
      fetchPosts();
    } catch (err) {
      alert(err?.detail ?? 'Could not create post.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <DashboardLayout theme={theme} toggleTheme={toggleTheme}>
      <div className="w-full space-y-5 page-enter">

        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-bold font-headline tracking-tight" style={{ color: textPri }}>
              Community
            </h1>
            <p className="text-sm mt-1 leading-relaxed" style={{ color: textSec }}>
              Updates, engineering notes, and discussions across AlgoMind.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCreate(v => !v)}
              className="shrink-0 self-start sm:self-auto px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-gpu cursor-pointer"
              style={{ background: primaryBtnBg, color: primaryBtnFg }}
            >
              <span className="material-symbols-outlined !text-[16px]">
                {showCreate ? 'close' : 'add'}
              </span>
              {showCreate ? 'Close' : 'New Post'}
            </button>
          )}
        </div>

        {/* Filter Bar */}
        <div
          className="flex items-center justify-between flex-wrap gap-3 pb-4"
          style={{ borderBottom: `1px solid ${border}` }}
        >
          <div className="flex items-center gap-2 flex-wrap">
            {FILTERS.map(f => {
              const active = filter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFilter(f.value)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium transition-gpu cursor-pointer"
                  style={
                    active
                      ? { background: primaryBtnBg, color: primaryBtnFg }
                      : { background: 'transparent', color: textSec, border: `1px solid ${border}` }
                  }
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          {!loading && (
            <span className="text-xs font-mono" style={{ color: textSec }}>
              {posts.length} {posts.length === 1 ? 'post' : 'posts'}
            </span>
          )}
        </div>

        {/* Admin: Create Post Form */}
        {isAdmin && showCreate && (
          <form
            onSubmit={handleCreate}
            className="rounded-2xl p-6 space-y-4 task-card-anim"
            style={{ background: cardBg, border: `1px solid ${border}` }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold" style={{ color: textPri }}>Create Post</h2>
              <div className="flex items-center gap-1.5">
                {['update', 'tip', 'note'].map(t => {
                  const active = newPost.post_type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setNewPost(p => ({ ...p, post_type: t }))}
                      className="px-3 py-1 rounded-md text-xs font-medium transition-gpu cursor-pointer"
                      style={
                        active
                          ? { background: primaryBtnBg, color: primaryBtnFg }
                          : { background: surfLow, color: textSec, border: `1px solid ${border}` }
                      }
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                required
                placeholder="Post title"
                value={newPost.title}
                onChange={e => setNewPost(p => ({ ...p, title: e.target.value }))}
                className="md:col-span-2 rounded-lg px-3.5 py-2.5 text-sm outline-none"
                style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
              />
              <input
                placeholder="Tags (comma-separated)"
                value={newPost.tags}
                onChange={e => setNewPost(p => ({ ...p, tags: e.target.value }))}
                className="rounded-lg px-3.5 py-2.5 text-sm outline-none"
                style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
              />
            </div>

            <textarea
              required
              rows={5}
              placeholder="Write your update, tip, or note..."
              value={newPost.body}
              onChange={e => setNewPost(p => ({ ...p, body: e.target.value }))}
              className="w-full rounded-lg px-3.5 py-2.5 text-sm leading-relaxed outline-none resize-y"
              style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
            />

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
                style={{ background: 'transparent', color: textSec, border: `1px solid ${border}` }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
                style={{ background: primaryBtnBg, color: primaryBtnFg }}
              >
                {creating ? 'Publishing...' : 'Publish'}
              </button>
            </div>
          </form>
        )}

        {/* Loading Skeletons */}
        {loading && (
          <div className="space-y-4">
            {[1, 2].map(i => (
              <div
                key={i}
                className="rounded-2xl p-6 space-y-3"
                style={{ background: cardBg, border: `1px solid ${border}` }}
              >
                <div className="h-4 w-40 rounded shimmer" />
                <div className="h-5 w-72 rounded shimmer" />
                <div className="h-3.5 w-full rounded shimmer" />
                <div className="h-3.5 w-4/5 rounded shimmer" />
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!loading && posts.length === 0 && (
          <section
            className="rounded-2xl px-6 py-20 flex flex-col items-center justify-center text-center min-h-[360px]"
            style={{ background: cardBg, border: `1px solid ${border}` }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
              style={{ background: surfLow, border: `1px solid ${border}`, color: textSec }}
            >
              <span className="material-symbols-outlined !text-[20px]">forum</span>
            </div>
            <h2 className="font-semibold" style={{ color: textPri }}>No posts yet</h2>
            <p className="text-xs mt-1.5 max-w-sm leading-relaxed" style={{ color: textSec }}>
              Community announcements, practice tips, and engineering notes will appear here.
            </p>
            {isAdmin && !showCreate && (
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="mt-5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                style={{ background: primaryBtnBg, color: primaryBtnFg }}
              >
                Write first post
              </button>
            )}
          </section>
        )}

        {/* Posts Feed */}
        {!loading && posts.length > 0 && (
          <div className="space-y-4">
            {posts.map((post, idx) => {
              const meta = TYPE_META[post.post_type] ?? TYPE_META.update;
              const typeStyle = getTypeStyle(post.post_type);
              const author = post.author_info;
              const isLiked = Boolean(post.liked_by_me);
              const authorIsAdmin = Boolean(author?.is_staff || author?.is_admin);

              return (
                <article
                  key={post.id}
                  className={`community-post rounded-2xl p-6 dash-card-hover task-card-anim stagger-${Math.min(4, idx + 1)}`}
                  style={{ background: cardBg, border: `1px solid ${border}` }}
                >
                  {/* Author Header */}
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
                      >
                        <span className="material-symbols-outlined !text-[18px]">{meta.icon}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold truncate" style={{ color: textPri }}>
                            {author?.username ?? 'Member'}
                          </span>
                          {authorIsAdmin && (
                            <span
                              className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                              style={{ background: surfLow, color: textSec, border: `1px solid ${border}` }}
                            >
                              {author?.username === 'Siddharth' ? 'Owner' : 'Admin'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span
                            className="text-[11px] font-medium px-1.5 py-0.5 rounded"
                            style={{ background: typeStyle.bg, color: typeStyle.color }}
                          >
                            {meta.label}
                          </span>
                          <span className="text-xs font-mono" style={{ color: textSec }}>
                            {timeAgo(post.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="space-y-2 max-w-[76ch]">
                    <h2 className="font-semibold tracking-tight" style={{ color: textPri }}>
                      {post.title}
                    </h2>
                    <p
                      className="text-sm leading-relaxed whitespace-pre-line break-words"
                      style={{ color: textSec }}
                    >
                      {post.body.split(/(https?:\/\/[^\s]+)/g).map((chunk, i) => {
                        if (/^https?:\/\/[^\s]+$/.test(chunk)) {
                          return (
                            <a
                              key={i}
                              href={chunk}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline hover:opacity-80"
                              style={{ color: textPri }}
                            >
                              {chunk}
                            </a>
                          );
                        }
                        return chunk.split(/(\*\*.*?\*\*)/g).map((part, j) => {
                          if (part.startsWith('**') && part.endsWith('**')) {
                            return (
                              <strong key={`${i}-${j}`} className="font-semibold" style={{ color: textPri }}>
                                {part.slice(2, -2)}
                              </strong>
                            );
                          }
                          return <span key={`${i}-${j}`}>{part}</span>;
                        });
                      })}
                    </p>
                  </div>

                  {/* Footer: Tags + Actions */}
                  <div
                    className="flex items-center justify-between flex-wrap gap-3 mt-5 pt-4"
                    style={{ borderTop: `1px solid ${border}` }}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(post.tag_list ?? []).map(tag => (
                        <span
                          key={tag}
                          className="text-xs font-mono px-2 py-0.5 rounded-md"
                          style={{ background: surfLow, color: textSec }}
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-gpu cursor-pointer"
                        style={{
                          color: expandedComments[post.id] ? textPri : textSec,
                          background: expandedComments[post.id] ? surfLow : 'transparent',
                        }}
                        onClick={() => toggleComments(post.id)}
                      >
                        <span className="material-symbols-outlined !text-[16px]">chat_bubble_outline</span>
                        <span>{post.comment_count ?? 0}</span>
                      </button>
                      <button
                        type="button"
                        disabled={likeLoading[post.id]}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-gpu disabled:opacity-50 cursor-pointer"
                        style={{
                          color: isLiked ? (isDark ? '#D97777' : '#B83232') : textSec,
                          background: isLiked ? (isDark ? 'rgba(217,119,119,0.12)' : 'rgba(184,50,50,0.08)') : 'transparent',
                        }}
                        onClick={() => handleLike(post.id)}
                      >
                        <span
                          className="material-symbols-outlined !text-[16px]"
                          style={{ fontVariationSettings: isLiked ? "'FILL' 1" : "'FILL' 0" }}
                        >
                          favorite
                        </span>
                        <span>{post.like_count}</span>
                      </button>
                    </div>
                  </div>

                  {/* Expandable Comments Section */}
                  {expandedComments[post.id] && (
                    <div className="mt-4 pt-4 space-y-3" style={{ borderTop: `1px solid ${border}` }}>
                      <p className="text-xs font-medium uppercase tracking-[0.1em]" style={{ color: textSec }}>
                        Discussion ({postComments[post.id]?.length ?? post.comment_count ?? 0})
                      </p>

                      {user ? (
                        <form onSubmit={(e) => handleAddComment(post.id, e)} className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Write a comment..."
                            value={newCommentBody[post.id] || ''}
                            onChange={(e) => setNewCommentBody(b => ({ ...b, [post.id]: e.target.value }))}
                            className="flex-1 rounded-lg px-3.5 py-2 text-xs outline-none"
                            style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
                          />
                          <button
                            type="submit"
                            disabled={commentSubmitting[post.id] || !newCommentBody[post.id]?.trim()}
                            className="px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-40 cursor-pointer"
                            style={{ background: primaryBtnBg, color: primaryBtnFg }}
                          >
                            {commentSubmitting[post.id] ? '...' : 'Post'}
                          </button>
                        </form>
                      ) : (
                        <p className="text-xs" style={{ color: textSec }}>
                          Sign in to join the discussion.
                        </p>
                      )}

                      {commentsLoading[post.id] ? (
                        <div className="py-3 text-xs" style={{ color: textSec }}>
                          Loading comments...
                        </div>
                      ) : (postComments[post.id] || []).length === 0 ? (
                        <p className="text-xs py-1" style={{ color: textSec }}>
                          No comments yet.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1 custom-scrollbar">
                          {(postComments[post.id] || []).map(comment => (
                            <div
                              key={comment.id}
                              className="p-3 rounded-lg flex items-start gap-2.5"
                              style={{ background: surfLow, border: `1px solid ${border}` }}
                            >
                              <div
                                className="w-6 h-6 rounded-md flex items-center justify-center font-semibold text-xs shrink-0"
                                style={{
                                  background: isDark ? '#27272A' : '#E4E4E7',
                                  color: textPri,
                                }}
                              >
                                {(comment.author_info?.username || '?')[0].toUpperCase()}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2 mb-0.5">
                                  <span className="text-xs font-semibold truncate" style={{ color: textPri }}>
                                    {comment.author_info?.username || 'User'}
                                  </span>
                                  <span className="text-[11px] font-mono shrink-0" style={{ color: textSec }}>
                                    {timeAgo(comment.created_at)}
                                  </span>
                                </div>
                                <p
                                  className="text-xs leading-relaxed whitespace-pre-wrap break-words"
                                  style={{ color: textSec }}
                                >
                                  {comment.body}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default CommunityPage;

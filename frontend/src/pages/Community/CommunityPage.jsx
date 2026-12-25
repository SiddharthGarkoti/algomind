import { useState, useEffect, useCallback } from 'react';
import DashboardLayout from '../../components/layout/DashboardLayout.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../utils/api.js';

const TYPE_COLORS = { update: '#6366F1', tip: '#22C55E', note: '#F59E0B' };
const TYPE_ICONS  = { update: 'campaign', tip: 'lightbulb', note: 'edit_note' };
const FILTERS = [
  { label: 'All',      value: '' },
  { label: 'Updates',  value: 'update' },
  { label: 'Tips',     value: 'tip' },
  { label: 'Dev Notes', value: 'note' },
];

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60)   return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)    return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function CommunityPage({ theme, toggleTheme }) {
  const isDark  = theme === 'dark';
  const { user } = useAuth();

  const [posts,        setPosts]        = useState([]);
  const [filter,       setFilter]       = useState('');
  const [loading,      setLoading]      = useState(true);
  const [likeLoading,  setLikeLoading]  = useState({});

  /* Comments state per post */
  const [expandedComments, setExpandedComments] = useState({});
  const [postComments,     setPostComments]     = useState({});
  const [commentsLoading,  setCommentsLoading]  = useState({});
  const [newCommentBody,   setNewCommentBody]   = useState({});
  const [commentSubmitting,setCommentSubmitting]= useState({});

  /* Admin post creation state */
  const isAdmin = user?.is_admin || user?.is_staff;
  const [showCreate,   setShowCreate]   = useState(false);
  const [newPost,      setNewPost]      = useState({ post_type: 'update', title: '', body: '', tags: '' });
  const [creating,     setCreating]     = useState(false);

  const surface  = isDark ? '#1b1c1e' : '#FFFFFF';
  const surfLow  = isDark ? '#292a2c' : '#F8FAFC';
  const border   = isDark ? 'rgba(70,69,84,0.15)' : 'rgba(0,0,0,0.08)';
  const textPri  = isDark ? '#e3e2e5' : '#0F172A';
  const textSec  = isDark ? '#908fa0' : '#64748B';

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    try {
      const url = filter ? `/community/posts/?type=${filter}` : '/community/posts/';
      const data = await api.get(url);
      const rawPosts = Array.isArray(data) ? data : (data?.results ?? []);
      // Filter out any Team AlgoMind posts if present
      const filtered = rawPosts.filter(p => {
        const authorName = (p.author_info?.username || '').toLowerCase();
        const title = (p.title || '').toLowerCase();
        return !authorName.includes('team_algomind') && !authorName.includes('team algomind') && !title.includes('we want your feedback');
      });
      setPosts(filtered);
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
        [postId]: [...(prev[postId] || []), added]
      }));
      setNewCommentBody(prev => ({ ...prev, [postId]: '' }));
      setPosts(prev => prev.map(p =>
        p.id === postId
          ? { ...p, comment_count: (p.comment_count ?? 0) + 1 }
          : p
      ));
    } catch {
      /* ignore */
    } finally {
      setCommentSubmitting(c => ({ ...c, [postId]: false }));
    }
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
      <div className="space-y-6 max-w-3xl mx-auto">

        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-headline font-extrabold tracking-tight" style={{ color: textPri }}>Community</h1>
            <p className="text-sm mt-1" style={{ color: textSec }}>Updates, notes, and discussions from the community</p>
          </div>
          {isAdmin && (
            <button
              onClick={() => setShowCreate(v => !v)}
              className="shrink-0 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-gpu hover:opacity-90"
              style={{ background: '#6366F1', color: '#fff' }}>
              <span className="material-symbols-outlined text-sm">add</span>
              New Post
            </button>
          )}
        </div>

        {/* Admin: Create Post form */}
        {isAdmin && showCreate && (
          <form onSubmit={handleCreate}
            className="rounded-2xl p-6 space-y-4"
            style={{ background: surface, border: `1px solid rgba(99,102,241,0.3)` }}>
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: '#6366F1' }}>New Post</p>
            <div className="flex gap-3">
              {['update', 'tip', 'note'].map(t => (
                <button key={t} type="button"
                  onClick={() => setNewPost(p => ({ ...p, post_type: t }))}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold transition-gpu"
                  style={newPost.post_type === t
                    ? { background: TYPE_COLORS[t], color: '#fff' }
                    : { background: surfLow, color: textSec, border: `1px solid ${border}` }}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
            <input
              required
              placeholder="Post title…"
              value={newPost.title}
              onChange={e => setNewPost(p => ({ ...p, title: e.target.value }))}
              className="w-full rounded-xl px-4 py-2.5 text-sm outline-none"
              style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
            />
            <textarea
              required
              rows={4}
              placeholder="Post body…"
              value={newPost.body}
              onChange={e => setNewPost(p => ({ ...p, body: e.target.value }))}
              className="w-full rounded-xl px-4 py-2.5 text-sm outline-none resize-none"
              style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
            />
            <input
              placeholder="Tags (comma-separated, e.g. Feature, Arena)"
              value={newPost.tags}
              onChange={e => setNewPost(p => ({ ...p, tags: e.target.value }))}
              className="w-full rounded-xl px-4 py-2.5 text-sm outline-none"
              style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
            />
            <div className="flex gap-3">
              <button type="submit" disabled={creating}
                className="px-6 py-2 rounded-xl text-xs font-bold disabled:opacity-50"
                style={{ background: '#6366F1', color: '#fff' }}>
                {creating ? 'Publishing…' : 'Publish'}
              </button>
              <button type="button" onClick={() => setShowCreate(false)}
                className="px-6 py-2 rounded-xl text-xs font-bold"
                style={{ background: surfLow, color: textSec, border: `1px solid ${border}` }}>
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Filter chips */}
        <div className="flex gap-2 flex-wrap">
          {FILTERS.map(f => (
            <button key={f.value}
              onClick={() => setFilter(f.value)}
              className="px-4 py-1.5 rounded-full text-xs font-semibold transition-gpu hover:opacity-80"
              style={filter === f.value
                ? { background: '#6366F1', color: '#fff' }
                : { background: surfLow, color: textSec, border: `1px solid ${border}` }}>
              {f.label}
            </button>
          ))}
        </div>

        {/* Loading */}
        {loading && (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-40 rounded-2xl animate-pulse" style={{ background: surface }} />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && posts.length === 0 && (
          <div className="text-center py-16" style={{ color: textSec }}>
            <span className="material-symbols-outlined text-4xl block mb-3">forum</span>
            <p className="text-sm">No posts yet. Check back soon!</p>
          </div>
        )}

        {/* Posts */}
        {!loading && (
          <div className="space-y-4">
            {posts.map(post => {
              const color   = TYPE_COLORS[post.post_type] ?? '#6366F1';
              const icon    = TYPE_ICONS[post.post_type]  ?? 'article';
              const author  = post.author_info;
              const isLiked = post.liked_by_me;
              const authorIsAdmin = author?.is_staff || author?.is_admin;

              return (
                <div key={post.id}
                  className="community-post rounded-2xl p-6 transition-gpu card-3d"
                  style={{ background: surface, border: `1px solid ${border}`, boxShadow: isDark ? 'none' : '0 4px 16px -4px rgba(0,0,0,0.06)' }}>

                  {/* Author row */}
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-9 h-9 rounded-full flex items-center justify-center"
                      style={{ background: `${color}20` }}>
                      <span className="material-symbols-outlined text-base" style={{ color }}>{icon}</span>
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold" style={{ color: textPri }}>{author?.username ?? 'Community Member'}</p>
                        {(authorIsAdmin || author?.is_staff) && (
                          author?.username === 'Siddharth' ? (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 shadow-md border"
                              style={{ background: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', color: '#FFF', borderColor: '#B45309' }}>
                              <span className="material-symbols-outlined text-[10px]" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
                              Dev / Owner
                            </span>
                          ) : (
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full"
                              style={{ background: 'rgba(99,102,241,0.12)', color: '#6366F1' }}>
                              Admin
                            </span>
                          )
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full"
                          style={{ background: `${color}15`, color }}>
                          {post.post_type.charAt(0).toUpperCase() + post.post_type.slice(1)}
                        </span>
                        <span className="text-[9px]" style={{ color: textSec }}>{timeAgo(post.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Content */}
                  <div style={{ borderLeft: `3px solid ${color}`, paddingLeft: '16px' }}>
                    <h2 className="font-headline font-bold text-base mb-2" style={{ color: textPri }}>{post.title}</h2>
                    <p className="text-sm leading-relaxed whitespace-pre-line break-words" style={{ color: textSec }}>
                      {post.body.split(/(https?:\/\/[^\s]+)/g).map((chunk, i) => {
                        if (chunk.match(/(https?:\/\/[^\s]+)/)) {
                          return <a key={i} href={chunk} target="_blank" rel="noreferrer" style={{ color: '#6366F1', textDecoration: 'underline' }}>{chunk}</a>;
                        }
                        return chunk.split(/(\*\*.*?\*\*)/g).map((part, j) => {
                          if (part.startsWith('**') && part.endsWith('**')) {
                            return <strong key={`${i}-${j}`} style={{ color: textPri }}>{part.slice(2, -2)}</strong>;
                          }
                          return <span key={`${i}-${j}`}>{part}</span>;
                        });
                      })}
                    </p>
                  </div>

                  {/* Tags + Actions */}
                  <div className="flex items-center justify-between mt-4">
                    <div className="flex gap-2 flex-wrap">
                      {(post.tag_list ?? []).map(tag => (
                        <span key={tag} className="text-[9px] font-bold px-2 py-0.5 rounded-full"
                          style={{ background: surfLow, color: textSec }}>
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-4">
                      <button
                        className="flex items-center gap-1.5 text-[11px] font-bold transition-gpu hover:scale-105"
                        style={{ color: expandedComments[post.id] ? '#6366F1' : textSec }}
                        onClick={() => toggleComments(post.id)}>
                        <span className="material-symbols-outlined text-base">
                          chat_bubble_outline
                        </span>
                        {post.comment_count ?? 0}
                      </button>
                      <button
                        disabled={likeLoading[post.id]}
                        className="flex items-center gap-1.5 text-[11px] font-bold transition-gpu hover:scale-110 disabled:opacity-50"
                        style={{ color: isLiked ? '#EF4444' : textSec }}
                        onClick={() => handleLike(post.id)}>
                        <span className="material-symbols-outlined text-base"
                          style={{ fontVariationSettings: isLiked ? "'FILL' 1" : "'FILL' 0" }}>
                          favorite
                        </span>
                        {post.like_count}
                      </button>
                    </div>
                  </div>

                  {/* Expandable Comments Section */}
                  {expandedComments[post.id] && (
                    <div className="mt-4 pt-4 space-y-3" style={{ borderTop: `1px solid ${border}` }}>
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: textSec }}>
                        Discussion ({postComments[post.id]?.length ?? post.comment_count ?? 0})
                      </p>

                      {/* Comment Input */}
                      {user ? (
                        <form onSubmit={(e) => handleAddComment(post.id, e)} className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Share your thoughts or ask a question..."
                            value={newCommentBody[post.id] || ''}
                            onChange={(e) => setNewCommentBody(b => ({ ...b, [post.id]: e.target.value }))}
                            className="flex-1 rounded-xl px-3.5 py-2 text-xs outline-none"
                            style={{ background: surfLow, border: `1px solid ${border}`, color: textPri }}
                          />
                          <button
                            type="submit"
                            disabled={commentSubmitting[post.id] || !newCommentBody[post.id]?.trim()}
                            className="px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-40 transition-gpu hover:opacity-90"
                            style={{ background: '#6366F1', color: '#fff' }}>
                            {commentSubmitting[post.id] ? '...' : 'Post'}
                          </button>
                        </form>
                      ) : (
                        <p className="text-xs italic" style={{ color: textSec }}>
                          Sign in to join the conversation.
                        </p>
                      )}

                      {/* Comments List */}
                      {commentsLoading[post.id] ? (
                        <div className="py-3 text-center text-xs" style={{ color: textSec }}>
                          Loading comments...
                        </div>
                      ) : (postComments[post.id] || []).length === 0 ? (
                        <p className="text-xs py-2" style={{ color: textSec }}>
                          No comments yet. Be the first to start the discussion!
                        </p>
                      ) : (
                        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                          {(postComments[post.id] || []).map(comment => (
                            <div key={comment.id} className="p-3 rounded-xl flex items-start gap-2.5" style={{ background: surfLow }}>
                              <div className="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[10px] shrink-0"
                                style={{ background: 'linear-gradient(135deg, #6366F1 0%, #7160F3 34%, #835AF5 68%, #9333EA 100%)', color: '#fff' }}>
                                {(comment.author_info?.username || '?')[0].toUpperCase()}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="text-xs font-bold truncate" style={{ color: textPri }}>
                                    {comment.author_info?.username || 'User'}
                                  </span>
                                  <span className="text-[10px] shrink-0" style={{ color: textSec }}>
                                    {timeAgo(comment.created_at)}
                                  </span>
                                </div>
                                <p className="text-xs leading-relaxed whitespace-pre-wrap break-words" style={{ color: textPri }}>
                                  {comment.body}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default CommunityPage;

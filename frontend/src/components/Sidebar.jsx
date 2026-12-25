import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getInitials } from '../utils/initials.js';
import SignInModal from './login/SignInModal.jsx';

function Sidebar({ isDark, navigate: navProp }) {
  const navigate = navProp || useNavigate();
  const location = useLocation();
  const { user, isGuest, logout } = useAuth();

  const [isPinned, setIsPinned] = useState(() => {
    try { return localStorage.getItem('algomind_sidebar_pinned') === 'true'; } catch { return false; }
  });
  const [isHovered, setIsHovered] = useState(false);
  const [isPracticeOpen, setIsPracticeOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const isExpanded = isPinned || isHovered;

  const profileMenuRef = useRef(null);
  const profileBtnRef = useRef(null);
  const navRef = useRef(null);
  const [indicator, setIndicator] = useState({ y: 0, visible: false, animate: false });

  // Monotone palette: black shades (dark) / white shades (light), purple as fill-in accent
  const bgColor = isDark ? '#111113' : '#FFFFFF';
  const borderCol = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.08)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textMuted = isDark ? '#A1A1AA' : '#52525B';
  const textSubtle = isDark ? '#71717A' : '#71717A';
  const menuBg = isDark ? '#141416' : '#FFFFFF';

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar]);

  useEffect(() => {
    const fn = (e) => {
      if (!profileBtnRef.current?.contains(e.target) && !profileMenuRef.current?.contains(e.target))
        setIsProfileOpen(false);
    };
    window.addEventListener('click', fn);
    return () => window.removeEventListener('click', fn);
  }, []);

  // Auto-open Practice submenu if on a Practice route
  useEffect(() => {
    if (['/plan-view', '/arena', '/resources'].includes(location.pathname)) {
      if (isExpanded) setIsPracticeOpen(true);
    }
  }, [location.pathname, isExpanded]);

  const NAV_PRIMARY = [
    { path: '/dashboard',  icon: 'home',      label: 'Home' },
    { path: '/analytics',  icon: 'bar_chart', label: 'Analytics' },
  ];

  const PRACTICE_ITEMS = [
    { path: '/plan-view', icon: 'edit_note',  label: 'Plan' },
    { path: '/arena',     icon: 'terminal',   label: 'Arena' },
    { path: '/resources', icon: 'menu_book',  label: 'Resources' },
  ];

  const NAV_CHALLENGES = [
    { path: '/challenges', icon: 'flag', label: 'Challenges' },
  ];

  const NAV_SECONDARY = [
    { path: '/friends',   icon: 'group',  label: 'Friends' },
    { path: '/community', icon: 'public', label: 'Community' },
  ];

  const NAV_BOTTOM = [
    { path: '/settings', icon: 'settings', label: 'Settings' },
    { path: '/support',  icon: 'help',     label: 'Support' },
  ];

  const avatarUrl = user?.avatar || null;
  const displayName = user?.username || (isGuest ? 'Guest' : 'Account');

  const handleLogout = async (e) => {
    e?.stopPropagation?.();
    setIsProfileOpen(false);
    await logout();
  };

  // Smooth sliding active tab indicator across route changes
  useLayoutEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const activeEl = navEl.querySelector('.nav-item.active-item');
    if (!activeEl) {
      setIndicator(prev => ({ ...prev, visible: false }));
      return;
    }
    const targetY = activeEl.offsetTop;
    let prevY = targetY;
    try {
      const saved = sessionStorage.getItem('algomind_sidebar_indicator_y');
      if (saved !== null && !Number.isNaN(Number(saved))) prevY = Number(saved);
    } catch {}

    if (prevY !== targetY) {
      setIndicator({ y: prevY, visible: true, animate: false });
      const raf1 = requestAnimationFrame(() => {
        const raf2 = requestAnimationFrame(() => {
          setIndicator({ y: targetY, visible: true, animate: true });
        });
        navEl._raf2 = raf2;
      });
      try { sessionStorage.setItem('algomind_sidebar_indicator_y', String(targetY)); } catch {}
      return () => {
        cancelAnimationFrame(raf1);
        if (navEl._raf2) cancelAnimationFrame(navEl._raf2);
      };
    } else {
      setIndicator({ y: targetY, visible: true, animate: true });
      try { sessionStorage.setItem('algomind_sidebar_indicator_y', String(targetY)); } catch {}
    }
  }, [location.pathname, isPracticeOpen]);

  const togglePin = (e) => {
    e.stopPropagation();
    setIsPinned(p => {
      const next = !p;
      try { localStorage.setItem('algomind_sidebar_pinned', String(next)); } catch {}
      return next;
    });
  };

  const NavItem = ({ path, icon, label, muted = false }) => (
    <NavLink
      to={path}
      end={path === '/dashboard'}
      className={({ isActive }) => `nav-item${isActive ? ' active-item' : ''}`}
      style={({ isActive }) => ({
        color: isActive ? textPri : (muted ? textSubtle : textMuted),
        opacity: muted && !isActive ? 0.68 : 1,
      })}
    >
      <div className="icon-container">
        <span className="material-symbols-outlined !text-[20px]">{icon}</span>
      </div>
      <div className="text-sm font-medium sidebar-content-text">{label}</div>
    </NavLink>
  );

  return (
    <>
      <div className={`sidebar-spacer${isExpanded ? ' pinned' : ''}`} aria-hidden="true" />
      <aside
        id="sidebar"
        className={`flex flex-col shrink-0${isExpanded ? ' expanded' : ''}`}
        style={{
          background: bgColor,
          borderRight: `1px solid ${borderCol}`,
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => { setIsHovered(false); if (!isPinned) setIsPracticeOpen(false); setIsProfileOpen(false); }}
      >
        {/* Top Section: User Avatar + Username + <> Collapse Toggle */}
        <div
          className="relative flex items-center h-16 shrink-0"
          style={{ borderBottom: `1px solid ${borderCol}` }}
        >
          <button
            ref={profileBtnRef}
            type="button"
            className="flex items-center flex-1 min-w-0 h-full text-left cursor-pointer focus-visible:outline-2"
            onClick={(e) => {
              e.stopPropagation();
              if (!isExpanded) {
                togglePin(e);
                return;
              }
              if (isGuest && !user) {
                setShowSignIn(true);
              } else {
                setIsProfileOpen(p => !p);
              }
            }}
            title={displayName}
          >
            <div className="w-[72px] h-16 flex items-center justify-center shrink-0">
              <div
                className="h-8 w-8 rounded-lg overflow-hidden shrink-0 flex items-center justify-center"
                style={{ border: `1px solid ${borderCol}` }}
              >
                {avatarUrl && !avatarFailed ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-xs font-semibold text-white"
                    style={{ backgroundColor: '#7C3AED' }}
                  >
                    {getInitials(user?.username || displayName)}
                  </div>
                )}
              </div>
            </div>
            <span
              className="sidebar-content-text text-sm font-semibold truncate flex-1 pr-1"
              style={{ color: textPri }}
            >
              {displayName}
            </span>
          </button>

          {/* Two <> collapse/expand arrows */}
          <button
            type="button"
            onClick={togglePin}
            className="sidebar-content-text mr-3 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-white/10"
            style={{ color: textMuted }}
            title={isPinned ? 'Collapse sidebar' : 'Keep sidebar open'}
            aria-label={isPinned ? 'Collapse sidebar' : 'Keep sidebar open'}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M6.25 4.5L3 8l3.25 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.75 4.5L13 8l-3.25 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {/* Account Dropdown */}
          {isProfileOpen && user && (
            <div
              ref={profileMenuRef}
              className="absolute top-[60px] left-2.5 right-2.5 rounded-xl p-1.5 z-[100] notif-dropdown"
              style={{
                background: menuBg,
                border: `1px solid ${borderCol}`,
                boxShadow: isDark ? '0 14px 32px -8px rgba(0,0,0,0.65)' : '0 14px 32px -8px rgba(9,9,11,0.12)',
              }}
            >
              <button
                type="button"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-white/5 cursor-pointer"
                style={{ color: textPri }}
                onClick={() => { setIsProfileOpen(false); navigate('/profile'); }}
              >
                <span className="material-symbols-outlined !text-[18px] opacity-75">person</span>
                Profile
              </button>
              <button
                type="button"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-white/5 cursor-pointer"
                style={{ color: textPri }}
                onClick={() => { setIsProfileOpen(false); navigate('/settings'); }}
              >
                <span className="material-symbols-outlined !text-[18px] opacity-75">settings</span>
                Settings
              </button>
              <div className="my-1" style={{ borderTop: `1px solid ${borderCol}` }} />
              <button
                type="button"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-red-500/10 cursor-pointer"
                style={{ color: '#EF4444' }}
                onClick={handleLogout}
              >
                <span className="material-symbols-outlined !text-[18px]">logout</span>
                Log Out
              </button>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav ref={navRef} className="relative flex-grow flex flex-col py-3 overflow-y-auto overflow-x-hidden">
          {indicator.visible && (
            <div
              className="sidebar-active-indicator"
              style={{
                transform: `translate3d(0, ${indicator.y}px, 0)`,
                transition: indicator.animate
                  ? 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease'
                  : 'none',
              }}
              aria-hidden="true"
            />
          )}

          {/* Section 1: Home, Analytics, Practice, Challenges */}
          <div className="space-y-0.5">
            {NAV_PRIMARY.map(item => <NavItem key={item.path} {...item} />)}

            {/* Practice submenu */}
            <div className={`${isPracticeOpen ? 'submenu-active' : ''}`}>
              <div
                role="button"
                tabIndex={0}
                className="nav-item cursor-pointer"
                style={{ color: textMuted }}
                onClick={e => { e.stopPropagation(); if (isExpanded) setIsPracticeOpen(p => !p); }}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (isExpanded) setIsPracticeOpen(p => !p); } }}
              >
                <div className="icon-container"><span className="material-symbols-outlined !text-[20px]">code</span></div>
                <div className="text-sm font-medium flex-grow text-left sidebar-content-text">Practice</div>
                <div className="sidebar-content-text pr-3">
                  <span className={`material-symbols-outlined !text-[18px] transition-transform duration-200${isPracticeOpen ? ' rotate-180' : ''}`}>expand_more</span>
                </div>
              </div>
              <div className="submenu-container">
                <div className="py-1 space-y-0.5">
                  {PRACTICE_ITEMS.map(({ path, icon, label }) => (
                    <NavLink
                      key={path}
                      to={path}
                      className="flex items-center h-9 pl-[62px] pr-3 text-sm transition-colors gap-2.5 rounded-lg mx-2.5"
                      style={({ isActive }) => ({
                        color: isActive ? textPri : textMuted,
                        backgroundColor: isActive ? (isDark ? '#1A1A1D' : '#F4F4F5') : 'transparent',
                        fontWeight: isActive ? '600' : '400',
                      })}
                    >
                      <span className="material-symbols-outlined !text-[18px]">{icon}</span>
                      <span>{label}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            </div>

            {NAV_CHALLENGES.map(item => <NavItem key={item.path} {...item} />)}
          </div>

          {/* Divider */}
          <div className="my-3 mx-3" style={{ borderTop: `1px solid ${borderCol}` }} />

          {/* Section 2: Secondary (lighter/muted shade) */}
          <div className="space-y-0.5">
            {NAV_SECONDARY.map(item => <NavItem key={item.path} {...item} muted />)}

            <NavLink
              to="/chatbot"
              className={({ isActive }) => `nav-item${isActive ? ' active-item' : ''}`}
              style={({ isActive }) => ({
                color: isActive ? textPri : textSubtle,
                opacity: isActive ? 1 : 0.68,
              })}
            >
              <div className="icon-container flex items-center justify-center">
                <img src="/milo.png" alt="MILO" className="w-5 h-5 rounded-md object-cover" />
              </div>
              <div className="text-sm font-medium sidebar-content-text">MILO</div>
            </NavLink>
          </div>

          {/* Push bottom section down */}
          <div className="flex-grow" />

          {/* Divider */}
          <div className="my-3 mx-3" style={{ borderTop: `1px solid ${borderCol}` }} />

          {/* Section 3: Bottom — Settings & Support */}
          <div className="space-y-0.5">
            {NAV_BOTTOM.map(item => <NavItem key={item.path} {...item} />)}
            {isGuest && !user && (
              <button
                type="button"
                onClick={() => setShowSignIn(true)}
                className="nav-item text-left transition-gpu w-[calc(100%-20px)]"
                style={{ color: '#7C3AED' }}
              >
                <div className="icon-container"><span className="material-symbols-outlined !text-[20px]">login</span></div>
                <div className="text-sm font-semibold sidebar-content-text">Sign In</div>
              </button>
            )}
          </div>
        </nav>
      </aside>

      <SignInModal
        isOpen={showSignIn}
        onClose={() => setShowSignIn(false)}
        onSuccess={() => { setShowSignIn(false); navigate('/dashboard'); }}
      />
    </>
  );
}

export default Sidebar;

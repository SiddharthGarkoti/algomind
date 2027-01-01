import { useState, useEffect, useLayoutEffect, useRef, lazy, Suspense } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getInitials } from '../utils/initials.js';
import SignInModal from './login/SignInModal.jsx';
import extensionCardImg from '../assets/extension-card.png';
import extensionCardLightImg from '../assets/extension-card-light.png';

const EXTENSION_STORE_URL = 'https://chromewebstore.google.com/detail/lfpemlimminiefikoofinbldcjoalbib';

const SettingsPage = lazy(() => import('../pages/Settings/SettingsPage.jsx'));
const SupportPage = lazy(() => import('../pages/Support/SupportPage.jsx'));

/* Minimal line-art cat face SVG for MILO */
function CatIcon({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 10L4.2 4.5L9.2 7.5C10.1 7.2 11 7 12 7C13 7 13.9 7.2 14.8 7.5L19.8 4.5L19 10C19.6 11.1 20 12.4 20 13.7C20 17.7 16.4 20.5 12 20.5C7.6 20.5 4 17.7 4 13.7C4 12.4 4.4 11.1 5 10Z" />
      <circle cx="9.2" cy="13.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="13.2" r="0.9" fill="currentColor" stroke="none" />
      <path d="M10.9 15.6C11.4 16.1 12.6 16.1 13.1 15.6L12 14.6L10.9 15.6Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/* Minimal crossed-swords SVG for Challenges */
function SwordsIcon({ className = 'w-5 h-5' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.5 17.5L3 6V3H6L17.5 14.5" />
      <path d="M13 19L19 13" />
      <path d="M16 16L20 20" />
      <path d="M19 21L21 19" />
      <path d="M14.5 6.5L18 3H21V6L17.5 9.5" />
      <path d="M5 14L9 18" />
      <path d="M7 17L4 20" />
      <path d="M3 19L5 21" />
    </svg>
  );
}

// Persists across route remounts so hovering the sidebar never auto-collapses on page switch
let sharedSidebarHovered = false;

function Sidebar({ isDark, navigate: navProp, toggleTheme }) {
  const navigate = navProp || useNavigate();
  const location = useLocation();
  const { user, isGuest, logout } = useAuth();

  const [isPinned, setIsPinned] = useState(() => {
    try { return localStorage.getItem('algomind_sidebar_pinned') === 'true'; } catch { return false; }
  });
  const [isHovered, setIsHovered] = useState(() => sharedSidebarHovered);
  const [isPracticeOpen, setIsPracticeOpen] = useState(() => {
    try { return localStorage.getItem('algomind_sidebar_practice_open') === 'true'; } catch { return false; }
  });
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // 'settings' | 'support' | null
  const isExpanded = isPinned || isHovered;

  const profileMenuRef = useRef(null);
  const profileBtnRef = useRef(null);
  const navRef = useRef(null);
  const indicatorRef = useRef(null);
  const mountedPathRef = useRef(null);
  const [indicator, setIndicator] = useState({ y: 0, height: 38, isSubmenu: false, visible: false, animate: true });

  // Monotone palette: black shades (dark), softer neutral gray shades (light)
  const bgColor = isDark ? '#111113' : '#F5F5F7';
  const borderCol = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.09)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textMuted = isDark ? '#A1A1AA' : '#52525B';
  const textSubtle = isDark ? '#71717A' : '#71717A';
  const menuBg = isDark ? '#141416' : '#F5F5F7';
  const modalBg = isDark ? '#111113' : '#F2F2F5';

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

  // Close popup modal on Escape
  useEffect(() => {
    if (!activeModal) return;
    const onKey = (e) => { if (e.key === 'Escape') setActiveModal(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal]);

  const PRACTICE_ITEMS = [
    { path: '/plan-view', icon: 'edit_note', label: 'Plan' },
    { path: '/arena',     icon: 'terminal',  label: 'Arena' },
    { path: '/resources', icon: 'menu_book', label: 'Resources' },
  ];

  const isPracticeRoute = ['/plan-view', '/arena', '/resources'].includes(location.pathname);

  // Keep Practice menu open while on a Practice route without forcing collapse
  useEffect(() => {
    if (isPracticeRoute) {
      setIsPracticeOpen(true);
      try { localStorage.setItem('algomind_sidebar_practice_open', 'true'); } catch {}
    }
  }, [isPracticeRoute]);

  const togglePractice = (e) => {
    e.stopPropagation();
    if (!isExpanded) return;
    setIsPracticeOpen(p => {
      const next = !p;
      try { localStorage.setItem('algomind_sidebar_practice_open', String(next)); } catch {}
      return next;
    });
  };

  const NAV_PRIMARY_TOP = [
    { path: '/dashboard', icon: 'home',      label: 'Home' },
    { path: '/analytics', icon: 'bar_chart', label: 'Analytics' },
  ];

  const NAV_SECONDARY = [
    { path: '/friends',   icon: 'group',  label: 'Friends' },
    { path: '/community', icon: 'public', label: 'Community' },
  ];

  const avatarUrl = user?.avatar || null;
  const displayName = user?.username || (isGuest ? 'Guest' : 'Account');

  const handleLogout = async (e) => {
    e?.stopPropagation?.();
    setIsProfileOpen(false);
    await logout();
  };

  // Smooth sliding active tab indicator:
  // - On route change: glides smoothly from previous tab Y to new tab Y (GPU transform transition).
  // - On sidebar expand/collapse or submenu resize: locks pixel-tight to the active item every frame (no lag/drift!).
  useLayoutEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;

    const getActiveEl = () => (
      navEl.querySelector('.submenu-item.active-item') && isPracticeOpen && isExpanded
        ? navEl.querySelector('.submenu-item.active-item')
        : navEl.querySelector('.nav-item.active-item') || (isPracticeRoute ? navEl.querySelector('[data-practice-trigger="true"]') : null)
    );

    const getOffsetTopRelativeTo = (el, ancestor) => {
      let y = 0;
      let node = el;
      while (node && node !== ancestor) {
        y += node.offsetTop;
        node = node.offsetParent;
      }
      return y;
    };

    const activeEl = getActiveEl();
    if (!activeEl) {
      setIndicator(prev => ({ ...prev, visible: false }));
      return;
    }

    const isSubmenu = activeEl.classList.contains('submenu-item');
    const targetY = getOffsetTopRelativeTo(activeEl, navEl);
    const targetH = activeEl.offsetHeight || 38;

    let prevY = targetY;
    try {
      const saved = sessionStorage.getItem('algomind_sidebar_indicator_y');
      if (saved !== null && !Number.isNaN(Number(saved))) prevY = Number(saved);
    } catch {}

    const isRouteChange = mountedPathRef.current !== null && mountedPathRef.current !== location.pathname;
    const isFirstMount = mountedPathRef.current === null;
    mountedPathRef.current = location.pathname;

    let rafId = null;
    let rafId2 = null;

    if (isRouteChange && prevY !== targetY) {
      // Genuine tab switch -> glide smoothly from old tab to new tab
      setIndicator({ y: prevY, height: targetH, isSubmenu, visible: true, animate: false });
      rafId = requestAnimationFrame(() => {
        rafId2 = requestAnimationFrame(() => {
          setIndicator({ y: targetY, height: targetH, isSubmenu, visible: true, animate: true });
        });
      });
      try { sessionStorage.setItem('algomind_sidebar_indicator_y', String(targetY)); } catch {}
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (rafId2) cancelAnimationFrame(rafId2);
      };
    }

    if (isFirstMount) {
      setIndicator({ y: targetY, height: targetH, isSubmenu, visible: true, animate: prevY === targetY });
      if (prevY !== targetY) {
        setIndicator({ y: prevY, height: targetH, isSubmenu, visible: true, animate: false });
        rafId = requestAnimationFrame(() => {
          rafId2 = requestAnimationFrame(() => {
            setIndicator({ y: targetY, height: targetH, isSubmenu, visible: true, animate: true });
          });
        });
      }
      try { sessionStorage.setItem('algomind_sidebar_indicator_y', String(targetY)); } catch {}
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (rafId2) cancelAnimationFrame(rafId2);
      };
    }

    // Same route, sidebar hover/pin or submenu toggled -> track active item EVERY FRAME with zero drift
    setIndicator(prev => ({
      ...prev,
      y: targetY,
      height: targetH,
      isSubmenu,
      visible: true,
      animate: false,
    }));

    const startTime = performance.now();
    const TRACK_MS = 320; // longer than submenu max-height transition (240ms)

    const trackFrame = (now) => {
      const el = getActiveEl();
      const bar = indicatorRef.current;
      if (el && bar) {
        const y = getOffsetTopRelativeTo(el, navEl);
        const h = el.offsetHeight || 38;
        bar.style.transition = 'clip-path 200ms cubic-bezier(0.2, 0, 0, 1), opacity 160ms ease';
        bar.style.transform = `translate3d(0, ${y}px, 0)`;
        bar.style.height = `${h}px`;
        try { sessionStorage.setItem('algomind_sidebar_indicator_y', String(y)); } catch {}
      }
      if (now - startTime < TRACK_MS) {
        rafId = requestAnimationFrame(trackFrame);
      } else {
        // Restore smooth transform transition once submenu settles
        const finalEl = getActiveEl();
        if (finalEl) {
          const finalY = getOffsetTopRelativeTo(finalEl, navEl);
          const finalH = finalEl.offsetHeight || 38;
          const finalSub = finalEl.classList.contains('submenu-item');
          if (bar) bar.style.transition = '';
          setIndicator({ y: finalY, height: finalH, isSubmenu: finalSub, visible: true, animate: true });
          try { sessionStorage.setItem('algomind_sidebar_indicator_y', String(finalY)); } catch {}
        }
      }
    };

    rafId = requestAnimationFrame(trackFrame);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (indicatorRef.current) indicatorRef.current.style.transition = '';
    };
  }, [location.pathname, isPracticeOpen, isExpanded, isPracticeRoute]);

  const togglePin = (e) => {
    e.stopPropagation();
    setIsPinned(p => {
      const next = !p;
      try { localStorage.setItem('algomind_sidebar_pinned', String(next)); } catch {}
      if (!next) {
        sharedSidebarHovered = false;
        setIsHovered(false);
      }
      return next;
    });
  };

  const NavItem = ({ path, icon, label, customIcon = null, muted = false }) => (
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
        {customIcon ? customIcon : <span className="material-symbols-outlined !text-[20px]">{icon}</span>}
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
        onMouseEnter={() => { sharedSidebarHovered = true; setIsHovered(true); }}
        onMouseLeave={() => {
          sharedSidebarHovered = false;
          setIsHovered(false);
          setIsProfileOpen(false);
        }}
      >
        {/* Top Section: Neutral Avatar + Username + Up/Down Toggle */}
        <div
          className="relative flex items-center h-14 shrink-0"
          style={{ borderBottom: `1px solid ${borderCol}` }}
        >
          <button
            ref={profileBtnRef}
            type="button"
            className="flex items-center flex-1 min-w-0 h-full text-left cursor-pointer"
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
            <div className="w-[60px] h-14 flex items-center justify-center shrink-0">
              <div
                className="h-7 w-7 rounded-lg overflow-hidden shrink-0 flex items-center justify-center"
                style={{
                  background: isDark ? '#27272A' : '#E4E4E7',
                  border: `1px solid ${borderCol}`,
                }}
              >
                {avatarUrl && !avatarFailed ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-full h-full object-cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <span
                    className="text-xs font-semibold"
                    style={{ color: isDark ? '#E4E4E7' : '#18181B' }}
                  >
                    {getInitials(user?.username || displayName)}
                  </span>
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

          {/* Up & Down Chevrons Toggle */}
          <button
            type="button"
            onClick={togglePin}
            className="sidebar-content-text mr-3 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: textMuted }}
            title={isPinned ? 'Collapse sidebar' : 'Keep sidebar open'}
            aria-label={isPinned ? 'Collapse sidebar' : 'Keep sidebar open'}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M4.75 6.25L8 3l3.25 3.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4.75 9.75L8 13l3.25-3.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {/* Account Dropdown: ONLY Profile & Log Out */}
          {isProfileOpen && user && (
            <div
              ref={profileMenuRef}
              className="absolute top-[56px] left-2.5 right-2.5 rounded-xl p-1.5 z-[100] notif-dropdown"
              style={{
                background: menuBg,
                border: `1px solid ${borderCol}`,
                boxShadow: isDark ? '0 14px 32px -8px rgba(0,0,0,0.65)' : '0 14px 32px -8px rgba(9,9,11,0.14)',
              }}
            >
              <button
                type="button"
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                style={{ color: textPri }}
                onClick={() => { setIsProfileOpen(false); navigate('/profile'); }}
              >
                <span className="material-symbols-outlined !text-[18px] opacity-75">person</span>
                Profile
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
              ref={indicatorRef}
              className={`sidebar-active-indicator${indicator.isSubmenu && isExpanded ? ' in-submenu' : ''}${indicator.animate ? '' : ' no-transition'}`}
              style={{
                height: `${indicator.height}px`,
                transform: `translate3d(0, ${indicator.y}px, 0)`,
              }}
              aria-hidden="true"
            />
          )}

          {/* Section 1 (Primary): Home, Analytics, Practice, Challenges, MILO */}
          <div className="space-y-0.5">
            {NAV_PRIMARY_TOP.map(item => <NavItem key={item.path} {...item} />)}

            {/* Practice submenu */}
            <div className={`${isPracticeOpen ? 'submenu-active' : ''}`}>
              <div
                role="button"
                tabIndex={0}
                data-practice-trigger="true"
                className="nav-item cursor-pointer"
                style={{ color: isPracticeRoute ? textPri : textMuted }}
                onClick={togglePractice}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePractice(e); } }}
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
                      className={({ isActive }) => `submenu-item relative z-[1] flex items-center h-9 pl-[48px] pr-3 text-sm transition-colors gap-2.5 rounded-lg mx-2.5${isActive ? ' active-item' : ''}`}
                      style={({ isActive }) => ({
                        color: isActive ? textPri : textMuted,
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

            <NavItem path="/challenges" label="Challenges" customIcon={<SwordsIcon />} />
            <NavItem path="/chatbot" label="MILO" customIcon={<CatIcon />} />
          </div>

          {/* Divider */}
          <div className="my-3 mx-3" style={{ borderTop: `1px solid ${borderCol}` }} />

          {/* Section 2 (Muted): Friends & Community */}
          <div className="space-y-0.5">
            {NAV_SECONDARY.map(item => <NavItem key={item.path} {...item} muted />)}
          </div>

          {/* Push bottom section down */}
          <div className="flex-grow" />

          {/* Sidebar Extension Card (expanded only — minimal preview like reference) */}
          <div
            className="px-2.5 overflow-hidden transition-all duration-200"
            style={{
              maxHeight: isExpanded ? '210px' : '0px',
              opacity: isExpanded ? 1 : 0,
              marginBottom: isExpanded ? '8px' : '0px',
              pointerEvents: isExpanded ? 'auto' : 'none',
            }}
            aria-hidden={!isExpanded}
          >
            <a
              href={EXTENSION_STORE_URL}
              target="_blank"
              rel="noreferrer"
              tabIndex={isExpanded ? 0 : -1}
              className="block rounded-xl overflow-hidden border transition-opacity duration-150 hover:opacity-95"
              style={{
                background: isDark ? '#161619' : '#FFFFFF',
                borderColor: borderCol,
                width: '196px',
              }}
            >
              <div
                className="relative w-full h-[96px] overflow-hidden"
                style={{ background: isDark ? '#111113' : '#F4F4F6' }}
              >
                <img
                  src={isDark ? extensionCardImg : extensionCardLightImg}
                  alt="AlgoMind Extension"
                  className="w-full h-full object-cover object-center block"
                />
                <div
                  className="absolute inset-x-0 bottom-0 h-8 pointer-events-none"
                  style={{
                    background: isDark
                      ? 'linear-gradient(to bottom, rgba(22,22,25,0) 0%, #161619 100%)'
                      : 'linear-gradient(to bottom, rgba(255,255,255,0) 0%, #FFFFFF 100%)',
                  }}
                />
              </div>
              <div className="px-3 pt-2 pb-2.5">
                <p
                  className="text-[12px] font-semibold leading-tight tracking-tight"
                  style={{ color: textPri }}
                >
                  AlgoMind Extension
                </p>
                <p
                  className="text-[11px] leading-[1.35] mt-1"
                  style={{ color: textMuted }}
                >
                  Auto-sync &amp; smart features.
                </p>
              </div>
            </a>
          </div>

          {/* Divider */}
          <div className="my-3 mx-3" style={{ borderTop: `1px solid ${borderCol}` }} />

          {/* Section 3 (Bottom): Settings & Support open popup modals */}
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => setActiveModal('settings')}
              className="nav-item w-[calc(100%-20px)] text-left cursor-pointer"
              style={{ color: activeModal === 'settings' ? textPri : textMuted }}
            >
              <div className="icon-container"><span className="material-symbols-outlined !text-[20px]">settings</span></div>
              <div className="text-sm font-medium sidebar-content-text">Settings</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('support')}
              className="nav-item w-[calc(100%-20px)] text-left cursor-pointer"
              style={{ color: activeModal === 'support' ? textPri : textMuted }}
            >
              <div className="icon-container"><span className="material-symbols-outlined !text-[20px]">help</span></div>
              <div className="text-sm font-medium sidebar-content-text">Support</div>
            </button>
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

      {/* Settings / Support Popup Modal */}
      {activeModal && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="modal-pop relative rounded-2xl overflow-hidden flex flex-col"
            style={{
              width: 'min(94vw, 1024px)',
              height: 'min(84svh, 680px)',
              minWidth: 'min(94vw, 1024px)',
              maxWidth: 'min(94vw, 1024px)',
              minHeight: 'min(84svh, 680px)',
              maxHeight: 'min(84svh, 680px)',
              flexShrink: 0,
              background: modalBg,
              border: `1px solid ${borderCol}`,
              boxShadow: isDark ? '0 24px 64px -16px rgba(0,0,0,0.75)' : '0 24px 64px -16px rgba(9,9,11,0.22)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close popup"
              className="absolute top-4 right-4 z-20 w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              style={{ color: textMuted }}
            >
              <span className="material-symbols-outlined !text-[18px]">close</span>
            </button>
            <div
              className={`flex-1 min-h-0 p-6 ${
                activeModal === 'settings'
                  ? 'overflow-hidden flex flex-col'
                  : 'overflow-y-auto custom-scrollbar'
              }`}
              style={activeModal === 'settings' ? undefined : { scrollbarGutter: 'stable' }}
            >
              <Suspense
                fallback={
                  <div className="flex items-center justify-center py-20">
                    <div
                      className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin"
                      style={{ borderColor: textPri, borderTopColor: 'transparent' }}
                    />
                  </div>
                }
              >
                {activeModal === 'settings' ? (
                  <SettingsPage
                    theme={isDark ? 'dark' : 'light'}
                    toggleTheme={toggleTheme}
                    embedded
                  />
                ) : (
                  <SupportPage
                    isDark={isDark}
                    toggleTheme={toggleTheme}
                    embedded
                  />
                )}
              </Suspense>
            </div>
          </div>
        </div>
      )}

      <SignInModal
        isOpen={showSignIn}
        onClose={() => setShowSignIn(false)}
        onSuccess={() => { setShowSignIn(false); navigate('/dashboard'); }}
      />
    </>
  );
}

export default Sidebar;

import { useState, useEffect, lazy, Suspense } from 'react';
import { flushSync } from 'react-dom';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';

import { AuthProvider, useAuth } from '../context/AuthContext.jsx';
import api from '../utils/api.js';
import { GuestOrAuthRoute, AuthOnlyRoute } from '../components/common/PrivateRoute.jsx';
import GuestConvertBanner from '../components/common/GuestConvertBanner.jsx';
import ErrorBoundary from '../components/common/ErrorBoundary.jsx';

// LoginPage eager-loaded — it's the entry point, must render instantly
import LoginPage from '../pages/Login/LoginPage.jsx';

// All other pages lazy-loaded — split into separate JS chunks
const GoalPage            = lazy(() => import('../pages/Goal/GoalPage.jsx'));
const PlanPage            = lazy(() => import('../pages/Plan/PlanPage.jsx'));
const Dashboard           = lazy(() => import('../pages/DashBoard/Dashboard.jsx'));
const AnalyticsPage       = lazy(() => import('../pages/Analytics/AnalyticsPage.jsx'));
const PlanViewPage        = lazy(() => import('../pages/PlanView/PlanViewPage.jsx'));
const ArenaPage           = lazy(() => import('../pages/Arena/ArenaPage.jsx'));
const ResourcesPage       = lazy(() => import('../pages/Resources/ResourcesPage.jsx'));
const ChallengesPage      = lazy(() => import('../pages/Challenges/ChallengesPage.jsx'));
const FriendsPage         = lazy(() => import('../pages/Friends/FriendsPage.jsx'));
const CommunityPage       = lazy(() => import('../pages/Community/CommunityPage.jsx'));
const ChatbotPage         = lazy(() => import('../pages/Chatbot/ChatbotPage.jsx'));
const SettingsPage        = lazy(() => import('../pages/Settings/SettingsPage.jsx'));
const ProfilePage         = lazy(() => import('../pages/Profile/ProfilePage.jsx'));
const PublicProfilePage   = lazy(() => import('../pages/Profile/PublicProfilePage.jsx'));
const SupportPage         = lazy(() => import('../pages/Support/SupportPage.jsx'));
const PrivacyPage         = lazy(() => import('../pages/Privacy/PrivacyPage.jsx'));
const TermsPage           = lazy(() => import('../pages/Terms/TermsPage.jsx'));
const PlansPage           = lazy(() => import('../pages/Plans/PlansPage.jsx'));
const PaymentPage         = lazy(() => import('../pages/Payment/PaymentPage.jsx'));
const OAuthCallbackPage   = lazy(() => import('../pages/OAuthCallback/OAuthCallbackPage.jsx'));
const ConnectPlatformsPage = lazy(() => import('../pages/ConnectPlatforms/ConnectPlatformsPage.jsx'));

// Minimal inline spinner — matches theme background to avoid harsh blink
function PageSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#EDEDEF] dark:bg-[#0A0A0B]">
      <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

/**
 * SmartRoot: shows the login page, but silently redirects to /dashboard
 * if the user is already authenticated — no flicker, no double-nav useEffect.
 */
function SmartRoot(props) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <PageSpinner />;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return <LoginPage {...props} />;
}

// Shorthand route wrappers defined OUTSIDE component to preserve component reference across theme toggles
const G = ({ children }) => <GuestOrAuthRoute>{children}</GuestOrAuthRoute>;
const A = ({ children }) => <AuthOnlyRoute>{children}</AuthOnlyRoute>;

function AppRoutes() {
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    root.classList.toggle('dark',  isDark);
    root.classList.toggle('light', !isDark);
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  const { hasAccess } = useAuth();

  // Quietly prefetch core post-login navigation chunks only after user has access
  useEffect(() => {
    if (!hasAccess) return;
    const timer = setTimeout(() => {
      import('../pages/DashBoard/Dashboard.jsx');
      import('../pages/Analytics/AnalyticsPage.jsx');
      import('../pages/Arena/ArenaPage.jsx');
      import('../pages/Challenges/ChallengesPage.jsx');
      import('../pages/Chatbot/ChatbotPage.jsx');
    }, 1200);
    return () => clearTimeout(timer);
  }, [hasAccess]);

  const toggleTheme = (event) => {
    const x = event?.clientX ?? window.innerWidth / 2;
    const y = event?.clientY ?? window.innerHeight / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    if (typeof document.startViewTransition === 'function') {
      const transition = document.startViewTransition(() => {
        flushSync(() => {
          setIsDark(prev => !prev);
        });
      });
      transition.ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 420,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      }).catch(() => {});
      return;
    }

    const root = document.documentElement;
    root.classList.add('theme-transition');
    setIsDark(prev => !prev);
    setTimeout(() => root.classList.remove('theme-transition'), 400);
  };

  const { user, isAuthenticated } = useAuth();

  // Silent background sync of solved LeetCode slugs reported by AlgoMind FP extension
  useEffect(() => {
    const userId = user?.id || 'guest';
    const arenaKey = `algomind_arena_solved_${userId}`;

    const handleSilentSlugs = (rawSlugs) => {
      const slugs = Array.isArray(rawSlugs)
        ? [...new Set(rawSlugs.map(s => String(s || '').trim().toLowerCase()).filter(s => /^[a-z0-9-]{1,140}$/.test(s)))]
        : [];
      if (slugs.length === 0) return;

      try {
        const cached = JSON.parse(localStorage.getItem(arenaKey) || 'null');
        const prevSlugs = Array.isArray(cached?.slugs) ? cached.slugs : [];
        const merged = [...new Set([...prevSlugs, ...slugs])];
        localStorage.setItem(arenaKey, JSON.stringify({ slugs: merged, ts: cached?.ts || Date.now() }));
      } catch {}

      try {
        const localDone = JSON.parse(localStorage.getItem('algomind_completed_questions') || '[]');
        const mergedDone = [...new Set([...(Array.isArray(localDone) ? localDone : []), ...slugs])];
        localStorage.setItem('algomind_completed_questions', JSON.stringify(mergedDone));
      } catch {}

      window.dispatchEvent(new CustomEvent('algomind:solved-updated', { detail: { slugs } }));

      if (isAuthenticated) {
        api.post('/analytics/record-solved-batch/', { platform: 'leetcode', slugs }, { skipClearCache: true }).catch(() => {});
      }
    };

    const onMessage = (event) => {
      if (event.source !== window) return;
      if (event.data?.type === 'ALGOMIND_SILENT_SOLVED_SYNC') {
        handleSilentSlugs(event.data.slugs);
      }
    };

    const requestQueued = () => {
      try { window.postMessage({ type: 'ALGOMIND_CONSUME_SILENT_SOLVED' }, '*'); } catch {}
    };

    const onFocus = () => requestQueued();
    const onVisibility = () => { if (document.visibilityState === 'visible') requestQueued(); };

    window.addEventListener('message', onMessage);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    requestQueued();
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user?.id, isAuthenticated]);

  const location = useLocation();
  const thin = { isDark, toggleTheme };
  const dash = { theme: isDark ? 'dark' : 'light', toggleTheme };

  return (
    <>
      <ErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={<PageSpinner />}>
        <Routes>
          {/* ── Public ───────────────────────────────────────────── */}
          <Route path="/"          element={<SmartRoot {...thin} />} />
          <Route path="/support"   element={<SupportPage {...thin} />} />
          <Route path="/privacy"   element={<PrivacyPage {...thin} />} />
          <Route path="/terms"     element={<TermsPage   {...thin} />} />
          <Route path="/plans"     element={<PlansPage   {...thin} />} />
          <Route path="/payment"   element={<PaymentPage {...thin} />} />
          {/* OAuth callback — must be public, outside GuestOrAuthRoute */}
          <Route path="/oauth-callback"    element={<OAuthCallbackPage />} />
          <Route path="/connect-platforms" element={<ConnectPlatformsPage />} />

          {/* ── Onboarding: guest OR real user ───────────────────── */}
          <Route path="/goal"  element={<G><GoalPage {...thin} /></G>} />
          <Route path="/plan"  element={<G><PlanPage {...thin} /></G>} />

          {/* ── Dashboard: guest OR real user ────────────────────── */}
          <Route path="/dashboard"   element={<G><Dashboard      {...dash} /></G>} />
          <Route path="/analytics"   element={<G><AnalyticsPage  {...dash} /></G>} />
          <Route path="/plan-view"   element={<G><PlanViewPage   {...dash} /></G>} />
          <Route path="/arena"       element={<G><ArenaPage      {...dash} /></G>} />
          <Route path="/arena/ide"   element={<G><ArenaPage      {...dash} /></G>} />
          <Route path="/arena/:slug" element={<G><ArenaPage      {...dash} /></G>} />
          <Route path="/resources"   element={<G><ResourcesPage  {...dash} /></G>} />
          <Route path="/challenges"  element={<G><ChallengesPage {...dash} /></G>} />
          <Route path="/friends"     element={<G><FriendsPage    {...dash} /></G>} />
          <Route path="/leaderboard" element={<G><FriendsPage    {...dash} /></G>} />
          <Route path="/community"   element={<G><CommunityPage  {...dash} /></G>} />

          {/* ── Auth-only: real JWT required ─────────────────────── */}
          <Route path="/chatbot"  element={<G><ChatbotPage  {...dash} /></G>} />
          <Route path="/profile"           element={<A><ProfilePage       {...dash} /></A>} />
          <Route path="/profile/:username" element={<G><PublicProfilePage {...dash} /></G>} />
          <Route path="/settings" element={<A><SettingsPage {...dash} /></A>} />
        </Routes>
        </Suspense>
      </ErrorBoundary>
      <GuestConvertBanner />
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

export default App;

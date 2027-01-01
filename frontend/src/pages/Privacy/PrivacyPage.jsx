import { useNavigate } from 'react-router-dom';

const SECTIONS = [
  {
    title: '1. Information We Collect',
    content: `When you use AlgoMind, we collect only the data needed to run your account and track your practice:
• Account information: username, email address, hashed password (or OAuth identifier), optional bio, and age/parental consent confirmation during sign-up
• Connected coding profiles: public LeetCode and Codeforces handles you voluntarily link, along with fetched solved counts, ratings, streaks, topic stats, and recent accepted submissions
• Learning progress: completed plan topics, verified problem slugs, challenge history, ratings, badges, and friend/social connections
• Local preferences: theme, editor defaults, notification preferences, and cached API responses stored in your browser`,
  },
  {
    title: '2. AlgoMind FP Browser Extension',
    content: `Installing the optional AlgoMind FP extension enables three strictly scoped behaviors:
• Fair Play & AI Blocking (active challenges only): When a live AlgoMind challenge is running, the extension checks tab and window focus, incognito usage, restricted solution/editorial paths on LeetCode and Codeforces, a fixed local blocklist of AI assistant domains (e.g., Gemini, ChatGPT, Claude, Perplexity, Copilot, DeepSeek, Grok, Cursor), AI-integrated browser signatures (e.g., Perplexity Comet, ChatGPT Atlas, Dia, Fellou, Strawberry), visible injected AI overlays, and focus loss while the tab remains visible (to flag side panels such as Gemini in Chrome or Reading Mode). Blocked AI tabs redirect to a local extension block page and record a strike. No browsing history is stored or uploaded. Outside active challenges, the extension remains idle and never blocks browsing or contests.
• Challenge activity review telemetry (active challenges only — zero keylogging): During an active challenge, on supported LeetCode and Codeforces problem pages, the extension tracks only aggregate metadata to help hosts spot suspicious cross-device or instant submissions: when the problem was opened (timestamp), whether a Solved tick was already visible on load (boolean), total edit/key event count (integer), and total paste event count (integer). We NEVER read, log, or transmit key values (e.key), typed characters, passwords, source code text, or clipboard contents. These counters are cleared automatically when the challenge ends and are shown only as host review flags (not automatic bans).
• Background solved-problem syncing (practice only, paused during challenges): When you open or submit a problem on LeetCode or Codeforces outside of an active challenge, the extension checks the visible problem header or submission verdict locally in your browser (without making extra API requests to third-party platforms) and silently records solved problem slugs to your own signed-in AlgoMind account database, Redis cache, and browser cache. No browsing history, page contents, keystrokes, or unrelated websites are collected.
• Content script scope: Scripts execute only on algomind-frontend-dvfp.onrender.com (plus localhost/127.0.0.1 for local dev), leetcode.com, and codeforces.com.`,
  },
  {
    title: '3. How We Use Your Information',
    content: `Your data is used strictly to:
• Personalize your dashboard, weak-area analysis, and daily practice plan
• Sync solved problems, streaks, ratings, badges, and Arena checkmarks
• Enforce fair play during live AlgoMind challenges
• Power AI mentor explanations, hints, and debugging responses
• Operate, cache, secure, and improve platform reliability

We do not sell your personal data, run third-party advertising trackers, or share your browsing activity with advertisers.`,
  },
  {
    title: '4. Storage & Caching',
    content: `AlgoMind stores data across three layers to stay fast and reduce repeated external requests:
• Server database: account profiles, connected handles, verified problem slugs, challenges, social data, and ratings
• Server cache (Redis): short-lived cached snapshots (such as dashboard metrics and accepted problem slugs) to minimize latency and rate-limit load
• Browser storage (localStorage, sessionStorage, chrome.storage.local): authentication tokens, theme and editor settings, cached responses, and pending extension sync queues

You can clear local cached data at any time from Settings without signing out.`,
  },
  {
    title: '5. Voice Input & Audio Features',
    content: `When using the Speak button on the Plan mentor panel:
• Microphone audio is recorded temporarily only while you actively hold or toggle recording
• The clip is transcribed to text via speech-to-text processing and immediately discarded — recordings are not saved to your profile or played back
• Optional Listen playback uses generated or browser speech synthesis to read mentor replies aloud`,
  },
  {
    title: '6. Third-Party Services',
    content: `AlgoMind interacts with the following external services to provide core features:
• LeetCode (leetcode.com) — public profile stats, topic counts, and problem links
• Codeforces (codeforces.com) — public handle stats, contest ratings, and problem links
• AI and speech providers — mentor explanations, speech-to-text transcription, and text-to-speech synthesis
• Hosting and caching infrastructure — web app, API server, database, and Redis cache

Each third-party service operates under its own privacy policy.`,
  },
  {
    title: '7. Age & Parental Consent',
    content: `AlgoMind asks users to confirm their age and accept our Privacy Policy and Terms during onboarding. Users under 18 must confirm they have parental or guardian consent to create and use an account.`,
  },
  {
    title: '8. Security & Cookies',
    content: `• Authentication uses JWT tokens stored locally; passwords are stored using industry-standard hashing
• We do not use advertising or cross-site tracking cookies
• You can control public visibility of your connected platform stats from Settings (Hide on public profile)`,
  },
  {
    title: '9. Your Rights & Controls',
    content: `You have the right to:
• View and export your account data as JSON from Settings → Data & Privacy
• Disconnect linked LeetCode or Codeforces accounts at any time from Settings → Platforms
• Clear local cached data at any time from Settings → Data & Privacy
• Uninstall or disable the AlgoMind FP extension at any time (this stops background syncing and challenge anti-cheat)
• Permanently delete your account and associated data from Settings → Data & Privacy`,
  },
  {
    title: '10. Changes to This Policy',
    content: `We may update this Privacy Policy as AlgoMind and the AlgoMind FP extension evolve. Material updates will be reflected on this page with a revised date. Continued use of AlgoMind constitutes acceptance of the updated policy.`,
  },
];

function PrivacyPage({ isDark, toggleTheme }) {
  const navigate = useNavigate();

  const bg = isDark
    ? 'linear-gradient(160deg, #0E0E10 0%, #09090B 55%, #060607 100%)'
    : 'linear-gradient(160deg, #F4F4F6 0%, #EDEDEF 55%, #E7E7EA 100%)';
  const surface = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F8F8FA 52%, #F3F3F6 100%)';
  const surfLow = isDark ? '#18181B' : '#F4F4F6';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const btnBg = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg = isDark ? '#09090B' : '#18181B';
  const btnBorder = isDark ? '1px solid transparent' : `1px solid ${border}`;

  return (
    <div className="min-h-screen font-body" style={{ background: bg, color: textPri }}>
      {/* Navbar */}
      <nav
        className="w-full h-16 px-6 sm:px-8 flex items-center justify-between sticky top-0 z-50"
        style={{
          background: isDark ? 'rgba(14,14,16,0.88)' : 'rgba(244,244,246,0.88)',
          backdropFilter: 'blur(16px)',
          borderBottom: `1px solid ${border}`,
        }}
      >
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <img
            src="/logo-symbol.png"
            alt="AlgoMind"
            className="w-7 h-7 object-contain shrink-0"
          />
          <span className="font-headline font-bold text-base tracking-tight" style={{ color: textPri }}>
            AlgoMind
          </span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
          >
            <span className="material-symbols-outlined !text-[15px]">arrow_back</span>
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="plan-btn-flow w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            style={{ background: surfLow, border: `1px solid ${border}`, color: textSec }}
            title="Toggle theme"
          >
            <span className="material-symbols-outlined !text-[16px]">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-6 py-12 space-y-6">
        <div className="pb-4 border-b" style={{ borderColor: border }}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] mb-2" style={{ color: textSec }}>
            Legal
          </p>
          <h1 className="text-2xl font-headline font-bold tracking-tight" style={{ color: textPri }}>
            Privacy Policy
          </h1>
          <p className="text-xs mt-1.5" style={{ color: textSec }}>
            Last updated: January 1, 2027 · AlgoMind &amp; AlgoMind FP Extension
          </p>
          <p className="text-[13px] leading-relaxed mt-4" style={{ color: textSec }}>
            This policy explains what data AlgoMind and the optional AlgoMind FP browser extension collect, how it is cached and stored, and how you can manage or delete it.
          </p>
        </div>

        <div className="space-y-4">
          {SECTIONS.map(({ title, content }) => (
            <div
              key={title}
              className="rounded-2xl p-6"
              style={{ background: surface, border: `1px solid ${border}` }}
            >
              <h2 className="font-headline font-semibold text-sm mb-2.5" style={{ color: textPri }}>
                {title}
              </h2>
              <p className="text-[13px] leading-[1.75] whitespace-pre-line" style={{ color: textSec }}>
                {content}
              </p>
            </div>
          ))}
        </div>

        <div
          className="rounded-2xl p-6 text-center space-y-3"
          style={{ background: surface, border: `1px solid ${border}` }}
        >
          <p className="text-[13px]" style={{ color: textSec }}>
            Questions about this policy or your data?
          </p>
          <div>
            <button
              type="button"
              onClick={() => navigate('/support')}
              className="plan-btn-flow h-10 px-5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: btnBg, color: btnFg, border: btnBorder }}
            >
              Contact Support
            </button>
          </div>
          <p className="text-xs" style={{ color: textSec }}>
            Or email{' '}
            <a
              href="mailto:AlgoMind.Support@gmail.com"
              className="font-medium underline hover:opacity-80"
              style={{ color: textPri }}
            >
              AlgoMind.Support@gmail.com
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

export default PrivacyPage;

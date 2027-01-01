import { useNavigate } from 'react-router-dom';

const SECTIONS = [
  {
    title: '1. Eligibility & Accounts',
    content: `• Provide accurate account details and keep your login credentials secure.
• Users under 18 must have parental or guardian consent to create and use an account.
• You are responsible for all activity carried out under your account.`,
  },
  {
    title: '2. Acceptable Use',
    content: `You agree not to:
• Abuse, overload, scrape, or attempt unauthorized access to AlgoMind servers, APIs, code runners, or other accounts.
• Submit malicious or resource-exhausting code to the Arena or Versus IDE.
• Harass, spam, impersonate, or post harmful content in chats, rooms, or community pages.`,
  },
  {
    title: '3. Fair Play & Challenges',
    content: `• Ranked rooms, The Gauntlet, and competitive 1v1 matches are voluntary and governed by fair play rules.
• Using AI assistants, AI coding agents, AI-integrated browsers (such as Perplexity Comet, ChatGPT Atlas, Dia, Fellou, or Strawberry), or browser AI side panels (such as Gemini in Chrome, Reading Mode, or Edge Copilot) during an active enforced challenge is prohibited and may trigger blocks and strikes.
• You must not spoof, disable, modify, or replace the official AlgoMind FP extension with a fake copy during enforced challenges.
• Rule violations may result in strikes, DNF status, disqualification, host-review flags, or rating impact. Hosts control readmission during active rooms.`,
  },
  {
    title: '4. AlgoMind FP Extension',
    content: `• Outside active challenges, the optional extension may sync solved LeetCode and Codeforces problem slugs to your AlgoMind account.
• During active challenges, practice sync pauses, known AI assistant domains and AI browsers are blocked locally, tab/side-panel focus is monitored, and only aggregate activity counters are collected (never key values or clipboard text). See the Privacy Policy for full details.`,
  },
  {
    title: '5. Third-Party Platforms',
    content: `AlgoMind links to and reads public stats from external platforms such as LeetCode and Codeforces. AlgoMind is not affiliated with, endorsed by, or responsible for the availability, rules, or policies of those services.`,
  },
  {
    title: '6. AI Mentor & Content',
    content: `AI explanations, hints, generated problems, and audio responses are provided for learning purposes only and may contain mistakes. Verify important answers independently.`,
  },
  {
    title: '7. Ownership & License',
    content: `AlgoMind branding, UI, curriculum structure, and software belong to AlgoMind and its contributors. You retain ownership of the code and messages you create.`,
  },
  {
    title: '8. Termination & Suspension',
    content: `• You may delete your account or uninstall the extension at any time from Settings → Data & Privacy.
• Accounts that violate these Terms, abuse code execution, or compromise fair play may be suspended or restricted.`,
  },
  {
    title: '9. Disclaimer & Liability',
    content: `AlgoMind and the AlgoMind FP extension are provided "as is" and "as available" without warranties of any kind. To the extent permitted by law, AlgoMind is not liable for indirect or incidental damages from using the platform.`,
  },
  {
    title: '10. Changes to These Terms',
    content: `We may revise these Terms as AlgoMind evolves. Updates will appear on this page with a new date, and continued use means you accept the updated Terms.`,
  },
];

function TermsPage({ isDark, toggleTheme }) {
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
          <img src="/logo-symbol.png" alt="AlgoMind" className="w-7 h-7 object-contain shrink-0" />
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
            Terms of Service
          </h1>
          <p className="text-xs mt-1.5" style={{ color: textSec }}>
            Last updated: January 1, 2027 · AlgoMind &amp; AlgoMind FP Extension
          </p>
          <p className="text-[13px] leading-relaxed mt-4" style={{ color: textSec }}>
            Rules for using AlgoMind, live challenges, and the AlgoMind FP extension. Read alongside our{' '}
            <button
              type="button"
              onClick={() => navigate('/privacy')}
              className="underline font-medium hover:opacity-80 cursor-pointer"
              style={{ color: textPri }}
            >
              Privacy Policy
            </button>
            .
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
            Questions about these terms?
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

export default TermsPage;

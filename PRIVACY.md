# Privacy Policy for AlgoMind Fair Play Extension

*Last Updated: January 1, 2027*

The **AlgoMind Fair Play** (`AlgoMind FP`) browser extension ("we," "us," or "our") is a companion to the AlgoMind competitive programming platform. This Privacy Policy explains how we collect, use, and protect your information.

## 1. Information We Collect
To provide its core functionality, the extension processes the following information:
- **Authentication Information:** During an active challenge, a short-lived copy of your AlgoMind authentication token (JWT) is held in extension memory (and cleared immediately when the challenge ends) to send authenticated fair-play pulses to the AlgoMind backend (`algomind-docker.onrender.com` / `algomind-backend-vl2n.onrender.com`).
- **Tab Focus, AI Domain & AI Browser Checks (Active Challenges Only):** During active, voluntary ranked challenges, the extension locally checks:
  - Active tab focus, window focus/minimize, and incognito usage
  - Restricted solution/editorial paths on LeetCode and Codeforces
  - Whether a tab URL matches a fixed local blocklist of known AI assistant websites (e.g., Gemini, ChatGPT, Claude, Perplexity, Copilot, DeepSeek, Grok, Cursor) — matching tabs are redirected to a local block page and flagged with a strike
  - Browser User-Agent / brand strings and visible injected AI overlays to detect AI-integrated browsers (e.g., Perplexity Comet, ChatGPT Atlas, Dia, Fellou, Strawberry) during active challenges
  - Focus loss while the tab stays visible (to detect native browser side panels such as Gemini in Chrome, Reading Mode, or Edge Copilot)
- **Challenge Activity Telemetry (No Keylogging):** During an active challenge only, on LeetCode and Codeforces problem pages, the extension collects only aggregate counters and timestamps: problem open timestamp, whether a Solved tick was already visible on load, integer keydown event count, and integer paste event count. We **never** read, record, or transmit actual key values (`e.key`), typed characters, passwords, source code text, or clipboard contents. All telemetry counters are cleared automatically when the challenge ends and are shown only as host review flags (not automatic bans).
- **Practice Sync (Paused During Challenges):** Outside active challenges, the extension may locally detect solved problem slugs on LeetCode and Codeforces to sync progress to your own signed-in AlgoMind account. This is automatically paused whenever a challenge is active.

## 2. How We Use the Information
- Authenticate active-challenge heartbeats to the AlgoMind backend
- Enforce fair play rules (blocking AI assistants, AI browsers, and restricted pages, and issuing strikes) during live, voluntary challenges
- Provide aggregate host review flags (never key values or clipboard contents) for suspicious submissions
- Outside active challenges, sync solved LeetCode/Codeforces problem slugs to your own AlgoMind account

## 3. Data Sharing and Transfer
We do **not** sell, rent, or transfer your personal data to any third parties for any reason.
- Extension data is never used for advertising, profiling, creditworthiness, or lending purposes.
- Data is never transferred outside the AlgoMind ecosystem.

## 4. Web History & Content Script Scope
We do **not** collect, store, or transmit your general web browsing history. URL checks during active challenges run strictly in memory against a local allowlist/blocklist and are never uploaded. Content scripts execute only on:
- `https://algomind-frontend-dvfp.onrender.com/*` (plus `localhost`/`127.0.0.1` for local development)
- `*://leetcode.com/*`
- `*://codeforces.com/*`

## 5. Permissions Used
- `tabs`: Detect active tab changes, restricted paths, and AI assistant domains during active challenges, and redirect blocked tabs to the local `blocked.html` page.
- `storage`: Persist local challenge state, strike count, and practice-sync queue inside your browser.
- `alarms`: Keep active-challenge heartbeats reliable in Manifest V3 service workers.
- `notifications`: Display strike and forfeit alerts during active challenges.

## 6. Contact Us
If you have any questions or concerns about this policy or your data, contact `AlgoMind.Support@gmail.com` or open an issue on the project's GitHub repository.

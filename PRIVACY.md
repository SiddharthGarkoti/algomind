# Privacy Policy for AlgoMind Fair Play Extension

*Last Updated: December 31, 2026*

The **AlgoMind Fair Play** browser extension ("we," "us," or "our") is designed to act as a companion to the AlgoMind competitive programming platform. This Privacy Policy explains how we collect, use, and protect your information.

## 1. Information We Collect
To provide its core functionality, the extension collects and processes the following information:
- **Authentication Information:** We store a local copy of your AlgoMind authentication token (JSON Web Token) securely in your browser's local storage. This is necessary to verify your identity when communicating with the AlgoMind backend servers.
- **User Activity (Tab Focus):** During active "Ranked Coding Parties", the extension temporarily monitors your active tab state, window minimize/resize, and restricted solution/editorial paths explicitly on supported algorithm platforms (LeetCode and Codeforces). This information is used strictly to enforce fair play rules during a live match.
- **Challenge Activity Telemetry (No Keylogging):** During an active challenge only, on LeetCode and Codeforces problem pages, the extension collects only aggregate counters and timestamps: problem open timestamp, whether a Solved tick was already visible on load, integer typing/keydown event count, and integer paste event count. We **never** read, record, or transmit actual key values (`e.key`), typed characters, passwords, source code text, or clipboard contents. All telemetry counters are cleared automatically when the challenge ends and are used only as host review flags (not automatic bans).
- **Practice Sync (Paused During Challenges):** Outside active challenges, the extension may locally detect solved problem slugs on LeetCode/Codeforces to sync progress to your own AlgoMind account. This is automatically paused whenever a challenge is active.

## 2. How We Use the Information
The collected information is used to operate the AlgoMind FP extension's core features:
- The authentication token is used to authenticate requests to the AlgoMind backend (`*.onrender.com`).
- Tab focus, window state, and restricted-path checks are used to issue strikes or disqualify participants from live, voluntary challenges when fair play rules are violated.
- Aggregate challenge telemetry counters (no key values or clipboard text) are shown only as host review flags to help spot suspicious submissions.
- Outside active challenges, optional practice sync records solved problem slugs to your own signed-in AlgoMind account.

## 3. Data Sharing and Transfer
We do **not** sell, rent, or transfer your personal data to any third parties for any reason. 
- Your tabular activity data is not used to determine creditworthiness or for any lending purposes.
- The data explicitly related to the extension is never transferred outside of the AlgoMind ecosystem.

## 4. Web History
We do **not** collect your general web browsing history. The extension's content scripts are strictly limited to executing on `*://*.leetcode.com/*` and `*://*.codeforces.com/*` domains.

## 5. Contact Us
If you have any questions or concerns about this policy or your data, please contact the developer via the associated GitHub repository issues page.

# AlgoMind
### Coding Education, DSA Practice, Competitive Arena & Academic Assessment Platform

[![Live Demo](https://img.shields.io/badge/Live%20Platform-Render-00C7B7?style=flat-square&logo=render&logoColor=white)](https://algomind-frontend-dvfp.onrender.com/)
[![Chrome Extension](https://img.shields.io/badge/Chrome%20Web%20Store-AlgoMind%20Fair%20Play%20v1.0.1-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/lfpemlimminiefikoofinbldcjoalbib)
[![GitHub Repository](https://img.shields.io/badge/GitHub-SiddharthGarkoti%2Falgomind-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/SiddharthGarkoti/algomind)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red.svg?style=flat-square)](LICENSE)
[![Privacy Policy](https://img.shields.io/badge/Privacy-Policy-blue.svg?style=flat-square)](PRIVACY.md)

---

## 1. What AlgoMind Is

**AlgoMind** is a coding education, practice, and assessment platform built for both **individual learners** and **educational institutions** (colleges, universities, and coding clubs).

Rather than acting as just another DSA practice site, AI chatbot, or college LMS, AlgoMind connects real-world coding practice, guided AI help, competitive matches, and monitored assessments in one place. It is designed around two connected modes:

* **Individual Mode (Live):** For students and developers who want to practice DSA, track their LeetCode and Codeforces progress, follow structured study plans, and compete in 1v1 or group matches.
* **Organization Mode (In Progress / Planned):** For colleges, teachers, and institutions to manage student batches, assign lab work and quizzes, run monitored coding exams, and track class-wide improvement.

---

## 2. Problems AlgoMind Solves

* **Fragmented coding tools:** Students and colleges currently split their work across LeetCode/Codeforces for practice, separate LMS tools for assignments, spreadsheets for marks, and other tools for quizzes and contests. AlgoMind brings practice, contests, monitoring, and tracking together.
* **Passive AI copy-pasting:** Regular AI chatbots hand out full working code, letting students pass test cases without learning how to reason through algorithms or edge cases.
* **Forced lock-in on external platforms:** Many learning sites only count problems solved inside their own website. Students already practice on LeetCode and Codeforces—AlgoMind connects with those platforms instead of forcing everyone to abandon them.
* **Limited visibility for teachers during labs and tests:** Marks alone do not show how often students practice, which topics a class struggles with, or whether someone switched tabs to read solutions during a lab exam.
* **Heavy exam software breaking normal workflows:** Desktop proctoring browsers are large to install, often block Google/GitHub logins, and trigger Cloudflare CAPTCHA loops on sites like LeetCode.

---

## 3. Product Philosophy & How It Helps

* **Real-world practice stays connected:** Students keep solving on LeetCode and Codeforces while AlgoMind syncs their activity, finds weak topics, and recommends what to work on next.
* **AI teaches instead of solving for you:** The AI assistant gives hints, points out bugs, and explains time and space complexity without giving away the final code.
* **Monitoring fits the context:** Normal self-practice is unrestricted. Stronger browser checks (tab-switch and restricted-URL monitoring) only turn on during explicitly ranked contests or supervised lab sessions, and everything is clearly shown to the user.
* **Separate scores for separate skills:** Academic grades, coding proficiency, and competitive Elo ratings are kept separate so contest wins never get confused with coursework mastery.

---

## 4. How the System Pushes Users to Improve

* **No full-code spoilers from AI:** MILO is instructed not to output complete solutions, pushing you to write and fix the logic yourself.
* **Sequential study plans:** Topics unlock step by step. Future topics remain locked until prerequisites are completed or verified, while past topics stay open for review.
* **No farming Elo points:** Verified solves only count once—resubmitting the same problem does not award extra rating points.
* **Time-penalty hints in 1v1 matches:** Requesting progressive hints in 1v1 Versus adds a time penalty, encouraging you to think first before taking help.
* **Tab-switch lock and strike rules:** Ranked rooms and 1v1 battles penalize leaving the problem tab or opening solution/discussion pages.

---

## 5. How Users Can Access It

* **Web App (Live):** [algomind-frontend-dvfp.onrender.com](https://algomind-frontend-dvfp.onrender.com/) (sign up with Email OTP, Google, or GitHub).
* **Chrome Extension:** Install **AlgoMind Fair Play (v1.0.1)** from the [Chrome Web Store](https://chromewebstore.google.com/detail/lfpemlimminiefikoofinbldcjoalbib) (required for ranked *Gauntlet* rooms).
* **Local Setup:** Run the Django backend, React frontend, and unpacked extension locally (see [Local Setup](#local-setup)).

---

## 6. Tech Stack

| Part | Technologies | What It Does |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, React Router v7, Tailwind CSS, Monaco Editor | Runs the web app, split-screen code editor, dark/light themes, and code-split pages |
| **Backend** | Django 6.0, Django REST Framework, SimpleJWT | Handles REST APIs, JWT auth/refresh/blacklisting, rate limiting, Elo calculation, and rooms |
| **Database** | PostgreSQL (production) / SQLite (local) | Stores accounts, rooms, submissions, study plans, streaks, and badges |
| **Code Execution** | Judge0 and Wandbox APIs | Compiles and runs user code with custom `stdin` in isolated sandboxes |
| **AI Assistant** | Groq and OpenAI SDKs | Powers MILO and Sage Milo replies using the active problem and user code |
| **Email & Auth** | Brevo HTTPS REST API, Gmail SMTP fallback, OAuth2 | Sends OTP codes for signup and password reset over Port 443, plus Google/GitHub login |
| **Extension** | Chrome Manifest V3 (`background.js`, content scripts) | Watches active tabs, window focus, restricted URLs, and 4-second heartbeats |

---

## 7. System Design

```mermaid
flowchart LR
    WebApp["React Web App"] <-->|"REST API and JWT"| Backend["Django REST Backend"]
    Ext["Fair Play Extension"] <-->|"postMessage Bridge"| WebApp
    Ext -.->|"Checks tabs and URLs"| CodingSites["LeetCode and Codeforces"]
    Backend <--> DB[("PostgreSQL or SQLite")]
    Backend <--> Tools["MILO AI, Judge0/Wandbox, Brevo Email, Platform Sync"]
```

* The **React frontend** talks to the **Django backend** over JWT-authenticated REST APIs.
* Code runs are forwarded to external **Judge0 / Wandbox** sandboxes so untrusted code never runs on the main server.
* The **Chrome extension** connects to the web app via `window.postMessage` during ranked sessions and reports heartbeats and strikes to the backend.

---

## 8. Implemented Features (Live Today)

* **Multi-Track Arena IDE (DSA, SQL & LLD):** Split-screen Monaco Editor with custom `stdin`, test case checks, and strict language scoping per question type (`C++`, `Python`, `Java`, `C`, `JavaScript` for DSA; `SQL` for databases; `LLD` for Low-Level Design).
* **1v1 Versus Mode:** Head-to-head matches in the in-app IDE with friend invites, notifications, tab-switch locking during active matches, progressive time-penalty hints, profile calibration, and a **190+ DSA topics and patterns catalog** with multi-select filters.
* **Group Rooms (100+ Players):** Host **The Gauntlet** (ranked, monitored) or **Playground** (casual) rooms, add LeetCode or Codeforces problems, and supervise via the **Host Admin Panel** (live strike reasons, active question view, spectator mode, and disqualify controls).
* **MILO & Sage Milo AI Assistant:** Full-page chat interface with **Milo** and **Sage Milo** modes, Chat/History toggle to reopen past sessions, and an in-IDE *Guide Me MILO* helper.
* **Study Plans (320+ Topics):** Searchable catalog of 320+ topics with *Light*, *Balanced*, *Intense*, and *Master II* tracks, sequential unlocking, prerequisite verification, and review access for completed topics.
* **Analytics, Elo & 186 Achievements:** Background LeetCode/Codeforces syncing, profile privacy toggle, isolated in-app practice streaks, 186 verifiable achievement badges, and Elo scoring:
  * **1,000** starting Elo (minimum `0`).
  * **+3** (Easy), **+4** (Medium), **+5** (Hard) per verified solve.
  * **+15** per completed study plan part.
  * **+100** for every `+200` LeetCode contest rating above `1,500`.
* **Security & Auth:** Brevo HTTPS email OTP for signup and password reset, Google/GitHub OAuth2, JWT token blacklisting on logout, and API rate limiting.

---

## 9. How the AI Works

**MILO** (and **Sage Milo**) runs both as a full-page assistant and inside the Arena IDE (*Guide Me MILO*):

1. **Reads your context:** When you ask for help, it receives the problem statement, constraints, and the code you wrote so far.
2. **Focuses on teaching:** System rules prevent it from printing a full working solution. Instead, it explains concepts, points out edge-case or off-by-one bugs, checks time and space complexity (Big-O), and gives small hints.
3. **Keeps session history:** In the full-page view, you can switch between active chat and older sessions to continue where you left off.

---

## 10. Chrome Extension: Use Case, Working & Efficiency

### Use Case
When hosts or instructors run ranked contests or lab tests on external sites like LeetCode and Codeforces, they need a way to check that participants are not switching tabs for answers or opening `/solutions` and `/discuss` threads.

### How It Works
1. **Handshake:** Before a ranked *Gauntlet* room starts, the web app confirms the extension is active via `window.postMessage`.
2. **Live Monitoring:** Once the match starts, `background.js` watches active tabs, window focus (`blur`), and URL paths against a whitelist (`leetcode.com`, `codeforces.com`, `atcoder.jp`, `localhost`, `onrender.com`).
3. **Rule Checks & Debouncing:**
   * Losing window focus (`0 ms`) or staying blurred (`> 7,000 ms`) records a strike.
   * Switching to an unwhitelisted tab beyond the `2,500 ms` grace period records a strike.
   * Opening restricted paths (`/solutions`, `/discuss`, `/explore`, `/companies` on LeetCode; `/blog`, `/tutorial` on Codeforces) triggers an immediate strike.
   * A `1,500 ms` debounce prevents duplicate strikes from a single quick click, and the extension shows a `%` strike progress bar.
4. **Heartbeat:** The extension sends a heartbeat every `4,000 ms`. If it is disabled or misses heartbeats for `12,000 ms`, the participant is forfeited.

### Efficiency and Trade-offs
* **Low overhead:** Using Chrome Manifest V3 event listeners and `chrome.alarms` instead of screen or webcam recording keeps CPU, memory, and network usage low—allowing rooms to scale to 100+ participants smoothly.
* **No Cloudflare or login issues:** Participants stay in their own signed-in Chrome browser rather than an embedded desktop webview, so Google OAuth and Cloudflare checks on LeetCode work normally.
* **Limitation:** As a browser extension rather than an OS-level kiosk lock, it monitors tabs and focus inside Chrome rather than locking down the entire operating system.

---

## 11. How Party Rooms Work & Why They Are Useful

1. **1v1 Versus:** Challenge a friend inside the in-app IDE, pick topics from the 190+ DSA catalog, race on the same problem with tab-switch locking, and use progressive hints (with a time penalty) if stuck.
2. **Group Rooms (The Gauntlet & Playground):** A host creates a room with a 6-character code, sets time limits and max strikes, and picks LeetCode or Codeforces problems.
   * **Playground:** Casual group practice without strict strike penalties.
   * **The Gauntlet:** Turns on extension monitoring and gives the host a **Host Admin Panel** to watch live strike reasons, track active questions, spectate without affecting ranks, or disqualify rule-breakers.

This lets friends run quick coding races and lets college clubs or teachers host 100+ person contests without commercial proctoring software.

---

## 12. User Flows

### Individual User
1. Sign up with Email OTP or Google/GitHub OAuth2.
2. Connect LeetCode and Codeforces handles to sync activity and calculate Elo.
3. Follow a Study Plan or practice DSA, SQL, and LLD problems in the Arena IDE.
4. Ask MILO for hints or complexity feedback, maintain your streak, and earn badges.

### Contest / Lab Session (Participant & Host)
1. Host creates a 1v1 Versus match or Group Room and shares the invite or 6-character code.
2. Participants join (completing the extension check for ranked *Gauntlet* rooms).
3. Participants solve problems while the extension and backend verify solves and watch for rule violations.
4. The host monitors live strikes and standings in the Host Admin Panel until the session ends.

---

## 13. Future Plans: Organization Mode, Dual Login & Faculty Tools

### Problems in the Current System
* Today, every user enters through one individual login flow—there is no separation between personal practice and official college lab coursework.
* Faculty currently have to rely on manual room codes and standard user accounts instead of a dedicated workspace for their classes, batches, and exams.
* Academic marks, assignments, and cohort-wide weakness reports are not yet separated from individual public profiles and competitive Elo.

### Planned Dual Login & Institutional Ecosystem
We plan to expand AlgoMind into two connected experiences sharing the same core platform:

1. **Dual Login (Individual Mode vs. Organization Mode):**
   * **Individual Login (Live):** For independent learners practicing DSA, competing in 1v1s, and climbing public leaderboards.
   * **Organization / College Login (Planned):** Students, teachers, and admins sign in under their university or organization workspace (via institutional domain verification or org invite codes).

2. **Faculty & Teacher Dashboard (Planned):**
   * **Classes & Batches:** Create classes, enroll students, and view both individual student progress and class-wide weak topics from one place.
   * **Assignments, Quizzes & Lab Exams:** Distribute programming assignments, MCQ/theory quizzes, and timed Arena IDE lab exams with configurable supervision rules.
   * **Grading & Exports:** Review submissions, check Fair Play logs for supervised tests, and export attendance and verified solve reports without mixing academic grades with competitive Elo.

3. **Contextual AI Inside the Extension (Planned):**
   * Bring MILO directly into the Chrome extension so students can get non-spoiler hints, complexity analysis, and debugging help while coding on external platforms like LeetCode and Codeforces.

---

## Local Setup

### Prerequisites
Python 3.10+, Node.js 18+, `pip`, `npm`, and Google Chrome.

1. **Backend (`Backend/`)**:
   ```bash
   cd Backend
   python -m venv venv
   # Windows: venv\Scripts\activate  |  macOS/Linux: source venv/bin/activate
   pip install -r requirements.txt
   cp .env.example .env
   # Add SECRET_KEY, BREVO_API_KEY, and GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY
   python manage.py migrate
   python manage.py runserver 127.0.0.1:8000
   ```
2. **Frontend (`frontend/`)**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. **Chrome Extension (`AlgoMind-Extension/`)**:
   Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/lfpemlimminiefikoofinbldcjoalbib) or load unpacked via `chrome://extensions/` -> **Developer mode** -> **Load unpacked** -> select `AlgoMind-Extension/`.

---

## License

Copyright (c) 2025-2026 **Siddharth Garkoti**. All rights reserved.

AlgoMind is proprietary software made public for portfolio review and architecture inspection. Copying, modifying, redistributing, or hosting this codebase without prior written permission is not permitted.

* **Inquiries**: **[AlgoMind.Support@gmail.com](mailto:AlgoMind.Support@gmail.com)** | **[GitHub](https://github.com/SiddharthGarkoti)**

# AlgoMind
### DSA Practice, Competitive Coding & Anti-Cheat Contest Platform

[![Live Demo](https://img.shields.io/badge/Live%20Platform-Render-00C7B7?style=flat-square&logo=render&logoColor=white)](https://algomind-frontend-dvfp.onrender.com/)
[![Chrome Extension](https://img.shields.io/badge/Chrome%20Web%20Store-AlgoMind%20Fair%20Play%20v1.0.1-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/lfpemlimminiefikoofinbldcjoalbib)
[![GitHub Repository](https://img.shields.io/badge/GitHub-SiddharthGarkoti%2Falgomind-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/SiddharthGarkoti/algomind)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red.svg?style=flat-square)](LICENSE)
[![Privacy Policy](https://img.shields.io/badge/Privacy-Policy-blue.svg?style=flat-square)](PRIVACY.md)

---

## 1. What AlgoMind Is

**AlgoMind** is a web platform for practicing Data Structures and Algorithms (DSA), competing in coding matches, and running monitored coding tests. It is built for **individual learners** preparing for interviews or contests, and for **colleges, coding clubs, and organizations** that want to run fair coding tests without heavy desktop software.

---

## 2. What Problems It Solves

* **Blindly copying AI code:** When students use regular AI chatbots, they get the full working code right away. They pass the test case without learning how to solve the problem on their own.
* **Cheating in online lab tests and contests:** Running coding tests on LeetCode or Codeforces gives hosts or teachers no way to see if someone switched tabs to read solutions or discussions.
* **Heavy exam browsers breaking normal workflows:** Desktop exam apps are large to install, often break Google/GitHub logins, and trigger Cloudflare CAPTCHA loops on sites like LeetCode.
* **Scattered progress tracking:** Learners often track streaks on one site, ratings on another, and topic lists in spreadsheets with no clear direction on what to practice next.

---

## 3. How It Helps

* **Hints instead of full answers:** The built-in AI assistant gives hints, points out bugs, and explains time and space complexity without writing the final solution for you.
* **One place for practice and contests:** You can solve DSA, SQL, and Low-Level Design (LLD) problems in an in-browser code editor, race friends 1v1, or join group contest rooms.
* **Lightweight browser anti-cheat:** A Chrome extension runs alongside your regular browser during ranked contests, keeping LeetCode and Codeforces working normally while watching for tab switches and restricted pages.
* **Unified profile tracking:** Links your LeetCode and Codeforces accounts into one profile with topic breakdowns, study plans, and rating progress.

---

## 4. How the System Forces You to Improve

AlgoMind is designed to block shortcuts and push you to actually learn:

* **No full-code spoilers from AI:** The AI assistant is restricted from giving complete solutions, so you have to write and fix the code yourself.
* **Step-by-step study plans:** Topics unlock in order. Upcoming topics stay locked until you complete or verify the previous ones, while past topics remain open for review.
* **No farming Elo points:** Verified solves only count once—resubmitting the same problem does not give extra rating points.
* **Time-penalty hints in 1v1 matches:** Asking for hints during a 1v1 match adds a time penalty, pushing you to try on your own first.
* **Tab-switch lock and strike limits:** Ranked matches and 1v1 battles penalize leaving the problem tab or opening solution/discussion pages.

---

## 5. How Users Can Access It

* **Web App (Live):** Open [algomind-frontend-dvfp.onrender.com](https://algomind-frontend-dvfp.onrender.com/) and sign up using Email OTP, Google, or GitHub.
* **Chrome Extension:** Install **AlgoMind Fair Play (v1.0.1)** from the [Chrome Web Store](https://chromewebstore.google.com/detail/lfpemlimminiefikoofinbldcjoalbib) (required for ranked *Gauntlet* rooms).
* **Local Setup:** Run the Django backend, React frontend, and unpacked extension locally (see [Local Setup](#local-setup) below).

---

## 6. Tech Stack

| Part | Technologies | What It Does |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, React Router v7, Tailwind CSS, Monaco Editor | Runs the web app, split-screen code editor, dark/light themes, and code-split pages |
| **Backend** | Django 6.0, Django REST Framework, SimpleJWT | Handles REST APIs, JWT login/refresh/blacklisting, rate limiting, Elo math, and contest rooms |
| **Database** | PostgreSQL (production) / SQLite (local) | Stores user accounts, rooms, submissions, study plans, streaks, and badges |
| **Code Execution** | Judge0 and Wandbox APIs | Compiles and runs user code with custom `stdin` in isolated sandboxes |
| **AI Assistant** | Groq and OpenAI SDKs | Powers MILO and Sage Milo replies using the current problem and user code |
| **Email & Auth** | Brevo HTTPS REST API, Gmail SMTP fallback, OAuth2 | Sends OTP codes for signup and password reset over Port 443, plus Google/GitHub login |
| **Extension** | Chrome Manifest V3 (`background.js`, content scripts) | Tracks active tabs, window focus, restricted URLs, and 4-second heartbeats |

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
* Code runs go to external **Judge0 / Wandbox** sandboxes so untrusted code never executes on the main server.
* The **Chrome extension** connects to the web app through `window.postMessage` during active ranked rooms and reports heartbeats and strikes to the backend.

---

## 8. All Features

* **Multi-Track Arena IDE (DSA, SQL & LLD):** Split-screen Monaco Editor with custom `stdin`, test validation, and strict language scoping per question type (`C++`, `Python`, `Java`, `C`, `JavaScript` for DSA; `SQL` for databases; `LLD` for Low-Level Design).
* **1v1 Versus Mode:** Head-to-head matches inside the in-app IDE with friend invites, notifications, tab-switch locking during active matches, progressive time-penalty hints, profile calibration, and a **190+ DSA topics and patterns catalog** with multi-select filters.
* **Group Rooms (100+ Players):** Host **The Gauntlet** (ranked, monitored) or **Playground** (casual) rooms, add LeetCode or Codeforces problems, and manage participants from a **Host Admin Panel** (live strike reasons, active question view, spectator mode, and disqualify controls).
* **MILO & Sage Milo AI Assistant:** Full-page chat interface with **Milo** and **Sage Milo** modes, a Chat/History toggle to reopen older sessions, and an in-IDE *Guide Me MILO* helper.
* **Study Plans (320+ Topics):** Searchable catalog of 320+ topics with *Light*, *Balanced*, *Intense*, and *Master II* tracks, sequential unlocking, prerequisite verification, and review access for past topics.
* **Analytics, Elo & 186 Achievements:** Background LeetCode/Codeforces syncing, profile privacy toggle, isolated in-app practice streaks, 186 verifiable achievement badges, and Elo scoring:
  * **1,000** starting Elo (minimum `0`).
  * **+3** (Easy), **+4** (Medium), **+5** (Hard) per verified solve.
  * **+15** per completed study plan part.
  * **+100** for every `+200` LeetCode contest rating above `1,500`.
* **Security & Auth:** Brevo HTTPS email OTP for registration and password reset, Google/GitHub OAuth2, JWT token blacklisting on logout, and API rate limiting.

---

## 9. How the AI Works

AlgoMind includes **MILO** (and **Sage Milo**) as both a full-page chat assistant and an in-IDE helper (*Guide Me MILO*):

1. **Reads your context:** When you ask for help, it receives the problem statement, constraints, and the code you have written so far.
2. **Guides without spoiling:** System instructions block it from writing complete working solutions. Instead, it gives a hint, points out edge cases (like empty inputs or off-by-one bugs), or explains the time and space complexity of your approach.
3. **Saves session history:** In the full-page view, you can switch between active chat and past sessions to continue where you left off.

---

## 10. Chrome Extension: Use Case, Working & Efficiency

### Use Case
When hosting ranked contests or lab tests on external sites like LeetCode and Codeforces, hosts need a way to make sure participants are not switching tabs to look up answers or reading `/solutions` and `/discuss` threads.

### How It Works
1. **Handshake:** Before a ranked *Gauntlet* room starts, the web app checks that the extension is installed and active via `window.postMessage`.
2. **Live Monitoring:** Once the contest begins, `background.js` watches active tabs, window focus (`blur`), and URL paths against a whitelist (`leetcode.com`, `codeforces.com`, `atcoder.jp`, `localhost`, `onrender.com`).
3. **Rule Checks & Debouncing:**
   * Losing window focus (`0 ms`) or staying blurred (`> 7,000 ms`) records a strike.
   * Switching to an unwhitelisted tab beyond the `2,500 ms` grace period records a strike.
   * Opening restricted paths (`/solutions`, `/discuss`, `/explore`, `/companies` on LeetCode; `/blog`, `/tutorial` on Codeforces) triggers an immediate strike.
   * A `1,500 ms` debounce stops duplicate strikes for a single quick click, and the extension displays a `%` strike progress bar.
4. **Heartbeat:** The extension sends a heartbeat every `4,000 ms`. If the extension is turned off or the heartbeat stops for `12,000 ms`, the participant is automatically forfeited.

### Efficiency and Real Trade-offs
* **Low overhead:** Because it uses Chrome Manifest V3 event listeners and `chrome.alarms` instead of screen recording or webcam streaming, it uses very little CPU, memory, and network bandwidth—allowing rooms to scale to 100+ participants smoothly.
* **No Cloudflare or login blocks:** Because participants stay inside their real, signed-in Chrome browser instead of an embedded desktop webview, Google OAuth and Cloudflare checks on LeetCode work normally without infinite CAPTCHA loops.
* **Limitation:** Because it is a browser extension rather than an OS-level kiosk app, it monitors tabs and focus inside Chrome rather than locking down the entire operating system.

---

## 11. How Party Rooms Work & Why They Are Useful

AlgoMind gives you two ways to compete with others:

1. **1v1 Versus:** Challenge a friend directly inside the in-app IDE. Pick topics from the 190+ DSA catalog, race on the same problem with tab-switch locking, and use progressive hints (which add a time penalty) if you get stuck.
2. **Group Rooms (The Gauntlet & Playground):** A host creates a room with a 6-character code, sets the time limit and max strikes, and picks LeetCode or Codeforces problems.
   * **Playground** is casual practice with friends without strict strike enforcement.
   * **The Gauntlet** turns on extension monitoring and gives the host a **Host Admin Panel** to see live strike reasons, track which question each user is on, spectate without affecting rankings, or disqualify rule-breakers.

**Why it is useful:** Friends get a fast way to race each other on real problems, while college clubs and teachers can run 100+ person coding sessions without paying for commercial proctoring software.

---

## 12. User Flow

### Individual User
1. Register with Email OTP or Google/GitHub OAuth2.
2. Connect LeetCode and Codeforces handles to sync stats and calculate Elo.
3. Generate a Study Plan or open the Arena IDE (DSA, SQL, or LLD) to practice.
4. Use MILO for hints when stuck, keep your daily streak going, and unlock badges.

### Contest / Room Participant & Host
1. Host creates a 1v1 Versus match or a Group Room and shares the invite or 6-character code.
2. Participants join (passing the extension check if it is a ranked *Gauntlet* room).
3. Everyone solves the problems while the extension and backend verify submissions and monitor fair play.
4. The host watches live progress and strikes in the Host Admin Panel until the timer ends.

---

## 13. Future Plans & Org Login (Dual Login System)

### Problems in the Current System
* Right now, every user signs in through the same single login flow. There is no separation between someone practicing on their own and a student taking an official college lab test.
* Instructors have to rely on manual room codes and regular user accounts instead of having a dedicated organization workspace for their department or batch.
* Exporting lab reports and managing student batches is limited when everyone sits in one shared individual pool.

### How the Planned Dual Login Solves This
We plan to split login into two clear modes:

1. **Individual Login (Current Mode):**
   * For personal interview prep, 1v1 Versus matches, study plans, and public leaderboards using personal email OTP or OAuth2.
2. **Organization / College Login (Planned Update):**
   * **Verified Org Access:** Students and faculty sign in under their college, bootcamp, or club (via institutional email domain verification or an organization invite code).
   * **Isolated Cohort Workspaces:** Organizations get private rooms, batch leaderboards, and scheduled lab exams separate from public rankings.
   * **Faculty Controls & Exports:** Instructors can manage student batches, review Fair Play strike logs per test, and export attendance and verified solve timestamps for grading.

Other planned updates include expanding the SQL and LLD question banks and adding post-match contest timelines for hosts.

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
   # Fill in SECRET_KEY, BREVO_API_KEY, and GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY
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

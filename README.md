# AlgoMind
### Coding Learning, Practice, Competition & Monitored Assessment Platform

[![Live Demo](https://img.shields.io/badge/Live%20Platform-Render-00C7B7?style=flat-square&logo=render&logoColor=white)](https://algomind-frontend-dvfp.onrender.com/)
[![Chrome Extension](https://img.shields.io/badge/Chrome%20Web%20Store-AlgoMind%20Fair%20Play%20v1.0.1-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/lfpemlimminiefikoofinbldcjoalbib)
[![GitHub Repository](https://img.shields.io/badge/GitHub-SiddharthGarkoti%2Falgomind-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/SiddharthGarkoti/algomind)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red.svg?style=flat-square)](LICENSE)
[![Privacy Policy](https://img.shields.io/badge/Privacy-Policy-blue.svg?style=flat-square)](PRIVACY.md)

---

## 1. Introduction

**AlgoMind** is a coding education, practice, competitive programming, and assessment platform built for individual learners, teachers, and educational institutions.

Instead of being just another DSA problem list, an AI code generator, or a standalone classroom portal, AlgoMind connects real-world coding practice, guided AI help, live coding competitions, and monitored lab assessments in one place.

---

## 2. The Problems We Are Addressing

* **Too many disconnected tools:** Students and colleges currently split coding across LeetCode or Codeforces for practice, separate LMS sites for assignments, spreadsheets for marks, and other tools for quizzes and contests. Progress data ends up scattered everywhere.
* **Passive AI copy-pasting:** Standard AI chatbots hand out complete working solutions right away. Students pass test cases without learning how to debug, analyze complexity, or reason through constraints.
* **Sites forcing users to stay inside one platform:** Many learning platforms only count problems solved inside their own walls. Students already practice on LeetCode and Codeforces, and they should not have to abandon those profiles to get useful tracking and recommendations.
* **No real visibility for teachers:** Exam marks alone do not show how often a student practices, which DSA topics a class finds hardest, or whether someone switched tabs to read solutions during a lab test.
* **Heavy exam software breaking normal workflows:** Desktop proctoring browsers are bulky to install, often block Google or GitHub sign-ins, and trigger Cloudflare CAPTCHA loops on sites like LeetCode.

---

## 3. What We Are Solving & How

* **Connect external coding instead of locking users in:** AlgoMind links with LeetCode and Codeforces so your real-world coding activity feeds into your profile, weak-topic breakdown, and study recommendations.
* **Teach through guidance, not spoilers:** The built-in AI assistant is restricted from giving full answers. It pushes users to write and fix their own code through hints, bug checks, and complexity feedback.
* **Monitor only when the context requires it:** Self-practice is unrestricted. Browser monitoring turns on only during explicitly ranked contests or supervised lab sessions, and every rule is shown clearly to participants.
* **Keep academic, skill, and contest scores separate:** Coursework performance, coding proficiency, and competitive Elo ratings are tracked separately so contest wins are never confused with academic grading.

---

## 4. Target Users & Use Cases

* **Students & Individual Developers:** Learn syntax, algorithms, and data structures; practice in the Arena IDE or on LeetCode and Codeforces; get guided AI hints; follow structured study plans; and compete in 1v1 duels or group contests.
* **Teachers & Faculty (Live via Host Tools, Expanding in Org Mode):** Host monitored coding sessions using room codes, watch live tab-switch strikes and active questions during lab tests, and review submissions—expanding into full class, assignment, and quiz management.
* **Colleges, Clubs & Organizations:** Run 100+ person coding contests and lab assessments using a lightweight Chrome extension instead of commercial proctoring software, with dedicated organizational workspaces planned next.

---

## 5. All Features (Live Today)

* **Multi-Track Arena IDE (DSA, SQL & LLD):** Split-screen Monaco Editor with custom `stdin`, test case checks, and language scoping per question type.
* **1v1 Versus Mode:** Head-to-head matches inside the in-app IDE with friend invites, notifications, tab-switch locking during active matches, progressive time-penalty hints, profile calibration, and a **190+ DSA topics and patterns catalog**.
* **Group Party Rooms (100+ Players):** Host **The Gauntlet** (ranked, monitored) or **Playground** (casual) rooms with LeetCode and Codeforces problems and a live **Host Admin Panel**.
* **MILO & Sage Milo AI Assistant:** Full-page chat interface with **Milo** and **Sage Milo** modes, Chat/History toggle to reopen older conversations, and an in-IDE *Guide Me MILO* helper.
* **Study Plans (320+ Topics):** Searchable catalog with *Light*, *Balanced*, *Intense*, and *Master II* tracks, sequential topic unlocking, prerequisite checks, and review access for completed topics.
* **Analytics, Elo & 186 Achievements:** Background LeetCode/Codeforces syncing, profile privacy toggle, isolated in-app practice streaks, 186 verifiable achievement badges, and Elo rules:
  * **1,000** starting Elo (minimum `0`).
  * **+3** (Easy), **+4** (Medium), **+5** (Hard) per verified solve (with anti-resubmission checks so you cannot farm points).
  * **+15** per completed study plan part.
  * **+100** for every `+200` LeetCode contest rating above `1,500`.
* **Auth & Security:** Brevo HTTPS email OTP for signup and password reset, Google/GitHub OAuth2, JWT token blacklisting on logout, and API rate limiting.

---

## 6. Main Features Explained

### A. Arena IDE
The Arena IDE is the in-browser coding workspace built on Monaco Editor. It supports three problem tracks and strictly limits available languages to match the track (`C++`, `Python`, `Java`, `C`, `JavaScript` for DSA; `SQL` for database problems; `LLD` for Low-Level Design). Users can test code with custom `stdin`, validate against test cases, and open *Guide Me MILO* in the same screen when stuck. It serves both individual practice and live 1v1 Versus matches, and will serve as the environment for timed university lab exams.

### B. Party Rooms & 1v1 Versus
* **1v1 Versus:** Two players pick topics from the 190+ DSA catalog (or accept a friend invite) and solve the same problem inside the Arena IDE. Tab switching is locked during an active match, and requesting progressive hints adds a time penalty so players try on their own first.
* **Group Rooms (*The Gauntlet* & *Playground*):** A host creates a room with a 6-character code, sets the time limit and max strikes, and selects LeetCode or Codeforces problems.
  * **Playground** is casual group practice without strict strike penalties.
  * **The Gauntlet** enables extension monitoring and gives the host a **Host Admin Panel** to see live strike reasons, check which question each participant is working on, spectate without appearing on the scoreboard, or disqualify rule-breakers.
* **Why it is useful:** Friends get a fast way to race each other on real problems, and college clubs or teachers can run 100+ player contests without paying for third-party proctoring tools.

### C. AI Assistant (MILO & Sage Milo): How It Works & Teaches
1. **Reads problem and code context:** When you ask a question in the full-page chat or *Guide Me MILO*, the backend passes the problem statement, constraints, and your current code.
2. **Teaches instead of solving:** Prompt rules block it from printing complete working solutions. Instead, it explains concepts, points out edge-case or off-by-one bugs, checks time and space complexity (Big-O), and suggests the next small step.
3. **Keeps session history:** You can switch between active chats and past sessions to continue learning where you left off.

### D. Chrome Extension (`AlgoMind Fair Play v1.0.1`): Use Case, Working & Efficiency
* **Use case:** When running ranked contests or lab tests on LeetCode and Codeforces, hosts need to verify that participants are not switching tabs for answers or opening `/solutions` and `/discuss` pages.
* **How it works:**
  1. **Handshake:** Before a ranked *Gauntlet* room starts, the web app checks that the extension is active using `window.postMessage`.
  2. **Tab & URL checks:** During the match, `background.js` watches active tabs, window focus (`blur`), and URLs against a whitelist (`leetcode.com`, `codeforces.com`, `atcoder.jp`, `localhost`, `onrender.com`).
  3. **Strikes & debounce:** Losing window focus (`0 ms`), staying blurred (`> 7,000 ms`), switching to an unwhitelisted tab past the `2,500 ms` grace window, or visiting restricted paths (`/solutions`, `/discuss`, `/explore`, `/companies` on LeetCode; `/blog`, `/tutorial` on Codeforces) records a strike. A `1,500 ms` debounce prevents duplicate strikes from a single quick click, and a `%` strike progress bar is shown in the extension.
  4. **Heartbeat:** The extension sends a heartbeat every `4,000 ms`. Missing heartbeats for `12,000 ms` triggers an automatic forfeit.
* **Efficiency & trade-offs:**
  * Uses Chrome Manifest V3 event listeners and `chrome.alarms` instead of screen or webcam recording, keeping CPU, memory, and bandwidth usage low even in 100+ player rooms.
  * Keeps users inside their real Chrome session, so Google OAuth and Cloudflare checks on LeetCode work normally without CAPTCHA loops.
  * Limitation: As a browser extension rather than an OS-level kiosk lock, it monitors browser tabs and focus inside Chrome rather than locking down the entire operating system.

---

## 7. How It Works & User Flows

```mermaid
flowchart LR
    WebApp["React Web App"] <-->|"REST API and JWT"| Backend["Django REST Backend"]
    Ext["Fair Play Extension"] <-->|"postMessage Bridge"| WebApp
    Ext -.->|"Checks tabs and URLs"| CodingSites["LeetCode and Codeforces"]
    Backend <--> DB[("PostgreSQL or SQLite")]
    Backend <--> Tools["MILO AI, Judge0/Wandbox, Brevo Email, Platform Sync"]
```

### Individual Learner Flow
1. Register via Email OTP or Google/GitHub OAuth2.
2. Link LeetCode and Codeforces handles to sync stats and calculate Elo.
3. Generate a sequential Study Plan from the 320+ topic catalog or open the Arena IDE (DSA, SQL, or LLD).
4. Consult MILO for hints, complexity analysis, and bug diagnostics when stuck, maintain your daily streak, and unlock badges.

### Contest / Supervised Session Flow
1. A host creates a 1v1 Versus match or Group Room and shares the invite or 6-character room code.
2. Participants join (completing the Fair Play extension check if it is a ranked *Gauntlet* room).
3. Participants solve problems in the Arena IDE or on LeetCode/Codeforces while the extension monitors tab focus and restricted paths.
4. The host tracks live progress, strike reasons, and verified solves in the Host Admin Panel until the timer ends.

---

## 8. Tech Stack

| Part | Technologies | Role |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, React Router v7, Tailwind CSS, Monaco Editor | Web interface, split-screen code editor, dark/light themes, and code-split routes |
| **Backend** | Django 6.0, Django REST Framework, SimpleJWT | REST APIs, JWT auth/refresh/blacklisting, rate limiting, Elo logic, and room state |
| **Database** | PostgreSQL (production) / SQLite (local) | Users, rooms, submissions, study plans, streaks, and badges |
| **Code Execution** | Judge0 and Wandbox APIs | Sandboxed compilation and execution with custom `stdin` |
| **AI Assistant** | Groq and OpenAI SDKs | MILO and Sage Milo guided responses |
| **Email & Auth** | Brevo HTTPS REST API, Gmail SMTP fallback, OAuth2 | Port 443 OTP delivery for signup/password reset, plus Google and GitHub login |
| **Extension** | Chrome Manifest V3 (`background.js`, content scripts) | Tab, URL, window blur, and 4-second heartbeat tracking |

---

## 9. Planned Direction: Organization Mode, Dual Login & Faculty Tools

AlgoMind currently runs in **Individual Mode** (single login flow with host-created contest rooms). To support universities and colleges cleanly, the next major phase introduces **Organization Mode**:

1. **Dual Login (Individual vs. Organization):**
   * **Individual Login (Live):** Personal accounts for independent learners, 1v1 Versus, and public leaderboards.
   * **Organization Login (Planned):** Verified workspaces for colleges, departments, and coding clubs where students and faculty sign in under their institution.
2. **Faculty & Teacher Dashboard (Planned):**
   * **Class & Batch Management:** Create classes, enroll students, and inspect both individual progress and class-wide topic weaknesses from one dashboard.
   * **Assignments, Quizzes & Lab Exams:** Assign coding homework, MCQ/theory quizzes, and timed Arena IDE lab exams with transparent, configurable supervision rules.
   * **Separate Academic Reporting:** Export submissions, attendance, and assessment results without mixing academic grades with competitive Elo.
3. **Contextual AI Inside the Browser Extension (Planned):**
   * Bring MILO directly into the Chrome extension so students can get non-spoiler hints, debugging help, and complexity explanations while coding on LeetCode and Codeforces.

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

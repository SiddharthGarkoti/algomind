# AI Handoff & Change Log (`ai_handoff.md`)

This file tracks every code change, feature implementation, refactor, and architectural decision in a **commit-style log** so developers and AI agents can quickly understand the project workflow and pick up where the previous session left off.

> **Rule for AI Agents:** Whenever you modify code, configuration, or project structure, append a new entry under **Change Log** (newest at the top) following the entry format below.

---

## Project Architecture & Workflow Summary

**AlgoMind** is a coding learning, practice, competitive programming, and monitored assessment platform consisting of three main parts:

1. **Backend (`Backend/`)** — Django 6.0, Django REST Framework, SimpleJWT, PostgreSQL (prod) / SQLite (local)
   - Entry routing in `Backend/core/urls.py`:
     - `/api/health/` — Health & cache status check
     - `/api/auth/` (`users`) — Email OTP (Brevo HTTPS / Gmail SMTP fallback), Google & GitHub OAuth2, JWT auth/blacklist, notifications, profile/plan tiers
     - `/api/dsa/` (`dsa`) — Arena IDE problems (DSA, SQL, LLD), test-case execution (`runner.py` via Judge0 / Wandbox)
     - `/api/ai/` (`ai_engine`) — MILO & Sage Milo guided AI assistant (non-spoiler prompt rules, *Guide Me MILO* in-IDE helper)
     - `/api/analytics/` (`analytics`) — LeetCode/Codeforces background syncing, streaks, Elo calculation, study plan completion, 186 achievements
     - `/api/challenges/` (`challenges`) — 1v1 Versus matches & Group Party Rooms (*The Gauntlet* ranked/monitored & *Playground* casual)
     - `/api/friends/` (`friends`) — Friend invites & social connections
     - `/api/community/` (`community`) — Community posts & comments
     - `/api/chat/` (`chat`) — Chat sessions & history

2. **Frontend (`frontend/`)** — React 18, Vite, React Router v7, Tailwind CSS, Monaco Editor
   - Routing in `frontend/src/app/App.jsx` with `AuthProvider`, `GuestOrAuthRoute`, and `AuthOnlyRoute` wrappers.
   - Core pages: Login/OAuth, Goal & Plan onboarding, Dashboard, Analytics, PlanView, Arena IDE, Challenges (1v1 & Party Rooms), Chatbot (MILO), Friends/Leaderboard, Community, Profile, Settings.

3. **Chrome Extension (`AlgoMind-Extension/`)** — Manifest V3 (`manifest.json` v1.3.2)
   - `background.js` — Monitors tab switches, window focus (`blur`), restricted URLs, and 4-second heartbeats for ranked *Gauntlet* rooms.
   - `content/algomind.js` — `window.postMessage` bridge between the AlgoMind web app and extension.
   - `content/platforms.js` — Runs on `leetcode.com` and `codeforces.com` with overlay UI.
   - `popup/popup.html` / `popup.js` — Extension status and strike progress bar.

### Core User Flows
- **Individual Learner:** Auth (OTP/OAuth2) → Link LeetCode/Codeforces → Generate Study Plan (320+ topics) or practice in Arena IDE (DSA/SQL/LLD) → Use MILO for non-spoiler hints & complexity feedback → Track Elo, streaks, and badges.
- **Contest / Supervised Session:** Host creates 1v1 Versus or Group Room (6-char code) → Participants join (Fair Play extension handshake required for ranked *Gauntlet* rooms) → Live tab/focus/URL monitoring & Host Admin Panel.
- **Planned Direction (per `README.md`):** Organization Mode (Dual Login: Individual vs. Organization), Faculty & Teacher Dashboard (classes, assignments, quizzes, lab exams), and contextual MILO inside the Chrome extension.

---

## Log Entry Format

```markdown
### [YYYY-MM-DD HH:MM] `<type>`: <short commit-style summary>
- **Branch:** `<branch-name>`
- **Files Changed:**
  - `path/to/file` — <what changed>
- **Details:** <why and how it works, key decisions, edge cases>
- **Verification:** <commands/tests run and observed results, or "Not run">
- **Next Steps:** <optional follow-up for next agent/session>
```

---

## Change Log

### [2027-01-01 17:32] `fix`: extend frontend AI request timeout to 90s and enforce Gemini HTTP timeout
- **Branch:** `ninja`
- **Files Changed:**
  - `frontend/src/utils/api.js` — Added `AI_TIMEOUT_MS = 90_000` for `/ai/*` requests so the browser does not cancel MILO requests at 20s while LLM fallback/generation is in progress.
  - `Backend/ai_engine/providers.py` — Passed `types.HttpOptions(timeout=...)` to `genai.Client` so Gemini fails fast on `503`/hangs and falls back to Groq without blocking for minutes.
- **Details:** DevTools showed `POST /api/ai/explain/` being `(canceled)` by `api.js` at `20.00 s` while the backend was retrying/falling back from Gemini `503 UNAVAILABLE` to Groq.
- **Verification:** `frontend` `npm run build` and `Backend` `manage.py test ai_engine` passed; live `POST /api/ai/explain/` verified returning `200` with MILO's response.

### [2027-01-01 17:00] `fix`: update Gemini & Groq provider model IDs and add google-genai dependency
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/providers.py` — Updated `GeminiProvider` (`gemini-3.8-flash`) and `GroqProvider` (`openai/gpt-oss-20b` / `openai/gpt-oss-120b`) away from retired/unavailable model IDs.
  - `Backend/requirements.txt` — Added `google-genai>=3.0.0` so Gemini SDK is installed with backend requirements.
- **Details:** Live provider testing showed `ModuleNotFoundError: No module named 'google'` (missing `google-genai`), `gemini-2.0-flash` returning `404 NOT_FOUND` (retired), and `llama-3.1-8b-instant` returning `404 model_not_found` on Groq. Installed `google-genai-3.12.0` and updated default/pro models to verified active models.
- **Verification:** Verified `GeminiProvider().generate(...)` and `GroqProvider().generate(...)` both return non-empty responses, and `manage.py test ai_engine` passes.

### [2027-01-01 11:25] `fix`: default Django dev server & Vite API proxy to port 8001 to avoid Windows port conflict
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/manage.py` — Default `runserver` to `127.0.0.1:8001` (overridable via `DJANGO_DEV_ADDRPORT` or explicit CLI port) when no address/port is passed.
  - `frontend/vite.config.js` — Updated `/api` proxy target to `process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8001'`.
- **Details:** Port `8000` was occupied by another local project process (`PID 2920`), and port `8080` returned `WinError 10013` (access forbidden) on Windows, causing `python manage.py runserver` to fail with a port access/in-use error. Port `8001` binds cleanly.
- **Verification:** Started `Backend\manage.py runserver --noreload` (bound to `127.0.0.1:8001`) and verified `GET http://127.0.0.1:8001/api/health/` returned `200 {"status": "ok", "environment": "development", "db_ok": true, "cache_backend": "LocMemCache", "cache_ok": true}`.

### [2026-12-31 16:40] `feat`: UI for user-facing adaptive recommendations & MILO intelligence endpoints
- **Branch:** `ninja`
- **Files Changed:**
  - `frontend/src/pages/Analytics/AnalyticsPage.jsx` — Added Adaptive Recommendations & Spaced-Repetition Revisions section consuming `GET /api/analytics/recommendations/`.
  - `frontend/src/components/chat/MiloIntelligencePanel.jsx` & `frontend/src/pages/Chatbot/ChatbotPage.jsx` — Added "Practice & Insights" mode chip and panel consuming `POST /api/ai/practice/start/`, `POST /api/ai/practice/submit/`, `GET /api/ai/practice/history/`, `GET /api/ai/evaluate/`, `GET /api/ai/misconceptions/my/`, `POST /api/ai/diagnose/`, `POST /api/ai/patterns/`, and `POST /api/ai/verify-code/`.
  - Kept internal/ops-only endpoints (`/api/ready/`, `/api/analytics/jobs/<pk>/`, `/api/ai/strategy/`, `/api/ai/uncertainty/`, `/api/ai/experiments/`) without unnecessary UI.
- **Verification:** `frontend` `npm run build` (`vite build`) passed (`112 modules transformed`, `built in 3.42s`).

### [2026-12-31 16:36] `chore`: resolve remaining technical debt & migration drift
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/dsa/runner.py` (deleted) & `Backend/dsa/views.py` — Removed legacy in-process `subprocess` runner and dead import.
  - `Backend/analytics/models.py`, `migrations/0009_rename_indexes.py`, `Backend/chat/models.py` — Declared `Meta.indexes` on `PlatformProfile`, `TopicStats` (renamed via `RenameIndex` to <=30-char `ana_pp_user_plat_idx` / `ana_ts_prof_slug_idx` for `models.E034` compliance), and `ChatMessage` (`chat_msg_receiver_read_idx` / `chat_msg_convo_idx`) so `makemigrations --check --dry-run` is clean.
  - `.github/workflows/ci.yml` — Re-enabled `python manage.py makemigrations --check --dry-run` in CI.
  - `Backend/analytics/management/commands/backfill_topic_mastery.py` — Added historical `TopicMastery` backfill command.
  - `Backend/ai_engine/misconceptions.py` — Expanded `SEED_MISCONCEPTIONS` from 6 to 10 curated DSA entries (`dp-missing-base-case`, `two-pointers-unsorted-assumption`, `heap-wrong-comparator-polarity`, `recursion-missing-null-guard`).
- **Verification:**
  - `manage.py check` (0 issues), `makemigrations --check --dry-run` (No changes detected), `manage.py test` across all 8 backend apps (**61/61 passed** in `93.321s`), `evaluator.py` (**8/8 passed**), `frontend` `npm run build` (**Passed**).

### [2026-12-31 16:31] `feat`: MILO Learning Effectiveness Experimentation
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/models.py` & `migrations/0006_teachingexperiment_experimentexposure_and_more.py` — Added `TeachingExperiment` (versioned `slug`/`version`, `hypothesis`, `control_strategy`, `treatment_strategy`, `success_metric`), `ExperimentExposure` (`unique_together = ['experiment', 'user', 'mode']`, `baseline_score`), and `ExperimentOutcome` (`passed_independently`, `retention_passed`, `unseen_transfer_passed`, `reasoning_score`, `difficulty`, unique `idempotency_key`).
  - `Backend/ai_engine/experiments.py` — Added deterministic SHA-256 `assign_experiment_variant()`, idempotent `record_experiment_outcome()`, `analyze_experiment()` (control vs. treatment lift, standard error, 95% CI, difficulty stratification, explicit `limitations`, `MIN_SAMPLE_PER_ARM=10`), and `get_validated_strategy_for_weakness()`.
  - `Backend/ai_engine/strategy.py` — Integrated `get_validated_strategy_for_weakness()` into `select_teaching_strategy()` so only statistically meaningful winning strategies are adopted (`experiment_validated=True`).
  - `Backend/ai_engine/views.py` & `urls.py` — Added `GET/POST /api/ai/experiments/` (`ExperimentListCreateView`, `POST` admin-only) and `GET /api/ai/experiments/<slug>/analyze/` (`ExperimentAnalyzeView`).
  - `Backend/ai_engine/tests.py` — Added 2 `LearningExperimentationTests` covering deterministic assignment, underpowered experiment protection, statistical significance, difficulty stratification, and strategy adoption.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (35/35 passed).
- **Next Steps:** Await user approval before proceeding.

### [2026-12-31 16:26] `feat`: MILO Confidence & Uncertainty Intelligence
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/uncertainty.py` — Added `detect_conflicting_evidence()`, `compute_evidence_confidence()` (evidence-based scoring, never trusting LLM self-reported confidence), and `assess_input_uncertainty()` (`epistemic_status`: `verified`/`inferred`/`unknown`, `uncertainty_level`: `low`/`medium`/`high`, `needs_clarification`, `clarification_questions`, `allow_profile_update`).
  - `Backend/ai_engine/diagnosis.py` — Integrated uncertainty & conflict checks into `diagnose_learner_struggle()`, capping both LLM and heuristic confidence at `evidence_confidence` and blocking `LearnerModeProfile` updates when conflicts or high uncertainty exist.
  - `Backend/ai_engine/strategy.py` — Switched to `socratic_question` when `needs_clarification=True`, and appended uncertainty acknowledgment directive on `medium` uncertainty or conflicts without blocking useful guidance.
  - `Backend/ai_engine/views.py` & `urls.py` — Added `POST /api/ai/uncertainty/` (`UncertaintyCheckView`).
  - `Backend/ai_engine/tests.py` — Added 4 `ConfidenceAndUncertaintyTests` covering ambiguous input, manageable medium uncertainty, conflicting evidence, and LLM overconfidence capping.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (33/33 passed).
- **Next Steps:** Await user approval before proceeding.

### [2026-12-31 16:20] `feat`: MILO Deliberate Practice Engine
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/practice.py` — Added `generate_deliberate_practice_session()` (prioritizing mode-isolated active `LearnerMisconception`, then due `TopicMastery` spaced-repetition topics, then mode gaps, paired with `find_related_problems()`), `submit_deliberate_practice()` (advances `TopicMastery` spaced-repetition interval only on `is_independent=True`), and `get_practice_history()`.
  - `Backend/ai_engine/views.py` & `urls.py` — Added `POST /api/ai/practice/start/`, `POST /api/ai/practice/submit/`, and `GET /api/ai/practice/history/`.
  - `Backend/ai_engine/tests.py` — Added 2 `DeliberatePracticeEngineTests` covering active misconception prioritization, mode-isolated practice history, spaced-repetition scheduling, and assisted vs independent submission distinction.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (29/29 passed).
- **Next Steps:** Await user approval before proceeding.

### [2026-12-31 16:17] `sec`: MILO Code Execution & Verification Intelligence (isolated Judge0 sandbox)
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/dsa/sandbox.py` — Added `execute_in_sandbox()` & `classify_judge0_status()` enforcing isolated Judge0 execution (`cpu_time_limit <= 5.0s`, `wall_time_limit <= 10.0s`, `memory_limit <= 262144 KB`) with zero local `subprocess` fallback (fails closed as `sandbox_unavailable`).
  - `Backend/dsa/views.py` — Switched `ExecuteCodeView` from local `runner.execute_code()` to `execute_in_sandbox()`.
  - `Backend/ai_engine/verification.py` — Added `generate_edge_cases()` (marked `is_generated=True`, never treated as proof of correctness) and `verify_code_against_cases()` (redacts hidden case `expected_output`/`actual_output` as `'[hidden]'`, classifies failures, and logs `verified_assessment` into `debug`/`tutor` `LearnerModeProfile`).
  - `Backend/ai_engine/views.py` & `urls.py` — Added `POST /api/ai/verify-code/` (`CodeVerificationView`).
  - `Backend/dsa/tests.py` & `Backend/ai_engine/tests.py` — Added security boundary test (`subprocess.run`/`Popen` never called), hidden-case redaction, generated-edge-case non-proof test, and `debug` profile update test.
- **Verification:** `manage.py check` (0 issues) and `manage.py test dsa ai_engine -v 2` (32/32 passed).
- **Next Steps:** Await user approval before proceeding.

### [2026-12-31 16:14] `feat`: MILO Structured Misconception Knowledge Base
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/models.py` & `migrations/0005_misconceptionentry_learnermisconception.py` — Added `MisconceptionEntry` (unique `slug`, `topic`, `concept`, `pattern`, `difficulty`, `keywords`, `explanation`, `underlying_cause`, `corrective_approach`, `is_reviewed`) and mode-isolated `LearnerMisconception` (`unique_together = ['user', 'mode', 'misconception']`, `status`: `active`/`remediated`/`resolved`, `evidence_count`, `remediation_attempts`, `follow_up_passes`).
  - `Backend/ai_engine/misconceptions.py` — Added curated `SEED_MISCONCEPTIONS` (6 DSA misconceptions), `ensure_default_misconceptions()`, `search_misconceptions()`, evidence-gated `match_misconception()` (requires >=2 signals), `record_learner_misconception()`, and `verify_misconception_remediation()`.
  - `Backend/ai_engine/diagnosis.py`, `strategy.py`, `active_learning.py` — Integrated misconception matching in diagnosis, remediation guidance injection in teaching strategy, and follow-up resolution verification in active learning.
  - `Backend/ai_engine/views.py` & `urls.py` — Added `GET/POST /api/ai/misconceptions/` (`MisconceptionListCreateView`) and `GET /api/ai/misconceptions/my/` (`MyMisconceptionsView`).
  - `Backend/ai_engine/tests.py` — Added 2 `MisconceptionKnowledgeBaseTests` covering search/admin-only creation, evidence-gated matching, strategy remediation, and follow-up resolution.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (25/25 passed).
- **Next Steps:** Await user approval before proceeding.

### [2026-12-31 16:11] `feat`: MILO Problem-Solving Pattern Intelligence
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/patterns.py` — Added `PATTERN_TAXONOMY`, multi-pattern `identify_problem_patterns()` (from `Problem` tags/statement/constraints/examples), evidence-based `get_learner_pattern_proficiency()`, `check_pattern_prerequisites()`, and `find_related_problems()` (ordered `easy -> medium -> hard`, excluding solved problems).
  - `Backend/ai_engine/diagnosis.py` — Enriched `pattern_recognition` diagnoses with `identified_patterns` and `missing_prerequisites`.
  - `Backend/analytics/adaptive.py` — Enriched `build_adaptive_recommendations()` `suggested_problem` payloads with `patterns` and `prerequisites`.
  - `Backend/ai_engine/views.py` & `urls.py` — Added `POST /api/ai/patterns/` (`PatternIntelligenceView`).
  - `Backend/ai_engine/tests.py` — Added 2 `PatternIntelligenceTests` covering multi-pattern taxonomy validation, prerequisites, increasing-difficulty related problems, and diagnosis integration.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine analytics -v 2` (32/32 passed).
- **Next Steps:** Await user approval before proceeding.

### [2026-12-31 16:08] `feat`: MILO Learning Evaluation Engine
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/evaluation.py` — Added `evaluate_mode_learning()`, `evaluate_all_modes()`, and `_compute_historical_trend()` computing explainable per-mode `evaluation_score`, `difficulty_weighted_score`, `independent_pass_rate`, `assisted_pass_rate`, `hint_dependency_rate`, `unseen_problem_pass_rate`, `verified_evidence_ratio`, `trend` (`improving`/`stable`/`regressing`/`insufficient_data`), and `topics_needing_revision` from `ActiveExerciseAttempt`, `LearnerModeProfile`, and `TopicMastery`.
  - `Backend/ai_engine/views.py` & `urls.py` — Added owner-scoped `GET /api/ai/evaluate/` and `GET /api/ai/evaluate/<mode>/` (`LearningEvaluationView`).
  - `Backend/ai_engine/tests.py` — Added 2 `LearningEvaluationEngineTests` covering volume-vs-verified-assessment isolation, mode isolation, historical `improving` trend, and `/api/ai/evaluate/` contracts.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (21/21 passed).
- **Next Steps:** Await user approval before proceeding.

### [2026-12-31 16:05] `feat`: MILO Active Learning Engine
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/models.py` & `migrations/0004_activelearningsession_activeexerciseattempt_and_more.py` — Added `ActiveLearningSession` (`current_difficulty`, `independent_passes`, `assisted_passes`) and `ActiveExerciseAttempt` (`interactive_question`, `code_tracing`, `modified_problem`, `independent_exercise`, `hints_used`, `attempts_count`, `is_correct`, `is_independent`, `reasoning_score`).
  - `Backend/ai_engine/active_learning.py` — Implemented `start_or_continue_session()` (non-repeating exercise rotation aligned to diagnosed weaknesses & difficulty) and atomic `submit_exercise_answer()` (distinguishes independent vs assisted success, updates `LearnerModeProfile` with `verified_assessment` vs `interaction`, and adapts difficulty).
  - `Backend/ai_engine/serializers.py`, `views.py`, `urls.py` — Added `POST /api/ai/active-learning/start/` (`ActiveLearningStartView`) and `POST /api/ai/active-learning/submit/` (`ActiveLearningSubmitView`).
  - `Backend/ai_engine/tests.py` — Added 2 `ActiveLearningEngineTests` covering independent vs assisted distinction, non-repeating exercise rotation, difficulty progression, ownership (`404`), and empty answer rejection (`400`).
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (19/19 passed).
- **Next Steps:** Await user approval before implementing the Learning Evaluation Engine.

### [2026-12-31 16:02] `feat`: MILO Teaching Strategy Engine
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/strategy.py` — Added `select_teaching_strategy()` supporting `progressive_hint` (escalating `hint_level` 1→3), `socratic_question`, `concept_explanation`, `debugging_guidance`, `algorithm_walkthrough`, `counterexample`, and `complexity_analysis`, adapting `explanation_depth` (`foundational`/`intermediate`/`advanced`) and `max_tokens` (450–750) from `LearnerModeProfile`, `ProblemDiagnosis`, and turn history without extra LLM calls.
  - `Backend/ai_engine/context.py` & `services.py` — Wired `diagnose_learner_struggle(use_llm=False, update_profile=False)` + `select_teaching_strategy()` into `call_ai_structured()`, injecting `strategy_directive` into system context and bounding `max_tokens`.
  - `Backend/ai_engine/views.py` & `urls.py` — Added `POST /api/ai/strategy/` (`StrategyView`) returning structured teaching decisions.
  - `Backend/ai_engine/tests.py` — Added 3 `TeachingStrategyEngineTests` covering weakness/mode strategy mapping, progressive hint escalation & depth adaptation, prompt injection, and `/api/ai/strategy/` contract.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (17/17 passed).
- **Next Steps:** Await user approval before implementing Active Learning or Learning Evaluation components.

### [2026-12-31 15:59] `feat`: MILO Problem Diagnosis Engine
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/diagnosis.py` — Added `diagnose_learner_struggle()`, `_heuristic_diagnose()`, `_validate_llm_diagnosis()`, and `_check_recurring_misconception()` classifying struggles into `conceptual`, `pattern_recognition`, `algorithmic`, `implementation`, `edge_case`, `complexity`, or `insufficient_evidence` across all 5 MILO modes, separating symptoms from root causes, caching repeatable diagnoses (300s), and gating `LearnerModeProfile` updates on `sufficient_evidence` + `confidence >= 0.55`.
  - `Backend/ai_engine/serializers.py`, `views.py`, `urls.py` — Added `DiagnoseRequestSerializer` and `POST /api/ai/diagnose/` (`DiagnoseView`).
  - `Backend/ai_engine/tests.py` — Added 3 `ProblemDiagnosisEngineTests` covering insufficient-evidence gating, root-cause/symptom & mode-isolated recurring misconception detection, LLM schema fallback, and 300s caching.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (14/14 passed).
- **Next Steps:** Await user approval before implementing Teaching Strategy or Active Learning components.

### [2026-12-31 15:56] `feat`: MILO Learner Understanding Engine (5 mode-isolated profiles)
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/models.py` & `migrations/0003_learnermodeprofile_learnerobservation_and_more.py` — Added `LearnerModeProfile` (`unique_together = ['user', 'mode']` for `tutor`, `debug`, `analysis`, `coach`, `mock_interview`) and immutable `LearnerObservation` history log (`idempotency_key` unique, `evidence_type` separating `verified_submission`/`verified_assessment` from `interaction` and `ai_inferred`).
  - `Backend/ai_engine/learner.py` — Added `resolve_mode()`, `get_or_create_mode_profile()`, atomic/idempotent `record_learner_observation()`, and `get_mode_context_summary()`.
  - `Backend/ai_engine/context.py` — Integrated mode-isolated `get_mode_context_summary(user, request_type)` into `_format_learner_summary()`.
  - `Backend/ai_engine/views.py` & `urls.py` — Wired interaction observations into `_BaseAIView.post` and added owner-scoped `GET /api/ai/learner-profiles/` and `GET /api/ai/learner-profiles/<mode>/`.
  - `Backend/dsa/views.py` — Wired `SubmitView.post` to record `verified_submission` observations into `tutor` (accepted) or `debug` (wrong/error).
  - `Backend/ai_engine/tests.py` — Added 3 `LearnerUnderstandingEngineTests` covering 5-profile independence, mode-isolated context, verified vs AI-inferred confidence, idempotency, history preservation, and API ownership.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine dsa -v 2` (15/15 passed).
- **Next Steps:** Await user approval before implementing diagnosis, teaching strategy, or evaluation components.

### [2026-12-31 15:48] `fix`: update CI Python version to 3.12 for Django 6.0.1
- **Branch:** `ninja`
- **Files Changed:**
  - `.github/workflows/ci.yml` — Updated `python-version` from `'3.11'` to `'3.12'` (`Django==6.0.1` requires `Python >=3.12`).
- **Verification:** Confirmed `Django==6.0.1` metadata `Requires-Python: >=3.12`.

### [2026-12-31 15:36] `test`: Phase 11 failure-scenario, E2E journey & production-readiness validation
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/users/tests.py` — Added DB/Redis outage simulation tests (`/api/ready/` -> 503, `/api/health/` -> degraded) and full JWT auth/logout/blacklist lifecycle test.
  - `Backend/dsa/tests.py` — Added E2E journey test (`SubmitView` wrong+accepted -> `TopicMastery` -> `AdaptiveRecommendationsView` excluding solved problem).
  - `Backend/ai_engine/tests.py` — Added 503 + `AIRequest(status='error')` persistence test on provider failure.
- **Verification:**
  - `manage.py check` — 0 issues.
  - `manage.py test users dsa ai_engine analytics challenges friends community chat -v 2` — **33/33 passed** (`42.780s`).
  - `Backend/ai_engine/evals/evaluator.py` — **8/8 passed** (`pass_rate: 1.0`).
  - `frontend` `npm run build` — **Passed** (`110 modules`, `3.16s`).
- **Next Steps:** All Phases 1–11 complete on `ninja`; review remaining unresolved risks (e.g. `dsa/runner.py` container sandboxing) before merging to `main`.

### [2026-12-31 15:32] `ops`: Phase 10 deployment, Gunicorn, CI/CD, readiness & runbook
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/gunicorn.conf.py` — Added Gunicorn config (`gthread`, `WEB_CONCURRENCY=2`, `GUNICORN_THREADS=4`, `timeout=60`, `max_requests=1000` + jitter).
  - `Backend/build.sh` — Added `python manage.py collectstatic --noinput` before `migrate --noinput`.
  - `Backend/core/settings.py` & `.env.example` — Added `ENVIRONMENT` (`development`/`staging`/`production`) gating default `DEBUG` (`False` outside development), and documented all production/staging env vars.
  - `Backend/core/urls.py` — Enhanced `/api/health/` with `db_ok` + `environment` and added `/api/ready/` returning `200`/`503` based on DB connectivity.
  - `.github/workflows/ci.yml` — Added GitHub Actions CI running backend `manage.py check` + `manage.py test` and frontend `npm ci` + `npm run build`.
  - `DEPLOYMENT.md` — Documented environments, build/start commands, safe migration & rollback procedures, and PostgreSQL backup/restore verification.
  - `Backend/users/tests.py` — Added `test_health_and_readiness_endpoints`.
- **Verification:** `manage.py check` (0 issues) and `manage.py test users -v 2` (4/4 passed).
- **Next Steps:** Await user approval before starting Phase 11.

### [2026-12-31 15:29] `feat`: Phase 9 durable BackgroundJob lifecycle, retries, crash recovery & job status API
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/analytics/models.py` & `migrations/0008_backgroundjob.py` — Added `BackgroundJob` (`pending`/`running`/`completed`/`failed`, `idempotency_key`, `attempts`, `max_attempts`, `locked_until`, `last_error`, `result`) with indexes `ana_job_status_lock_idx` and `ana_job_user_created_idx`.
  - `Backend/analytics/jobs.py` — Implemented `enqueue_job()`, bounded `ThreadPoolExecutor(max_workers=2)`, atomic `execute_job()` with controlled retries, and `recover_stale_jobs()` for crashed workers.
  - `Backend/analytics/management/commands/run_jobs.py` — Added `python manage.py run_jobs` worker/cron command.
  - `Backend/analytics/views.py`, `urls.py`, `sync_tasks.py` — Replaced raw `threading.Thread` spawning in `SyncPlatformsView` (1-min per-user idempotency bucket) and `trigger_daily_sync_background()` (`daily_sync:<date>`) with `enqueue_job()`; added `GET /api/analytics/jobs/<pk>/` (`JobStatusView`, owner-scoped).
  - `Backend/analytics/tests.py` — Added 4 `BackgroundJobTests` covering idempotency, transient retries, permanent failure, stale lock recovery, and ownership.
- **Verification:** `manage.py check` (0 issues) and `manage.py test analytics -v 2` (9/9 passed).
- **Next Steps:** Await user approval before starting Phase 10.

### [2026-12-31 15:25] `feat`: Phase 8 adaptive learning, TopicMastery, spaced repetition & MILO integration
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/analytics/models.py` & `migrations/0007_topicmastery_and_more.py` — Added `TopicMastery` model (`solved_count`, `attempt_count`, `failed_count`, `recent_fail_streak`, `mastery_score`, `recommended_difficulty`, `interval_days`, `next_review_at`) with indexes `ana_tm_user_review_idx` and `ana_tm_user_mastery_idx`.
  - `Backend/analytics/adaptive.py` — Added rule-based mastery scoring (`compute_mastery_score`), difficulty adjustment (`recommend_difficulty`), SM-2-inspired spaced repetition (`next_interval_days`), atomic `update_topic_mastery_on_submission()`, `sync_topic_mastery_from_platforms()`, and `build_adaptive_recommendations()` (prioritizing due revisions, persistent gaps, and developing topics while excluding solved problems).
  - `Backend/dsa/views.py` — Wired `SubmitView.post` to update `TopicMastery` atomically per problem tag.
  - `Backend/analytics/views.py` & `urls.py` — Added `GET /api/analytics/recommendations/` (`AdaptiveRecommendationsView`).
  - `Backend/ai_engine/context.py` — Enriched `_format_learner_summary()` with the user's top 2 weak/due `TopicMastery` focus topics for MILO.
  - `Backend/analytics/tests.py` — Added 3 adaptive learning scenario & integration tests.
- **Verification:** `manage.py test analytics dsa ai_engine -v 2` (15/15 passed).
- **Next Steps:** Await user approval before starting Phase 9.

### [2026-12-31 15:22] `feat`: Phase 7 MILO tutoring quality, guardrails, context & eval suite
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/prompts.py` — Bumped `PROMPT_VERSION = 'v2'`; standardized `hint`, `explain`, `debug` (explicit error classification: Syntax, Runtime, Logical/Edge-Case, Algorithmic Complexity), `coach`, and `mock_interview` prompts; enriched `get_system_prompt()` with problem `constraints`, `examples`, and `learner_summary`.
  - `Backend/ai_engine/guardrails.py` — Added `validate_tutoring_response()` to reject empty responses and programmatically redact full-code solution leaks in `hint` and `mock_interview` modes.
  - `Backend/ai_engine/context.py`, `serializers.py`, `services.py`, `views.py` — Added learner rating/level summary and optional `code`, `language`, `error_output` context fields; wired `validate_tutoring_response()` into `call_ai_structured()`.
  - `Backend/ai_engine/evals/dataset.json` & `evaluator.py` — Added separate 8-case offline AI evaluation dataset and rubric evaluator.
  - `Backend/ai_engine/tests.py` — Added 3 Phase 7 regression tests (total 7 tests in `ai_engine`).
- **Verification:** `manage.py test ai_engine -v 2` (7/7 passed) and `evaluator.py` offline eval (8/8 passed, `pass_rate: 1.0`).
- **Next Steps:** Await user approval before starting Phase 8.

### [2026-12-31 15:18] `feat`: Phase 6 AI engine provider abstraction, context assembly & telemetry
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/ai_engine/providers.py` — Added `AIResult`, `BaseAIProvider`, `GeminiProvider`, `GroqProvider`, `OpenAIProvider`, and `execute_with_fallback()` with `20s` timeouts and structured `ai_engine` logging.
  - `Backend/ai_engine/context.py` — Added `build_messages()` for user-isolated, problem-scoped multi-turn history assembly bounded by `max_history_turns=4` and `max_context_chars=6000`.
  - `Backend/ai_engine/prompts.py` — Added `PROMPT_VERSION = 'v1'`.
  - `Backend/ai_engine/models.py` & `migrations/0002_*` — Added `provider`, `model_name`, `prompt_tokens`, `completion_tokens`, `latency_ms`, `status` to `AIRequest`, plus `ai_req_user_created_idx`.
  - `Backend/ai_engine/services.py` & `views.py` — Added `call_ai_structured()` (with 300s cache for stateless `explain` queries), `_validate_plan_payload()` for `generate_plan()`, and persisted telemetry on `AIRequest` (including `error` status on 503).
  - `Backend/core/settings.py` — Added `ai_engine` logger (`INFO`).
  - `Backend/ai_engine/tests.py` — Added 4 unit/integration tests covering provider fallback/exhaustion, user-isolated context assembly, `generate_plan` schema fallback, and telemetry persistence.
- **Verification:** `manage.py check` (0 issues) and `manage.py test ai_engine -v 2` (4/4 passed).
- **Next Steps:** Await user approval before starting Phase 7.

### [2026-12-31 15:14] `feat`: Phase 5 API resilience, ArenaIDE autosave & AsyncState component
- **Branch:** `ninja`
- **Files Changed:**
  - `frontend/src/utils/api.js` — Added 20s `AbortController` timeout (`_buildAbortSignal`), caller `options.signal` cancellation forwarding, 1-retry with 400ms backoff for idempotent `GET` on `502/503/504`/network errors, normalized timeout/network error objects, and `options.invalidatePrefixes` for scoped mutation cache invalidation.
  - `frontend/src/components/IDE/ArenaIDE.jsx` — Added debounced (`400ms`) `localStorage` draft autosave and automatic recovery keyed by `algomind_ide_draft_v1:<uid>:<questionKey>:<language>`.
  - `frontend/src/components/common/AsyncState.jsx` — Added reusable accessible (`role="status"`, `role="alert"`) Loading / Error / Empty state UI component.
- **Verification:** `npm run build` (`vite build`) passed (`110 modules transformed`, `built in 3.66s`).
- **Next Steps:** Await user approval before starting Phase 6.

### [2026-12-31 15:10] `perf`: Phase 4 frontend performance, code splitting & cache efficiency
- **Branch:** `ninja`
- **Files Changed:**
  - `frontend/src/pages/PlanView/PlanViewPage.jsx` & `frontend/vite.config.js` — Replaced static import of 17,936-line `curriculumCatalogData.js` with lazy dynamic `import()` (`loadCurriculumCatalog()`) + `curriculum-catalog` manual chunk; `PlanViewPage` chunk shrank from `638.82 kB` (`94.98 kB` gzip) to `122.64 kB` (`38.38 kB` gzip) (-80.8%).
  - `frontend/src/context/AuthContext.jsx` — Extracted `_normalizeProfile()`, throttled mount `/analytics/sync/` to a 5-min `sessionStorage` cooldown, and passed `{ skipClearCache: true }` so page refreshes no longer wipe the two-tier GET cache.
  - `frontend/src/utils/api.js` — Added 401 token refresh + single retry to `requestForm()`.
  - `frontend/src/app/App.jsx` & `frontend/src/components/common/ErrorBoundary.jsx` — Added top-level `ErrorBoundary` around `<Suspense>` and gated route prefetching behind `hasAccess` (stopping 9-route prefetch on the public login page).
  - `frontend/src/components/Header.jsx` — Cleared banner rotation `setTimeout` on unmount/re-effect.
  - `frontend/index.html` — Added `preconnect` hints for `fonts.googleapis.com` and `fonts.gstatic.com`.
- **Verification:** `npm run build` (`vite build`) succeeded (`110 modules transformed`, `built in 15.24s`).
- **Next Steps:** Await user approval before starting Phase 5.

### [2026-12-31 15:04] `perf`: Phase 3 backend & database performance optimization
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/challenges/serializers.py` & `Backend/challenges/models.py` — Eliminated N+1 queries in `PartySerializer` (`get_members`, `get_member_count`), `PartyMemberSerializer` (`get_total_questions`), and `PartyMember.completed_count` by iterating prefetched `.all()` relations instead of issuing `.filter()` / `.count()` per member.
  - `Backend/users/views.py` — Avoided redundant `COUNT(*)` in `LeaderboardView` when `len(top_users) < limit`; throttled `ProfileView.get_object()` `last_active` writes to >=60s intervals and restricted `recalculate_rating()` on `GET` to new-day transitions.
  - `Backend/dsa/views.py` — Added 300s cache on `TagListView` (`dsa_tags_list_v1`).
  - `Backend/analytics/views.py` — Invalidated `analytics_dash:<uid>`, `analytics_weak:<uid>`, and `leaderboard_base:{50,200}` caches on `VerifySolvedView` rating updates.
  - `Backend/users/models.py`, `Backend/dsa/models.py`, `Backend/challenges/models.py`, `Backend/analytics/models.py` — Added composite/ordering indexes (`users_user_rating_desc_idx`, `users_user_last_active_idx`, `dsa_sub_user_prob_status_idx`, `dsa_sub_user_created_idx`, `chal_party_status_ends_idx`, `chal_member_party_spec_idx`, `chal_member_party_fin_idx`, `ana_vp_user_isplan_idx`) + corresponding migrations (`users/0010`, `dsa/0002`, `challenges/0005`, `analytics/0006`).
  - `Backend/core/middleware.py` & `Backend/core/settings.py` — Added `QueryMonitoringMiddleware` (`SLOW_REQUEST_MS=500`, `HIGH_QUERY_COUNT=25`) and `core.perf` logger.
  - `Backend/challenges/tests.py` & `Backend/dsa/tests.py` — Added `assertNumQueries(8)` N+1 regression test for `PartyDetailView` and `assertNumQueries(0)` cache-hit test for `TagListView`.
- **Verification:** `manage.py check` (0 issues) and `manage.py test challenges dsa analytics users -v 2` (14/14 passed).
- **Next Steps:** Await user approval before starting Phase 4.

### [2026-12-31 14:58] `feat`: Phase 2 backend correctness, transactions, logging & tests
- **Branch:** `ninja`
- **Files Changed:**
  - `Backend/core/exceptions.py` — Added `custom_exception_handler` for consistent `detail` error payloads and safe 500 masking with `logger.exception`.
  - `Backend/core/settings.py` — Registered `EXCEPTION_HANDLER` and added structured `LOGGING` config.
  - `Backend/users/models.py` — Replaced silent `except Exception: pass` in `User.recalculate_rating()` with `logger.warning`.
  - `Backend/dsa/views.py` — Wrapped `SubmitView.post` in `transaction.atomic()` and added deterministic `order_by` on `ProblemListView`, `SubmissionListView`, and `ProblemSubmissionsView`.
  - `Backend/challenges/views.py` — Removed unreachable code in `ReportActiveQuestionView.post`; added `transaction.atomic()` + `select_for_update()` to `JoinPartyView`, `PartyDetailView` expiry, `CheckCompletionView`, `VersusSubmitView`, `VersusHintFoulView` (plus `hint_index`/`penalty_seconds` validation and active status check), and `VersusGiveUpView` (now marks party `finished`); switched `_assign_ranks` to `bulk_update`.
  - `Backend/analytics/views.py` — Made `VerifySolvedView.post` atomic and idempotent using `transaction.atomic()` + `get_or_create`.
  - `Backend/friends/views.py` — Wrapped `SendFriendRequestView` auto-accept and `AcceptFriendRequestView` in `transaction.atomic()` with `select_for_update()`.
  - `Backend/chat/views.py` — Added 2000-char limit, atomic message+notification creation, and fixed notification deduplication to use `related_id=request.user.id` instead of 2-letter initials.
  - `Backend/community/views.py` — Added 2000-char limit on `PostCommentListCreateView.post`.
  - `Backend/challenges/tests.py`, `Backend/dsa/tests.py`, `Backend/analytics/tests.py`, `Backend/users/tests.py` — Added 12 unit/integration tests.
- **Verification:** `manage.py check` (0 issues) and `manage.py test challenges dsa analytics users -v 2` (12/12 passed).
- **Next Steps:** Await user approval before starting Phase 3.

### [2026-12-31 14:55] `audit`: Phase 1 comprehensive engineering audit (read-only baseline)
- **Branch:** `ninja`
- **Files Changed:**
  - `ai_handoff.md` — Recorded Phase 1 engineering audit findings and baseline.
- **Details:**
  - **Architecture:** Inspected Django 6.0 + DRF (`Backend/`), React 18 + Vite 5 (`frontend/`), and Chrome MV3 extension (`AlgoMind-Extension/` v1.3.2).
  - **Confirmed Critical/High Findings:**
    - `Backend/dsa/runner.py` executes user code in-place via `subprocess` with regex blocklists (`_PYTHON_BLOCKED`, `_CPP_BLOCKED`, `_JAVA_BLOCKED`, `_JS_BLOCKED`), contradicting `README.md` (Judge0/Wandbox) and leaving unused Judge0 helpers in `Backend/dsa/views.py`.
    - Zero automated tests (`Backend/challenges/tests.py` is 3 lines; `Backend/test_email.py` is a manual script) and zero `ErrorBoundary` components in `frontend/src/`.
    - Zero `transaction.atomic` usage across `Backend/` despite multi-step mutations (`SubmitView`, `_assign_ranks`, `sync_single_profile`).
    - `AuthContext.jsx` fires `POST /api/analytics/sync/` on every authenticated mount, and `api.post()` calls `clearApiCache()` globally unless `skipClearCache: true` is passed—wiping the two-tier GET cache on every mount/mutation.
    - `requestForm()` in `frontend/src/utils/api.js` lacks 401 token refresh/retry.
    - No `LOGGING` configuration in `Backend/core/settings.py` and no APM/error monitoring.
  - **Technical Debt:** Large frontend monoliths (`curriculumCatalogData.js` 17,936 lines, `PlanViewPage.jsx` 2,481 lines, `ChallengesPage.jsx` 2,419 lines, `Dashboard.jsx` 1,811 lines), duplicated `streak > 100` client-side override in `AuthContext.jsx`, synchronous LeetCode/Codeforces HTTP calls (12–15s timeout) in `challenges/views.py`, and daemon-thread background sync (`analytics/sync_tasks.py`).
- **Verification:** Read-only inspection across `Backend/`, `frontend/`, and `AlgoMind-Extension/`. Local `frontend/node_modules` and `Backend/venv` are not installed, so `vite build` bundle sizes could not be measured locally.
- **Next Steps:** Await user approval before starting Phase 2.

### [2026-12-31 14:46] `sync`: fast-forward `ninja` with `origin/main` (`7be6842..73c799b`)
- **Branch:** `ninja`
- **Files Changed:** 54 files fast-forwarded from `origin/main`, including:
  - `Backend/ai_engine/speech.py` & `Backend/ai_engine/voice/*` — Added voice STT/TTS engine, accent normalizer, glossary, and catalog.
  - `frontend/public/data/arena-index.json` & `arena-details/0..15.json` — Added split Arena question index/details JSON data.
  - `frontend/src/components/plan/MiloTutorPeek.jsx`, `TeachingMentorPanel.jsx`, `PlanViewPage.jsx` — Updated MILO tutor/mentor UI and assets (`milo-prof-idle.png`, `milo-prof-teaching.webp`).
  - `frontend/src/data/pageMap.json`, `ArenaPage.jsx`, `ArenaIDE.jsx`, `SettingsPage.jsx`, `Dashboard.jsx`, `PrivacyPage.jsx`, `App.jsx` — Updated Arena, Settings, Dashboard, and routing.
  - `AlgoMind-Extension/` (`background.js`, `content/algomind.js`, `content/platforms.js`, `manifest.json`, `popup/popup.html`) & `AlgoMind-Extension.zip` — Updated Fair Play extension.
- **Verification:** `git pull origin main` exited with code 0 (fast-forward `7be6842..73c799b`).

### [2026-12-31 14:35] `chore`: initialize `ninja` branch and create `ai_handoff.md`
- **Branch:** `ninja` (branched from `main`)
- **Files Changed:**
  - `ai_handoff.md` — Created project workflow overview and commit-style handoff log.
- **Details:**
  - Created and checked out branch `ninja` from `main`.
  - Reviewed `README.md`, `Backend/core/urls.py`, `frontend/src/app/App.jsx`, and `AlgoMind-Extension/manifest.json` to document the full-stack architecture and user flows.
  - Established `ai_handoff.md` as the persistent change-tracking log for all future code changes and AI agent handoffs.
- **Verification:** Verified `git branch -a` shows `* ninja` checked out cleanly.
- **Next Steps:** Ready to implement features or fixes on `ninja` and log each change here.

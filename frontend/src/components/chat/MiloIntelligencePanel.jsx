import { useEffect, useState } from 'react';
import api from '../../utils/api.js';
import AsyncState from '../common/AsyncState.jsx';

const MODES = [
  { key: 'tutor', label: 'Tutor' },
  { key: 'debug', label: 'Debug' },
  { key: 'analysis', label: 'Analysis' },
  { key: 'coach', label: 'Coach' },
  { key: 'mock_interview', label: 'Mock Interview' },
];

export default function MiloIntelligencePanel({ isDark }) {
  const [subTab, setSubTab] = useState('practice'); // 'practice' | 'evaluation' | 'diagnose'
  const [mode, setMode] = useState('tutor');

  // Evaluation & Profiles state
  const [evalData, setEvalData] = useState(null);
  const [myMisc, setMyMisc] = useState([]);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState('');

  // Deliberate Practice state
  const [practiceSession, setPracticeSession] = useState(null);
  const [practiceAnswer, setPracticeAnswer] = useState('');
  const [practiceHints, setPracticeHints] = useState(0);
  const [practiceResult, setPracticeResult] = useState(null);
  const [practiceHistory, setPracticeHistory] = useState(null);
  const [practiceBusy, setPracticeBusy] = useState(false);
  const [practiceError, setPracticeError] = useState('');

  // Diagnose, Patterns & Verify state
  const [codeInput, setCodeInput] = useState('');
  const [errorInput, setErrorInput] = useState('');
  const [statementInput, setStatementInput] = useState('');
  const [langInput, setLangInput] = useState('python');
  const [diagResult, setDiagResult] = useState(null);
  const [patternResult, setPatternResult] = useState(null);
  const [verifyResult, setVerifyResult] = useState(null);
  const [toolBusy, setToolBusy] = useState(false);
  const [toolError, setToolError] = useState('');

  // AlgoMind monochrome theme tokens
  const cardBg = isDark
    ? 'linear-gradient(145deg, #161619 0%, #121215 48%, #0E0E10 100%)'
    : 'linear-gradient(145deg, #FFFFFF 0%, #F8F8FA 52%, #F3F3F6 100%)';
  const surfLow = isDark ? '#18181B' : '#F4F4F6';
  const inputBg = isDark ? '#111113' : '#FFFFFF';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const btnBg = isDark ? '#F4F4F5' : '#09090B';
  const btnFg = isDark ? '#09090B' : '#FFFFFF';
  const okColor = isDark ? '#6BBF97' : '#2F855A';
  const warnColor = isDark ? '#D4A85E' : '#A16207';
  const errColor = isDark ? '#D97777' : '#B83232';

  const loadEvaluation = async () => {
    setEvalLoading(true);
    setEvalError('');
    try {
      const [ev, misc] = await Promise.all([
        api.get('/ai/evaluate/'),
        api.get('/ai/misconceptions/my/'),
      ]);
      setEvalData(ev);
      setMyMisc(misc?.misconceptions || []);
    } catch (err) {
      setEvalError(err?.detail || 'Failed to load MILO evaluation.');
    } finally {
      setEvalLoading(false);
    }
  };

  const loadPracticeHistory = async (targetMode = mode) => {
    try {
      const hist = await api.get(`/ai/practice/history/?mode=${targetMode}`, { noCache: true });
      setPracticeHistory(hist);
    } catch {}
  };

  useEffect(() => {
    if (subTab === 'evaluation') loadEvaluation();
    if (subTab === 'practice') loadPracticeHistory(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, mode]);

  const startPractice = async () => {
    setPracticeBusy(true);
    setPracticeError('');
    setPracticeResult(null);
    try {
      const data = await api.post('/ai/practice/start/', { mode, limit: 3 }, { skipClearCache: true });
      setPracticeSession(data);
      setPracticeAnswer('');
      setPracticeHints(0);
    } catch (err) {
      setPracticeError(err?.detail || 'Unable to start deliberate practice.');
    } finally {
      setPracticeBusy(false);
    }
  };

  const submitPractice = async (e) => {
    e.preventDefault();
    if (!practiceSession?.exercise?.attempt_id) return;
    setPracticeBusy(true);
    setPracticeError('');
    try {
      const res = await api.post(
        '/ai/practice/submit/',
        {
          attempt_id: practiceSession.exercise.attempt_id,
          answer: practiceAnswer,
          hints_used: practiceHints,
        },
        { invalidatePrefixes: ['/ai/evaluate/', '/ai/misconceptions/', '/analytics/recommendations/'] }
      );
      setPracticeResult(res);
      loadPracticeHistory(mode);
    } catch (err) {
      setPracticeError(err?.detail || 'Failed to submit exercise answer.');
    } finally {
      setPracticeBusy(false);
    }
  };

  const runDiagnose = async () => {
    setToolBusy(true);
    setToolError('');
    try {
      const res = await api.post('/ai/diagnose/', {
        mode,
        message: statementInput,
        code: codeInput,
        error_output: errorInput,
      });
      setDiagResult(res);
    } catch (err) {
      setToolError(err?.detail || 'Diagnosis failed.');
    } finally {
      setToolBusy(false);
    }
  };

  const runPatterns = async () => {
    setToolBusy(true);
    setToolError('');
    try {
      const res = await api.post('/ai/patterns/', {
        statement: statementInput,
        constraints: errorInput,
      });
      setPatternResult(res);
    } catch (err) {
      setToolError(err?.detail || 'Pattern analysis failed.');
    } finally {
      setToolBusy(false);
    }
  };

  const runVerifyCode = async () => {
    setToolBusy(true);
    setToolError('');
    try {
      const res = await api.post('/ai/verify-code/', {
        mode: mode === 'debug' ? 'debug' : 'tutor',
        code: codeInput,
        language: langInput,
        include_generated_edge_cases: true,
      });
      setVerifyResult(res);
    } catch (err) {
      setToolError(err?.detail || 'Code verification failed.');
    } finally {
      setToolBusy(false);
    }
  };

  return (
    <div
      className="w-full max-w-3xl mt-6 text-left rounded-2xl p-4 sm:p-6 space-y-4"
      style={{ background: cardBg, border: `1px solid ${border}` }}
    >
      {/* Sub-navigation & Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b" style={{ borderColor: border }}>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'practice', label: 'Practice' },
            { id: 'evaluation', label: 'Evaluation' },
            { id: 'diagnose', label: 'Diagnose & Patterns' },
          ].map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors"
                style={{
                  background: active ? btnBg : surfLow,
                  color: active ? btnFg : textSec,
                  border: `1px solid ${active ? 'transparent' : border}`,
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <select
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          aria-label="MILO Mode"
          className="h-8 px-3 rounded-lg text-xs font-medium outline-none cursor-pointer"
          style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
        >
          {MODES.map((m) => (
            <option
              key={m.key}
              value={m.key}
              style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}
            >
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {/* ── Tab 1: Deliberate Practice ── */}
      {subTab === 'practice' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs" style={{ color: textSec }}>
              Targets active misconceptions and spaced-repetition topics in{' '}
              <span className="font-semibold" style={{ color: textPri }}>{mode.replace('_', ' ')}</span> mode.
            </p>
            <button
              type="button"
              onClick={startPractice}
              disabled={practiceBusy}
              className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
              style={{ background: btnBg, color: btnFg }}
            >
              {practiceBusy ? 'Loading...' : (practiceSession ? 'Next Exercise' : 'Start Practice')}
            </button>
          </div>

          {practiceError && (
            <p className="text-xs" style={{ color: errColor }}>{practiceError}</p>
          )}

          {practiceSession && (
            <form
              onSubmit={submitPractice}
              className="rounded-xl p-4 space-y-3"
              style={{ background: surfLow, border: `1px solid ${border}` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono" style={{ color: textSec }}>
                <span>{practiceSession.focus_reason}</span>
                <span>{practiceSession.exercise?.exercise_type} · {practiceSession.current_difficulty}</span>
              </div>
              <p className="text-[13px] font-medium leading-6" style={{ color: textPri }}>
                {practiceSession.exercise?.prompt}
              </p>
              <textarea
                rows={3}
                value={practiceAnswer}
                onChange={(e) => setPracticeAnswer(e.target.value)}
                placeholder="Explain your invariant, complexity, or trace output..."
                className="w-full rounded-lg p-3 text-xs outline-none resize-y"
                style={{ background: inputBg, color: textPri, border: `1px solid ${border}` }}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs" style={{ color: textSec }}>
                  Hints used
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={practiceHints}
                    onChange={(e) => setPracticeHints(Number(e.target.value) || 0)}
                    className="w-16 h-8 px-2 rounded-lg text-xs font-mono outline-none"
                    style={{ background: inputBg, color: textPri, border: `1px solid ${border}` }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={practiceBusy || !practiceAnswer.trim()}
                  className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  style={{ background: btnBg, color: btnFg }}
                >
                  Submit Answer
                </button>
              </div>

              {practiceResult && (
                <div
                  className="rounded-lg p-3 text-xs space-y-1"
                  style={{ background: inputBg, border: `1px solid ${border}` }}
                >
                  <p className="font-semibold" style={{ color: practiceResult.is_correct ? okColor : errColor }}>
                    {practiceResult.is_correct
                      ? (practiceResult.is_independent ? 'Independent Pass' : 'Assisted Pass')
                      : 'Needs Review'} · {Math.round((practiceResult.reasoning_score || 0) * 100)}%
                  </p>
                  <p style={{ color: textSec }}>{practiceResult.feedback}</p>
                </div>
              )}
            </form>
          )}

          {practiceHistory && practiceHistory.recent_attempts?.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: textSec }}>
                Recent Attempts
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {practiceHistory.recent_attempts.slice(0, 4).map((a) => (
                  <div
                    key={a.id}
                    className="px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2"
                    style={{ background: surfLow, border: `1px solid ${border}` }}
                  >
                    <span className="truncate" style={{ color: textPri }}>{a.exercise_type} ({a.difficulty})</span>
                    <span className="font-mono text-[11px] shrink-0" style={{ color: a.is_independent ? okColor : textSec }}>
                      {a.is_correct == null ? 'open' : a.is_independent ? 'indep' : a.is_correct ? 'assisted' : 'failed'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Tab 2: Evaluation & Misconceptions ── */}
      {subTab === 'evaluation' && (
        <AsyncState loading={evalLoading} error={evalError} onRetry={loadEvaluation} loadingText="Evaluating MILO modes...">
          {evalData && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(evalData.modes || []).map((m) => (
                  <div
                    key={m.mode}
                    className="rounded-xl p-4 space-y-1"
                    style={{ background: surfLow, border: `1px solid ${border}` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold capitalize" style={{ color: textPri }}>
                        {m.mode.replace('_', ' ')}
                      </span>
                      <span className="text-[11px] font-mono" style={{ color: textSec }}>{m.trend}</span>
                    </div>
                    <p className="text-base font-bold font-mono" style={{ color: textPri }}>
                      {Math.round((m.evaluation_score || 0) * 100)}%
                    </p>
                    <p className="text-[11px]" style={{ color: textSec }}>
                      Indep: {Math.round((m.independent_pass_rate || 0) * 100)}% · Attempts: {m.total_evaluated_attempts}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-[0.06em]" style={{ color: textSec }}>
                  Tracked Misconceptions
                </p>
                {myMisc.length === 0 ? (
                  <p className="text-xs" style={{ color: textSec }}>No active misconceptions recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {myMisc.map((item) => (
                      <div
                        key={`${item.mode}-${item.slug}`}
                        className="px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2"
                        style={{ background: surfLow, border: `1px solid ${border}` }}
                      >
                        <span className="truncate" style={{ color: textPri }}>
                          <span className="font-mono text-[11px] mr-1.5" style={{ color: textSec }}>[{item.mode}]</span>
                          {item.title}
                        </span>
                        <span
                          className="font-mono text-[11px] capitalize shrink-0"
                          style={{ color: item.status === 'resolved' ? okColor : warnColor }}
                        >
                          {item.status} ({item.follow_up_passes}/2)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </AsyncState>
      )}

      {/* ── Tab 3: Diagnose / Patterns / Verify Code ── */}
      {subTab === 'diagnose' && (
        <div className="space-y-3">
          <input
            type="text"
            value={statementInput}
            onChange={(e) => setStatementInput(e.target.value)}
            placeholder="Problem statement or question..."
            className="w-full h-9 rounded-lg px-3 text-xs outline-none"
            style={{ background: inputBg, color: textPri, border: `1px solid ${border}` }}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <textarea
              rows={4}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Paste your code snippet..."
              className="w-full rounded-lg p-3 text-xs font-mono outline-none resize-y"
              style={{ background: inputBg, color: textPri, border: `1px solid ${border}` }}
            />
            <div className="space-y-2">
              <textarea
                rows={2}
                value={errorInput}
                onChange={(e) => setErrorInput(e.target.value)}
                placeholder="Error trace or constraints..."
                className="w-full rounded-lg p-3 text-xs font-mono outline-none resize-y"
                style={{ background: inputBg, color: textPri, border: `1px solid ${border}` }}
              />
              <select
                value={langInput}
                onChange={(e) => setLangInput(e.target.value)}
                className="w-full h-8 rounded-lg px-3 text-xs outline-none cursor-pointer"
                style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
              >
                <option value="python" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>Python</option>
                <option value="cpp" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>C++</option>
                <option value="java" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>Java</option>
                <option value="javascript" style={{ background: isDark ? '#18181B' : '#FFFFFF', color: textPri }}>JavaScript</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={runDiagnose}
              disabled={toolBusy}
              className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-semibold disabled:opacity-50 cursor-pointer"
              style={{ background: btnBg, color: btnFg }}
            >
              Diagnose Struggle
            </button>
            <button
              type="button"
              onClick={runPatterns}
              disabled={toolBusy}
              className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium disabled:opacity-50 cursor-pointer"
              style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
            >
              Identify Patterns
            </button>
            <button
              type="button"
              onClick={runVerifyCode}
              disabled={toolBusy || !codeInput.trim()}
              className="plan-btn-flow h-8 px-3 rounded-lg text-xs font-medium disabled:opacity-50 cursor-pointer"
              style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
            >
              Verify Code
            </button>
          </div>

          {toolError && <p className="text-xs" style={{ color: errColor }}>{toolError}</p>}

          {diagResult && (
            <div className="rounded-xl p-4 text-xs space-y-1" style={{ background: surfLow, border: `1px solid ${border}` }}>
              <p className="font-semibold" style={{ color: textPri }}>
                Diagnosis: {diagResult.category} ({diagResult.epistemic_status}, conf {diagResult.confidence})
              </p>
              <p style={{ color: textSec }}>Root cause: {diagResult.root_cause}</p>
              <p style={{ color: textSec }}>Next step: {diagResult.recommended_next_step}</p>
            </div>
          )}

          {patternResult && (
            <div className="rounded-xl p-4 text-xs space-y-1" style={{ background: surfLow, border: `1px solid ${border}` }}>
              <p className="font-semibold" style={{ color: textPri }}>
                Primary Pattern: {patternResult.primary_pattern}
              </p>
              <p style={{ color: textSec }}>
                Missing prerequisites: {patternResult.missing_prerequisites?.length ? patternResult.missing_prerequisites.join(', ') : 'None'}
              </p>
            </div>
          )}

          {verifyResult && (
            <div className="rounded-xl p-4 text-xs space-y-1" style={{ background: surfLow, border: `1px solid ${border}` }}>
              <p className="font-semibold" style={{ color: verifyResult.overall_passed ? okColor : errColor }}>
                Result: {verifyResult.failure_category} ({verifyResult.passed_official}/{verifyResult.total_official} official)
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

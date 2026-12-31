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

  const cardBg = isDark ? '#141416' : '#FFFFFF';
  const surfLow = isDark ? '#1B1B1F' : '#F4F4F6';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#FAFAFA' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';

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
    <div className="w-full max-w-3xl mt-6 text-left rounded-2xl p-4 sm:p-5 space-y-4" style={{ background: cardBg, border: `1px solid ${border}` }}>
      {/* Sub-navigation & Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {[
            { id: 'practice', label: 'Deliberate Practice' },
            { id: 'evaluation', label: 'Evaluation & Misconceptions' },
            { id: 'diagnose', label: 'Diagnose / Patterns / Verify' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              style={{
                background: subTab === t.id ? 'rgba(139, 92, 246, 0.18)' : surfLow,
                color: subTab === t.id ? (isDark ? '#C4B5FD' : '#6D28D9') : textSec,
                border: `1px solid ${subTab === t.id ? 'rgba(139, 92, 246, 0.35)' : border}`,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          aria-label="MILO Mode"
          className="px-2.5 py-1.5 rounded-lg text-xs font-medium outline-none cursor-pointer"
          style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
        >
          {MODES.map((m) => (
            <option key={m.key} value={m.key}>{m.label} Mode</option>
          ))}
        </select>
      </div>

      {/* ── Tab 1: Deliberate Practice ── */}
      {subTab === 'practice' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs" style={{ color: textSec }}>
              Targets active misconceptions and spaced-repetition due topics in <strong style={{ color: textPri }}>{mode}</strong> mode.
            </p>
            <button
              type="button"
              onClick={startPractice}
              disabled={practiceBusy}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 cursor-pointer shrink-0"
            >
              {practiceBusy ? 'Loading...' : (practiceSession ? 'Next Exercise' : 'Start Practice')}
            </button>
          </div>

          {practiceError && (
            <p className="text-xs text-red-500">{practiceError}</p>
          )}

          {practiceSession && (
            <form onSubmit={submitPractice} className="rounded-xl p-4 space-y-3" style={{ background: surfLow, border: `1px solid ${border}` }}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono" style={{ color: textSec }}>
                <span>Reason: {practiceSession.focus_reason}</span>
                <span>{practiceSession.exercise?.exercise_type} · {practiceSession.current_difficulty}</span>
              </div>
              <p className="text-sm font-medium leading-relaxed" style={{ color: textPri }}>
                {practiceSession.exercise?.prompt}
              </p>
              <textarea
                rows={3}
                value={practiceAnswer}
                onChange={(e) => setPracticeAnswer(e.target.value)}
                placeholder="Explain your invariant, complexity, or trace output..."
                className="w-full rounded-lg p-2.5 text-xs outline-none resize-y"
                style={{ background: cardBg, color: textPri, border: `1px solid ${border}` }}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs" style={{ color: textSec }}>
                  Hints used:
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={practiceHints}
                    onChange={(e) => setPracticeHints(Number(e.target.value) || 0)}
                    className="w-14 px-2 py-1 rounded text-xs"
                    style={{ background: cardBg, color: textPri, border: `1px solid ${border}` }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={practiceBusy || !practiceAnswer.trim()}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50 cursor-pointer"
                >
                  Submit Answer
                </button>
              </div>

              {practiceResult && (
                <div className="rounded-lg p-3 text-xs space-y-1" style={{ background: cardBg, border: `1px solid ${border}` }}>
                  <p className="font-semibold" style={{ color: practiceResult.is_correct ? '#10B981' : '#EF4444' }}>
                    {practiceResult.is_correct
                      ? (practiceResult.is_independent ? 'Independent Pass' : 'Assisted Pass')
                      : 'Needs Review'} · Reasoning {Math.round((practiceResult.reasoning_score || 0) * 100)}%
                  </p>
                  <p style={{ color: textSec }}>{practiceResult.feedback}</p>
                </div>
              )}
            </form>
          )}

          {practiceHistory && (practiceHistory.recent_attempts?.length > 0) && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: textSec }}>
                Recent {mode} Attempts ({practiceHistory.recent_attempts.length})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {practiceHistory.recent_attempts.slice(0, 4).map((a) => (
                  <div key={a.id} className="px-3 py-2 rounded-lg text-xs flex items-center justify-between" style={{ background: surfLow, border: `1px solid ${border}` }}>
                    <span className="truncate" style={{ color: textPri }}>{a.exercise_type} ({a.difficulty})</span>
                    <span className="font-mono text-[11px]" style={{ color: a.is_independent ? '#10B981' : textSec }}>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {(evalData.modes || []).map((m) => (
                  <div key={m.mode} className="rounded-xl p-3 space-y-1" style={{ background: surfLow, border: `1px solid ${border}` }}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold capitalize" style={{ color: textPri }}>{m.mode.replace('_', ' ')}</span>
                      <span className="text-[11px] font-mono" style={{ color: textSec }}>{m.trend}</span>
                    </div>
                    <p className="text-lg font-bold font-mono" style={{ color: isDark ? '#C4B5FD' : '#6D28D9' }}>
                      {Math.round((m.evaluation_score || 0) * 100)}%
                    </p>
                    <p className="text-[11px]" style={{ color: textSec }}>
                      Indep: {Math.round((m.independent_pass_rate || 0) * 100)}% · Attempts: {m.total_evaluated_attempts}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold" style={{ color: textPri }}>
                  Tracked Misconceptions ({myMisc.length})
                </p>
                {myMisc.length === 0 ? (
                  <p className="text-xs" style={{ color: textSec }}>No active misconceptions recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {myMisc.map((item) => (
                      <div key={`${item.mode}-${item.slug}`} className="px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2" style={{ background: surfLow, border: `1px solid ${border}` }}>
                        <span className="truncate" style={{ color: textPri }}>[{item.mode}] {item.title}</span>
                        <span className="font-mono text-[11px] capitalize shrink-0" style={{ color: item.status === 'resolved' ? '#10B981' : '#F59E0B' }}>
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
            placeholder="Problem statement or question (e.g. Find longest contiguous subarray)..."
            className="w-full rounded-lg px-3 py-2 text-xs outline-none"
            style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <textarea
              rows={4}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Paste your code snippet..."
              className="w-full rounded-lg p-2.5 text-xs font-mono outline-none resize-y"
              style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
            />
            <div className="space-y-2">
              <textarea
                rows={2}
                value={errorInput}
                onChange={(e) => setErrorInput(e.target.value)}
                placeholder="Error trace or constraints (e.g. IndexError or 1 <= n <= 10^5)..."
                className="w-full rounded-lg p-2.5 text-xs font-mono outline-none resize-y"
                style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
              />
              <select
                value={langInput}
                onChange={(e) => setLangInput(e.target.value)}
                className="w-full rounded-lg px-2.5 py-1.5 text-xs outline-none"
                style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
              >
                <option value="python">Python</option>
                <option value="cpp">C++</option>
                <option value="java">Java</option>
                <option value="javascript">JavaScript</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={runDiagnose} disabled={toolBusy} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 cursor-pointer">
              Diagnose Struggle
            </button>
            <button type="button" onClick={runPatterns} disabled={toolBusy} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50 cursor-pointer">
              Identify Patterns
            </button>
            <button type="button" onClick={runVerifyCode} disabled={toolBusy || !codeInput.trim()} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 cursor-pointer">
              Verify in Sandbox
            </button>
          </div>

          {toolError && <p className="text-xs text-red-500">{toolError}</p>}

          {diagResult && (
            <div className="rounded-xl p-3 text-xs space-y-1" style={{ background: surfLow, border: `1px solid ${border}` }}>
              <p className="font-semibold" style={{ color: textPri }}>
                Diagnosis: {diagResult.category} ({diagResult.epistemic_status}, conf {diagResult.confidence})
              </p>
              <p style={{ color: textSec }}>Root cause: {diagResult.root_cause}</p>
              <p style={{ color: textSec }}>Next step: {diagResult.recommended_next_step}</p>
            </div>
          )}

          {patternResult && (
            <div className="rounded-xl p-3 text-xs space-y-1" style={{ background: surfLow, border: `1px solid ${border}` }}>
              <p className="font-semibold" style={{ color: textPri }}>
                Primary Pattern: {patternResult.primary_pattern}
              </p>
              <p style={{ color: textSec }}>
                Missing prerequisites: {patternResult.missing_prerequisites?.length ? patternResult.missing_prerequisites.join(', ') : 'None'}
              </p>
            </div>
          )}

          {verifyResult && (
            <div className="rounded-xl p-3 text-xs space-y-1" style={{ background: surfLow, border: `1px solid ${border}` }}>
              <p className="font-semibold" style={{ color: verifyResult.overall_passed ? '#10B981' : '#EF4444' }}>
                Sandbox Result: {verifyResult.failure_category} ({verifyResult.passed_official}/{verifyResult.total_official} official)
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

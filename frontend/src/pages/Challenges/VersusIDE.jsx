import React, { useState, useEffect, useRef, useMemo } from 'react';
import Editor from '@monaco-editor/react';
import api from '../../utils/api.js';
import { parseTestCaseParams } from '../../utils/testCaseParams.js';
import {
  useAlgoMindExtension,
  useExtensionPulse,
  dispatchChallengeStart,
  dispatchChallengeEnd,
} from '../../hooks/useAlgoMindExtension.js';

function defineMonacoThemes(monaco) {
  if (!monaco?.editor?.defineTheme) return;
  monaco.editor.defineTheme('algomind-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '71717A', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'C4B5FD' },
      { token: 'string', foreground: '6BBF97' },
      { token: 'number', foreground: 'D4A85E' },
    ],
    colors: {
      'editor.background': '#111113',
      'editor.foreground': '#F4F4F5',
      'editor.lineHighlightBackground': '#18181B',
      'editorLineNumber.foreground': '#52525B',
      'editorLineNumber.activeForeground': '#A1A1AA',
      'editor.selectionBackground': '#27272A',
      'editorGutter.background': '#111113',
    },
  });
  monaco.editor.defineTheme('algomind-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '71717A', fontStyle: 'italic' },
      { token: 'keyword', foreground: '6D28D9' },
      { token: 'string', foreground: '2F855A' },
      { token: 'number', foreground: 'A16207' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#09090B',
      'editor.lineHighlightBackground': '#F4F4F6',
      'editorLineNumber.foreground': '#A1A1AA',
      'editorLineNumber.activeForeground': '#52525B',
      'editor.selectionBackground': '#E4E4E7',
      'editorGutter.background': '#FFFFFF',
    },
  });
}

function getStandardStarter(lang) {
  if (lang === 'python') return "import sys\n\ndef main():\n    data = sys.stdin.read()\n    print(data.strip())\n\nif __name__ == '__main__':\n    main()\n";
  if (lang === 'cpp') return "#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    return 0;\n}\n";
  if (lang === 'java') return "import java.util.*;\n\nclass Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n    }\n}\n";
  return "const fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim();\nconsole.log(input);\n";
}

export default function VersusIDE({ party, isDark, onLeave }) {
  // Unified monochrome theme tokens matching Arena
  const bg = isDark ? '#09090B' : '#EDEDEF';
  const panelBg = isDark ? '#111113' : '#FFFFFF';
  const headerBg = isDark ? '#0E0E10' : '#F4F4F6';
  const surfLow = isDark ? '#18181B' : '#EAEAEF';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const btnBg = isDark ? '#F4F4F5' : '#09090B';
  const btnFg = isDark ? '#09090B' : '#FFFFFF';
  const okColor = isDark ? '#6BBF97' : '#2F855A';
  const okBg = isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.09)';
  const warnColor = isDark ? '#D4A85E' : '#A16207';
  const errColor = isDark ? '#D97777' : '#B83232';
  const errBg = isDark ? 'rgba(217,119,119,0.12)' : 'rgba(184,50,50,0.08)';
  const accent = isDark ? '#A78BFA' : '#7C3AED';

  const [currentParty, setCurrentParty] = useState(party);
  const [me, setMe] = useState('');
  const [meId, setMeId] = useState('');
  const [activeTab, setActiveTab] = useState('tests');
  const [language, setLanguage] = useState('python');
  const [codeMode, setCodeMode] = useState('leetcode');
  const [code, setCode] = useState('');
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [activeCaseIdx, setActiveCaseIdx] = useState(0);
  const [revealedHints, setRevealedHints] = useState(new Set());
  const [showGiveUpModal, setShowGiveUpModal] = useState(false);
  const [showOpponentWonBanner, setShowOpponentWonBanner] = useState(false);
  const [victoryModal, setVictoryModal] = useState(false);
  const [disqualifiedMsg, setDisqualifiedMsg] = useState('');
  const [strikeCount, setStrikeCount] = useState(0);
  const [strikeAlert, setStrikeAlert] = useState(null); // { count, max, reason }
  const [nextQToast, setNextQToast] = useState('');

  const isCompetitive = currentParty.versus_mode === 'competitive';
  const maxStrikes = currentParty.max_strikes > 0 ? currentParty.max_strikes : 3;
  const matchActive = !victoryModal && !showGiveUpModal && !disqualifiedMsg && currentParty.status === 'active';

  // Multi-question support (backward compatible with single-question matches)
  const qData = currentParty.versus_q_data || {};
  const questionsList = useMemo(() => {
    if (Array.isArray(qData.questions_list) && qData.questions_list.length > 0) return qData.questions_list;
    return [qData];
  }, [qData]);
  const totalQuestions = questionsList.length;
  const progressMap = qData.progress || {};
  const mySolvedCount = Number(progressMap[meId] ?? progressMap[me] ?? 0);
  const currentQIdx = Math.min(mySolvedCount, Math.max(0, totalQuestions - 1));
  const question = questionsList[currentQIdx] || {};

  const testCases = question.testCases || [
    { id: 1, label: 'Case 1', inputValue: '', expectedOutput: '' },
  ];
  const hints = question.hints || ['Check edge cases.', 'Consider optimal complexity.'];

  const [elapsed, setElapsed] = useState(0);
  const [timeLeft, setTimeLeft] = useState(currentParty.time_remaining || (currentParty.duration_minutes * 60));

  useEffect(() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      setMe(u.username || '');
      setMeId(u.id ? String(u.id) : '');
    } catch {}
  }, []);

  // Extension detection & pulse strictly scoped to competitive 1v1
  const { extensionInstalled } = useAlgoMindExtension();
  useEffect(() => {
    if (!isCompetitive || !matchActive) return;
    if (extensionInstalled) dispatchChallengeStart(party.code, maxStrikes);
    return () => {
      dispatchChallengeEnd();
    };
  }, [isCompetitive, matchActive, extensionInstalled, party.code, maxStrikes]);

  useExtensionPulse(
    party.code,
    isCompetitive && matchActive && extensionInstalled,
    (reason) => {
      setDisqualifiedMsg(reason || 'Extension disabled');
      dispatchChallengeEnd();
    },
  );

  // Reset code/UI cleanly on language, mode, or question advance
  useEffect(() => {
    setActiveCaseIdx(0);
    setRunResult(null);
    setRevealedHints(new Set());
    if (codeMode === 'standard') {
      setCode(getStandardStarter(language));
    } else if (question.starterCode?.[language]) {
      setCode(question.starterCode[language]);
    } else {
      const defaults = {
        python: 'class Solution:\n    def solve(self):\n        pass\n',
        cpp: 'class Solution {\npublic:\n    void solve() {}\n};\n',
        java: 'class Solution {\n    public void solve() {}\n}\n',
        javascript: 'var solve = function() {\n};\n',
      };
      setCode(defaults[language] || '');
    }
  }, [language, codeMode, currentQIdx, question.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // Timers
  useEffect(() => {
    const startedAt = currentParty.started_at ? new Date(currentParty.started_at).getTime() : Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      setElapsed(Math.max(0, Math.floor((now - startedAt) / 1000)));
      if (currentParty.ends_at) {
        setTimeLeft(Math.max(0, Math.floor((new Date(currentParty.ends_at).getTime() - now) / 1000)));
      } else {
        setTimeLeft(prev => Math.max(0, prev - 1));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [currentParty.started_at, currentParty.ends_at]);

  // Fast 1.0s real-time polling (always bypasses cache)
  useEffect(() => {
    let unmounted = false;
    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await api.get(`/challenges/party/${party.code}/`, { noCache: true });
        if (unmounted) return;
        setCurrentParty(res);
        const myMem = (res.members || []).find(m => m.username === me);
        const oppMem = (res.members || []).find(m => m.username !== me);
        if (myMem?.strikes !== undefined) setStrikeCount(myMem.strikes);
        if (myMem?.is_disqualified) {
          setDisqualifiedMsg(myMem.disqualified_reason || 'Disqualified');
        }
        if (myMem?.rank === 1 && myMem?.finished_at && !myMem?.is_disqualified) {
          setVictoryModal(true);
        }
        if (oppMem?.rank === 1 && oppMem?.finished_at && !myMem?.finished_at) {
          setShowOpponentWonBanner(true);
        }
      } catch {}
    };
    const interval = setInterval(poll, 1000);
    return () => { unmounted = true; clearInterval(interval); };
  }, [party.code, me]);

  // 1v1 Competitive Enforcement: Tab switch, blur/minimize, AND window resize/shrink
  const lastStrikeTs = useRef(0);
  const baseSizeRef = useRef({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    if (!isCompetitive || !matchActive) return;
    baseSizeRef.current = { w: window.innerWidth, h: window.innerHeight };

    const recordViolation = (label) => {
      const now = Date.now();
      if (now - lastStrikeTs.current < 1500) return; // debounce rapid blur+hidden bursts
      lastStrikeTs.current = now;

      setStrikeCount(prev => {
        const next = Math.min(maxStrikes, prev + 1);
        setStrikeAlert({ count: next, max: maxStrikes, reason: label });
        return next;
      });

      api.post(`/challenges/party/${party.code}/strike/`, { reason: label })
        .then(res => {
          if (typeof res?.strikes === 'number') setStrikeCount(res.strikes);
          if (res?.is_disqualified || res?.forfeited) {
            setDisqualifiedMsg(res?.detail || 'Strike limit reached');
            dispatchChallengeEnd();
          }
        })
        .catch(() => {});
    };

    const onBlur = () => recordViolation('Window focus lost / minimized');
    const onVisibility = () => {
      if (document.hidden) recordViolation('Tab switch');
    };

    let resizeTimer = null;
    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const bw = baseSizeRef.current.w;
        const bh = baseSizeRef.current.h;
        if (bw > 500 && bh > 400) {
          if (window.innerWidth < bw * 0.72 || window.innerHeight < bh * 0.72) {
            recordViolation('Window resized');
          }
        }
      }, 600);
    };

    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('resize', onResize);

    return () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
    };
  }, [isCompetitive, matchActive, party.code, maxStrikes]);

  const fmtRuntime = (t) => {
    if (!t) return '—';
    const n = parseFloat(t);
    return Number.isNaN(n) ? String(t) : `${Math.max(1, Math.round(n * 1000))} ms`;
  };

  const handleRun = async () => {
    setRunning(true);
    setActiveTab('output');
    setRunResult({ status: 'running' });
    try {
      const tc = testCases[activeCaseIdx] || testCases[0];
      const stdin = tc.rawStdin || tc.inputValue || '';
      const res = await api.post('/dsa/execute-code/', {
        code,
        stdin,
        language,
        code_mode: codeMode,
        schema: question.schema || '',
        test_cases: [{
          label: tc.label || `Case ${activeCaseIdx + 1}`,
          input: tc.inputValue || '',
          expected: tc.expectedOutput ?? '',
          raw_stdin: stdin,
        }],
      });
      const first = Array.isArray(res?.results) ? res.results[0] : null;
      const verdict = res?.verdict || (res?.all_passed ? 'Passed' : 'Wrong Answer');
      setRunResult({
        status: verdict === 'Accepted' ? 'Passed' : verdict,
        runtime: fmtRuntime(res?.time),
        memory: res?.memory || '—',
        output: first ? first.actual : (res?.program_output ?? ''),
        expected: tc.expectedOutput,
        error: res?.compiler_error || first?.error || null,
        passedCount: res?.passed_count,
        totalCount: res?.total_count,
      });
    } catch (err) {
      setRunResult({ status: 'Error', runtime: '—', memory: '—', output: '', expected: '', error: err?.detail || 'Runner error' });
    } finally {
      setRunning(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setActiveTab('output');
    setRunResult({ status: 'evaluating' });
    try {
      const cases = testCases.map((tc, i) => ({
        label: tc.label || `Case ${i + 1}`,
        input: tc.inputValue || '',
        expected: tc.expectedOutput ?? '',
        raw_stdin: tc.rawStdin || tc.inputValue || '',
      }));

      const res = await api.post('/dsa/execute-code/', {
        code,
        stdin: cases[0]?.raw_stdin || '',
        language,
        code_mode: codeMode,
        problem_slug: question.slug || '',
        use_full_suite: true,
        schema: question.schema || '',
        test_cases: cases,
      });

      const rt = fmtRuntime(res?.time);
      if (!res?.all_passed) {
        const fail = (res?.results || []).find(r => !r.passed) || (res?.results || [])[0];
        setRunResult({
          status: res?.verdict || 'Wrong Answer',
          runtime: rt,
          memory: res?.memory || '—',
          output: fail?.actual ?? res?.program_output ?? '',
          expected: fail?.expected ?? cases[0]?.expected ?? '',
          error: res?.compiler_error || fail?.error || null,
          passedCount: res?.passed_count ?? 0,
          totalCount: res?.total_count ?? cases.length,
        });
        return;
      }

      const submitRes = await api.post(`/challenges/party/${party.code}/versus-submit/`, {
        passed: true,
        question_index: currentQIdx,
        code,
        language,
      });
      setCurrentParty(submitRes);

      const myMem = (submitRes.members || []).find(m => m.username === me);
      const nextSolved = Number(submitRes.versus_q_data?.progress?.[meId] ?? mySolvedCount + 1);
      if (myMem?.finished_at && myMem?.rank === 1) {
        setVictoryModal(true);
        dispatchChallengeEnd();
      } else if (nextSolved < totalQuestions) {
        setNextQToast(`Q${currentQIdx + 1} solved · Moving to Q${nextSolved + 1}`);
        setTimeout(() => setNextQToast(''), 2500);
        setRunResult({
          status: 'Passed',
          runtime: rt,
          memory: res?.memory || '—',
          output: `${res.passed_count}/${res.total_count}`,
          expected: '',
          error: null,
        });
      } else {
        setRunResult({
          status: 'Finished',
          runtime: rt,
          memory: res?.memory || '—',
          output: `${res.passed_count}/${res.total_count}`,
          expected: '',
          error: null,
        });
      }
    } catch (err) {
      setRunResult({ status: 'Error', runtime: '—', memory: '—', output: '', expected: '', error: err?.detail || 'Submit failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlockHint = async (idx) => {
    try {
      await api.post(`/challenges/party/${party.code}/versus-hint/`, { hint_index: idx, penalty_seconds: 180 });
    } catch {}
    setRevealedHints(prev => new Set([...prev, idx]));
  };

  const handleGiveUp = async () => {
    try { await api.post(`/challenges/party/${party.code}/versus-giveup/`, {}); } catch {}
    dispatchChallengeEnd();
    setShowGiveUpModal(false);
    onLeave();
  };

  const formatTime = (secs) => {
    const s = Math.max(0, secs);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };

  const opponent = (currentParty.members || []).find(m => m.username !== me);
  const oppSolved = opponent
    ? Number(
        Object.entries(progressMap).find(([k]) => String(k) === String(opponent.username))?.[1] ??
        (Object.entries(progressMap).find(([k]) => k !== meId && k !== me)?.[1] ?? 0)
      )
    : 0;
  const hintTimers = [300, 900, 2100];

  return (
    <div
      className="flex flex-col h-[calc(100svh-140px)] min-h-[620px] rounded-2xl overflow-hidden border"
      style={{ background: bg, borderColor: border }}
    >
      {/* Top Match Bar */}
      <div
        className="h-12 px-4 border-b flex items-center justify-between gap-3 shrink-0"
        style={{ background: headerBg, borderColor: border }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-7 px-2.5 inline-flex items-center rounded-lg text-xs font-mono font-semibold"
            style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}>
            #{currentParty.code}
          </span>
          <span className="h-7 px-2.5 inline-flex items-center rounded-lg text-[11px] font-medium"
            style={{
              background: isCompetitive ? errBg : surfLow,
              color: isCompetitive ? errColor : accent,
              border: `1px solid ${border}`,
            }}>
            {isCompetitive ? 'Competitive' : 'Casual'}
          </span>
          {totalQuestions > 1 && (
            <span className="h-7 px-2.5 inline-flex items-center rounded-lg text-[11px] font-mono font-semibold"
              style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}>
              Q {currentQIdx + 1}/{totalQuestions}
            </span>
          )}
          {isCompetitive && (
            <span className="h-7 px-2 inline-flex items-center rounded-lg text-[11px] font-mono"
              style={{ background: strikeCount > 0 ? errBg : surfLow, color: strikeCount > 0 ? errColor : textSec, border: `1px solid ${border}` }}>
              {strikeCount}/{maxStrikes}
            </span>
          )}
        </div>

        <div className="h-7 px-3 inline-flex items-center gap-1.5 rounded-lg font-mono text-xs font-semibold shrink-0"
          style={{ background: surfLow, color: timeLeft < 300 ? errColor : textPri, border: `1px solid ${border}` }}>
          <span className="material-symbols-outlined !text-[14px]">timer</span>
          <span>{formatTime(timeLeft)}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {opponent && (
            <div className="h-7 px-2.5 inline-flex items-center gap-2 rounded-lg text-xs"
              style={{ background: surfLow, border: `1px solid ${border}` }}>
              <span className="font-medium truncate max-w-24" style={{ color: textPri }}>
                {opponent.username || 'Opponent'}
              </span>
              <span className="text-[11px] font-mono" style={{ color: opponent.finished_at ? okColor : opponent.gave_up ? errColor : textSec }}>
                {opponent.finished_at ? 'Done' : opponent.gave_up ? 'Left' : totalQuestions > 1 ? `Q${Math.min(totalQuestions, oppSolved + 1)}/${totalQuestions}` : 'Live'}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowGiveUpModal(true)}
            className="h-7 px-3 rounded-lg text-[11px] font-medium cursor-pointer hover:opacity-80"
            style={{ background: surfLow, color: textSec, border: `1px solid ${border}` }}
          >
            Leave
          </button>
        </div>
      </div>

      {/* Minimal Strike Bar when competitive */}
      {isCompetitive && strikeCount > 0 && (
        <div className="h-1 w-full shrink-0" style={{ background: surfLow }}>
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${Math.min(100, (strikeCount / maxStrikes) * 100)}%`, background: errColor }}
          />
        </div>
      )}

      {/* Next Question Toast */}
      {nextQToast && (
        <div className="px-4 py-2 border-b text-xs font-medium text-center"
          style={{ background: okBg, color: okColor, borderColor: border }}>
          {nextQToast}
        </div>
      )}

      {/* Opponent Won Banner (minimal) */}
      {showOpponentWonBanner && (
        <div className="px-4 py-2 border-b flex items-center justify-between gap-2 text-xs"
          style={{ background: surfLow, borderColor: border, color: textPri }}>
          <span><strong>{opponent?.username}</strong> finished first.</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowOpponentWonBanner(false)} className="px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer" style={{ background: panelBg, color: textPri, border: `1px solid ${border}` }}>Keep coding</button>
            <button type="button" onClick={onLeave} className="px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer" style={{ background: btnBg, color: btnFg }}>Exit</button>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
        {/* Left: Problem */}
        <div className="lg:col-span-5 border-r flex flex-col min-h-0" style={{ background: panelBg, borderColor: border }}>
          <div className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0" style={{ borderColor: border }}>
            <h2 className="text-sm font-semibold truncate" style={{ color: textPri }}>
              {question.title || 'Challenge'}
            </h2>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0"
              style={{
                background: surfLow,
                color: question.diff === 'Hard' ? errColor : question.diff === 'Medium' ? warnColor : okColor,
              }}>
              {question.diff || 'Medium'}
            </span>
          </div>

          <div className="flex-1 p-4 overflow-y-auto space-y-4 text-[13px] leading-6 custom-scrollbar">
            <p className="whitespace-pre-line" style={{ color: textPri }}>
              {question.statement || ''}
            </p>

            {Array.isArray(question.examples) && question.examples.length > 0 && (
              <div className="space-y-2">
                {question.examples.map((ex, idx) => (
                  <div key={idx} className="p-3 rounded-xl font-mono text-xs space-y-1 border" style={{ background: bg, borderColor: border }}>
                    <div><span style={{ color: textSec }}>Input: </span>{ex.input}</div>
                    <div><span style={{ color: textSec }}>Output: </span>{ex.output}</div>
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(question.constraints) && question.constraints.length > 0 && (
              <ul className="list-disc list-inside text-xs font-mono space-y-1" style={{ color: textSec }}>
                {question.constraints.map((c, i) => <li key={i}>{c}</li>)}
              </ul>
            )}

            <div className="pt-3 border-t space-y-2" style={{ borderColor: border }}>
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider" style={{ color: textSec }}>
                <span>Hints</span>
                <span>+3m each</span>
              </div>
              {hints.map((hText, hIdx) => {
                const unlock = hintTimers[hIdx] || 300;
                const open = revealedHints.has(hIdx);
                const ready = elapsed >= unlock;
                return (
                  <div key={hIdx} className="p-3 rounded-xl border text-xs" style={{ background: bg, borderColor: border }}>
                    <div className="flex items-center justify-between">
                      <span className="font-medium" style={{ color: textPri }}>Hint {hIdx + 1}</span>
                      {open ? (
                        <span className="text-[11px]" style={{ color: warnColor }}>+3m</span>
                      ) : ready ? (
                        <button type="button" onClick={() => handleUnlockHint(hIdx)} className="px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer" style={{ background: btnBg, color: btnFg }}>
                          Unlock
                        </button>
                      ) : (
                        <span className="text-[11px] font-mono" style={{ color: textSec }}>{formatTime(unlock - elapsed)}</span>
                      )}
                    </div>
                    {open && <p className="mt-2 leading-relaxed" style={{ color: textSec }}>{hText}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Editor + Runner */}
        <div className="lg:col-span-7 flex flex-col min-h-0" style={{ background: bg }}>
          <div className="h-10 px-4 border-b flex items-center justify-between gap-2 shrink-0" style={{ background: headerBg, borderColor: border }}>
            <div className="flex items-center gap-2">
              <div className="h-7 p-0.5 rounded-lg border flex items-center" style={{ background: panelBg, borderColor: border }}>
                {[{ id: 'leetcode', label: 'LeetCode' }, { id: 'standard', label: 'Standard' }].map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCodeMode(m.id)}
                    className="h-5 px-2 rounded-md text-[11px] font-medium cursor-pointer"
                    style={{
                      background: codeMode === m.id ? surfLow : 'transparent',
                      color: codeMode === m.id ? textPri : textSec,
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <select
                value={language}
                onChange={e => setLanguage(e.target.value)}
                className="h-7 px-2 rounded-lg text-xs font-medium outline-none border cursor-pointer"
                style={{ background: panelBg, borderColor: border, color: textPri }}
              >
                <option value="python">Python 3</option>
                <option value="cpp">C++</option>
                <option value="java">Java</option>
                <option value="javascript">JavaScript</option>
              </select>
            </div>

            {isCompetitive && !extensionInstalled && (
              <span className="text-[11px] font-medium" style={{ color: warnColor }}>Extension offline</span>
            )}
          </div>

          <div className="flex-1 min-h-0 relative">
            <Editor
              height="100%"
              language={language}
              theme={isDark ? 'algomind-dark' : 'algomind-light'}
              beforeMount={defineMonacoThemes}
              value={code}
              onChange={val => setCode(val || '')}
              options={{
                fontSize: 13,
                fontFamily: 'Fira Code, monospace',
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                padding: { top: 12, bottom: 12 },
                automaticLayout: true,
              }}
            />
          </div>

          {/* Test Cases / Output */}
          <div className="h-44 border-t flex flex-col shrink-0" style={{ background: panelBg, borderColor: border }}>
            <div className="h-10 px-4 border-b flex items-center justify-between shrink-0" style={{ borderColor: border }}>
              <div className="flex items-center gap-2">
                {[{ id: 'tests', label: 'Cases' }, { id: 'output', label: 'Output' }].map(tb => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setActiveTab(tb.id)}
                    className="h-7 px-2.5 rounded-lg text-xs font-medium cursor-pointer"
                    style={{ background: activeTab === tb.id ? surfLow : 'transparent', color: activeTab === tb.id ? textPri : textSec }}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={running || submitting}
                  onClick={handleRun}
                  className="h-7 px-3 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45"
                  style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}
                >
                  {running ? 'Running' : 'Run'}
                </button>
                <button
                  type="button"
                  disabled={running || submitting}
                  onClick={handleSubmit}
                  className="h-7 px-3 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-45"
                  style={{ background: btnBg, color: btnFg }}
                >
                  {submitting ? 'Checking' : 'Submit'}
                </button>
              </div>
            </div>

            <div className="flex-1 p-3 overflow-y-auto text-xs font-mono">
              {activeTab === 'tests' ? (
                <div className="space-y-2">
                  <div className="flex gap-1.5">
                    {testCases.map((tc, i) => (
                      <button
                        key={tc.id || i}
                        type="button"
                        onClick={() => setActiveCaseIdx(i)}
                        className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer"
                        style={{ background: activeCaseIdx === i ? surfLow : 'transparent', color: activeCaseIdx === i ? textPri : textSec, border: `1px solid ${activeCaseIdx === i ? border : 'transparent'}` }}
                      >
                        Case {i + 1}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5">
                    {parseTestCaseParams(testCases[activeCaseIdx]).map((p, pi) => (
                      <div key={`${activeCaseIdx}-${p.name}-${pi}`} className="px-3 py-2 rounded-lg border space-y-0.5"
                        style={{ background: bg, borderColor: border }}>
                        <div className="text-[11px] font-mono" style={{ color: textSec }}>{p.name} =</div>
                        <div className="text-xs font-mono break-all" style={{ color: textPri }}>{p.value}</div>
                      </div>
                    ))}
                    {testCases[activeCaseIdx]?.expectedOutput !== undefined && testCases[activeCaseIdx]?.expectedOutput !== '' && (
                      <div className="px-3 py-2 rounded-lg border space-y-0.5"
                        style={{ background: bg, borderColor: border }}>
                        <div className="text-[11px] font-mono" style={{ color: textSec }}>expected =</div>
                        <div className="text-xs font-mono break-all" style={{ color: okColor }}>{testCases[activeCaseIdx]?.expectedOutput}</div>
                      </div>
                    )}
                  </div>
                </div>
              ) : !runResult ? (
                <p className="py-6 text-center font-sans text-xs" style={{ color: textSec }}>Run or submit to see output.</p>
              ) : runResult.status === 'running' || runResult.status === 'evaluating' ? (
                <p className="py-6 text-center font-sans text-xs" style={{ color: textSec }}>Checking...</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-sans font-semibold" style={{ color: (runResult.status === 'Passed' || runResult.status === 'Finished') ? okColor : errColor }}>
                      {runResult.status}
                      {typeof runResult.totalCount === 'number' && ` · ${runResult.passedCount}/${runResult.totalCount}`}
                    </span>
                    <span className="text-[11px]" style={{ color: textSec }}>{runResult.runtime} · {runResult.memory}</span>
                  </div>
                  {runResult.error ? (
                    <pre className="p-2.5 rounded-xl whitespace-pre-wrap" style={{ background: errBg, color: errColor }}>{runResult.error}</pre>
                  ) : (
                    <div className="p-2.5 rounded-xl border space-y-1" style={{ background: bg, borderColor: border }}>
                      <div><span style={{ color: textSec }}>Output: </span>{runResult.output}</div>
                      {runResult.expected !== '' && <div><span style={{ color: textSec }}>Expected: </span>{runResult.expected}</div>}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Strike Popup */}
      {strikeAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setStrikeAlert(null)}>
          <div className="w-full max-w-xs rounded-2xl p-5 space-y-3 text-center border" style={{ background: panelBg, borderColor: errColor }} onClick={e => e.stopPropagation()}>
            <p className="text-sm font-semibold" style={{ color: errColor }}>Strike {strikeAlert.count}/{strikeAlert.max}</p>
            <p className="text-xs" style={{ color: textSec }}>{strikeAlert.reason}</p>
            <button type="button" onClick={() => setStrikeAlert(null)} className="w-full h-9 rounded-lg text-xs font-semibold cursor-pointer" style={{ background: btnBg, color: btnFg }}>
              Return
            </button>
          </div>
        </div>
      )}

      {/* Minimal Disqualified Modal */}
      {disqualifiedMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-2xl p-5 space-y-3 text-center border" style={{ background: panelBg, borderColor: errColor }}>
            <p className="text-sm font-semibold" style={{ color: errColor }}>Match Ended</p>
            <p className="text-xs" style={{ color: textSec }}>{disqualifiedMsg}</p>
            <button type="button" onClick={onLeave} className="w-full h-9 rounded-lg text-xs font-semibold cursor-pointer" style={{ background: btnBg, color: btnFg }}>
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Minimal Victory Modal */}
      {victoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-xs rounded-2xl p-5 text-center space-y-3 border" style={{ background: panelBg, borderColor: border }}>
            <p className="text-base font-semibold" style={{ color: textPri }}>Victory</p>
            <p className="text-xs font-mono" style={{ color: textSec }}>{formatTime(elapsed)} · {totalQuestions}/{totalQuestions}</p>
            <button type="button" onClick={onLeave} className="w-full h-9 rounded-lg text-xs font-semibold cursor-pointer" style={{ background: btnBg, color: btnFg }}>
              Done
            </button>
          </div>
        </div>
      )}

      {/* Minimal Give Up Modal */}
      {showGiveUpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setShowGiveUpModal(false)}>
          <div className="w-full max-w-xs rounded-2xl p-5 space-y-3 border" style={{ background: panelBg, borderColor: border }} onClick={e => e.stopPropagation()}>
            <p className="text-sm font-semibold text-center" style={{ color: textPri }}>Leave match?</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowGiveUpModal(false)} className="flex-1 h-9 rounded-lg text-xs font-medium cursor-pointer" style={{ background: surfLow, color: textPri, border: `1px solid ${border}` }}>Cancel</button>
              <button type="button" onClick={handleGiveUp} className="flex-1 h-9 rounded-lg text-xs font-semibold cursor-pointer" style={{ background: errColor, color: '#FFFFFF' }}>Leave</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

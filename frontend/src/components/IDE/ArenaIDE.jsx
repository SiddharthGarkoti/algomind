import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import api from '../../utils/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { ARENA_QUESTIONS } from '../../data/arenaQuestions.js';
import { parseTestCaseParams, serializeTestCaseParams } from '../../utils/testCaseParams.js';

export const SQL_LANGUAGES = {
  mysql: { label: 'MySQL', monacoLang: 'sql', extension: 'sql' },
  postgres: { label: 'PostgreSQL', monacoLang: 'sql', extension: 'sql' },
  oracle: { label: 'Oracle SQL', monacoLang: 'sql', extension: 'sql' },
};

export const LLD_LANGUAGES = {
  lld_python: { label: 'Python (LLD OOP)', monacoLang: 'python', extension: 'py' },
  lld_java: { label: 'Java (LLD Design)', monacoLang: 'java', extension: 'java' },
  lld_cpp: { label: 'C++ (LLD System)', monacoLang: 'cpp', extension: 'cpp' },
};

export const SHELL_LANGUAGES = {
  bash: { label: 'Bash', monacoLang: 'shell', extension: 'sh' },
  sh: { label: 'POSIX sh', monacoLang: 'shell', extension: 'sh' },
};

export const CONCURRENCY_LANGUAGES = {
  conc_python: { label: 'Python (Threading)', monacoLang: 'python', extension: 'py' },
  conc_java: { label: 'Java (Concurrency)', monacoLang: 'java', extension: 'java' },
  conc_cpp: { label: 'C++ (Threads)', monacoLang: 'cpp', extension: 'cpp' },
};

export const DSA_LANGUAGES = {
  cpp: { label: 'C++', monacoLang: 'cpp', extension: 'cpp' },
  python: { label: 'Python 3', monacoLang: 'python', extension: 'py' },
  java: { label: 'Java', monacoLang: 'java', extension: 'java' },
  javascript: { label: 'JavaScript', monacoLang: 'javascript', extension: 'js' },
};

export const LANGUAGE_CONFIG = {
  ...DSA_LANGUAGES,
  ...SQL_LANGUAGES,
  ...LLD_LANGUAGES,
  ...SHELL_LANGUAGES,
  ...CONCURRENCY_LANGUAGES,
};

const SHELL_PROBLEM_SLUGS = new Set([
  'valid-phone-numbers',
  'word-frequency',
  'transpose-file',
  'tenth-line',
]);

export const detectQuestionType = (q) => {
  if (!q) return 'dsa';
  const slug = (q.slug || '').toLowerCase();
  const topic = (q.topic || '').toLowerCase();
  const category = (q.category || '').toLowerCase();
  const title = (q.title || '').toLowerCase();
  const tags = (Array.isArray(q.tags) ? q.tags : []).map(t => String(t).toLowerCase());
  const starters = q.starterCode ? Object.keys(q.starterCode) : [];

  if (SHELL_PROBLEM_SLUGS.has(slug) || tags.some(t => t.includes('shell')) || starters.includes('bash')) {
    return 'shell';
  }

  if (
    topic.includes('sql') ||
    topic.includes('database') ||
    category.includes('sql') ||
    title.includes('(sql)') ||
    tags.some(t => t === 'sql' || t === 'database') ||
    starters.includes('mysql') ||
    starters.includes('postgres') ||
    starters.includes('oracle')
  ) {
    return 'sql';
  }

  if (tags.some(t => t.includes('concurren') || t.includes('multithread'))) {
    return 'concurrency';
  }

  if (
    topic.includes('lld') ||
    topic.includes('design') ||
    topic.includes('oop') ||
    category.includes('lld') ||
    category.includes('low-level design') ||
    category.includes('oops') ||
    title.includes('(lld)') ||
    title.includes('low-level design') ||
    title.toLowerCase().startsWith('lld:') ||
    tags.some(t => t === 'design' || t === 'lld' || t === 'iterator') ||
    starters.includes('lld_python') ||
    starters.includes('lld_java') ||
    starters.includes('lld_cpp')
  ) {
    return 'lld';
  }

  return 'dsa';
};

export const getLanguagesForType = (type) => {
  if (type === 'sql') return SQL_LANGUAGES;
  if (type === 'lld') return LLD_LANGUAGES;
  if (type === 'shell') return SHELL_LANGUAGES;
  if (type === 'concurrency') return CONCURRENCY_LANGUAGES;
  return DSA_LANGUAGES;
};

export const getQuestionLanguages = (q) => getLanguagesForType(detectQuestionType(q));

/* Strictly 4 text sizes: 11px, 12px, 13px, 16px · Strict 8px spacing grid */
function unescapeMd(str) {
  return String(str ?? '')
    .replace(/\\([\[\]{}()*_<>`~#+\-!|.\\])/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function renderInlineMd(text, { textPri, codeBg, border }, keyPrefix = 'il') {
  const clean = unescapeMd(text);
  const parts = clean.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-${idx}`} className="font-semibold" style={{ color: textPri }}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-${idx}`}
          className="px-1.5 py-0.5 rounded font-mono text-[12px]"
          style={{ background: codeBg, color: textPri, border: `1px solid ${border}` }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

function renderRichStatement(rawText, { hasExamples, hasConstraints, textPri, textSec, bodyColor, codeSurface, border }) {
  let text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return null;

  // Strip duplicate Examples / Constraints sections when rendered in dedicated cards below
  if (hasExamples) {
    const exMatch = text.search(/\n\s*(?:\*\*)?Example\s+1\s*:?(?:\*\*)?/i);
    if (exMatch > 0) text = text.slice(0, exMatch).trim();
  } else if (hasConstraints) {
    const coMatch = text.search(/\n\s*(?:\*\*)?Constraints\s*:?(?:\*\*)?/i);
    if (coMatch > 0) text = text.slice(0, coMatch).trim();
  }

  const lines = text.split('\n');
  const blocks = [];
  let i = 0;
  let k = 0;
  const inlineOpts = { textPri, codeBg: codeSurface, border };

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed) { i++; continue; }

    // Heading lines like **Example 1:**, **Constraints:**, **Follow-up:**
    const headingMatch = trimmed.match(/^\*\*(Example\s*\d+|Constraints|Follow[- ]?up|Note|Notes)\s*:?\*\*:?$/i);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${k++}`} className="text-xs font-semibold pt-2" style={{ color: textPri }}>
          {unescapeMd(headingMatch[1])}
        </p>
      );
      i++;
      continue;
    }

    // Bullet list items (* ... or - ...)
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${k++}`} className="list-disc list-inside space-y-1.5 text-[13px] leading-6" style={{ color: textSec }}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMd(item, inlineOpts, `li-${k}-${idx}`)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Normal paragraph line(s)
    blocks.push(
      <p key={`p-${k++}`} className="text-[13px] leading-6" style={{ color: bodyColor }}>
        {renderInlineMd(trimmed, inlineOpts, `p-${k}`)}
      </p>
    );
    i++;
  }

  return <div className="space-y-3 max-w-[68ch]">{blocks}</div>;
}

function defineAlgoMindMonacoThemes(monaco) {
  if (!monaco?.editor?.defineTheme) return;
  monaco.editor.defineTheme('algomind-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '71717A', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'C4B5FD' },
      { token: 'string', foreground: '6BBF97' },
      { token: 'number', foreground: 'D4A85E' },
      { token: 'type', foreground: 'E4E4E7' },
    ],
    colors: {
      'editor.background': '#111113',
      'editor.foreground': '#F4F4F5',
      'editor.lineHighlightBackground': '#18181B',
      'editorLineNumber.foreground': '#52525B',
      'editorLineNumber.activeForeground': '#A1A1AA',
      'editorCursor.foreground': '#F4F4F5',
      'editor.selectionBackground': '#27272A',
      'editorIndentGuide.background': '#1F1F24',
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
      { token: 'type', foreground: '18181B' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#09090B',
      'editor.lineHighlightBackground': '#F4F4F6',
      'editorLineNumber.foreground': '#A1A1AA',
      'editorLineNumber.activeForeground': '#52525B',
      'editorCursor.foreground': '#09090B',
      'editor.selectionBackground': '#E4E4E7',
      'editorIndentGuide.background': '#EDEDEF',
      'editorGutter.background': '#FFFFFF',
    },
  });
}

function ArenaIDE({ theme, toggleTheme, selected, setSelected, setShowIDE }) {
  const isDark = theme === 'dark';
  const navigate = useNavigate();
  const { user } = useAuth();

  // Null `selected` = blank scratchpad IDE (opened via "Open IDE" with no question)
  const isBlankMode = !selected;
  const question = selected || null;
  const [blankIdeType, setBlankIdeType] = useState('dsa');
  const questionType = useMemo(() => (question ? detectQuestionType(question) : blankIdeType), [question, blankIdeType]);
  const allowedLanguages = useMemo(() => (question ? getQuestionLanguages(question) : getLanguagesForType(blankIdeType)), [question, blankIdeType]);
  const defaultLangForQ = useMemo(() => Object.keys(allowedLanguages)[0], [allowedLanguages]);

  const [leftTab, setLeftTab] = useState('problem');
  const [bookmarked, setBookmarked] = useState(false);
  const [showHintModal, setShowHintModal] = useState(false);
  const [showCompanyModal, setShowCompanyModal] = useState(false);

  const [selectedQuizOpt, setSelectedQuizOpt] = useState(null);
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const defaultModeForQ =
    question?.platform === 'codeforces' || question?.platform === 'algomind'
      ? 'standard'
      : 'leetcode';

  const [language, setLanguage] = useState(() => defaultLangForQ);
  const [codeMode, setCodeMode] = useState(() => defaultModeForQ); // 'leetcode' | 'standard'
  const [tabs, setTabs] = useState(['Tab-1']);
  const [activeTab, setActiveTab] = useState('Tab-1');

  const draftKey = useMemo(() => {
    const uid = user?.id || 'guest';
    const qKey = question?.slug || question?.id || 'scratchpad';
    return `algomind_ide_draft_v3:${uid}:${qKey}:${language}:${codeMode}`;
  }, [user?.id, question?.slug, question?.id, language, codeMode]);

  const getDefaultStandardTemplate = (lang) => {
    if (lang === 'bash' || lang === 'sh') {
      return `#!/usr/bin/env bash\n# Read input from stdin or file.txt and print result\n`;
    }
    if (lang === 'conc_python') {
      return `import threading\n\nclass Solution:\n    def __init__(self):\n        self._lock = threading.Lock()\n`;
    }
    if (lang === 'conc_java') {
      return `import java.util.concurrent.*;\n\nclass Solution {\n    // Use locks, semaphores, or CountDownLatch\n}\n`;
    }
    if (lang === 'conc_cpp') {
      return `#include <mutex>\n#include <condition_variable>\n\nclass Solution {\n    // Use std::mutex and std::condition_variable\n};\n`;
    }
    if (lang === 'python' || lang === 'lld_python') {
      return `import sys\n\ndef solve():\n    data = sys.stdin.read().strip().split()\n    if not data:\n        return\n    # Parse input from data and print your answer\n\nif __name__ == '__main__':\n    solve()\n`;
    }
    if (lang === 'cpp' || lang === 'lld_cpp') {
      return `#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    // Read input from cin and print answer to cout\n    return 0;\n}\n`;
    }
    if (lang === 'java' || lang === 'lld_java') {
      return `import java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        StringBuilder out = new StringBuilder();\n\n        // Read input from br and append answer to out\n        System.out.print(out);\n    }\n}\n`;
    }
    if (lang === 'javascript') {
      return `'use strict';\nconst fs = require('fs');\n\nfunction solve() {\n    const input = fs.readFileSync(0, 'utf8').trim();\n    if (!input) return;\n    // Parse input and print your answer with console.log\n}\n\nsolve();\n`;
    }
    return '-- Write your SQL query here\n';
  };

  const getStarterFor = (q, lang, mode = codeMode) => {
    const qType = q ? detectQuestionType(q) : blankIdeType;
    if (qType === 'shell') {
      return getDefaultStandardTemplate(lang);
    }
    if (qType === 'concurrency' && !q?.starterCode?.[lang]) {
      return getDefaultStandardTemplate(lang);
    }
    if (mode === 'standard' && qType !== 'sql') {
      return q?.standardStarterCode?.[lang] || getDefaultStandardTemplate(lang);
    }
    if (!q) {
      if (qType === 'sql') return '-- Write your SQL query here\n';
      if (qType === 'lld') return getDefaultStandardTemplate(lang);
      return mode === 'standard' ? getDefaultStandardTemplate(lang) : '// Write your code here\n';
    }
    const baseLang = lang.replace(/^lld_|^conc_/, '');
    return (
      q.starterCode?.[lang] ||
      q.starterCode?.[baseLang] ||
      q.starterCode?.[defaultLangForQ] ||
      Object.values(q.starterCode || {})[0] ||
      (qType === 'sql'
        ? '-- Write your SQL query here\n'
        : qType === 'lld'
          ? '// Write your class implementation here\n'
          : '// Write your solution here\n')
    );
  };

  const [codeMap, setCodeMap] = useState(() => {
    try {
      const uid = user?.id || 'guest';
      const qKey = question?.slug || question?.id || 'scratchpad';
      const saved = localStorage.getItem(`algomind_ide_draft_v3:${uid}:${qKey}:${defaultLangForQ}:${defaultModeForQ}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) return parsed;
      }
    } catch { }
    return { 'Tab-1': getStarterFor(question, defaultLangForQ, defaultModeForQ) };
  });

  // Restore saved draft when switching question, language, or mode
  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
          setCodeMap(parsed);
          return;
        }
      }
    } catch { }
    setCodeMap({ 'Tab-1': getStarterFor(question, language, codeMode) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Debounced autosave of current workspace codeMap to localStorage
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify(codeMap));
      } catch { }
    }, 400);
    return () => clearTimeout(timer);
  }, [draftKey, codeMap]);

  useEffect(() => {
    if (!allowedLanguages[language]) setLanguage(defaultLangForQ);
  }, [question?.id, allowedLanguages, defaultLangForQ, language]);

  useEffect(() => {
    setSelectedQuizOpt(null);
    setQuizSubmitted(false);
    setTestResult(null);
    setTestCases(question?.testCases || [
      { id: 1, label: 'Input 1', paramName: 'stdin', inputValue: '', expectedOutput: '' },
    ]);
    setActiveCaseIndex(0);
  }, [question?.id]);

  const [activeCaseIndex, setActiveCaseIndex] = useState(0);
  const [testCases, setTestCases] = useState(question?.testCases || [
    { id: 1, label: 'Input 1', paramName: 'stdin', inputValue: '', expectedOutput: '' },
  ]);
  const [isTestCollapsed, setIsTestCollapsed] = useState(false);

  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [submissionHistory, setSubmissionHistory] = useState([]);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  const [showMiloDrawer, setShowMiloDrawer] = useState(false);
  const [miloMessages, setMiloMessages] = useState([
    {
      role: 'assistant',
      text: question
        ? `Looking at "${question.title}", what approach or invariant are you considering first?`
        : 'Blank workspace ready. Ask me about any algorithm, bug, or code snippet.',
    },
  ]);
  const [miloInput, setMiloInput] = useState('');
  const [miloLoading, setMiloLoading] = useState(false);
  const chatBottomRef = useRef(null);

  // Unified monochrome theme tokens
  const bg = isDark ? '#09090B' : '#EDEDEF';
  const panelBg = isDark ? '#111113' : '#F5F5F7';
  const headerBg = isDark ? '#0E0E10' : '#EAEAEF';
  const border = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(9,9,11,0.10)';
  const textPri = isDark ? '#F4F4F5' : '#09090B';
  const textSec = isDark ? '#A1A1AA' : '#52525B';
  const codeSurface = isDark ? '#18181B' : '#FFFFFF';
  const chipBg = isDark ? '#18181B' : '#E4E4E7';
  const btnBg = isDark ? '#F4F4F5' : '#FFFFFF';
  const btnFg = isDark ? '#09090B' : '#18181B';
  const btnBorder = isDark ? '1px solid transparent' : `1px solid ${border}`;
  const accent = isDark ? '#A78BFA' : '#7C3AED';
  const accentBg = isDark ? 'rgba(167,139,250,0.12)' : 'rgba(124,58,237,0.08)';
  const accentBorder = isDark ? 'rgba(167,139,250,0.28)' : 'rgba(124,58,237,0.24)';
  const okColor = isDark ? '#6BBF97' : '#2F855A';
  const okBg = isDark ? 'rgba(95,168,133,0.12)' : 'rgba(47,133,90,0.09)';
  const okBorder = isDark ? 'rgba(95,168,133,0.28)' : 'rgba(47,133,90,0.24)';
  const warnColor = isDark ? '#D4A85E' : '#A16207';
  const warnBg = isDark ? 'rgba(212,168,94,0.12)' : 'rgba(161,98,7,0.09)';
  const warnBorder = isDark ? 'rgba(212,168,94,0.28)' : 'rgba(161,98,7,0.24)';
  const errColor = isDark ? '#D97777' : '#B83232';
  const errBg = isDark ? 'rgba(217,119,119,0.12)' : 'rgba(184,50,50,0.08)';
  const errBorder = isDark ? 'rgba(217,119,119,0.28)' : 'rgba(184,50,50,0.22)';

  const diffStyle = !question
    ? { background: chipBg, color: textSec, border: `1px solid ${border}` }
    : question.diff === 'Easy'
      ? { background: okBg, color: okColor, border: `1px solid ${okBorder}` }
      : question.diff === 'Medium'
        ? { background: warnBg, color: warnColor, border: `1px solid ${warnBorder}` }
        : { background: errBg, color: errColor, border: `1px solid ${errBorder}` };

  const currentCase = testCases[activeCaseIndex] || testCases[0];

  const formatRuntime = (t) => {
    if (t === undefined || t === null || t === '') return '—';
    const num = parseFloat(t);
    if (Number.isNaN(num)) return String(t);
    return `${Math.max(1, Math.round(num * 1000))} ms`;
  };

  const formatMemory = (m) => {
    if (!m) return '—';
    if (typeof m === 'string' && m.includes('MB')) return m;
    const num = parseFloat(m);
    if (Number.isNaN(num)) return String(m);
    return `${(num / 1024).toFixed(1)} MB`;
  };

  const handleRun = async () => {
    setRunning(true);
    setTestResult({ status: 'running' });

    try {
      const activeCode = codeMap[activeTab] || '';
      const activeParams = currentCase ? parseTestCaseParams(currentCase) : [];
      const activeSerialized = currentCase?.params
        ? serializeTestCaseParams(currentCase.params)
        : null;
      const activeStdin = activeSerialized
        ? activeSerialized.rawStdin
        : (currentCase?.rawStdin || (activeParams.length > 0 ? serializeTestCaseParams(activeParams).rawStdin : '') || currentCase?.inputValue || '');
      const payload = {
        code: activeCode,
        stdin: activeStdin,
        language,
        code_mode: questionType === 'sql' ? 'standard' : codeMode,
        schema: question?.schema || '',
      };

      // In problem mode with an expected output, judge strictly against the real test case
      if (!isBlankMode && currentCase && currentCase.expectedOutput !== undefined && currentCase.expectedOutput !== '') {
        payload.test_cases = [{
          label: currentCase.label || `Case ${activeCaseIndex + 1}`,
          input: currentCase.inputValue || '',
          expected: currentCase.expectedOutput,
          raw_stdin: activeStdin,
        }];
      }

      const res = await api.post('/dsa/execute-code/', payload);
      const firstCase = Array.isArray(res?.results) ? res.results[0] : null;
      const verdict = res?.verdict || (res?.compiler_error ? 'Compilation Error' : 'Executed');
      const actualOut = firstCase ? firstCase.actual : (res?.program_output ?? res?.stdout ?? '');

      setTestResult({
        status: isBlankMode && verdict === 'Accepted' ? 'Executed' : verdict,
        runtime: formatRuntime(res?.time),
        memory: formatMemory(res?.memory),
        output: actualOut || (isBlankMode ? '(no output)' : ''),
        expected: firstCase ? firstCase.expected : (currentCase?.expectedOutput || ''),
        error: res?.compiler_error || firstCase?.error || null,
        results: Array.isArray(res?.results) ? res.results : null,
        passedCount: res?.passed_count,
        totalCount: res?.total_count,
        caseIndex: activeCaseIndex,
      });
    } catch (err) {
      setTestResult({
        status: 'Error',
        runtime: '—',
        memory: '—',
        output: '',
        expected: currentCase?.expectedOutput || '',
        error: err?.detail || err?.message || 'Could not reach code runner.',
        caseIndex: activeCaseIndex,
      });
    } finally {
      setRunning(false);
    }
  };

  const handleSubmit = async () => {
    if (!question) {
      handleRun();
      return;
    }
    setSubmitting(true);
    setIsTestCollapsed(false);
    setTestResult({ status: 'running' });

    try {
      const activeCode = codeMap[activeTab] || '';
      const cases = (question.testCases || []).map((tc, i) => ({
        label: tc.label || `Case ${i + 1}`,
        input: tc.inputValue || '',
        expected: tc.expectedOutput ?? '',
        raw_stdin: tc.rawStdin || tc.inputValue || '',
      }));

      const res = await api.post('/dsa/execute-code/', {
        code: activeCode,
        stdin: cases[0]?.raw_stdin || '',
        language,
        code_mode: questionType === 'sql' ? 'standard' : codeMode,
        problem_slug: question.slug || '',
        use_full_suite: true,
        schema: question.schema || '',
        test_cases: cases,
      });

      const noLocalSuite = !question.hasSuite && cases.length > 0 && cases.every(c => c.expected === '') && (res?.total_count ?? 0) <= cases.length;
      const verdict = noLocalSuite
        ? 'Executed'
        : (res?.verdict || (res?.all_passed ? 'Accepted' : 'Wrong Answer'));
      const runtimeStr = formatRuntime(res?.time);
      const memoryStr = formatMemory(res?.memory);
      const passedAll = !noLocalSuite && Boolean(res?.all_passed);

      const newSub = {
        id: Date.now(),
        status: verdict,
        runtime: runtimeStr,
        memory: memoryStr,
        time: 'Just now',
        lang: (LANGUAGE_CONFIG[language] || allowedLanguages[language])?.label || language,
      };
      setSubmissionHistory(prev => [newSub, ...prev]);

      const firstFail = (res?.results || []).find(r => !r.passed) || (res?.results || [])[0];
      setTestResult({
        status: verdict,
        runtime: runtimeStr,
        memory: memoryStr,
        input: firstFail?.input ?? '',
        output: firstFail?.actual ?? res?.program_output ?? '',
        expected: firstFail?.expected ?? '',
        error: res?.compiler_error || firstFail?.error || null,
        results: Array.isArray(res?.results) ? res.results : null,
        passedCount: res?.passed_count ?? 0,
        totalCount: res?.total_count ?? cases.length,
        caseIndex: 0,
      });

      if (!passedAll) return;

      setShowSubmitModal(true);

      try {
        const keyTitle = (question.title || '').trim().toLowerCase();
        const keySlug = (question.slug || '').trim().toLowerCase();
        const completed = JSON.parse(localStorage.getItem('algomind_completed_questions') || '[]');
        const justDone = JSON.parse(localStorage.getItem('algomind_just_completed') || '[]');
        for (const k of [keyTitle, keySlug]) {
          if (k && !completed.includes(k)) completed.push(k);
          if (k && !justDone.includes(k)) justDone.push(k);
        }
        localStorage.setItem('algomind_completed_questions', JSON.stringify(completed));
        localStorage.setItem('algomind_just_completed', JSON.stringify(justDone));
        const arenaCacheKey = `algomind_arena_solved_${user?.id || 'guest'}`;
        const existingCache = JSON.parse(localStorage.getItem(arenaCacheKey) || '{"slugs":[],"ts":0}');
        const nextSlugs = Array.isArray(existingCache?.slugs) ? existingCache.slugs : [];
        if (keySlug && !nextSlugs.includes(keySlug)) nextSlugs.push(keySlug);
        localStorage.setItem(arenaCacheKey, JSON.stringify({ slugs: nextSlugs, ts: existingCache?.ts || Date.now() }));
      } catch { }

      api.post('/auth/award-rating/', { points: 10 }).catch(() => { });
    } catch (err) {
      setTestResult({
        status: 'Error',
        runtime: '—',
        memory: '—',
        output: '',
        expected: '',
        error: err?.detail || err?.message || 'Submission failed. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendMilo = async (presetText) => {
    const textToSend = presetText || miloInput.trim();
    if (!textToSend || miloLoading) return;

    setMiloMessages(prev => [...prev, { role: 'user', text: textToSend }]);
    if (!presetText) setMiloInput('');
    setMiloLoading(true);

    try {
      const response = await api.post('/ai/chat/', {
        message: textToSend,
        problem_title: question?.title || 'Blank Workspace',
        problem_statement: question?.statement || '',
        hints: question?.hints?.join('\n') || '',
      });

      const reply = response.response || response.message || response.reply ||
        'Focus on the core invariant first. What changes at each step as you scan the input?';

      setMiloMessages(prev => [...prev, { role: 'assistant', text: reply }]);
    } catch {
      let fallback = 'Start with the smallest possible input and trace what stays true after each step.';
      if (textToSend.toLowerCase().includes('complexity')) {
        fallback = question
          ? `Optimal complexity for ${question.title}: ${question.solution?.timeComplexity || 'O(N)'} time, ${question.solution?.spaceComplexity || 'O(1)'} space.`
          : 'Share your code snippet and I can analyze its time and space complexity.';
      } else if (textToSend.toLowerCase().includes('edge')) {
        fallback = 'Check empty input, single-element input, duplicates, and extreme values.';
      }
      setMiloMessages(prev => [...prev, { role: 'assistant', text: fallback }]);
    } finally {
      setMiloLoading(false);
      setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden select-none" style={{ background: bg, color: textPri }}>
      {/* Top Bar — 48px (6×8) */}
      <header
        className="h-12 border-b px-4 flex items-center justify-between gap-4 shrink-0"
        style={{ background: headerBg, borderColor: border }}
      >
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => setShowIDE(false)}
            className="plan-btn-flow h-8 px-2 flex items-center gap-2 rounded-lg text-xs font-medium cursor-pointer shrink-0"
            style={{ color: textSec }}
          >
            <span className="material-symbols-outlined !text-[16px]">arrow_back</span>
            <span>Problems</span>
          </button>

          <div className="h-4 w-px shrink-0" style={{ background: border }} />

          <div className="flex items-center gap-2 min-w-0">
            {question ? (
              <>
                <span className="text-xs font-mono shrink-0" style={{ color: textSec }}>
                  #{String(question.number).padStart(2, '0')}
                </span>
                <span className="text-xs font-semibold truncate max-w-[360px]" style={{ color: textPri }}>
                  {question.title}
                </span>
              </>
            ) : (
              <span className="text-xs font-semibold truncate" style={{ color: textPri }}>
                Blank Workspace
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowMiloDrawer(true)}
            className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer"
            style={{ background: chipBg, border: `1px solid ${border}`, color: textPri }}
          >
            <img src="/milo.png" alt="Milo" className="w-4 h-4 rounded-full object-cover" />
            <span>Ask Milo</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="plan-btn-flow w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            style={{ background: chipBg, border: `1px solid ${border}`, color: textSec }}
            title="Toggle theme"
          >
            <span className="material-symbols-outlined !text-[16px]">
              {isDark ? 'light_mode' : 'dark_mode'}
            </span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace (Full-width editor when no question selected) */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT PANEL — shown only when a question is selected */}
        {question && (
          <div
            className="w-1/2 flex flex-col border-r min-w-[344px] max-w-[65%]"
            style={{ background: panelBg, borderColor: border }}
          >
            {/* Tabs Bar — 40px (5×8) · Peer Solution removed, just Problem / Solution / Submissions */}
            <div
              className="h-10 border-b flex items-center justify-between px-4 shrink-0"
              style={{ background: headerBg, borderColor: border }}
            >
              <div className="flex items-center gap-2">
                {[
                  { id: 'problem', label: 'Problem' },
                  { id: 'solution', label: 'Solution' },
                  { id: 'submissions', label: 'Submissions' },
                ].map(t => {
                  const active = leftTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setLeftTab(t.id)}
                      className="h-8 px-2 rounded-lg text-xs transition-colors cursor-pointer"
                      style={{
                        color: active ? textPri : textSec,
                        fontWeight: active ? 600 : 500,
                        background: active ? chipBg : 'transparent',
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setBookmarked(!bookmarked)}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                title={bookmarked ? 'Saved' : 'Bookmark problem'}
              >
                <span
                  className="material-symbols-outlined !text-[16px]"
                  style={{ color: bookmarked ? warnColor : textSec }}
                >
                  {bookmarked ? 'bookmark' : 'bookmark_border'}
                </span>
              </button>
            </div>

            {/* Left Content — strict 8px rhythm */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 select-text custom-scrollbar">
              {leftTab === 'problem' && (
                <>
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="text-base font-headline font-bold tracking-tight" style={{ color: textPri }}>
                        {question.platform === 'codeforces' && question.contestId && question.problemIndex
                          ? `${question.contestId}${question.problemIndex}`
                          : question.platform === 'algomind'
                            ? `A${question.number}`
                            : question.number}. {question.title}
                      </h1>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="h-6 inline-flex items-center text-[11px] font-medium px-2 rounded-md" style={diffStyle}>
                        {question.diff}
                      </span>

                      {Number(question.rating) > 0 && (
                        <span
                          className="h-6 inline-flex items-center text-[11px] font-mono font-medium px-2 rounded-md"
                          style={{ background: chipBg, color: textPri, border: `1px solid ${border}` }}
                          title={question.ratingEstimated ? 'Estimated Elo' : 'Elo rating'}
                        >
                          {question.rating}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowHintModal(!showHintModal)}
                        className="h-6 inline-flex items-center gap-2 text-[11px] font-medium px-2 rounded-md cursor-pointer"
                        style={{ background: chipBg, color: textSec, border: `1px solid ${border}` }}
                      >
                        <span>Hints</span>
                      </button>

                      {Array.isArray(question.companies) && question.companies.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowCompanyModal(!showCompanyModal)}
                          className="h-6 inline-flex items-center gap-2 text-[11px] font-medium px-2 rounded-md cursor-pointer"
                          style={{ background: chipBg, color: textSec, border: `1px solid ${border}` }}
                        >
                          <span>Companies</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {showHintModal && (
                    <div className="p-4 rounded-xl space-y-2 border" style={{ background: warnBg, borderColor: warnBorder }}>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: warnColor }}>
                        Hints
                      </p>
                      <ul className="list-disc list-inside text-[13px] space-y-2" style={{ color: textPri }}>
                        {question.hints?.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {showCompanyModal && (
                    <div className="p-4 rounded-xl border space-y-2" style={{ background: codeSurface, borderColor: border }}>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: textSec }}>
                        Companies
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {question.companies?.map(c => (
                          <span
                            key={c}
                            className="text-[11px] font-medium px-2 py-1 rounded-md"
                            style={{ background: chipBg, color: textPri, border: `1px solid ${border}` }}
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {renderRichStatement(question.statement, {
                    hasExamples: Array.isArray(question.examples) && question.examples.length > 0,
                    hasConstraints: Array.isArray(question.constraints) && question.constraints.length > 0,
                    textPri,
                    textSec,
                    bodyColor: isDark ? '#E4E4E7' : '#18181B',
                    codeSurface,
                    border,
                  })}

                  {question.externalUrl && (
                    <div>
                      <a
                        href={question.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="plan-btn-flow inline-flex items-center gap-2 h-8 px-4 rounded-lg text-xs font-semibold"
                        style={{ background: btnBg, color: btnFg, border: btnBorder }}
                      >
                        <span>{question.platform === 'codeforces' ? 'Solve on Codeforces' : 'Open on LeetCode'}</span>
                        <span className="material-symbols-outlined !text-[14px]">open_in_new</span>
                      </a>
                    </div>
                  )}

                  {Array.isArray(question.examples) && question.examples.length > 0 && (
                    <div className="space-y-4">
                      {question.examples.map((ex, idx) => (
                        <div key={idx} className="space-y-2">
                          <p className="text-xs font-semibold" style={{ color: textPri }}>
                            Example {idx + 1}
                          </p>
                          <div
                            className="p-4 rounded-xl font-mono text-[13px] leading-6 space-y-2 border"
                            style={{ background: codeSurface, borderColor: border }}
                          >
                            <p><strong style={{ color: textSec }}>Input:</strong> {unescapeMd(ex.input)}</p>
                            <p><strong style={{ color: textSec }}>Output:</strong> {unescapeMd(ex.output)}</p>
                            {ex.explanation && (
                              <p><strong style={{ color: textSec }}>Explanation:</strong> {unescapeMd(ex.explanation)}</p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {Array.isArray(question.constraints) && question.constraints.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold" style={{ color: textPri }}>Constraints</p>
                      <ul className="list-disc list-inside text-xs leading-6 font-mono space-y-2" style={{ color: textSec }}>
                        {question.constraints.map((c, i) => (
                          <li key={i}>{unescapeMd(c)}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {question.quiz && (
                    <div
                      className="rounded-2xl p-4 border space-y-4"
                      style={{ background: isDark ? '#141417' : '#FFFFFF', borderColor: border }}
                    >
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: warnColor }}>
                          Quick Check
                        </p>
                        <p className="text-[13px]" style={{ color: textPri }}>
                          {question.quiz.question}
                        </p>
                      </div>

                      <div
                        className="p-4 rounded-xl font-mono text-xs border"
                        style={{ background: codeSurface, borderColor: border }}
                      >
                        <strong>Input:</strong> {question.quiz.input}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {question.quiz.options.map((opt, optIdx) => {
                          const isSelected = selectedQuizOpt === optIdx;
                          const isCorrect = optIdx === question.quiz.correctIndex;
                          let optBg = codeSurface;
                          let optBorder = border;
                          let optColor = textPri;

                          if (quizSubmitted) {
                            if (isCorrect) {
                              optBg = okBg;
                              optBorder = okBorder;
                              optColor = okColor;
                            } else if (isSelected) {
                              optBg = errBg;
                              optBorder = errBorder;
                              optColor = errColor;
                            }
                          } else if (isSelected) {
                            optBg = accentBg;
                            optBorder = accentBorder;
                            optColor = accent;
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => {
                                setSelectedQuizOpt(optIdx);
                                setQuizSubmitted(true);
                              }}
                              className="h-10 px-4 rounded-lg text-xs font-mono font-medium text-left border cursor-pointer truncate"
                              style={{ background: optBg, borderColor: optBorder, color: optColor }}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      {quizSubmitted && (
                        <p
                          className="text-xs leading-6"
                          style={{ color: selectedQuizOpt === question.quiz.correctIndex ? okColor : errColor }}
                        >
                          {selectedQuizOpt === question.quiz.correctIndex
                            ? `Correct. ${question.quiz.explanation}`
                            : `Not quite. ${question.quiz.explanation}`}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}

              {leftTab === 'solution' && (
                <div className="space-y-4">
                  <h2 className="text-base font-bold" style={{ color: textPri }}>
                    {question.solution?.approach || 'Optimal Approach'}
                  </h2>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="text-xs px-2 py-1 rounded-md border font-mono"
                      style={{ background: codeSurface, color: textPri, borderColor: border }}
                    >
                      Time: {question.solution?.timeComplexity}
                    </span>
                    <span
                      className="text-xs px-2 py-1 rounded-md border font-mono"
                      style={{ background: accentBg, color: accent, borderColor: accentBorder }}
                    >
                      Space: {question.solution?.spaceComplexity}
                    </span>
                  </div>
                  <div className="text-[13px] leading-6 whitespace-pre-line max-w-[68ch]" style={{ color: textPri }}>
                    {question.solution?.explanation}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowMiloDrawer(true);
                      handleSendMilo(`Explain the ${question.solution?.approach} approach in detail`);
                    }}
                    className="plan-btn-flow h-10 px-4 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer"
                    style={{ background: btnBg, color: btnFg, border: btnBorder }}
                  >
                    <span>Ask Milo about this approach</span>
                  </button>
                </div>
              )}

              {leftTab === 'submissions' && (
                <div className="space-y-4">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.06em]" style={{ color: textSec }}>
                    Session Attempts
                  </h2>
                  {submissionHistory.length === 0 ? (
                    <p className="text-[13px] py-8 text-center" style={{ color: textSec }}>
                      No submissions yet in this session.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {submissionHistory.map(sub => (
                        <div
                          key={sub.id}
                          className="p-4 rounded-xl border flex items-center justify-between gap-4"
                          style={{ background: codeSurface, borderColor: border }}
                        >
                          <div>
                            <span className="text-xs font-semibold" style={{ color: okColor }}>{sub.status}</span>
                            <p className="text-[11px] mt-1" style={{ color: textSec }}>{sub.lang} · {sub.time}</p>
                          </div>
                          <div className="text-right text-xs font-mono" style={{ color: textSec }}>
                            <p>{sub.runtime}</p>
                            <p>{sub.memory}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>
        )}

        {/* RIGHT PANEL: Editor + Runner */}
        <div className={`${question ? 'w-1/2' : 'w-full'} flex flex-col flex-1 min-w-0`} style={{ background: panelBg }}>
          {/* Editor Header — 40px (5×8) */}
          <div
            className="h-10 border-b flex items-center justify-between px-4 gap-2 shrink-0"
            style={{ background: headerBg, borderColor: border }}
          >
            <div className="flex items-center gap-2 min-w-0">
              {tabs.map(tab => {
                const active = activeTab === tab;
                return (
                  <div
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className="h-8 px-2 rounded-lg text-xs flex items-center gap-2 cursor-pointer"
                    style={{
                      background: active ? chipBg : 'transparent',
                      color: active ? textPri : textSec,
                      fontWeight: active ? 600 : 500,
                    }}
                  >
                    <span>{tab}</span>
                    {tabs.length > 1 && (
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          const remaining = tabs.filter(x => x !== tab);
                          setTabs(remaining);
                          setActiveTab(remaining[0]);
                        }}
                        className="text-[11px] opacity-70 hover:opacity-100"
                      >
                        ×
                      </span>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  const newTab = `Tab-${tabs.length + 1}`;
                  setTabs(prev => [...prev, newTab]);
                  setActiveTab(newTab);
                }}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-xs cursor-pointer"
                style={{ color: textSec }}
                title="New tab"
              >
                +
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isBlankMode && (
                <select
                  value={blankIdeType}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setBlankIdeType(nextType);
                    const nextLangs = getLanguagesForType(nextType);
                    setLanguage(Object.keys(nextLangs)[0]);
                  }}
                  aria-label="IDE Environment"
                  className="h-8 text-[11px] font-semibold px-2 rounded-lg border outline-none cursor-pointer"
                  style={{ background: codeSurface, borderColor: border, color: textPri }}
                >
                  <option value="dsa">DSA</option>
                  <option value="sql">SQL</option>
                  <option value="lld">LLD</option>
                  <option value="concurrency">Concurrency</option>
                  <option value="shell">Shell</option>
                </select>
              )}
              {!isBlankMode && questionType !== 'dsa' && (
                <span
                  className="h-6 px-2 rounded-md text-[11px] font-semibold uppercase tracking-wider inline-flex items-center border"
                  style={{ background: chipBg, borderColor: border, color: textPri }}
                >
                  {questionType === 'lld' ? 'LLD' : questionType === 'sql' ? 'SQL' : questionType === 'shell' ? 'Shell' : 'Conc'}
                </span>
              )}
              {questionType !== 'sql' && questionType !== 'shell' && (
                <div
                  className="h-8 p-0.5 rounded-lg border flex items-center shrink-0"
                  style={{ background: codeSurface, borderColor: border }}
                  title="Switch between function-only (LeetCode) and full stdin/stdout (Standard) mode"
                >
                  {[
                    { id: 'leetcode', label: 'LeetCode' },
                    { id: 'standard', label: 'Standard' },
                  ].map(m => {
                    const active = codeMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCodeMode(m.id)}
                        aria-pressed={active}
                        className="h-6 px-2.5 rounded-md text-[11px] cursor-pointer transition-all duration-150"
                        style={{
                          background: active ? (isDark ? '#F4F4F5' : '#09090B') : 'transparent',
                          color: active ? (isDark ? '#09090B' : '#FFFFFF') : textSec,
                          fontWeight: active ? 600 : 500,
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="h-8 text-xs font-medium px-2 rounded-lg border outline-none cursor-pointer"
                style={{ background: codeSurface, borderColor: border, color: textPri }}
              >
                {Object.entries(allowedLanguages).map(([k, cfg]) => (
                  <option key={k} value={k} style={{ background: panelBg, color: textPri }}>
                    {cfg.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleRun}
                disabled={running}
                className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-45"
                style={{ background: chipBg, color: textPri, border: `1px solid ${border}` }}
              >
                <span className="material-symbols-outlined !text-[14px]">play_arrow</span>
                <span>{running ? 'Running' : 'Run'}</span>
              </button>

              {question && (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="plan-btn-flow h-8 px-4 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-45"
                  style={{ background: btnBg, color: btnFg, border: btnBorder }}
                >
                  <span>{submitting ? 'Checking' : 'Submit'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Monaco Editor — custom app-matched theme */}
          <div className="flex-1 min-h-0 relative">
            <Editor
              height="100%"
              language={LANGUAGE_CONFIG[language].monacoLang}
              theme={isDark ? 'algomind-dark' : 'algomind-light'}
              beforeMount={defineAlgoMindMonacoThemes}
              value={codeMap[activeTab] || ''}
              onChange={(val) => setCodeMap(prev => ({ ...prev, [activeTab]: val || '' }))}
              options={{
                fontSize: 13,
                fontFamily: 'Fira Code, monospace',
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                padding: { top: 16, bottom: 16 },
                lineNumbers: 'on',
                renderLineHighlight: 'all',
                automaticLayout: true,
              }}
            />
          </div>

          {/* Test Case Runner — heights aligned to 8px (40px collapsed, 224px expanded) */}
          <div
            className="border-t shrink-0 flex flex-col"
            style={{
              height: isTestCollapsed ? '40px' : '224px',
              background: headerBg,
              borderColor: border,
            }}
          >
            <div
              className="h-10 px-4 flex items-center justify-between border-b shrink-0 cursor-pointer"
              style={{ borderColor: border }}
              onClick={() => setIsTestCollapsed(!isTestCollapsed)}
            >
              <div className="flex items-center gap-4 min-w-0">
                <span className="text-xs font-semibold shrink-0" style={{ color: textPri }}>
                  Test Cases
                </span>

                {!isTestCollapsed && (
                  <div className="flex items-center gap-2 overflow-x-auto scrollbar-none" onClick={e => e.stopPropagation()}>
                    {testCases.map((tc, idx) => {
                      const active = activeCaseIndex === idx;
                      return (
                        <div key={tc.id} className="flex items-center shrink-0">
                          <button
                            type="button"
                            onClick={() => { setActiveCaseIndex(idx); setTestResult(null); }}
                            className="h-6 px-2 rounded-md text-[11px] font-medium cursor-pointer shrink-0 flex items-center gap-1"
                            style={{
                              background: active ? chipBg : 'transparent',
                              color: active ? textPri : textSec,
                              border: `1px solid ${active ? border : 'transparent'}`,
                            }}
                          >
                            <span>{tc.label}</span>
                            {testCases.length > 1 && active && (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const next = testCases.filter((_, i) => i !== idx);
                                  setTestCases(next);
                                  setActiveCaseIndex(Math.max(0, idx - 1));
                                  setTestResult(null);
                                }}
                                className="opacity-60 hover:opacity-100 leading-none"
                                title="Remove case"
                              >
                                ×
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        const baseParams = parseTestCaseParams(currentCase).map(p => ({ name: p.name, value: '' }));
                        const serialized = serializeTestCaseParams(baseParams);
                        const newCase = {
                          id: Date.now(),
                          label: `Case ${testCases.length + 1}`,
                          ...serialized,
                          expectedOutput: '',
                          isCustom: true,
                        };
                        setTestCases(prev => [...prev, newCase]);
                        setActiveCaseIndex(testCases.length);
                        setTestResult(null);
                      }}
                      className="h-6 px-2 rounded-md text-xs cursor-pointer shrink-0"
                      style={{ color: textSec }}
                      title="Add custom test case"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); if (isTestCollapsed) setIsTestCollapsed(false); handleRun(); }}
                  disabled={running}
                  className="h-6 px-2.5 rounded-md text-[11px] font-medium cursor-pointer border disabled:opacity-50"
                  style={{ background: chipBg, color: textPri, borderColor: border }}
                >
                  {running ? 'Running' : 'Test'}
                </button>
                <span
                  className="material-symbols-outlined !text-[16px] transition-transform"
                  style={{ color: textSec, transform: isTestCollapsed ? 'rotate(180deg)' : 'none' }}
                >
                  expand_more
                </span>
              </div>
            </div>

            {!isTestCollapsed && (
              <div className="flex-1 p-4 overflow-y-auto space-y-2 font-mono text-xs select-text custom-scrollbar">
                {testResult ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-[13px] font-semibold font-sans"
                          style={{
                            color: testResult.status === 'running'
                              ? textSec
                              : (testResult.status === 'Accepted' || testResult.status === 'Executed')
                                ? okColor
                                : errColor,
                          }}
                        >
                          {testResult.status === 'running' ? 'Running...' : testResult.status}
                        </span>
                        {typeof testResult.totalCount === 'number' && testResult.totalCount > 0 && (
                          <span
                            className="text-[11px] font-mono px-2 py-0.5 rounded-md"
                            style={{
                              background: testResult.passedCount === testResult.totalCount ? okBg : errBg,
                              color: testResult.passedCount === testResult.totalCount ? okColor : errColor,
                            }}
                          >
                            {testResult.passedCount}/{testResult.totalCount} passed
                          </span>
                        )}
                      </div>
                      {testResult.status !== 'running' && (
                        <span className="text-[11px]" style={{ color: textSec }}>
                          {testResult.runtime} · {testResult.memory}
                        </span>
                      )}
                    </div>

                    {testResult.error ? (
                      <pre
                        className="p-4 rounded-xl text-xs overflow-x-auto border whitespace-pre-wrap"
                        style={{ background: errBg, color: errColor, borderColor: errBorder }}
                      >
                        {testResult.error}
                      </pre>
                    ) : testResult.status !== 'running' && (
                      <div
                        className="p-4 rounded-xl border space-y-2"
                        style={{ background: codeSurface, borderColor: border }}
                      >
                        {!isBlankMode && (
                          <p><strong style={{ color: textSec }}>Input:</strong> {testResult.input || currentCase?.inputValue}</p>
                        )}
                        <p className="whitespace-pre-wrap">
                          <strong style={{ color: textSec }}>Output:</strong>{' '}
                          <span
                            style={{
                              color: (testResult.status === 'Accepted' || testResult.status === 'Executed')
                                ? okColor
                                : errColor,
                            }}
                          >
                            {testResult.output || '(empty)'}
                          </span>
                        </p>
                        {!isBlankMode && testResult.expected !== '' && (
                          <p><strong style={{ color: textSec }}>Expected:</strong> {testResult.expected}</p>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {parseTestCaseParams(currentCase).map((param, pIdx, arr) => (
                      <div
                        key={`${currentCase?.id ?? activeCaseIndex}-${param.name}-${pIdx}`}
                        className="px-3 py-2 rounded-lg border space-y-1"
                        style={{ background: codeSurface, borderColor: border }}
                      >
                        <label
                          className="block text-[11px] font-mono font-medium"
                          style={{ color: textSec }}
                        >
                          {param.name} =
                        </label>
                        <input
                          type="text"
                          value={param.value}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            const updated = arr.map((item, i) => (i === pIdx ? { ...item, value: nextVal } : item));
                            const serialized = serializeTestCaseParams(updated);
                            setTestCases(prev => prev.map((tc, idx) => (idx === activeCaseIndex ? { ...tc, ...serialized } : tc)));
                          }}
                          className="w-full bg-transparent font-mono text-[13px] outline-none"
                          style={{ color: textPri }}
                          spellCheck={false}
                        />
                      </div>
                    ))}
                    {!isBlankMode && (
                      <div
                        className="px-3 py-2 rounded-lg border space-y-1"
                        style={{ background: codeSurface, borderColor: border }}
                      >
                        <label
                          className="block text-[11px] font-mono font-medium"
                          style={{ color: textSec }}
                        >
                          expected (optional) =
                        </label>
                        <input
                          type="text"
                          value={currentCase?.expectedOutput || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTestCases(prev => prev.map((tc, idx) => (idx === activeCaseIndex ? { ...tc, expectedOutput: val } : tc)));
                          }}
                          placeholder="Leave blank to inspect raw output"
                          className="w-full bg-transparent font-mono text-[13px] outline-none"
                          style={{ color: textPri }}
                          spellCheck={false}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Footer — 32px (4×8) */}
            <div
              className="h-8 px-4 border-t flex items-center justify-between text-[11px] shrink-0"
              style={{ background: panelBg, borderColor: border, color: textSec }}
            >
              <button
                type="button"
                onClick={() => {
                  const starter = getStarterFor(question, language, codeMode);
                  setCodeMap(prev => ({ ...prev, [activeTab]: starter }));
                }}
                className="flex items-center gap-2 hover:opacity-80 cursor-pointer"
                title="Reset code"
              >
                <span className="material-symbols-outlined !text-[14px]">refresh</span>
                <span>Reset</span>
              </button>

              <div className="flex items-center gap-4 font-mono">
                <span>Ln 1, Col 1</span>
                <span>UTF-8</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Milo Mentor Slide-Over Drawer */}
      {showMiloDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowMiloDrawer(false)} />

          <div
            className="relative w-full max-w-md h-full flex flex-col border-l shadow-2xl z-10"
            style={{ background: panelBg, borderColor: border }}
          >
            <div
              className="h-14 px-4 border-b flex items-center justify-between shrink-0"
              style={{ background: headerBg, borderColor: border }}
            >
              <div className="flex items-center gap-2">
                <img src="/milo.png" alt="Milo" className="w-8 h-8 rounded-lg object-cover border" style={{ borderColor: border }} />
                <div>
                  <h3 className="text-[13px] font-semibold" style={{ color: textPri }}>Milo</h3>
                  <p className="text-[11px]" style={{ color: textSec }}>Mentor chat</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate(question ? `/chatbot?problem=${encodeURIComponent(question.title)}` : '/chatbot')}
                  className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                  style={{ color: textSec }}
                  title="Open full chat"
                >
                  <span className="material-symbols-outlined !text-[16px]">open_in_new</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMiloDrawer(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                  style={{ color: textSec }}
                >
                  <span className="material-symbols-outlined !text-[16px]">close</span>
                </button>
              </div>
            </div>

            <div className="p-4 border-b flex gap-2 overflow-x-auto scrollbar-none shrink-0" style={{ borderColor: border }}>
              {[
                'Explain approach',
                'Give a hint',
                'Edge cases',
                'Time & space',
              ].map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleSendMilo(prompt)}
                  className="h-8 text-[11px] font-medium whitespace-nowrap px-4 rounded-lg border cursor-pointer shrink-0"
                  style={{ background: codeSurface, borderColor: border, color: textSec }}
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[13px] leading-6 select-text custom-scrollbar">
              {miloMessages.map((msg, i) => (
                <div key={i} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'assistant' && (
                    <img src="/milo.png" alt="Milo" className="w-6 h-6 rounded-md object-cover shrink-0 mt-1" />
                  )}
                  <div
                    className="p-4 rounded-xl max-w-[85%] whitespace-pre-line border"
                    style={msg.role === 'user'
                      ? { background: isDark ? '#27272A' : '#18181B', color: '#F4F4F5', borderColor: 'transparent' }
                      : { background: codeSurface, color: textPri, borderColor: border }}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              {miloLoading && (
                <div className="flex gap-2 items-center">
                  <img src="/milo.png" alt="Milo" className="w-6 h-6 rounded-md object-cover shrink-0" />
                  <div className="px-4 py-2 rounded-xl text-xs" style={{ background: codeSurface, color: textSec, border: `1px solid ${border}` }}>
                    Thinking...
                  </div>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            <div
              className="p-4 border-t shrink-0 flex items-center gap-2"
              style={{ background: headerBg, borderColor: border }}
            >
              <input
                type="text"
                value={miloInput}
                onChange={e => setMiloInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSendMilo()}
                placeholder="Ask a question..."
                className="flex-1 h-10 px-4 rounded-lg text-[13px] outline-none border"
                style={{ background: codeSurface, borderColor: border, color: textPri }}
              />
              <button
                type="button"
                onClick={() => handleSendMilo()}
                disabled={!miloInput.trim() || miloLoading}
                className="plan-btn-flow h-10 px-4 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40 shrink-0"
                style={{ background: btnBg, color: btnFg, border: btnBorder }}
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submission Accepted Modal */}
      {showSubmitModal && question && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div
            className="rounded-2xl p-6 max-w-sm w-full text-center border space-y-4"
            style={{ background: panelBg, borderColor: border }}
          >
            <div
              className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center text-base font-bold"
              style={{ background: okBg, color: okColor, border: `1px solid ${okBorder}` }}
            >
              <span className="material-symbols-outlined !text-[24px]">check</span>
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-headline font-bold" style={{ color: textPri }}>Accepted</h3>
              <p className="text-xs" style={{ color: textSec }}>
                All test cases passed. +{question.difficulty === 'Hard' ? 5 : question.difficulty === 'Medium' ? 4 : 3} rating added.
              </p>
            </div>
            <div
              className="p-4 rounded-xl font-mono text-xs border space-y-2"
              style={{ background: codeSurface, borderColor: border }}
            >
              <p><span style={{ color: textSec }}>Passed:</span> {testResult?.passedCount ?? '—'}/{testResult?.totalCount ?? '—'}</p>
              <p><span style={{ color: textSec }}>Runtime:</span> {testResult?.runtime || '—'}</p>
              <p><span style={{ color: textSec }}>Memory:</span> {testResult?.memory || '—'}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowSubmitModal(false)}
              className="plan-btn-flow w-full h-10 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ background: btnBg, color: btnFg, border: btnBorder }}
            >
              Continue
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ArenaIDE;

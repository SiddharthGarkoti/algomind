/**
 * Parse and serialize LeetCode-style multi-parameter test cases so every parameter
 * (e.g. `nums`, `target`, `s`, `k`, `listA`, `listB`, `operations`, `values`)
 * renders in its own editable input box across ArenaIDE and VersusIDE.
 */

const ASSIGN_RE = /^([a-zA-Z_]\w*)\s*=\s*([\s\S]*)$/;

function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let inStr = null;
  let buf = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inStr) {
      buf += ch;
      if (ch === '\\' && i + 1 < str.length) {
        buf += str[++i];
        continue;
      }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = ch;
      buf += ch;
      continue;
    }
    if (ch === '[' || ch === '(' || ch === '{') depth++;
    else if (ch === ']' || ch === ')' || ch === '}') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (buf.trim()) parts.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts;
}

/**
 * Returns Array<{ name: string, value: string }> for a testCase object.
 */
export function parseTestCaseParams(tc) {
  if (!tc) return [{ name: 'input', value: '' }];

  // If already edited into structured params array, preserve as-is
  if (Array.isArray(tc.params) && tc.params.length > 0) {
    return tc.params.map(p => ({ name: String(p.name || 'input'), value: String(p.value ?? '') }));
  }

  const rawParamNames = String(tc.paramName || 'input')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  const inputVal = String(tc.inputValue ?? '').trim();
  const rawStdin = String(tc.rawStdin ?? tc.raw_stdin ?? '').trim();

  // Special case: LLD design problems (`operations` + `values` on 2 lines of rawStdin)
  if (rawParamNames.length === 1 && rawParamNames[0].toLowerCase() === 'operations' && rawStdin.includes('\n')) {
    const lines = rawStdin.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    return [
      { name: 'operations', value: lines[0] || '[]' },
      { name: 'values', value: lines[1] || '[]' },
    ];
  }

  // Special case: SQL query
  if (rawParamNames.length === 1 && rawParamNames[0].toLowerCase() === 'query') {
    return [{ name: 'query', value: inputVal }];
  }

  // 1. Parse named assignments from `inputValue` (e.g. `nums = [2, 7, 11, 15], target = 9`)
  if (inputVal) {
    const chunks = splitTopLevelCommas(inputVal);
    const parsed = chunks.map(ch => {
      const m = ch.match(ASSIGN_RE);
      return m ? { name: m[1].trim(), value: m[2].trim() } : null;
    });
    if (parsed.length > 0 && parsed.every(Boolean)) {
      return parsed;
    }
  }

  // 2. If `paramName` has multiple names (e.g. "nums, target"), split rawStdin lines to match
  if (rawParamNames.length > 1) {
    const lines = rawStdin ? rawStdin.split(/\r?\n/).map(l => l.trim()).filter(Boolean) : [];
    // Handle curated header format: line0 = "4 9", line1 = "2 7 11 15"
    if (lines.length === 2 && rawParamNames.length === 2 && /^-?\d+\s+-?\d+$/.test(lines[0]) && !lines[1].startsWith('[')) {
      const targetVal = lines[0].split(/\s+/)[1];
      const arrVal = '[' + lines[1].split(/\s+/).join(', ') + ']';
      return [
        { name: rawParamNames[0], value: arrVal },
        { name: rawParamNames[1], value: targetVal },
      ];
    }
    return rawParamNames.map((name, i) => ({
      name,
      value: lines[i] !== undefined ? lines[i] : (i === 0 ? inputVal : ''),
    }));
  }

  // 3. Single parameter fallback
  return [{
    name: rawParamNames[0] || 'input',
    value: inputVal || rawStdin || '',
  }];
}

/**
 * Rebuilds `{ params, paramName, inputValue, rawStdin }` whenever any single box changes.
 */
export function serializeTestCaseParams(params) {
  const safe = (Array.isArray(params) && params.length > 0)
    ? params.map(p => ({ name: String(p.name || 'input'), value: String(p.value ?? '') }))
    : [{ name: 'input', value: '' }];

  const paramName = safe.map(p => p.name).join(', ');
  const isBare = safe.length === 1 && (safe[0].name === 'stdin' || safe[0].name === 'query');
  const inputValue = isBare
    ? safe[0].value
    : safe.map(p => `${p.name} = ${p.value}`).join(', ');
  const rawStdin = safe.map(p => p.value).join('\n');
  return { params: safe, paramName, inputValue, rawStdin };
}

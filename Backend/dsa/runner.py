"""
Universal Multi-Language Execution & Judging Engine for AlgoMind Arena & Versus IDEs.

Supports two execution modes per language:
- 'leetcode' : user writes only the function / class (e.g. `class Solution` / `class LRUCache`).
               Data structures (`ListNode`, `TreeNode`, headers) and I/O drivers are auto-injected.
- 'standard' : user writes a complete standalone program reading stdin and writing stdout.

Languages: Python 3, C++ (-std=c++14 for MinGW GCC 6.3+), Java, JavaScript (Node.js), SQL, LLD.
Fast batch execution: runs 100-1000 test cases inside ONE subprocess for LeetCode mode.
"""

import ast
import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
import time

BATCH_DELIM = '<<<__ALGOMIND_CASE__>>>'


def _sandbox_env():
    env = {'PATH': os.environ.get('PATH', '')}
    for key in ('SYSTEMROOT', 'TEMP', 'TMP', 'HOME', 'PATHEXT', 'COMSPEC'):
        if key in os.environ:
            env[key] = os.environ[key]
    return env


# ── Static Security Analysis ──────────────────────────────────────────────────
_PYTHON_BLOCKED = re.compile(
    r'import\s+os\b|import\s+subprocess\b|import\s+socket\b'
    r'|import\s+shutil\b|import\s+ctypes\b|import\s+signal\b|import\s+resource\b'
    r'|__import__\s*\(|importlib|__builtins__|__subclasses__'
    r'|\beval\s*\(|\bexec\s*\(|\bcompile\s*\('
    r'|\bopen\s*\(|\bos\s*\.\s*|\bsubprocess\s*\.\s*|\bsocket\s*\.\s*|shutil\.'
    r'|sys\s*\.\s*(?:modules|_getframe|meta_path|path_hooks|settrace|setprofile)'
    r'|pty\.|pexpect\.|multiprocessing\.',
    re.IGNORECASE,
)

_CPP_BLOCKED = re.compile(
    r'\bsystem\s*\(|\bpopen\s*\(|\bexecv[ep]?\s*\(|\bfork\s*\('
    r'|<\s*cstdlib\s*>|<\s*unistd\.h\s*>|<\s*sys/|WinExec|ShellExecute'
    r'|CreateProcess|LoadLibrary',
    re.IGNORECASE,
)

_JAVA_BLOCKED = re.compile(
    r'Runtime\.getRuntime\(\)\.exec|ProcessBuilder|System\.exit'
    r'|Class\.forName|Runtime\.exec|java\.lang\.reflect',
    re.IGNORECASE,
)

_JS_BLOCKED = re.compile(
    r'\brequire\s*\(\s*["\']child_process'
    r'|\brequire\s*\(\s*["\']os["\']|exec\s*\(|execSync\s*\(|spawnSync\s*\('
    r'|__dirname|__filename|process\.env'
    r'|\bfs\.(?:write|unlink|rm|mkdir|rmdir|rename|append|chmod|chown|copy|symlink|readdir)'
    r'|\breadFile(?:Sync)?\s*\(\s*(?!0\s*[,)])',
    re.IGNORECASE,
)


def _check_safe(code: str, lang: str):
    if lang in ('python', 'py', 'python3', 'lld_python', 'conc_python'):
        m = _PYTHON_BLOCKED.search(code)
        if m:
            return f"Blocked: unsafe pattern detected ({m.group(0).strip()!r}). System access is not allowed."
    elif lang in ('cpp', 'c++', 'c', 'lld_cpp', 'conc_cpp'):
        m = _CPP_BLOCKED.search(code)
        if m:
            return f"Blocked: unsafe C++ pattern ({m.group(0).strip()!r}). System calls are not allowed."
    elif lang in ('java', 'lld_java', 'conc_java'):
        m = _JAVA_BLOCKED.search(code)
        if m:
            return f"Blocked: unsafe Java pattern ({m.group(0).strip()!r}). Runtime exec is not allowed."
    elif lang in ('javascript', 'js', 'node'):
        m = _JS_BLOCKED.search(code)
        if m:
            return f"Blocked: unsafe JS pattern ({m.group(0).strip()!r}). Filesystem/process access is not allowed."
    elif lang in ('bash', 'sh', 'shell'):
        return "Shell/Bash execution is disabled in the server sandbox for security. Test locally or on LeetCode."
    return None


def _norm_lang(language: str) -> str:
    l = (language or 'python').lower().strip()
    if l in ('py', 'python3', 'lld_python', 'conc_python'):
        return 'python'
    if l in ('c++', 'c', 'lld_cpp', 'conc_cpp'):
        return 'cpp'
    if l in ('lld_java', 'conc_java'):
        return 'java'
    if l in ('js', 'node'):
        return 'javascript'
    if l in ('bash', 'sh', 'shell'):
        return 'bash'
    return l


def _strip_c_comments(code: str) -> str:
    s = re.sub(r'/\*[\s\S]*?\*/', '', code)
    return re.sub(r'//.*', '', s)


# ── Output Normalization & Strict Comparison ──────────────────────────────────
def _parse_loose(val: str):
    s = str(val if val is not None else '').strip()
    if not s:
        return ''
    low = s.lower()
    if low == 'true':
        return True
    if low == 'false':
        return False
    if low in ('null', 'none'):
        return None
    try:
        return json.loads(s)
    except Exception:
        pass
    try:
        return ast.literal_eval(s)
    except Exception:
        return s


def outputs_match(actual: str, expected: str, is_sql: bool = False) -> bool:
    act = str(actual if actual is not None else '').strip()
    exp = str(expected if expected is not None else '').strip()
    if exp == '':
        return True
    if act == exp:
        return True

    if is_sql:
        def norm_cells(line):
            return sorted(part.strip().lower() for part in line.split('|') if part.strip())
        exp_cells = norm_cells(exp)
        act_rows = [norm_cells(ln) for ln in act.splitlines() if '|' in ln]
        if any(row == exp_cells for row in act_rows):
            return True
        norm_act = [' | '.join(part.strip() for part in ln.split('|')) for ln in act.splitlines() if ln.strip()]
        norm_exp = ' | '.join(part.strip() for part in exp.split('|'))
        return any(norm_exp in ln or ln == norm_exp for ln in norm_act)

    pa = _parse_loose(act)
    pe = _parse_loose(exp)
    if type(pa) is bool and type(pe) is bool:
        return pa == pe
    if isinstance(pa, (int, float)) and isinstance(pe, (int, float)) and not isinstance(pa, bool) and not isinstance(pe, bool):
        return abs(pa - pe) < 1e-6
    if pa == pe:
        return True

    if isinstance(pa, list) and isinstance(pe, list):
        if len(pa) == len(pe) and all(isinstance(x, list) for x in pa) and all(isinstance(x, list) for x in pe):
            try:
                sa = sorted(tuple(sorted(x)) for x in pa)
                se = sorted(tuple(sorted(x)) for x in pe)
                if sa == se:
                    return True
            except Exception:
                pass
        if len(pa) == len(pe) and len(pa) == 2 and all(isinstance(x, int) for x in pa) and all(isinstance(x, int) for x in pe):
            if sorted(pa) == sorted(pe):
                return True

    return act.lower() == exp.lower()


# ── Signature Parsers ─────────────────────────────────────────────────────────
def _parse_python_method(code: str):
    if 'class LRUCache' in code and '__main__' not in code:
        return ('__lru__', 'lru', [])
    if 'class MinStack' in code and '__main__' not in code:
        return ('__design__', 'MinStack', [])
    if 'class Solution' not in code:
        return None
    m = re.search(r'def\s+([a-zA-Z_]\w*)\s*\(\s*self(?:\s*,\s*([^)]*))?\)', code)
    if not m:
        return None
    name = m.group(1)
    params_raw = (m.group(2) or '').strip()
    params = []
    if params_raw:
        # Handle bracketed type hints like list[list[int]]
        depth = 0
        buf = ''
        parts = []
        for ch in params_raw:
            if ch in '([{':
                depth += 1
            elif ch in ')]}':
                depth -= 1
            if ch == ',' and depth == 0:
                parts.append(buf)
                buf = ''
            else:
                buf += ch
        if buf.strip():
            parts.append(buf)
        for p in parts:
            p = p.strip()
            if not p:
                continue
            sp = p.split(':', 1)
            pname = sp[0].strip()
            ptype = sp[1].strip().split('=')[0].strip().lower() if len(sp) > 1 else ''
            params.append((pname, ptype))
    return (name, 'solution', params)


def _parse_js_method(code: str):
    if 'class LRUCache' in code and 'console.log' not in code:
        return ('__lru__', 'lru', [])
    if 'console.log(' in code or 'process.stdin' in code:
        return None
    m = re.search(r'var\s+([a-zA-Z_]\w*)\s*=\s*function\s*\(([^)]*)\)', code)
    if not m:
        m = re.search(r'function\s+([a-zA-Z_]\w*)\s*\(([^)]*)\)', code)
    if not m:
        return None
    name = m.group(1)
    params = [p.strip() for p in (m.group(2) or '').split(',') if p.strip()]
    return (name, 'fn', params)


def _parse_cpp_method(code: str):
    clean = _strip_c_comments(code)
    if 'int main' in clean or re.search(r'\bmain\s*\(', clean):
        return None
    if 'class LRUCache' in clean:
        return ('__lru__', 'LRUCache', [])
    if 'class Solution' not in clean:
        return None
    m = re.search(
        r'\b(vector\s*<\s*vector\s*<\s*int\s*>\s*>|vector\s*<\s*string\s*>|vector\s*<\s*int\s*>|'
        r'ListNode\s*\*|TreeNode\s*\*|string|bool|long\s+long|double|int|char)\s+'
        r'([a-zA-Z_]\w*)\s*\(([^)]*)\)',
        clean,
    )
    if not m:
        return None
    ret_type = re.sub(r'\s+', ' ', m.group(1).strip())
    name = m.group(2).strip()
    params_raw = m.group(3).strip()
    params = []
    if params_raw:
        depth = 0
        buf = ''
        parts = []
        for ch in params_raw:
            if ch == '<':
                depth += 1
            elif ch == '>':
                depth -= 1
            if ch == ',' and depth == 0:
                parts.append(buf)
                buf = ''
            else:
                buf += ch
        if buf.strip():
            parts.append(buf)
        for p in parts:
            p = p.strip().replace('&', ' ').replace('const ', '')
            tokens = p.split()
            if tokens:
                params.append((' '.join(tokens[:-1]).strip(), tokens[-1]))
    return (name, ret_type, params)


def _parse_java_method(code: str):
    clean = _strip_c_comments(code)
    if 'public static void main' in clean:
        return None
    if 'class LRUCache' in clean:
        return ('__lru__', 'LRUCache', [])
    if 'class Solution' not in clean:
        return None
    m = re.search(
        r'public\s+(List<List<Integer>>|List<String>|int\[\]\[\]|int\[\]|String\[\]|ListNode|TreeNode|String|boolean|long|double|int|char)\s+'
        r'([a-zA-Z_]\w*)\s*\(([^)]*)\)',
        clean,
    )
    if not m:
        return None
    ret_type = m.group(1).strip()
    name = m.group(2).strip()
    params_raw = m.group(3).strip()
    params = []
    if params_raw:
        depth = 0
        buf = ''
        parts = []
        for ch in params_raw:
            if ch == '<':
                depth += 1
            elif ch == '>':
                depth -= 1
            if ch == ',' and depth == 0:
                parts.append(buf)
                buf = ''
            else:
                buf += ch
        if buf.strip():
            parts.append(buf)
        for p in parts:
            tokens = p.strip().split()
            if len(tokens) >= 2:
                params.append((tokens[0], tokens[1]))
    return (name, ret_type, params)


# ── Auto-Generated Drivers (single & batch modes) ─────────────────────────────
_PYTHON_HELPERS = r"""
import sys as _sys, json as _json, ast as _ast, re as _re
from collections import deque as _deque

class _ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

class _TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def _to_linked(vals):
    d = _ListNode(0); c = d
    for v in (vals or []):
        c.next = _ListNode(v); c = c.next
    return d.next

def _from_linked(head):
    out = []; seen = set(); c = head
    while c is not None and id(c) not in seen:
        seen.add(id(c)); out.append(c.val); c = c.next
    return out

def _to_tree(vals):
    if not vals or vals[0] is None:
        return None
    root = _TreeNode(vals[0])
    q = _deque([root]); i = 1
    while q and i < len(vals):
        node = q.popleft()
        if i < len(vals) and vals[i] is not None:
            node.left = _TreeNode(vals[i]); q.append(node.left)
        i += 1
        if i < len(vals) and vals[i] is not None:
            node.right = _TreeNode(vals[i]); q.append(node.right)
        i += 1
    return root

def _from_tree(root):
    if root is None: return []
    out = []; q = _deque([root])
    while q:
        n = q.popleft()
        if n is None: out.append(None)
        else:
            out.append(n.val); q.append(n.left); q.append(n.right)
    while out and out[-1] is None: out.pop()
    return out

def _fmt_out(val):
    if hasattr(val, 'val') and hasattr(val, 'next'):
        return _json.dumps(_from_linked(val))
    if hasattr(val, 'val') and hasattr(val, 'left') and hasattr(val, 'right'):
        return _json.dumps(_from_tree(val))
    if isinstance(val, bool):
        return 'true' if val else 'false'
    if isinstance(val, (list, dict)) or val is None:
        return _json.dumps(val)
    return str(val)

def _parse_int_list(line):
    line = line.strip()
    if line.startswith('['): return _json.loads(line)
    if not line: return []
    return [int(x) for x in line.split()]

def _is_str_type(pt):
    return pt in ('str', 'string') or ('str' in pt and 'list' not in pt and 'dict' not in pt and 'tuple' not in pt)

def _build_args(raw, param_names, param_types):
    n_params = len(param_names)
    if n_params == 0:
        return []
    raw_stripped = raw.replace('\r\n', '\n')
    if n_params == 1 and (_is_str_type(param_types[0]) or (param_types[0] == '' and param_names[0] in ('s', 'word', 'text'))):
        s = raw_stripped.strip('\n')
        if len(s) >= 2 and s[0] == s[-1] and s[0] in ('"', "'"):
            return [s[1:-1]]
        return [s]
    if not raw_stripped.strip():
        return []
    lines = [ln.strip() for ln in raw_stripped.splitlines() if ln.strip()]
    if n_params == 1 and (param_names[0] == 'head' or 'listnode' in param_types[0]):
        if len(lines) == 1 and _re.match(r'^0$', lines[0]):
            return [None]
        arr = _parse_int_list(lines[1]) if (len(lines) >= 2 and _re.match(r'^\d+$', lines[0])) else _parse_int_list(lines[0])
        return [_to_linked(arr)]
    if n_params == 1 and (param_names[0] == 'root' or 'treenode' in param_types[0]):
        return [_to_tree(_json.loads(lines[0]))]
    if n_params == 2 and len(lines) == 2:
        fn = lines[0].split()
        if len(fn) == 2 and all(_re.match(r'^-?\d+$', x) for x in fn) and not (param_types[0] == 'int' and param_types[1] == 'int'):
            return [_parse_int_list(lines[1]), int(fn[1])]
    if n_params == 2 and len(lines) == 1:
        fn = lines[0].split()
        if len(fn) == 2 and all(_re.match(r'^-?\d+$', x) for x in fn):
            return [int(fn[0]), int(fn[1])]
    if n_params == 1 and len(lines) == 2 and _re.match(r'^\d+$', lines[0]):
        return [_parse_int_list(lines[1])]
    args = []
    for i, ln in enumerate(lines):
        pt = param_types[i] if i < len(param_types) else ''
        if _is_str_type(pt):
            if len(ln) >= 2 and ln[0] == ln[-1] and ln[0] in ('"', "'"):
                args.append(ln[1:-1])
            else:
                args.append(ln)
            continue
        try:
            val = _json.loads(ln)
        except Exception:
            try:
                val = _ast.literal_eval(ln)
            except Exception:
                val = ln
        if 'listnode' in pt and isinstance(val, list):
            val = _to_linked(val)
        elif 'treenode' in pt and isinstance(val, list):
            val = _to_tree(val)
        args.append(val)
    return args

def _run_one(_raw, _mode, _method_name, _pnames, _ptypes):
    if _mode == 'lru':
        _lines = [ln.strip() for ln in _raw.splitlines() if ln.strip()]
        _ops = _json.loads(_lines[0])
        _vals = _json.loads(_lines[1])
        _obj = None; _res = []
        for _op, _arg in zip(_ops, _vals):
            if _op == 'LRUCache':
                _obj = LRUCache(*_arg); _res.append(None)
            else:
                _res.append(getattr(_obj, _op)(*_arg))
        return _json.dumps(_res)
    if _mode == 'MinStack':
        _lines = [ln.strip() for ln in _raw.splitlines() if ln.strip()]
        _ops = _json.loads(_lines[0]); _vals = _json.loads(_lines[1])
        _obj = None; _res = []
        for _op, _arg in zip(_ops, _vals):
            if _op == 'MinStack': _obj = MinStack(); _res.append(None)
            else: _res.append(getattr(_obj, _op)(*_arg))
        return _json.dumps(_res)
    _sol = Solution()
    _method = getattr(_sol, _method_name)
    _args = _build_args(_raw, _pnames, _ptypes)
    _out = _method(*_args) if _args else _method()
    if _out is None and _pnames and (_pnames[0] == 'head' or (_ptypes and 'listnode' in _ptypes[0])):
        return '[]'
    return _fmt_out(_out)
"""


def _build_python_code(code: str, batch: bool = False) -> tuple:
    info = _parse_python_method(code)
    if not info or '__main__' in code:
        return code, False
    name, mode, params = info
    names = [p[0] for p in params]
    types = [p[1] for p in params]
    prefix = ''
    if 'ListNode' in code and 'class ListNode' not in code:
        prefix += 'class ListNode:\n    def __init__(self, val=0, next=None):\n        self.val = val\n        self.next = next\n\n'
    if 'TreeNode' in code and 'class TreeNode' not in code:
        prefix += 'class TreeNode:\n    def __init__(self, val=0, left=None, right=None):\n        self.val = val\n        self.left = left\n        self.right = right\n\n'
    if batch:
        tail = f"""
if __name__ == '__main__':
    _payload = _json.loads(_sys.stdin.read())
    _results = []
    for _item in _payload:
        _t0 = __import__('time').perf_counter()
        try:
            _out = _run_one(_item, {mode!r}, {name!r}, {names!r}, {types!r})
            _results.append({{'ok': True, 'out': _out, 'err': None, 't': round(__import__('time').perf_counter() - _t0, 6)}})
        except Exception as _e:
            _results.append({{'ok': False, 'out': '', 'err': type(_e).__name__ + ': ' + str(_e), 't': round(__import__('time').perf_counter() - _t0, 6)}})
    print({BATCH_DELIM!r} + _json.dumps(_results))
"""
    else:
        tail = f"""
if __name__ == '__main__':
    print(_run_one(_sys.stdin.read(), {mode!r}, {name!r}, {names!r}, {types!r}))
"""
    return prefix + code + '\n' + _PYTHON_HELPERS + tail, True


def _build_js_code(code: str, batch: bool = False) -> tuple:
    info = _parse_js_method(code)
    if not info:
        return code, False
    name, mode, params = info
    helpers = f"""
const __fs = require('fs');
function __ListNode(val, next) {{ this.val = (val===undefined ? 0 : val); this.next = (next===undefined ? null : next); }}
function __TreeNode(val, left, right) {{ this.val = (val===undefined ? 0 : val); this.left = (left===undefined ? null : left); this.right = (right===undefined ? null : right); }}
function __toList(arr) {{ const d = new __ListNode(0); let c = d; for (const v of (arr||[])) {{ c.next = new __ListNode(v); c = c.next; }} return d.next; }}
function __fromList(head) {{ const o = []; let c = head; const s = new Set(); while (c && !s.has(c)) {{ s.add(c); o.push(c.val); c = c.next; }} return o; }}
function __toTree(arr) {{
  if (!arr || arr.length === 0 || arr[0] === null) return null;
  const root = new __TreeNode(arr[0]); const q = [root]; let i = 1;
  while (q.length && i < arr.length) {{
    const n = q.shift();
    if (i < arr.length && arr[i] !== null) {{ n.left = new __TreeNode(arr[i]); q.push(n.left); }} i++;
    if (i < arr.length && arr[i] !== null) {{ n.right = new __TreeNode(arr[i]); q.push(n.right); }} i++;
  }}
  return root;
}}
function __parseIntArr(line) {{ line = (line||'').trim(); if (line.startsWith('[')) return JSON.parse(line); if (!line) return []; return line.split(/\\s+/).map(Number); }}
function __fmt(v) {{
  if (v && typeof v === 'object' && 'val' in v && 'next' in v) return JSON.stringify(__fromList(v));
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v) || v === null) return JSON.stringify(v);
  return String(v);
}}
function __runOne(__raw) {{
  const __mode = {json.dumps(mode)};
  if (__mode === 'lru') {{
    const lines = __raw.split(/\\r?\\n/).map(x => x.trim()).filter(Boolean);
    const ops = JSON.parse(lines[0]); const vals = JSON.parse(lines[1]);
    let obj = null; const res = [];
    for (let i = 0; i < ops.length; i++) {{
      if (ops[i] === 'LRUCache') {{ obj = new LRUCache(...vals[i]); res.push(null); }}
      else {{ const r = obj[ops[i]](...vals[i]); res.push(r === undefined ? null : r); }}
    }}
    return JSON.stringify(res);
  }}
  const lines = __raw ? __raw.split(/\\r?\\n/).map(x => x.trim()).filter(Boolean) : [];
  const params = {json.dumps(params)};
  let args = [];
  if (params.length === 1 && (params[0] === 's' || params[0] === 'str')) {{
    let s = lines[0] || '';
    if (s.length >= 2 && ((s[0]==='"' && s[s.length-1]==='"') || (s[0]==="'" && s[s.length-1]==="'"))) s = s.slice(1,-1);
    args = [s];
  }} else if (params.length === 1 && params[0] === 'head') {{
    const arr = (lines.length === 1 && lines[0] === '0')
      ? []
      : (lines.length >= 2 && /^\\d+$/.test(lines[0])) ? __parseIntArr(lines[1]) : __parseIntArr(lines[0] || '[]');
    args = [__toList(arr)];
  }} else if (params.length === 1 && params[0] === 'root') {{
    args = [__toTree(JSON.parse(lines[0] || '[]'))];
  }} else if (params.length === 2 && lines.length === 2 && /^\\-?\\d+\\s+\\-?\\d+$/.test(lines[0])) {{
    const target = Number(lines[0].split(/\\s+/)[1]);
    args = [__parseIntArr(lines[1]), target];
  }} else if (params.length === 1 && lines.length === 2 && /^\\d+$/.test(lines[0])) {{
    args = [__parseIntArr(lines[1])];
  }} else {{
    for (const ln of lines) {{
      try {{ args.push(JSON.parse(ln)); }} catch {{ args.push(ln); }}
    }}
  }}
  const __out = {name}(...args);
  if (__out === null && params.length >= 1 && params[0] === 'head') return '[]';
  return __fmt(__out);
}}
"""
    if batch:
        tail = f"""
const __payload = JSON.parse(__fs.readFileSync(0, 'utf8'));
const __results = __payload.map(item => {{
  const t0 = Date.now();
  try {{ return {{ ok: true, out: __runOne(item), err: null, t: (Date.now() - t0) / 1000 }}; }}
  catch (e) {{ return {{ ok: false, out: '', err: String(e), t: (Date.now() - t0) / 1000 }}; }}
}});
console.log({json.dumps(BATCH_DELIM)} + JSON.stringify(__results));
"""
    else:
        tail = "\nconsole.log(__runOne(__fs.readFileSync(0, 'utf8').trim()));\n"
    return code + '\n' + helpers + tail, True


def _build_cpp_code(code: str, batch_file: str = None) -> str:
    info = _parse_cpp_method(code)
    if not info:
        return code
    name, ret_type, params = info
    uncommented = _strip_c_comments(code)

    headers = """#include <iostream>
#include <vector>
#include <string>
#include <unordered_map>
#include <unordered_set>
#include <map>
#include <set>
#include <queue>
#include <stack>
#include <deque>
#include <list>
#include <algorithm>
#include <climits>
#include <cmath>
#include <sstream>
#include <numeric>
#include <cctype>
#include <fstream>
#include <streambuf>
using namespace std;

"""
    if 'ListNode' in uncommented and not re.search(r'\bstruct\s+ListNode\s*\{', uncommented):
        headers += "struct ListNode { int val; ListNode *next; ListNode(int x) : val(x), next(nullptr) {} };\n"
    if 'TreeNode' in uncommented and not re.search(r'\bstruct\s+TreeNode\s*\{', uncommented):
        headers += "struct TreeNode { int val; TreeNode *left; TreeNode *right; TreeNode(int x) : val(x), left(nullptr), right(nullptr) {} };\n"

    if ret_type == 'LRUCache':
        driver = r"""
int main() {
    string opsLine, valsLine;
    getline(cin, opsLine); getline(cin, valsLine);
    vector<string> ops;
    for (size_t i = 0; i < opsLine.size(); i++) {
        if (opsLine[i] == '"') {
            size_t j = opsLine.find('"', i + 1);
            if (j != string::npos) { ops.push_back(opsLine.substr(i + 1, j - i - 1)); i = j; }
        }
    }
    vector<vector<int>> vals; vector<int> cur; bool inInner = false; string num;
    for (size_t i = 0; i < valsLine.size(); i++) {
        char ch = valsLine[i];
        if (ch == '[') { if (inInner) cur.clear(); inInner = true; }
        else if (ch == '-' || isdigit(ch)) { num += ch; }
        else {
            if (!num.empty()) { cur.push_back(stoi(num)); num.clear(); }
            if (ch == ']' && inInner) { vals.push_back(cur); cur.clear(); inInner = false; }
        }
    }
    LRUCache* obj = nullptr;
    cout << "[";
    for (size_t i = 0; i < ops.size() && i < vals.size(); i++) {
        if (i) cout << ", ";
        if (ops[i] == "LRUCache") { obj = new LRUCache(vals[i][0]); cout << "null"; }
        else if (ops[i] == "put") { obj->put(vals[i][0], vals[i][1]); cout << "null"; }
        else if (ops[i] == "get") { cout << obj->get(vals[i][0]); }
    }
    cout << "]" << endl;
    return 0;
}
"""
        return headers + code + '\n' + driver

    helpers_cpp = r"""
static vector<int> _parseVecInt(const string& line) {
    vector<int> out;
    string num;
    for (size_t i = 0; i < line.size(); ++i) {
        char c = line[i];
        if (c == '-' || isdigit((unsigned char)c)) num += c;
        else if (!num.empty()) { out.push_back(stoi(num)); num.clear(); }
    }
    if (!num.empty()) out.push_back(stoi(num));
    return out;
}
static vector<vector<int>> _parseVecVecInt(const string& line) {
    vector<vector<int>> out; vector<int> cur; bool inside = false; string num;
    for (size_t i = 0; i < line.size(); ++i) {
        char c = line[i];
        if (c == '[') { if (inside) cur.clear(); inside = true; }
        else if (c == '-' || isdigit((unsigned char)c)) num += c;
        else {
            if (!num.empty()) { cur.push_back(stoi(num)); num.clear(); }
            if (c == ']' && inside) { out.push_back(cur); cur.clear(); inside = false; }
        }
    }
    return out;
}
static vector<string> _parseVecStr(const string& line) {
    vector<string> out;
    for (size_t i = 0; i < line.size(); ++i) {
        if (line[i] == '"') {
            size_t j = line.find('"', i + 1);
            if (j != string::npos) { out.push_back(line.substr(i + 1, j - i - 1)); i = j; }
        }
    }
    return out;
}
static string _trimCr(string s) {
    while (!s.empty() && (s.back() == '\r' || s.back() == '\n')) s.pop_back();
    if (s.size() >= 2 && s.front() == '"' && s.back() == '"') return s.substr(1, s.size() - 2);
    return s;
}
"""
    if 'ListNode' in uncommented:
        helpers_cpp += """static ListNode* _toList(const vector<int>& a) {
    ListNode d(0); ListNode* c = &d;
    for (int v : a) { c->next = new ListNode(v); c = c->next; }
    return d.next;
}
"""

    if ret_type == 'bool':
        print_expr = 'cout << (res ? "true" : "false") << endl;'
    elif 'vector<vector<int>>' in ret_type.replace(' ', ''):
        print_expr = (
            'cout << "["; for (size_t i=0;i<res.size();i++){ if(i) cout<<", "; cout<<"["; '
            'for(size_t j=0;j<res[i].size();j++){ if(j) cout<<", "; cout<<res[i][j]; } cout<<"]"; } cout << "]" << endl;'
        )
    elif 'vector<string>' in ret_type.replace(' ', ''):
        print_expr = (
            'cout << "["; for (size_t i=0;i<res.size();i++){ if(i) cout<<", "; cout<<"\\""<<res[i]<<"\\""; } cout << "]" << endl;'
        )
    elif 'vector<int>' in ret_type.replace(' ', ''):
        print_expr = (
            'cout << "["; for (size_t i=0;i<res.size();i++){ if(i) cout<<", "; cout<<res[i]; } cout << "]" << endl;'
        )
    elif 'ListNode' in ret_type:
        print_expr = (
            'cout << "["; bool first=true; for(ListNode* p=res;p;p=p->next){ if(!first) cout<<", "; first=false; cout<<p->val; } cout << "]" << endl;'
        )
    else:
        print_expr = 'cout << res << endl;'

    p_types = [p[0].replace(' ', '') for p in params]
    if p_types == ['vector<int>']:
        body = f"""
    string l1, l2; if (!getline(cin, l1)) return 0;
    vector<int> a;
    if (l1.find('[') != string::npos) a = _parseVecInt(l1);
    else if (getline(cin, l2) && !l2.empty()) a = _parseVecInt(l2);
    else a = _parseVecInt(l1);
    auto res = sol.{name}(a);
    {print_expr}"""
    elif p_types == ['vector<int>', 'int'] or p_types == ['vector<int>', 'longlong']:
        body = f"""
    string l1, l2; if (!getline(cin, l1)) return 0; getline(cin, l2);
    vector<int> a; long long t = 0;
    if (l1.find('[') != string::npos) {{ a = _parseVecInt(l1); t = l2.empty() ? 0 : stoll(l2); }}
    else {{ vector<int> hdr = _parseVecInt(l1); t = hdr.size() >= 2 ? hdr[1] : 0; a = _parseVecInt(l2); }}
    auto res = sol.{name}(a, t);
    {print_expr}"""
    elif p_types == ['vector<int>', 'vector<int>']:
        body = f"""
    string l1, l2; if (!getline(cin, l1)) return 0; getline(cin, l2);
    vector<int> a = _parseVecInt(l1), b = _parseVecInt(l2);
    auto res = sol.{name}(a, b);
    {print_expr}"""
    elif p_types == ['vector<vector<int>>']:
        body = f"""
    string l1; if (!getline(cin, l1)) return 0;
    vector<vector<int>> a = _parseVecVecInt(l1);
    auto res = sol.{name}(a);
    {print_expr}"""
    elif p_types == ['vector<string>']:
        body = f"""
    string l1; if (!getline(cin, l1)) return 0;
    vector<string> a = _parseVecStr(l1);
    auto res = sol.{name}(a);
    {print_expr}"""
    elif p_types == ['string']:
        body = f"""
    string s; getline(cin, s); s = _trimCr(s);
    auto res = sol.{name}(s);
    {print_expr}"""
    elif p_types == ['string', 'string']:
        body = f"""
    string a, b; getline(cin, a); getline(cin, b); a = _trimCr(a); b = _trimCr(b);
    auto res = sol.{name}(a, b);
    {print_expr}"""
    elif p_types == ['string', 'int']:
        body = f"""
    string a, b; getline(cin, a); getline(cin, b); a = _trimCr(a); int k = b.empty() ? 0 : stoi(b);
    auto res = sol.{name}(a, k);
    {print_expr}"""
    elif p_types == ['int'] or p_types == ['longlong']:
        body = f"""
    long long n; if (!(cin >> n)) return 0;
    auto res = sol.{name}(n);
    {print_expr}"""
    elif p_types == ['int', 'int'] or p_types == ['longlong', 'longlong']:
        body = f"""
    long long a, b; if (!(cin >> a >> b)) return 0;
    auto res = sol.{name}(a, b);
    {print_expr}"""
    elif p_types == ['ListNode*']:
        body = f"""
    string l1, l2; if (!getline(cin, l1)) return 0;
    vector<int> a;
    if (l1.find('[') != string::npos) a = _parseVecInt(l1);
    else if (getline(cin, l2) && !l2.empty()) a = _parseVecInt(l2);
    else if (l1 != "0" && l1 != "0\\r") a = _parseVecInt(l1);
    auto res = sol.{name}(_toList(a));
    {print_expr}"""
    else:
        body = 'cout << "Unsupported C++ signature for auto-driver; switch to Standard mode and add int main()." << endl;'

    if batch_file:
        safe_path = batch_file.replace('\\', '\\\\')
        return headers + helpers_cpp + code + f"""
static int _runSingleCase(Solution& sol) {{
{body}
    return 0;
}}
int main() {{
    Solution sol;
    ifstream _fin("{safe_path}");
    string _all((istreambuf_iterator<char>(_fin)), istreambuf_iterator<char>());
    string _sep = "{BATCH_DELIM}";
    size_t _pos = 0;
    streambuf* _origIn = cin.rdbuf();
    streambuf* _origOut = cout.rdbuf();
    bool _first = true;
    while (true) {{
        size_t _next = _all.find(_sep, _pos);
        string _chunk = (_next == string::npos) ? _all.substr(_pos) : _all.substr(_pos, _next - _pos);
        if (_next == string::npos && _chunk.empty()) break;
        istringstream _iss(_chunk);
        ostringstream _oss;
        cin.clear();
        cin.rdbuf(_iss.rdbuf());
        cout.rdbuf(_oss.rdbuf());
        _runSingleCase(sol);
        cout.rdbuf(_origOut);
        if (!_first) cout << "\\n{BATCH_DELIM}\\n";
        _first = false;
        string _res = _oss.str();
        while (!_res.empty() && (_res.back() == '\\r' || _res.back() == '\\n')) _res.pop_back();
        cout << _res;
        if (_next == string::npos) break;
        _pos = _next + _sep.size();
    }}
    cin.rdbuf(_origIn);
    return 0;
}}
"""
    return headers + helpers_cpp + code + f"\nint main() {{\n    Solution sol;\n{body}\n    return 0;\n}}\n"


def _build_java_code(code: str, batch_file: str = None) -> str:
    info = _parse_java_method(code)
    if not info:
        return code
    name, ret_type, params = info
    uncommented = _strip_c_comments(code)

    headers = "import java.util.*;\nimport java.io.*;\n\n"
    if 'ListNode' in uncommented and 'class ListNode' not in uncommented:
        headers += "class ListNode { int val; ListNode next; ListNode(int x) { val = x; } }\n"
    if 'TreeNode' in uncommented and 'class TreeNode' not in uncommented:
        headers += "class TreeNode { int val; TreeNode left, right; TreeNode(int x) { val = x; } }\n"

    if ret_type == 'LRUCache':
        driver = r"""
class Main {
    public static void main(String[] args) throws Exception {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        String opsLine = br.readLine();
        String valsLine = br.readLine();
        List<String> ops = new ArrayList<>();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"([^\"]+)\"").matcher(opsLine == null ? "" : opsLine);
        while (m.find()) ops.add(m.group(1));
        List<int[]> vals = new ArrayList<>();
        java.util.regex.Matcher bm = java.util.regex.Pattern.compile("\\[([\\d,\\s-]*)\\]").matcher(
            valsLine != null && valsLine.length() >= 2 ? valsLine.substring(1, valsLine.length() - 1) : ""
        );
        while (bm.find()) {
            String inner = bm.group(1).trim();
            if (inner.isEmpty()) vals.add(new int[0]);
            else {
                String[] parts = inner.split(",");
                int[] arr = new int[parts.length];
                for (int i = 0; i < parts.length; i++) arr[i] = Integer.parseInt(parts[i].trim());
                vals.add(arr);
            }
        }
        LRUCache obj = null;
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < ops.size() && i < vals.size(); i++) {
            if (i > 0) sb.append(", ");
            if (ops.get(i).equals("LRUCache")) { obj = new LRUCache(vals.get(i)[0]); sb.append("null"); }
            else if (ops.get(i).equals("put")) { obj.put(vals.get(i)[0], vals.get(i)[1]); sb.append("null"); }
            else if (ops.get(i).equals("get")) { sb.append(obj.get(vals.get(i)[0])); }
        }
        sb.append("]");
        System.out.println(sb.toString());
    }
}
"""
        return headers + code + '\n' + driver

    helpers_java = r"""
    static int[] _parseIntArr(String line) {
        if (line == null) return new int[0];
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("-?\\d+").matcher(line);
        List<Integer> list = new ArrayList<>();
        while (m.find()) list.add(Integer.parseInt(m.group()));
        int[] out = new int[list.size()];
        for (int i = 0; i < list.size(); i++) out[i] = list.get(i);
        return out;
    }
    static int[][] _parseInt2D(String line) {
        if (line == null) return new int[0][0];
        List<int[]> rows = new ArrayList<>();
        String body = line.trim();
        if (body.length() >= 2 && body.startsWith("[") && body.endsWith("]")) body = body.substring(1, body.length() - 1);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\[([^\\]]*)\\]").matcher(body);
        while (m.find()) rows.add(_parseIntArr(m.group(1)));
        return rows.toArray(new int[0][]);
    }
    static String[] _parseStrArr(String line) {
        if (line == null) return new String[0];
        List<String> out = new ArrayList<>();
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("\"([^\"]*)\"").matcher(line);
        while (m.find()) out.add(m.group(1));
        return out.toArray(new String[0]);
    }
    static String _trimStr(String s) {
        if (s == null) return "";
        s = s.replace("\r", "");
        if (s.length() >= 2 && s.startsWith("\"") && s.endsWith("\"")) return s.substring(1, s.length() - 1);
        return s;
    }
"""

    if ret_type == 'boolean':
        print_stmt = 'System.out.println(res ? "true" : "false");'
    elif ret_type == 'int[]':
        print_stmt = 'System.out.println(Arrays.toString(res));'
    elif ret_type == 'int[][]':
        print_stmt = 'System.out.println(Arrays.deepToString(res));'
    elif ret_type == 'List<List<Integer>>':
        print_stmt = 'System.out.println(res.toString());'
    elif ret_type == 'List<String>':
        print_stmt = (
            'StringBuilder _sb = new StringBuilder("["); for (int _i=0;_i<res.size();_i++){'
            'if(_i>0) _sb.append(", "); _sb.append("\\"").append(res.get(_i)).append("\\""); } '
            '_sb.append("]"); System.out.println(_sb.toString());'
        )
    elif ret_type == 'String[]':
        print_stmt = (
            'StringBuilder _sb = new StringBuilder("["); for (int _i=0;_i<res.length;_i++){'
            'if(_i>0) _sb.append(", "); _sb.append("\\"").append(res[_i]).append("\\""); } '
            '_sb.append("]"); System.out.println(_sb.toString());'
        )
    elif ret_type == 'ListNode':
        print_stmt = (
            'List<Integer> out = new ArrayList<>(); ListNode p = res; '
            'while (p != null) { out.add(p.val); p = p.next; } System.out.println(out.toString());'
        )
    else:
        print_stmt = 'System.out.println(res);'

    p_types = [p[0] for p in params]
    if p_types == ['int[]']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null) return;
        String l2 = br.readLine();
        int[] a = l1.contains("[") ? _parseIntArr(l1) : (l2 != null && !l2.trim().isEmpty() ? _parseIntArr(l2) : _parseIntArr(l1));
        {ret_type} res = sol.{name}(a);
        {print_stmt}"""
    elif p_types == ['int[]', 'int']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null) return;
        String l2 = br.readLine();
        int[] a; int t;
        if (l1.contains("[")) {{ a = _parseIntArr(l1); t = l2 == null ? 0 : Integer.parseInt(l2.trim()); }}
        else {{ int[] hdr = _parseIntArr(l1); t = hdr.length >= 2 ? hdr[1] : 0; a = _parseIntArr(l2); }}
        {ret_type} res = sol.{name}(a, t);
        {print_stmt}"""
    elif p_types == ['int[]', 'int[]']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null) return;
        String l2 = br.readLine();
        int[] a = _parseIntArr(l1), b = _parseIntArr(l2);
        {ret_type} res = sol.{name}(a, b);
        {print_stmt}"""
    elif p_types == ['int[][]']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null) return;
        int[][] a = _parseInt2D(l1);
        {ret_type} res = sol.{name}(a);
        {print_stmt}"""
    elif p_types == ['String[]']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null) return;
        String[] a = _parseStrArr(l1);
        {ret_type} res = sol.{name}(a);
        {print_stmt}"""
    elif p_types == ['String']:
        body = f"""
        String s = _trimStr(br.readLine());
        {ret_type} res = sol.{name}(s);
        {print_stmt}"""
    elif p_types == ['String', 'String']:
        body = f"""
        String a = _trimStr(br.readLine());
        String b = _trimStr(br.readLine());
        {ret_type} res = sol.{name}(a, b);
        {print_stmt}"""
    elif p_types == ['String', 'int']:
        body = f"""
        String a = _trimStr(br.readLine());
        String b = br.readLine();
        int k = (b == null || b.trim().isEmpty()) ? 0 : Integer.parseInt(b.trim());
        {ret_type} res = sol.{name}(a, k);
        {print_stmt}"""
    elif p_types == ['int']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null || l1.trim().isEmpty()) return;
        int n = Integer.parseInt(l1.trim());
        {ret_type} res = sol.{name}(n);
        {print_stmt}"""
    elif p_types == ['long']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null || l1.trim().isEmpty()) return;
        long n = Long.parseLong(l1.trim());
        {ret_type} res = sol.{name}(n);
        {print_stmt}"""
    elif p_types == ['int', 'int']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null) return;
        String l2 = br.readLine();
        int[] p = _parseIntArr((l1 + " " + (l2 == null ? "" : l2)).trim());
        if (p.length < 2) return;
        {ret_type} res = sol.{name}(p[0], p[1]);
        {print_stmt}"""
    elif p_types == ['ListNode']:
        body = f"""
        String l1 = br.readLine(); if (l1 == null) return;
        String l2 = br.readLine();
        int[] a = l1.contains("[") ? _parseIntArr(l1) : (l2 != null && !l2.trim().isEmpty() ? _parseIntArr(l2) : (l1.trim().equals("0") ? new int[0] : _parseIntArr(l1)));
        ListNode dummy = new ListNode(0), cur = dummy;
        for (int v : a) {{ cur.next = new ListNode(v); cur = cur.next; }}
        {ret_type} res = sol.{name}(dummy.next);
        {print_stmt}"""
    else:
        body = 'System.out.println("Unsupported Java signature for auto-driver; switch to Standard mode.");'

    if batch_file:
        safe_path = batch_file.replace('\\', '\\\\')
        return headers + code + f"""
class Main {{
{helpers_java}
    static void _runSingle(BufferedReader br, Solution sol) throws Exception {{
{body}
    }}
    public static void main(String[] args) throws Exception {{
        String _all = new String(java.nio.file.Files.readAllBytes(java.nio.file.Paths.get("{safe_path}")), "UTF-8");
        String[] _cases = _all.split(java.util.regex.Pattern.quote("{BATCH_DELIM}"), -1);
        Solution sol = new Solution();
        java.io.PrintStream _origOut = System.out;
        for (int _ci = 0; _ci < _cases.length; _ci++) {{
            java.io.ByteArrayOutputStream _baos = new java.io.ByteArrayOutputStream();
            System.setOut(new java.io.PrintStream(_baos, true, "UTF-8"));
            BufferedReader br = new BufferedReader(new StringReader(_cases[_ci]));
            _runSingle(br, sol);
            System.setOut(_origOut);
            if (_ci > 0) System.out.print("\\n{BATCH_DELIM}\\n");
            System.out.print(_baos.toString("UTF-8").trim());
        }}
        System.out.println();
    }}
}}
"""
    return headers + code + f"\nclass Main {{\n{helpers_java}\n    public static void main(String[] args) throws Exception {{\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        Solution sol = new Solution();\n{body}\n    }}\n}}\n"


# ── Low-Level Runners ─────────────────────────────────────────────────────────
def _run_process(cmd, stdin: str, timeout: int):
    start = time.time()
    try:
        proc = subprocess.run(
            cmd, input=stdin, capture_output=True, text=True,
            timeout=timeout, env=_sandbox_env(),
        )
        elapsed = time.time() - start
        return {
            'ok': proc.returncode == 0,
            'stdout': (proc.stdout or '').strip(),
            'stderr': (proc.stderr or '').strip(),
            'timed_out': False,
            'time': f"{elapsed:.3f}",
        }
    except subprocess.TimeoutExpired:
        return {
            'ok': False, 'stdout': '', 'stderr': f'Time Limit Exceeded ({timeout}s)',
            'timed_out': True, 'time': f"{timeout}.000",
        }


def _execute_sql(query: str, schema_sql: str, dialect: str) -> dict:
    start = time.time()
    try:
        conn = sqlite3.connect(':memory:')
        cursor = conn.cursor()
        default_schema = """
        CREATE TABLE IF NOT EXISTS Employee (id INT PRIMARY KEY, name VARCHAR(50), salary INT, departmentId INT);
        INSERT OR IGNORE INTO Employee VALUES (1, 'Joe', 70000, 1);
        INSERT OR IGNORE INTO Employee VALUES (2, 'Jim', 90000, 1);
        INSERT OR IGNORE INTO Employee VALUES (3, 'Henry', 80000, 2);
        INSERT OR IGNORE INTO Employee VALUES (4, 'Sam', 60000, 2);
        INSERT OR IGNORE INTO Employee VALUES (5, 'Max', 90000, 1);
        CREATE TABLE IF NOT EXISTS Department (id INT PRIMARY KEY, name VARCHAR(50));
        INSERT OR IGNORE INTO Department VALUES (1, 'IT');
        INSERT OR IGNORE INTO Department VALUES (2, 'Sales');
        """
        cursor.executescript(schema_sql.strip() if schema_sql and schema_sql.strip() else default_schema)
        clean_query = re.sub(r'WHERE\s+ROWNUM\s*<=\s*(\d+)', r'LIMIT \1', query.strip(), flags=re.IGNORECASE)
        cursor.execute(clean_query)
        rows = cursor.fetchall()
        cols = [d[0] for d in cursor.description] if cursor.description else []
        conn.close()
        elapsed = time.time() - start
        if not cols:
            table_str = 'Query OK, 0 rows affected.'
        else:
            widths = [max(len(str(c)), max((len(str(r[i])) for r in rows), default=0)) for i, c in enumerate(cols)]
            header = ' | '.join(str(c).ljust(widths[i]) for i, c in enumerate(cols))
            sep = '-+-'.join('-' * widths[i] for i in range(len(cols)))
            data = [' | '.join(str(v).ljust(widths[i]) for i, v in enumerate(r)) for r in rows]
            table_str = f"{header}\n{sep}\n" + '\n'.join(data)
        return {'ok': True, 'stdout': table_str, 'stderr': '', 'timed_out': False, 'time': f"{elapsed:.3f}", 'memory': '10.2 MB', 'dialect': dialect}
    except Exception as e:
        return {'ok': False, 'stdout': '', 'stderr': f'SQL Syntax Error: {e}', 'timed_out': False, 'time': f"{time.time()-start:.3f}", 'memory': '8.0 MB', 'dialect': dialect}


def _run_batch(lang: str, code: str, stdins: list, schema: str, timeout: int, code_mode: str, schemas: list = None):
    if lang in ('sql', 'mysql', 'postgres', 'postgresql', 'oracle'):
        if schemas and len(schemas) == len(stdins):
            return None, [_execute_sql(code, sc or schema, lang) for sc in schemas], '10.2 MB'
        return None, [_execute_sql(code, schema, lang) for _ in stdins], '10.2 MB'

    use_driver = (code_mode != 'standard')
    use_fast_batch = use_driver and len(stdins) > 5

    with tempfile.TemporaryDirectory() as td:
        if lang == 'python':
            if use_driver:
                wrapped, is_wrapped = _build_python_code(code, batch=use_fast_batch)
            else:
                wrapped, is_wrapped = code, False
            script = os.path.join(td, 'solution.py')
            with open(script, 'w', encoding='utf-8') as f:
                f.write(wrapped)

            if is_wrapped and use_fast_batch:
                r = _run_process([sys.executable, script], json.dumps(stdins), max(timeout, 12))
                if r['ok'] and BATCH_DELIM in r['stdout']:
                    raw_json = r['stdout'].split(BATCH_DELIM, 1)[1].strip()
                    items = json.loads(raw_json)
                    return None, [
                        {'ok': it['ok'], 'stdout': it['out'], 'stderr': it['err'] or '', 'timed_out': False, 'time': f"{it['t']:.4f}"}
                        for it in items
                    ], '14.5 MB'
                return (r['stderr'] or 'Execution failed'), [], '14.5 MB'
            return None, [_run_process([sys.executable, script], s, timeout) for s in stdins], '14.5 MB'

        if lang == 'javascript':
            if use_driver:
                wrapped, is_wrapped = _build_js_code(code, batch=use_fast_batch)
            else:
                wrapped, is_wrapped = code, False
            script = os.path.join(td, 'script.js')
            with open(script, 'w', encoding='utf-8') as f:
                f.write(wrapped)

            if is_wrapped and use_fast_batch:
                r = _run_process(['node', script], json.dumps(stdins), max(timeout, 12))
                if r['ok'] and BATCH_DELIM in r['stdout']:
                    raw_json = r['stdout'].split(BATCH_DELIM, 1)[1].strip()
                    items = json.loads(raw_json)
                    return None, [
                        {'ok': it['ok'], 'stdout': it['out'], 'stderr': it['err'] or '', 'timed_out': False, 'time': f"{it['t']:.4f}"}
                        for it in items
                    ], '18.0 MB'
                return (r['stderr'] or 'Execution failed'), [], '18.0 MB'
            return None, [_run_process(['node', script], s, timeout) for s in stdins], '18.0 MB'

        if lang == 'cpp':
            cpp_info = _parse_cpp_method(code) if use_driver else None
            can_batch_cpp = bool(cpp_info and cpp_info[1] != 'LRUCache' and use_fast_batch)
            batch_path = None
            if can_batch_cpp:
                batch_path = os.path.join(td, 'cases.txt')
                with open(batch_path, 'w', encoding='utf-8') as bf:
                    bf.write(BATCH_DELIM.join(stdins))
            wrapped = _build_cpp_code(code, batch_file=batch_path) if use_driver else code
            cpp_file = os.path.join(td, 'main.cpp')
            exe_file = os.path.join(td, 'main.exe' if os.name == 'nt' else 'main')
            with open(cpp_file, 'w', encoding='utf-8') as f:
                f.write(wrapped)
            try:
                comp = subprocess.run(['g++', '-std=c++14', '-O2', cpp_file, '-o', exe_file], capture_output=True, text=True, timeout=15)
            except FileNotFoundError:
                return 'C++ compiler (g++) is not installed on the server.', [], '0 MB'
            if comp.returncode != 0:
                return (comp.stderr or 'Compilation Error').strip(), [], '0 MB'
            if can_batch_cpp:
                r = _run_process([exe_file], '', max(timeout, 15))
                if r['ok'] and BATCH_DELIM in r['stdout']:
                    parts = [p.strip() for p in r['stdout'].split(BATCH_DELIM)]
                    if len(parts) == len(stdins):
                        per_t = f"{float(r['time']) / max(1, len(stdins)):.5f}"
                        return None, [
                            {'ok': True, 'stdout': p, 'stderr': '', 'timed_out': False, 'time': per_t}
                            for p in parts
                        ], '12.4 MB'
                return (r['stderr'] or 'Execution failed in C++ batch runner'), [], '12.4 MB'
            return None, [_run_process([exe_file], s, timeout) for s in stdins], '12.4 MB'

        if lang == 'java':
            java_info = _parse_java_method(code) if use_driver else None
            can_batch_java = bool(java_info and java_info[1] != 'LRUCache' and use_fast_batch)
            batch_path = None
            if can_batch_java:
                batch_path = os.path.join(td, 'cases.txt')
                with open(batch_path, 'w', encoding='utf-8') as bf:
                    bf.write(BATCH_DELIM.join(stdins))
            wrapped = _build_java_code(code, batch_file=batch_path) if use_driver else code
            main_class = 'Main' if 'class Main' in wrapped else 'Solution'
            java_file = os.path.join(td, f'{main_class}.java')
            with open(java_file, 'w', encoding='utf-8') as f:
                f.write(wrapped)
            try:
                comp = subprocess.run(['javac', java_file], capture_output=True, text=True, timeout=15)
            except FileNotFoundError:
                return 'Java compiler (javac) is not installed on the server.', [], '0 MB'
            if comp.returncode != 0:
                return (comp.stderr or 'Compilation Error').strip(), [], '0 MB'
            if can_batch_java:
                r = _run_process(['java', '-cp', td, main_class], '', max(timeout, 20))
                if r['ok'] and BATCH_DELIM in r['stdout']:
                    parts = [p.strip() for p in r['stdout'].split(BATCH_DELIM)]
                    if len(parts) == len(stdins):
                        per_t = f"{float(r['time']) / max(1, len(stdins)):.5f}"
                        return None, [
                            {'ok': True, 'stdout': p, 'stderr': '', 'timed_out': False, 'time': per_t}
                            for p in parts
                        ], '28.0 MB'
                return (r['stderr'] or 'Execution failed in Java batch runner'), [], '28.0 MB'
            return None, [_run_process(['java', '-cp', td, main_class], s, timeout) for s in stdins], '28.0 MB'

        return f'Unsupported language: {lang}', [], '0 MB'


# ── Public Entrypoint ─────────────────────────────────────────────────────────
def execute_code(
    language: str,
    code: str,
    stdin: str = '',
    schema: str = '',
    timeout: int = 5,
    test_cases: list = None,
    code_mode: str = 'leetcode',
) -> dict:
    raw_lang = (language or 'python').lower().strip()
    lang = _norm_lang(raw_lang)
    mode = 'standard' if str(code_mode or '').lower() == 'standard' else 'leetcode'
    is_sql = lang in ('sql', 'mysql', 'postgres', 'postgresql', 'oracle')

    if not is_sql:
        err = _check_safe(code, raw_lang)
        if err:
            return {
                'stdout': None, 'program_output': '', 'stderr': err, 'compiler_error': err,
                'status': {'id': 6, 'description': 'Security Violation'}, 'verdict': 'Security Violation',
                'all_passed': False, 'passed_count': 0, 'total_count': len(test_cases) if test_cases else 0,
                'results': [], 'time': '0.000', 'memory': '0.0 MB',
            }

    try:
        if isinstance(test_cases, list) and len(test_cases) > 0:
            stdins = [
                str(
                    tc['raw_stdin'] if 'raw_stdin' in tc and tc['raw_stdin'] is not None
                    else tc['rawStdin'] if 'rawStdin' in tc and tc['rawStdin'] is not None
                    else tc['input'] if 'input' in tc and tc['input'] is not None
                    else tc.get('inputValue') or ''
                )
                for tc in test_cases
            ]
            schemas = [tc.get('schema') for tc in test_cases] if is_sql else None
            comp_err, runs, memory = _run_batch(lang, code, stdins, schema, timeout, mode, schemas=schemas)
            if comp_err:
                return {
                    'stdout': None, 'program_output': '', 'stderr': comp_err, 'compiler_error': comp_err,
                    'status': {'id': 6, 'description': 'Compilation Error'}, 'verdict': 'Compilation Error',
                    'all_passed': False, 'passed_count': 0, 'total_count': len(test_cases),
                    'results': [], 'time': '0.000', 'memory': memory,
                }

            results = []
            passed_count = 0
            total_time = 0.0
            first_err = None
            has_tle = False

            for idx, (tc, run) in enumerate(zip(test_cases, runs)):
                expected = str(tc.get('expected') if tc.get('expected') is not None else tc.get('expectedOutput', ''))
                actual = run['stdout']
                total_time += float(run['time'] or 0)
                if run['timed_out']:
                    has_tle = True
                if not run['ok']:
                    passed = False
                    if not first_err:
                        first_err = run['stderr']
                else:
                    passed = outputs_match(actual, expected, is_sql=is_sql)
                if passed:
                    passed_count += 1
                # Keep full response small for 600-case suites: include all failures + first 5 cases
                if len(test_cases) <= 20 or not passed or idx < 5:
                    results.append({
                        'label': tc.get('label') or f'Case {idx + 1}',
                        'input': tc.get('input') or tc.get('inputValue') or '',
                        'actual': actual,
                        'expected': expected,
                        'passed': passed,
                        'error': None if run['ok'] else run['stderr'],
                        'time': run['time'],
                    })

            all_passed = passed_count == len(test_cases)
            if all_passed:
                verdict, sid = 'Accepted', 3
            elif has_tle:
                verdict, sid = 'Time Limit Exceeded', 5
            elif first_err:
                verdict, sid = 'Runtime Error', 6
            else:
                verdict, sid = 'Wrong Answer', 4

            first = results[0] if results else {}
            return {
                'stdout': first.get('actual', ''),
                'program_output': first.get('actual', ''),
                'stderr': first_err,
                'compiler_error': first_err,
                'status': {'id': sid, 'description': verdict},
                'verdict': verdict,
                'all_passed': all_passed,
                'passed_count': passed_count,
                'total_count': len(test_cases),
                'results': results,
                'time': f"{total_time:.3f}",
                'memory': memory,
            }

        comp_err, runs, memory = _run_batch(lang, code, [stdin], schema, timeout, mode)
        if comp_err:
            return {
                'stdout': None, 'program_output': '', 'stderr': comp_err, 'compiler_error': comp_err,
                'status': {'id': 6, 'description': 'Compilation Error'}, 'verdict': 'Compilation Error',
                'time': '0.000', 'memory': memory,
            }
        r = runs[0]
        if not r['ok']:
            verdict = 'Time Limit Exceeded' if r['timed_out'] else 'Runtime Error'
            return {
                'stdout': r['stdout'] or None, 'program_output': r['stdout'],
                'stderr': r['stderr'], 'compiler_error': r['stderr'],
                'status': {'id': 5 if r['timed_out'] else 6, 'description': verdict},
                'verdict': verdict, 'time': r['time'], 'memory': memory,
            }
        return {
            'stdout': r['stdout'], 'program_output': r['stdout'],
            'stderr': None, 'compiler_error': None,
            'status': {'id': 3, 'description': 'Accepted'}, 'verdict': 'Accepted',
            'time': r['time'], 'memory': memory,
        }
    except Exception as e:
        return {
            'stdout': None, 'program_output': '', 'stderr': str(e), 'compiler_error': str(e),
            'status': {'id': 6, 'description': 'Runtime Error'}, 'verdict': 'Runtime Error',
            'all_passed': False, 'time': '0.000', 'memory': '0.0 MB',
        }

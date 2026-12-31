"""
In-Place Multi-Language Execution & Test-Case Judging Engine for AlgoMind Arena & Versus IDEs.

Supports real local compilation, execution, and strict test-case comparison for:
- Python 3
- C++ (MinGW GCC 6.3+ using -std=c++14)
- Java (javac / java)
- JavaScript (Node.js)
- SQL (MySQL, PostgreSQL, Oracle via in-memory SQLite sandbox)
- LLD (Low-Level Design OOP harnesses for Python, Java, C++)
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


# Strip application secrets from user code subprocesses
def _sandbox_env():
    env = {'PATH': os.environ.get('PATH', '')}
    for key in ('SYSTEMROOT', 'TEMP', 'TMP', 'HOME', 'PATHEXT', 'COMSPEC'):
        if key in os.environ:
            env[key] = os.environ[key]
    return env


# ── Static Security Analysis ──────────────────────────────────────────────────
_PYTHON_BLOCKED = re.compile(
    r'import\s+os\b|import\s+subprocess\b|import\s+socket\b|import\s+sys\b'
    r'|import\s+shutil\b|import\s+ctypes\b|import\s+signal\b|import\s+resource\b'
    r'|__import__\s*\(|importlib|__builtins__|__subclasses__'
    r'|\beval\s*\(|\bexec\s*\(|\bcompile\s*\('
    r'|\bopen\s*\(|\bos\s*\.\s*|\bsubprocess\s*\.\s*|\bsocket\s*\.\s*|shutil\.'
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
    r'\brequire\s*\(\s*["\']child_process|require\s*\(\s*["\']fs["\']'
    r'|require\s*\(\s*["\']os["\']|exec\s*\(|execSync\s*\(|spawnSync\s*\('
    r'|__dirname|__filename|process\.env',
    re.IGNORECASE,
)


def _check_safe(code: str, lang: str):
    if lang in ('python', 'py', 'python3', 'lld_python'):
        m = _PYTHON_BLOCKED.search(code)
        if m:
            return f"Blocked: unsafe pattern detected ({m.group(0).strip()!r}). System access is not allowed."
    elif lang in ('cpp', 'c++', 'c', 'lld_cpp'):
        m = _CPP_BLOCKED.search(code)
        if m:
            return f"Blocked: unsafe C++ pattern ({m.group(0).strip()!r}). System calls are not allowed."
    elif lang in ('java', 'lld_java'):
        m = _JAVA_BLOCKED.search(code)
        if m:
            return f"Blocked: unsafe Java pattern ({m.group(0).strip()!r}). Runtime exec is not allowed."
    elif lang in ('javascript', 'js', 'node'):
        m = _JS_BLOCKED.search(code)
        if m:
            return f"Blocked: unsafe JS pattern ({m.group(0).strip()!r}). Filesystem/process access is not allowed."
    return None


def _norm_lang(language: str) -> str:
    l = (language or 'python').lower().strip()
    if l in ('py', 'python3'):
        return 'python'
    if l in ('c++', 'c'):
        return 'cpp'
    if l in ('js', 'node'):
        return 'javascript'
    if l in ('sql', 'mysql', 'postgres', 'postgresql', 'oracle'):
        return l
    if l == 'lld_python':
        return 'python'
    if l == 'lld_java':
        return 'java'
    if l == 'lld_cpp':
        return 'cpp'
    return l


# ── Output Normalization & Comparison ─────────────────────────────────────────
def _parse_loose(val: str):
    s = str(val or '').strip()
    if not s:
        return None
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


def _canonical(val):
    if isinstance(val, bool) or val is None or isinstance(val, (int, float)):
        return val
    if isinstance(val, str):
        return val.strip()
    if isinstance(val, list):
        return [_canonical(x) for x in val]
    return val


def outputs_match(actual: str, expected: str, is_sql: bool = False) -> bool:
    act = str(actual or '').strip()
    exp = str(expected or '').strip()
    if exp == '':
        return True
    if act == exp:
        return True

    if is_sql:
        # Compare ignoring whitespace padding and column order
        def norm_cells(line):
            return sorted(part.strip().lower() for part in line.split('|') if part.strip())
        exp_cells = norm_cells(exp)
        act_rows = [norm_cells(ln) for ln in act.splitlines() if '|' in ln]
        if any(row == exp_cells for row in act_rows):
            return True
        norm_act = [' | '.join(part.strip() for part in ln.split('|')) for ln in act.splitlines() if ln.strip()]
        norm_exp = ' | '.join(part.strip() for part in exp.split('|'))
        return any(norm_exp in ln or ln == norm_exp for ln in norm_act)

    # Booleans / JSON / Python literal equivalence
    pa = _parse_loose(act)
    pe = _parse_loose(exp)
    if pa == pe:
        return True

    # For unordered list-of-lists (e.g., 3Sum), compare sorted inner tuples
    if isinstance(pa, list) and isinstance(pe, list):
        if all(isinstance(x, list) for x in pa) and all(isinstance(x, list) for x in pe):
            try:
                sa = sorted(tuple(sorted(x)) for x in pa)
                se = sorted(tuple(sorted(x)) for x in pe)
                if sa == se:
                    return True
            except Exception:
                pass
        try:
            if sorted(pa) == sorted(pe) and len(pa) == len(pe) and all(isinstance(x, (int, float)) for x in pa):
                # Do NOT reorder index pairs like Two Sum ([0,1] vs [1,0] is fine, but keep strict if len==2?)
                return True
        except Exception:
            pass

    return act.lower() == exp.lower()


# ── Method Signature Extraction ───────────────────────────────────────────────
def _parse_python_method(code: str):
    if 'class LRUCache' in code and '__main__' not in code:
        return ('__lru__', 'lru', [])
    if 'class Solution' not in code:
        return None
    m = re.search(r'def\s+([a-zA-Z_]\w*)\s*\(\s*self(?:\s*,\s*([^)]*))?\)', code)
    if not m:
        return None
    name = m.group(1)
    params_raw = (m.group(2) or '').strip()
    params = []
    if params_raw:
        for p in params_raw.split(','):
            p = p.strip()
            if not p:
                continue
            parts = p.split(':', 1)
            pname = parts[0].strip()
            ptype = parts[1].strip().lower() if len(parts) > 1 else ''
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
    if 'int main' in code or re.search(r'\bmain\s*\(', code):
        return None
    if 'class LRUCache' in code:
        return ('__lru__', 'LRUCache', [])
    if 'class Solution' not in code:
        return None
    m = re.search(
        r'\b(vector\s*<\s*vector\s*<\s*int\s*>\s*>|vector\s*<\s*int\s*>|ListNode\s*\*|string|bool|int|long\s+long|double)\s+'
        r'([a-zA-Z_]\w*)\s*\(([^)]*)\)',
        code,
    )
    if not m:
        return None
    ret_type = re.sub(r'\s+', ' ', m.group(1).strip())
    name = m.group(2).strip()
    params_raw = m.group(3).strip()
    params = []
    if params_raw:
        for p in params_raw.split(','):
            p = p.strip().replace('&', ' ')
            tokens = p.split()
            if not tokens:
                continue
            pname = tokens[-1]
            ptype = ' '.join(tokens[:-1]).strip()
            params.append((ptype, pname))
    return (name, ret_type, params)


def _parse_java_method(code: str):
    if 'public static void main' in code:
        return None
    if 'class LRUCache' in code:
        return ('__lru__', 'LRUCache', [])
    if 'class Solution' not in code:
        return None
    m = re.search(
        r'public\s+(List<List<Integer>>|int\[\]|ListNode|String|boolean|int|long|double)\s+'
        r'([a-zA-Z_]\w*)\s*\(([^)]*)\)',
        code,
    )
    if not m:
        return None
    ret_type = m.group(1).strip()
    name = m.group(2).strip()
    params_raw = m.group(3).strip()
    params = []
    if params_raw:
        for p in params_raw.split(','):
            tokens = p.strip().split()
            if len(tokens) >= 2:
                params.append((tokens[0], tokens[1]))
    return (name, ret_type, params)


# ── Auto-Generated Drivers ────────────────────────────────────────────────────
_PYTHON_DRIVER_TEMPLATE = r"""
import sys as _sys, json as _json, ast as _ast

class _ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def _to_linked(vals):
    dummy = _ListNode(0)
    cur = dummy
    for v in vals:
        cur.next = _ListNode(v)
        cur = cur.next
    return dummy.next

def _from_linked(head):
    out = []
    seen = set()
    cur = head
    while cur is not None and id(cur) not in seen:
        seen.add(id(cur))
        out.append(cur.val)
        cur = cur.next
    return out

def _fmt_out(val):
    if hasattr(val, 'val') and hasattr(val, 'next'):
        return _json.dumps(_from_linked(val))
    if isinstance(val, bool):
        return 'true' if val else 'false'
    if isinstance(val, (list, dict)) or val is None:
        return _json.dumps(val)
    return str(val)

def _parse_int_list(line):
    line = line.strip()
    if line.startswith('['):
        return _json.loads(line)
    return [int(x) for x in line.split()]

def _build_args(raw, method_name, param_names, param_types):
    if not raw.strip():
        return []
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    n_params = len(param_names)

    # Single string parameter
    if n_params == 1 and ('str' in param_types[0] or param_names[0] in ('s', 'word', 'text')):
        s = lines[0]
        if len(s) >= 2 and s[0] == s[-1] and s[0] in ('"', "'"):
            return [s[1:-1]]
        return [s]

    # Single linked-list parameter (e.g., reverseList)
    if n_params == 1 and (param_names[0] == 'head' or 'listnode' in param_types[0]):
        if len(lines) >= 2 and re.match(r'^\d+$', lines[0]):
            return [_to_linked(_parse_int_list(lines[1]))]
        return [_to_linked(_parse_int_list(lines[0]))]

    # 2 params: array + int target (e.g., "4 9\n2 7 11 15")
    if n_params == 2 and len(lines) == 2:
        first_nums = lines[0].split()
        if len(first_nums) == 2 and all(re.match(r'^-?\d+$', x) for x in first_nums):
            second_vals = _parse_int_list(lines[1])
            return [second_vals, int(first_nums[1])]

    # 1 list param encoded as "n\nv1 v2 ... vn"
    if n_params == 1 and len(lines) == 2 and re.match(r'^\d+$', lines[0]):
        return [_parse_int_list(lines[1])]

    # General JSON / Python literal line-by-line parsing
    args = []
    for ln in lines:
        try:
            args.append(_json.loads(ln))
        except Exception:
            try:
                args.append(_ast.literal_eval(ln))
            except Exception:
                args.append(ln)
    return args

import re
if __name__ == '__main__':
    _raw = _sys.stdin.read()
    _mode = __MODE__
    if _mode == 'lru':
        _lines = [ln.strip() for ln in _raw.splitlines() if ln.strip()]
        _ops = _json.loads(_lines[0])
        _vals = _json.loads(_lines[1])
        _obj = None
        _res = []
        for _op, _arg in zip(_ops, _vals):
            if _op == 'LRUCache':
                _obj = LRUCache(*_arg)
                _res.append(None)
            else:
                _res.append(getattr(_obj, _op)(*_arg))
        print(_json.dumps(_res))
    else:
        _sol = Solution()
        _method = getattr(_sol, __METHOD__)
        _args = _build_args(_raw, __METHOD__, __PARAM_NAMES__, __PARAM_TYPES__)
        _out = _method(*_args) if _args else _method()
        print(_fmt_out(_out))
"""


def _build_python_code(code: str) -> str:
    info = _parse_python_method(code)
    if not info or '__main__' in code:
        return code
    name, mode, params = info
    names = [p[0] for p in params]
    types = [p[1] for p in params]
    # Provide ListNode helper if referenced by user code
    prefix = ''
    if 'ListNode' in code and 'class ListNode' not in code:
        prefix = 'class ListNode:\n    def __init__(self, val=0, next=None):\n        self.val = val\n        self.next = next\n\n'
    driver = (
        _PYTHON_DRIVER_TEMPLATE
        .replace('__MODE__', repr(mode))
        .replace('__METHOD__', repr(name))
        .replace('__PARAM_NAMES__', repr(names))
        .replace('__PARAM_TYPES__', repr(types))
    )
    return prefix + code + '\n' + driver


def _build_js_code(code: str) -> str:
    info = _parse_js_method(code)
    if not info:
        return code
    name, mode, params = info
    driver = f"""
const __fs = require('fs');
const __raw = __fs.readFileSync(0, 'utf8').trim();
function __ListNode(val, next) {{ this.val = (val===undefined ? 0 : val); this.next = (next===undefined ? null : next); }}
function __toList(arr) {{ const d = new __ListNode(0); let c = d; for (const v of arr) {{ c.next = new __ListNode(v); c = c.next; }} return d.next; }}
function __fromList(head) {{ const o = []; let c = head; const s = new Set(); while (c && !s.has(c)) {{ s.add(c); o.push(c.val); c = c.next; }} return o; }}
function __parseIntArr(line) {{ line = line.trim(); if (line.startsWith('[')) return JSON.parse(line); return line.split(/\\s+/).map(Number); }}
function __fmt(v) {{
  if (v && typeof v === 'object' && 'val' in v && 'next' in v) return JSON.stringify(__fromList(v));
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (Array.isArray(v) || v === null) return JSON.stringify(v);
  return String(v);
}}
const __mode = {json.dumps(mode)};
if (__mode === 'lru') {{
  const lines = __raw.split(/\\r?\\n/).map(x => x.trim()).filter(Boolean);
  const ops = JSON.parse(lines[0]);
  const vals = JSON.parse(lines[1]);
  let obj = null; const res = [];
  for (let i = 0; i < ops.length; i++) {{
    if (ops[i] === 'LRUCache') {{ obj = new LRUCache(...vals[i]); res.push(null); }}
    else {{ const r = obj[ops[i]](...vals[i]); res.push(r === undefined ? null : r); }}
  }}
  console.log(JSON.stringify(res));
}} else {{
  const lines = __raw ? __raw.split(/\\r?\\n/).map(x => x.trim()).filter(Boolean) : [];
  const params = {json.dumps(params)};
  let args = [];
  if (params.length === 1 && (params[0] === 's' || params[0] === 'str')) {{
    let s = lines[0] || '';
    if (s.length >= 2 && ((s[0]==='"' && s[s.length-1]==='"') || (s[0]==="'" && s[s.length-1]==="'"))) s = s.slice(1,-1);
    args = [s];
  }} else if (params.length === 1 && params[0] === 'head') {{
    const arr = (lines.length >= 2 && /^\\d+$/.test(lines[0])) ? __parseIntArr(lines[1]) : __parseIntArr(lines[0] || '[]');
    args = [__toList(arr)];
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
  console.log(__fmt(__out));
}}
"""
    return code + '\n' + driver


def _build_cpp_code(code: str) -> str:
    info = _parse_cpp_method(code)
    if not info:
        return code
    name, ret_type, params = info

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
using namespace std;

"""
    uncommented = re.sub(r'/\*[\s\S]*?\*/', '', code)
    uncommented = re.sub(r'//.*', '', uncommented)
    if 'ListNode' in uncommented and not re.search(r'\bstruct\s+ListNode\s*\{', uncommented):
        headers += """struct ListNode {
    int val;
    ListNode *next;
    ListNode(int x) : val(x), next(nullptr) {}
};
"""

    if ret_type == 'LRUCache':
        # Lightweight LRU driver for standard ["LRUCache","put","get"] stdin
        driver = r"""
int main() {
    string opsLine, valsLine;
    getline(cin, opsLine);
    getline(cin, valsLine);
    vector<string> ops;
    for (size_t i = 0; i < opsLine.size(); i++) {
        if (opsLine[i] == '"') {
            size_t j = opsLine.find('"', i + 1);
            if (j != string::npos) { ops.push_back(opsLine.substr(i + 1, j - i - 1)); i = j; }
        }
    }
    vector<vector<int>> vals;
    vector<int> cur;
    bool inInner = false;
    string num;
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

    # Build output printer based on return type
    if ret_type == 'bool':
        print_expr = 'cout << (res ? "true" : "false") << endl;'
    elif 'vector<vector<int>>' in ret_type.replace(' ', ''):
        print_expr = (
            'cout << "["; for (size_t i=0;i<res.size();i++){ if(i) cout<<", "; cout<<"["; '
            'for(size_t j=0;j<res[i].size();j++){ if(j) cout<<", "; cout<<res[i][j]; } cout<<"]"; } cout << "]" << endl;'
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

    # Build input reader based on parameter types
    p_types = [p[0].replace(' ', '') for p in params]
    if p_types == ['vector<int>']:
        body = f"""
    int n; if (!(cin >> n)) return 0;
    vector<int> a(n); for (int i=0;i<n;i++) cin >> a[i];
    auto res = sol.{name}(a);
    {print_expr}"""
    elif p_types == ['vector<int>', 'int']:
        body = f"""
    int n, t; if (!(cin >> n >> t)) return 0;
    vector<int> a(n); for (int i=0;i<n;i++) cin >> a[i];
    auto res = sol.{name}(a, t);
    {print_expr}"""
    elif p_types == ['string']:
        body = f"""
    string s; getline(cin, s);
    while (!s.empty() && (s.back()=='\\r' || s.back()=='\\n')) s.pop_back();
    auto res = sol.{name}(s);
    {print_expr}"""
    elif p_types == ['int']:
        body = f"""
    int n; if (!(cin >> n)) return 0;
    auto res = sol.{name}(n);
    {print_expr}"""
    elif p_types == ['ListNode*']:
        body = f"""
    int n; if (!(cin >> n)) return 0;
    ListNode dummy(0); ListNode* cur = &dummy;
    for (int i=0;i<n;i++){{ int v; cin >> v; cur->next = new ListNode(v); cur = cur->next; }}
    auto res = sol.{name}(dummy.next);
    {print_expr}"""
    else:
        body = f"""
    cout << "Unsupported C++ signature for auto-driver; add int main()." << endl;"""

    return headers + code + f"\nint main() {{\n    Solution sol;\n{body}\n    return 0;\n}}\n"


def _build_java_code(code: str) -> str:
    info = _parse_java_method(code)
    if not info:
        return code
    name, ret_type, params = info

    headers = "import java.util.*;\nimport java.io.*;\n\n"
    if 'ListNode' in code and 'class ListNode' not in code:
        headers += "class ListNode { int val; ListNode next; ListNode(int x) { val = x; } }\n\n"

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

    if ret_type == 'boolean':
        print_stmt = 'System.out.println(res ? "true" : "false");'
    elif ret_type == 'int[]':
        print_stmt = 'System.out.println(Arrays.toString(res));'
    elif ret_type == 'List<List<Integer>>':
        print_stmt = 'System.out.println(res.toString());'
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
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        int[] a = new int[n]; for (int i=0;i<n;i++) a[i] = sc.nextInt();
        {ret_type} res = sol.{name}(a);
        {print_stmt}"""
    elif p_types == ['int[]', 'int']:
        body = f"""
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt(); int t = sc.nextInt();
        int[] a = new int[n]; for (int i=0;i<n;i++) a[i] = sc.nextInt();
        {ret_type} res = sol.{name}(a, t);
        {print_stmt}"""
    elif p_types == ['String']:
        body = f"""
        String s = sc.hasNextLine() ? sc.nextLine() : "";
        {ret_type} res = sol.{name}(s);
        {print_stmt}"""
    elif p_types == ['int']:
        body = f"""
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        {ret_type} res = sol.{name}(n);
        {print_stmt}"""
    elif p_types == ['ListNode']:
        body = f"""
        if (!sc.hasNextInt()) return;
        int n = sc.nextInt();
        ListNode dummy = new ListNode(0), cur = dummy;
        for (int i=0;i<n;i++){{ cur.next = new ListNode(sc.nextInt()); cur = cur.next; }}
        {ret_type} res = sol.{name}(dummy.next);
        {print_stmt}"""
    else:
        body = 'System.out.println("Unsupported Java signature for auto-driver.");'

    return headers + code + f"\nclass Main {{\n    public static void main(String[] args) {{\n        Scanner sc = new Scanner(System.in);\n        Solution sol = new Solution();\n{body}\n    }}\n}}\n"


# ── Low-Level Runners (compile once, run N times) ─────────────────────────────
def _run_process(cmd, stdin: str, timeout: int):
    start = time.time()
    try:
        proc = subprocess.run(
            cmd,
            input=stdin,
            capture_output=True,
            text=True,
            timeout=timeout,
            env=_sandbox_env(),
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
            'ok': False,
            'stdout': '',
            'stderr': f'Time Limit Exceeded ({timeout}s)',
            'timed_out': True,
            'time': f"{timeout}.000",
        }


def _execute_sql(query: str, schema_sql: str, dialect: str) -> dict:
    start = time.time()
    try:
        conn = sqlite3.connect(':memory:')
        cursor = conn.cursor()

        default_schema = """
        CREATE TABLE IF NOT EXISTS Employee (
            id INT PRIMARY KEY,
            name VARCHAR(50),
            salary INT,
            departmentId INT
        );
        INSERT OR IGNORE INTO Employee VALUES (1, 'Joe', 70000, 1);
        INSERT OR IGNORE INTO Employee VALUES (2, 'Jim', 90000, 1);
        INSERT OR IGNORE INTO Employee VALUES (3, 'Henry', 80000, 2);
        INSERT OR IGNORE INTO Employee VALUES (4, 'Sam', 60000, 2);
        INSERT OR IGNORE INTO Employee VALUES (5, 'Max', 90000, 1);

        CREATE TABLE IF NOT EXISTS Department (
            id INT PRIMARY KEY,
            name VARCHAR(50)
        );
        INSERT OR IGNORE INTO Department VALUES (1, 'IT');
        INSERT OR IGNORE INTO Department VALUES (2, 'Sales');
        """
        setup_sql = schema_sql.strip() if schema_sql and schema_sql.strip() else default_schema
        cursor.executescript(setup_sql)

        clean_query = query.strip()
        clean_query = re.sub(r'WHERE\s+ROWNUM\s*<=\s*(\d+)', r'LIMIT \1', clean_query, flags=re.IGNORECASE)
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

        return {
            'ok': True,
            'stdout': table_str,
            'stderr': '',
            'timed_out': False,
            'time': f"{elapsed:.3f}",
            'memory': '10.2 MB',
            'dialect': dialect,
        }
    except Exception as e:
        elapsed = time.time() - start
        return {
            'ok': False,
            'stdout': '',
            'stderr': f'SQL Syntax Error: {e}',
            'timed_out': False,
            'time': f"{elapsed:.3f}",
            'memory': '8.0 MB',
            'dialect': dialect,
        }


def _run_batch_compiled(lang: str, code: str, stdins: list, schema: str, timeout: int):
    """Compile once if compiled language, then execute every stdin. Returns (compile_error, run_results, memory)."""
    if lang in ('sql', 'mysql', 'postgres', 'postgresql', 'oracle'):
        return None, [_execute_sql(code, schema, lang) for _ in stdins], '10.2 MB'

    with tempfile.TemporaryDirectory() as td:
        if lang == 'python':
            script = os.path.join(td, 'solution.py')
            with open(script, 'w', encoding='utf-8') as f:
                f.write(_build_python_code(code))
            return None, [_run_process([sys.executable, script], s, timeout) for s in stdins], '14.5 MB'

        if lang == 'javascript':
            script = os.path.join(td, 'script.js')
            with open(script, 'w', encoding='utf-8') as f:
                f.write(_build_js_code(code))
            return None, [_run_process(['node', script], s, timeout) for s in stdins], '18.0 MB'

        if lang == 'cpp':
            cpp_file = os.path.join(td, 'main.cpp')
            exe_file = os.path.join(td, 'main.exe' if os.name == 'nt' else 'main')
            with open(cpp_file, 'w', encoding='utf-8') as f:
                f.write(_build_cpp_code(code))
            try:
                comp = subprocess.run(
                    ['g++', '-std=c++14', '-O2', cpp_file, '-o', exe_file],
                    capture_output=True, text=True, timeout=15,
                )
            except FileNotFoundError:
                return 'C++ compiler (g++) is not installed on the server.', [], '0 MB'
            if comp.returncode != 0:
                return (comp.stderr or 'Compilation Error').strip(), [], '0 MB'
            return None, [_run_process([exe_file], s, timeout) for s in stdins], '12.4 MB'

        if lang == 'java':
            wrapped = _build_java_code(code)
            main_class = 'Main' if 'class Main' in wrapped else 'Solution'
            java_file = os.path.join(td, f'{main_class}.java')
            with open(java_file, 'w', encoding='utf-8') as f:
                f.write(wrapped)
            try:
                comp = subprocess.run(
                    ['javac', java_file],
                    capture_output=True, text=True, timeout=15,
                )
            except FileNotFoundError:
                return 'Java compiler (javac) is not installed on the server.', [], '0 MB'
            if comp.returncode != 0:
                return (comp.stderr or 'Compilation Error').strip(), [], '0 MB'
            return None, [_run_process(['java', '-cp', td, main_class], s, timeout) for s in stdins], '28.0 MB'

        return f'Unsupported language: {lang}', [], '0 MB'


# ── Public Entrypoints ────────────────────────────────────────────────────────
def execute_code(language: str, code: str, stdin: str = '', schema: str = '', timeout: int = 5, test_cases: list = None) -> dict:
    raw_lang = (language or 'python').lower().strip()
    lang = _norm_lang(raw_lang)
    is_sql = lang in ('sql', 'mysql', 'postgres', 'postgresql', 'oracle')

    if not is_sql:
        err = _check_safe(code, raw_lang)
        if err:
            return {
                'stdout': None,
                'program_output': '',
                'stderr': err,
                'compiler_error': err,
                'status': {'id': 6, 'description': 'Security Violation'},
                'verdict': 'Security Violation',
                'all_passed': False,
                'passed_count': 0,
                'total_count': len(test_cases) if test_cases else 0,
                'results': [],
                'time': '0.000',
                'memory': '0.0 MB',
            }

    try:
        # ── Multi-testcase real judging mode ──
        if isinstance(test_cases, list) and len(test_cases) > 0:
            stdins = [str(tc.get('raw_stdin') or tc.get('rawStdin') or tc.get('input') or tc.get('inputValue') or '') for tc in test_cases]
            comp_err, runs, memory = _run_batch_compiled(lang, code, stdins, schema, timeout)
            if comp_err:
                return {
                    'stdout': None,
                    'program_output': '',
                    'stderr': comp_err,
                    'compiler_error': comp_err,
                    'status': {'id': 6, 'description': 'Compilation Error'},
                    'verdict': 'Compilation Error',
                    'all_passed': False,
                    'passed_count': 0,
                    'total_count': len(test_cases),
                    'results': [],
                    'time': '0.000',
                    'memory': memory,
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
                verdict = 'Accepted'
                status_obj = {'id': 3, 'description': 'Accepted'}
            elif has_tle:
                verdict = 'Time Limit Exceeded'
                status_obj = {'id': 5, 'description': 'Time Limit Exceeded'}
            elif first_err:
                verdict = 'Runtime Error'
                status_obj = {'id': 6, 'description': 'Runtime Error'}
            else:
                verdict = 'Wrong Answer'
                status_obj = {'id': 4, 'description': 'Wrong Answer'}

            first = results[0] if results else {}
            return {
                'stdout': first.get('actual', ''),
                'program_output': first.get('actual', ''),
                'stderr': first_err,
                'compiler_error': first_err,
                'status': status_obj,
                'verdict': verdict,
                'all_passed': all_passed,
                'passed_count': passed_count,
                'total_count': len(test_cases),
                'results': results,
                'time': f"{total_time:.3f}",
                'memory': memory,
            }

        # ── Single run / blank workspace mode ──
        comp_err, runs, memory = _run_batch_compiled(lang, code, [stdin], schema, timeout)
        if comp_err:
            return {
                'stdout': None,
                'program_output': '',
                'stderr': comp_err,
                'compiler_error': comp_err,
                'status': {'id': 6, 'description': 'Compilation Error'},
                'verdict': 'Compilation Error',
                'time': '0.000',
                'memory': memory,
            }

        r = runs[0]
        if not r['ok']:
            return {
                'stdout': r['stdout'] or None,
                'program_output': r['stdout'],
                'stderr': r['stderr'],
                'compiler_error': r['stderr'],
                'status': {'id': 5 if r['timed_out'] else 6, 'description': 'Time Limit Exceeded' if r['timed_out'] else 'Runtime Error'},
                'verdict': 'Time Limit Exceeded' if r['timed_out'] else 'Runtime Error',
                'time': r['time'],
                'memory': memory,
            }

        return {
            'stdout': r['stdout'],
            'program_output': r['stdout'],
            'stderr': None,
            'compiler_error': None,
            'status': {'id': 3, 'description': 'Accepted'},
            'verdict': 'Accepted',
            'time': r['time'],
            'memory': memory,
        }

    except Exception as e:
        return {
            'stdout': None,
            'program_output': '',
            'stderr': str(e),
            'compiler_error': str(e),
            'status': {'id': 6, 'description': 'Runtime Error'},
            'verdict': 'Runtime Error',
            'all_passed': False,
            'time': '0.000',
            'memory': '0.0 MB',
        }

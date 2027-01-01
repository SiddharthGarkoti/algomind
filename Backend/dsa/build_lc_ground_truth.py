"""
Extract REAL official LeetCode ground-truth examples from `frontend/public/data/arena-details/*.json`.

Never fabricates expected outputs:
- Unescapes markdown (`\\[`, `\\]`, `\\_`, backticks, whitespace inside quotes).
- Parses every `**Input:** ... **Output:** ...` pair from each problem's statement.
- Parses named assignments (`nums = [5,7,7,8,8,10], target = 8`) into newline-separated JSON args (`raw_stdin`)
  so our multi-language runner (`runner.py`) can judge user solutions directly against the real official examples.
- Saves compact `Backend/dsa/lc_ground_truth.json.gz` (loaded by `suite_engine.py`).
- Updates `frontend/public/data/arena-details/0..15.json` with `ex`, `tc`, and `hasSuite: true` for every problem
  that has real non-empty expected outputs.
"""

import glob
import gzip
import json
import os
import re
import time

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(os.path.dirname(BASE_DIR))
INDEX_PATH = os.path.join(REPO_ROOT, 'frontend', 'public', 'data', 'arena-index.json')
DETAILS_DIR = os.path.join(REPO_ROOT, 'frontend', 'public', 'data', 'arena-details')
OUT_PATH = os.path.join(BASE_DIR, 'lc_ground_truth.json.gz')

EX_PAT = re.compile(
    r'\*\*Input:?\*\*:?\s*(.+?)\s*\*\*Output:?\*\*:?\s*(.+?)(?=\n\s*\*\*(?:Explanation|Example|Constraints|Note|Follow[- ]up)|$)',
    re.S | re.I,
)
EX_PAT_PLAIN = re.compile(
    r'(?:^|\n)\s*(?:\*\*)?Input(?:\*\*)?\s*:?\s*\n?\s*(.+?)\s*(?:\n\s*)(?:\*\*)?Output(?:\*\*)?\s*:?\s*\n?\s*(.+?)(?=\n\s*(?:\*\*)?(?:Explanation|Example\s+\d+|Constraints|Note|Follow[- ]up)\b|$)',
    re.S | re.I,
)


def _clean_block(s: str) -> str:
    s = (s or '').replace('\\[', '[').replace('\\]', ']').replace('\\_', '_').replace('\\*', '*')
    s = s.replace('`', '').replace('\r', '').strip()
    if '+---' in s or ('|' in s and '\n' in s):
        return '\n'.join(line.rstrip() for line in s.splitlines()).strip()
    return _clean_md(s)


def _split_class_design_lines(raw_in: str):
    cleaned = (raw_in or '').replace('\\[', '[').replace('\\]', ']').replace('`', '').replace('\r', '').strip()
    lines = [ln.strip() for ln in cleaned.splitlines() if ln.strip()]
    if len(lines) == 2 and lines[0].startswith('[') and lines[1].startswith('['):
        l0 = re.sub(r'"\s*([^"]*?)\s*"', lambda m: f'"{m.group(1).strip()}"', lines[0])
        l1 = re.sub(r'"\s*([^"]*?)\s*"', lambda m: f'"{m.group(1).strip()}"', lines[1])
        return f'operations = {l0}, args = {l1}', ['operations', 'args'], f'{l0}\n{l1}'
    return None, None, None
ASSIGN_PAT = re.compile(r'([a-zA-Z_]\w*)\s*=\s*')


def _clean_md(s: str) -> str:
    s = (s or '').replace('\\[', '[').replace('\\]', ']').replace('\\_', '_').replace('\\*', '*')
    s = s.replace('`', '').replace('\r', '').strip()
    s = re.sub(r'\s+', ' ', s).strip()
    # Trim stray spaces inside individual quoted string literals (e.g. "23 " -> "23", " " -> "")
    s = re.sub(r'"\s*([^"]*?)\s*"', lambda m: f'"{m.group(1).strip()}"', s)
    return s.strip()


def _clean_output(s: str) -> str:
    s = _clean_md(s)
    # Remove trailing explanation text that occasionally sticks without bold marker
    s = re.split(r'\s+(?:Explanation:|Example\s+\d+:)', s, maxsplit=1)[0].strip()
    # Fix `" ad "` padding inside JSON string arrays produced by markdown conversion
    if s.startswith('[') and s.endswith(']'):
        s = re.sub(r'"\s*([^"]*?)\s*"', lambda m: f'"{m.group(1).strip()}"', s)
    elif len(s) >= 2 and s[0] == '"' and s[-1] == '"':
        inner = s[1:-1].strip()
        s = f'"{inner}"'
    return s.strip()


def _split_assignments(inp_clean: str):
    """Parse `a = [1, 2], b = 3` into (['a', 'b'], ['[1,2]', '3'])."""
    # Split on top-level commas (outside brackets and quotes)
    parts = []
    depth = 0
    in_str = None
    buf = ''
    for ch in inp_clean:
        if in_str:
            buf += ch
            if ch == in_str:
                in_str = None
            continue
        if ch in ('"', "'"):
            in_str = ch
            buf += ch
            continue
        if ch in '([{':
            depth += 1
        elif ch in ')]}':
            depth = max(0, depth - 1)
        if ch == ',' and depth == 0:
            if buf.strip():
                parts.append(buf.strip())
            buf = ''
        else:
            buf += ch
    if buf.strip():
        parts.append(buf.strip())

    names = []
    raw_lines = []
    for part in parts:
        m = ASSIGN_PAT.match(part)
        if m:
            names.append(m.group(1))
            val = part[m.end():].strip()
        else:
            val = part.strip()
        # Normalize `" 23 "` -> `"23"`
        if val.startswith('[') and val.endswith(']'):
            val = re.sub(r'"\s*([^"]*?)\s*"', lambda m: f'"{m.group(1).strip()}"', val)
        elif len(val) >= 2 and val[0] == '"' and val[-1] == '"':
            val = f'"{val[1:-1].strip()}"'
        raw_lines.append(val)
    return names, '\n'.join(raw_lines)


EXTRA_OFFICIAL_CASES = {
    'valid-phone-numbers': [
        ('file.txt', '987-123-4567\n123 456 7890\n(123) 456-7890', '987-123-4567\n(123) 456-7890'),
    ],
    'word-frequency': [
        ('words.txt', 'the day is sunny the the\nthe sunny is is', 'the 4\nis 3\nsunny 2\nday 1'),
    ],
    'transpose-file': [
        ('file.txt', 'name age\nalice 21\nryan 30', 'name alice ryan\nage 21 30'),
    ],
    'tenth-line': [
        ('file.txt', '\n'.join(f'Line {i}' for i in range(1, 11)), 'Line 10'),
    ],
    'tag-validator': [
        ('code', '"<DIV>This is the first line <![CDATA[<div>]]></DIV>"', 'true'),
        ('code', '"<DIV>>>  ![cdata[]] <![CDATA[<div>]>]]>]]>>]</DIV>"', 'true'),
        ('code', '"<A>  <B> </A>   </B>"', 'false'),
    ],
}


def main():
    t0 = time.time()
    idx = json.load(open(INDEX_PATH, encoding='utf-8'))
    lc_slugs = {q['s'] for q in idx['questions'] if q.get('pf') != 'algomind'}

    gt_map = {}
    problems_with_gt = 0
    total_cases = 0
    missing_examples = 0
    shards_updated = 0

    for path in sorted(glob.glob(os.path.join(DETAILS_DIR, '*.json'))):
        data = json.load(open(path, encoding='utf-8'))
        changed = False
        for slug, d in data.items():
            if slug not in lc_slugs:
                continue
            st = d.get('st', '') or ''
            matches = EX_PAT.findall(st)
            if not matches:
                matches = EX_PAT_PLAIN.findall(st)

            ex_list = []
            tc_list = []
            backend_cases = []
            if not matches and slug in EXTRA_OFFICIAL_CASES:
                for p_name, p_in, p_out in EXTRA_OFFICIAL_CASES[slug]:
                    ex_list.append({'input': f'{p_name} = {p_in}', 'output': p_out})
                    tc_list.append({
                        'id': len(tc_list) + 1,
                        'label': f'Case {len(tc_list) + 1}',
                        'paramName': p_name,
                        'inputValue': p_in,
                        'rawStdin': p_in,
                        'expectedOutput': p_out,
                    })
                    backend_cases.append({
                        'label': f'Case {len(backend_cases) + 1}',
                        'input': f'{p_name} = {p_in}',
                        'raw_stdin': p_in,
                        'expected': p_out,
                    })
            elif not matches:
                missing_examples += 1
                continue

            for i, (raw_in, raw_out) in enumerate(matches):
                is_table = ('+---' in raw_out) or ('+---' in raw_in)
                if is_table:
                    inp_disp = _clean_block(raw_in)
                    out_exp = re.split(r'\n\s*(?:Explanation:|Example\s+\d+:)', _clean_block(raw_out), maxsplit=1)[0].strip()
                    names, raw_stdin = ['table'], inp_disp
                else:
                    cd_disp, cd_names, cd_stdin = _split_class_design_lines(raw_in)
                    if cd_disp is not None:
                        inp_disp, names, raw_stdin = cd_disp, cd_names, cd_stdin
                        out_exp = _clean_output(raw_out)
                    else:
                        inp_disp = _clean_md(raw_in)
                        out_exp = _clean_output(raw_out)
                        names, raw_stdin = _split_assignments(inp_disp)
                if not inp_disp or not out_exp:
                    continue
                max_len = 1600 if is_table else 600
                if len(out_exp) > max_len:
                    continue
                param_name = ', '.join(names) if names else 'input'
                ex_list.append({'input': inp_disp, 'output': out_exp})
                tc_list.append({
                    'id': len(tc_list) + 1,
                    'label': f'Case {len(tc_list) + 1}',
                    'paramName': param_name,
                    'inputValue': inp_disp,
                    'rawStdin': raw_stdin,
                    'expectedOutput': out_exp,
                })
                backend_cases.append({
                    'label': f'Case {len(backend_cases) + 1}',
                    'input': inp_disp,
                    'raw_stdin': raw_stdin,
                    'expected': out_exp,
                })

            if not backend_cases:
                missing_examples += 1
                continue

            gt_map[slug] = backend_cases
            problems_with_gt += 1
            total_cases += len(backend_cases)

            d['ex'] = ex_list
            d['tc'] = tc_list
            d['tcCount'] = len(tc_list)
            d['hasSuite'] = True
            changed = True

        if changed:
            with open(path, 'w', encoding='utf-8') as f:
                json.dump(data, f, separators=(',', ':'))
            shards_updated += 1

    with gzip.open(OUT_PATH, 'wt', encoding='utf-8') as f:
        json.dump(gt_map, f, separators=(',', ':'))

    gz_kb = os.path.getsize(OUT_PATH) / 1024
    print(f'LC problems with real official ground-truth examples: {problems_with_gt}/{len(lc_slugs)}')
    print(f'Total verified official example test cases extracted: {total_cases:,}')
    print(f'LC problems without parseable examples (left without fake outputs): {missing_examples}')
    print(f'Shards updated: {shards_updated} | {OUT_PATH}: {gz_kb:.1f} KB gz | {time.time()-t0:.2f}s')


if __name__ == '__main__':
    main()

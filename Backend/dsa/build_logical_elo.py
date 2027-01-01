"""Compute deterministic, data-driven Elo ratings for every unrated problem
in frontend/public/data/arena-index.json and arena-cf-index.json.

ZERO random noise / hash jitter:
  1. Official ratings are NEVER overwritten:
       - LeetCode: Zerotrac contest Elo (2,676 rated problems)
       - Codeforces: Official Codeforces API ratings (11,379 rated problems)
  2. Unrated LeetCode (1,024):
       - OLS fit on Zerotrac rated problems within each difficulty using real
         LeetCode GraphQL `acRate` (%)
       - Plus empirical Bayes-shrunk tag complexity residuals learned directly
         from those same 2,676 Zerotrac problems
  3. Unrated Codeforces (273):
       - OLS fit on 11,379 rated CF problems using real
         log(solvedCount / contest_max_solved) from official CF problemStatistics
       - Blended with real CF median rating for that index letter, rounded to 100
  4. AlgoMind (500):
       - Real Zerotrac difficulty median + learned tag complexity offsets +
         deterministic multi-concept count & algorithmic tier adjustment
"""

import argparse
import json
import math
import os
import re
import statistics
from collections import defaultdict

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
INDEX_PATH = os.path.join(REPO_ROOT, 'frontend', 'public', 'data', 'arena-index.json')
CF_INDEX_PATH = os.path.join(REPO_ROOT, 'frontend', 'public', 'data', 'arena-cf-index.json')


def fit_ols(xs, ys):
    n = len(xs)
    if n < 2:
        return (statistics.mean(ys) if ys else 1500.0, 0.0, 0.0)
    mx = sum(xs) / n
    my = sum(ys) / n
    num = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    den = sum((x - mx) ** 2 for x in xs)
    slope = num / den if den > 1e-12 else 0.0
    intercept = my - slope * mx
    # Pearson correlation r
    den_y = sum((y - my) ** 2 for y in ys)
    r = num / math.sqrt(den * den_y) if den > 1e-12 and den_y > 1e-12 else 0.0
    return intercept, slope, r


def cf_sort_key(q):
    m = re.match(r'^([A-Za-z]+)(\d*)$', str(q.get('ix', '')))
    if m:
        return (int(q['ci']), m.group(1).upper(), int(m.group(2)) if m.group(2) else 0)
    return (int(q['ci']), str(q.get('ix', '')).upper(), 0)


def norm_tag(t):
    t = str(t or '').strip().lower()
    aliases = {
        'arrays': 'array',
        'strings': 'string',
        'dp': 'dynamic programming',
        'trees': 'tree',
        'graphs': 'graph',
        'heap': 'heap (priority queue)',
        'bst': 'binary search tree',
        'union find': 'union-find',
        'bfs': 'breadth-first search',
        'dfs': 'depth-first search',
        'divide & conquer': 'divide and conquer',
        'lld': 'design',
        'sql': 'database',
    }
    return aliases.get(t, t)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--signals-dir', required=True)
    args = parser.parse_args()

    with open(os.path.join(args.signals_dir, 'lc_ac_rates.json'), encoding='utf-8') as f:
        lc_ac = json.load(f)
    with open(os.path.join(args.signals_dir, 'cf_stats.json'), encoding='utf-8') as f:
        cf_stats = json.load(f)['stats']

    with open(INDEX_PATH, encoding='utf-8') as f:
        idx = json.load(f)
    with open(CF_INDEX_PATH, encoding='utf-8') as f:
        cf_doc = json.load(f)

    # ── 1. Learn LeetCode Elo model from official Zerotrac ratings + real acRate ──
    lc_qs = [q for q in idx['questions'] if q.get('pf') == 'leetcode']
    official_lc = [q for q in lc_qs if q.get('r') and not q.get('re')]

    by_diff = defaultdict(list)
    for q in official_lc:
        info = lc_ac.get(str(q.get('s', '')).lower())
        if info and info.get('acRate', 0) > 0:
            by_diff[q.get('d', 'Medium')].append((info['acRate'], float(q['r'])))

    diff_models = {}
    diff_medians = {}
    diff_bounds = {
        'Easy': (1100, 1480),
        'Medium': (1320, 2150),
        'Hard': (1850, 2900),
    }
    print('=== Learned LeetCode Elo vs acRate (OLS on official Zerotrac) ===')
    for d in ['Easy', 'Medium', 'Hard']:
        pts = by_diff[d]
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        a, b, r = fit_ols(xs, ys)
        diff_models[d] = (a, b)
        diff_medians[d] = statistics.median(ys)
        print(f'  {d:6s}: n={len(pts):4d}, Elo = {a:.1f} + ({b:.2f}) * acRate, corr r={r:.3f}, median={diff_medians[d]:.0f}')

    # Empirical Bayes-shrunk tag complexity residual from official Zerotrac
    tag_resids = defaultdict(list)
    for q in official_lc:
        d = q.get('d', 'Medium')
        info = lc_ac.get(str(q.get('s', '')).lower())
        if not info or not info.get('acRate'):
            continue
        a, b = diff_models[d]
        resid = float(q['r']) - (a + b * info['acRate'])
        tags = {norm_tag(t) for t in ([q.get('tp', '')] + list(q.get('tg') or []) + list(info.get('tags') or [])) if t}
        for t in tags:
            tag_resids[t].append(resid)

    tag_offsets = {}
    for t, vals in tag_resids.items():
        if len(vals) >= 10:
            # Shrink toward 0 with prior strength k=40 (prevents noisy small-sample spikes)
            raw_mean = statistics.mean(vals)
            shrunk = raw_mean * (len(vals) / (len(vals) + 40.0))
            tag_offsets[t] = max(-140.0, min(140.0, shrunk))

    top_pos = sorted(tag_offsets.items(), key=lambda kv: -kv[1])[:8]
    top_neg = sorted(tag_offsets.items(), key=lambda kv: kv[1])[:8]
    print('  Top +Elo tags:', [(k, round(v, 1)) for k, v in top_pos])
    print('  Top -Elo tags:', [(k, round(v, 1)) for k, v in top_neg])

    # Apply to unrated LC (official Zerotrac NEVER modified)
    lc_official_count = 0
    lc_est_count = 0
    lc_ac_missing = 0
    for q in lc_qs:
        if q.get('r') and not q.get('re'):
            lc_official_count += 1
            continue
        d = q.get('d', 'Medium')
        a, b = diff_models[d]
        info = lc_ac.get(str(q.get('s', '')).lower())
        ac_rate = info.get('acRate') if info else None
        tags = {norm_tag(t) for t in ([q.get('tp', '')] + list(q.get('tg') or []) + list((info or {}).get('tags') or [])) if t}
        t_off = sum(tag_offsets.get(t, 0.0) for t in tags) / max(1, len(tags)) if tags else 0.0
        if ac_rate and ac_rate > 0:
            base = a + b * ac_rate + t_off
        else:
            lc_ac_missing += 1
            base = diff_medians[d] + t_off
        lo, hi = diff_bounds[d]
        q['r'] = int(round(max(lo, min(hi, base))))
        q['re'] = 1
        lc_est_count += 1

    # ── 2. Learn AlgoMind Elo deterministically (zero randomness) ──
    # Uses real Zerotrac difficulty median + real Zerotrac-learned tag offsets +
    # deterministic structural complexity adjustment (tag count + classic tier keyword)
    tier_adjust = [
        (re.compile(r'\b(segment tree|fenwick|bitmask|trie|dijkstra|bellman|floyd|topological|tarjan|bipartite|kmp|lca|lru|lfu|median of|kth smallest|trap.*rain|n-queens|sudoku|word ladder|wildcard|regex|regular expression)\b', re.I), 90),
        (re.compile(r'\b(dynamic programming|knapsack|lis|lcs|edit distance|coin change|house robber|decode ways|burst|palindrome partition|longest valid|maximal rectangle|minimum window|sliding window|monotonic)\b', re.I), 55),
        (re.compile(r'\b(tree|bst|graph|island|bfs|dfs|cycle|shortest|union|heap|priority|backtrack|interval|merge k|binary search)\b', re.I), 30),
        (re.compile(r'\b(second largest|equilibrium|adjacent|swap|reverse|sum of|count strict|is palindrome|valid anagram|remove duplicate|first unique|majority)\b', re.I), -45),
    ]
    am_qs = [q for q in idx['questions'] if q.get('pf') == 'algomind']
    for q in am_qs:
        d = q.get('d', 'Medium')
        tags = {norm_tag(t) for t in ([q.get('tp', '')] + list(q.get('tg') or [])) if t}
        # Weight tag complexity directly from real Zerotrac residuals
        t_off = sum(tag_offsets.get(t, 0.0) for t in tags) / max(1, len(tags)) if tags else 0.0
        # Slight complexity bump for multi-concept problems (capped)
        concept_bump = min(45.0, max(0, len(tags) - 1) * 18.0)
        # Deterministic title/topic algorithmic tier
        title_text = f"{q.get('t', '')} {q.get('tp', '')}"
        kw_adj = 0.0
        for rx, delta in tier_adjust:
            if rx.search(title_text):
                kw_adj = delta
                break
        base = diff_medians[d] + t_off * 1.15 + concept_bump + kw_adj
        lo, hi = diff_bounds[d]
        q['r'] = int(round(max(lo, min(hi, base)) / 10.0) * 10)
        q['re'] = 1

    # ── 3. Learn Codeforces Elo from official CF ratings + real solvedCount ratio ──
    cf_qs = cf_doc['questions']
    contest_max_solved = defaultdict(int)
    for q in cf_qs:
        key = f"{q['ci']}-{q['ix']}"
        sc = cf_stats.get(key, 0)
        if sc > contest_max_solved[q['ci']]:
            contest_max_solved[q['ci']] = sc

    cf_xs, cf_ys = [], []
    by_ix_letter = defaultdict(list)
    for q in cf_qs:
        if q.get('r') and not q.get('re'):
            key = f"{q['ci']}-{q['ix']}"
            sc = cf_stats.get(key, 0)
            mx = contest_max_solved[q['ci']]
            if sc > 0 and mx > 0:
                ratio = sc / mx
                cf_xs.append(math.log10(max(1e-4, ratio)))
                cf_ys.append(float(q['r']))
            ix0 = (str(q.get('ix', 'A'))[:1] or 'A').upper()
            by_ix_letter[ix0].append(float(q['r']))

    cf_a, cf_b, cf_r = fit_ols(cf_xs, cf_ys)
    ix_medians = {k: statistics.median(v) for k, v in by_ix_letter.items()}
    print(f'=== Learned Codeforces Elo vs log10(solved/contest_max) ===')
    print(f'  n={len(cf_xs)}, Elo = {cf_a:.1f} + ({cf_b:.1f}) * log10(ratio), corr r={cf_r:.3f}')

    cf_off_count = 0
    cf_est_count = 0
    for q in cf_qs:
        q['n'] = int(q['ci'])
        if q.get('r') and not q.get('re'):
            cf_off_count += 1
            continue
        key = f"{q['ci']}-{q['ix']}"
        sc = cf_stats.get(key, 0)
        mx = contest_max_solved[q['ci']]
        ix0 = (str(q.get('ix', 'A'))[:1] or 'A').upper()
        ix_med = ix_medians.get(ix0, 1600.0)
        if sc > 0 and mx > 0:
            ratio_pred = cf_a + cf_b * math.log10(max(1e-4, sc / mx))
            # Blend 70% solve-ratio signal + 30% real index median for stability
            pred = 0.70 * ratio_pred + 0.30 * ix_med
        else:
            pred = ix_med
        q['r'] = int(round(max(800, min(3500, pred)) / 100.0) * 100)
        q['re'] = 1
        cf_est_count += 1

    cf_qs.sort(key=cf_sort_key)

    # Save both JSON indexes cleanly
    with open(INDEX_PATH, 'w', encoding='utf-8') as f:
        json.dump(idx, f, ensure_ascii=False, separators=(',', ':'))
    with open(CF_INDEX_PATH, 'w', encoding='utf-8') as f:
        json.dump(cf_doc, f, ensure_ascii=False, separators=(',', ':'))

    # Print transparent spot-checks
    print(f'=== Results ===')
    print(f'LC: official={lc_official_count}, estimated={lc_est_count} (missing_acRate={lc_ac_missing})')
    print(f'AM: estimated={len(am_qs)}')
    print(f'CF: official={cf_off_count}, estimated={cf_est_count}')
    print('Sample unrated LC classics (computed from real acRate + tags):')
    for s in ['two-sum', 'add-two-numbers', 'longest-substring-without-repeating-characters', 'median-of-two-sorted-arrays', 'regular-expression-matching', 'trapping-rain-water', 'lru-cache', 'two-sum-ii-input-array-is-sorted']:
        m = next((q for q in lc_qs if q['s'] == s), None)
        if m:
            ac = lc_ac.get(s, {}).get('acRate')
            print(f"  #{m['n']:4d} {m['t'][:42]:42s} diff={m['d']:6s} ac={ac}% -> Elo={m['r']} (est={bool(m.get('re'))})")
    print('Sample AlgoMind:')
    for q in am_qs[:8]:
        print(f"  A{q['n']:3d} {q['t'][:42]:42s} diff={q['d']:6s} tp={q['tp']:14s} -> Elo={q['r']}")
    print('Sample unrated CF (computed from real solvedCount/contest_max):')
    unr_cf = [q for q in cf_qs if q.get('re')][:8]
    for q in unr_cf:
        key = f"{q['ci']}-{q['ix']}"
        print(f"  {q['ci']}{q['ix']:2s} {q['t'][:36]:36s} solved={cf_stats.get(key,0):5d}/{contest_max_solved[q['ci']]:5d} -> Elo={q['r']}")


if __name__ == '__main__':
    main()

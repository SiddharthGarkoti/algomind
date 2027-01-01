"""Merge community LeetCode company-wise datasets and Zerotrac Elo ratings
into frontend/public/data/arena-index.json.

Sources (downloaded into --sources-dir):
  - zerotrac.json   (zerotrac/leetcode_problem_rating)
  - liquidslr.zip   (liquidslr/leetcode-company-wise-problems)
  - snehasish.zip   (snehasishroy/leetcode-companywise-interview-questions)
  - kaliprem.zip    (Kali-Prem/leetcode-company-wise-interview-questions)
  - krishnadey.zip  (krishnadey30/LeetCode-Questions-CompanyWise)
  - hxu296.zip      (hxu296/leetcode-company-wise-problems-2022)
"""

import argparse
import csv
import gzip
import io
import json
import os
import re
import zipfile
from collections import Counter

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
INDEX_PATH = os.path.join(REPO_ROOT, 'frontend', 'public', 'data', 'arena-index.json')

ALIASES = {
    'facebook': 'Meta',
    'meta': 'Meta',
    'metaplatforms': 'Meta',
    'twitter': 'X (Twitter)',
    'x': 'X (Twitter)',
    'google': 'Google',
    'alphabet': 'Google',
    'amazon': 'Amazon',
    'aws': 'Amazon',
    'microsoft': 'Microsoft',
    'tiktok': 'TikTok',
    'bytedance': 'ByteDance',
    'walmartglobaltech': 'Walmart Labs',
    'walmartlabs': 'Walmart Labs',
    'walmart': 'Walmart Labs',
    'jpmorgan': 'JPMorgan Chase',
    'jpmorganchase': 'JPMorgan Chase',
    'jpmorganchaseco': 'JPMorgan Chase',
    'goldmansachs': 'Goldman Sachs',
    'morganstanley': 'Morgan Stanley',
    'deshaw': 'D.E. Shaw',
    'deeshaw': 'D.E. Shaw',
    'tcs': 'TCS',
    'tataconsultancyservices': 'TCS',
    'twosigma': 'Two Sigma',
    'janestreet': 'Jane Street',
    'citadel': 'Citadel',
    'hrt': 'Hudson River Trading',
    'hudsonrivertrading': 'Hudson River Trading',
    'palantir': 'Palantir Technologies',
    'palantirtechnologies': 'Palantir Technologies',
    'ibm': 'IBM',
    'sap': 'SAP',
    'amd': 'AMD',
    'nvidia': 'Nvidia',
    'paloaltonetworks': 'Palo Alto Networks',
    'capitalone': 'Capital One',
    'aristanetworks': 'Arista Networks',
    'doordash': 'DoorDash',
    'linkedin': 'LinkedIn',
    'github': 'GitHub',
    'paypal': 'PayPal',
    'ebay': 'eBay',
    'salesforce': 'Salesforce',
    'servicenow': 'ServiceNow',
    'vmware': 'VMware',
    'snowflake': 'Snowflake',
    'databricks': 'Databricks',
    'cloudflare': 'Cloudflare',
    'mongodb': 'MongoDB',
    'hubspot': 'HubSpot',
    'docusign': 'DocuSign',
    'workday': 'Workday',
    'zscaler': 'Zscaler',
    'rubrik': 'Rubrik',
    'cohesity': 'Cohesity',
    'confluent': 'Confluent',
    'nutanix': 'Nutanix',
    'atlassian': 'Atlassian',
    'canva': 'Canva',
    'spotify': 'Spotify',
    'netflix': 'Netflix',
    'airbnb': 'Airbnb',
    'uber': 'Uber',
    'lyft': 'Lyft',
    'instacart': 'Instacart',
    'robinhood': 'Robinhood',
    'coinbase': 'Coinbase',
    'stripe': 'Stripe',
    'plaid': 'Plaid',
    'affirm': 'Affirm',
    'block': 'Block (Square)',
    'square': 'Block (Square)',
    'shopify': 'Shopify',
    'rippling': 'Rippling',
    'dropbox': 'Dropbox',
    'reddit': 'Reddit',
    'pinterest': 'Pinterest',
    'snap': 'Snap',
    'snapchat': 'Snap',
    'discord': 'Discord',
    'openai': 'OpenAI',
    'anthropic': 'Anthropic',
    'zoho': 'Zoho',
    'infosys': 'Infosys',
    'wipro': 'Wipro',
    'accenture': 'Accenture',
    'cognizant': 'Cognizant',
    'capgemini': 'Capgemini',
    'oracle': 'Oracle',
    'cisco': 'Cisco',
    'adobe': 'Adobe',
    'intuit': 'Intuit',
    'expedia': 'Expedia',
    'bookingcom': 'Booking.com',
    'booking': 'Booking.com',
    'agoda': 'Agoda',
    'tripadvisor': 'TripAdvisor',
    'visa': 'Visa',
    'mastercard': 'Mastercard',
    'americanexpress': 'American Express',
    'amex': 'American Express',
    'barclays': 'Barclays',
    'blackrock': 'BlackRock',
    'bloomberg': 'Bloomberg',
    'bny': 'BNY Mellon',
    'bnymellon': 'BNY Mellon',
    'wellsfargo': 'Wells Fargo',
    'citibank': 'Citibank',
    'citi': 'Citibank',
    'hsbc': 'HSBC',
    'ubs': 'UBS',
    'deutschebank': 'Deutsche Bank',
    'flipkart': 'Flipkart',
    'swiggy': 'Swiggy',
    'zomato': 'Zomato',
    'razorpay': 'Razorpay',
    'phonepe': 'PhonePe',
    'paytm': 'Paytm',
    'meesho': 'Meesho',
    'myntra': 'Myntra',
    'cred': 'CRED',
    'ola': 'Ola Cabs',
    'olacabs': 'Ola Cabs',
    'qualcomm': 'Qualcomm',
    'intel': 'Intel',
    'broadcom': 'Broadcom',
    'arm': 'ARM',
    'samsung': 'Samsung',
    'apple': 'Apple',
    'tesla': 'Tesla',
    'siemens': 'Siemens',
    'bosch': 'Bosch',
    'ge': 'GE',
    'hcl': 'HCL',
    'lti': 'LTI',
    'ltimindtree': 'LTIMindtree',
    'epam': 'EPAM Systems',
    'epamsystems': 'EPAM Systems',
    'medianet': 'Media.net',
    'directi': 'Directi',
    'inmobi': 'InMobi',
    'dream11': 'Dream11',
    'makemytrip': 'MakeMyTrip',
    'maketrip': 'MakeMyTrip',
    'freshworks': 'Freshworks',
    'browserstack': 'BrowserStack',
    'postman': 'Postman',
    'tekion': 'Tekion',
    'sprinklr': 'Sprinklr',
    'zeta': 'Zeta',
    'curefit': 'CureFit',
    'urbancompany': 'Urban Company',
    'groww': 'Groww',
    'zerodha': 'Zerodha',
    'upstox': 'Upstox',
    'juspay': 'Juspay',
    'nykaa': 'Nykaa',
    'grab': 'Grab',
    'shopee': 'Shopee',
    'sea': 'Sea Group',
    'rakuten': 'Rakuten',
    'yandex': 'Yandex',
    'deloitte': 'Deloitte',
    'ey': 'EY',
    'pwc': 'PwC',
    'kpmg': 'KPMG',
    'techmahindra': 'Tech Mahindra',
    'mindtree': 'Mindtree',
    'mphasis': 'Mphasis',
    'publicissapient': 'Publicis Sapient',
    'persistent': 'Persistent Systems',
    'persistentsystems': 'Persistent Systems',
    'hexaware': 'Hexaware',
    'virtusa': 'Virtusa',
    'synechron': 'Synechron',
    'thoughtworks': 'Thoughtworks',
    'zs': 'ZS Associates',
    'zsassociates': 'ZS Associates',
    'musigma': 'Mu Sigma',
    'fractal': 'Fractal Analytics',
    'towerresearch': 'Tower Research',
    'towerresearchcapital': 'Tower Research',
    'optiver': 'Optiver',
    'imc': 'IMC Trading',
    'imctrading': 'IMC Trading',
    'jump': 'Jump Trading',
    'jumptrading': 'Jump Trading',
    'akuna': 'Akuna Capital',
    'akunacapital': 'Akuna Capital',
    'drw': 'DRW',
    'sig': 'Susquehanna (SIG)',
    'susquehanna': 'Susquehanna (SIG)',
    'point72': 'Point72',
    'millennium': 'Millennium',
    'aqrcapitalmanagement': 'AQR Capital Management',
    'aqr': 'AQR Capital Management',
    'virtu': 'Virtu Financial',
    'waymo': 'Waymo',
    'cruise': 'Cruise',
    'zoox': 'Zoox',
    'aurora': 'Aurora',
    'rivian': 'Rivian',
    'nuro': 'Nuro',
    'anduril': 'Anduril',
    'spacex': 'SpaceX',
    'scaleai': 'Scale AI',
    'perplexity': 'Perplexity',
    'cursor': 'Cursor',
    'figma': 'Figma',
    'notion': 'Notion',
    'linear': 'Linear',
    'vercel': 'Vercel',
    'datadog': 'Datadog',
    'splunk': 'Splunk',
    'elastic': 'Elastic',
    'crowdstrike': 'CrowdStrike',
    'okta': 'Okta',
    'cloudflare': 'Cloudflare',
    'akamai': 'Akamai',
    'fastly': 'Fastly',
    'twilio': 'Twilio',
    'sendgrid': 'Twilio',
    'zoom': 'Zoom',
    'slack': 'Slack',
    'asana': 'Asana',
    'trello': 'Atlassian',
    'miro': 'Miro',
    'amplitude': 'Amplitude',
    'brex': 'Brex',
    'ramp': 'Ramp',
    'gusto': 'Gusto',
    'chime': 'Chime',
    'sofi': 'SoFi',
    'wise': 'Wise',
    'revolut': 'Revolut',
    'klarna': 'Klarna',
    'adyen': 'Adyen',
    'toast': 'Toast',
    'doordash': 'DoorDash',
    'coupang': 'Coupang',
    'mercadolibre': 'MercadoLibre',
    'bol': 'Booking.com',
    'bookingholdings': 'Booking.com',
    'priceline': 'Priceline',
    'airbnb': 'Airbnb',
    'roblox': 'Roblox',
    'unity': 'Unity',
    'epicgames': 'Epic Games',
    'valve': 'Valve',
    'riotgames': 'Riot Games',
    'activision': 'Activision',
    'blizzard': 'Activision Blizzard',
    'electronicarts': 'EA',
    'ea': 'EA',
    'zynga': 'Zynga',
    'gameskraft': 'Gameskraft',
    'gsngames': 'GSN Games',
    'airbusse': 'Airbus',
    'airbus': 'Airbus',
    'boeing': 'Boeing',
    'sony': 'Sony',
    'dell': 'Dell',
    'hp': 'HP',
    'hpe': 'HPE',
    'lenovo': 'Lenovo',
    'ericsson': 'Ericsson',
    'nokia': 'Nokia',
    'verizon': 'Verizon',
    'att': 'AT&T',
    'tmobile': 'T-Mobile',
    'comcast': 'Comcast',
    'disney': 'Disney',
    'hulu': 'Hulu',
    'warnerbros': 'Warner Bros',
    'spotify': 'Spotify',
    'bytedance': 'ByteDance',
    'baidu': 'Baidu',
    'alibaba': 'Alibaba',
    'tencent': 'Tencent',
    'huawei': 'Huawei',
    'xiaomi': 'Xiaomi',
    'jd': 'JD.com',
    'meituan': 'Meituan',
    'pinduoduo': 'Pinduoduo',
    'netease': 'NetEase',
    'didi': 'DiDi',
    'line': 'LINE',
    'mercari': 'Mercari',
    'yahoo': 'Yahoo',
    'ebay': 'eBay',
    'paypal': 'PayPal',
    'ebay': 'eBay',
    'visa': 'Visa',
    'mastercard': 'Mastercard',
    'intuit': 'Intuit',
    'autodesk': 'Autodesk',
    'synopsys': 'Synopsys',
    'cadence': 'Cadence',
    'mathworks': 'MathWorks',
    'texasinstruments': 'Texas Instruments',
    'ti': 'Texas Instruments',
    'micron': 'Micron',
    'westerndigital': 'Western Digital',
    'marvell': 'Marvell',
    'appliedmaterials': 'Applied Materials',
    'kla': 'KLA',
    'asml': 'ASML',
    'juniper': 'Juniper Networks',
    'junipernetworks': 'Juniper Networks',
    'fortinet': 'Fortinet',
    'f5': 'F5 Networks',
    'f5networks': 'F5 Networks',
    'cisco': 'Cisco',
    'arista': 'Arista Networks',
    'box': 'Box',
    'wix': 'Wix',
    'godaddy': 'GoDaddy',
    'squarespace': 'Squarespace',
    'shopify': 'Shopify',
    'etsy': 'Etsy',
    'wayfair': 'Wayfair',
    'chewy': 'Chewy',
    'doordash': 'DoorDash',
    'instacart': 'Instacart',
    'gopuff': 'Gopuff',
    'zillow': 'Zillow',
    'redfin': 'Redfin',
    'compass': 'Compass',
    'coursera': 'Coursera',
    'duolingo': 'Duolingo',
    'udemy': 'Udemy',
    'grammarly': 'Grammarly',
    'canva': 'Canva',
    'quora': 'Quora',
    'nextdoor': 'Nextdoor',
    'yelp': 'Yelp',
    'twitch': 'Twitch',
    'bytedance': 'ByteDance',
    'vimeo': 'Vimeo',
    'roku': 'Roku',
    'sonos': 'Sonos',
    'peloton': 'Peloton',
    'garmin': 'Garmin',
    'strava': 'Strava',
    'ziprecruiter': 'ZipRecruiter',
    'indeed': 'Indeed',
    'glassdoor': 'Glassdoor',
    'karat': 'Karat',
    'hackerrank': 'HackerRank',
    'codesignal': 'CodeSignal',
    'leetcode': 'LeetCode',
    'algomaster': 'AlgoMaster',
    'optum': 'Optum',
    'unitedhealthgroup': 'Optum',
    'epic': 'Epic Systems',
    'epicsystems': 'Epic Systems',
    'cvs': 'CVS Health',
    'johnsonjohnson': 'Johnson & Johnson',
    'pfizer': 'Pfizer',
    'genentech': 'Genentech',
    'mckinsey': 'McKinsey',
    'bcg': 'BCG',
    'bain': 'Bain',
    'bloomberg': 'Bloomberg',
    'reuters': 'Thomson Reuters',
    'thomsonreuters': 'Thomson Reuters',
    'spglobal': 'S&P Global',
    'factset': 'FactSet',
    'moodys': "Moody's",
    'fidelity': 'Fidelity',
    'vanguard': 'Vanguard',
    'schwab': 'Charles Schwab',
    'charlesschwab': 'Charles Schwab',
    'stateStreet': 'State Street',
    'statestreet': 'State Street',
    'discover': 'Discover',
    'synchrony': 'Synchrony',
    'paypal': 'PayPal',
    'mastercard': 'Mastercard',
    'fiserv': 'Fiserv',
    'fis': 'FIS',
    'adp': 'ADP',
    'paychex': 'Paychex',
    'paycom': 'Paycom',
    'paylocity': 'Paylocity',
    'flexport': 'Flexport',
    'samsara': 'Samsara',
    'verkada': 'Verkada',
    'toast': 'Toast',
    'checkr': 'Checkr',
    'lattice': 'Lattice',
    'deel': 'Deel',
    'remote': 'Remote',
    'benchling': 'Benchling',
    'tempus': 'Tempus',
    'flatiron': 'Flatiron Health',
    'oscar': 'Oscar Health',
    'cloverhealth': 'Clover Health',
    'zocdoc': 'Zocdoc',
    'airbnb': 'Airbnb',
    'flexera': 'Flexera',
    'luxoft': 'Luxoft',
    'mitsogo': 'Mitsogo',
    'ivp': 'IVP',
    'analyticsquotient': 'Analytics Quotient',
    '6sense': '6sense',
    '1kosmos': '1Kosmos',
}

# Suffixes to strip from krishnadey-style filenames
KRISHNA_SUFFIX_RE = re.compile(r'_(?:6months|1year|2year|alltime)$', re.IGNORECASE)
SLUG_RE = re.compile(r'/problems/([^/?#\s]+)')


def norm_key(name: str) -> str:
    return re.sub(r'[^a-z0-9]+', '', str(name or '').lower())


def extract_slug(url: str) -> str:
    m = SLUG_RE.search(str(url or ''))
    return m.group(1).lower().strip() if m else ''


def parse_freq(raw, default=15.0) -> float:
    s = str(raw or '').replace('%', '').strip()
    try:
        val = float(s)
        return max(val, 10.0)
    except ValueError:
        return default


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--sources-dir', required=True)
    args = parser.parse_args()
    src = args.sources_dir

    with open(INDEX_PATH, encoding='utf-8') as f:
        idx = json.load(f)

    lc_by_slug = {
        q['s'].lower(): q
        for q in idx['questions']
        if q.get('pf') == 'leetcode' and q.get('s')
    }
    lc_by_num = {
        int(q['n']): q['s'].lower()
        for q in idx['questions']
        if q.get('pf') == 'leetcode' and q.get('n') is not None
    }

    canon_map = {}
    for c in idx.get('companies', []):
        k = norm_key(c)
        if k and k not in canon_map:
            canon_map[k] = str(c).strip()

    def canonicalize(raw_name: str) -> str:
        raw = str(raw_name or '').strip()
        k = norm_key(raw)
        if not k:
            return ''
        if k in ALIASES:
            return ALIASES[k]
        if k in canon_map:
            return canon_map[k]
        if raw == raw.lower():
            pretty = ' '.join(
                w.upper() if len(w) <= 2 and w.isalpha() else w.capitalize()
                for w in re.split(r'[\s_-]+', raw)
                if w
            )
            canon_map[k] = pretty
            return pretty
        canon_map[k] = raw
        return raw

    # Seed from existing arena-index.json tags so nothing curated is lost
    slug_scores: dict[str, dict[str, float]] = {}
    for slug, q in lc_by_slug.items():
        d = slug_scores.setdefault(slug, {})
        for rank, c in enumerate(q.get('c') or []):
            cc = canonicalize(c)
            if cc:
                d[cc] = max(d.get(cc, 0.0), max(12.0, 50.0 - rank * 0.5))

    def record(slug: str, comp: str, score: float):
        if not slug or slug not in lc_by_slug or not comp:
            return False
        d = slug_scores.setdefault(slug, {})
        if score > d.get(comp, -1.0):
            d[comp] = score
        return True

    def resolve_slug(url: str, id_val: str = '') -> str:
        s = extract_slug(url)
        if s in lc_by_slug:
            return s
        try:
            num = int(str(id_val or '').strip())
            return lc_by_num.get(num, '')
        except ValueError:
            return ''

    stats = {}

    # 1. liquidslr (all CSVs — 5. All.csv weighted slightly higher than older slices)
    liq_path = os.path.join(src, 'liquidslr.zip')
    if os.path.exists(liq_path):
        hits = 0
        with zipfile.ZipFile(liq_path) as z:
            for name in z.namelist():
                if not name.lower().endswith('.csv'):
                    continue
                parts = name.split('/')
                if len(parts) < 3:
                    continue
                comp = canonicalize(parts[1])
                recency_boost = 5.0 if 'thirty days' in name.lower() else (3.0 if 'three months' in name.lower() else 0.0)
                with z.open(name) as f:
                    reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8', errors='replace'))
                    for row in reader:
                        slug = resolve_slug(row.get('Link', ''))
                        freq = parse_freq(row.get('Frequency', 0), default=15.0) + recency_boost
                        if record(slug, comp, freq):
                            hits += 1
        stats['liquidslr'] = hits

    # 2. snehasishroy (all CSVs)
    sne_path = os.path.join(src, 'snehasish.zip')
    if os.path.exists(sne_path):
        hits = 0
        with zipfile.ZipFile(sne_path) as z:
            for name in z.namelist():
                if not name.lower().endswith('.csv'):
                    continue
                parts = name.split('/')
                if len(parts) < 3:
                    continue
                comp = canonicalize(parts[1])
                with z.open(name) as f:
                    reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8', errors='replace'))
                    for row in reader:
                        slug = resolve_slug(row.get('URL', ''), row.get('ID', ''))
                        freq = parse_freq(row.get('Frequency %', 0), default=15.0)
                        if record(slug, comp, freq):
                            hits += 1
        stats['snehasishroy'] = hits

    # 3. Kali-Prem (all CSVs)
    kali_path = os.path.join(src, 'kaliprem.zip')
    if os.path.exists(kali_path):
        hits = 0
        with zipfile.ZipFile(kali_path) as z:
            for name in z.namelist():
                if not name.lower().endswith('.csv'):
                    continue
                parts = name.split('/')
                if len(parts) < 3:
                    continue
                comp = canonicalize(parts[1])
                with z.open(name) as f:
                    reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8', errors='replace'))
                    for row in reader:
                        slug = resolve_slug(row.get('URL', ''), row.get('ID', ''))
                        freq = parse_freq(row.get('Frequency %', 0), default=15.0)
                        if record(slug, comp, freq):
                            hits += 1
        stats['kaliprem'] = hits

    # 4. krishnadey30 (all CSVs)
    kris_path = os.path.join(src, 'krishnadey.zip')
    if os.path.exists(kris_path):
        hits = 0
        with zipfile.ZipFile(kris_path) as z:
            for name in z.namelist():
                if not name.lower().endswith('.csv'):
                    continue
                base = os.path.splitext(os.path.basename(name))[0]
                raw_comp = KRISHNA_SUFFIX_RE.sub('', base)
                comp = canonicalize(raw_comp)
                with z.open(name) as f:
                    reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8', errors='replace'))
                    for row in reader:
                        # Strip trailing spaces in column names
                        clean = {str(k).strip(): v for k, v in row.items() if k is not None}
                        slug = resolve_slug(clean.get('Leetcode Question Link', ''), clean.get('ID', ''))
                        freq_raw = parse_freq(clean.get('Frequency', 0), default=0.0)
                        # krishnadey frequency is typically 0..1+ scale
                        score = max(12.0, min(100.0, freq_raw * 60.0)) if freq_raw <= 2.0 else min(100.0, freq_raw)
                        if record(slug, comp, score):
                            hits += 1
        stats['krishnadey30'] = hits

    # 5. hxu296 (companies/*.csv)
    hxu_path = os.path.join(src, 'hxu296.zip')
    if os.path.exists(hxu_path):
        hits = 0
        with zipfile.ZipFile(hxu_path) as z:
            for name in z.namelist():
                if '/companies/' not in name or not name.lower().endswith('.csv'):
                    continue
                base = os.path.splitext(os.path.basename(name))[0]
                comp = canonicalize(base)
                with z.open(name) as f:
                    reader = csv.DictReader(io.TextIOWrapper(f, encoding='utf-8', errors='replace'))
                    for row in reader:
                        slug = resolve_slug(row.get('problem_link', ''))
                        try:
                            occ = float(str(row.get('num_occur', '1')).strip() or 1)
                        except ValueError:
                            occ = 1.0
                        if record(slug, comp, min(100.0, occ * 5.0 + 10.0)):
                            hits += 1
        stats['hxu296'] = hits

    # 6. Zerotrac LeetCode Elo ratings
    zt_path = os.path.join(src, 'zerotrac.json')
    elo_by_slug = {}
    elo_by_id = {}
    if os.path.exists(zt_path):
        with open(zt_path, encoding='utf-8') as f:
            zt = json.load(f)
        for item in zt:
            r = item.get('Rating')
            if not r:
                continue
            rating_int = int(round(float(r)))
            s = str(item.get('TitleSlug') or '').lower().strip()
            if s:
                elo_by_slug[s] = rating_int
            if item.get('ID') is not None:
                elo_by_id[int(item['ID'])] = rating_int

    # Apply merged companies + Elo back into arena-index.json
    comp_counts = Counter()
    lc_with_comp = 0
    lc_with_elo = 0

    for q in idx['questions']:
        if q.get('pf') != 'leetcode':
            continue
        slug = str(q.get('s') or '').lower()
        scores = slug_scores.get(slug) or {}
        if scores:
            sorted_comps = [c for c, _ in sorted(scores.items(), key=lambda kv: (-kv[1], kv[0].lower()))]
            q['c'] = sorted_comps
            lc_with_comp += 1
            for c in sorted_comps:
                comp_counts[c] += 1
        else:
            q['c'] = []

        elo = elo_by_slug.get(slug) or elo_by_id.get(int(q['n']))
        if elo:
            q['r'] = elo
            lc_with_elo += 1

    # Order companies by question count descending; 0 dead companies
    ordered_companies = [c for c, _ in sorted(comp_counts.items(), key=lambda kv: (-kv[1], kv[0].lower()))]
    idx['companies'] = ordered_companies

    raw = json.dumps(idx, ensure_ascii=False, separators=(',', ':'))
    with open(INDEX_PATH, 'w', encoding='utf-8') as f:
        f.write(raw)

    gz_bytes = gzip.compress(raw.encode('utf-8'), compresslevel=9)
    print('Source hits:', stats)
    print(f'LC questions with >=1 company: {lc_with_comp} / {len(lc_by_slug)} ({lc_with_comp*100/len(lc_by_slug):.1f}%)')
    print(f'LC questions with Zerotrac Elo: {lc_with_elo} / {len(lc_by_slug)} ({lc_with_elo*100/len(lc_by_slug):.1f}%)')
    print(f'Total verified companies (>=1 match): {len(ordered_companies)}')
    print('Top 20 companies:', comp_counts.most_common(20))
    print(f'arena-index.json size: {len(raw.encode("utf-8"))/1024:.1f} KB raw, {len(gz_bytes)/1024:.1f} KB gzipped')


if __name__ == '__main__':
    main()

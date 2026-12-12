# Code decides what is valid. The model only suggests values.
import re, datetime
NAMES = {'full_name', 'father_name', 'mother_name'}
ENUM = {'gender': ['Male', 'Female', 'Other'], 'category': ['General', 'SC', 'ST', 'OBC', 'OBC-A', 'OBC-B', 'EWS'], 'qualification': ['Class 10', 'Class 12', 'Graduate']}
TEXT = {'address', 'district', 'board'}
FIELDS = NAMES | set(ENUM) | TEXT | {'dob', 'mobile', 'email', 'pincode', 'passing_year', 'percentage'}
REQ = ['full_name', 'father_name', 'mother_name', 'dob', 'gender', 'category', 'mobile', 'address', 'district', 'pincode', 'qualification', 'board', 'passing_year', 'percentage']
def clean(k, v):
    """returns (value, None) or (None, 'error')"""
    if k not in FIELDS or v is None: return None, 'unknown'
    v = str(v).strip()
    if k in NAMES:
        v = re.sub(r'\s+', ' ', v).upper()
        return (v, None) if re.fullmatch(r"[A-Z][A-Z .'-]{1,59}", v) else (None, 'name')
    if k == 'dob':
        try: d = datetime.date.fromisoformat(v)
        except ValueError: return None, 'dob'
        age = (datetime.date(2027, 1, 1) - d).days / 365.25
        return (v, None) if 10 <= age <= 80 else (None, 'dob')
    if k == 'mobile': return (v, None) if re.fullmatch(r'[6-9]\d{9}', v) else (None, 'mobile')
    if k == 'pincode': return (v, None) if re.fullmatch(r'\d{6}', v) else (None, 'pincode')
    if k == 'email': return (v, None) if re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', v) else (None, 'email')
    if k == 'passing_year': return (v, None) if re.fullmatch(r'(19[89]\d|20[0-2]\d)', v) else (None, k)
    if k == 'percentage':
        try: f = float(v.replace('%', ''))
        except ValueError: return None, k
        return (f'{f:g}', None) if 0 < f <= 100 else (None, k)
    if k in ENUM:
        for o in ENUM[k]:
            if o.lower() == v.lower(): return o, None
        return None, k
    return (v[:100], None) if v else (None, k)
def review(d, p):
    """AI-review step 1 (plain code): missing, wrong, mismatching or odd-order values."""
    I = []
    add = lambda s, f, m: I.append({'sev': s, 'field': f, 'msg': m})
    for k in REQ:
        v = d.get(k)
        if not v: add('error', k, 'Missing'); continue
        val, err = clean(k, v)
        if err: add('error', k, f'Looks wrong: {v}'); continue
        pv = p.get(k)
        if pv:
            b = clean(k, pv)[0] or pv
            if k == 'category' and val.startswith('OBC') and b.startswith('OBC') and (b == 'OBC' or b == val): continue
            if str(val).lower() != str(b).lower(): add('warn', k, f'Form says {val}, saved profile says {b}')
    up = lambda k: (d.get(k) or '').strip().upper()
    if up('father_name') and up('father_name') == up('mother_name'): add('error', 'mother_name', "Same as father's name")
    if up('full_name') and up('full_name') == up('father_name'): add('warn', 'father_name', "Same as candidate's name, please check")
    try:
        by, py = int(d['dob'][:4]), int(d['passing_year'])
        if py - by < 14: add('warn', 'passing_year', f'Passing year {py} looks too early for birth year {by}')
    except Exception: pass
    if not d.get('photo'): add('error', 'photo', 'Photo not attached')
    if not d.get('signature'): add('error', 'signature', 'Signature not attached')
    return I

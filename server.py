# ApplySaathi local server. Serves ./public and stores user data in ./data.
import json
import os
import time
import mimetypes
from urllib.parse import urlparse, parse_qs
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import llm
import validate

import utils.transport
import utils.session
os.makedirs('data/uploads', exist_ok=True)
RV = 'data/reviews.json'


def key(m):
    digits = ''.join(c for c in str(m) if c.isdigit())
    return digits if len(digits) == 10 else '0000000000'


def fpath(m):
    return os.path.join('data', key(m) + '.json')


def load(m):
    try:
        with open(fpath(m), encoding='utf8') as f:
            u = json.load(f)
    except Exception:
        u = {}
    defaults = {
        'profile': {}, 'applications': [], 'docs': {}, 'lang': 'en',
        'field_status': {}, 'conversation': {}
    }
    for k, v in defaults.items():
        u.setdefault(k, v.copy() if isinstance(v, (dict, list)) else v)
    # The 10-digit login number is already the applicant's contact mobile.
    mobile = key(m)
    if mobile != '0000000000' and not u['profile'].get('mobile'):
        u['profile']['mobile'] = mobile
        u['field_status']['mobile'] = 'saved'
    return u


def save(m, u):
    with open(fpath(m), 'w', encoding='utf8') as f:
        json.dump(u, f, ensure_ascii=False, indent=1)


def rv_load():
    try:
        with open(RV, encoding='utf8') as f:
            return json.load(f)
    except Exception:
        return []


def rv_save(items):
    with open(RV, 'w', encoding='utf8') as f:
        json.dump(items, f, ensure_ascii=False, indent=1)


MSG = {
    'no_key': 'AI key or model is not configured. Please type the details manually.',
    'busy': 'AI is busy right now. Please try again in a few minutes.',
    'failed': 'AI request failed. Check the server window and API configuration, then try again.',
    'bad_reply': 'AI reply was not readable. Please try again.',
}


def ai_fail(result):
    error = 'no_key' if result is None else result.get('_error')
    return {'llm': False, 'error': error, 'message': MSG.get(error, MSG['failed'])} if error else None


def apply(u, mobile, result, nonlatin=False, auto_save=False):
    """Validate model fields. OCR mode saves all valid values together; chat mode keeps confirmation behaviour."""
    ambiguous = {
        item.get('field'): item
        for item in (result.get('ambiguous') or [])
        if isinstance(item, dict) and item.get('field') in validate.FIELDS
    }
    saved, confirm, needs_review, errors = {}, [], [], {}
    profile = u.setdefault('profile', {})
    status = u.setdefault('field_status', {})

    model_fields = result.get('fields') if isinstance(result.get('fields'), dict) else {}
    for field, item in model_fields.items():
        if field in ambiguous or not isinstance(item, dict):
            continue
        value, error = validate.clean(field, item.get('value'))
        if error:
            errors[field] = error
            continue
        try:
            confidence = float(item.get('confidence', 0))
        except (TypeError, ValueError):
            confidence = 0.0

        if auto_save:
            # Never replace an already-present profile value with a new OCR guess.
            # A user can explicitly edit it later from the profile/form.
            if profile.get(field) and status.get(field) != 'needs_review':
                saved[field] = profile[field]
                if str(profile[field]).strip().casefold() != str(value).strip().casefold():
                    needs_review.append({
                        'field': field, 'value': value, 'existing_value': profile[field],
                        'confidence': confidence, 'conflict': True
                    })
                continue
            profile[field] = value
            status[field] = 'needs_review' if confidence < 0.80 or (field in validate.NAMES and nonlatin) else 'saved'
            saved[field] = value
            if status[field] == 'needs_review':
                needs_review.append({'field': field, 'value': value, 'confidence': confidence})
        else:
            if confidence < 0.80 or (field in validate.NAMES and nonlatin):
                confirm.append({'field': field, 'value': value})
            else:
                profile[field] = value
                status[field] = 'saved'
                saved[field] = value

    for field, item in ambiguous.items():
        options = [str(option)[:60] for option in (item.get('options') or [])[:4]]
        if auto_save:
            needs_review.append({'field': field, 'value': '', 'options': options, 'confidence': 0})
        else:
            confirm.append({'field': field, 'value': '', 'options': options})

    for field in (result.get('skip') or []):
        if field == 'email':
            profile['skip_email'] = True
            status['email'] = 'skipped'

    if saved or needs_review or result.get('skip'):
        save(mobile, u)

    exam = result.get('exam') if result.get('exam') in ('wbp', 'ssc') else None
    answer = result.get('answer') if isinstance(result.get('answer'), str) else None
    return {
        'llm': True, 'exam': exam, 'saved': saved, 'confirm': confirm,
        'needs_review': needs_review, 'errors': errors, 'answer': answer
    }


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory='public', **kwargs)

    def out(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode('utf8')
        try:
            self.send_response(code)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(body)
        except ConnectionError:
            pass

    def do_GET(self):
        path = urlparse(self.path).path.split('/')
        if self.path.startswith('/api/user/'):
            return self.out(load(path[-1]))
        if self.path.startswith('/api/file/'):
            user = load(path[3])
            doc = user.get('docs', {}).get(path[4])
            if not doc or not os.path.isfile(doc.get('file', '')):
                return self.out({}, 404)
            with open(doc['file'], 'rb') as f:
                body = f.read()
            self.send_response(200)
            self.send_header('Content-Type', doc['mime'])
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            return self.wfile.write(body)
        return super().do_GET()

    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        if self.path.startswith('/api/upload'):
            query = parse_qs(urlparse(self.path).query)
            mobile = query.get('mobile', [''])[0]
            kind = query.get('kind', [''])[0]
            mime = self.headers.get('Content-Type', 'image/jpeg').split(';')[0]
            if kind not in ('photo', 'signature', 'marksheet', 'certificate') or len(raw) > 5_000_000 or not (mime.startswith('image/') or mime == 'application/pdf'):
                return self.out({'error': 'bad upload'}, 400)
            folder = os.path.join('data', 'uploads', key(mobile))
            os.makedirs(folder, exist_ok=True)
            ext = mimetypes.guess_extension(mime) or '.bin'
            file_path = os.path.join(folder, kind + ext)
            with open(file_path, 'wb') as f:
                f.write(raw)
            user = load(mobile)
            user['docs'][kind] = {'file': file_path, 'kb': round(len(raw) / 1024, 1), 'mime': mime}
            save(mobile, user)
            return self.out({'docs': user['docs']})

        try:
            body = json.loads(raw or b'{}')
        except (ValueError, TypeError):
            return self.out({'error': 'invalid_json'}, 400)
        mobile = body.get('mobile', '')
        user = load(mobile)

        if self.path == '/api/profile':
            incoming = body.get('profile', {})
            if not isinstance(incoming, dict):
                return self.out({'error': 'invalid_profile'}, 400)
            old = user.setdefault('profile', {})
            statuses = user.setdefault('field_status', {})
            for field, value in incoming.items():
                if value is None or value == '':
                    continue
                if old.get(field) != value and field in validate.FIELDS:
                    statuses[field] = 'manual'
                old[field] = value
            user['lang'] = body.get('lang', user.get('lang', 'en'))
            save(mobile, user)
            return self.out({'ok': 1, 'profile': user['profile']})

        if self.path == '/api/state':
            incoming = body.get('conversation', {})
            if isinstance(incoming, dict):
                conversation = user.setdefault('conversation', {})
                for field in ('pending_field', 'exam', 'step', 'last_question'):
                    if field in incoming:
                        conversation[field] = incoming[field]
                save(mobile, user)
            return self.out({'ok': 1, 'conversation': user.get('conversation', {})})

        if self.path == '/api/chat':
            message = str(body.get('message', '')).strip()
            conversation = user.setdefault('conversation', {})
            ask = body.get('ask') or conversation.get('pending_field')
            result = llm.understand(message, ask, body.get('lang', 'en'), conversation=conversation)
            failure = ai_fail(result)
            if failure:
                return self.out(failure)
            response = apply(user, mobile, result, any(ord(char) > 127 for char in message), auto_save=False)
            has_extracted_fields = bool(response['saved'] or response['confirm'])
            help_only = bool(response.get('answer')) and not has_extracted_fields
            response['help_only'] = help_only
            if help_only:
                # Keep the pending form field unchanged after answering a side question.
                conversation['pending_field'] = ask
            elif response['saved'] or response['confirm']:
                conversation['pending_field'] = next((field for field in validate.REQ if not user['profile'].get(field) and not user['profile'].get('skip_' + field)), None)
            conversation['last_question'] = ask
            history = conversation.setdefault('history', [])
            history.append({'user': message[:500], 'answer': (response.get('answer') or '')[:500]})
            conversation['history'] = history[-8:]
            save(mobile, user)
            response['pending_field'] = conversation.get('pending_field')
            return self.out(response)

        if self.path == '/api/extract':
            kind = body.get('kind')
            doc = user['docs'].get(kind)
            if not doc or not os.path.isfile(doc.get('file', '')):
                return self.out({'llm': False, 'error': 'no_file', 'message': 'Please upload the document again.'})
            with open(doc['file'], 'rb') as f:
                result = llm.read_document(f.read(), doc['mime'])
            failure = ai_fail(result)
            if failure:
                return self.out(failure)
            response = apply(user, mobile, result, nonlatin=False, auto_save=True)
            profile = user['profile']
            response['got'] = dict(response['saved'])
            response['remaining'] = [field for field in validate.REQ if not profile.get(field) and not profile.get('skip_' + field)]
            response['remaining'] += [field for field in ('photo', 'signature') if field not in user['docs']]
            response['field_status'] = user.get('field_status', {})
            conversation = user.setdefault('conversation', {})
            conversation['pending_field'] = next((field for field in validate.REQ if not profile.get(field) and not profile.get('skip_' + field)), None)
            save(mobile, user)
            return self.out(response)

        if self.path == '/api/review':
            data = body.get('data', {})
            issues = validate.review(data, user['profile'])
            second = llm.second_look(data)
            for issue in (second or {}).get('issues', [])[:6]:
                if isinstance(issue, dict):
                    issues.append({'sev': 'warn', 'field': str(issue.get('field', ''))[:30], 'msg': 'AI: ' + str(issue.get('msg', ''))[:120]})
            return self.out({'issues': issues, 'ok': not any(item['sev'] == 'error' for item in issues), 'ai': ai_fail(second) is None})

        if self.path == '/api/submit':
            if any(item['sev'] == 'error' for item in validate.review(body.get('data', {}), user['profile'])):
                return self.out({'error': 'Form has errors. Run the AI check and fix the red items.'}, 400)
            number = 'DEMO-2027-%04d' % (len(user['applications']) + 1)
            user['applications'].append({
                'no': number, 'exam': body.get('exam'),
                'time': time.strftime('%d-%m-%Y %H:%M'), 'data': body.get('data', {})
            })
            save(mobile, user)
            return self.out({'no': number})

        return self.out({}, 404)


if __name__ == '__main__':
    print('ApplySaathi running: http://localhost:8000/')
    ThreadingHTTPServer(('', 8000), Handler).serve_forever()

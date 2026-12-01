"""Baalvion AI for Python 3.8+. Standard library only.

Keep your API key on your server.

    from baalvion import Baalvion
    ai = Baalvion(os.environ["BAALVION_API_KEY"])
    job = ai.generate(model="auto", task="text_to_image", prompt="A red bicycle")
    done = ai.wait_generation(job["id"])
"""
import hashlib
import hmac
import json
import time
import uuid
from urllib import error, parse, request

FINISHED = ("succeeded", "failed", "canceled")


class BaalvionError(Exception):
    def __init__(self, message, code=None, status=None, details=None):
        super().__init__(message)
        self.code = code
        self.status = status
        self.details = details


class Baalvion:
    def __init__(self, api_key, base_url="https://ai.baalvion.com/api/v1", retries=2, timeout=60):
        if not api_key:
            raise ValueError("An API key is required.")
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.retries = retries
        self.timeout = timeout

    def request(self, method, path, body=None, raw=None, headers=None, query=None):
        headers = dict(headers or {})
        # Only requests that cannot do something twice are retried.
        repeatable = method == "GET" or "Idempotency-Key" in headers
        url = self.base_url + path
        if query:
            clean = {k: v for k, v in query.items() if v is not None}
            if clean:
                url += "?" + parse.urlencode(clean)
        data = raw
        headers.update({"Authorization": "Bearer " + self.api_key, "Accept": "application/json"})
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        elif raw is not None:
            headers["Content-Type"] = "application/octet-stream"
        attempt = 0
        while True:
            try:
                with request.urlopen(request.Request(url, data=data, headers=headers, method=method), timeout=self.timeout) as response:
                    return self._data(response.status, response.read())
            except error.HTTPError as err:
                if repeatable and attempt < self.retries and (err.code == 429 or err.code >= 502):
                    time.sleep(float(err.headers.get("Retry-After") or 0.5 * 2 ** attempt))
                    attempt += 1
                    continue
                return self._data(err.code, err.read())
            except error.URLError as err:
                if repeatable and attempt < self.retries:
                    time.sleep(0.5 * 2 ** attempt)
                    attempt += 1
                    continue
                raise BaalvionError("Could not reach Baalvion AI: %s" % err.reason, code="NETWORK_ERROR")

    @staticmethod
    def _data(status, text):
        try:
            payload = json.loads(text.decode())
        except ValueError:
            payload = {}
        if status >= 400 or not payload.get("success"):
            e = payload.get("error") or {}
            raise BaalvionError(e.get("message") or "Request failed (%s)." % status, e.get("code"), status, e.get("details"))
        return payload.get("data")

    @staticmethod
    def _part(value):
        return parse.quote(str(value), safe="")

    def _wait(self, read, interval=2.0, timeout=900):
        until = time.time() + timeout
        while True:
            current = read()
            if current["status"] in FINISHED:
                return current
            if time.time() > until:
                raise BaalvionError("Timed out waiting. The work continues; read it again later.", code="WAIT_TIMEOUT")
            time.sleep(interval)

    # models, credits, usage
    def models(self):
        return self.request("GET", "/models")

    def credits(self):
        return self.request("GET", "/credits")

    def usage(self, days=None):
        return self.request("GET", "/usage", query={"days": days})

    # generations
    def generate(self, idempotency_key=None, **body):
        return self.request("POST", "/generations", body=body, headers={"Idempotency-Key": idempotency_key or str(uuid.uuid4())})

    def generation(self, job_id):
        return self.request("GET", "/generations/" + self._part(job_id))

    def cancel_generation(self, job_id):
        return self.request("POST", "/generations/%s/cancel" % self._part(job_id))

    def wait_generation(self, job_id, **options):
        return self._wait(lambda: self.generation(job_id), **options)

    def upload(self, data, filename=None, expires_in_seconds=None):
        headers = {}
        if filename:
            headers["X-Filename"] = parse.quote(filename)
        if expires_in_seconds:
            headers["X-Expires-In"] = str(expires_in_seconds)
        return self.request("POST", "/uploads", raw=data, headers=headers)

    def delete_upload(self, upload_id):
        return self.request("DELETE", "/uploads/" + self._part(upload_id))

    # workspaces, posts, writing, workflows
    def workspaces(self):
        return self.request("GET", "/workspaces")

    def _ws(self, ws, rest=""):
        return "/workspaces/%s%s" % (self._part(ws), rest)

    def members(self, ws):
        return self.request("GET", self._ws(ws, "/members"))

    def files(self, ws, kind=None):
        return self.request("GET", self._ws(ws, "/files"), query={"kind": kind})

    def upload_file(self, ws, data, filename=None):
        return self.request("POST", self._ws(ws, "/files"), raw=data, headers={"X-Filename": parse.quote(filename)} if filename else {})

    def posts(self, ws, status=None):
        return self.request("GET", self._ws(ws, "/posts"), query={"status": status})

    def create_post(self, ws, **body):
        return self.request("POST", self._ws(ws, "/posts"), body=body)

    def schedule_post(self, ws, post_id, at):
        return self.request("POST", self._ws(ws, "/posts/%s/schedule" % self._part(post_id)), body={"at": at})

    def analytics(self, ws, days=None):
        return self.request("GET", self._ws(ws, "/analytics"), query={"days": days})

    def write(self, ws, idempotency_key=None, **body):
        return self.request("POST", self._ws(ws, "/copy"), body=body, headers={"Idempotency-Key": idempotency_key or str(uuid.uuid4())})

    def writing(self, ws, copy_id):
        return self.request("GET", self._ws(ws, "/copy/" + self._part(copy_id)))

    def workflows(self, ws):
        return self.request("GET", self._ws(ws, "/workflows"))

    def run_workflow(self, ws, workflow_id, inputs=None, max_credits=None):
        body = {"inputs": inputs or {}}
        if max_credits is not None:
            body["maxCredits"] = max_credits
        return self.request("POST", self._ws(ws, "/workflows/%s/runs" % self._part(workflow_id)), body=body)

    def workflow_run(self, ws, run_id):
        return self.request("GET", self._ws(ws, "/runs/" + self._part(run_id)))


def verify_webhook(body, signature_header, secret, tolerance_seconds=300):
    """True when a webhook really came from Baalvion. `body` is the exact bytes received."""
    fields = dict(p.split("=", 1) for p in (signature_header or "").split(",") if "=" in p)
    if "t" not in fields or "v1" not in fields or not fields["t"].isdigit():
        return False
    if abs(time.time() - int(fields["t"])) > tolerance_seconds:
        return False
    signed = fields["t"].encode() + b"." + (body.encode() if isinstance(body, str) else body)
    return hmac.compare_digest(hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest(), fields["v1"])

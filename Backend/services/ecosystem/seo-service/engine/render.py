"""Reads a page after its scripts have run.

The pages belong to strangers, so the browser gets no network of its own. Every request it makes is
caught and answered by our own fetcher, which refuses private addresses and pins what it resolves.
As a second lock, the browser is pointed at a proxy that does not exist and cannot resolve any name,
so anything that slipped past the catch would go nowhere.
"""

import os
import time
from urllib.parse import urlparse

from fetch_page import fetch_page

TIMEOUT_MS = 20_000
SETTLE_MS = 1_500
MAX_REQUESTS = 80
MAX_BYTES = 12_000_000
ONE_FILE = 3_000_000
BUDGET_SECONDS = 30
NEEDED = {"document", "script", "xhr", "fetch", "stylesheet"}
PASSED_HEADERS = ("content-type", "access-control-allow-origin")
LOCKS = [
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    "--disable-background-networking",
    "--disable-quic",
]


def render(url, fetcher=fetch_page, sandbox=None):
    """Returns {"html", "requests", "refused"}; raises when no browser can be run safely."""
    from playwright.sync_api import sync_playwright  # optional: only needed when rendering is on

    if sandbox is None:
        sandbox = os.environ.get("SEO_RENDER_SANDBOX", "true") != "false"
    spent = {"requests": 0, "bytes": 0, "refused": 0}
    deadline = time.monotonic() + BUDGET_SECONDS

    def answer(route):
        request = route.request
        wanted = (request.method == "GET" and request.resource_type in NEEDED
                  and urlparse(request.url).scheme in ("http", "https")
                  and spent["requests"] < MAX_REQUESTS and spent["bytes"] < MAX_BYTES and time.monotonic() < deadline)
        if not wanted:
            return route.abort()
        spent["requests"] += 1
        page = fetcher(request.url, timeout=8, max_time=10, max_bytes=ONE_FILE, public_only=True)
        if page.get("error") or page.get("content") is None or page.get("too_large"):
            spent["refused"] += 1
            return route.abort()
        body = page["content"].encode("utf-8")
        spent["bytes"] += len(body)
        headers = {k.lower(): v for k, v in (page.get("headers") or {}).items() if k.lower() in PASSED_HEADERS}
        # The text was already decoded, so say what it is now.
        kind = headers.get("content-type", "text/html").split(";")[0]
        headers["content-type"] = f"{kind}; charset=utf-8"
        return route.fulfill(status=page.get("status_code") or 200, headers=headers, body=body)

    with sync_playwright() as driver:
        browser = driver.chromium.launch(args=LOCKS, chromium_sandbox=sandbox, proxy={"server": "http://127.0.0.1:9"})
        try:
            context = browser.new_context(service_workers="block", accept_downloads=False)
            context.route("**/*", answer)
            context.route_web_socket("**/*", lambda socket: socket.close())
            tab = context.new_page()
            tab.goto(url, wait_until="load", timeout=TIMEOUT_MS)
            tab.wait_for_timeout(SETTLE_MS)
            html = tab.content()
        finally:
            browser.close()
    return {"html": html[:ONE_FILE], "requests": spent["requests"], "refused": spent["refused"]}

import os
import socket
import sys
import threading
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "engine"))
sys.path.insert(0, os.path.join(HERE, "..", "..", "engine", "vendor"))

try:
    import playwright  # noqa: F401
    import render
    from fetch_page import fetch_page
except ImportError:
    render = None


class Listener:
    """A server on this machine that nothing in a rendered page may reach."""

    def __init__(self):
        self.hits = 0
        self.socket = socket.socket()
        self.socket.bind(("127.0.0.1", 0))
        self.socket.listen(20)
        self.port = self.socket.getsockname()[1]
        threading.Thread(target=self.accept, daemon=True).start()

    def accept(self):
        while True:
            try:
                connection, _ = self.socket.accept()
            except OSError:
                return
            self.hits += 1
            connection.close()


@unittest.skipIf(render is None, "the browser for rendering is not installed")
class Rendering(unittest.TestCase):
    def test_scripts_run_but_cannot_reach_this_machine_or_its_network(self):
        listener = Listener()
        target = f"127.0.0.1:{listener.port}"
        attack = f"""<html><body><div id="x"></div><img src="http://{target}/i"><script src="/app.js"></script>
<script>
fetch('http://{target}/f').catch(() => {{}});
fetch('http://localhost:{listener.port}/l').catch(() => {{}});
try {{ new WebSocket('ws://{target}/w'); }} catch (e) {{}}
navigator.sendBeacon('http://{target}/b', 'x');
const frame = document.createElement('iframe'); frame.src = 'http://{target}/frame'; document.body.append(frame);
const link = document.createElement('link'); link.rel = 'preconnect'; link.href = 'http://{target}'; document.head.append(link);
try {{ const p = new RTCPeerConnection({{ iceServers: [{{ urls: 'stun:{target}' }}] }}); p.createDataChannel('a'); p.createOffer().then((o) => p.setLocalDescription(o)); }} catch (e) {{}}
</script></body></html>"""
        asked = []

        def fetcher(url, **options):
            asked.append(url)
            self.assertTrue(options["public_only"])
            if url == "https://example.com/":
                return {"content": attack, "status_code": 200, "headers": {"Content-Type": "text/html"}}
            if url == "https://example.com/app.js":
                return {"content": "document.getElementById('x').textContent = 'written by script — ünï';", "status_code": 200,
                        "headers": {"Content-Type": "application/javascript"}}
            return fetch_page(url, **options)

        result = render.render("https://example.com/", fetcher=fetcher)
        self.assertIn("written by script — ünï", result["html"])
        self.assertGreaterEqual(result["refused"], 1)
        self.assertEqual(listener.hits, 0, f"the page reached this machine; asked: {asked}")
        listener.socket.close()


if __name__ == "__main__":
    unittest.main()

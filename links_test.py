"""Exercise the HTTP routes with a temporary database."""
import http.client
import json
import sqlite3
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import run


class LinkTests(unittest.TestCase):
    def test_routes(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "test.sqlite"
            db = sqlite3.connect(path)
            db.execute("CREATE TABLE links(code TEXT PRIMARY KEY, url TEXT)")
            db.close()
            with patch.object(run, "connect", lambda: sqlite3.connect(path)):
                with run.ThreadingHTTPServer(("127.0.0.1", 0), run.Handler) as server:
                    threading.Thread(target=server.serve_forever, daemon=True).start()
                    try:
                        self.check_routes(server.server_address)
                    finally:
                        server.shutdown()

    def check_routes(self, address):
        def request(path, url=None):
            conn = http.client.HTTPConnection(*address, timeout=3)
            headers = {"Host": run.HOST, "Origin": run.ORIGIN,
                       "Content-Type": "application/json"}
            conn.request("POST" if url else "GET", path,
                         json.dumps({"url": url}) if url else None, headers)
            response = conn.getresponse()
            body = response.read()
            conn.close()
            return response, body

        self.assertIn(b"Fold", request("/")[1])
        self.assertTrue(json.loads(request("/health")[1])["ready"])
        self.assertEqual(request("/app.js")[0].status, 200)
        response, script = request("/qr.js")
        self.assertEqual(response.status, 200)
        self.assertEqual(response.getheader("Content-Type"), "text/javascript")
        self.assertIn(b"const FoldQR", script)
        self.assertEqual(request("/studio.sqlite")[0].status, 404)
        url = "https://example.com/test?one=1&two=2"
        with patch("public_links.create", return_value="https://is.gd/example") as create:
            for _ in range(2):
                self.assertEqual(json.loads(request("/publish", url)[1]), "https://is.gd/example")
            for bad in ("http://127.0.0.1:5173/", "http://localhost/", "http://192.168.1.2/", "javascript:alert(1)"):
                self.assertEqual(request("/publish", bad)[0].status, 400)
            create.assert_called_once_with(url)
        short = json.loads(request("/links", url)[1])
        self.assertEqual(short, json.loads(request("/links", url)[1]))
        redirect, _ = request(short.removeprefix(run.ORIGIN))
        self.assertEqual(redirect.status, 302)
        self.assertEqual(redirect.getheader("Location"), url)
        self.assertEqual(request("/links", "javascript:alert(1)")[0].status, 400)
        self.assertEqual(request("/go/missing")[0].status, 404)


if __name__ == "__main__":
    unittest.main()

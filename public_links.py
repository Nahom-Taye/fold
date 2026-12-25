"""Create public shortcuts without exposing the local web server."""
import ipaddress
import json
import re
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError


def validate(url):
    if not isinstance(url, str) or len(url) > 5000:
        raise ValueError("Use a shorter web address.")
    try:
        parsed = urlsplit(url)
        host = (parsed.hostname or "").lower().rstrip(".")
        port = parsed.port
    except ValueError:
        raise ValueError("Check the address and port.") from None
    if (parsed.scheme not in ("https", "http") or parsed.username is not None
            or not host or port == 0 or "\\" in url or any(c.isspace() for c in url)):
        raise ValueError("Paste a full HTTP or HTTPS address without login details.")
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        if ("." not in host or host.endswith((".local", ".internal", ".localhost", ".lan", ".home", ".test"))
                or host.split(".")[-1].isnumeric() or host in ("is.gd", "v.gd")):
            raise ValueError("Use the original public website address.")
    else:
        if not ip.is_global or ip.is_multicast:
            raise ValueError("Local or private addresses cannot be shared.")
    return url


def create(url):
    body = urlencode({"format": "json", "url": url}).encode()
    req = Request("https://is.gd/create.php", data=body, headers={"User-Agent": "Fold/1.0"})
    try:
        with urlopen(req, timeout=12) as response:
            data = json.loads(response.read(8192))
    except HTTPError as exc:
        if exc.code == 429:
            raise ValueError("Too many requests. Try again later.") from None
        raise ValueError("The link service declined this request. Check the address or try later.") from None
    except (URLError, OSError, ValueError):
        raise ValueError("Could not reach is.gd. Check your connection and try again.") from None
    short = data.get("shorturl", "")
    if not re.fullmatch(r"https://is\.gd/[A-Za-z0-9_]+", short):
        raise ValueError("No public link was created. Check your destination or try later.")
    return short


def publish(db, url):
    validate(url)
    db.execute("CREATE TABLE IF NOT EXISTS published(url TEXT PRIMARY KEY, short TEXT NOT NULL)")
    existing = db.execute("SELECT short FROM published WHERE url=?", (url,)).fetchone()
    if existing:
        return existing[0]
    short = create(url)
    db.execute("INSERT OR IGNORE INTO published VALUES (?, ?)", (url, short))
    return short

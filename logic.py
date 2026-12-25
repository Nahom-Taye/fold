"""Store a destination under a compact, unique code."""

import secrets


def shorten(db, url):
    # Reuse a link when the same address is submitted twice.
    existing = db.execute(
        'SELECT code FROM links WHERE url = ?', (url,)
    ).fetchone()
    if existing:
        return existing[0]

    # A collision must never overwrite another destination.
    for _ in range(5):
        code = secrets.token_urlsafe(5)
        saved = db.execute(
            'INSERT OR IGNORE INTO links (code, url) VALUES (?, ?)',
            (code, url),
        )
        if saved.rowcount:
            return code
    raise ValueError('Please try creating the link again.')

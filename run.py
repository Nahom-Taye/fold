from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json,sqlite3,webbrowser
from threading import Timer
from contextlib import closing
from logic import shorten
from public_links import publish


ROOT=Path(__file__).parent
HOST='127.0.0.1:5173'
ORIGIN='http://'+HOST
def connect(): return sqlite3.connect(ROOT/'studio.sqlite')
def check(url):
    u=urlsplit(url)
    if u.scheme not in ('http','https') or not u.hostname or u.username or any(ord(c)<33 for c in url) or '\\' in url:
        raise ValueError('Enter a full HTTP or HTTPS link.')
    url.encode('ascii')
    return url
def action(path,d,db):
    if path=='/publish': return publish(db,d['url'])
    if path=='/links': return ORIGIN+'/go/'+shorten(db,check(d['url']))
    raise ValueError()
class Handler(BaseHTTPRequestHandler):
    def reply(self,data,kind='application/json',status=200):
        if kind=='application/json': data=json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.headers.get('Host')!=HOST: return self.send_error(403)
        if self.path=='/health':
            with closing(connect()) as db:
                db.execute('SELECT code FROM links LIMIT 1')
            return self.reply({'ready':True})
        if self.path.startswith('/go/'):
            with closing(connect()) as db:
                row=db.execute('select url from links where code=?',(self.path[4:],)).fetchone()
            if row:
                self.send_response(302)
                self.send_header('Location',row[0])
                self.end_headers()
                return
        if self.path=='/': return self.reply((ROOT/'index.html').read_bytes(),'text/html; charset=utf-8')
        if self.path in ('/app.js', '/qr.js'):
            return self.reply((ROOT/self.path[1:]).read_bytes(),'text/javascript')
        self.send_error(404)
    def do_POST(self):
        if self.headers.get('Host')!=HOST or self.headers.get('Origin')!=ORIGIN or self.headers.get_content_type()!='application/json': return self.send_error(403)
        try:
            size=int(self.headers['Content-Length'])
            if not 0<size<32768: raise ValueError('Use a shorter address.')
            d=json.loads(self.rfile.read(size))
            with closing(connect()) as db,db:
                result=action(self.path,d,db)
            self.reply(result)
        except Exception as e:
            msg=str(e) if type(e)==ValueError and str(e) else 'Could not process input. Check the file format or connection.'
            self.reply({'error':msg},status=400)
if __name__=='__main__':
    with closing(connect()) as db:
        db.executescript('create table if not exists links(code text primary key,url text);')
    server=ThreadingHTTPServer(('127.0.0.1',5173),Handler)
    print(ORIGIN,flush=True)
    Timer(0.6, webbrowser.open, args=(ORIGIN,)).start()
    server.serve_forever()


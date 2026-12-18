"""Private study ranking. Run with Wrangler logged in or a read-only analytics token."""
import argparse
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import subprocess
from threading import Lock
from time import monotonic
from urllib import request
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
BOOKS = {v['id']: v for v in json.loads((ROOT/'library.json').read_text()) if v.get('published', True)}
PERIODS = (1, 7, 30, 90)
API = 'https://api.cloudflare.com/client/v4/'
cache = {}
lock = Lock()


def credentials(wrangler):
    token = os.getenv('CLOUDFLARE_API_TOKEN')
    if not token:
        result = subprocess.run([wrangler, 'auth', 'token', '--json'], text=True, capture_output=True,
                                timeout=25, check=True, env=dict(os.environ, WRANGLER_SEND_METRICS='false',
                                                                WRANGLER_HIDE_BANNER='true', NO_COLOR='1'))
        auth = json.loads(result.stdout)
        token = auth.get('token') or auth.get('oauth_token') or auth.get('api_token')
    if not token:
        raise ValueError('Missing Cloudflare credentials')
    headers = {'Authorization': 'Bearer ' + token, 'Accept': 'application/json'}
    account = os.getenv('CLOUDFLARE_ACCOUNT_ID')
    if not account:
        with request.urlopen(request.Request(API+'accounts', headers=headers), timeout=12) as res:
            accounts = json.load(res)['result']
        if len(accounts)!=1:
            raise ValueError('Select an account using CLOUDFLARE_ACCOUNT_ID')
        account = accounts[0]['id']
    if not re.fullmatch(r'[0-9a-f]{32}',account):
        raise ValueError('Invalid account')
    return account,headers


def report(days,wrangler):
    if days not in PERIODS:
        raise ValueError('Unsupported time window')
    with lock:
        if days in cache and monotonic()-cache[days][0]<60:
            return cache[days][1]
        account,headers=credentials(wrangler)
        sql=f"""SELECT blob1 AS book, blob2 AS metric, SUM(_sample_interval) AS n
                FROM kovets_reader_study
                WHERE timestamp >= NOW() - INTERVAL '{days}' DAY
                GROUP BY blob1, blob2 FORMAT JSON"""
        url=API+'accounts/'+account+'/analytics_engine/sql'
        req=request.Request(url,data=sql.encode(),headers={**headers,'Content-Type':'text/plain'})
        with request.urlopen(req,timeout=18) as res:
            events=json.load(res)['data']
        rows={k:dict(id=k,title=v['title'],opens=0,studies=0,minutes=0) for k,v in BOOKS.items()}
        for event in events:
            row=rows.get(event['book'])
            if not row:
                continue
            n=int(event['n'])
            if event['metric']=='open':
                row['opens']+=n
            elif event['metric']=='study':
                row['studies']+=n
                row['minutes']+=n
            elif event['metric']=='minute':
                row['minutes']+=n
        result=dict(days=days,asOf=datetime.now(timezone.utc).isoformat(),
                    books=sorted(rows.values(),key=lambda r:(-r['minutes'],-r['studies'],-r['opens'])))
        cache[days]=monotonic(),result
        return result


class Dashboard(BaseHTTPRequestHandler):
    def send(self,data,content,status=200):
        self.send_response(status)
        self.send_header('Content-Type',content)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','private, no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path=urlparse(self.path).path
        if path=='/':
            self.send(Path(__file__).with_name('study_report.html').read_bytes(),'text/html; charset=utf-8')
        elif path in [f'/counts/{d}' for d in PERIODS]:
            try:
                payload=report(int(path.split('/')[-1]),self.server.wrangler)
            except Exception:
                # Never expose credentials or Cloudflare error bodies to the browser.
                return self.send(b'{}','application/json',503)
            self.send(json.dumps(payload).encode(),'application/json')
        elif path.startswith('/cover/') and path[7:] in BOOKS:
            cover=ROOT/BOOKS[path[7:]]['cover']
            self.send(cover.read_bytes(),mimetypes.guess_type(cover)[0])
        else:
            self.send(b'Not found','text/plain',404)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--wrangler',default='wrangler')
    parser.add_argument('--days',type=int,choices=PERIODS,default=30)
    parser.add_argument('--serve',type=int,metavar='PORT')
    parser.add_argument('--host',default='127.0.0.1')
    args=parser.parse_args()
    if args.serve:
        server=ThreadingHTTPServer((args.host,args.serve),Dashboard)
        server.wrangler=args.wrangler
        server.serve_forever()
    else:
        print(json.dumps(report(args.days,args.wrangler),ensure_ascii=False,indent=2))

"""Serve an isolated local artifact renderer; never expose Codex credentials."""
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse,parse_qs
import json,mimetypes
ROOT=Path(__file__).resolve().parents[1]
DATA=(ROOT/'data/encartes').resolve()
queue=json.loads((DATA/'designi/fila-geracao.json').read_text(encoding='utf-8'))
JOBS={i['id']:Path(i['job'])/'revisao-profissional-v2' for i in queue['items']}
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*_):pass
 def send(self,data,mime='application/json',status=200):
  self.send_response(status);self.send_header('Content-Type',mime);self.end_headers();self.wfile.write(data)
 def do_GET(self):
  parsed=urlparse(self.path);q=parse_qs(parsed.query)
  try:
   if parsed.path=='/config':p=JOBS[q['id'][0]]/'plano.json'
   elif parsed.path=='/asset':
    p=Path(q['path'][0]).resolve()
    if not p.is_relative_to(DATA):raise ValueError('asset outside batch')
   elif parsed.path=='/renderer.js':p=DATA/'qa-v2/renderer.js'
   else:
    self.send(b'<!doctype html><html><body style="margin:0"><script type="module" src="/renderer.js"></script></body></html>','text/html');return
   self.send(p.read_bytes(),mimetypes.guess_type(p)[0] or 'application/octet-stream')
  except Exception as ex:self.send(str(ex).encode(),status=400)
 def do_POST(self):
  parsed=urlparse(self.path);q=parse_qs(parsed.query)
  try:
   folder=JOBS[q['id'][0]]/q['format'][0]
   if q['format'][0] not in ['story','post','square','a4','tv']:raise ValueError('format')
   if parsed.path=='/poses':p=folder/'animacao-poses.json'
   else:
    suffix=q['suffix'][0]
    if suffix not in ['produtos','animacao-a','animacao-b']:raise ValueError('suffix')
    p=folder/('previa-'+suffix+'.png')
   p.write_bytes(self.rfile.read(int(self.headers['Content-Length'])));self.send(b'{}')
  except Exception as ex:self.send(str(ex).encode(),status=400)
ThreadingHTTPServer(('127.0.0.1',8877),Handler).serve_forever()

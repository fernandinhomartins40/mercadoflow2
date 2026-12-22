"""Render product and animation QA artifacts in isolated headless Chrome."""
from concurrent.futures import ThreadPoolExecutor,as_completed
from pathlib import Path
import argparse,json,subprocess,time

ROOT=Path(__file__).resolve().parents[1]
CHROME=r'C:\Program Files\Google\Chrome\Application\chrome.exe'
def render(item,fmt,index):
 root=Path(item['job'])/'revisao-profissional-v2'
 target=root/fmt/'animacao-poses.json'
 if target.exists():return item['id'],fmt,'cached'
 profile=ROOT/'data/encartes/qa-v2'/('chrome-qa-'+str(index))
 command=[CHROME,'--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
          '--user-data-dir='+str(profile),'--virtual-time-budget=20000','--dump-dom',
          'http://127.0.0.1:8877/?id='+item['id']+'&format='+fmt]
 p=subprocess.Popen(command,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 start=time.monotonic()
 while not target.exists() and time.monotonic()-start<75:time.sleep(.3)
 if p.poll() is None:p.terminate()
 try:p.wait(timeout=3)
 except subprocess.TimeoutExpired:p.kill();p.wait()
 if not target.exists():raise RuntimeError(item['id']+'/'+fmt+' did not finish')
 return item['id'],fmt,'rendered'
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--formats',nargs='+',default=['post','tv']);p.add_argument('--ids',nargs='*');a=p.parse_args()
 q=json.loads((ROOT/'data/encartes/designi/fila-geracao.json').read_text(encoding='utf-8'))
 tasks=[(it,fmt) for it in q['items'] if not a.ids or it['id'] in a.ids for fmt in a.formats if (Path(it['job'])/'revisao-profissional-v2/plano.json').exists()]
 with ThreadPoolExecutor(max_workers=3) as pool:
  futures=[pool.submit(render,it,fmt,n) for n,(it,fmt) in enumerate(tasks)]
  for f in as_completed(futures):print(*f.result(),flush=True)

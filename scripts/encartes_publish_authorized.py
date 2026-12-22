"""Run on the configured VPS: publish explicitly reviewed themes via admin API.

Uses existing administrator credentials only in memory. Never emits credentials
or tokens. Expected IDs/names are inserted from the reviewed local manifest.
"""
import json
import urllib.request
import urllib.error
from pathlib import Path

EXPECTED = {}  # Filled on stdin by the local orchestrator, never with secrets.
SIZES={'story':(1080,1920),'post':(1080,1350),'square':(1080,1080),'a4':(2480,3508),'tv':(1920,1080)}
BASE='https://mercadoflow.com/api/v1'

def main(expected):
    cfg={}
    for line in Path('/root/mercadoflow-web/.env').read_text().splitlines():
        if '=' in line and not line.startswith('#'):
            k,v=line.split('=',1);cfg[k.strip()]=v.strip().strip(chr(34)).strip(chr(39))
    def request(method,path,body=None,token=None):
        headers={'Content-Type':'application/json'}
        if token:headers['Authorization']='Bearer '+token
        data=json.dumps(body).encode() if body is not None else None
        req=urllib.request.Request(BASE+path,data=data,headers=headers,method=method)
        with urllib.request.urlopen(req,timeout=45) as r:return json.load(r)
    auth=request('POST','/super-admin/auth/login',{'email':cfg['SUPER_ADMIN_EMAIL'],'password':cfg['SUPER_ADMIN_PASSWORD'],'keepConnected':False})
    if auth.get('mfaRequired') or not auth.get('token'):raise RuntimeError('Administrator authentication requires user intervention')
    token=auth['token']
    current=request('GET','/super-admin/art/themes',token=token)
    by_id={str(t['id']):t for t in current}
    # Validate every requested theme before publishing the first one.
    for tid,name in expected.items():
        t=by_id[tid]
        assert t['name']==name,(tid,'unexpected name')
        assert 'teste' not in name.lower(),(tid,'test prefix remains')
        formats={f['format']:f for f in t['formats']}
        assert set(formats)==set(SIZES),(tid,'missing format')
        for fmt,size in SIZES.items():
            f=formats[fmt]
            assert (f['width'],f['height'])==size,(tid,fmt,'dimensions')
            assert f['backgroundUrl'] and f['regions'].get('products'),(tid,fmt,'incomplete')
        assert t['status'] in ('DRAFT','PUBLISHED'),(tid,'unexpected state')
    changed=[]
    for tid in expected:
        if by_id[tid]['status']=='DRAFT':
            updated=request('PATCH','/super-admin/art/themes/'+tid,{'status':'PUBLISHED'},token)
            assert updated['status']=='PUBLISHED'
            changed.append(tid)
    after={str(t['id']):t for t in request('GET','/super-admin/art/themes',token=token)}
    assert all(after[tid]['status']=='PUBLISHED' and after[tid]['name']==name for tid,name in expected.items())
    print(json.dumps({'reviewed':len(expected),'published_now':len(changed),'published_ids':changed,'all_published':True,'themes':[{'id':tid,'name':after[tid]['name'],'status':after[tid]['status'],'formats':len(after[tid]['formats'])} for tid in expected]},ensure_ascii=True),flush=True)

if __name__=='__main__':
    try:main(EXPECTED)
    except urllib.error.HTTPError as exc:
        print(json.dumps({'error':'admin_api_http_error','status':exc.code}));raise SystemExit(1)

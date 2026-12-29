# -*- coding: utf-8 -*-
import sys, time, json, urllib.request, base64, os
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import cdp_eval

ITEM = 3865033749
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
url = 'http://127.0.0.1:8080/json/new?https://steamcommunity.com/sharedfiles/filedetails/?id=%d&l=schinese&cb=%d' % (ITEM, int(time.time()))
try:
    req = urllib.request.Request(url, method='PUT')
    t = json.loads(opener.open(req, timeout=10).read().decode('utf-8'))
    print('new tab:', (t.get('url') or '')[:120])
except Exception as e:
    print('new tab err:', e)
time.sleep(9)

ts = cdp_eval.get_targets()
t = next((x for x in ts if str(ITEM) in (x.get('url') or '')), None)
if not t:
    print('NO TARGET with item id')
    for x in ts[:12]:
        print('  target', x.get('type'), (x.get('title') or '')[:40], (x.get('url') or '')[:100])
else:
    expr = """JSON.stringify({
      href: location.href, title: document.title, ready: document.readyState,
      len: document.documentElement.outerHTML.length,
      itemTitle: (document.querySelector('.workshopItemTitle')||{}).innerText || null,
      main: (document.querySelector('#previewImageMain')||{}).src || null,
      strip: Array.from(document.querySelectorAll('.highlight_strip_item img')).map(function(i){return i.src;}),
      stats: Array.from(document.querySelectorAll('.detailsStatRight')).map(function(e){return e.innerText.trim();}),
      descLen: (document.querySelector('.workshopItemDescription')||{}).innerText ? document.querySelector('.workshopItemDescription').innerText.length : 0,
      text: document.body.innerText.slice(0, 500)
    })"""
    res = cdp_eval.cdp_call(t['webSocketDebuggerUrl'], 'Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
    v = res.get('result', {}).get('result', {}).get('value')
    if isinstance(v, str):
        try:
            o = json.loads(v)
            print(json.dumps(o, ensure_ascii=False, indent=1)[:3000])
        except Exception:
            print(v[:2000])
    else:
        print(json.dumps(res, ensure_ascii=False)[:2000])
    # screenshot
    try:
        shot = cdp_eval.cdp_call(t['webSocketDebuggerUrl'], 'Page.captureScreenshot', {'format': 'png'})
        data = shot.get('result', {}).get('data')
        if data:
            out = r'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchCGGrowth\workshop-page.png'
            open(out, 'wb').write(base64.b64decode(data))
            print('screenshot saved', out, os.path.getsize(out))
    except Exception as e:
        print('screenshot err', e)

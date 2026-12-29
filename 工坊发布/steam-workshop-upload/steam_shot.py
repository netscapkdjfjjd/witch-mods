# -*- coding: utf-8 -*-
import sys, json, base64, urllib.request
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import cdp_eval

def targets():
    op = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    return json.loads(op.open('http://127.0.0.1:8080/json', timeout=5).read().decode('utf-8'))

def main_target():
    for t in targets():
        if t.get('title') == 'Steam' and t.get('type') == 'page':
            return t
    for t in targets():
        if 'createflags=274' in (t.get('url') or ''):
            return t
    return None

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload\steam-window.png'
    t = main_target()
    print('TARGET', t and t.get('title'))
    if t:
        res = cdp_eval.cdp_call(t['webSocketDebuggerUrl'], 'Page.captureScreenshot', {'format': 'png'}, timeout=20)
        data = res.get('result', {}).get('data')
        if data:
            open(out, 'wb').write(base64.b64decode(data))
            print('saved', out)
        else:
            print(json.dumps(res, ensure_ascii=False)[:500])

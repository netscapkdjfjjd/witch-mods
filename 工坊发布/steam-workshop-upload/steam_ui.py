# -*- coding: utf-8 -*-
import sys, json, urllib.request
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
    expr = sys.argv[1] if len(sys.argv) > 1 else 'document.body.innerText.slice(0,3000)'
    if expr.startswith('@'):
        expr = open(expr[1:], 'r', encoding='utf-8').read()
    t = main_target()
    print('TARGET', t and t.get('title'), t and (t.get('url') or '')[:140])
    if t:
        res = cdp_eval.cdp_call(t['webSocketDebuggerUrl'], 'Runtime.evaluate', {'expression': expr, 'returnByValue': True, 'awaitPromise': True})
        val = res.get('result', {}).get('result', {})
        print('TYPE', val.get('type'))
        print(str(val.get('value'))[:6000])
        if res.get('result', {}).get('exceptionDetails'):
            print('EXC', json.dumps(res['result']['exceptionDetails'], ensure_ascii=False)[:500])

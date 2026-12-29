import re, json
s = open('src/ui.js', encoding='utf-8').read()
line = next(x for x in s.splitlines() if x.strip().startswith('var CSS ='))
lit = line.strip()[len('var CSS = '):].rstrip(';')
css = json.loads(lit)
keys = ['.wq-panel', '.wq-body', '.wq-foot', '.wq-snap-list', '.wq-snap', '.wq-snap-foot', '.wq-toggle', '.wq-root']
for x in css.splitlines():
    sel = x.split('{')[0]
    if any(k == sel or (k == '.wq-snap' and sel.startswith('.wq-snap')) for k in keys): print(x[:1000])
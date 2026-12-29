"""Minimal Chrome DevTools Protocol websocket client for Steam webhelper (port 8080)."""
import base64
import json
import os
import socket
import struct
import sys
import urllib.request


def get_targets(port=8080):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open('http://127.0.0.1:%d/json' % port, timeout=5) as r:
        return json.loads(r.read().decode('utf-8'))


def ws_connect(url):
    assert url.startswith('ws://')
    hostport, path = url[5:].split('/', 1)
    path = '/' + path
    host, port = hostport.split(':')
    sock = socket.create_connection((host, int(port)), timeout=10)
    key = base64.b64encode(os.urandom(16)).decode()
    req = (
        'GET %s HTTP/1.1\r\n'
        'Host: %s\r\n'
        'Upgrade: websocket\r\n'
        'Connection: Upgrade\r\n'
        'Sec-WebSocket-Key: %s\r\n'
        'Sec-WebSocket-Version: 13\r\n\r\n'
    ) % (path, hostport, key)
    sock.sendall(req.encode())
    buf = b''
    while b'\r\n\r\n' not in buf:
        chunk = sock.recv(4096)
        if not chunk:
            raise RuntimeError('handshake closed')
        buf += chunk
    head, rest = buf.split(b'\r\n\r\n', 1)
    if b' 101 ' not in head.split(b'\r\n')[0]:
        raise RuntimeError('handshake failed: ' + head.decode('latin1'))
    return sock, rest


def ws_send(sock, text):
    data = text.encode('utf-8')
    header = bytearray([0x81])
    n = len(data)
    if n < 126:
        header.append(0x80 | n)
    elif n < 65536:
        header.append(0x80 | 126)
        header += struct.pack('>H', n)
    else:
        header.append(0x80 | 127)
        header += struct.pack('>Q', n)
    mask = os.urandom(4)
    header += mask
    mask_bytes = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
    sock.sendall(bytes(header) + mask_bytes)


def ws_recv(sock, pending):
    while True:
        if len(pending) < 2:
            pending += sock.recv(65536)
            continue
        b1, b2 = pending[0], pending[1]
        opcode = b1 & 0x0F
        masked = b2 & 0x80
        length = b2 & 0x7F
        pos = 2
        if length == 126:
            while len(pending) < pos + 2:
                pending += sock.recv(65536)
            length = struct.unpack_from('>H', pending, pos)[0]
            pos += 2
        elif length == 127:
            while len(pending) < pos + 8:
                pending += sock.recv(65536)
            length = struct.unpack_from('>Q', pending, pos)[0]
            pos += 8
        if masked:
            while len(pending) < pos + 4:
                pending += sock.recv(65536)
            mask = pending[pos:pos + 4]
            pos += 4
        while len(pending) < pos + length:
            pending += sock.recv(65536)
        payload = pending[pos:pos + length]
        pending = pending[pos + length:]
        if masked:
            payload = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
        if opcode == 1:
            return payload.decode('utf-8', 'replace'), pending
        if opcode == 8:
            raise RuntimeError('websocket closed')
        if opcode == 9:
            # ping -> pong
            sock.sendall(b'\x8a\x80' + os.urandom(4))
        # ignore other opcodes


def cdp_call(ws_url, method, params=None, timeout=15):
    sock, pending = ws_connect(ws_url)
    sock.settimeout(timeout)
    try:
        msg_id = 1
        ws_send(sock, json.dumps({'id': msg_id, 'method': method, 'params': params or {}}))
        while True:
            text, pending = ws_recv(sock, pending)
            obj = json.loads(text)
            if obj.get('id') == msg_id:
                return obj
    finally:
        sock.close()


def evaluate(expression, match_title=None):
    targets = get_targets()
    target = None
    for t in targets:
        if match_title and match_title not in (t.get('title') or ''):
            continue
        if t.get('type') == 'page' and ('about:blank' in (t.get('url') or '') or 'steam' in (t.get('url') or '')):
            target = t
            break
    if target is None:
        target = targets[0]
    res = cdp_call(target['webSocketDebuggerUrl'], 'Runtime.evaluate', {
        'expression': expression, 'returnByValue': True, 'awaitPromise': True
    })
    return target, res


if __name__ == '__main__':
    expr = sys.argv[1] if len(sys.argv) > 1 else 'document.body.innerText.slice(0,2000)'
    match = sys.argv[2] if len(sys.argv) > 2 else None
    target, res = evaluate(expr, match)
    print('TARGET', target.get('title'), target.get('url'))
    print(json.dumps(res, ensure_ascii=False, indent=2)[:8000])

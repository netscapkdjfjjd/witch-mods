# -*- coding: utf-8 -*-
"""Update WitchLoaderGuard Workshop item 3864863753 to v3.1: title + description + content + visibility (previews untouched)."""
import os, sys, time, json, struct
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import upload_witchflow as uw

ITEM_ID = 3864863753
WORK = uw.WORK
state_file = os.path.join(WORK, 'item-state-guard.json')
content_dir = os.path.join(WORK, 'loader-guard-v31-content') + os.sep
title = open(os.path.join(WORK, 'guard-title.txt'), encoding='utf-8').read().strip()
desc = open(os.path.join(WORK, 'guard-description-v31.txt'), encoding='utf-8').read()
note = 'v3.1：loader 私有化 + mod.txt 解析/自动追加修复；跨平台 Node 安装器 install.cjs；新增离线网页补丁器 patcher.html（无 Node / 安卓可用）'
print('title bytes', len(title.encode('utf-8')), 'desc bytes', len(desc.encode('utf-8')), flush=True)
steam = uw.Steam()
try:
    d = steam.dll
    for attempt in range(1, 5):
        print('=== attempt %d ===' % attempt, flush=True)
        handle = d.SteamAPI_ISteamUGC_StartItemUpdate(steam.ugc, uw.APPID, ITEM_ID)
        if not handle or handle == 0xFFFFFFFFFFFFFFFF:
            raise SystemExit('StartItemUpdate failed')
        steps = [
            ('SetItemTitle', lambda: d.SteamAPI_ISteamUGC_SetItemTitle(steam.ugc, handle, title.encode('utf-8'))),
            ('SetItemDescription', lambda: d.SteamAPI_ISteamUGC_SetItemDescription(steam.ugc, handle, desc.encode('utf-8'))),
            ('SetItemContent', lambda: d.SteamAPI_ISteamUGC_SetItemContent(steam.ugc, handle, content_dir.encode('utf-8'))),
            ('SetItemVisibility', lambda: d.SteamAPI_ISteamUGC_SetItemVisibility(steam.ugc, handle, uw.VISIBILITY['public'])),
        ]
        ok_all = True
        for name, fn in steps:
            ok = bool(fn()); print(' ', name, '->', ok, flush=True)
            if not ok: ok_all = False
        if not ok_all:
            time.sleep(6); continue
        call = d.SteamAPI_ISteamUGC_SubmitItemUpdate(steam.ugc, handle, note.encode('utf-8'))
        try:
            cb_id, data = steam.pump(call, timeout=150, progress_handle=handle, progress_label='upload')
        except Exception as ex:
            print('  pump error:', ex, '; retry', flush=True); time.sleep(6); continue
        e_result = struct.unpack_from('<i', data, 0)[0] if len(data) >= 4 else None
        print('SubmitItemUpdateResult eResult=%s' % e_result, flush=True)
        if e_result == uw.ERESULT_OK:
            print('itemState', steam.item_state(ITEM_ID), flush=True)
            st = json.load(open(state_file, encoding='utf-8'))
            st.update({'title': title, 'visibility': 'public', 'contentDir': content_dir,
                       'lastUploadAt': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'changeNote': note})
            json.dump(st, open(state_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
            print('state updated; URL https://steamcommunity.com/sharedfiles/filedetails/?id=%d' % ITEM_ID, flush=True)
            break
        time.sleep(6)
    else:
        raise SystemExit('upload failed after retries')
finally:
    steam.close()

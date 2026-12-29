# -*- coding: utf-8 -*-
"""Update the existing WitchFlow Workshop item to v0.3.0-exp.4 with fresh previews.

Removes all old previews first (RemoveItemPreview, descending index), then sets
the new primary preview + 3 extras, title, description, content and visibility.
Retries the submit on transient EResult != OK (NoConnection etc.).
"""
import os, sys, time, json, ctypes, struct, shutil
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import upload_witchflow as uw

ITEM_ID = 3864857466
WORK = uw.WORK
state_file = os.path.join(WORK, 'item-state.json')
content_dir = os.path.join(WORK, 'content') + os.sep
flow_dir = os.path.join(WORK, 'previews_flow')
preview = os.path.join(flow_dir, '01_hero.jpg')
extras = [os.path.join(flow_dir, n) for n in ('02_battle_speed.jpg', '03_save_pipeline.jpg', '04_usage.jpg')]
old_extra_count = 3  # old item: primary + 3 extras
title = open(os.path.join(WORK, 'flow-title.txt'), encoding='utf-8').read().strip()
desc = open(os.path.join(WORK, 'flow-description.txt'), encoding='utf-8').read()
note = ('v0.3.0-exp.4：回合外合并窗口 1200/4000/5000 ms；保存 JSON 强制紧凑输出；'
        'life 存档备份改用 fs.renameSync（替代整文件 clone+delete）；退出安全（pagehide/beforeunload 立即冲刷）；'
        '预览图换成游戏原生画风。')

backup = state_file + '.bak-before-exp4'
if not os.path.exists(backup):
    shutil.copyfile(state_file, backup)
    print('state backup ->', backup)

steam = uw.Steam()
try:
    d = steam.dll
    d.SteamAPI_ISteamUGC_RemoveItemPreview.restype = ctypes.c_bool
    d.SteamAPI_ISteamUGC_RemoveItemPreview.argtypes = [ctypes.c_void_p, ctypes.c_uint64, ctypes.c_uint32]
    last_err = None
    for attempt in range(1, 4):
        print('=== attempt %d ===' % attempt, flush=True)
        handle = d.SteamAPI_ISteamUGC_StartItemUpdate(steam.ugc, uw.APPID, ITEM_ID)
        if not handle or handle == 0xFFFFFFFFFFFFFFFF:
            raise SystemExit('StartItemUpdate failed')
        steps = []
        # remove every old preview (indices descend); this is idempotent at the API
        # level for retries because each StartItemUpdate starts from the server state.
        for idx in range(old_extra_count, -1, -1):
            steps.append(('RemoveItemPreview[%d]' % idx,
                          lambda i=idx: d.SteamAPI_ISteamUGC_RemoveItemPreview(steam.ugc, handle, i)))
        steps += [
            ('SetItemTitle', lambda: d.SteamAPI_ISteamUGC_SetItemTitle(steam.ugc, handle, title.encode('utf-8'))),
            ('SetItemDescription', lambda: d.SteamAPI_ISteamUGC_SetItemDescription(steam.ugc, handle, desc.encode('utf-8'))),
            ('SetItemContent', lambda: d.SteamAPI_ISteamUGC_SetItemContent(steam.ugc, handle, content_dir.encode('utf-8'))),
            ('SetItemVisibility', lambda: d.SteamAPI_ISteamUGC_SetItemVisibility(steam.ugc, handle, uw.VISIBILITY['public'])),
            ('SetItemPreview', lambda: d.SteamAPI_ISteamUGC_SetItemPreview(steam.ugc, handle, preview.encode('utf-8'))),
        ]
        for i, extra in enumerate(extras):
            steps.append(('AddItemPreviewFile[%d]' % i,
                          lambda p=extra: d.SteamAPI_ISteamUGC_AddItemPreviewFile(steam.ugc, handle, p.encode('utf-8'), 0)))
        ok_all = True
        for name, fn in steps:
            ok = bool(fn())
            print('  %s -> %s' % (name, ok), flush=True)
            if not ok:
                ok_all = False
        if not ok_all:
            print('  a Set/Remove call failed; retrying', flush=True)
            time.sleep(8)
            continue
        call = d.SteamAPI_ISteamUGC_SubmitItemUpdate(steam.ugc, handle, note.encode('utf-8'))
        if not call:
            print('  SubmitItemUpdate invalid handle; retrying', flush=True)
            time.sleep(8)
            continue
        cb_id, data = steam.pump(call, timeout=120, progress_handle=handle, progress_label='upload')
        e_result = struct.unpack_from('<i', data, 0)[0] if len(data) >= 4 else None
        needs = bool(data[4]) if len(data) >= 5 else None
        pub_id = struct.unpack_from('<Q', data, 8)[0] if len(data) >= 16 else ITEM_ID
        print('SubmitItemUpdateResult eResult=%s publishedFileId=%s needsLegalAgreement=%s callbackId=%s' % (e_result, pub_id, needs, cb_id), flush=True)
        if e_result == uw.ERESULT_OK:
            print('itemState after upload:', steam.item_state(ITEM_ID))
            st = json.load(open(state_file, encoding='utf-8'))
            st.update({
                'publishedFileId': int(pub_id or ITEM_ID),
                'title': title,
                'visibility': 'public',
                'contentDir': content_dir,
                'preview': preview,
                'extraPreviews': extras,
                'lastUploadAt': time.strftime('%Y-%m-%dT%H:%M:%S%z'),
                'changeNote': note,
                'previewCleanup': {'replacedOldPreviews': 4, 'kept': ['01_hero.jpg', '02_battle_speed.jpg', '03_save_pipeline.jpg', '04_usage.jpg']},
            })
            json.dump(st, open(state_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
            print('state updated')
            print('URL https://steamcommunity.com/sharedfiles/filedetails/?id=%d' % ITEM_ID)
            break
        last_err = e_result
        print('  submit failed with EResult=%s; waiting to retry' % e_result, flush=True)
        time.sleep(6)
    else:
        raise SystemExit('upload failed after retries, last EResult=%s' % last_err)
finally:
    steam.close()
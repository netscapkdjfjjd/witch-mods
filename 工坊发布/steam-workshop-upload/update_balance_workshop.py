# -*- coding: utf-8 -*-
"""Publish WitchBalance v0.3.1 to Workshop item 3864964093.

Replaces every old preview (RemoveItemPreview descending), sets new title /
description / content / visibility(public) / preview + 3 extras, retries the
submit on transient errors.
"""
import os, sys, time, json, ctypes, struct, shutil
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import upload_witchflow as uw

ITEM_ID = 3864964093
WORK = uw.WORK
state_file = os.path.join(WORK, 'item-state-balance.json')
content_dir = os.path.join(WORK, 'balance-content') + os.sep
pv_dir = os.path.join(WORK, 'previews_balance')
preview = os.path.join(pv_dir, '01_hero.jpg')
extras = [os.path.join(pv_dir, n) for n in ('02_changes.jpg', '03_dodge_guard.jpg', '04_usage.jpg')]
old_preview_count = 4  # primary + 3 extras from v0.3.0
title = open(os.path.join(WORK, 'balance-title.txt'), encoding='utf-8').read().strip()
desc = open(os.path.join(WORK, 'balance-description.txt'), encoding='utf-8').read()
note = ('v0.3.2：集群（每层=一次满血复活）新增每场战斗总获得上限——生命上限 >10 的怪最多获得 5 层、≤10 的怪最多 3 层（可切固定上限）；同时层数上限 2 继续生效；保留 v0.3.1 闪避回滚；预览图/说明同步更新')
print('desc utf8 bytes:', len(desc.encode('utf-8')), 'title bytes:', len(title.encode('utf-8')), flush=True)

backup = state_file + '.bak-before-v031'
if not os.path.exists(backup):
    shutil.copyfile(state_file, backup)
    print('state backup ->', backup, flush=True)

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
        for idx in range(old_preview_count, -1, -1):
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
            print('  a step failed; retry after 8s', flush=True)
            time.sleep(8)
            continue
        call = d.SteamAPI_ISteamUGC_SubmitItemUpdate(steam.ugc, handle, note.encode('utf-8'))
        if not call:
            print('  SubmitItemUpdate invalid handle; retry after 8s', flush=True)
            time.sleep(8)
            continue
        try:
            cb_id, data = steam.pump(call, timeout=150, progress_handle=handle, progress_label='upload')
        except Exception as pumpErr:
            print('  upload callback failed/timeout:', pumpErr, '; retrying', flush=True)
            time.sleep(6)
            continue
        e_result = struct.unpack_from('<i', data, 0)[0] if len(data) >= 4 else None
        needs = bool(data[4]) if len(data) >= 5 else None
        pub_id = struct.unpack_from('<Q', data, 8)[0] if len(data) >= 16 else ITEM_ID
        print('SubmitItemUpdateResult eResult=%s publishedFileId=%s needsLegalAgreement=%s callbackId=%s' % (e_result, pub_id, needs, cb_id), flush=True)
        if e_result == uw.ERESULT_OK:
            print('itemState after upload:', steam.item_state(ITEM_ID), flush=True)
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
                'previewCleanup': {'replacedOldPreviews': 4, 'kept': ['01_hero.jpg', '02_changes.jpg', '03_dodge_guard.jpg', '04_usage.jpg']},
            })
            json.dump(st, open(state_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
            print('state updated', flush=True)
            print('URL https://steamcommunity.com/sharedfiles/filedetails/?id=%d' % ITEM_ID, flush=True)
            break
        last_err = e_result
        print('  submit failed EResult=%s; wait 12s then retry' % e_result, flush=True)
        time.sleep(6)
    else:
        raise SystemExit('upload failed after retries, last EResult=%s' % last_err)
finally:
    steam.close()

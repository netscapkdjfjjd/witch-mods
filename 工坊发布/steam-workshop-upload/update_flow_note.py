# -*- coding: utf-8 -*-
import os, sys, time, json, ctypes, struct
sys.path.insert(0, r'D:\360\魔女黏糊笔记Mod工作区\工坊发布\steam-workshop-upload')
import upload_witchflow as uw
ITEM_ID = 3864857466
work = uw.WORK
state_file = os.path.join(work, 'item-state.json')
note = 'v0.3.0-exp.5：场景切换后新增稳定等待 saveSceneSettleMs（默认 2500 ms），让宝箱房/房间进入的写盘避开转场动画；包含 exp.4 的 1200/4000/5000 合并窗口、存档 JSON 紧凑输出、life 存档 fs.renameSync 快路径与退出安全；预览图同步更新'
steam = uw.Steam()
try:
    d = steam.dll
    for attempt in range(1, 5):
        handle = d.SteamAPI_ISteamUGC_StartItemUpdate(steam.ugc, uw.APPID, ITEM_ID)
        call = d.SteamAPI_ISteamUGC_SubmitItemUpdate(steam.ugc, handle, note.encode('utf-8'))
        if not call:
            time.sleep(5); continue
        cb_id, data = steam.pump(call, timeout=120, progress_handle=handle, progress_label='note')
        e_result = struct.unpack_from('<i', data, 0)[0] if len(data) >= 4 else None
        print('attempt', attempt, 'eResult', e_result, flush=True)
        if e_result == uw.ERESULT_OK:
            st = json.load(open(state_file, encoding='utf-8'))
            st['changeNote'] = note
            json.dump(st, open(state_file, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
            print('state changeNote updated; itemState', steam.item_state(ITEM_ID)); break
        time.sleep(6)
finally:
    steam.close()
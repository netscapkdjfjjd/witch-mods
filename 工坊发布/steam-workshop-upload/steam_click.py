# -*- coding: utf-8 -*-
"""Click at window-relative coords in the Steam SDL window (real mouse event)."""
import ctypes, ctypes.wintypes as wt, sys, time

user32 = ctypes.windll.user32
user32.SetProcessDPIAware()

def find_steam():
    res = []
    @ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)
    def cb(hwnd, lp):
        if user32.IsWindowVisible(hwnd):
            cls = ctypes.create_unicode_buffer(256)
            user32.GetClassNameW(hwnd, cls, 256)
            if cls.value == 'SDL_app':
                n = user32.GetWindowTextLengthW(hwnd)
                buf = ctypes.create_unicode_buffer(n + 1)
                user32.GetWindowTextW(hwnd, buf, n + 1)
                if buf.value == 'Steam':
                    rect = wt.RECT()
                    user32.GetWindowRect(hwnd, ctypes.byref(rect))
                    res.append((hwnd, rect.left, rect.top, rect.right, rect.bottom))
        return True
    user32.EnumWindows(cb, 0)
    return res[0] if res else None

def click_at(x, y):
    user32.SetCursorPos(int(x), int(y))
    time.sleep(0.15)
    user32.mouse_event(0x0002, 0, 0, 0, 0)  # left down
    time.sleep(0.06)
    user32.mouse_event(0x0004, 0, 0, 0, 0)  # left up

if __name__ == '__main__':
    xr = float(sys.argv[1]); yr = float(sys.argv[2])
    w = find_steam()
    print('window', w)
    if w:
        hwnd, l, t, r, b = w
        # make foreground
        user32.SetForegroundWindow(hwnd)
        time.sleep(0.3)
        x = l + xr; y = t + yr
        print('click screen', x, y)
        click_at(x, y)

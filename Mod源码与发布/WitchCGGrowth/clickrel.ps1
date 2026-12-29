param([int]$ProcId,[int]$X,[int]$Y)
Add-Type @"
using System; using System.Runtime.InteropServices;
public class WRel {
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
 [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 public struct RECT { public int L, T, R, B; }
}
"@
$p = Get-Process -Id $ProcId -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $p) { Write-Output ('NO GAME WINDOW for pid ' + $ProcId); exit 1 }
$h = $p.MainWindowHandle
if ([WRel]::GetForegroundWindow() -ne $h) { [void][WRel]::SetForegroundWindow($h); Start-Sleep -Milliseconds 180 }
$r = New-Object WRel+RECT
[void][WRel]::GetWindowRect($h, [ref]$r)
$w = $r.R - $r.L; $hgt = $r.B - $r.T
$sx = $r.L + $X; $sy = $r.T + $Y
if ($X -lt 0 -or $Y -lt 0 -or $X -ge $w -or $Y -ge $hgt) { Write-Output ('OUT OF WINDOW rect=' + $r.L + ',' + $r.T + ',' + $w + ',' + $hgt); exit 2 }
[void][WRel]::SetCursorPos($sx, $sy)
Start-Sleep -Milliseconds 90
[WRel]::mouse_event(0x0002,0,0,0,[UIntPtr]::Zero)
Start-Sleep -Milliseconds 60
[WRel]::mouse_event(0x0004,0,0,0,[UIntPtr]::Zero)
Write-Output ('clicked rel=(' + $X + ',' + $Y + ') screen=(' + $sx + ',' + $sy + ') rect=' + $r.L + ',' + $r.T + ',' + $w + ',' + $hgt)
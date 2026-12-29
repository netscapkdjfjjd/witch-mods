param([int]$ProcId=0,[int]$Grab=0,[int]$Fore=0)
Add-Type @"
using System; using System.Runtime.InteropServices;
public class WRect2 {
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
 [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
 public struct RECT { public int L, T, R, B; }
}
"@
$p = Get-Process -Id $ProcId -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $p) { Write-Output ('NO GAME WINDOW for pid ' + $ProcId); exit 1 }
$h = $p.MainWindowHandle
if ($Fore -eq 1) {
  if ([WRect2]::GetForegroundWindow() -ne $h) {
    [WRect2]::keybd_event(0x12,0,0,[UIntPtr]::Zero)
    [void][WRect2]::SetForegroundWindow($h)
    [WRect2]::keybd_event(0x12,0,2,[UIntPtr]::Zero)
    Start-Sleep -Milliseconds 350
  }
}
$r = New-Object WRect2+RECT
[void][WRect2]::GetWindowRect($h, [ref]$r)
$w = $r.R - $r.L; $hgt = $r.B - $r.T
Write-Output ('RECT ' + $r.L + ' ' + $r.T + ' ' + $w + ' ' + $hgt + ' fg=' + ([WRect2]::GetForegroundWindow() -eq $h) + ' hwnd=' + $h + ' pid=' + $ProcId)
if ($Grab -eq 1) { & 'C:\Users\Administrator\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe' 'D:\360\魔女黏糊笔记Mod工作区\Mod源码与发布\WitchCGGrowth\grab_rect.py' $r.L $r.T $w $hgt }
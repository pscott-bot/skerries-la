@echo off
setlocal
set "DEST=%LOCALAPPDATA%\SkerriesLA"
rem Only clear the Windows setting if it still points at this screensaver.
reg query "HKCU\Control Panel\Desktop" /v SCRNSAVE.EXE 2>nul | find /i "SKERRI" >nul && reg delete "HKCU\Control Panel\Desktop" /v SCRNSAVE.EXE /f >nul
if exist "%DEST%" rmdir /s /q "%DEST%"
if exist "%DEST%" (echo Some files are still in use. Restart Windows and run this again.) else (echo The clocks screensaver has been removed.)
pause

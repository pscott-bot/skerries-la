@echo off
setlocal
title Skerries and LA clocks
set "HERE=%~dp0"
set "DEST=%LOCALAPPDATA%\SkerriesLA"

if not exist "%HERE%clocks\index.html" (
  echo Please unzip the whole folder first, then run install.cmd from inside it.
  goto failed
)

if not exist "%DEST%" mkdir "%DEST%"
if exist "%DEST%\clocks" rmdir /s /q "%DEST%\clocks"
xcopy "%HERE%clocks" "%DEST%\clocks" /e /i /q /y >nul || goto failed

if exist "%HERE%SkerriesLA.scr" (
  copy /y "%HERE%SkerriesLA.scr" "%DEST%\SkerriesLA.scr" >nul || goto failed
  goto ready
)

rem No ready-made screensaver in the folder, so build it with the compiler that comes with Windows.
set "CSC="
for %%D in (Framework64 FrameworkArm64 Framework) do (
  if not defined CSC if exist "%WINDIR%\Microsoft.NET\%%D\v4.0.30319\csc.exe" set "CSC=%WINDIR%\Microsoft.NET\%%D\v4.0.30319\csc.exe"
)
if not defined CSC (
  echo Couldn't find the compiler that normally comes with Windows ^(.NET Framework 4^).
  goto failed
)

echo Building the screensaver...
"%CSC%" /nologo /target:winexe /optimize+ /out:"%DEST%\SkerriesLA.scr" /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll "%HERE%Clocks.cs" || goto failed

:ready
echo Done. Choose how long to wait in the window that opens, then press OK.
start "" rundll32.exe desk.cpl,InstallScreenSaver %DEST%\SkerriesLA.scr
timeout /t 5 >nul
exit /b 0

:failed
echo.
echo The screensaver wasn't installed.
pause
exit /b 1

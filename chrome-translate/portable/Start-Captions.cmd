@echo off
setlocal
pushd "%~dp0" || exit /b 1
echo Chrome Live Captions. Keep this window open while watching.
echo See START-HERE.txt for first-time setup.
"%~dp0runtime\node.exe" "%~dp0chrome-translate\server.mjs"
set "RESULT=%ERRORLEVEL%"
popd
if not "%RESULT%"=="0" pause
exit /b %RESULT%

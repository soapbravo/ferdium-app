@echo off
rem Pulls the latest ferdium-recipes (main), packages them and copies them into a built Ferdium folder.
rem Usage: scripts\add-latest-recipes.cmd [FerdiumFolder]
rem   FerdiumFolder = folder containing Ferdium.exe (default: <repo>\out\win-unpacked)
setlocal EnableExtensions

for %%I in ("%~dp0..") do set "REPO=%%~fI"
set "TARGET=%~1"
if "%TARGET%"=="" set "TARGET=%REPO%\out\win-unpacked"
for %%I in ("%TARGET%") do set "TARGET=%%~fI"
set "DEST=%TARGET%\resources\app.asar.unpacked\recipes"

if not exist "%TARGET%\resources\app.asar" (
  echo [ERROR] "%TARGET%" is not a Ferdium build folder ^(resources\app.asar not found^).
  exit /b 1
)

rem Prefer the portable toolchain matching .nvmrc, if present.
set /p NODE_VERSION=<"%REPO%\.nvmrc"
set "TOOLS=%USERPROFILE%\.toolchains"
if exist "%TOOLS%\node-v%NODE_VERSION%-win-x64\node.exe" (
  set "PATH=%TOOLS%\bin;%TOOLS%\node-v%NODE_VERSION%-win-x64;%PATH%"
  set "COREPACK_HOME=%TOOLS%\corepack"
)
set "COREPACK_ENABLE_DOWNLOAD_PROMPT=0"

echo [1/4] Fetching latest recipes from ferdium-recipes main...
git -C "%REPO%" submodule update --init --remote recipes
if errorlevel 1 goto :fail
for /f "delims=" %%H in ('git -C "%REPO%\recipes" log -1 "--format=%%h %%cs"') do set "RECIPES_REV=%%H"

echo [2/4] Installing recipe packaging tools (frozen lockfile, no install scripts, packages ^>= 3 days old)...
pushd "%REPO%\recipes" || goto :fail
call pnpm install --frozen-lockfile --ignore-scripts --config.minimum-release-age=4320
if errorlevel 1 (popd & goto :fail)

echo [3/4] Packaging recipes...
node scripts\package.js
if errorlevel 1 (popd & goto :fail)
popd

if not exist "%REPO%\recipes\all.json" (
  echo [ERROR] Packaging did not produce recipes\all.json.
  goto :fail
)

echo [4/4] Copying recipes into "%DEST%"...
if not exist "%DEST%" mkdir "%DEST%" || goto :fail
del /q "%DEST%\*.tar.gz" 2>nul
copy /y "%REPO%\recipes\archives\*.tar.gz" "%DEST%\" >nul || goto :fail
copy /y "%REPO%\recipes\all.json" "%DEST%\" >nul || goto :fail
copy /y "%REPO%\recipes\featured.json" "%DEST%\" >nul || goto :fail

rem Icons are not inside the archives; the app loads them from recipes\icons\<id>.svg.
if exist "%DEST%\icons" rmdir /s /q "%DEST%\icons"
mkdir "%DEST%\icons" || goto :fail
for /d %%D in ("%REPO%\recipes\recipes\*") do (
  if exist "%%D\icon.svg" copy /y "%%D\icon.svg" "%DEST%\icons\%%~nxD.svg" >nul || goto :fail
)

set COUNT=0
for %%F in ("%DEST%\*.tar.gz") do set /a COUNT+=1
set ICONS=0
for %%F in ("%DEST%\icons\*.svg") do set /a ICONS+=1
echo.
echo Done: %COUNT% recipes and %ICONS% icons (ferdium-recipes %RECIPES_REV%) installed into
echo   %DEST%
echo Restart Ferdium; installed services update automatically to the newer recipe versions.
exit /b 0

:fail
echo.
echo [FAILED] Recipes were not updated. See the error above.
exit /b 1

@echo off
set PORT=3340
set SHOWCASE=showcase/main-view-shopping-5.4.0
echo Starting HTTP server on port %PORT%...
cd /d "%~dp0..\.."
rem serve.json (cleanUrls: false) is required: the folder name has dots, and without it
rem "serve" shows a directory listing instead of index.html.
start "" npx serve . -p %PORT% -c %SHOWCASE%/serve.json
timeout /t 2 /nobreak >nul
echo.
echo Server running at: http://localhost:%PORT%
echo Open showcase at: http://localhost:%PORT%/%SHOWCASE%/index.html
echo.
start "" "http://localhost:%PORT%/%SHOWCASE%/index.html"

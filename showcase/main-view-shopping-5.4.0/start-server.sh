#!/bin/bash
PORT=3340
SHOWCASE=showcase/main-view-shopping-5.4.0
URL="http://localhost:$PORT/$SHOWCASE/index.html"
echo "Stopping any existing server on port $PORT..."
lsof -ti:$PORT 2>/dev/null | xargs kill -9 2>/dev/null || true
echo "Starting HTTP server on port $PORT..."
cd "$(dirname "$0")/../.."
# serve.json (cleanUrls: false) is required: the folder name has dots, and without it
# `serve` shows a directory listing instead of index.html.
npx serve . -p $PORT -c $SHOWCASE/serve.json &
sleep 2
echo ""
echo "Server running at: http://localhost:$PORT"
echo "Open showcase at: $URL"
if command -v open &> /dev/null; then
    open "$URL"
elif command -v xdg-open &> /dev/null; then
    xdg-open "$URL"
elif command -v start &> /dev/null; then
    start "" "$URL"
fi

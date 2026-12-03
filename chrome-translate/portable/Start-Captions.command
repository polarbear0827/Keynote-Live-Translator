#!/bin/sh
set -eu
cd "$(dirname "$0")"
printf '%s\n' 'Chrome Live Captions. Keep this window open while watching.' 'See START-HERE.txt for first-time setup.'
exec ./runtime/node ./chrome-translate/server.mjs

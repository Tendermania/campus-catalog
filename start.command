#!/bin/bash
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js is not installed. Get it from https://nodejs.org"; exit 1; }
(sleep 1; (open http://localhost:47821 || xdg-open http://localhost:47821) 2>/dev/null) &
node server.js

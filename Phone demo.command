#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo 'Install Node.js 22 or later, or open Scoutleaf.html directly on this Mac.'
  exit 1
fi
echo 'Scoutleaf will share its demo files over this Wi-Fi network until you press Control-C.'
echo 'Use a trusted network. The site has no login. Journals stay on each device.'
read "answer?Press Return to share, or Control-C to cancel. "
node build.mjs
exec node tools/serve.mjs --lan

#!/usr/bin/env bash
# Run in a terminal on the Ubuntu server as the game owner.
set -euo pipefail
cd -- "$(dirname -- "$(realpath -- "${BASH_SOURCE[0]}")")"
if [[ "$PWD" != "$HOME/Game" || ! -O tools/serve.mjs ]]; then
  echo "Run this as the owner of $PWD from the server terminal, without sudo." >&2
  exit 1
fi
umask 077
exec > >(tee -a game-start.log) 2>&1
printf '\n%s  Starting Raipur Rumble on %s as %s\n' "$(date -Is)" "$(hostname)" "$(id -un)"
trap 'echo "Launcher stopped on line $LINENO. See $PWD/game-start.log."' ERR
unit=raipur-rumble.service
source_unit="$PWD/tools/$unit"
local_url=http://127.0.0.1:8001
if [[ ! -x /usr/bin/node || ! -s dist/index.html || ! -f "$source_unit" ]]; then
  echo 'Missing /usr/bin/node, the service file or the built game.' >&2
  exit 1
fi
/usr/bin/node --input-type=module -e 'import {gameHandler} from "./tools/serve.mjs"; gameHandler()'
game_responds() {
  curl --noproxy '*' -fs --max-time 2 "$local_url/" | cmp -s dist/index.html - &&
    curl --noproxy '*' -fs --max-time 2 "$local_url/fist.svg" | cmp -s dist/fist.svg -
}
report_success() {
  echo 'Verified Raipur Rumble locally on TCP port 8001.'
  ss -H -ltn 'sport = :8001' || true
  echo 'Test http://98.70.45.143:8001/ from your browser.'
  echo 'If that fails, check the public IP mapping and inbound TCP 8001 rules on the host and cloud network.'
}
if game_responds; then
  echo 'An existing listener is already serving this game.'
  report_success
  exit 0
fi
manager=false
if systemctl --user show --property=Version --value >/dev/null; then
  manager=true
  existing="$(systemctl --user show "$unit" --property=FragmentPath --value 2>/dev/null || true)"
  if [[ -n "$existing" && ! "$existing" -ef "$source_unit" ]]; then
    echo "A different service already uses $unit at $existing. Nothing changed." >&2
    exit 1
  fi
fi
if ! "$manager" || ! systemctl --user is-active --quiet "$unit"; then
  if ss -H -ltn 'sport = :8001' | grep -q .; then
    echo 'TCP port 8001 already has a different listener. Nothing changed.' >&2
    ss -ltnp 'sport = :8001' >&2
    exit 1
  fi
fi
if "$manager"; then
  systemctl --user enable "$source_unit"
  systemctl --user daemon-reload
  systemctl --user restart "$unit"
else
  echo 'User service manager unavailable. Trying a background Node process without automatic restart.'
  nohup /usr/bin/node tools/serve.mjs </dev/null >>game-server.log 2>&1 &
  game_pid=$!
fi
for attempt in {1..20}; do
  if game_responds; then
    if ! "$manager"; then echo "Background process ID $game_pid"; fi
    report_success
    exit 0
  fi
  if ! "$manager" && ! kill -0 "$game_pid" 2>/dev/null; then break; fi
  sleep .3
done
echo 'The game did not pass the local HTTP check.' >&2
if "$manager"; then
  systemctl --user status --no-pager "$unit" >&2 || true
  journalctl --user -u "$unit" -n 12 --no-pager >&2 || true
else
  tail -10 game-server.log >&2
fi
exit 1

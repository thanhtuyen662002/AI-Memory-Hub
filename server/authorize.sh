#!/bin/bash
set -euo pipefail
# Called by opc only. No input is used as a command or file path.
dir=/home/aimh-link/.ssh
file="$dir/authorized_keys"
read -r id pub
[[ "$id" =~ ^[a-f0-9-]{36}$ ]]
[[ "$pub" = remove || "$pub" =~ ^[A-Za-z0-9+/]{68}$ ]]
exec 8>"$dir/lock"
flock -x 8
touch "$file"
awk -v mark="aimh-$id" '$NF!=mark' "$file" > "$file.next"
if [[ "$pub" != remove ]]; then
 printf 'restrict,command="/opt/ai-memory-hub/node/bin/node /opt/ai-memory-hub/current/server/link.mjs %s" ssh-ed25519 %s aimh-%s\n' "$id" "$pub" "$id" >> "$file.next"
fi
chmod 644 "$file.next"
mv -f "$file.next" "$file"
restorecon "$file"

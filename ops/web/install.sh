#!/bin/bash
set -euo pipefail
test "$(uname -m)" = aarch64
test -x /opt/ai-memory-hub/node/bin/node
root=/opt/finora-web
release=$root/releases/$(date -u +%Y%m%d%H%M%S)
sudo -n install -d -m755 "$root/releases" "$release/public"
sudo -n install -m644 public/* "$release/public"
sudo -n install -m644 server.mjs engine.mjs embedding.mjs document-worker.mjs Caddyfile "$release"
for file in server engine embedding document-worker; do "$root/../ai-memory-hub/node/bin/node" --check "$release/$file.mjs"; done
if ! test -d "$root/cli"; then
 for item in codex:codex antigravity:agy claudecode:claude; do
  agent=${item%:*}
  exe=${item#*:}
  base=/var/lib/aimh-engine/bin/$agent
  version=$(sudo -n cat "$base/active")
  [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
  sudo -n test -f "$base/$version/$exe"
  sudo -n install -d -m755 "$root/cli.next/$agent/$version"
  sudo -n install -m755 "$base/$version/$exe" "$root/cli.next/$agent/$version"
  sudo -n install -m644 "$base/active" "$root/cli.next/$agent"
 done
 sudo -n mv "$root/cli.next" "$root/cli"
fi
sudo -n install -d -m700 /etc/finora-web
if ! sudo -n test -f /etc/finora-web/engine; then
 sudo -n sh -c 'umask 077; openssl rand -hex 32 > /etc/finora-web/engine'
fi
if ! sudo -n test -f /etc/finora-web/key; then
 sudo -n sh -c 'umask 077; openssl rand 32 > /etc/finora-web/key'
fi
if ! sudo -n test -f /etc/finora-web/initial; then
 test -s initial
 sudo -n install -m600 initial /etc/finora-web/initial
fi
if ! test -x "$root/caddy"; then
 curl --max-time 14 -fsSL https://github.com/caddyserver/caddy/releases/download/v2.11.9/caddy_2.11.9_linux_arm64.tar.gz -o caddy.tar.gz
 echo '5e377cff994fc9362a6fcf695c53f226cfca3a3ef85bd3a3687cf252d6310165  caddy.tar.gz' | sha256sum -c -
 tar -xzf caddy.tar.gz caddy
 sudo -n install -m755 caddy "$root/caddy"
fi
"$root/caddy" validate --config "$release/Caddyfile" --adapter caddyfile
old=$(readlink "$root/current" || true)
# A run lives in the engine and goes on while the website changes. Only a new
# engine has to wait for it.
new_engine=1
if test -f "$old/engine.mjs" && cmp -s "$old/engine.mjs" "$release/engine.mjs"; then new_engine=0; fi
if sudo -n test -f /var/lib/finora-web/web.db; then
 sudo -n install -d -m700 /var/backups/finora-web
 sudo -n /opt/ai-memory-hub/node/bin/node --input-type=module -e 'import {DatabaseSync,backup} from "node:sqlite";process.umask(0o077);const db=new DatabaseSync("/var/lib/finora-web/web.db",{readOnly:true});await backup(db,"/var/backups/finora-web/"+Date.now()+".sqlite");db.close()'
fi
# Check before arming rollback. A busy release must leave all services running.
sudo -n mkdir "$root/updating"
trap 'sudo -n rmdir "$root/updating"' EXIT
if test "$new_engine" = 1; then sudo -n /opt/ai-memory-hub/node/bin/node check-idle.mjs; fi
sudo -n install -m644 finora-web.service finora-engine.service finora-https.service /etc/systemd/system/
reload_tls=1
if test -f "$root/current/Caddyfile" && cmp -s "$root/current/Caddyfile" "$release/Caddyfile" && systemctl is-active --quiet finora-https.service; then reload_tls=0; fi
rollback() {
 if test -n "$old"; then
   sudo -n ln -sfn "$old" "$root/current"
   sudo -n systemctl restart finora-web.service finora-https.service
   if ! test -f "$old/engine.mjs"; then sudo -n systemctl stop finora-engine.service
   elif test "$new_engine" = 1; then sudo -n systemctl restart finora-engine.service; fi
 fi
}
trap rollback ERR
sudo -n ln -sfn "$release" "$root/current"
sudo -n restorecon -R "$root" /etc/finora-web /etc/systemd/system/finora-{web,https,engine}.service
sudo -n systemctl daemon-reload
sudo -n systemctl enable finora-web.service finora-https.service finora-engine.service
if test "$new_engine" = 1 || ! systemctl is-active --quiet finora-engine; then
 sudo -n systemctl restart finora-engine.service
fi
sudo -n systemctl restart finora-web.service
# A PC that comes back at once makes the website read all its conversations,
# and it answers nobody for up to 20 seconds. Only silence for a minute is a fault.
answers() {
 local code=0
 for _ in $(seq 20); do
  if curl -fsS --max-time 2 -H 'Host: memory.finora.io.vn' http://127.0.0.1:47840/ >/dev/null 2>&1; then return 0; else code=$?; fi
  sleep 1
 done
 return $code
}
answers
if test "$reload_tls" = 1; then sudo -n systemctl restart finora-https.service; fi
sleep 1
for unit in finora-https finora-web finora-engine; do sudo -n systemctl is-active "$unit"; done
test "$(curl --max-time 2 -s -o /dev/null -w '%{http_code}' http://127.0.0.1:47841/execute)" = 403
trap - ERR
# Only this release and the one before it need their downloads, they are large.
for file in "$root"/releases/*/public/{Cai-Hub-Windows.exe,Hub-Tim-Y.zip}; do
 case "$file" in "$release"/*|"$old"/*) ;; *) sudo -n rm -f -- "$file" ;; esac
done
sudo -n firewall-cmd --zone=public --add-service=https
sudo -n firewall-cmd --permanent --zone=public --add-service=https
ss -ltn | grep -E ':(443|47840) '

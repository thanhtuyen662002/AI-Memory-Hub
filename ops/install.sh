#!/bin/bash
set -euo pipefail
test "$(uname -m)" = aarch64
root=/opt/ai-memory-hub
release="$root/releases/$(date -u +%Y%m%d%H%M%S)"
sudo -n install -d -m755 "$root/releases" "$release"
if ! test -x "$root/node/bin/node"; then
  archive=node-v24.24.0-linux-arm64.tar.xz
  curl -fsS --max-time 150 -o "$archive" "https://nodejs.org/dist/v24.24.0/$archive"
  echo "1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31  $archive" | sha256sum -c -
  sudo -n install -d -m755 "$root/node"
  sudo -n tar -xJf "$archive" --no-same-owner --strip-components=1 -C "$root/node" node-v24.24.0-linux-arm64/bin/node
fi
sudo -n install -d -m700 /etc/memory-hub-m0
sudo -n install -m600 access /etc/memory-hub-m0/access
if ! command -v bwrap >/dev/null; then sudo -n dnf -qy install bubblewrap git-core; fi
if ! sudo -n test -f /etc/memory-hub-m0/engine; then
  sudo -n sh -c 'umask 077; openssl rand -hex 32 > /etc/memory-hub-m0/engine'
fi
printf 'nameserver 1.1.1.1\nnameserver 8.8.8.8\noptions attempts:2 timeout:3\n' | sudo -n tee /etc/memory-hub-m0/engine-resolv >/dev/null
sudo -n chmod 644 /etc/memory-hub-m0/engine-resolv
sudo -n cp -R server agent dist "$release/"
sudo -n chmod -R u=rwX,go=rX "$release"
sudo -n ln -sfn "$release" "$root/current"
if ! id -u aimh-link >/dev/null 2>&1; then
  sudo -n useradd --system -M --home-dir /home/aimh-link --shell /bin/sh aimh-link
fi
test "$(getent passwd aimh-link | cut -d: -f6)" = /home/aimh-link
sudo -n install -d -m755 -o root -g root /home/aimh-link /home/aimh-link/.ssh
sudo -n restorecon -R /home/aimh-link
sudo -n install -m644 ops/memory-hub-m0.service /etc/systemd/system/memory-hub-m0.service
sudo -n restorecon -R "$root" /etc/memory-hub-m0 /etc/systemd/system/memory-hub-m0.service
sudo -n install -m644 ops/aimh-engine.service /etc/systemd/system/aimh-engine.service
sudo -n restorecon /etc/systemd/system/aimh-engine.service
sudo -n systemctl daemon-reload
sudo -n systemctl enable aimh-engine.service
sudo -n systemctl restart aimh-engine.service
sudo -n systemctl enable memory-hub-m0.service
sudo -n systemctl restart memory-hub-m0.service
sleep 2
sudo -n systemctl is-active aimh-engine.service
sudo -n systemctl is-active memory-hub-m0.service
ss -ltn | grep 47831

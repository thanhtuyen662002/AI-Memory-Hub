#!/bin/bash
set -euo pipefail
root=/opt/finora-web
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
cd "$tmp"
for name in onnxruntime-node onnxruntime-common; do
  if [ "$name" = onnxruntime-node ]; then hash='twhs1C2C/BFkz1yc5OY0KIU2GUq6DURO7hD4bx5Q2Qy3nAMJwRXW8xU3NVczE29VA9lolLOYepoD8fjTGOfIqw=='
  else hash='7fdVWjAID1dVhH/G8qK3APARunV4VkBFoCQAP7qp4Wkab0mrorvmc+sqiT+mKXOzDqdjN5j+/Z9nb4gzNPWcyA=='; fi
  curl -fsSL --max-time 180 --retry 2 "https://registry.npmjs.org/$name/-/$name-1.30.0.tgz" -o package.tgz
  test "$(openssl dgst -sha512 -binary package.tgz | openssl base64 -A)" = "$hash"
  mkdir "$name"
  tar -xzf package.tgz --no-same-owner --strip-components=1 -C "$name"
  sudo -n install -d -m755 "$root/node_modules/$name"
  sudo -n cp -R "$name"/. "$root/node_modules/$name/"
  echo "$name OK"
done
sudo -n install -d -m755 "$root/model"
for name in tokenizer_config.json tokenizer.json model_quantized.onnx; do
 case "$name" in
 tokenizer_config.json) path=$name; hash=a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b;;
 tokenizer.json) path=$name; hash=0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39;;
 model_quantized.onnx) path=onnx/$name; hash=f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193;;
 esac
 curl -fsSL --max-time 200 --retry 2 "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/$path" -o "$name"
 echo "$hash  $name" | sha256sum -c -
 sudo -n install -m644 "$name" "$root/model"
done
sudo -n restorecon -R "$root/model" "$root/node_modules"
cd "$root"
/opt/ai-memory-hub/node/bin/node -e 'require("onnxruntime-node");console.log("ONNX OK")'

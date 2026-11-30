#!/usr/bin/env bash
# Build dist-steamos/ana-kata-steamos.tar.gz (web/ + launcher) for copying to another device.
set -euo pipefail
cd "$(dirname "$0")/.."
pnpm build
OUT=dist-steamos
rm -rf "$OUT"; mkdir -p "$OUT/ana-kata"
cp -r dist "$OUT/ana-kata/web"
cp steamos/ana-kata.sh steamos/serve.py "$OUT/ana-kata/"
tar -C "$OUT" -czf "$OUT/ana-kata-steamos.tar.gz" ana-kata
echo "$OUT/ana-kata-steamos.tar.gz"

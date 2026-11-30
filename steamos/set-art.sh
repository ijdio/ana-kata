#!/usr/bin/env bash
# Set the Steam library artwork (grid, hero, logo, wide) of the "Ana Kata" shortcut from steamos/art/.
# The files are too big for one command-line argument, so a throwaway loopback server hands them to Steam's JS.
set -euo pipefail
ART="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)/art"
ID=$(steamui eval "(()=>{const s=appStore.allApps.find(x=>x.display_name==='Ana Kata'&&x.app_type===1073741824);return s?String(s.appid):''})()" | tr -d '"[:space:]')
[ -n "$ID" ] || { echo "no Ana Kata shortcut; run install.sh"; exit 1; }
cd "$ART"
python3 - >/dev/null 2>&1 <<'PY' &
import http.server
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header('Access-Control-Allow-Origin', '*'); super().end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', 8765), H).serve_forever()
PY
SRV=$!; trap 'kill $SRV 2>/dev/null' EXIT; sleep 1
# type: 0 portrait grid, 1 hero, 2 logo, 3 wide
for spec in grid.jpg:jpg:0 hero.jpg:jpg:1 logo.png:png:2 wide.jpg:jpg:3; do
  IFS=: read -r f e t <<<"$spec"
  steamui eval "(async()=>{const r=await fetch('http://127.0.0.1:8765/$f');const b=new Uint8Array(await r.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));await SteamClient.Apps.SetCustomArtworkForApp($ID,btoa(s),'$e',$t)})()" >/dev/null
done
echo "artwork set for appid $ID"

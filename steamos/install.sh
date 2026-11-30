#!/usr/bin/env bash
# Install Ana Kata: copies dist/ + launcher to ~/Applications/ana-kata and adds/updates the Steam
# shortcut "Ana Kata". Safe to rerun: it never creates a second shortcut.
#   pnpm build && bash steamos/install.sh            installs dist/
#   bash steamos/install.sh <dir>  or  ANA_KATA_SRC=<dir> bash steamos/install.sh   installs another build
set -euo pipefail
ROOT="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
DEST="$HOME/Applications/ana-kata"
NAME="Ana Kata"
SRC="${1:-${ANA_KATA_SRC:-$ROOT/dist}}"
[ -f "$SRC/index.html" ] || { echo "no $SRC/index.html: run pnpm build first"; exit 1; }
mkdir -p "$DEST"
rm -rf "$DEST/web"
cp -r "$SRC" "$DEST/web"
cp "$ROOT/steamos/ana-kata.sh" "$ROOT/steamos/serve.py" "$DEST/"
rm -rf "$DEST/art"; cp -r "$ROOT/steamos/art" "$DEST/art"; cp "$ROOT/steamos/art/icon.png" "$DEST/icon.png"
chmod +x "$DEST/ana-kata.sh"
echo "Installed to $DEST"

if ! flatpak info com.google.Chrome >/dev/null 2>&1; then
  echo "Google Chrome Flatpak missing; installing (user)..."
  flatpak install -y --user flathub com.google.Chrome || echo "Install Google Chrome from Discover, then rerun."
fi

EXE="$DEST/ana-kata.sh"
if command -v steamui >/dev/null && steamui eval '1' >/dev/null 2>&1; then
  # Find an existing non-Steam shortcut by name (app_type 1073741824); add only if absent.
  ID=$(steamui eval "(()=>{const s=appStore.allApps.find(x=>x.display_name==='$NAME'&&x.app_type===1073741824);return s?String(s.appid):''})()" | tr -d '"[:space:]')
  if [ -z "$ID" ]; then
    ID=$(steamui eval "SteamClient.Apps.AddShortcut('$NAME','$EXE','$DEST','')" | tr -dc '0-9')
    echo "Added shortcut, appid $ID"
  else
    echo "Shortcut exists, appid $ID; updating"
  fi
  # Quoted paths, or Steam asserts "browse button exe has arguments".
  steamui eval "SteamClient.Apps.SetShortcutExe($ID, '\"$EXE\"')" >/dev/null
  steamui eval "SteamClient.Apps.SetShortcutStartDir($ID, '\"$DEST/\"')" >/dev/null
  steamui eval "SteamClient.Apps.SetShortcutName($ID, '$NAME')" >/dev/null || true
  steamui eval "SteamClient.Apps.SetShortcutIcon($ID, '$DEST/icon.png')" >/dev/null || true
  echo "Shortcut ready. Look under Non-Steam in Game Mode."
elif grep -qa "$EXE" "$HOME"/.local/share/Steam/userdata/*/config/shortcuts.vdf 2>/dev/null; then
  echo "Already in Steam (shortcuts.vdf); not adding again."
elif command -v steamos-add-to-steam >/dev/null; then
  APPS="$HOME/.local/share/applications"; mkdir -p "$APPS"
  cat > "$APPS/ana-kata.desktop" <<EOD
[Desktop Entry]
Type=Application
Name=$NAME
Exec="$EXE"
Categories=Game;
Terminal=false
EOD
  steamos-add-to-steam "$APPS/ana-kata.desktop" && echo "Added to Steam."
else
  echo "Add '$EXE' in Steam: Games > Add a Non-Steam Game."
fi

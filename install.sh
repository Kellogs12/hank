#!/usr/bin/env bash
# dx.bi installer for Stremio Enhanced (Linux / macOS)
#   curl -fsSL https://github.com/Kellogs12/hank/releases/latest/download/install.sh | bash
set -euo pipefail

BASE_URL="${DXBI_BASE_URL:-https://github.com/Kellogs12/hank/releases/latest/download}"

case "$(uname -s)" in
  Darwin) DATA="$HOME/Library/Application Support/stremio-enhanced" ;;
  *)      DATA="$HOME/.config/stremio-enhanced" ;;
esac

bold() { printf '\033[1m%s\033[0m\n' "$*"; }
red()  { printf '\033[1;31m%s\033[0m\n' "$*"; }

bold "HANK — installing into: $DATA"
mkdir -p "$DATA/plugins"

# Hank's plugin-signing public key (the same as tv/plugin-signing.pub, which the TV and phone apps use):
# the plugin is only installed when its signature checks out with it, so a file swapped on the
# download server (or anywhere on the way) is refused
PUBKEY='-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBtX8Qutw9g1pmAu1YtVFXWTpdE2o
8zOa0wovXFzpH4+WOpYeI1zVThh03q+FzsF4Xh9s8LWPvbGimNq8lNmhpA==
-----END PUBLIC KEY-----'

# openssl comes with macOS and practically every Linux; without it the plugin can't be checked
if ! command -v openssl >/dev/null 2>&1; then
  red "openssl isn't installed, so the download can't be checked — aborting, nothing was changed."
  echo "Install openssl with your package manager, then run this again."
  exit 1
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

download() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --retry 3 --retry-delay 2 --retry-connrefused "$BASE_URL/$1" -o "$tmp/$1"
  else
    wget -q --tries=4 --waitretry=2 --retry-connrefused -O "$tmp/$1" "$BASE_URL/$1"
  fi
}

fetch() {
  local name="$1" dest="$2"
  printf '  downloading %-18s' "$name"
  download "$name"
  # sanity check: the file must be the real dx.bi mod, not an error page
  if ! head -c 400 "$tmp/$name" | grep -q "@name Hank"; then
    echo
    red "Download of $name looks wrong — aborting, nothing was changed."
    exit 1
  fi
  # (a release's signature goes up a few minutes after the plugin itself)
  if ! download "$name.sig"; then
    echo
    red "$name's signature isn't there — aborting, nothing was changed."
    echo "A new release gets its signature a few minutes after it's published: try again shortly."
    exit 1
  fi
  printf '%s\n' "$PUBKEY" > "$tmp/hank.pub"
  # the signature is base64 on one line; openssl's own decoder works the same on macOS and Linux
  openssl base64 -d -A -in "$tmp/$name.sig" -out "$tmp/$name.sig.der"
  if ! openssl dgst -sha256 -verify "$tmp/hank.pub" -signature "$tmp/$name.sig.der" "$tmp/$name" >/dev/null 2>&1; then
    echo
    red "$name isn't signed with Hank's key — aborting, nothing was changed."
    exit 1
  fi
  mv "$tmp/$name" "$dest/$name"
  echo " ok (signature checked)"
}

fetch dxbi.plugin.js "$DATA/plugins"

echo
bold "Done. Now in Stremio Enhanced:"
echo "  1. Restart the app"
echo "  2. Settings → Enhanced → Plugins → switch \"Hank\" on (the theme is built in)"
echo
echo "Made for Stremio Enhanced 1.2.0 (the latest full release, not a preview build)."
echo "Tip: turn off Dynamic Hero, Horizontal Navigation, Enhanced Covers and Enhanced Title Bar if you use them."

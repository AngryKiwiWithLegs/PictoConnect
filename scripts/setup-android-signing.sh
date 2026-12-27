#!/bin/bash
# Creates the key that signs PictoConnect for Android and hands GitHub a copy, once.
# Run it on the owner's own computer: bash scripts/setup-android-signing.sh
#
# Android only accepts an update signed with the same key as the version already installed. Losing the key means no
# phone can ever update again without uninstalling, which deletes the learner's words. So this never replaces a key
# that exists; running it again only sends the same key to GitHub again. Nothing secret is printed.
set -euo pipefail

REPO="${PICTOCONNECT_REPO:-AngryKiwiWithLegs/PictoConnect}"
DIR="${PICTOCONNECT_SIGNING_DIR:-$HOME/Documents/PictoConnect-signing}"
KEY="$DIR/pictoconnect-release.p12"
PASS="$DIR/password.txt"

umask 077
mkdir -p "$DIR"
if [ -e "$KEY" ] && [ -e "$PASS" ]; then
  echo "Using the key that is already in $DIR"
elif [ -e "$KEY" ] || [ -e "$PASS" ]; then
  echo "Only one of the two files is in $DIR. Put back the missing one from your backup." >&2
  exit 1
else
  # If GitHub already has a key, a new one would not match the released app. Not being able to look also stops here.
  if [ -z "${PICTOCONNECT_SKIP_UPLOAD:-}" ]; then
    SECRETS="$(GH_TOKEN="$(gh auth token --user "${REPO%%/*}")" gh secret list --repo "$REPO")" ||
      { echo "Could not ask GitHub whether a key exists. Nothing was made; try again when online." >&2; exit 1; }
    if grep -q '^ANDROID_KEYSTORE_BASE64' <<< "$SECRETS"; then
      echo "GitHub already has a signing key, but it is not in $DIR. Restore it from your backup; do not make a new one." >&2
      exit 1
    fi
  fi
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  openssl rand -hex 24 > "$TMP/password"
  openssl req -x509 -newkey rsa:4096 -sha256 -days 18250 -nodes -subj "/CN=PictoConnect" \
    -keyout "$TMP/key.pem" -out "$TMP/cert.pem" 2> /dev/null
  openssl pkcs12 -export -name pictoconnect -inkey "$TMP/key.pem" -in "$TMP/cert.pem" \
    -out "$TMP/key.p12" -passout "file:$TMP/password"
  mv "$TMP/key.p12" "$KEY"
  mv "$TMP/password" "$PASS"
  echo "Made a new key in $DIR"
fi

if [ -z "${PICTOCONNECT_SKIP_UPLOAD:-}" ]; then
  GH_TOKEN="$(gh auth token --user "${REPO%%/*}")"
  export GH_TOKEN
  base64 < "$KEY" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64 --repo "$REPO"
  tr -d '\n' < "$PASS" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$REPO"
  echo "GitHub has its copy."
fi

echo "Fingerprint (public, safe to share):"
openssl pkcs12 -in "$KEY" -passin "file:$PASS" -nokeys 2> /dev/null | openssl x509 -noout -fingerprint -sha256
echo
echo "Now copy the whole folder $DIR somewhere else too, such as a USB stick."

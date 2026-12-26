#!/usr/bin/env bash
# Run from the repository root. The build job never receives the APK signing key.
set -euo pipefail
version=$(python3 -c 'import json;print(json.load(open("desktop/nsh.json"))["version"])')
apk="dist/raindrop-desktop-$version-android.apk"
tools="${ANDROID_HOME:?}/build-tools/36.0.0"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
case "${1:-build}" in
  build)
    (cd desktop && nsh package --target android --format apk --abi arm64-v8a,x86_64 --out "$work")
    mapfile -t files < <(find "$work" -name '*.apk' -type f)
    test "${#files[@]}" -eq 1
    mkdir -p dist
    cp "${files[0]}" "$apk"
    ;;
  sign)
    umask 077
    printf '%s' "${ANDROID_KEYSTORE_BASE64:?}" | base64 -d > "$work/signing.p12"
    unset ANDROID_KEYSTORE_BASE64
    "$tools/apksigner" sign --ks "$work/signing.p12" --ks-key-alias raindrop \
      --ks-pass env:ANDROID_KEYSTORE_PASSWORD --key-pass env:ANDROID_KEYSTORE_PASSWORD \
      --out "$work/release.apk" "$apk"
    unset ANDROID_KEYSTORE_PASSWORD
    "$tools/apksigner" verify --print-certs "$work/release.apk" > "$work/cert"
    grep -Fx 'Signer #1 certificate SHA-256 digest: 34e569dc56631e01b4b6ed3f4ea60e556274742d2134f9bcf289fba12ef8714f' "$work/cert"
    mv "$work/release.apk" "$apk"
    ;;
  *) exit 2 ;;
esac
"$tools/apksigner" verify --verbose "$apk"
"$tools/zipalign" -c 4 "$apk"
unzip -Z1 "$apk" > "$work/contents"
for arch in arm64-v8a x86_64; do grep -Fx "lib/$arch/libnsh.so" "$work/contents"; done
"$tools/aapt" dump permissions "$apk" > "$work/permissions"
for name in INTERNET ACCESS_NETWORK_STATE; do grep -F "android.permission.$name" "$work/permissions"; done

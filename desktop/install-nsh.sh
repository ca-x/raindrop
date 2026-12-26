#!/usr/bin/env bash
# Linux CI: pin the CLI and the Android runtime to the same release as nsh-core.
set -euo pipefail
tools="${RUNNER_TEMP:?}/nsh-tools"
mkdir -p "$tools"
cd "$tools"
fetch() {
  curl -fsSL --retry 4 --retry-all-errors "https://github.com/longbridge/nsh/releases/download/v0.11.0/$1" -o "$1"
  echo "$2  $1" | sha256sum --check -
  tar xzf "$1"
}
fetch nsh-linux-x86_64.tar.gz 518c8536ce9c4bbcf47b5827af70404027a2bb7d287c05f1537d0dbbdd4dc287
if [[ ${1:-} == android ]]; then
  fetch nsh-android.tar.gz 4684cd0e68c5d2620d7906829942a6c2854c7e9c6095bf5af72810ef7eb69fec
  test -s nsh/runtime/android/release/classes.dex
fi
echo "$tools/nsh/bin" >> "$GITHUB_PATH"
"$tools/nsh/bin/nsh" --version

#!/usr/bin/env bash
# Linux CI: pin the CLI and the Android runtime to the same release as nsh-core.
set -euo pipefail
tools="${RUNNER_TEMP:?}/nsh-tools"
mkdir -p "$tools"
cd "$tools"
fetch() {
  curl -fsSL --retry 4 --retry-all-errors "https://github.com/longbridge/nsh/releases/download/v0.11.1/$1" -o "$1"
  echo "$2  $1" | sha256sum --check -
  tar xzf "$1"
}
fetch nsh-linux-x86_64.tar.gz 2458511b198e31e2c561a5ca4ac34bc84d0f4bcf3359eff6980d3c23385087b5
if [[ ${1:-} == android ]]; then
  fetch nsh-android.tar.gz 551749d79b656a8e786e6e30d475a055b6c01798676589b17dfd4e08494f8f89
  test -s nsh/runtime/android/release/classes.dex
fi
echo "$tools/nsh/bin" >> "$GITHUB_PATH"
"$tools/nsh/bin/nsh" --version

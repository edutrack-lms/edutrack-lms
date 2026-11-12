#!/usr/bin/env bash
# Run from tests/, using the Playwright version installed by npm ci.
set -euo pipefail

install_log_dir="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/edutrack-playwright-install"
mkdir -p "$install_log_dir"
install_status=1
for install_attempt in 1 2 3; do
  install_log_file="$install_log_dir/attempt-$install_attempt.log"
  printf 'Playwright Chromium installation attempt %s/3\n' "$install_attempt"
  if timeout --kill-after=10s 300s npx --no-install playwright install --with-deps chromium 2>&1 | tee "$install_log_file"; then
    printf 'Playwright Chromium installation succeeded on attempt %s/3\n' "$install_attempt"
    exit 0
  else
    install_status=$?
    printf 'Playwright installation attempt %s/3 failed with exit %s\n' "$install_attempt" "$install_status" >&2
  fi
  if [ "$install_attempt" -lt 3 ]; then
    sleep 15
  fi
done
printf 'Playwright installation failed after 3 attempts; failing the job.\n' >&2
exit "$install_status"

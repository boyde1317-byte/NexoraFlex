#!/bin/sh
set -eu

volume_path="${RAILWAY_VOLUME_MOUNT_PATH:-/app/data}"
mkdir -p "$volume_path"
chown -R botuser:botuser "$volume_path"

exec gosu botuser "$@"

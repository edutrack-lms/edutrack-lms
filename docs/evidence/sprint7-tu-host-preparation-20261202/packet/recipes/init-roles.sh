#!/bin/sh
set -eu
# Only newly generated hexadecimal passwords enter stdin; none enter argv.
case "$TU_RUNTIME_PASSWORD:$TU_SNAPSHOT_PASSWORD" in *[!a-f0-9:]*) exit 31;; esac
[ "${#TU_RUNTIME_PASSWORD}" -eq 64 ] && [ "${#TU_SNAPSHOT_PASSWORD}" -eq 64 ] || exit 32
{
  printf "CREATE ROLE edutrack_local_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '%s';\n" "$TU_RUNTIME_PASSWORD"
  printf "CREATE ROLE edutrack_local_snapshot LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '%s';\n" "$TU_SNAPSHOT_PASSWORD"
  printf '%s\n' 'REVOKE ALL ON DATABASE edutrack_s7_local_test FROM PUBLIC;' 'GRANT CONNECT ON DATABASE edutrack_s7_local_test TO edutrack_local_runtime, edutrack_local_snapshot;' 'REVOKE CREATE ON SCHEMA public FROM PUBLIC;'
} | psql --set=ON_ERROR_STOP=1 --username postgres --dbname edutrack_s7_local_test

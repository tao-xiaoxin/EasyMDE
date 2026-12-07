#!/usr/bin/env bash
set -euo pipefail

RELEASE_ZIP="${1:-dist/EasyMDE.zip}"
WP_PATH="${EASYMDE_WP_PATH:-/tmp/easymde-plugin-check-wp}"
PLUGIN_CHECK_VERSION="${EASYMDE_PLUGIN_CHECK_VERSION:-2.0.0}"
WP_BIN="$(command -v wp)"

wp() {
	php -d memory_limit=512M "${WP_BIN}" "$@"
}

EASYMDE_WP_PATH="${WP_PATH}" scripts/setup-wordpress-release.sh "${RELEASE_ZIP}"

wp plugin install plugin-check --version="${PLUGIN_CHECK_VERSION}" --path="${WP_PATH}" --force --activate --allow-root
PLUGIN_CHECK_CLI="${WP_PATH}/wp-content/plugins/plugin-check/cli.php"
if [ ! -f "${PLUGIN_CHECK_CLI}" ]; then
	echo "Plugin Check runtime CLI bootstrap was not found at ${PLUGIN_CHECK_CLI}." >&2
	exit 1
fi

PLUGIN_CHECK_OUTPUT="$(mktemp)"
trap 'rm -f "${PLUGIN_CHECK_OUTPUT}"' EXIT

set +e
# Exclude the WordPress.org-directory-only plugin_updater check because EasyMDE
# distributes updates through GitHub Releases via WordPress Core's Update URI.
wp --require="${PLUGIN_CHECK_CLI}" plugin check easymde --path="${WP_PATH}" --allow-root --format=strict-json --exclude-checks=plugin_updater | tee "${PLUGIN_CHECK_OUTPUT}"
PLUGIN_CHECK_COMMAND_STATUS="${PIPESTATUS[0]}"
set -e

PLUGIN_CHECK_STATUS=0
node scripts/plugin-check-results.mjs "${PLUGIN_CHECK_OUTPUT}" "${PLUGIN_CHECK_COMMAND_STATUS}" || PLUGIN_CHECK_STATUS="$?"

if [ "${PLUGIN_CHECK_STATUS}" -eq 1 ]; then
	echo "Plugin Check reported errors for the built release ZIP." >&2
	exit 1
fi

if [ "${PLUGIN_CHECK_STATUS}" -ne 0 ]; then
	echo "Plugin Check output could not be parsed." >&2
	exit "${PLUGIN_CHECK_STATUS}"
fi

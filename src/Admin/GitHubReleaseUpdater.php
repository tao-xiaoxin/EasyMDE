<?php

namespace EasyMDE\Admin;

use EasyMDE\Support\Asset;
use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class GitHubReleaseUpdater {

	public const DEFAULT_REPOSITORY  = 'tao-xiaoxin/EasyMDE';
	public const DEFAULT_UPDATE_URI  = 'https://github.com/tao-xiaoxin/EasyMDE';
	public const PLUGIN_SLUG         = 'easymde';
	public const CACHE_TRANSIENT_KEY = 'easymde_github_release_cache';
	public const CHECK_ACTION        = 'easymde_check_updates';
	public const NOTICE_QUERY_ARG    = 'easymde_update_check';
	public const ASSET_FILENAME      = 'EasyMDE.zip';

	private const CACHE_TTL_SECONDS    = 6 * HOUR_IN_SECONDS;
	private const ERROR_TTL_SECONDS    = 30 * MINUTE_IN_SECONDS;
	private const HTTP_TIMEOUT_SECONDS = 8;
	private const MAX_RESPONSE_BYTES   = 524288;
	private const MAX_BODY_BYTES       = 65536;
	private const REQUIRES_WP          = '6.7';
	private const TESTED_UP_TO         = '7.1';
	private const REQUIRES_PHP         = '7.4';
	private const SEMVER_TAG_PATTERN   = '/^v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/i';

	private const REMOTE_CHECK_ADMIN_PAGES = array(
		'plugins.php',
		'update-core.php',
		'update.php',
		'plugin-install.php',
	);

	private $plugin_file;
	private $plugin_basename;
	private $current_version;

	public function __construct(
		$plugin_file = EASYMDE_PLUGIN_FILE,
		$current_version = EASYMDE_VERSION
	) {
		$this->plugin_file     = (string) $plugin_file;
		$this->plugin_basename = plugin_basename( $this->plugin_file );
		$this->current_version = (string) $current_version;
	}

	public function register_hooks() {
		add_filter( 'update_plugins_github.com', array( $this, 'filter_update_plugins' ), 10, 4 );
		add_filter( 'plugins_api', array( $this, 'filter_plugins_api' ), 10, 3 );
		add_filter( 'upgrader_source_selection', array( $this, 'filter_upgrader_source_selection' ), 10, 4 );
		add_action( 'upgrader_process_complete', array( $this, 'purge_cache_on_upgrade' ), 10, 2 );
		add_filter( 'plugin_row_meta', array( $this, 'add_plugin_row_meta_link' ), 10, 2 );
		add_action( 'admin_post_' . self::CHECK_ACTION, array( $this, 'handle_manual_check' ) );
		add_action( 'load-plugins.php', array( $this, 'maybe_backfill_update_transient' ), 20 );
		add_action( 'load-update-core.php', array( $this, 'maybe_backfill_update_transient' ), 20 );
		add_action( 'admin_notices', array( $this, 'render_admin_notice' ) );
		add_action( 'network_admin_notices', array( $this, 'render_admin_notice' ) );
	}

	public function is_enabled() {
		return (bool) apply_filters( 'easymde_github_updater_enabled', true );
	}

	public function get_repository() {
		$repository = apply_filters( 'easymde_github_release_repository', self::DEFAULT_REPOSITORY );
		if ( ! is_string( $repository ) ) {
			return null;
		}

		$repository = trim( $repository );
		if (
			false !== strpos( $repository, '..' )
			|| 1 !== preg_match( '/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/', $repository )
		) {
			return null;
		}

		return $repository;
	}

	public function filter_update_plugins( $update, $plugin_data, $plugin_file, $locales ) {
		unset( $locales );

		if (
			false !== $update
			|| ! $this->is_enabled()
			|| ! is_string( $plugin_file )
			|| $plugin_file !== $this->plugin_basename
		) {
			return $update;
		}

		$release = $this->should_allow_remote_update_check()
			? $this->get_latest_release( false )
			: $this->get_cached_release();

		if ( null === $release ) {
			return $update;
		}

		$installed_version = ( is_array( $plugin_data ) && ! empty( $plugin_data['Version'] ) )
			? (string) $plugin_data['Version']
			: $this->current_version;

		return $this->build_update_payload(
			$release,
			$installed_version,
			is_array( $plugin_data ) ? $plugin_data : array()
		);
	}

	public function filter_plugins_api( $result, $action, $args ) {
		if (
			false !== $result
			|| ! $this->is_enabled()
			|| 'plugin_information' !== $action
			|| ! is_object( $args )
			|| ! isset( $args->slug )
			|| self::PLUGIN_SLUG !== $args->slug
		) {
			return $result;
		}

		$release = $this->should_allow_remote_update_check()
			? $this->get_latest_release( false )
			: $this->get_cached_release();
		if ( null === $release ) {
			return new WP_Error(
				'easymde_github_release_unavailable',
				__( 'Unable to retrieve EasyMDE release details from GitHub Releases right now.', 'easymde' )
			);
		}

		$repository = $this->get_repository();
		$homepage   = null !== $repository
			? 'https://github.com/' . $repository
			: self::DEFAULT_UPDATE_URI;
		$has_update = version_compare( $release['version'], $this->current_version, '>' );

		return (object) array(
			'name'           => 'EasyMDE',
			'slug'           => self::PLUGIN_SLUG,
			'version'        => $release['version'],
			'author'         => '<a href="https://github.com/tao-xiaoxin">Tao Xiaoxin</a>',
			'author_profile' => 'https://github.com/tao-xiaoxin',
			'homepage'       => $homepage,
			'requires'       => self::REQUIRES_WP,
			'tested'         => self::TESTED_UP_TO,
			'requires_php'   => self::REQUIRES_PHP,
			'last_updated'   => isset( $release['published_at'] ) && is_string( $release['published_at'] ) ? $release['published_at'] : '',
			'download_link'  => $has_update ? $release['package'] : '',
			'external'       => true,
			'sections'       => array(
				'description' => '<p>' . esc_html__( 'A standalone WordPress Markdown editor with split-pane live preview, themes, diagrams, math, and WeChat rich-text export.', 'easymde' ) . '</p>',
				'changelog'   => $this->build_changelog_section( $release ),
			),
			'icons'          => $this->get_plugin_icons(),
		);
	}

	public function filter_upgrader_source_selection( $source, $remote_source, $upgrader, $hook_extra ) {
		unset( $upgrader );

		if (
			is_wp_error( $source )
			|| ! is_string( $source )
			|| '' === $source
			|| ! is_array( $hook_extra )
			|| ! isset( $hook_extra['plugin'] )
			|| ! is_string( $hook_extra['plugin'] )
			|| $hook_extra['plugin'] !== $this->plugin_basename
		) {
			return $source;
		}

		if ( ! is_string( $remote_source ) || '' === trim( $remote_source ) ) {
			return new WP_Error(
				'easymde_invalid_update_package',
				__( 'Could not determine the temporary directory for the EasyMDE update package.', 'easymde' )
			);
		}

		global $wp_filesystem;

		if ( ! is_object( $wp_filesystem ) && function_exists( 'WP_Filesystem' ) ) {
			WP_Filesystem();
		}

		if ( ! is_object( $wp_filesystem ) ) {
			return new WP_Error(
				'easymde_filesystem_unavailable',
				__( 'The WordPress filesystem is unavailable for verifying the EasyMDE update package.', 'easymde' )
			);
		}

		$source_dir      = trailingslashit( $source );
		$entrypoint_path = $source_dir . 'easymde.php';
		$has_entrypoint  = method_exists( $wp_filesystem, 'is_file' )
			? (bool) $wp_filesystem->is_file( $entrypoint_path )
			: (bool) $wp_filesystem->exists( $entrypoint_path );

		if ( ! $has_entrypoint ) {
			return new WP_Error(
				'easymde_invalid_update_package',
				__( 'The downloaded EasyMDE update package is missing easymde.php.', 'easymde' )
			);
		}

		$expected_dir = dirname( $this->plugin_basename );
		if (
			'' === $expected_dir
			|| '.' === $expected_dir
			|| '..' === $expected_dir
			|| false !== strpos( $expected_dir, '/' )
			|| false !== strpos( $expected_dir, '\\' )
			|| 1 === preg_match( '/[\x00-\x1F\x7F]/', $expected_dir )
		) {
			return new WP_Error(
				'easymde_invalid_install_directory',
				__( 'Could not safely determine the installed EasyMDE plugin directory.', 'easymde' )
			);
		}

		$source_no_slash = untrailingslashit( $source );
		$remote_no_slash = untrailingslashit( $remote_source );
		if ( $source_no_slash === $remote_no_slash ) {
			return new WP_Error(
				'easymde_invalid_update_package',
				__( 'Could not determine the temporary directory for the EasyMDE update package.', 'easymde' )
			);
		}

		$current_dir = basename( $source_no_slash );
		if ( $current_dir === $expected_dir ) {
			return $source;
		}

		$remote_dir       = trailingslashit( $remote_source );
		$corrected_source = $remote_dir . $expected_dir;

		// Handle case-only renames safely on case-insensitive filesystems.
		if ( 0 === strcasecmp( $current_dir, $expected_dir ) && $wp_filesystem->exists( $corrected_source ) ) {
			$intermediate_source = $remote_dir . $expected_dir . '-easymde-tmp-' . substr( md5( $source_no_slash ), 0, 8 );
			if ( ! $wp_filesystem->move( $source_no_slash, $intermediate_source, true ) ) {
				return new WP_Error(
					'easymde_update_directory_rename_failed',
					__( 'Could not prepare the EasyMDE update directory.', 'easymde' )
				);
			}
			$source_no_slash = $intermediate_source;
		}

		if ( ! $wp_filesystem->move( $source_no_slash, $corrected_source, true ) ) {
			return new WP_Error(
				'easymde_update_directory_rename_failed',
				__( 'Could not prepare the EasyMDE update directory.', 'easymde' )
			);
		}

		return trailingslashit( $corrected_source );
	}

	public function purge_cache_on_upgrade( $upgrader, $hook_extra ) {
		unset( $upgrader );

		if (
			! is_array( $hook_extra )
			|| 'update' !== ( $hook_extra['action'] ?? '' )
			|| 'plugin' !== ( $hook_extra['type'] ?? '' )
		) {
			return;
		}

		$updated_plugins = array();
		if ( isset( $hook_extra['plugins'] ) && is_array( $hook_extra['plugins'] ) ) {
			$updated_plugins = $hook_extra['plugins'];
		} elseif ( isset( $hook_extra['plugin'] ) && is_string( $hook_extra['plugin'] ) ) {
			$updated_plugins = array( $hook_extra['plugin'] );
		}

		if ( in_array( $this->plugin_basename, $updated_plugins, true ) ) {
			delete_site_transient( self::CACHE_TRANSIENT_KEY );
		}
	}

	/**
	 * Backfill EasyMDE's update_plugins entry on dedicated plugin/update screens
	 * when the GitHub release cache is cold (for example, after an ordinary editor
	 * request skipped remote fetches while WordPress Core updated last_checked).
	 */
	public function maybe_backfill_update_transient() {
		if (
			! $this->is_enabled()
			|| ! current_user_can( 'update_plugins' )
			|| ( is_multisite() && ! is_network_admin() )
		) {
			return;
		}

		$repository = $this->get_repository();
		if ( null === $repository ) {
			return;
		}

		$cached_state = $this->read_cached_release_state( $repository );
		if ( 'error' === $cached_state['status'] ) {
			return;
		}

		$release = 'ok' === $cached_state['status']
			? $cached_state['release']
			: $this->get_latest_release( false );
		if ( null === $release ) {
			return;
		}

		if ( $this->is_wordpress_update_transient_synced( $release ) ) {
			return;
		}

		$this->sync_wordpress_update_transient( $release );
	}

	public function add_plugin_row_meta_link( $links, $file ) {
		if (
			! $this->is_enabled()
			|| ! is_array( $links )
			|| $file !== $this->plugin_basename
			|| ! current_user_can( 'update_plugins' )
			|| ( is_multisite() && ! is_network_admin() )
		) {
			return $links;
		}

		$check_url = wp_nonce_url(
			add_query_arg(
				array( 'action' => self::CHECK_ACTION ),
				admin_url( 'admin-post.php' )
			),
			self::CHECK_ACTION
		);

		$links[] = sprintf(
			'<a href="%1$s">%2$s</a>',
			esc_url( $check_url ),
			esc_html__( 'Check for updates', 'easymde' )
		);

		return $links;
	}

	public function handle_manual_check() {
		if ( ! current_user_can( 'update_plugins' ) ) {
			wp_die(
				esc_html__( 'You are not allowed to check for EasyMDE updates.', 'easymde' ),
				esc_html__( 'EasyMDE Updates', 'easymde' ),
				array( 'response' => 403 )
			);
		}

		check_admin_referer( self::CHECK_ACTION );

		if ( ! $this->is_enabled() ) {
			wp_die(
				esc_html__( 'EasyMDE GitHub update checks are disabled on this site.', 'easymde' ),
				esc_html__( 'EasyMDE Updates', 'easymde' ),
				array( 'response' => 403 )
			);
		}

		$status       = $this->run_manual_update_check();
		$redirect_url = $this->build_manual_check_redirect_url( $status );

		wp_safe_redirect( $redirect_url );
		exit;
	}

	/**
	 * Execute a fresh manual check against GitHub Releases and synchronize
	 * EasyMDE's entry in WordPress's plugin update transient.
	 *
	 * Separated from handle_manual_check() so tests can exercise the flow
	 * without terminating the PHP process via exit.
	 *
	 * @return string One of 'available', 'up_to_date', or 'error'.
	 */
	public function run_manual_update_check() {
		delete_site_transient( self::CACHE_TRANSIENT_KEY );

		$release = $this->get_latest_release( true );
		if ( null === $release ) {
			$this->clear_wordpress_update_response();
			return 'error';
		}

		$this->sync_wordpress_update_transient( $release );

		return version_compare( $release['version'], $this->current_version, '>' )
			? 'available'
			: 'up_to_date';
	}

	public function build_manual_check_redirect_url( $status ) {
		$allowed_statuses = array( 'available', 'up_to_date', 'error' );
		$safe_status      = in_array( $status, $allowed_statuses, true ) ? $status : 'error';
		$base_url         = is_multisite()
			? network_admin_url( 'plugins.php' )
			: admin_url( 'plugins.php' );

		return add_query_arg(
			array( self::NOTICE_QUERY_ARG => $safe_status ),
			$base_url
		);
	}

	public function render_admin_notice() {
		if ( ! current_user_can( 'update_plugins' ) ) {
			return;
		}

		$screen          = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		$expected_screen = is_multisite() ? 'plugins-network' : 'plugins';
		if ( ! $screen || $expected_screen !== $screen->id ) {
			return;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only allowlisted notice status after verified redirect.
		if ( ! isset( $_GET[ self::NOTICE_QUERY_ARG ] ) || is_array( $_GET[ self::NOTICE_QUERY_ARG ] ) ) {
			return;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only allowlisted notice status after verified redirect.
		$status = sanitize_key( wp_unslash( $_GET[ self::NOTICE_QUERY_ARG ] ) );

		if ( 'available' === $status ) {
			$latest_version = $this->get_cached_available_version();
			if ( null === $latest_version ) {
				return;
			}
			$notice_class = 'notice-info';
			$message      = sprintf(
				/* translators: %s: Latest available EasyMDE version number. */
				__( 'EasyMDE %s is available on GitHub Releases. You can review the release details and update directly from the Plugins screen.', 'easymde' ),
				$latest_version
			);
		} elseif ( 'up_to_date' === $status ) {
			if ( ! $this->is_cached_state_up_to_date() ) {
				return;
			}
			$notice_class = 'notice-success';
			$message      = sprintf(
				/* translators: %s: Currently installed EasyMDE version number. */
				__( 'EasyMDE %s is up to date.', 'easymde' ),
				$this->current_version
			);
		} elseif ( 'error' === $status ) {
			if ( ! $this->is_cached_state_error() ) {
				return;
			}
			$notice_class = 'notice-warning';
			$message      = __( 'Could not check GitHub Releases for EasyMDE updates right now. Please try again later.', 'easymde' );
		} else {
			return;
		}

		printf(
			'<div class="notice %1$s is-dismissible"><p>%2$s</p></div>',
			esc_attr( $notice_class ),
			esc_html( $message )
		);
	}

	public function get_latest_release( $force_refresh = false ) {
		if ( ! $this->is_enabled() ) {
			return null;
		}

		$repository = $this->get_repository();
		if ( null === $repository ) {
			return null;
		}

		if ( ! $force_refresh ) {
			$cached_state = $this->read_cached_release_state( $repository );
			if ( 'error' === $cached_state['status'] ) {
				return null;
			}
			if ( 'ok' === $cached_state['status'] ) {
				return $cached_state['release'];
			}
		}

		$release = $this->fetch_latest_release_from_github( $repository );
		if ( null === $release ) {
			set_site_transient(
				self::CACHE_TRANSIENT_KEY,
				array(
					'status'     => 'error',
					'repository' => $repository,
					'checked_at' => time(),
				),
				self::ERROR_TTL_SECONDS
			);
			return null;
		}

		set_site_transient(
			self::CACHE_TRANSIENT_KEY,
			array(
				'status'     => 'ok',
				'repository' => $repository,
				'release'    => $release,
				'checked_at' => time(),
			),
			self::CACHE_TTL_SECONDS
		);

		return $release;
	}

	private function should_allow_remote_update_check() {
		if ( function_exists( 'wp_doing_cron' ) && wp_doing_cron() ) {
			return true;
		}

		if ( defined( 'WP_CLI' ) && WP_CLI ) {
			return true;
		}

		global $pagenow;
		if ( isset( $pagenow ) && is_string( $pagenow ) && in_array( $pagenow, self::REMOTE_CHECK_ADMIN_PAGES, true ) ) {
			return true;
		}

		if ( function_exists( 'wp_doing_ajax' ) && wp_doing_ajax() ) {
			// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only context check inside core update hook.
			$ajax_action = isset( $_REQUEST['action'] ) && is_string( $_REQUEST['action'] )
				? sanitize_key( wp_unslash( $_REQUEST['action'] ) )
				: '';
			// phpcs:enable WordPress.Security.NonceVerification.Recommended

			return in_array( $ajax_action, array( 'update-plugin', 'install-plugin' ), true );
		}

		return false;
	}

	private function get_cached_release() {
		$repository = $this->get_repository();
		if ( null === $repository ) {
			return null;
		}

		$cached_state = $this->read_cached_release_state( $repository );

		return 'ok' === $cached_state['status'] ? $cached_state['release'] : null;
	}

	private function read_cached_release_state( $repository ) {
		$cached = get_site_transient( self::CACHE_TRANSIENT_KEY );
		if ( ! is_array( $cached ) || ( $cached['repository'] ?? '' ) !== $repository ) {
			return array(
				'status'  => 'miss',
				'release' => null,
			);
		}

		if ( 'error' === ( $cached['status'] ?? '' ) ) {
			return array(
				'status'  => 'error',
				'release' => null,
			);
		}

		if (
			'ok' === ( $cached['status'] ?? '' )
			&& isset( $cached['release'] )
			&& is_array( $cached['release'] )
			&& $this->is_valid_release_record( $cached['release'], $repository )
		) {
			return array(
				'status'  => 'ok',
				'release' => $cached['release'],
			);
		}

		return array(
			'status'  => 'miss',
			'release' => null,
		);
	}

	private function fetch_latest_release_from_github( $repository ) {
		$api_url  = 'https://api.github.com/repos/' . $repository . '/releases/latest';
		$response = wp_safe_remote_get(
			$api_url,
			array(
				'timeout'             => self::HTTP_TIMEOUT_SECONDS,
				'redirection'         => 0,
				'sslverify'           => true,
				'reject_unsafe_urls'  => true,
				'limit_response_size' => self::MAX_RESPONSE_BYTES,
				'headers'             => array(
					'Accept'               => 'application/vnd.github+json',
					'X-GitHub-Api-Version' => '2022-11-28',
					'User-Agent'           => 'EasyMDE/' . $this->current_version . '; ' . home_url( '/' ),
				),
			)
		);

		if ( is_wp_error( $response ) ) {
			return null;
		}

		if ( 200 !== (int) wp_remote_retrieve_response_code( $response ) ) {
			return null;
		}

		$body = wp_remote_retrieve_body( $response );
		if ( ! is_string( $body ) || '' === $body || strlen( $body ) > self::MAX_RESPONSE_BYTES ) {
			return null;
		}

		$decoded = json_decode( $body, true );
		if ( ! is_array( $decoded ) ) {
			return null;
		}

		return $this->parse_release_payload( $decoded, $repository );
	}

	private function parse_release_payload( array $payload, $repository ) {
		if ( ! empty( $payload['draft'] ) || ! empty( $payload['prerelease'] ) ) {
			return null;
		}

		$raw_tag = isset( $payload['tag_name'] ) && is_string( $payload['tag_name'] )
			? trim( $payload['tag_name'] )
			: '';
		if ( 1 !== preg_match( self::SEMVER_TAG_PATTERN, $raw_tag, $tag_matches ) ) {
			return null;
		}

		$version     = $tag_matches[1];
		$package_url = $this->extract_installable_asset_url(
			isset( $payload['assets'] ) ? $payload['assets'] : null,
			$repository,
			$raw_tag
		);
		if ( null === $package_url ) {
			return null;
		}

		$raw_html_url = isset( $payload['html_url'] ) && is_string( $payload['html_url'] )
			? trim( $payload['html_url'] )
			: '';
		$release_url  = $this->validate_release_page_url( $raw_html_url, $repository, $raw_tag );
		if ( null === $release_url ) {
			$release_url = 'https://github.com/' . $repository . '/releases/tag/' . rawurlencode( $raw_tag );
		}

		$published_at = '';
		if (
			isset( $payload['published_at'] )
			&& is_string( $payload['published_at'] )
			&& 1 === preg_match( '/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})Z$/', trim( $payload['published_at'] ), $date_matches )
		) {
			$published_at = $date_matches[1] . ' ' . $date_matches[2];
		}

		$release_body = '';
		if ( isset( $payload['body'] ) && is_string( $payload['body'] ) ) {
			$normalized_body = str_replace( array( "\r\n", "\r" ), "\n", $payload['body'] );
			$release_body    = function_exists( 'mb_strcut' )
				? mb_strcut( $normalized_body, 0, self::MAX_BODY_BYTES, 'UTF-8' )
				: substr( $normalized_body, 0, self::MAX_BODY_BYTES );
		}

		return array(
			'version'      => $version,
			'tag'          => $raw_tag,
			'url'          => $release_url,
			'package'      => $package_url,
			'published_at' => $published_at,
			'body'         => $release_body,
		);
	}

	private function extract_installable_asset_url( $assets, $repository, $tag ) {
		if ( ! is_array( $assets ) ) {
			return null;
		}

		foreach ( $assets as $asset ) {
			if ( ! is_array( $asset ) ) {
				continue;
			}

			$name = isset( $asset['name'] ) && is_string( $asset['name'] ) ? trim( $asset['name'] ) : '';
			if ( self::ASSET_FILENAME !== $name ) {
				continue;
			}

			if ( isset( $asset['state'] ) && 'uploaded' !== $asset['state'] ) {
				continue;
			}

			$download_url = isset( $asset['browser_download_url'] ) && is_string( $asset['browser_download_url'] )
				? trim( $asset['browser_download_url'] )
				: '';
			$validated    = $this->validate_package_download_url( $download_url, $repository, $tag );
			if ( null !== $validated ) {
				return $validated;
			}
		}

		return null;
	}

	private function validate_release_page_url( $url, $repository, $tag ) {
		if ( ! is_string( $url ) || '' === $url || 1 === preg_match( '/[\x00-\x1F\x7F\s]/', $url ) ) {
			return null;
		}

		$parts = wp_parse_url( $url );
		if ( ! is_array( $parts ) ) {
			return null;
		}

		$scheme = isset( $parts['scheme'] ) ? strtolower( (string) $parts['scheme'] ) : '';
		$host   = isset( $parts['host'] ) ? strtolower( (string) $parts['host'] ) : '';
		$path   = isset( $parts['path'] ) ? rtrim( (string) $parts['path'], '/' ) : '';

		if (
			'https' !== $scheme
			|| 'github.com' !== $host
			|| isset( $parts['user'] )
			|| isset( $parts['pass'] )
			|| isset( $parts['port'] )
			|| isset( $parts['query'] )
			|| isset( $parts['fragment'] )
			|| false !== strpos( $path, '..' )
			|| false !== strpos( $path, '\\' )
		) {
			return null;
		}

		$segments = explode( '/', ltrim( $path, '/' ) );
		$repo_seg = explode( '/', $repository );
		if (
			5 !== count( $segments )
			|| 2 !== count( $repo_seg )
			|| 0 !== strcasecmp( $segments[0], $repo_seg[0] )
			|| 0 !== strcasecmp( $segments[1], $repo_seg[1] )
			|| 'releases' !== $segments[2]
			|| 'tag' !== $segments[3]
			|| $segments[4] !== $tag
		) {
			return null;
		}

		return $url;
	}

	private function validate_package_download_url( $url, $repository, $tag ) {
		if ( ! is_string( $url ) || '' === $url || 1 === preg_match( '/[\x00-\x1F\x7F\s]/', $url ) ) {
			return null;
		}

		$parts = wp_parse_url( $url );
		if ( ! is_array( $parts ) ) {
			return null;
		}

		$scheme = isset( $parts['scheme'] ) ? strtolower( (string) $parts['scheme'] ) : '';
		$host   = isset( $parts['host'] ) ? strtolower( (string) $parts['host'] ) : '';
		$path   = isset( $parts['path'] ) ? (string) $parts['path'] : '';

		if (
			'https' !== $scheme
			|| 'github.com' !== $host
			|| isset( $parts['user'] )
			|| isset( $parts['pass'] )
			|| isset( $parts['port'] )
			|| isset( $parts['query'] )
			|| isset( $parts['fragment'] )
			|| '' === $path
			|| false !== strpos( $path, '..' )
			|| false !== strpos( $path, '\\' )
		) {
			return null;
		}

		$segments = explode( '/', ltrim( $path, '/' ) );
		$repo_seg = explode( '/', $repository );
		if (
			6 !== count( $segments )
			|| 2 !== count( $repo_seg )
			|| 0 !== strcasecmp( $segments[0], $repo_seg[0] )
			|| 0 !== strcasecmp( $segments[1], $repo_seg[1] )
			|| 'releases' !== $segments[2]
			|| 'download' !== $segments[3]
			|| $segments[4] !== $tag
			|| self::ASSET_FILENAME !== $segments[5]
		) {
			return null;
		}

		return $url;
	}

	private function is_valid_release_record( array $release, $repository ) {
		if (
			! isset( $release['version'], $release['tag'], $release['url'], $release['package'] )
			|| ! is_string( $release['version'] )
			|| ! is_string( $release['tag'] )
			|| 1 !== preg_match( self::SEMVER_TAG_PATTERN, $release['tag'], $tag_matches )
			|| $release['version'] !== $tag_matches[1]
		) {
			return false;
		}

		if (
			( isset( $release['published_at'] ) && ! is_string( $release['published_at'] ) )
			|| ( isset( $release['body'] ) && ! is_string( $release['body'] ) )
		) {
			return false;
		}

		if (
			null === $this->validate_release_page_url( $release['url'], $repository, $release['tag'] )
			|| null === $this->validate_package_download_url( $release['package'], $repository, $release['tag'] )
		) {
			return false;
		}

		return true;
	}

	private function build_update_payload( array $release, $installed_version, array $plugin_data = array() ) {
		$has_update   = version_compare( $release['version'], (string) $installed_version, '>' );
		$requires_wp  = ! empty( $plugin_data['RequiresWP'] ) ? (string) $plugin_data['RequiresWP'] : self::REQUIRES_WP;
		$requires_php = ! empty( $plugin_data['RequiresPHP'] ) ? (string) $plugin_data['RequiresPHP'] : self::REQUIRES_PHP;

		return array(
			'id'           => self::DEFAULT_UPDATE_URI,
			'slug'         => self::PLUGIN_SLUG,
			'version'      => $release['version'],
			'new_version'  => $release['version'],
			'url'          => $release['url'],
			'package'      => $has_update ? $release['package'] : '',
			'tested'       => self::TESTED_UP_TO,
			'requires'     => $requires_wp,
			'requires_php' => $requires_php,
			'icons'        => $this->get_plugin_icons(),
		);
	}

	private function sync_wordpress_update_transient( array $release ) {
		$transient = get_site_transient( 'update_plugins' );
		if ( ! is_object( $transient ) ) {
			$transient = new \stdClass();
		}

		if ( ! isset( $transient->response ) || ! is_array( $transient->response ) ) {
			$transient->response = array();
		}
		if ( ! isset( $transient->no_update ) || ! is_array( $transient->no_update ) ) {
			$transient->no_update = array();
		}
		if ( ! isset( $transient->checked ) || ! is_array( $transient->checked ) ) {
			$transient->checked = array();
		}

		$payload         = (object) $this->build_update_payload( $release, $this->current_version );
		$payload->plugin = $this->plugin_basename;
		$payload->id     = self::DEFAULT_UPDATE_URI;

		unset(
			$transient->response[ $this->plugin_basename ],
			$transient->no_update[ $this->plugin_basename ]
		);

		if ( version_compare( $release['version'], $this->current_version, '>' ) ) {
			$transient->response[ $this->plugin_basename ] = $payload;
		} else {
			$transient->no_update[ $this->plugin_basename ] = $payload;
		}

		$transient->checked[ $this->plugin_basename ] = $this->current_version;

		// Preserve WordPress Core's global last_checked timestamp so manual
		// EasyMDE checks never postpone scheduled checks for other plugins.
		if ( ! isset( $transient->last_checked ) ) {
			$transient->last_checked = 0;
		}

		set_site_transient( 'update_plugins', $transient );
	}

	private function is_wordpress_update_transient_synced( array $release ) {
		$transient = get_site_transient( 'update_plugins' );
		if ( ! is_object( $transient ) ) {
			return false;
		}

		$has_update = version_compare( $release['version'], $this->current_version, '>' );
		$response   = isset( $transient->response ) && is_array( $transient->response ) ? $transient->response : array();
		$no_update  = isset( $transient->no_update ) && is_array( $transient->no_update ) ? $transient->no_update : array();

		if ( $has_update ) {
			if ( isset( $no_update[ $this->plugin_basename ] ) || ! isset( $response[ $this->plugin_basename ] ) || ! is_object( $response[ $this->plugin_basename ] ) ) {
				return false;
			}

			$entry = $response[ $this->plugin_basename ];

			return ( $entry->new_version ?? '' ) === $release['version']
				&& ( $entry->package ?? '' ) === $release['package']
				&& ( $entry->url ?? '' ) === $release['url'];
		}

		if ( isset( $response[ $this->plugin_basename ] ) || ! isset( $no_update[ $this->plugin_basename ] ) || ! is_object( $no_update[ $this->plugin_basename ] ) ) {
			return false;
		}

		$entry = $no_update[ $this->plugin_basename ];

		return ( $entry->new_version ?? '' ) === $release['version']
			&& '' === ( $entry->package ?? '' )
			&& ( $entry->url ?? '' ) === $release['url'];
	}

	private function clear_wordpress_update_response() {
		$transient = get_site_transient( 'update_plugins' );
		if ( ! is_object( $transient ) || ! isset( $transient->response ) || ! is_array( $transient->response ) ) {
			return;
		}

		if ( ! isset( $transient->response[ $this->plugin_basename ] ) ) {
			return;
		}

		unset( $transient->response[ $this->plugin_basename ] );
		set_site_transient( 'update_plugins', $transient );
	}

	private function get_cached_available_version() {
		$cached_release = $this->get_cached_release();
		if (
			null !== $cached_release
			&& version_compare( $cached_release['version'], $this->current_version, '>' )
		) {
			return $cached_release['version'];
		}

		return null;
	}

	private function is_cached_state_up_to_date() {
		$cached_release = $this->get_cached_release();

		return null !== $cached_release
			&& version_compare( $cached_release['version'], $this->current_version, '<=' );
	}

	private function is_cached_state_error() {
		$repository = $this->get_repository();
		if ( null === $repository ) {
			return false;
		}

		$cached_state = $this->read_cached_release_state( $repository );

		return 'error' === $cached_state['status'];
	}

	private function build_changelog_section( array $release ) {
		$raw_body  = isset( $release['body'] ) && is_string( $release['body'] ) ? $release['body'] : '';
		$body_html = $this->format_release_notes_html( $raw_body );
		$link_html = sprintf(
			'<p><a href="%1$s" target="_blank" rel="noopener noreferrer">%2$s</a></p>',
			esc_url( $release['url'] ),
			esc_html__( 'View full release notes on GitHub', 'easymde' )
		);

		if ( '' === $body_html ) {
			return $link_html;
		}

		return $body_html . "\n" . $link_html;
	}

	private function format_release_notes_html( $markdown ) {
		$trimmed = trim( (string) $markdown );
		if ( '' === $trimmed ) {
			return '';
		}

		$lines   = explode( "\n", str_replace( array( "\r\n", "\r" ), "\n", $trimmed ) );
		$blocks  = array();
		$in_list = false;

		foreach ( $lines as $raw_line ) {
			$line = trim( $raw_line );
			if ( '' === $line || 1 === preg_match( '/^-{3,}$/', $line ) ) {
				if ( $in_list ) {
					$blocks[] = '</ul>';
					$in_list  = false;
				}
				continue;
			}

			if ( 1 === preg_match( '/^#{1,6}\s+(.+)$/', $line, $heading_match ) ) {
				if ( $in_list ) {
					$blocks[] = '</ul>';
					$in_list  = false;
				}
				$blocks[] = '<h4>' . $this->format_inline_text( $heading_match[1] ) . '</h4>';
				continue;
			}

			if ( 1 === preg_match( '/^[-*]\s+(.+)$/', $line, $list_match ) ) {
				if ( ! $in_list ) {
					$blocks[] = '<ul>';
					$in_list  = true;
				}
				$blocks[] = '<li>' . $this->format_inline_text( $list_match[1] ) . '</li>';
				continue;
			}

			if ( $in_list ) {
				$blocks[] = '</ul>';
				$in_list  = false;
			}

			$blocks[] = '<p>' . $this->format_inline_text( $line ) . '</p>';
		}

		if ( $in_list ) {
			$blocks[] = '</ul>';
		}

		return wp_kses(
			implode( "\n", $blocks ),
			array(
				'h4'     => array(),
				'p'      => array(),
				'ul'     => array(),
				'li'     => array(),
				'code'   => array(),
				'strong' => array(),
			)
		);
	}

	private function format_inline_text( $text ) {
		$escaped   = esc_html( (string) $text );
		$formatted = preg_replace_callback(
			'/`([^`]+)`|\*\*([^*]+)\*\*/',
			static function ( array $matches ) {
				if ( '' !== $matches[1] ) {
					return '<code>' . $matches[1] . '</code>';
				}

				return '<strong>' . $matches[2] . '</strong>';
			},
			$escaped
		);

		return is_string( $formatted ) ? $formatted : $escaped;
	}

	private function get_plugin_icons() {
		$icon_url = Asset::url( 'assets/images/easymde-editor-icon.png' );

		return array(
			'1x'      => $icon_url,
			'default' => $icon_url,
		);
	}
}

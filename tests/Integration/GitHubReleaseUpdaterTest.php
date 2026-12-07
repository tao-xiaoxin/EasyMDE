<?php

use EasyMDE\Admin\GitHubReleaseUpdater;

final class GitHubReleaseUpdaterFakeFilesystem
{
	public $paths = array();
	public $directories = array();
	public $moves = array();
	public $fail_move = false;

	public function exists( $path )
	{
		$normalized = rtrim( (string) $path, '/' );

		return isset( $this->paths[ $normalized ] ) || isset( $this->directories[ $normalized ] );
	}

	public function is_file( $path )
	{
		$normalized = rtrim( (string) $path, '/' );

		return isset( $this->paths[ $normalized ] ) && ! isset( $this->directories[ $normalized ] );
	}

	public function move( $source, $destination, $overwrite = false )
	{
		$this->moves[] = array(
			'source'      => (string) $source,
			'destination' => (string) $destination,
			'overwrite'   => (bool) $overwrite,
		);

		if ( $this->fail_move ) {
			return false;
		}

		$src_prefix = rtrim( (string) $source, '/' );
		$dst_prefix = rtrim( (string) $destination, '/' );

		$this->paths       = $this->relocate_map( $this->paths, $src_prefix, $dst_prefix );
		$this->directories = $this->relocate_map( $this->directories, $src_prefix, $dst_prefix );

		return true;
	}

	private function relocate_map( array $entries, $src_prefix, $dst_prefix )
	{
		$updated = array();
		foreach ( $entries as $existing => $flag ) {
			if ( $existing === $src_prefix ) {
				$updated[ $dst_prefix ] = $flag;
			} elseif ( 0 === strpos( $existing, $src_prefix . '/' ) ) {
				$updated[ $dst_prefix . substr( $existing, strlen( $src_prefix ) ) ] = $flag;
			} else {
				$updated[ $existing ] = $flag;
			}
		}

		return $updated;
	}
}

final class GitHubReleaseUpdaterTest extends WP_UnitTestCase
{
	private $previous_get;
	private $previous_request;
	private $previous_pagenow;
	private $previous_screen;
	private $previous_typenow;
	private $previous_taxnow;
	private $previous_filesystem;
	private $active_filters = array();

	public function set_up()
	{
		parent::set_up();

		$this->previous_get        = $_GET;
		$this->previous_request    = $_REQUEST;
		$this->previous_pagenow    = array_key_exists( 'pagenow', $GLOBALS ) ? $GLOBALS['pagenow'] : null;
		$this->previous_screen     = array_key_exists( 'current_screen', $GLOBALS ) ? $GLOBALS['current_screen'] : null;
		$this->previous_typenow    = array_key_exists( 'typenow', $GLOBALS ) ? $GLOBALS['typenow'] : null;
		$this->previous_taxnow     = array_key_exists( 'taxnow', $GLOBALS ) ? $GLOBALS['taxnow'] : null;
		$this->previous_filesystem = array_key_exists( 'wp_filesystem', $GLOBALS ) ? $GLOBALS['wp_filesystem'] : null;
		$this->active_filters      = array();

		$GLOBALS['pagenow'] = 'plugins.php';

		delete_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY );
		delete_site_transient( 'update_plugins' );
	}

	public function tear_down()
	{
		foreach ( $this->active_filters as $entry ) {
			remove_filter( $entry[0], $entry[1], $entry[2] );
		}
		$this->active_filters = array();

		$_GET     = $this->previous_get;
		$_REQUEST = $this->previous_request;

		$this->restore_global( 'pagenow', $this->previous_pagenow );
		$this->restore_global( 'current_screen', $this->previous_screen );
		$this->restore_global( 'typenow', $this->previous_typenow );
		$this->restore_global( 'taxnow', $this->previous_taxnow );
		$this->restore_global( 'wp_filesystem', $this->previous_filesystem );

		delete_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY );
		delete_site_transient( 'update_plugins' );
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	public function test_plugin_wires_github_release_updater_hooks()
	{
		$this->assertNotFalse( has_filter( 'update_plugins_github.com' ) );
		$this->assertNotFalse( has_action( 'admin_post_' . GitHubReleaseUpdater::CHECK_ACTION ) );
	}

	public function test_plugin_header_declares_github_update_uri()
	{
		$headers = get_file_data(
			EASYMDE_PLUGIN_FILE,
			array(
				'UpdateURI' => 'Update URI',
			),
			'plugin'
		);

		$this->assertSame( GitHubReleaseUpdater::DEFAULT_UPDATE_URI, $headers['UpdateURI'] );
	}

	public function test_filter_update_plugins_returns_update_payload_for_newer_release_and_caches_response()
	{
		$requests = array();
		$this->mock_github_response(
			array(
				'tag_name'     => 'v0.1.10',
				'draft'        => false,
				'prerelease'   => false,
				'html_url'     => 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.1.10',
				'published_at' => '2026-12-10T08:30:00Z',
				'body'         => "## Release\n- Improved editor.",
				'assets'       => array(
					array(
						'name'                 => 'EasyMDE-0.1.10-source.zip',
						'state'                => 'uploaded',
						'browser_download_url' => 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE-0.1.10-source.zip',
					),
					array(
						'name'                 => 'EasyMDE.zip',
						'state'                => 'uploaded',
						'browser_download_url' => 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip',
					),
				),
			),
			200,
			$requests
		);

		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );
		$plugin_data = array(
			'Version'     => '0.1.9',
			'RequiresWP'  => '6.7',
			'RequiresPHP' => '7.4',
			'UpdateURI'   => GitHubReleaseUpdater::DEFAULT_UPDATE_URI,
		);

		$first  = $updater->filter_update_plugins( false, $plugin_data, $plugin_file, array( 'zh_CN' ) );
		$second = $updater->filter_update_plugins( false, $plugin_data, $plugin_file, array( 'zh_CN' ) );

		$this->assertCount( 1, $requests );
		$this->assertSame(
			'https://api.github.com/repos/tao-xiaoxin/EasyMDE/releases/latest',
			$requests[0]['url']
		);
		$this->assertSame( 0, $requests[0]['args']['redirection'] );
		$this->assertTrue( $requests[0]['args']['sslverify'] );
		$this->assertTrue( $requests[0]['args']['reject_unsafe_urls'] );
		$this->assertSame( 'application/vnd.github+json', $requests[0]['args']['headers']['Accept'] );

		$this->assertIsArray( $first );
		$this->assertSame( 'easymde', $first['slug'] );
		$this->assertSame( '0.1.10', $first['version'] );
		$this->assertSame( '0.1.10', $first['new_version'] );
		$this->assertSame( 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.1.10', $first['url'] );
		$this->assertSame( 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip', $first['package'] );
		$this->assertSame( '6.7', $first['requires'] );
		$this->assertSame( '7.4', $first['requires_php'] );
		$this->assertSame( $first, $second );
	}

	public function test_filter_update_plugins_never_fetches_remotely_on_ordinary_editor_screens()
	{
		$requests = array();
		$this->mock_github_response( $this->sample_release_payload( 'v0.1.10' ), 200, $requests );

		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );
		$plugin_data = array( 'Version' => '0.1.9' );

		// Cold cache on post.php must perform zero HTTP requests and zero transient writes.
		$GLOBALS['pagenow'] = 'post.php';
		$this->assertFalse( $updater->filter_update_plugins( false, $plugin_data, $plugin_file, array() ) );
		$this->assertCount( 0, $requests );
		$this->assertFalse( get_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY ) );

		// Warm cache on plugins.php, then confirm post.php can still serve cached metadata without HTTP calls.
		$GLOBALS['pagenow'] = 'plugins.php';
		$warmed             = $updater->filter_update_plugins( false, $plugin_data, $plugin_file, array() );
		$this->assertIsArray( $warmed );
		$this->assertCount( 1, $requests );

		$GLOBALS['pagenow'] = 'post-new.php';
		$cached_on_editor   = $updater->filter_update_plugins( false, $plugin_data, $plugin_file, array() );
		$this->assertSame( $warmed, $cached_on_editor );
		$this->assertCount( 1, $requests );
	}

	public function test_filter_update_plugins_clears_package_when_installed_version_is_current()
	{
		$requests = array();
		$this->mock_github_response(
			$this->sample_release_payload( 'v0.1.9' ),
			200,
			$requests
		);

		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );
		$result      = $updater->filter_update_plugins(
			false,
			array( 'Version' => '0.1.9' ),
			$plugin_file,
			array()
		);

		$this->assertIsArray( $result );
		$this->assertSame( '0.1.9', $result['version'] );
		$this->assertSame( '', $result['package'] );
	}

	public function test_filter_update_plugins_ignores_other_plugins_existing_updates_and_disabled_state()
	{
		$requests = array();
		$this->mock_github_response(
			$this->sample_release_payload( 'v0.1.10' ),
			200,
			$requests
		);

		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );

		$this->assertFalse(
			$updater->filter_update_plugins( false, array( 'Version' => '1.0.0' ), 'other-plugin/other.php', array() )
		);

		$existing = array( 'version' => '9.9.9' );
		$this->assertSame(
			$existing,
			$updater->filter_update_plugins( $existing, array( 'Version' => '0.1.9' ), $plugin_file, array() )
		);

		$this->register_filter( 'easymde_github_updater_enabled', '__return_false' );
		$this->assertFalse(
			$updater->filter_update_plugins( false, array( 'Version' => '0.1.9' ), $plugin_file, array() )
		);
		$this->assertCount( 0, $requests );
	}

	public function test_invalid_or_untrusted_github_release_payloads_fail_closed()
	{
		$invalid_payloads = array(
			'draft_release'          => array_merge( $this->sample_release_payload( 'v0.1.10' ), array( 'draft' => true ) ),
			'prerelease'             => array_merge( $this->sample_release_payload( 'v0.1.10' ), array( 'prerelease' => true ) ),
			'non_semver_tag'         => $this->sample_release_payload( 'v0.1.10-beta.1' ),
			'leading_zero_tag'       => $this->sample_release_payload( 'v01.2.3' ),
			'lowercase_asset_name'   => array(
				'tag_name'   => 'v0.1.10',
				'draft'      => false,
				'prerelease' => false,
				'html_url'   => 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.1.10',
				'assets'     => array(
					array(
						'name'                 => 'easymde.zip',
						'state'                => 'uploaded',
						'browser_download_url' => 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/easymde.zip',
					),
				),
			),
			'source_zip_only'        => array(
				'tag_name'   => 'v0.1.10',
				'draft'      => false,
				'prerelease' => false,
				'html_url'   => 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.1.10',
				'assets'     => array(
					array(
						'name'                 => 'EasyMDE-0.1.10-source.zip',
						'state'                => 'uploaded',
						'browser_download_url' => 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE-0.1.10-source.zip',
					),
				),
			),
			'non_https_download'     => $this->sample_release_payload(
				'v0.1.10',
				'http://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip'
			),
			'untrusted_host'         => $this->sample_release_payload(
				'v0.1.10',
				'https://evil.example.test/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip'
			),
			'cdn_initial_url'        => $this->sample_release_payload(
				'v0.1.10',
				'https://objects.githubusercontent.com/arbitrary/EasyMDE.zip'
			),
			'wrong_github_repo'      => $this->sample_release_payload(
				'v0.1.10',
				'https://github.com/attacker/EasyMDE/releases/download/v0.1.10/EasyMDE.zip'
			),
			'mismatched_tag_in_url'  => $this->sample_release_payload(
				'v0.1.10',
				'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.9/EasyMDE.zip'
			),
			'tag_case_mismatch_url'  => $this->sample_release_payload(
				'v0.1.10',
				'https://github.com/tao-xiaoxin/EasyMDE/releases/download/V0.1.10/EasyMDE.zip'
			),
			'query_string_in_url'    => $this->sample_release_payload(
				'v0.1.10',
				'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip?foo=bar'
			),
			'userinfo_in_url'        => $this->sample_release_payload(
				'v0.1.10',
				'https://user:pass@github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip'
			),
			'non_uploaded_state'     => array(
				'tag_name'   => 'v0.1.10',
				'draft'      => false,
				'prerelease' => false,
				'html_url'   => 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.1.10',
				'assets'     => array(
					array(
						'name'                 => 'EasyMDE.zip',
						'state'                => 'starter',
						'browser_download_url' => 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip',
					),
				),
			),
		);

		$updater = $this->create_updater( '0.1.9' );

		foreach ( $invalid_payloads as $case_name => $payload ) {
			delete_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY );
			$requests = array();
			$filter   = $this->mock_github_response( $payload, 200, $requests );

			$result = $updater->get_latest_release( true );
			remove_filter( 'pre_http_request', $filter, 10 );

			$this->assertNull( $result, 'Expected case to fail closed: ' . $case_name );
		}
	}

	public function test_negative_cache_backs_off_after_http_failure_and_force_refresh_recovers()
	{
		$requests    = array();
		$should_fail = true;
		$this->register_filter(
			'pre_http_request',
			function ( $preempt, $args, $url ) use ( &$requests, &$should_fail ) {
				unset( $preempt );
				$requests[] = array( 'url' => $url, 'args' => $args );
				if ( $should_fail ) {
					return new WP_Error( 'http_request_failed', 'Simulated timeout.' );
				}

				return array(
					'response' => array( 'code' => 200, 'message' => 'OK' ),
					'headers'  => array(),
					'body'     => wp_json_encode( $this->sample_release_payload( 'v0.1.10' ) ),
				);
			},
			10,
			3
		);

		$updater = $this->create_updater( '0.1.9' );

		$this->assertNull( $updater->get_latest_release( false ) );
		$this->assertNull( $updater->get_latest_release( false ) );
		$this->assertCount( 1, $requests );

		$should_fail = false;
		$recovered   = $updater->get_latest_release( true );
		$this->assertIsArray( $recovered );
		$this->assertSame( '0.1.10', $recovered['version'] );
		$this->assertCount( 2, $requests );
	}

	public function test_tampered_cached_transient_is_rejected_and_refetched()
	{
		set_site_transient(
			GitHubReleaseUpdater::CACHE_TRANSIENT_KEY,
			array(
				'status'     => 'ok',
				'repository' => GitHubReleaseUpdater::DEFAULT_REPOSITORY,
				'release'    => array(
					'version' => '0.9.9',
					'tag'     => 'v0.9.9',
					'url'     => 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.9.9',
					'package' => 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.0/EasyMDE.zip',
				),
				'checked_at' => time(),
			),
			HOUR_IN_SECONDS
		);

		$requests = array();
		$this->mock_github_response( $this->sample_release_payload( 'v0.1.10' ), 200, $requests );

		$updater = $this->create_updater( '0.1.9' );
		$release = $updater->get_latest_release( false );

		$this->assertCount( 1, $requests );
		$this->assertSame( '0.1.10', $release['version'] );
		$this->assertSame( 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip', $release['package'] );
	}

	public function test_invalid_repository_filter_fails_closed_without_http_requests()
	{
		$requests = array();
		$this->mock_github_response( $this->sample_release_payload( 'v0.1.10' ), 200, $requests );
		$this->register_filter(
			'easymde_github_release_repository',
			static function () {
				return '../evil/repo';
			}
		);

		$updater = $this->create_updater( '0.1.9' );

		$this->assertNull( $updater->get_repository() );
		$this->assertNull( $updater->get_latest_release( true ) );
		$this->assertCount( 0, $requests );
	}

	public function test_plugins_api_renders_sanitized_release_notes_respects_existing_result_and_handles_failures()
	{
		$requests        = array();
		$should_fail     = false;
		$payload         = $this->sample_release_payload( 'v0.1.10' );
		$payload['body'] = "## Highlights\n- Added **updater** for `EasyMDE.zip` and `**literal**`.\n- <script>alert(1)</script><img src=x onerror=alert(1)>";

		$this->register_filter(
			'pre_http_request',
			static function ( $preempt, $args, $url ) use ( &$requests, &$should_fail, &$payload ) {
				unset( $preempt );
				$requests[] = array( 'url' => $url, 'args' => $args );
				if ( $should_fail ) {
					return new WP_Error( 'http_request_failed', 'Offline.' );
				}

				return array(
					'response' => array( 'code' => 200, 'message' => 'OK' ),
					'headers'  => array(),
					'body'     => wp_json_encode( $payload ),
				);
			},
			10,
			3
		);

		$updater = $this->create_updater( '0.1.9' );

		$existing = (object) array( 'slug' => 'easymde', 'name' => 'Custom Override' );
		$this->assertSame(
			$existing,
			$updater->filter_plugins_api( $existing, 'plugin_information', (object) array( 'slug' => 'easymde' ) )
		);

		$this->assertFalse(
			$updater->filter_plugins_api( false, 'plugin_information', (object) array( 'slug' => 'other-plugin' ) )
		);

		$info = $updater->filter_plugins_api(
			false,
			'plugin_information',
			(object) array( 'slug' => GitHubReleaseUpdater::PLUGIN_SLUG )
		);

		$this->assertIsObject( $info );
		$this->assertSame( 'EasyMDE', $info->name );
		$this->assertSame( '0.1.10', $info->version );
		$this->assertSame( '2026-12-10 08:30:00', $info->last_updated );
		$this->assertSame( 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip', $info->download_link );
		$this->assertStringContainsString( '<h4>Highlights</h4>', $info->sections['changelog'] );
		$this->assertStringContainsString( '<strong>updater</strong>', $info->sections['changelog'] );
		$this->assertStringContainsString( '<code>EasyMDE.zip</code>', $info->sections['changelog'] );
		$this->assertStringContainsString( '<code>**literal**</code>', $info->sections['changelog'] );
		$this->assertStringNotContainsString( '<script>', $info->sections['changelog'] );
		$this->assertStringNotContainsString( '<img', $info->sections['changelog'] );
		$this->assertStringContainsString( 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.1.10', $info->sections['changelog'] );

		// When installed version is already current, download_link is cleared.
		delete_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY );
		$payload      = $this->sample_release_payload( 'v0.1.9' );
		$current_info = $updater->filter_plugins_api(
			false,
			'plugin_information',
			(object) array( 'slug' => GitHubReleaseUpdater::PLUGIN_SLUG )
		);
		$this->assertIsObject( $current_info );
		$this->assertSame( '', $current_info->download_link );

		delete_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY );
		$should_fail = true;

		$error_info = $updater->filter_plugins_api(
			false,
			'plugin_information',
			(object) array( 'slug' => GitHubReleaseUpdater::PLUGIN_SLUG )
		);

		$this->assertWPError( $error_info );
		$this->assertSame( 'easymde_github_release_unavailable', $error_info->get_error_code() );

		// Ordinary editor screen never triggers an outbound GitHub fetch on cold cache.
		delete_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY );
		$should_fail        = false;
		$requests_before    = count( $requests );
		$GLOBALS['pagenow'] = 'post.php';
		$cold_editor_info   = $updater->filter_plugins_api(
			false,
			'plugin_information',
			(object) array( 'slug' => GitHubReleaseUpdater::PLUGIN_SLUG )
		);
		$this->assertWPError( $cold_editor_info );
		$this->assertSame( $requests_before, count( $requests ) );
	}

	public function test_upgrader_source_selection_validates_package_and_preserves_installed_directory()
	{
		$fake_fs                  = new GitHubReleaseUpdaterFakeFilesystem();
		$GLOBALS['wp_filesystem'] = $fake_fs;

		$updater = new GitHubReleaseUpdater( WP_PLUGIN_DIR . '/EasyMDE/easymde.php', '0.1.9' );

		// Unrelated plugin upgrade stays untouched.
		$this->assertSame(
			'/tmp/upgrade/other/',
			$updater->filter_upgrader_source_selection(
				'/tmp/upgrade/other/',
				'/tmp/upgrade',
				null,
				array( 'plugin' => 'other/other.php' )
			)
		);

		// Empty remote_source fails closed.
		$empty_remote = $updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'',
			null,
			array( 'plugin' => 'EasyMDE/easymde.php' )
		);
		$this->assertWPError( $empty_remote );
		$this->assertSame( 'easymde_invalid_update_package', $empty_remote->get_error_code() );

		// A directory named easymde.php (not a regular file) fails closed.
		$fake_fs->paths       = array();
		$fake_fs->directories = array(
			'/tmp/upgrade/easymde'             => true,
			'/tmp/upgrade/easymde/easymde.php' => true,
		);
		$dir_entrypoint = $updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'EasyMDE/easymde.php' )
		);
		$this->assertWPError( $dir_entrypoint );
		$this->assertSame( 'easymde_invalid_update_package', $dir_entrypoint->get_error_code() );

		// Valid package with mismatched directory name is moved without trailing slash on source.
		$fake_fs->moves       = array();
		$fake_fs->directories = array( '/tmp/upgrade/easymde' => true );
		$fake_fs->paths       = array( '/tmp/upgrade/easymde/easymde.php' => true );
		$normalized           = $updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'EasyMDE/easymde.php' )
		);
		$this->assertSame( '/tmp/upgrade/EasyMDE/', $normalized );
		$this->assertSame( '/tmp/upgrade/easymde', $fake_fs->moves[0]['source'] );
		$this->assertTrue( $fake_fs->is_file( '/tmp/upgrade/EasyMDE/easymde.php' ) );

		// Installed directory containing spaces is preserved rather than falling back to easymde/.
		$spaced_updater       = new GitHubReleaseUpdater( WP_PLUGIN_DIR . '/EasyMDE Copy/easymde.php', '0.1.9' );
		$fake_fs->moves       = array();
		$fake_fs->directories = array( '/tmp/upgrade/easymde' => true );
		$fake_fs->paths       = array( '/tmp/upgrade/easymde/easymde.php' => true );
		$spaced_result        = $spaced_updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'EasyMDE Copy/easymde.php' )
		);
		$this->assertSame( '/tmp/upgrade/EasyMDE Copy/', $spaced_result );
		$this->assertTrue( $fake_fs->is_file( '/tmp/upgrade/EasyMDE Copy/easymde.php' ) );

		// Root single-file plugin basename (dirname === '.') fails closed instead of overwriting plugins/easymde/.
		$root_updater         = new GitHubReleaseUpdater( WP_PLUGIN_DIR . '/easymde.php', '0.1.9' );
		$fake_fs->directories = array( '/tmp/upgrade/easymde' => true );
		$fake_fs->paths       = array( '/tmp/upgrade/easymde/easymde.php' => true );
		$root_error           = $root_updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'easymde.php' )
		);
		$this->assertWPError( $root_error );
		$this->assertSame( 'easymde_invalid_install_directory', $root_error->get_error_code() );

		// Case-only rename when destination collides uses a two-step move.
		$fake_fs->moves       = array();
		$fake_fs->directories = array(
			'/tmp/upgrade/easymde' => true,
			'/tmp/upgrade/EasyMDE' => true,
		);
		$fake_fs->paths       = array( '/tmp/upgrade/easymde/easymde.php' => true );
		$case_normalized      = $updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'EasyMDE/easymde.php' )
		);
		$this->assertSame( '/tmp/upgrade/EasyMDE/', $case_normalized );
		$this->assertCount( 2, $fake_fs->moves );
		$this->assertTrue( $fake_fs->is_file( '/tmp/upgrade/EasyMDE/easymde.php' ) );

		// Rename failure returns WP_Error.
		$fake_fs->directories = array( '/tmp/upgrade/easymde-release' => true );
		$fake_fs->paths       = array( '/tmp/upgrade/easymde-release/easymde.php' => true );
		$fake_fs->fail_move   = true;
		$failed_move          = $updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde-release/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'EasyMDE/easymde.php' )
		);
		$this->assertWPError( $failed_move );
		$this->assertSame( 'easymde_update_directory_rename_failed', $failed_move->get_error_code() );
	}

	public function test_purge_cache_on_upgrade_only_clears_cache_when_easymde_is_updated()
	{
		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );

		set_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY, array( 'status' => 'ok' ), HOUR_IN_SECONDS );
		$updater->purge_cache_on_upgrade(
			null,
			array(
				'action'  => 'update',
				'type'    => 'plugin',
				'plugins' => array( 'other/other.php' ),
			)
		);
		$this->assertIsArray( get_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY ) );

		$updater->purge_cache_on_upgrade(
			null,
			array(
				'action'  => 'update',
				'type'    => 'plugin',
				'plugins' => array( $plugin_file ),
			)
		);
		$this->assertFalse( get_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY ) );

		// Singular plugin key is also supported by WordPress Core single upgrades.
		set_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY, array( 'status' => 'ok' ), HOUR_IN_SECONDS );
		$updater->purge_cache_on_upgrade(
			null,
			array(
				'action' => 'update',
				'type'   => 'plugin',
				'plugin' => $plugin_file,
			)
		);
		$this->assertFalse( get_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY ) );
	}

	public function test_maybe_backfill_update_transient_runs_only_on_cold_cache_and_preserves_last_checked()
	{
		$requests = array();
		$this->mock_github_response( $this->sample_release_payload( 'v0.1.10' ), 200, $requests );

		$original_last_checked = 1700000123;
		set_site_transient(
			'update_plugins',
			(object) array(
				'last_checked' => $original_last_checked,
				'response'     => array(),
				'no_update'    => array(),
				'checked'      => array(),
			)
		);

		$this->set_update_capable_user();
		set_current_screen( is_multisite() ? 'plugins-network' : 'plugins' );

		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );

		// First load backfills EasyMDE into update_plugins without resetting global last_checked.
		$updater->maybe_backfill_update_transient();
		$this->assertCount( 1, $requests );
		$updates = get_site_transient( 'update_plugins' );
		$this->assertSame( $original_last_checked, $updates->last_checked );
		$this->assertArrayHasKey( $plugin_file, $updates->response );
		$this->assertSame( '0.1.10', $updates->response[ $plugin_file ]->new_version );

		// Subsequent load with warm cache and already-synced update_plugins performs zero HTTP calls.
		$updater->maybe_backfill_update_transient();
		$this->assertCount( 1, $requests );

		// If Core's update_plugins is missing EasyMDE while EasyMDE's release cache is warm,
		// backfill reconciles Core without making another GitHub HTTP call.
		set_site_transient(
			'update_plugins',
			(object) array(
				'last_checked' => $original_last_checked,
				'response'     => array(),
				'no_update'    => array(),
				'checked'      => array(),
			)
		);
		$updater->maybe_backfill_update_transient();
		$this->assertCount( 1, $requests );
		$reconciled = get_site_transient( 'update_plugins' );
		$this->assertSame( $original_last_checked, $reconciled->last_checked );
		$this->assertArrayHasKey( $plugin_file, $reconciled->response );
		$this->assertSame( '0.1.10', $reconciled->response[ $plugin_file ]->new_version );
	}

	public function test_plugin_row_meta_link_requires_capability_and_enabled_state()
	{
		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );
		set_current_screen( is_multisite() ? 'plugins-network' : 'plugins' );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame(
			array( 'existing' ),
			$updater->add_plugin_row_meta_link( array( 'existing' ), $plugin_file )
		);

		$this->set_update_capable_user();
		$links = $updater->add_plugin_row_meta_link( array( 'existing' ), $plugin_file );
		$this->assertCount( 2, $links );
		$this->assertStringContainsString( 'action=easymde_check_updates', $links[1] );
		$this->assertStringContainsString( '_wpnonce=', $links[1] );
		$this->assertStringContainsString( 'Check for updates', $links[1] );

		$this->register_filter( 'easymde_github_updater_enabled', '__return_false' );
		$this->assertSame(
			array( 'existing' ),
			$updater->add_plugin_row_meta_link( array( 'existing' ), $plugin_file )
		);
	}

	public function test_manual_check_preserves_last_checked_syncs_transient_and_guards_notice_freshness()
	{
		$current_payload = $this->sample_release_payload( 'v0.1.10' );
		$should_fail     = false;
		$this->register_filter(
			'pre_http_request',
			static function () use ( &$current_payload, &$should_fail ) {
				if ( $should_fail ) {
					return new WP_Error( 'http_request_failed', 'Offline.' );
				}

				return array(
					'response' => array( 'code' => 200, 'message' => 'OK' ),
					'headers'  => array(),
					'body'     => wp_json_encode( $current_payload ),
				);
			},
			10,
			3
		);

		$original_last_checked = 1700000000;
		set_site_transient(
			'update_plugins',
			(object) array(
				'last_checked' => $original_last_checked,
				'response'     => array(),
				'no_update'    => array(),
				'checked'      => array(),
			)
		);

		$this->set_update_capable_user();
		set_current_screen( is_multisite() ? 'plugins-network' : 'plugins' );

		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );

		$this->assertSame( 'available', $updater->run_manual_update_check() );

		$updates = get_site_transient( 'update_plugins' );
		$this->assertIsObject( $updates );
		$this->assertSame( $original_last_checked, $updates->last_checked );
		$this->assertArrayHasKey( $plugin_file, $updates->response );
		$this->assertArrayNotHasKey( $plugin_file, $updates->no_update );
		$this->assertSame( '0.1.10', $updates->response[ $plugin_file ]->new_version );
		$this->assertSame(
			'https://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip',
			$updates->response[ $plugin_file ]->package
		);

		$_GET[ GitHubReleaseUpdater::NOTICE_QUERY_ARG ] = 'available';
		ob_start();
		$updater->render_admin_notice();
		$available_html = ob_get_clean();
		$this->assertStringContainsString( 'notice-info', $available_html );
		$this->assertStringContainsString( '0.1.10', $available_html );

		// Stale up_to_date or error query params render nothing while an update is cached.
		$_GET[ GitHubReleaseUpdater::NOTICE_QUERY_ARG ] = 'up_to_date';
		ob_start();
		$updater->render_admin_notice();
		$this->assertSame( '', ob_get_clean() );

		$_GET[ GitHubReleaseUpdater::NOTICE_QUERY_ARG ] = 'error';
		ob_start();
		$updater->render_admin_notice();
		$this->assertSame( '', ob_get_clean() );

		// Switch to up-to-date release and confirm transient moves from response to no_update.
		$current_payload = $this->sample_release_payload( 'v0.1.9' );

		$this->assertSame( 'up_to_date', $updater->run_manual_update_check() );
		$updates = get_site_transient( 'update_plugins' );
		$this->assertSame( $original_last_checked, $updates->last_checked );
		$this->assertArrayNotHasKey( $plugin_file, $updates->response );
		$this->assertArrayHasKey( $plugin_file, $updates->no_update );

		// Stale ?easymde_update_check=available produces no banner once up to date.
		$_GET[ GitHubReleaseUpdater::NOTICE_QUERY_ARG ] = 'available';
		ob_start();
		$updater->render_admin_notice();
		$this->assertSame( '', ob_get_clean() );

		$_GET[ GitHubReleaseUpdater::NOTICE_QUERY_ARG ] = 'up_to_date';
		ob_start();
		$updater->render_admin_notice();
		$up_to_date_html = ob_get_clean();
		$this->assertStringContainsString( 'notice-success', $up_to_date_html );
		$this->assertStringContainsString( '0.1.9', $up_to_date_html );

		// Simulate failure and verify error notice renders only when error state is cached,
		// stale available notice does NOT show, and stale response offer is cleared while preserving last_checked.
		$current_payload = $this->sample_release_payload( 'v0.1.10' );
		$this->assertSame( 'available', $updater->run_manual_update_check() );
		$this->assertArrayHasKey( $plugin_file, get_site_transient( 'update_plugins' )->response );

		$should_fail = true;
		$this->assertSame( 'error', $updater->run_manual_update_check() );
		$updates_after_error = get_site_transient( 'update_plugins' );
		$this->assertSame( $original_last_checked, $updates_after_error->last_checked );
		$this->assertArrayNotHasKey( $plugin_file, $updates_after_error->response );

		$_GET[ GitHubReleaseUpdater::NOTICE_QUERY_ARG ] = 'available';
		ob_start();
		$updater->render_admin_notice();
		$this->assertSame( '', ob_get_clean() );

		$_GET[ GitHubReleaseUpdater::NOTICE_QUERY_ARG ] = 'error';
		ob_start();
		$updater->render_admin_notice();
		$error_html = ob_get_clean();
		$this->assertStringContainsString( 'notice-warning', $error_html );

		// Unrelated screen renders nothing.
		set_current_screen( 'dashboard' );
		ob_start();
		$updater->render_admin_notice();
		$this->assertSame( '', ob_get_clean() );

		// Redirect URL builder sanitizes unknown status to error.
		$this->assertStringContainsString(
			'easymde_update_check=available',
			$updater->build_manual_check_redirect_url( 'available' )
		);
		$this->assertStringContainsString(
			'easymde_update_check=error',
			$updater->build_manual_check_redirect_url( 'unexpected_value' )
		);
	}

	public function test_non_200_and_invalid_json_fail_closed_and_malformed_html_url_uses_canonical_fallback()
	{
		$updater  = $this->create_updater( '0.1.9' );
		$requests = array();

		$filter_403 = $this->mock_github_response( array( 'message' => 'rate limit' ), 403, $requests );
		$this->assertNull( $updater->get_latest_release( true ) );
		remove_filter( 'pre_http_request', $filter_403, 10 );

		$invalid_json_filter = static function () {
			return array(
				'response' => array( 'code' => 200, 'message' => 'OK' ),
				'headers'  => array(),
				'body'     => '{invalid-json',
			);
		};
		$this->register_filter( 'pre_http_request', $invalid_json_filter );
		$this->assertNull( $updater->get_latest_release( true ) );
		remove_filter( 'pre_http_request', $invalid_json_filter, 10 );

		$payload             = $this->sample_release_payload( 'v0.1.10' );
		$payload['html_url'] = 'https://evil.example.test/releases/v0.1.10';
		$this->mock_github_response( $payload, 200, $requests );

		$release = $updater->get_latest_release( true );
		$this->assertIsArray( $release );
		$this->assertSame( 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.1.10', $release['url'] );
	}

	public function test_handle_manual_check_enforces_capability_nonce_and_enabled_state()
	{
		$updater = $this->create_updater( '0.1.9' );

		$die_handler = static function () {
			return static function ( $message, $title = '', $args = array() ) {
				unset( $title );
				if ( is_int( $args ) ) {
					$code = $args;
				} elseif ( is_array( $args ) && isset( $args['response'] ) ) {
					$code = (int) $args['response'];
				} else {
					$code = 500;
				}
				throw new RuntimeException( sprintf( '%d:%s', $code, is_string( $message ) ? $message : '' ) );
			};
		};
		$this->register_filter( 'wp_die_handler', $die_handler );
		$this->register_filter(
			'pre_http_request',
			static function () {
				return new WP_Error( 'http_request_failed', 'Stubbed HTTP.' );
			},
			10,
			3
		);
		$this->register_filter(
			'wp_redirect',
			static function ( $location ) {
				throw new RuntimeException( 'unexpected-redirect:' . $location );
			}
		);

		// 1. Subscriber rejected with capability 403.
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		try {
			$updater->handle_manual_check();
			$this->fail( 'Expected subscriber request to fail with 403.' );
		} catch ( RuntimeException $error ) {
			$this->assertStringStartsWith( '403:', $error->getMessage() );
			$this->assertStringContainsString( 'not allowed to check', $error->getMessage() );
		}

		// 2. Authorized user without valid nonce rejected by check_admin_referer().
		$this->set_update_capable_user();
		$_REQUEST['_wpnonce'] = 'invalid-nonce';
		try {
			$updater->handle_manual_check();
			$this->fail( 'Expected invalid nonce request to fail.' );
		} catch ( RuntimeException $error ) {
			$this->assertStringStartsWith( '403:', $error->getMessage() );
			$this->assertStringNotContainsString( 'not allowed to check', $error->getMessage() );
			$this->assertStringNotContainsString( 'disabled on this site', $error->getMessage() );
		}

		// 3. Authorized user with valid nonce rejected when disabled via filter.
		$_REQUEST['_wpnonce'] = wp_create_nonce( GitHubReleaseUpdater::CHECK_ACTION );
		$this->register_filter( 'easymde_github_updater_enabled', '__return_false' );
		try {
			$updater->handle_manual_check();
			$this->fail( 'Expected disabled updater request to fail with 403.' );
		} catch ( RuntimeException $error ) {
			$this->assertStringStartsWith( '403:', $error->getMessage() );
			$this->assertStringContainsString( 'disabled on this site', $error->getMessage() );
		}
	}

	private function set_update_capable_user()
	{
		$user_id = self::factory()->user->create( array( 'role' => 'administrator' ) );
		if ( is_multisite() && function_exists( 'grant_super_admin' ) ) {
			grant_super_admin( $user_id );
		}
		wp_set_current_user( $user_id );

		return $user_id;
	}

	private function create_updater( $version )
	{
		return new GitHubReleaseUpdater( EASYMDE_PLUGIN_FILE, $version );
	}

	private function sample_release_payload( $tag, $download_url = null )
	{
		if ( null === $download_url ) {
			$download_url = 'https://github.com/tao-xiaoxin/EasyMDE/releases/download/' . $tag . '/EasyMDE.zip';
		}

		return array(
			'tag_name'     => $tag,
			'draft'        => false,
			'prerelease'   => false,
			'html_url'     => 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/' . $tag,
			'published_at' => '2026-12-10T08:30:00Z',
			'body'         => "## Notes\n- Example change.",
			'assets'       => array(
				array(
					'name'                 => 'EasyMDE.zip',
					'state'                => 'uploaded',
					'browser_download_url' => $download_url,
				),
			),
		);
	}

	private function mock_github_response( array $payload, $status_code, array &$requests )
	{
		$callback = static function ( $preempt, $args, $url ) use ( $payload, $status_code, &$requests ) {
			unset( $preempt );
			$requests[] = array(
				'url'  => $url,
				'args' => $args,
			);

			return array(
				'response' => array(
					'code'    => (int) $status_code,
					'message' => 'OK',
				),
				'headers'  => array(),
				'body'     => wp_json_encode( $payload ),
			);
		};

		$this->register_filter( 'pre_http_request', $callback, 10, 3 );

		return $callback;
	}

	private function register_filter( $hook, $callback, $priority = 10, $accepted_args = 1 )
	{
		add_filter( $hook, $callback, $priority, $accepted_args );
		$this->active_filters[] = array( $hook, $callback, $priority );
	}

	private function restore_global( $name, $value )
	{
		if ( null === $value ) {
			unset( $GLOBALS[ $name ] );
		} else {
			$GLOBALS[ $name ] = $value;
		}
	}
}

<?php

use EasyMDE\Admin\GitHubReleaseUpdater;

final class GitHubReleaseUpdaterFakeFilesystem
{
	public $paths = array();
	public $moves = array();
	public $fail_move = false;

	public function exists( $path )
	{
		return isset( $this->paths[ rtrim( (string) $path, '/' ) ] );
	}

	public function move( $source, $destination, $overwrite = false )
	{
		$this->moves[] = array(
			'source'      => rtrim( (string) $source, '/' ),
			'destination' => rtrim( (string) $destination, '/' ),
			'overwrite'   => (bool) $overwrite,
		);

		if ( $this->fail_move ) {
			return false;
		}

		$src_prefix = rtrim( (string) $source, '/' );
		$dst_prefix = rtrim( (string) $destination, '/' );
		$updated    = array();

		foreach ( $this->paths as $existing => $flag ) {
			if ( $existing === $src_prefix ) {
				$updated[ $dst_prefix ] = $flag;
			} elseif ( 0 === strpos( $existing, $src_prefix . '/' ) ) {
				$updated[ $dst_prefix . substr( $existing, strlen( $src_prefix ) ) ] = $flag;
			} else {
				$updated[ $existing ] = $flag;
			}
		}

		$this->paths = $updated;

		return true;
	}
}

final class GitHubReleaseUpdaterTest extends WP_UnitTestCase
{
	private $previous_get;
	private $previous_request;
	private $previous_screen;
	private $previous_filesystem;
	private $active_filters = array();

	public function set_up()
	{
		parent::set_up();

		$this->previous_get        = $_GET;
		$this->previous_request    = $_REQUEST;
		$this->previous_screen     = isset( $GLOBALS['current_screen'] ) ? $GLOBALS['current_screen'] : null;
		$this->previous_filesystem = isset( $GLOBALS['wp_filesystem'] ) ? $GLOBALS['wp_filesystem'] : null;
		$this->active_filters      = array();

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

		if ( null === $this->previous_screen ) {
			unset( $GLOBALS['current_screen'] );
		} else {
			$GLOBALS['current_screen'] = $this->previous_screen;
		}

		if ( null === $this->previous_filesystem ) {
			unset( $GLOBALS['wp_filesystem'] );
		} else {
			$GLOBALS['wp_filesystem'] = $this->previous_filesystem;
		}

		delete_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY );
		delete_site_transient( 'update_plugins' );
		wp_set_current_user( 0 );

		parent::tear_down();
	}

	public function test_plugin_wires_github_release_updater_hooks()
	{
		$this->assertNotFalse( has_filter( 'update_plugins_github.com' ) );
		$this->assertNotFalse( has_filter( 'plugins_api' ) );
		$this->assertNotFalse( has_filter( 'upgrader_source_selection' ) );
		$this->assertNotFalse( has_action( 'upgrader_process_complete' ) );
		$this->assertNotFalse( has_filter( 'plugin_row_meta' ) );
		$this->assertNotFalse( has_action( 'admin_post_' . GitHubReleaseUpdater::CHECK_ACTION ) );
		$this->assertNotFalse( has_action( 'admin_notices' ) );
		$this->assertNotFalse( has_action( 'network_admin_notices' ) );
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
			'draft_release'         => array_merge( $this->sample_release_payload( 'v0.1.10' ), array( 'draft' => true ) ),
			'prerelease'            => array_merge( $this->sample_release_payload( 'v0.1.10' ), array( 'prerelease' => true ) ),
			'non_semver_tag'        => $this->sample_release_payload( 'v0.1.10-beta.1' ),
			'source_zip_only'       => array(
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
			'non_https_download'    => $this->sample_release_payload(
				'v0.1.10',
				'http://github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip'
			),
			'untrusted_host'        => $this->sample_release_payload(
				'v0.1.10',
				'https://evil.example.test/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip'
			),
			'wrong_github_repo'     => $this->sample_release_payload(
				'v0.1.10',
				'https://github.com/attacker/EasyMDE/releases/download/v0.1.10/EasyMDE.zip'
			),
			'userinfo_in_url'       => $this->sample_release_payload(
				'v0.1.10',
				'https://user:pass@github.com/tao-xiaoxin/EasyMDE/releases/download/v0.1.10/EasyMDE.zip'
			),
			'non_uploaded_state'    => array(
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
		$requests = array();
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
					'url'     => 'https://github.com/tao-xiaoxin/EasyMDE/releases/tag/v0.9.9',
					'package' => 'https://evil.example.test/EasyMDE.zip',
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

	public function test_plugins_api_renders_sanitized_release_notes_and_handles_failures()
	{
		$requests        = array();
		$should_fail     = false;
		$payload         = $this->sample_release_payload( 'v0.1.10' );
		$payload['body'] = "## Highlights\n- Added **updater** for `EasyMDE.zip` and `**literal**`.\n- <script>alert(1)</script><img src=x onerror=alert(1)>";

		$this->register_filter(
			'pre_http_request',
			static function ( $preempt, $args, $url ) use ( &$requests, &$should_fail, $payload ) {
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

		delete_site_transient( GitHubReleaseUpdater::CACHE_TRANSIENT_KEY );
		$should_fail = true;

		$error_info = $updater->filter_plugins_api(
			false,
			'plugin_information',
			(object) array( 'slug' => GitHubReleaseUpdater::PLUGIN_SLUG )
		);

		$this->assertWPError( $error_info );
		$this->assertSame( 'easymde_github_release_unavailable', $error_info->get_error_code() );
	}

	public function test_upgrader_source_selection_validates_package_and_normalizes_installed_directory()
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

		// Missing easymde.php fails closed.
		$fake_fs->paths = array(
			'/tmp/upgrade/easymde' => true,
		);
		$missing_entry = $updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'EasyMDE/easymde.php' )
		);
		$this->assertWPError( $missing_entry );
		$this->assertSame( 'easymde_invalid_update_package', $missing_entry->get_error_code() );

		// Valid package with mismatched directory name is renamed to installed directory.
		$fake_fs->paths = array(
			'/tmp/upgrade/easymde'             => true,
			'/tmp/upgrade/easymde/easymde.php' => true,
		);
		$normalized = $updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'EasyMDE/easymde.php' )
		);
		$this->assertSame( '/tmp/upgrade/EasyMDE/', $normalized );
		$this->assertTrue( $fake_fs->exists( '/tmp/upgrade/EasyMDE/easymde.php' ) );

		// Case-only rename when destination collides (simulating case-insensitive filesystem) uses a two-step move.
		$fake_fs->moves = array();
		$fake_fs->paths = array(
			'/tmp/upgrade/easymde'             => true,
			'/tmp/upgrade/easymde/easymde.php' => true,
			'/tmp/upgrade/EasyMDE'             => true,
		);
		$case_normalized = $updater->filter_upgrader_source_selection(
			'/tmp/upgrade/easymde/',
			'/tmp/upgrade',
			null,
			array( 'plugin' => 'EasyMDE/easymde.php' )
		);
		$this->assertSame( '/tmp/upgrade/EasyMDE/', $case_normalized );
		$this->assertCount( 2, $fake_fs->moves );
		$this->assertTrue( $fake_fs->exists( '/tmp/upgrade/EasyMDE/easymde.php' ) );

		// Rename failure returns WP_Error.
		$fake_fs->paths = array(
			'/tmp/upgrade/easymde-release'             => true,
			'/tmp/upgrade/easymde-release/easymde.php' => true,
		);
		$fake_fs->fail_move = true;
		$failed_move = $updater->filter_upgrader_source_selection(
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
	}

	public function test_plugin_row_meta_link_requires_capability_and_enabled_state()
	{
		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame(
			array( 'existing' ),
			$updater->add_plugin_row_meta_link( array( 'existing' ), $plugin_file )
		);

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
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

	public function test_manual_check_syncs_update_transient_and_renders_admin_notices()
	{
		$current_payload = $this->sample_release_payload( 'v0.1.10' );
		$this->register_filter(
			'pre_http_request',
			static function () use ( &$current_payload ) {
				return array(
					'response' => array( 'code' => 200, 'message' => 'OK' ),
					'headers'  => array(),
					'body'     => wp_json_encode( $current_payload ),
				);
			},
			10,
			3
		);

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		set_current_screen( 'plugins' );

		$updater     = $this->create_updater( '0.1.9' );
		$plugin_file = plugin_basename( EASYMDE_PLUGIN_FILE );

		$this->assertSame( 'available', $updater->run_manual_update_check() );

		$updates = get_site_transient( 'update_plugins' );
		$this->assertIsObject( $updates );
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

		// Switch to up-to-date release and confirm transient moves from response to no_update.
		$current_payload = $this->sample_release_payload( 'v0.1.9' );

		$this->assertSame( 'up_to_date', $updater->run_manual_update_check() );
		$updates = get_site_transient( 'update_plugins' );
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
	}

	public function test_handle_manual_check_enforces_capability_nonce_and_enabled_state()
	{
		$updater = $this->create_updater( '0.1.9' );

		$die_handler = static function () {
			return static function ( $message, $title = '', $args = array() ) {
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

		// 1. Subscriber rejected with 403.
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		try {
			$updater->handle_manual_check();
			$this->fail( 'Expected subscriber request to fail with 403.' );
		} catch ( RuntimeException $error ) {
			$this->assertStringStartsWith( '403:', $error->getMessage() );
		}

		// 2. Administrator without valid nonce rejected.
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$_REQUEST['_wpnonce'] = 'invalid-nonce';
		try {
			$updater->handle_manual_check();
			$this->fail( 'Expected invalid nonce request to fail.' );
		} catch ( RuntimeException $error ) {
			$this->assertStringStartsWith( '403:', $error->getMessage() );
		}

		// 3. Administrator with valid nonce rejected when disabled via filter.
		$_REQUEST['_wpnonce'] = wp_create_nonce( GitHubReleaseUpdater::CHECK_ACTION );
		$this->register_filter( 'easymde_github_updater_enabled', '__return_false' );
		try {
			$updater->handle_manual_check();
			$this->fail( 'Expected disabled updater request to fail with 403.' );
		} catch ( RuntimeException $error ) {
			$this->assertStringStartsWith( '403:', $error->getMessage() );
		}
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
}

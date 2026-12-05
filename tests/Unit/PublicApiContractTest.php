<?php

use EasyMDE\Admin\AdminAssets;
use EasyMDE\Admin\MediaPickerPage;
use EasyMDE\Admin\PostModeController;
use EasyMDE\Admin\SettingsPage;
use EasyMDE\Content\PostDocument;
use EasyMDE\Content\RevisionManager;
use EasyMDE\Frontend\FrontendAssets;
use EasyMDE\Support\Asset;
use EasyMDE\Support\LegacyPluginFacade;
use EasyMDE\Support\Migration;
use EasyMDE\Support\Options;
use EasyMDE\Support\SettingsCenterRepository;
use EasyMDE\Support\ToolbarRegistry;
use EasyMDE\Theme\ArticleThemeRegistry;
use EasyMDE\Theme\CodeThemeRegistry;
use EasyMDE\Theme\CustomCssPolicy;
use EasyMDE\Theme\ThemeStateRepository;

final class PublicApiContractTest extends WP_UnitTestCase
{
    public function test_post_document_meta_constants_and_revision_meta_keys_are_frozen()
    {
        $expected_meta_constants = array(
            'META_ENABLED' => '_easymde_enabled',
            'META_MARKDOWN' => '_easymde_markdown',
            'META_MARKDOWN_THEME' => '_easymde_markdown_theme',
            'META_CODE_THEME' => '_easymde_code_theme',
            'META_CUSTOM_CSS_ID' => '_easymde_custom_css_id',
            'META_CUSTOM_CSS_SNAPSHOT' => '_easymde_custom_css_snapshot',
            'META_CUSTOM_FONT' => '_easymde_custom_font',
            'META_WINDOWS_FONT' => '_easymde_windows_font',
            'META_APPLE_FONT' => '_easymde_apple_font',
            'META_SERIF_FONT' => '_easymde_serif_font',
            'META_RENDER_SIGNATURE' => '_easymde_render_signature',
        );

        $reflection = new ReflectionClass(PostDocument::class);
        $actual_meta_constants = array();
        foreach ($reflection->getConstants() as $name => $value) {
            if (0 === strpos($name, 'META_')) {
                $actual_meta_constants[$name] = $value;
            }
        }

        $this->assertCount(11, $expected_meta_constants);
        $this->assertSame($expected_meta_constants, $actual_meta_constants);

        $expected_keys = array_values($expected_meta_constants);
        $migration = new Migration();
        $document = new PostDocument($migration);

        $this->assertSame($expected_keys, $migration->revision_meta_keys());
        $this->assertSame($expected_keys, $document->revision_meta_keys());
        $this->assertNotContains('_easymde_code_mac_style', $migration->revision_meta_keys());
    }

    public function test_legacy_global_plugin_facade_exposes_public_extension_methods()
    {
        $this->assertTrue(class_exists('EasyMDE_Plugin', false));
        $this->assertTrue(is_subclass_of('EasyMDE_Plugin', LegacyPluginFacade::class));

        foreach (array('init', 'instance', 'register_toolbar_button', 'register_shortcode_helper') as $method_name) {
            $this->assertTrue(
                is_callable(array('EasyMDE_Plugin', $method_name)),
                sprintf('Expected EasyMDE_Plugin::%s() to remain callable.', $method_name)
            );

            $method = new ReflectionMethod('EasyMDE_Plugin', $method_name);
            $this->assertTrue($method->isPublic(), $method_name);
            $this->assertTrue($method->isStatic(), $method_name);
        }

        foreach (array('register_toolbar_button', 'register_shortcode_helper') as $extension_method) {
            $method = new ReflectionMethod('EasyMDE_Plugin', $extension_method);
            $this->assertSame(2, $method->getNumberOfRequiredParameters(), $extension_method);
            $this->assertSame(2, $method->getNumberOfParameters(), $extension_method);
        }
    }

    public function test_public_filters_and_actions_remain_wired_to_their_owners()
    {
        global $wpdb;

        $supported_types_seen = null;
        $supported_types_filter = static function ($types) use (&$supported_types_seen) {
            $supported_types_seen = $types;
            $types[] = 'easymde_contract_type';

            return $types;
        };

        add_filter('easymde_supported_post_types', $supported_types_filter);
        try {
            $document = new PostDocument();
            $this->assertTrue($document->is_supported_post_type('easymde_contract_type'));
            $this->assertSame(array('post', 'page'), $supported_types_seen);
        } finally {
            remove_filter('easymde_supported_post_types', $supported_types_filter);
        }

        $article_filter_called = false;
        $article_themes_filter = static function ($themes) use (&$article_filter_called) {
            $article_filter_called = is_array($themes) && isset($themes['default']);

            return $themes;
        };

        add_filter('easymde_article_themes', $article_themes_filter);
        try {
            $themes = (new ArticleThemeRegistry())->all();
            $this->assertTrue($article_filter_called);
            $this->assertArrayHasKey('default', $themes);
        } finally {
            remove_filter('easymde_article_themes', $article_themes_filter);
        }

        $code_filter_called = false;
        $code_themes_filter = static function ($themes) use (&$code_filter_called) {
            $code_filter_called = is_array($themes) && isset($themes['atom-one-dark']);

            return $themes;
        };

        add_filter('easymde_code_themes', $code_themes_filter);
        try {
            $themes = (new CodeThemeRegistry())->all();
            $this->assertTrue($code_filter_called);
            $this->assertArrayHasKey('atom-one-dark', $themes);
        } finally {
            remove_filter('easymde_code_themes', $code_themes_filter);
        }

        $post_id = self::factory()->post->create(
            array(
                'post_type' => 'post',
                'post_content' => '<p>Current HTML</p>',
            )
        );
        $revision_id = wp_insert_post(
            array(
                'post_parent' => $post_id,
                'post_type' => 'revision',
                'post_status' => 'inherit',
                'post_title' => 'Contract Revision',
                'post_content' => '<p>Revision HTML</p>',
            )
        );
        update_metadata('post', $revision_id, PostDocument::META_ENABLED, '1');
        update_metadata('post', $revision_id, PostDocument::META_MARKDOWN, '# Revision');
        update_post_meta($post_id, PostDocument::META_ENABLED, '1');
        update_post_meta($post_id, PostDocument::META_MARKDOWN, '# Current');

        $restore_failure = null;
        $restore_failure_listener = static function ($failed_post_id, $failed_revision_id, $exception) use (&$restore_failure) {
            $restore_failure = array($failed_post_id, $failed_revision_id, $exception);
        };
        $fail_post_content_update = static function ($query) use ($wpdb) {
            if (false !== strpos($query, 'UPDATE `' . $wpdb->posts . '`') && false !== strpos($query, '`post_content`')) {
                return false;
            }

            return $query;
        };

        add_action('easymde_revision_restore_failed', $restore_failure_listener, 10, 3);
        add_filter('query', $fail_post_content_update);
        try {
            $manager = new RevisionManager(
                new PostDocument(),
                new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy())
            );
            $manager->restore_revision_meta($post_id, $revision_id);
        } finally {
            remove_filter('query', $fail_post_content_update);
            remove_action('easymde_revision_restore_failed', $restore_failure_listener, 10);
        }

        $this->assertIsArray($restore_failure);
        $this->assertSame($post_id, $restore_failure[0]);
        $this->assertSame($revision_id, $restore_failure[1]);
        $this->assertInstanceOf(\RuntimeException::class, $restore_failure[2]);
    }

    public function test_rest_routes_are_frozen_under_easymde_v1_with_non_permissive_permissions()
    {
        global $wp_rest_server;

        $previous_server = $wp_rest_server;
        $wp_rest_server = new WP_REST_Server();
        do_action('rest_api_init');

        try {
            $namespaces = $wp_rest_server->get_namespaces();
            $this->assertContains('easymde/v1', $namespaces);

            $easymde_namespaces = array_values(
                array_filter(
                    $namespaces,
                    static function ($namespace) {
                        return 0 === strpos(strtolower((string) $namespace), 'easymde');
                    }
                )
            );
            $this->assertSame(array('easymde/v1'), $easymde_namespaces);

            $routes = $wp_rest_server->get_routes();
            $actual_routes = array();
            foreach ($routes as $route => $handlers) {
                if (0 !== strpos($route, '/easymde/')) {
                    continue;
                }
                if ('/easymde/v1' === $route) {
                    continue;
                }

                $actual_routes[] = $route;
                $this->assertNotEmpty($handlers, $route);

                foreach ($handlers as $handler) {
                    $this->assertArrayHasKey('permission_callback', $handler, $route);
                    $this->assertNotSame('__return_true', $handler['permission_callback'], $route);
                    $this->assertTrue(is_callable($handler['permission_callback']), $route);
                }
            }

            sort($actual_routes);

            $expected_routes = array(
                '/easymde/v1/custom-css',
                '/easymde/v1/custom-css/(?P<id>[a-z0-9_-]+)',
                '/easymde/v1/custom-css/preview',
                '/easymde/v1/image-hosting/import',
                '/easymde/v1/image-hosting/secret',
                '/easymde/v1/image-hosting/upload',
                '/easymde/v1/image-hosting/verification',
                '/easymde/v1/media',
                '/easymde/v1/posts/(?P<post_id>\d+)/revisions',
                '/easymde/v1/posts/(?P<post_id>\d+)/revisions/(?P<revision_id>\d+)',
                '/easymde/v1/preview',
                '/easymde/v1/settings',
                '/easymde/v1/theme-options',
            );

            $this->assertSame($expected_routes, $actual_routes);
            $this->assertCount(2, $routes['/easymde/v1/settings']);
        } finally {
            $wp_rest_server = $previous_server;
        }
    }

    public function test_public_script_handles_are_frozen_across_manifests_and_php_asset_loaders()
    {
        $expected_manifests = array(
            'assets/build/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/admin-editor.tsx',
                'handle' => 'easymde-admin-editor-toolbar',
            ),
            'assets/build/admin-editor-loader/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/admin-editor-loader.ts',
                'handle' => 'easymde-admin-editor-toolbar',
            ),
            'assets/build/settings-center/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/settings-center.tsx',
                'handle' => 'easymde-admin-settings-center',
            ),
            'assets/build/media-picker/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/media-picker-bridge.ts',
                'handle' => 'easymde-media-picker-bridge',
            ),
            'assets/build/editor-block-index-worker/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/editor-block-index-worker.ts',
                'handle' => 'easymde-editor-block-index-worker',
            ),
            'assets/build/frontend-enhancements/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/frontend-enhancements.ts',
                'handle' => 'easymde-enhancements',
            ),
            'assets/build/frontend-bootstrap/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/frontend-bootstrap.ts',
                'handle' => 'easymde-frontend',
            ),
            'assets/build/frontend-mermaid/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/frontend-mermaid-runtime.ts',
                'handle' => 'easymde-mermaid',
            ),
            'assets/build/code-copy/wordpress-manifest.json' => array(
                'entry' => 'frontend/src/entrypoints/frontend-code-copy.ts',
                'handle' => 'easymde-code-copy',
            ),
        );

        foreach ($expected_manifests as $manifest_relative_path => $expected) {
            $manifest_path = Asset::path($manifest_relative_path);
            $this->assertFileExists($manifest_path);

            $decoded = json_decode((string) file_get_contents($manifest_path), true);
            $this->assertIsArray($decoded, $manifest_relative_path);
            $this->assertArrayHasKey('entries', $decoded, $manifest_relative_path);
            $this->assertArrayHasKey($expected['entry'], $decoded['entries'], $manifest_relative_path);
            $this->assertSame(
                $expected['handle'],
                $decoded['entries'][$expected['entry']]['handle'],
                $manifest_relative_path
            );
        }

        $post_document = new PostDocument();
        $post_mode_controller = new PostModeController($post_document);
        $theme_repository = new ThemeStateRepository(
            new ArticleThemeRegistry(),
            new CodeThemeRegistry(),
            new CustomCssPolicy()
        );
        $toolbar_registry = new ToolbarRegistry();
        $settings_repository = new SettingsCenterRepository(new Options(), $toolbar_registry);
        $frontend_assets = new FrontendAssets($post_document, $theme_repository, null, $settings_repository);
        $admin_assets = new AdminAssets(
            $post_mode_controller,
            $frontend_assets,
            $theme_repository,
            $toolbar_registry,
            $settings_repository
        );
        $settings_page = new SettingsPage($settings_repository);
        $media_picker_page = new MediaPickerPage($post_mode_controller, $post_document);

        $this->assertSame(
            'easymde-admin-editor-toolbar',
            $this->invoke_private_method($admin_assets, 'get_react_editor_asset')['handle']
        );
        $this->assertSame(
            'easymde-admin-editor-toolbar',
            $this->invoke_private_method($admin_assets, 'get_react_editor_loader_asset')['handle']
        );
        $this->assertSame(
            'easymde-admin-settings-center',
            $this->invoke_private_method($settings_page, 'get_settings_center_asset')['handle']
        );
        $this->assertSame(
            'easymde-media-picker-bridge',
            $this->invoke_private_method($media_picker_page, 'get_bridge_asset')['handle']
        );
        $this->assertSame(
            'easymde-code-copy',
            $this->invoke_private_method($frontend_assets, 'get_code_copy_asset')['handle']
        );
        $this->assertNotSame('', $frontend_assets->get_editor_block_index_worker_url());
    }

    private function invoke_private_method($instance, $method_name)
    {
        $method = new ReflectionMethod($instance, $method_name);
        if (PHP_VERSION_ID < 80100) {
            $method->setAccessible(true);
        }

        return $method->invoke($instance);
    }
}

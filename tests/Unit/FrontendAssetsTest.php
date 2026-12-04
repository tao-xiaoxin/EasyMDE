<?php

use EasyMDE\Content\MarkdownFeatureDetector;
use EasyMDE\Content\PostDocument;
use EasyMDE\Frontend\FrontendAssets;
use EasyMDE\Support\Asset;
use EasyMDE\Support\FrontendAssetContract;
use EasyMDE\Support\Options;
use EasyMDE\Support\SettingsCenterRepository;
use EasyMDE\Support\ToolbarRegistry;
use EasyMDE\Theme\ArticleThemeRegistry;
use EasyMDE\Theme\CodeThemeRegistry;
use EasyMDE\Theme\CustomCssPolicy;
use EasyMDE\Theme\ThemeStateRepository;

final class FrontendAssetsTest extends WP_UnitTestCase
{
    public function tear_down()
    {
        foreach (array(
            'easymde-content',
            'easymde-article-theme',
            'easymde-code-frame',
            'easymde-code-copy',
            'easymde-highlight-theme',
            'easymde-math',
            'easymde-katex',
            'easymde-toc',
        ) as $handle) {
            wp_dequeue_style($handle);
            wp_deregister_style($handle);
        }

        foreach (array(
            'easymde-enhancements',
            'easymde-code-copy',
            'easymde-highlight',
            'easymde-katex',
            'easymde-mermaid',
            'easymde-frontend',
        ) as $handle) {
            wp_dequeue_script($handle);
            wp_deregister_script($handle);
        }

        parent::tear_down();
    }

    public function test_disabled_frontend_theme_linkage_uses_neutral_public_assets_without_changing_editor_preview_assets()
    {
        $post_id = self::factory()->post->create(array('post_type' => 'post'));
        update_post_meta($post_id, PostDocument::META_MARKDOWN_THEME, 'qingbi-liujin');
        update_post_meta($post_id, PostDocument::META_CODE_THEME, 'github-dark');

        $settings = new SettingsCenterRepository(new Options(), new ToolbarRegistry());
        $draft = $settings->get_settings();
        $draft['general']['applyEditorThemeToFrontend'] = false;
        $this->assertIsArray($settings->update_settings($draft));

        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $settings
        );

        $assets->enqueue_render_assets($post_id, "```php\necho 'public';\n```");

        $this->assertStringEndsWith(
            'assets/themes/article/default.css',
            wp_styles()->registered['easymde-article-theme']->src
        );
        $this->assertStringEndsWith(
            'assets/vendor/highlight/styles/atom-one-dark.min.css',
            wp_styles()->registered['easymde-highlight-theme']->src
        );

        wp_dequeue_style('easymde-article-theme');
        wp_deregister_style('easymde-article-theme');
        $assets->enqueue_editor_base_assets($post_id);

        $this->assertStringEndsWith(
            'assets/themes/article/qingbi-liujin.css',
            wp_styles()->registered['easymde-article-theme']->src
        );
    }

    public function test_public_asset_loading_fails_when_the_theme_setting_owner_is_not_injected()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy())
        );

        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('frontend-theme-settings-unavailable');

        $assets->enqueue_render_assets(0, 'Public content');
    }

    public function test_feature_detection_fails_when_the_code_copy_setting_owner_is_not_injected()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy())
        );

        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('frontend-code-copy-settings-unavailable');

        $assets->get_feature_config('Public content');
    }

    public function test_typora_derived_themes_enqueue_registered_article_stylesheet()
    {
        $themes = array(
            'qingbi-liujin' => 'assets/themes/article/qingbi-liujin.css',
            'qinghe-zhusha' => 'assets/themes/article/qinghe-zhusha.css',
        );

        foreach ($themes as $theme_id => $asset_path) {
            $post_id = self::factory()->post->create(array('post_type' => 'post'));
            update_post_meta($post_id, PostDocument::META_MARKDOWN_THEME, $theme_id);

            wp_dequeue_style('easymde-article-theme');
            wp_deregister_style('easymde-article-theme');

            $assets = new FrontendAssets(
                new PostDocument(),
                new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
                null,
                $this->settings_center_repository()
            );
            $assets->enqueue_render_assets($post_id, '');

            $registered = wp_styles()->registered;

            $this->assertArrayHasKey('easymde-article-theme', $registered);
            $this->assertStringEndsWith($asset_path, $registered['easymde-article-theme']->src);
            $this->assertTrue(wp_style_is('easymde-article-theme', 'enqueued'));
        }
    }

    public function test_removed_builtin_theme_falls_back_to_default_article_stylesheet_on_frontend()
    {
        $post_id = self::factory()->post->create(array('post_type' => 'post'));
        update_post_meta($post_id, PostDocument::META_MARKDOWN_THEME, 'md2html-normal');

        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $this->settings_center_repository()
        );
        $assets->enqueue_render_assets($post_id, '# Legacy theme fallback');

        $registered = wp_styles()->registered;

        $this->assertArrayHasKey('easymde-article-theme', $registered);
        $this->assertStringEndsWith('assets/themes/article/default.css', $registered['easymde-article-theme']->src);
        $this->assertStringNotContainsString('md2html-normal.css', $registered['easymde-article-theme']->src);
        $this->assertTrue(wp_style_is('easymde-article-theme', 'enqueued'));
    }

    public function test_indented_code_blocks_request_code_assets()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $this->settings_center_repository()
        );

        $features = $assets->get_feature_config("Paragraph\n\n    echo 'hello';\n");

        $this->assertTrue($features['codeBlocks']);
        $this->assertTrue($features['syntaxHighlight']);
    }

    public function test_code_copy_is_unavailable_without_commonmark_while_stored_content_assets_remain_available()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            new MarkdownFeatureDetector(static function () {
                return false;
            }),
            $this->settings_center_repository()
        );

        $features = $assets->get_feature_config("```php\necho 'hello';\n```");

        $this->assertTrue($features['codeBlocks']);
        $this->assertTrue($features['syntaxHighlight']);
        $this->assertFalse($features['codeCopy']);
    }

    public function test_optional_code_copy_asset_errors_are_classified_without_hiding_core_asset_errors()
    {
        $asset_unreadable_error = new RuntimeException('frontend-asset-unreadable');
        $asset_version_error = new RuntimeException('frontend-asset-version-invalid');
        $code_copy_error = new RuntimeException('frontend-code-copy-build-missing');
        $enhancement_error = new RuntimeException('frontend-enhancement-frontend-enhancements-build-missing');
        $unknown_error = new RuntimeException('unexpected-asset-failure');

        $this->assertTrue(FrontendAssetContract::is_error($asset_unreadable_error));
        $this->assertFalse(FrontendAssetContract::is_code_copy_error($asset_unreadable_error));
        $this->assertSame('frontend-asset-unreadable', FrontendAssetContract::error_code($asset_unreadable_error));
        $this->assertTrue(FrontendAssetContract::is_error($asset_version_error));
        $this->assertFalse(FrontendAssetContract::is_code_copy_error($asset_version_error));
        $this->assertSame('frontend-asset-version-invalid', FrontendAssetContract::error_code($asset_version_error));
        $this->assertTrue(FrontendAssetContract::is_error($code_copy_error));
        $this->assertTrue(FrontendAssetContract::is_code_copy_error($code_copy_error));
        $this->assertTrue(FrontendAssetContract::is_error($enhancement_error));
        $this->assertFalse(FrontendAssetContract::is_code_copy_error($enhancement_error));
        $this->assertFalse(FrontendAssetContract::is_error($unknown_error));
    }

    public function test_code_frame_assets_follow_regular_code_features_not_legacy_meta()
    {
        $repository = new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy());
        $assets = new FrontendAssets(new PostDocument(), $repository, null, $this->settings_center_repository());

        foreach (array('0', '1') as $legacy_value) {
            $post_id = self::factory()->post->create(array('post_type' => 'post'));
            update_post_meta($post_id, '_easymde_code_mac_style', $legacy_value);

            $assets->enqueue_render_assets($post_id, "```php\necho 'frame';\n```");

            $this->assertTrue(wp_style_is('easymde-code-frame', 'enqueued'));
            $this->assertTrue(wp_style_is('easymde-highlight-theme', 'enqueued'));
            $this->assertSame($legacy_value, get_post_meta($post_id, '_easymde_code_mac_style', true));

            wp_dequeue_style('easymde-code-frame');
            wp_dequeue_style('easymde-highlight-theme');
        }
    }

    public function test_plain_and_mermaid_only_content_do_not_enqueue_code_frame_assets()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $this->settings_center_repository()
        );

        $assets->enqueue_render_assets(0, 'Plain paragraph');
        $this->assertFalse(wp_style_is('easymde-code-frame', 'enqueued'));
        $this->assertFalse(wp_style_is('easymde-highlight-theme', 'enqueued'));

        $assets->enqueue_render_assets(0, "```mermaid\ngraph TD; A-->B;\n```");
        $this->assertFalse(wp_style_is('easymde-code-frame', 'enqueued'));
        $this->assertFalse(wp_style_is('easymde-highlight-theme', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-mermaid', 'enqueued'));
    }

    public function test_code_copy_assets_are_only_enqueued_for_regular_frontend_code_blocks()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $this->settings_center_repository()
        );

        $assets->enqueue_render_assets(0, 'Plain paragraph');
        $this->assertFalse(wp_style_is('easymde-code-copy', 'enqueued'));
        $this->assertFalse(wp_script_is('easymde-code-copy', 'enqueued'));

        $assets->enqueue_render_assets(0, "```mermaid\ngraph TD; A-->B;\n```");
        $this->assertFalse(wp_style_is('easymde-code-copy', 'enqueued'));
        $this->assertFalse(wp_script_is('easymde-code-copy', 'enqueued'));

        $assets->enqueue_render_assets(0, "```php\necho 'copy';\n```");
        $this->assertTrue(wp_style_is('easymde-code-copy', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-code-copy', 'enqueued'));
        $this->assertSame(
            array('easymde-content'),
            wp_styles()->registered['easymde-code-copy']->deps
        );
        $this->assertSame(array(), wp_scripts()->registered['easymde-code-copy']->deps);
        $this->assertMatchesRegularExpression(
            '#/assets/build/code-copy/assets/frontend-code-copy-[A-Za-z0-9_-]+\.js$#',
            wp_scripts()->registered['easymde-code-copy']->src
        );
        $this->assertMatchesRegularExpression(
            '/^[a-f0-9]{16}$/',
            (string) wp_scripts()->registered['easymde-code-copy']->ver
        );
    }

    public function test_disabled_published_code_copy_keeps_code_rendering_without_loading_copy_assets()
    {
        $settings = $this->settings_center_repository();
        $draft = $settings->get_settings();
        $draft['general']['showPublishedCodeCopyButton'] = false;
        $this->assertIsArray($settings->update_settings($draft));

        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $settings
        );

        $features = $assets->enqueue_render_assets(0, "```php\necho 'render-only';\n```");

        $this->assertTrue($features['codeBlocks']);
        $this->assertTrue($features['syntaxHighlight']);
        $this->assertFalse($features['codeCopy']);
        $this->assertTrue(wp_style_is('easymde-code-frame', 'enqueued'));
        $this->assertTrue(wp_style_is('easymde-highlight-theme', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-highlight', 'enqueued'));
        $this->assertFalse(wp_style_is('easymde-code-copy', 'enqueued'));
        $this->assertFalse(wp_script_is('easymde-code-copy', 'enqueued'));
    }

    public function test_disabled_published_code_copy_is_not_a_frontend_bootstrap_dependency()
    {
        $post_id = self::factory()->post->create(array(
            'post_type' => 'post',
            'post_status' => 'publish',
        ));
        update_post_meta($post_id, PostDocument::META_ENABLED, '1');
        update_post_meta($post_id, PostDocument::META_MARKDOWN, "```php\necho 'render-only';\n```");

        $settings = $this->settings_center_repository();
        $draft = $settings->get_settings();
        $draft['general']['showPublishedCodeCopyButton'] = false;
        $this->assertIsArray($settings->update_settings($draft));

        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $settings
        );

        $this->go_to(get_permalink($post_id));
        $assets->enqueue_frontend_assets();

        $this->assertTrue(wp_script_is('easymde-frontend', 'enqueued'));
        $this->assertSame(
            array('easymde-enhancements'),
            wp_scripts()->registered['easymde-frontend']->deps
        );
        $this->assertFalse(wp_style_is('easymde-code-copy', 'enqueued'));
        $this->assertFalse(wp_script_is('easymde-code-copy', 'enqueued'));
    }

    public function test_code_copy_asset_loading_fails_when_the_production_manifest_is_missing()
    {
        $build_dir = $this->create_code_copy_build_directory();

        try {
            $this->expectException(RuntimeException::class);
            $this->expectExceptionMessage('frontend-code-copy-manifest-invalid');

            $this->invoke_code_copy_asset_loader($build_dir);
        } finally {
            rmdir($build_dir);
        }
    }

    public function test_code_copy_asset_loading_rejects_a_tampered_production_script()
    {
        $build_dir = $this->create_code_copy_build_directory();
        $script = 'assets/frontend-code-copy-test.js';
        $metadata = 'assets/frontend-code-copy-test.asset.php';
        wp_mkdir_p($build_dir . '/assets');

        $manifest = array(
            'schemaVersion' => 1,
            'entries' => array(
                'frontend/src/entrypoints/frontend-code-copy.ts' => array(
                    'handle' => 'easymde-code-copy',
                    'file' => $script,
                    'asset' => $metadata,
                    'dependencies' => array(),
                    'resources' => array(),
                ),
            ),
        );

        // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Writes isolated local test fixtures.
        file_put_contents($build_dir . '/wordpress-manifest.json', wp_json_encode($manifest));
        // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Writes isolated local test fixtures.
        file_put_contents($build_dir . '/' . $script, 'console.log("tampered");');
        // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Writes isolated local test fixtures.
        file_put_contents(
            $build_dir . '/' . $metadata,
            "<?php\nreturn array( 'dependencies' => array(), 'version' => '0000000000000000' );\n"
        );

        try {
            $this->expectException(RuntimeException::class);
            $this->expectExceptionMessage('frontend-code-copy-build-integrity-invalid');

            $this->invoke_code_copy_asset_loader($build_dir);
        } finally {
            unlink($build_dir . '/' . $metadata);
            unlink($build_dir . '/' . $script);
            unlink($build_dir . '/wordpress-manifest.json');
            rmdir($build_dir . '/assets');
            rmdir($build_dir);
        }
    }

    public function test_frontend_enhancement_asset_loading_rejects_a_tampered_production_script()
    {
        $build_dir = $this->create_frontend_enhancement_build_directory();
        $script = 'assets/frontend-enhancements-test.js';
        $metadata = 'assets/frontend-enhancements-test.asset.php';
        wp_mkdir_p($build_dir . '/assets');

        $manifest = array(
            'schemaVersion' => 1,
            'entries' => array(
                'frontend/src/entrypoints/frontend-enhancements.ts' => array(
                    'handle' => 'easymde-enhancements',
                    'file' => $script,
                    'asset' => $metadata,
                    'dependencies' => array(),
                    'resources' => array(),
                ),
            ),
        );

        // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Writes isolated local test fixtures.
        file_put_contents($build_dir . '/wordpress-manifest.json', wp_json_encode($manifest));
        // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Writes isolated local test fixtures.
        file_put_contents($build_dir . '/' . $script, 'console.log("tampered");');
        // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- Writes isolated local test fixtures.
        file_put_contents(
            $build_dir . '/' . $metadata,
            "<?php\nreturn array( 'dependencies' => array(), 'version' => '0000000000000000' );\n"
        );

        try {
            $this->expectException(RuntimeException::class);
            $this->expectExceptionMessage('frontend-enhancement-frontend-enhancements-build-integrity-invalid');

            $this->invoke_frontend_enhancement_asset_loader(
                $build_dir,
                'frontend/src/entrypoints/frontend-enhancements.ts',
                'easymde-enhancements'
            );
        } finally {
            unlink($build_dir . '/' . $metadata);
            unlink($build_dir . '/' . $script);
            unlink($build_dir . '/wordpress-manifest.json');
            rmdir($build_dir . '/assets');
            rmdir($build_dir);
        }
    }

    public function test_editor_base_assets_do_not_enqueue_optional_preview_runtimes()
    {
        $post_id = self::factory()->post->create(array('post_type' => 'post'));
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $this->settings_center_repository()
        );

        $assets->enqueue_editor_base_assets($post_id);

        $this->assertTrue(wp_style_is('easymde-content', 'enqueued'));
        $this->assertTrue(wp_style_is('easymde-article-theme', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-enhancements', 'enqueued'));
        $this->assertFalse(wp_script_is('easymde-highlight', 'enqueued'));
        $this->assertFalse(wp_script_is('easymde-katex', 'enqueued'));
        $this->assertFalse(wp_script_is('easymde-mermaid', 'enqueued'));
        $this->assertFalse(wp_script_is('easymde-code-copy', 'enqueued'));
        $this->assertSame(array(), wp_scripts()->registered['easymde-enhancements']->deps);
    }

    public function test_editor_preview_build_asset_urls_use_their_manifest_versions()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy())
        );
        $post_id = self::factory()->post->create(array('post_type' => 'post'));
        $assets->enqueue_editor_base_assets($post_id);
        $preview_assets = $assets->get_editor_preview_assets();
        $registered_enhancements = wp_scripts()->registered['easymde-enhancements'];
        $registered_enhancements_url = add_query_arg(
            'ver',
            $registered_enhancements->ver,
            $registered_enhancements->src
        );

        $this->assertSame($registered_enhancements_url, $preview_assets['mathRendererUrl']);
        $this->assertSame($registered_enhancements_url, $preview_assets['mermaidRendererUrl']);

        $enhancements_manifest = json_decode(
            file_get_contents(Asset::path('assets/build/frontend-enhancements/wordpress-manifest.json')),
            true
        );
        $enhancements_entry = $enhancements_manifest['entries']['frontend/src/entrypoints/frontend-enhancements.ts'];
        $enhancements_metadata = require Asset::path(
            'assets/build/frontend-enhancements/' . $enhancements_entry['asset']
        );

        $mermaid_manifest = json_decode(
            file_get_contents(Asset::path('assets/build/frontend-mermaid/wordpress-manifest.json')),
            true
        );
        $mermaid_entry = $mermaid_manifest['entries']['frontend/src/entrypoints/frontend-mermaid-runtime.ts'];
        $mermaid_metadata = require Asset::path(
            'assets/build/frontend-mermaid/' . $mermaid_entry['asset']
        );

        $enhancement_query = array();
        wp_parse_str(
            (string) wp_parse_url($preview_assets['mathRendererUrl'], PHP_URL_QUERY),
            $enhancement_query
        );
        $this->assertSame(
            Asset::url('assets/build/frontend-enhancements/' . $enhancements_entry['file']),
            remove_query_arg('ver', $preview_assets['mathRendererUrl'])
        );
        $this->assertSame($enhancements_metadata['version'], $enhancement_query['ver']);

        $mermaid_query = array();
        wp_parse_str(
            (string) wp_parse_url($preview_assets['mermaidScriptUrl'], PHP_URL_QUERY),
            $mermaid_query
        );
        $this->assertSame(
            Asset::url('assets/build/frontend-mermaid/' . $mermaid_entry['file']),
            remove_query_arg('ver', $preview_assets['mermaidScriptUrl'])
        );
        $this->assertSame($mermaid_metadata['version'], $mermaid_query['ver']);

        $renderer_query = array();
        wp_parse_str(
            (string) wp_parse_url($preview_assets['mermaidRendererUrl'], PHP_URL_QUERY),
            $renderer_query
        );
        $this->assertSame($enhancements_metadata['version'], $renderer_query['ver']);
    }

    public function test_editor_block_index_worker_url_uses_the_ninth_manifest_entry_and_integrity_version()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy())
        );
        $manifest = json_decode(
            file_get_contents(Asset::path('assets/build/editor-block-index-worker/wordpress-manifest.json')),
            true
        );
        $entry = $manifest['entries']['frontend/src/entrypoints/editor-block-index-worker.ts'];
        $metadata = require Asset::path(
            'assets/build/editor-block-index-worker/' . $entry['asset']
        );

        $url = $assets->get_editor_block_index_worker_url();
        $query = array();
        wp_parse_str((string) wp_parse_url($url, PHP_URL_QUERY), $query);

        $this->assertSame(
            Asset::url('assets/build/editor-block-index-worker/' . $entry['file']),
            remove_query_arg('ver', $url)
        );
        $this->assertSame($metadata['version'], $query['ver']);
        $this->assertSame('easymde-editor-block-index-worker', $entry['handle']);
        $this->assertSame(array(), $entry['dependencies']);
        $this->assertSame(array(), $entry['resources']);
    }

    public function test_combined_render_assets_are_local_and_enqueued_once()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $this->settings_center_repository()
        );
        $markdown = "```php\necho 'hello';\n```\n\nInline \$a+b\$.\n\n```mermaid\ngraph TD; A-->B;\n```";

        $assets->enqueue_render_assets(0, $markdown);
        $assets->enqueue_render_assets(0, $markdown);

        $code_copy_manifest = json_decode(
            file_get_contents(Asset::path('assets/build/code-copy/wordpress-manifest.json')),
            true
        );
        $code_copy_entry = $code_copy_manifest['entries']['frontend/src/entrypoints/frontend-code-copy.ts'];
        $enhancements_manifest = json_decode(
            file_get_contents(Asset::path('assets/build/frontend-enhancements/wordpress-manifest.json')),
            true
        );
        $enhancements_entry = $enhancements_manifest['entries']['frontend/src/entrypoints/frontend-enhancements.ts'];
        $mermaid_manifest = json_decode(
            file_get_contents(Asset::path('assets/build/frontend-mermaid/wordpress-manifest.json')),
            true
        );
        $mermaid_entry = $mermaid_manifest['entries']['frontend/src/entrypoints/frontend-mermaid-runtime.ts'];

        $expected_scripts = array(
            'easymde-highlight' => 'assets/vendor/highlight/highlight.min.js',
            'easymde-katex' => 'assets/vendor/katex/katex.min.js',
            'easymde-mermaid' => 'assets/build/frontend-mermaid/' . $mermaid_entry['file'],
            'easymde-enhancements' => 'assets/build/frontend-enhancements/' . $enhancements_entry['file'],
            'easymde-code-copy' => 'assets/build/code-copy/' . $code_copy_entry['file'],
        );
        $expected_styles = array(
            'easymde-code-frame' => 'assets/css/frontend/code-frame.css',
            'easymde-highlight-theme' => 'assets/vendor/highlight/styles/atom-one-dark.min.css',
            'easymde-code-copy' => 'assets/css/frontend/code-copy.css',
            'easymde-math' => 'assets/css/frontend/math.css',
            'easymde-katex' => 'assets/vendor/katex/katex.min.css',
        );

        foreach ($expected_scripts as $handle => $path) {
            $this->assertTrue(wp_script_is($handle, 'enqueued'));
            $this->assertSame(Asset::url($path), wp_scripts()->registered[$handle]->src);
            $this->assertSame(1, count(array_keys(wp_scripts()->queue, $handle, true)));
        }

        foreach ($expected_styles as $handle => $path) {
            $this->assertTrue(wp_style_is($handle, 'enqueued'));
            $this->assertSame(Asset::url($path), wp_styles()->registered[$handle]->src);
            $this->assertSame(1, count(array_keys(wp_styles()->queue, $handle, true)));
        }
    }

    public function test_public_frontend_assets_never_enqueue_admin_react_handles_or_wp_element()
    {
        $forbidden_admin_script_handles = array(
            'easymde-admin-editor-toolbar',
            'easymde-admin-settings-center',
            'easymde-media-picker-bridge',
            'easymde-editor-block-index-worker',
        );
        $forbidden_admin_style_handles = array(
            'easymde-admin',
            'easymde-admin-toolbar',
            'easymde-admin-popover',
            'easymde-admin-message-alert',
            'easymde-admin-menu',
            'easymde-admin-settings-center',
        );
        $forbidden_wp_react_handles = array(
            'wp-element',
            'react',
            'react-dom',
            'wp-api-fetch',
            'wp-hooks',
            'wp-i18n',
        );

        foreach ($forbidden_admin_script_handles as $handle) {
            wp_dequeue_script($handle);
            wp_deregister_script($handle);
        }
        foreach ($forbidden_admin_style_handles as $handle) {
            wp_dequeue_style($handle);
            wp_deregister_style($handle);
        }
        foreach ($forbidden_wp_react_handles as $handle) {
            wp_dequeue_script($handle);
        }

        $post_id = self::factory()->post->create(
            array(
                'post_type' => 'post',
                'post_status' => 'publish',
            )
        );
        update_post_meta($post_id, PostDocument::META_ENABLED, '1');
        update_post_meta(
            $post_id,
            PostDocument::META_MARKDOWN,
            "[TOC]\n\n# Public Post\n\n```php\necho 'public';\n```\n\nInline \$a+b\$.\n\n```mermaid\ngraph TD; A-->B;\n```"
        );

        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $this->settings_center_repository()
        );

        $this->go_to(get_permalink($post_id));
        $assets->enqueue_frontend_assets();

        $this->assertTrue(wp_script_is('easymde-frontend', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-enhancements', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-code-copy', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-highlight', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-katex', 'enqueued'));
        $this->assertTrue(wp_script_is('easymde-mermaid', 'enqueued'));

        foreach ($forbidden_admin_script_handles as $handle) {
            $this->assertFalse(wp_script_is($handle, 'registered'), $handle);
            $this->assertFalse(wp_script_is($handle, 'enqueued'), $handle);
        }

        foreach ($forbidden_admin_style_handles as $handle) {
            $this->assertFalse(wp_style_is($handle, 'registered'), $handle);
            $this->assertFalse(wp_style_is($handle, 'enqueued'), $handle);
        }

        foreach ($forbidden_wp_react_handles as $handle) {
            $this->assertFalse(wp_script_is($handle, 'enqueued'), $handle);
        }

        $forbidden_dependency_set = array_merge(
            $forbidden_admin_script_handles,
            $forbidden_wp_react_handles,
            array('jquery', 'jquery-core', 'jquery-migrate')
        );
        $scripts = wp_scripts();
        $queue = array_values(
            array_filter(
                (array) $scripts->queue,
                static function ($handle) {
                    return 0 === strpos((string) $handle, 'easymde-');
                }
            )
        );
        $visited = array();

        while (! empty($queue)) {
            $current = array_shift($queue);
            if (isset($visited[$current])) {
                continue;
            }
            $visited[$current] = true;

            $this->assertNotContains(
                $current,
                $forbidden_dependency_set,
                sprintf('Public frontend script graph must never depend on "%s".', $current)
            );

            if (isset($scripts->registered[$current]) && is_array($scripts->registered[$current]->deps)) {
                foreach ($scripts->registered[$current]->deps as $dep) {
                    $queue[] = (string) $dep;
                }
            }
        }
    }

    public function test_feature_manifest_distinguishes_plain_code_math_and_mermaid()
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy()),
            null,
            $this->settings_center_repository()
        );

        $plain = $assets->get_feature_config('Plain paragraph');
        $code = $assets->get_feature_config("```php\necho 'hello';\n```");
        $math = $assets->get_feature_config('Inline $a+b$ value');
        $mermaid = $assets->get_feature_config("```mermaid\ngraph TD; A-->B;\n```");
        $tilde_mermaid = $assets->get_feature_config("~~~ mermaid\ngraph TD; A-->B;\n~~~");
        $indented_mermaid_example = $assets->get_feature_config("    ```mermaid\n    graph TD; A-->B;\n    ```");
        $tab_indented_mermaid_example = $assets->get_feature_config("\t```mermaid\n\tgraph TD; A-->B;\n\t```");
        $blockquote_mermaid = $assets->get_feature_config("> ```mermaid\n> graph TD; A-->B;\n> ```");
        $mermaid_with_indented_content = $assets->get_feature_config("```mermaid\ngraph TD\n    A-->B\n```");
        $five_space_indented_code = $assets->get_feature_config("     echo 'copy';");
        $blockquote_indented_code = $assets->get_feature_config(">     echo 'copy';");

        $this->assertFalse($plain['syntaxHighlight']);
        $this->assertFalse($plain['math']);
        $this->assertFalse($plain['mermaid']);
        $this->assertTrue($code['codeBlocks']);
        $this->assertTrue($code['syntaxHighlight']);
        $this->assertTrue($math['math']);
        $this->assertTrue($mermaid['codeBlocks']);
        $this->assertTrue($mermaid['mermaid']);
        $this->assertFalse($mermaid['syntaxHighlight']);
        $this->assertTrue($tilde_mermaid['codeBlocks']);
        $this->assertTrue($tilde_mermaid['mermaid']);
        $this->assertFalse($tilde_mermaid['syntaxHighlight']);
        $this->assertTrue($indented_mermaid_example['codeBlocks']);
        $this->assertTrue($indented_mermaid_example['syntaxHighlight']);
        $this->assertFalse($indented_mermaid_example['mermaid']);
        $this->assertTrue($tab_indented_mermaid_example['codeBlocks']);
        $this->assertTrue($tab_indented_mermaid_example['syntaxHighlight']);
        $this->assertFalse($tab_indented_mermaid_example['mermaid']);
        $this->assertTrue($blockquote_mermaid['codeBlocks']);
        $this->assertTrue($blockquote_mermaid['mermaid']);
        $this->assertFalse($blockquote_mermaid['syntaxHighlight']);
        $this->assertTrue($mermaid_with_indented_content['syntaxHighlight']);
        $this->assertFalse($mermaid_with_indented_content['codeCopy']);
        $this->assertFalse($five_space_indented_code['syntaxHighlight']);
        $this->assertTrue($five_space_indented_code['codeCopy']);
        $this->assertFalse($blockquote_indented_code['syntaxHighlight']);
        $this->assertTrue($blockquote_indented_code['codeCopy']);
    }

    public function test_feature_manifest_ignores_math_delimiters_inside_code()
    {
        $detector = new MarkdownFeatureDetector();

        $code_only = $detector->detect(<<<'MD'
```bash
printf '$x$'
```
MD);
        $mixed = $detector->detect(<<<'MD'
```bash
printf '$x$'
```

Real $y$
MD);
        $tilde_code_only = $detector->detect(<<<'MD'
~~~bash
printf '$x$'
~~~
MD);
        $tilde_mixed = $detector->detect(<<<'MD'
~~~bash
printf '$x$'
~~~

Real $y$
MD);

        $this->assertFalse($code_only['math']);
        $this->assertTrue($mixed['math']);
        $this->assertFalse($tilde_code_only['math']);
        $this->assertTrue($tilde_mixed['math']);
    }

    private function create_code_copy_build_directory()
    {
        $temporary_file = wp_tempnam('easymde-code-copy-build');
        unlink($temporary_file);
        mkdir($temporary_file);

        return $temporary_file;
    }

    private function settings_center_repository()
    {
        return new SettingsCenterRepository(new Options(), new ToolbarRegistry());
    }

    private function create_frontend_enhancement_build_directory()
    {
        $temporary_file = wp_tempnam('easymde-frontend-enhancement-build');
        $this->assertNotEmpty($temporary_file);
        unlink($temporary_file);
        $this->assertTrue(mkdir($temporary_file));

        return $temporary_file;
    }

    private function invoke_code_copy_asset_loader($build_dir)
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy())
        );
        $method = new ReflectionMethod(FrontendAssets::class, 'get_code_copy_asset');
        $method->setAccessible(true);

        return $method->invoke($assets, $build_dir);
    }

    private function invoke_frontend_enhancement_asset_loader($build_dir, $entry_key, $expected_handle)
    {
        $assets = new FrontendAssets(
            new PostDocument(),
            new ThemeStateRepository(new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy())
        );
        $method = new ReflectionMethod(FrontendAssets::class, 'get_frontend_enhancement_asset');
        $method->setAccessible(true);

        return $method->invoke(
            $assets,
            $entry_key,
            $build_dir,
            $expected_handle,
            true,
            'frontend-enhancements'
        );
    }
}

<?php

use EasyMDE\Admin\AdminAssets;
use EasyMDE\Admin\AdminColorScheme;
use EasyMDE\Admin\PostModeController;
use EasyMDE\Content\PostDocument;
use EasyMDE\Frontend\FrontendAssets;
use EasyMDE\Support\Options;
use EasyMDE\Support\SettingsCenterRepository;
use EasyMDE\Support\ToolbarRegistry;
use EasyMDE\Theme\ArticleThemeRegistry;
use EasyMDE\Theme\CodeThemeRegistry;
use EasyMDE\Theme\CustomCssPolicy;
use EasyMDE\Theme\ThemeStateRepository;

final class AdminColorSchemeTest extends WP_UnitTestCase {

	private $previous_schemes;

	public function set_up() {
		parent::set_up();
		global $_wp_admin_css_colors;
		$this->previous_schemes = $_wp_admin_css_colors;
	}

	public function tear_down() {
		global $_wp_admin_css_colors;
		$_wp_admin_css_colors = $this->previous_schemes;
		parent::tear_down();
	}

	public function test_fresh_and_unknown_schemes_keep_the_original_chrome_palette_and_print_nothing() {
		$this->assertSame( AdminColorScheme::FRESH_PALETTE, AdminColorScheme::get_palette( 'fresh' ) );
		$this->assertSame( AdminColorScheme::FRESH_PALETTE, AdminColorScheme::get_palette( 'easymde-missing-scheme' ) );
		$this->assertSame( '#2271b1', AdminColorScheme::FRESH_PALETTE['accent'] );
		$this->assertSame( '', AdminColorScheme::get_inline_css( 'fresh' ) );
		$this->assertSame( '', AdminColorScheme::get_inline_css( 'easymde-missing-scheme' ) );
	}

	public function test_every_builtin_scheme_meets_wcag_aa_for_button_badge_and_selected_text() {
		$white = array( 255, 255, 255 );
		foreach ( array_keys( AdminColorScheme::BUILTIN_ACCENTS ) as $scheme ) {
			$palette = AdminColorScheme::get_palette( $scheme );
			$accent  = AdminColorScheme::parse_hex( $palette['accent'] );
			$hover   = AdminColorScheme::parse_hex( $palette['accent-hover'] );
			$active  = AdminColorScheme::parse_hex( $palette['accent-active'] );
			$soft    = AdminColorScheme::parse_hex( $palette['accent-soft'] );
			$border  = AdminColorScheme::parse_hex( $palette['accent-border'] );

			foreach ( array( $accent, $hover, $active, $soft, $border ) as $rgb ) {
				$this->assertIsArray( $rgb, $scheme );
			}
			$this->assertGreaterThanOrEqual( 4.5, AdminColorScheme::contrast( $accent, $white ), $scheme . ' white text on accent' );
			$this->assertGreaterThanOrEqual( 4.5, AdminColorScheme::contrast( $hover, $white ), $scheme . ' white text on hover' );
			$this->assertGreaterThanOrEqual( 4.5, AdminColorScheme::contrast( $active, $white ), $scheme . ' white text on active' );
			$this->assertGreaterThanOrEqual( 4.5, AdminColorScheme::contrast( $hover, $soft ), $scheme . ' hover text on soft badge' );
			if ( 'fresh' !== $scheme ) {
				$this->assertGreaterThanOrEqual( 4.5, AdminColorScheme::contrast( $hover, $border ), $scheme . ' hover text on border badge' );
			}
			$this->assertGreaterThan( AdminColorScheme::contrast( $border, $white ), AdminColorScheme::contrast( $accent, $white ), $scheme . ' border is lighter than accent' );
			$this->assertSame( implode( ', ', $accent ), $palette['accent-rgb'], $scheme );
		}
	}

	public function test_all_nine_builtin_schemes_resolve_and_emit_expected_inline_tokens() {
		$this->assertCount( 9, AdminColorScheme::BUILTIN_ACCENTS );
		foreach ( AdminColorScheme::BUILTIN_ACCENTS as $scheme => $accent ) {
			$this->assertSame( $accent, AdminColorScheme::resolve_accent( $scheme ), $scheme );
			$palette = AdminColorScheme::get_palette( $scheme );
			if ( 'fresh' === $scheme ) {
				$this->assertSame( AdminColorScheme::FRESH_PALETTE, $palette );
				$this->assertSame( '', AdminColorScheme::get_inline_css( $scheme ) );
				continue;
			}

			$this->assertSame( AdminColorScheme::derive_palette( $accent ), $palette, $scheme );
			$expected = ':root{';
			foreach ( $palette as $name => $value ) {
				$expected .= '--easymde-admin-' . $name . ':' . $value . ';';
			}
			$expected .= '}';
			$this->assertSame( $expected, AdminColorScheme::get_inline_css( $scheme ), $scheme );
		}
	}

	public function test_invalid_hex_and_missing_swatches_fall_back_to_fresh() {
		$this->assertNull( AdminColorScheme::parse_hex( 'not-a-color' ) );
		$this->assertNull( AdminColorScheme::parse_hex( '#12345' ) );
		$this->assertSame( AdminColorScheme::FRESH_PALETTE, AdminColorScheme::derive_palette( 'not-a-color' ) );
		$this->assertSame( '#aabbcc', AdminColorScheme::parse_hex( '#abc' ) ? sprintf( '#%02x%02x%02x', ...AdminColorScheme::parse_hex( '#abc' ) ) : null );
	}

	public function test_low_contrast_scheme_accents_are_darkened_but_keep_their_hue() {
		$sunrise = AdminColorScheme::get_palette( 'sunrise' );
		$light   = AdminColorScheme::get_palette( 'light' );
		$coffee  = AdminColorScheme::get_palette( 'coffee' );

		$this->assertNotSame( '#dd823b', $sunrise['accent'] );
		$sunrise_rgb = AdminColorScheme::parse_hex( $sunrise['accent'] );
		$this->assertGreaterThan( $sunrise_rgb[1], $sunrise_rgb[0], 'sunrise stays orange' );
		$this->assertGreaterThan( $sunrise_rgb[2], $sunrise_rgb[1], 'sunrise stays orange' );
		$this->assertNotSame( '#0085ba', $light['accent'] );
		$this->assertSame( '#46403c', $coffee['accent'] );
		$this->assertSame( '#3858e9', AdminColorScheme::get_palette( 'modern' )['accent'] );
	}

	public function test_custom_registered_scheme_uses_its_most_chromatic_valid_swatch() {
		wp_admin_css_color(
			'easymde-test-gold',
			'EasyMDE Test Gold',
			'',
			array( '#222222', '#333', 'url(javascript:alert(1))', '#ffd700' )
		);

		$this->assertSame( '#ffd700', AdminColorScheme::resolve_accent( 'easymde-test-gold' ) );
		$palette = AdminColorScheme::get_palette( 'easymde-test-gold' );
		$this->assertSame( AdminColorScheme::derive_palette( '#ffd700' ), $palette );
		$this->assertSame( '#8a7400', $palette['accent'] );
		$this->assertGreaterThanOrEqual( 4.5, AdminColorScheme::contrast( AdminColorScheme::parse_hex( $palette['accent'] ), array( 255, 255, 255 ) ) );
		$css = AdminColorScheme::get_inline_css( 'easymde-test-gold' );
		$this->assertStringStartsWith( ':root{--easymde-admin-accent:#', $css );
		$this->assertStringNotContainsString( 'javascript', $css );
		$this->assertMatchesRegularExpression( '/^:root\{(--easymde-admin-[a-z-]+:[#0-9a-f, ]+;)+\}$/', $css );
	}

	public function test_custom_scheme_without_usable_swatches_falls_back_to_fresh() {
		wp_admin_css_color( 'easymde-test-empty', 'EasyMDE Test Empty', '', array( 'red', '' ) );

		$this->assertNull( AdminColorScheme::resolve_accent( 'easymde-test-empty' ) );
		$this->assertSame( AdminColorScheme::FRESH_PALETTE, AdminColorScheme::get_palette( 'easymde-test-empty' ) );
	}

	public function test_current_scheme_reads_the_user_option_without_writing() {
		$user_id = self::factory()->user->create( array( 'role' => 'editor' ) );
		wp_set_current_user( $user_id );
		$wp_default = get_user_option( 'admin_color' );
		$expected   = is_string( $wp_default ) && '' !== sanitize_key( $wp_default ) ? sanitize_key( $wp_default ) : 'fresh';
		$this->assertSame( $expected, AdminColorScheme::current_scheme(), 'unsaved users follow the WordPress default scheme' );

		$modern_option = static function () {
			return 'modern';
		};
		$empty_option  = static function () {
			return '';
		};
		add_filter( 'get_user_option_admin_color', $modern_option );
		try {
			$this->assertSame( 'modern', AdminColorScheme::current_scheme(), 'a modern WordPress default is followed' );
		} finally {
			remove_filter( 'get_user_option_admin_color', $modern_option );
		}
		add_filter( 'get_user_option_admin_color', $empty_option );
		try {
			$this->assertSame( 'fresh', AdminColorScheme::current_scheme(), 'an empty option falls back to fresh' );
			$this->assertSame( '', AdminColorScheme::get_inline_css() );
		} finally {
			remove_filter( 'get_user_option_admin_color', $empty_option );
		}

		update_user_meta( $user_id, 'admin_color', 'ocean' );
		$this->assertSame( 'ocean', AdminColorScheme::current_scheme() );
		$this->assertStringContainsString( '--easymde-admin-accent:#', AdminColorScheme::get_inline_css() );
	}

	public function test_editor_screen_attaches_scheme_tokens_to_the_toolbar_stylesheet() {
		$user_id = self::factory()->user->create( array( 'role' => 'administrator' ) );
		$post_id = self::factory()->post->create( array( 'post_author' => $user_id ) );
		update_user_meta( $user_id, 'admin_color', 'sunrise' );
		$previous_get    = $_GET;
		$previous_screen = array_key_exists( 'current_screen', $GLOBALS ) ? $GLOBALS['current_screen'] : null;
		$had_screen      = array_key_exists( 'current_screen', $GLOBALS );

		$post_document          = new PostDocument();
		$theme_state_repository = new ThemeStateRepository( new ArticleThemeRegistry(), new CodeThemeRegistry(), new CustomCssPolicy() );
		$toolbar_registry       = new ToolbarRegistry();
		$admin_assets           = new AdminAssets(
			new PostModeController( $post_document ),
			new FrontendAssets( $post_document, $theme_state_repository ),
			$theme_state_repository,
			$toolbar_registry,
			new SettingsCenterRepository( new Options(), $toolbar_registry )
		);

		try {
			wp_set_current_user( $user_id );
			$_GET               = array( 'post' => (string) $post_id );
			$GLOBALS['pagenow'] = 'post.php';
			set_current_screen( 'post' );
			wp_styles()->remove( 'easymde-admin-toolbar' );

			$admin_assets->enqueue_admin_assets( 'post.php' );
			$after  = wp_styles()->get_data( 'easymde-admin-toolbar', 'after' );
			$inline = is_array( $after ) ? implode( "\n", $after ) : (string) $after;

			$this->assertSame( AdminColorScheme::get_inline_css( 'sunrise' ), $inline );

			update_user_meta( $user_id, 'admin_color', 'fresh' );
			wp_styles()->remove( 'easymde-admin-toolbar' );
			$admin_assets->enqueue_admin_assets( 'post.php' );
			$this->assertFalse( wp_styles()->get_data( 'easymde-admin-toolbar', 'after' ), 'fresh must rely on stylesheet fallbacks' );

			wp_admin_css_color( 'easymde-test-gold', 'EasyMDE Test Gold', '', array( '#222222', '#333', '#ffd700' ) );
			update_user_meta( $user_id, 'admin_color', 'easymde-test-gold' );
			wp_styles()->remove( 'easymde-admin-toolbar' );
			$admin_assets->enqueue_admin_assets( 'post.php' );
			$after  = wp_styles()->get_data( 'easymde-admin-toolbar', 'after' );
			$inline = is_array( $after ) ? implode( "\n", $after ) : (string) $after;
			$this->assertSame( AdminColorScheme::get_inline_css( 'easymde-test-gold' ), $inline );
		} finally {
			$_GET = $previous_get;
			if ( $had_screen ) {
				$GLOBALS['current_screen'] = $previous_screen;
			} else {
				unset( $GLOBALS['current_screen'] );
			}
		}
	}
}

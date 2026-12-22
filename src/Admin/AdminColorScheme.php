<?php

namespace EasyMDE\Admin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Derives EasyMDE admin chrome accent tokens from the current user's
 * WordPress Admin Color Scheme. Read-only: never writes options or user meta.
 */
final class AdminColorScheme {
	const DEFAULT_SCHEME = 'fresh';

	/**
	 * Minimum contrast for white button text on the accent fill (WCAG AA).
	 */
	const MIN_TEXT_CONTRAST = 4.5;

	/**
	 * Core scheme accents. These match the block editor's
	 * --wp-admin-theme-color per body.admin-color-* class, with fresh kept on
	 * the classic admin primary blue that EasyMDE already uses.
	 */
	const BUILTIN_ACCENTS = array(
		'fresh'     => '#2271b1',
		'light'     => '#0085ba',
		'modern'    => '#3858e9',
		'blue'      => '#096484',
		'coffee'    => '#46403c',
		'ectoplasm' => '#523f6d',
		'midnight'  => '#e14d43',
		'ocean'     => '#627c83',
		'sunrise'   => '#dd823b',
	);

	/**
	 * The default scheme keeps EasyMDE's existing hand-tuned chrome values so
	 * the fresh scheme renders exactly as before.
	 */
	const FRESH_PALETTE = array(
		'accent'        => '#2271b1',
		'accent-rgb'    => '34, 113, 177',
		'accent-hover'  => '#135e96',
		'accent-active' => '#0e4a76',
		'accent-soft'   => '#eef5fb',
		'accent-border' => '#b8d4ea',
	);

	public static function current_scheme() {
		$scheme = get_user_option( 'admin_color' );
		$scheme = is_string( $scheme ) ? sanitize_key( $scheme ) : '';

		return '' === $scheme ? self::DEFAULT_SCHEME : $scheme;
	}

	/**
	 * Returns the :root token block, or '' for the default scheme so the
	 * stylesheet fallbacks (the original fresh literals) stay in effect.
	 */
	public static function get_inline_css( $scheme = null ) {
		$palette = self::get_palette( null === $scheme ? self::current_scheme() : $scheme );
		if ( self::FRESH_PALETTE === $palette ) {
			return '';
		}

		$declarations = '';
		foreach ( $palette as $name => $value ) {
			$declarations .= '--easymde-admin-' . $name . ':' . $value . ';';
		}

		return ':root{' . $declarations . '}';
	}

	public static function get_palette( $scheme ) {
		$scheme = sanitize_key( (string) $scheme );
		if ( '' === $scheme || self::DEFAULT_SCHEME === $scheme ) {
			return self::FRESH_PALETTE;
		}

		$accent = self::resolve_accent( $scheme );
		if ( null === $accent || self::BUILTIN_ACCENTS[ self::DEFAULT_SCHEME ] === $accent ) {
			return self::FRESH_PALETTE;
		}

		return self::derive_palette( $accent );
	}

	/**
	 * Built-in schemes use the fixed table; plugin-registered schemes fall
	 * back to the most chromatic swatch registered via wp_admin_css_color().
	 */
	public static function resolve_accent( $scheme ) {
		if ( isset( self::BUILTIN_ACCENTS[ $scheme ] ) ) {
			return self::BUILTIN_ACCENTS[ $scheme ];
		}

		global $_wp_admin_css_colors;
		if ( ! is_array( $_wp_admin_css_colors ) || ! isset( $_wp_admin_css_colors[ $scheme ] ) ) {
			return null;
		}

		$registered = $_wp_admin_css_colors[ $scheme ];
		$colors     = is_object( $registered ) && isset( $registered->colors ) ? $registered->colors : array();
		if ( ! is_array( $colors ) ) {
			return null;
		}

		$best        = null;
		$best_chroma = -1;
		foreach ( $colors as $color ) {
			$rgb = self::parse_hex( $color );
			if ( null === $rgb ) {
				continue;
			}

			$chroma = max( $rgb ) - min( $rgb );
			if ( $chroma > $best_chroma ) {
				$best        = self::to_hex( $rgb );
				$best_chroma = $chroma;
			}
		}

		return $best;
	}

	/**
	 * Darkens the accent until white text reaches WCAG AA, then derives
	 * hover/active (darker), soft (light tint) and border (mid tint) tokens.
	 * Hover doubles as the text color on soft/border tints, so it is darkened
	 * until it reaches AA on the border tint (and therefore on the soft tint).
	 */
	public static function derive_palette( $hex ) {
		$rgb = self::parse_hex( $hex );
		if ( null === $rgb ) {
			return self::FRESH_PALETTE;
		}

		$white = array( 255, 255, 255 );
		$hsl   = self::rgb_to_hsl( $rgb );
		while ( self::contrast( $rgb, $white ) < self::MIN_TEXT_CONTRAST && $hsl[2] > 0 ) {
			$hsl[2] = max( 0.0, $hsl[2] - 1.0 );
			$rgb    = self::hsl_to_rgb( $hsl );
		}

		$soft      = self::tint( $rgb, 0.07 );
		$border    = self::tint( $rgb, 0.32 );
		$hover     = self::darken( $hsl, 8.0 );
		$hover_hsl = self::rgb_to_hsl( $hover );
		while ( self::contrast( $hover, $border ) < self::MIN_TEXT_CONTRAST && $hover_hsl[2] > 0 ) {
			$hover_hsl[2] = max( 0.0, $hover_hsl[2] - 1.0 );
			$hover        = self::hsl_to_rgb( $hover_hsl );
		}
		$active = self::darken( $hover_hsl, 7.0 );

		return array(
			'accent'        => self::to_hex( $rgb ),
			'accent-rgb'    => implode( ', ', $rgb ),
			'accent-hover'  => self::to_hex( $hover ),
			'accent-active' => self::to_hex( $active ),
			'accent-soft'   => self::to_hex( $soft ),
			'accent-border' => self::to_hex( $border ),
		);
	}

	public static function contrast( array $first, array $second ) {
		$a = self::relative_luminance( $first );
		$b = self::relative_luminance( $second );

		return ( max( $a, $b ) + 0.05 ) / ( min( $a, $b ) + 0.05 );
	}

	public static function parse_hex( $value ) {
		if ( ! is_string( $value ) || ! preg_match( '/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i', trim( $value ), $matches ) ) {
			return null;
		}

		$hex = $matches[1];
		if ( 3 === strlen( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}

		return array(
			hexdec( substr( $hex, 0, 2 ) ),
			hexdec( substr( $hex, 2, 2 ) ),
			hexdec( substr( $hex, 4, 2 ) ),
		);
	}

	private static function to_hex( array $rgb ) {
		return sprintf( '#%02x%02x%02x', $rgb[0], $rgb[1], $rgb[2] );
	}

	private static function tint( array $rgb, $weight ) {
		return array_map(
			static function ( $channel ) use ( $weight ) {
				return (int) round( 255 - ( 255 - $channel ) * $weight );
			},
			$rgb
		);
	}

	private static function darken( array $hsl, $amount ) {
		$hsl[2] = max( 0.0, $hsl[2] - $amount );

		return self::hsl_to_rgb( $hsl );
	}

	private static function relative_luminance( array $rgb ) {
		$linear = array_map(
			static function ( $channel ) {
				$channel = $channel / 255;

				return $channel <= 0.03928 ? $channel / 12.92 : pow( ( $channel + 0.055 ) / 1.055, 2.4 );
			},
			$rgb
		);

		return 0.2126 * $linear[0] + 0.7152 * $linear[1] + 0.0722 * $linear[2];
	}

	private static function rgb_to_hsl( array $rgb ) {
		list( $r, $g, $b ) = array( $rgb[0] / 255, $rgb[1] / 255, $rgb[2] / 255 );
		$max               = max( $r, $g, $b );
		$min               = min( $r, $g, $b );
		$lightness         = ( $max + $min ) / 2;
		$hue               = 0.0;
		$saturation        = 0.0;

		if ( $max !== $min ) {
			$delta      = $max - $min;
			$saturation = $lightness > 0.5 ? $delta / ( 2 - $max - $min ) : $delta / ( $max + $min );
			if ( $max === $r ) {
				$hue = ( $g - $b ) / $delta + ( $g < $b ? 6 : 0 );
			} elseif ( $max === $g ) {
				$hue = ( $b - $r ) / $delta + 2;
			} else {
				$hue = ( $r - $g ) / $delta + 4;
			}
			$hue *= 60;
		}

		return array( $hue, $saturation * 100, $lightness * 100 );
	}

	private static function hsl_to_rgb( array $hsl ) {
		$hue        = $hsl[0];
		$saturation = $hsl[1] / 100;
		$lightness  = $hsl[2] / 100;
		$chroma     = $saturation * min( $lightness, 1 - $lightness );
		$channel    = static function ( $offset ) use ( $hue, $chroma, $lightness ) {
			$k = fmod( $offset + $hue / 30, 12 );

			return (int) round( ( $lightness - $chroma * max( -1, min( $k - 3, 9 - $k, 1 ) ) ) * 255 );
		};

		return array( $channel( 0 ), $channel( 8 ), $channel( 4 ) );
	}
}

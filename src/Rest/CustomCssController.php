<?php

namespace EasyMDE\Rest;

use EasyMDE\Support\Capabilities;
use EasyMDE\Theme\CustomCssPolicy;
use EasyMDE\Theme\ThemeStateRepository;
use WP_Error;
use WP_REST_Request;
use WP_REST_Server;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class CustomCssController {

	private $capabilities;
	private $theme_state_repository;
	private $custom_css_policy;

	public function __construct(
		Capabilities $capabilities,
		ThemeStateRepository $theme_state_repository,
		CustomCssPolicy $custom_css_policy
	) {
		$this->capabilities           = $capabilities;
		$this->theme_state_repository = $theme_state_repository;
		$this->custom_css_policy      = $custom_css_policy;
	}

	public function register_routes() {
		register_rest_route(
			'easymde/v1',
			'/custom-css',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'handle_save_request' ),
				'permission_callback' => array( $this->capabilities, 'can_manage_custom_css' ),
				'args'                => array(
					'id'               => array(
						'type'              => 'string',
						'required'          => false,
						'sanitize_callback' => 'sanitize_key',
					),
					'articleThemeName' => array(
						'type'              => 'string',
						'required'          => true,
						'maxLength'         => 30,
						'sanitize_callback' => 'sanitize_text_field',
					),
					'codeThemeName'    => array(
						'type'              => 'string',
						'required'          => true,
						'maxLength'         => 30,
						'sanitize_callback' => 'sanitize_text_field',
					),
					'css'              => array(
						'type'              => 'string',
						'required'          => true,
						'sanitize_callback' => array( $this, 'sanitize_css_input' ),
					),
					'strictUpdate'     => array(
						'type'     => 'boolean',
						'required' => false,
						'default'  => false,
					),
				),
			)
		);

		register_rest_route(
			'easymde/v1',
			'/custom-css/preview',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'handle_preview_request' ),
				'permission_callback' => array( $this->capabilities, 'can_manage_custom_css' ),
				'args'                => array(
					'css' => array(
						'type'              => 'string',
						'required'          => true,
						'sanitize_callback' => array( $this, 'sanitize_css_input' ),
					),
				),
			)
		);

		register_rest_route(
			'easymde/v1',
			'/custom-css/(?P<id>[a-z0-9_-]+)',
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => array( $this, 'handle_delete_request' ),
				'permission_callback' => array( $this->capabilities, 'can_delete_custom_css' ),
				'args'                => array(
					'id' => array(
						'type'              => 'string',
						'required'          => true,
						'sanitize_callback' => 'sanitize_key',
					),
				),
			)
		);
	}

	public function handle_preview_request( WP_REST_Request $request ) {
		$preview = $this->custom_css_policy->prepare_preview( (string) $request->get_param( 'css' ) );

		return is_wp_error( $preview ) ? $preview : rest_ensure_response( $preview );
	}

	public function handle_save_request( WP_REST_Request $request ) {
		$user_id            = get_current_user_id();
		$article_theme_name = sanitize_text_field( (string) $request->get_param( 'articleThemeName' ) );
		$code_theme_name    = sanitize_text_field( (string) $request->get_param( 'codeThemeName' ) );
		$id                 = sanitize_key( (string) $request->get_param( 'id' ) );
		$css                = $this->custom_css_policy->normalize_for_storage( (string) $request->get_param( 'css' ) );
		$valid_article_name = 1 === preg_match( '/^.{1,30}$/us', $article_theme_name );
		$valid_code_name    = 1 === preg_match( '/^.{1,30}$/us', $code_theme_name );

		if ( is_wp_error( $css ) ) {
			return $css;
		}

		if ( ! $valid_article_name || ! $valid_code_name || '' === trim( $css ) ) {
			return new WP_Error(
				'easymde_invalid_custom_css',
				__( 'CSS name and CSS content are required.', 'easymde' ),
				array( 'status' => 400 )
			);
		}

		$library       = $this->theme_state_repository->get_custom_css_library( $user_id );
		$strict_update = rest_sanitize_boolean( $request->get_param( 'strictUpdate' ) );
		if ( $strict_update && ( '' === $id || ! isset( $library[ $id ] ) ) ) {
			return new WP_Error(
				'easymde_custom_css_not_found',
				__( 'Custom CSS style not found.', 'easymde' ),
				array( 'status' => 404 )
			);
		}
		$article_name_changed = ! isset( $library[ $id ] )
			|| $library[ $id ]['article_theme_name'] !== $article_theme_name;
		$code_name_changed    = ! isset( $library[ $id ] )
			|| $library[ $id ]['code_theme_name'] !== $code_theme_name;
		if ( '' === $id || ! isset( $library[ $id ] ) ) {
			$id = $this->theme_state_repository->unique_custom_css_id( $article_theme_name, $library );
		}

		foreach ( $library as $existing_id => $item ) {
			if (
				$existing_id !== $id
				&& (
					(
						$article_name_changed
						&& $this->custom_css_names_match( $item['article_theme_name'], $article_theme_name )
					)
					|| (
						$code_name_changed
						&& $this->custom_css_names_match( $item['code_theme_name'], $code_theme_name )
					)
				)
			) {
				return new WP_Error(
					'easymde_duplicate_custom_css_name',
					__( 'A theme with this name already exists. Please choose another name and try again.', 'easymde' ),
					array( 'status' => 409 )
				);
			}
		}

		$library[ $id ] = array(
			'id'                 => $id,
			'article_theme_name' => $article_theme_name,
			'code_theme_name'    => $code_theme_name,
			'css'                => $css,
			'updated_at'         => time(),
		);

		if ( ! $this->theme_state_repository->update_custom_css_library( $user_id, $library ) ) {
			return new WP_Error(
				'easymde_custom_css_save_failed',
				__( 'Could not save custom CSS theme.', 'easymde' ),
				array( 'status' => 500 )
			);
		}

		return rest_ensure_response(
			array(
				'item'      => $this->theme_state_repository->format_custom_css_item( $library[ $id ] ),
				'customCss' => array_values( array_map( array( $this->theme_state_repository, 'format_custom_css_item' ), $library ) ),
			)
		);
	}

	private function custom_css_names_match( $left, $right ) {
		$result = preg_match( '/\A' . preg_quote( (string) $left, '/' ) . '\z/iu', (string) $right );

		if ( false === $result ) {
			throw new \RuntimeException( 'easymde-custom-css-name-comparison-failed' );
		}

		return 1 === $result;
	}

	public function handle_delete_request( WP_REST_Request $request ) {
		$user_id = get_current_user_id();
		$id      = sanitize_key( (string) $request->get_param( 'id' ) );
		$library = $this->theme_state_repository->get_custom_css_library( $user_id );

		if ( ! isset( $library[ $id ] ) ) {
			return new WP_Error(
				'easymde_custom_css_not_found',
				__( 'Custom CSS style not found.', 'easymde' ),
				array( 'status' => 404 )
			);
		}

		unset( $library[ $id ] );
		if ( ! $this->theme_state_repository->update_custom_css_library( $user_id, $library ) ) {
			return new WP_Error(
				'easymde_custom_css_delete_failed',
				__( 'Could not delete custom CSS theme.', 'easymde' ),
				array( 'status' => 500 )
			);
		}

		return rest_ensure_response(
			array(
				'customCss' => array_values( array_map( array( $this->theme_state_repository, 'format_custom_css_item' ), $library ) ),
			)
		);
	}

	public function sanitize_css_input( $value ) {
		return (string) $value;
	}
}

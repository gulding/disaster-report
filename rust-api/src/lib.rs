pub mod auth;
pub mod config;
pub mod error;
pub mod geo_bih;
pub mod media;
pub mod notify;
pub mod pii;
pub mod rate_limit;
pub mod routes;
pub mod supabase;

use crate::auth::JwtVerifier;
use crate::config::AppConfig;
use crate::rate_limit::SlidingWindowLimiter;
use crate::routes::{create_report, health, AppState};
use crate::supabase::SupabaseClient;
use axum::extract::DefaultBodyLimit;
use axum::http::{header, HeaderValue, Method};
use axum::routing::{get, post};
use axum::Router;
use reqwest::Client;
use std::sync::Arc;
use std::time::Duration;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::set_header::SetResponseHeaderLayer;
use tower_http::trace::TraceLayer;

const MAX_REQUEST_BODY_BYTES: usize = 16 * 1024 * 1024; // 16 MB (up to 3x5MB photos + form data)

pub fn build_router(config: AppConfig) -> Router {
    let http = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .expect("Failed to initialize HTTP client");

    let jwt = JwtVerifier::new(
        http.clone(),
        &config.supabase_url,
        config.supabase_jwt_secret.clone(),
    );
    let supabase = SupabaseClient::new(
        http.clone(),
        config.supabase_url.clone(),
        config.supabase_service_role_key.clone(),
    );
    let ip_limiter = SlidingWindowLimiter::new(
        config.rate_limit_ip_max_requests,
        Duration::from_secs(config.rate_limit_ip_window_secs),
    );
    let user_limiter = SlidingWindowLimiter::new(
        1,
        Duration::from_secs(config.rate_limit_user_cooldown_secs),
    );

    let origins: Vec<HeaderValue> = config
        .allowed_origins
        .iter()
        .filter_map(|o| HeaderValue::from_str(o).ok())
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_methods([Method::GET, Method::POST, Method::OPTIONS])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE]);

    let state = Arc::new(AppState {
        config,
        http,
        jwt,
        supabase,
        ip_limiter,
        user_limiter,
    });

    Router::new()
        .route("/health", get(health))
        .route("/v1/reports", post(create_report))
        .layer(DefaultBodyLimit::max(MAX_REQUEST_BODY_BYTES))
        .layer(cors)
        .layer(SetResponseHeaderLayer::overriding(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::overriding(
            header::STRICT_TRANSPORT_SECURITY,
            HeaderValue::from_static("max-age=63072000; includeSubDomains"),
        ))
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    fn test_config() -> AppConfig {
        AppConfig {
            host: "127.0.0.1".to_string(),
            port: 8080,
            allowed_origins: vec!["http://localhost:5173".to_string()],
            supabase_url: "https://example.supabase.co".to_string(),
            supabase_service_role_key: "test-key".to_string(),
            supabase_jwt_secret: Some("test-secret".to_string()),
            institution_webhook_url: None,
            resend_api_key: None,
            alert_from_email: None,
            alert_to_email: None,
            rate_limit_ip_max_requests: 5,
            rate_limit_ip_window_secs: 60,
            rate_limit_user_cooldown_secs: 300,
        }
    }

    #[tokio::test]
    async fn health_endpoint_returns_ok_and_security_headers() {
        let app = build_router(test_config());
        let response = app
            .oneshot(
                Request::builder()
                    .uri("/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            response.headers().get(header::X_CONTENT_TYPE_OPTIONS).unwrap(),
            "nosniff"
        );
        assert_eq!(
            response.headers().get(header::X_FRAME_OPTIONS).unwrap(),
            "DENY"
        );

        let body = response.into_body().collect().await.unwrap().to_bytes();
        let json: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(json["status"], "ok");
    }

    #[tokio::test]
    async fn create_report_rejects_unauthenticated_request() {
        let app = build_router(test_config());
        let response = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/v1/reports")
                    .header("content-type", "multipart/form-data; boundary=X")
                    .body(Body::from("--X--\r\n"))
                    .unwrap(),
            )
            .await
            .unwrap();

        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    }
}

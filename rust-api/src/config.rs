use std::env;

#[derive(Debug, Clone)]
pub struct AppConfig {
    pub host: String,
    pub port: u16,
    pub allowed_origins: Vec<String>,
    pub supabase_url: String,
    pub supabase_service_role_key: String,
    pub supabase_jwt_secret: Option<String>,
    pub institution_webhook_url: Option<String>,
    pub resend_api_key: Option<String>,
    pub alert_from_email: Option<String>,
    pub alert_to_email: Option<String>,
    pub rate_limit_ip_max_requests: usize,
    pub rate_limit_ip_window_secs: u64,
    pub rate_limit_user_cooldown_secs: u64,
}

impl AppConfig {
    pub fn from_env() -> Result<Self, String> {
        let host = env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
        let port = env::var("PORT")
            .unwrap_or_else(|_| "8080".to_string())
            .parse::<u16>()
            .map_err(|_| "PORT must be a valid u16".to_string())?;

        let allowed_origins = env::var("ALLOWED_ORIGINS")
            .unwrap_or_else(|_| "http://localhost:5173,http://127.0.0.1:5173".to_string())
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();

        let supabase_url = env::var("SUPABASE_URL")
            .map_err(|_| "Missing required environment variable SUPABASE_URL".to_string())?
            .trim_end_matches('/')
            .to_string();

        let supabase_service_role_key = env::var("SUPABASE_SERVICE_ROLE_KEY").map_err(|_| {
            "Missing required environment variable SUPABASE_SERVICE_ROLE_KEY".to_string()
        })?;

        let supabase_jwt_secret = env::var("SUPABASE_JWT_SECRET")
            .ok()
            .filter(|v| !v.trim().is_empty());

        let institution_webhook_url = env::var("INSTITUTION_WEBHOOK_URL")
            .ok()
            .filter(|v| !v.trim().is_empty());

        let resend_api_key = env::var("RESEND_API_KEY")
            .ok()
            .filter(|v| !v.trim().is_empty());

        let alert_from_email = env::var("ALERT_FROM_EMAIL")
            .ok()
            .filter(|v| !v.trim().is_empty());

        let alert_to_email = env::var("ALERT_TO_EMAIL")
            .ok()
            .filter(|v| !v.trim().is_empty());

        let rate_limit_ip_max_requests = env::var("RATE_LIMIT_IP_MAX_REQUESTS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(20);

        let rate_limit_ip_window_secs = env::var("RATE_LIMIT_IP_WINDOW_SECS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(600);

        let rate_limit_user_cooldown_secs = env::var("RATE_LIMIT_USER_COOLDOWN_SECS")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(300);

        Ok(Self {
            host,
            port,
            allowed_origins,
            supabase_url,
            supabase_service_role_key,
            supabase_jwt_secret,
            institution_webhook_url,
            resend_api_key,
            alert_from_email,
            alert_to_email,
            rate_limit_ip_max_requests,
            rate_limit_ip_window_secs,
            rate_limit_user_cooldown_secs,
        })
    }
}

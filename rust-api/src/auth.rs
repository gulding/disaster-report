use crate::error::ApiError;
use jsonwebtoken::jwk::JwkSet;
use jsonwebtoken::{decode, decode_header, Algorithm, DecodingKey, Validation};
use reqwest::Client;
use serde::Deserialize;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;

#[derive(Debug, Clone, Deserialize)]
#[allow(dead_code)]
pub struct SupabaseClaims {
    pub sub: String,
    #[serde(default)]
    pub is_anonymous: bool,
    #[serde(default)]
    pub role: Option<String>,
    pub exp: usize,
}

struct CachedJwks {
    jwks: JwkSet,
    fetched_at: Instant,
}

/// Cryptographically verifies Supabase JWTs via JWKS (ES256/RS256) or optional HS256 secret.
pub struct JwtVerifier {
    http: Client,
    jwks_url: String,
    hs256_secret: Option<String>,
    cache: RwLock<Option<CachedJwks>>,
}

impl JwtVerifier {
    pub fn new(http: Client, supabase_url: &str, hs256_secret: Option<String>) -> Self {
        let jwks_url = format!(
            "{}/auth/v1/.well-known/jwks.json",
            supabase_url.trim_end_matches('/')
        );
        Self {
            http,
            jwks_url,
            hs256_secret,
            cache: RwLock::new(None),
        }
    }

    pub async fn verify_bearer(&self, auth_header: Option<&str>) -> Result<SupabaseClaims, ApiError> {
        let header_value = auth_header
            .ok_or_else(|| ApiError::Unauthorized("Nedostaje Authorization zaglavlje.".to_string()))?;
        let token = header_value
            .strip_prefix("Bearer ")
            .ok_or_else(|| ApiError::Unauthorized("Nevažeći Authorization format.".to_string()))?
            .trim();

        if token.is_empty() {
            return Err(ApiError::Unauthorized("Token je prazan.".to_string()));
        }

        let jwt_header = decode_header(token)
            .map_err(|_| ApiError::Unauthorized("Nevažeći JWT token.".to_string()))?;

        match jwt_header.alg {
            Algorithm::HS256 => {
                let secret = self.hs256_secret.as_deref().ok_or_else(|| {
                    ApiError::Unauthorized(
                        "Server nije konfigurisan za HS256 tokene.".to_string(),
                    )
                })?;
                let mut validation = Validation::new(Algorithm::HS256);
                validation.set_audience(&["authenticated"]);
                let key = DecodingKey::from_secret(secret.as_bytes());
                let decoded = decode::<SupabaseClaims>(token, &key, &validation)
                    .map_err(|_| ApiError::Unauthorized("Token je istekao ili nije valjan.".to_string()))?;
                Ok(decoded.claims)
            }
            Algorithm::ES256 | Algorithm::RS256 => {
                let kid = jwt_header.kid.ok_or_else(|| {
                    ApiError::Unauthorized("JWT zaglavlje ne sadrži 'kid'.".to_string())
                })?;
                let decoding_key = self.resolve_jwk_key(&kid).await?;
                let mut validation = Validation::new(jwt_header.alg);
                validation.set_audience(&["authenticated"]);
                let decoded = decode::<SupabaseClaims>(token, &decoding_key, &validation)
                    .map_err(|_| ApiError::Unauthorized("Token je istekao ili nije valjan.".to_string()))?;
                Ok(decoded.claims)
            }
            _ => Err(ApiError::Unauthorized(
                "Nepodržan JWT algoritam.".to_string(),
            )),
        }
    }

    async fn resolve_jwk_key(&self, kid: &str) -> Result<DecodingKey, ApiError> {
        // Fast path: check cached JWKS (TTL 15 minutes)
        {
            let guard = self.cache.read().await;
            if let Some(cached) = guard.as_ref() {
                if cached.fetched_at.elapsed() < Duration::from_secs(900) {
                    if let Some(jwk) = cached.jwks.find(kid) {
                        return DecodingKey::from_jwk(jwk).map_err(|_| {
                            ApiError::Unauthorized("Nevažeći javni ključ za token.".to_string())
                        });
                    }
                }
            }
        }

        // Refresh JWKS from Supabase
        let jwks = self
            .http
            .get(&self.jwks_url)
            .timeout(Duration::from_secs(8))
            .send()
            .await
            .map_err(|_| ApiError::Upstream("Nije moguće dohvatiti Supabase JWKS.".to_string()))?
            .error_for_status()
            .map_err(|_| ApiError::Upstream("Supabase JWKS je vratio grešku.".to_string()))?
            .json::<JwkSet>()
            .await
            .map_err(|_| ApiError::Upstream("Nevažeći Supabase JWKS odgovor.".to_string()))?;

        let found_key = jwks.find(kid).cloned();
        {
            let mut guard = self.cache.write().await;
            *guard = Some(CachedJwks {
                jwks,
                fetched_at: Instant::now(),
            });
        }

        let jwk = found_key.ok_or_else(|| {
            ApiError::Unauthorized("Ključ za potpisivanje tokena nije pronađen.".to_string())
        })?;

        DecodingKey::from_jwk(&jwk)
            .map_err(|_| ApiError::Unauthorized("Nevažeći javni ključ za token.".to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use jsonwebtoken::{encode, EncodingKey, Header};
    use serde::Serialize;

    #[derive(Serialize)]
    struct TestClaims {
        sub: String,
        aud: String,
        is_anonymous: bool,
        exp: usize,
    }

    #[tokio::test]
    async fn verifies_valid_hs256_token_and_rejects_bad_signature() {
        let verifier = JwtVerifier::new(
            Client::new(),
            "https://example.supabase.co",
            Some("super-secret-test-key".to_string()),
        );

        let claims = TestClaims {
            sub: "user-123".to_string(),
            aud: "authenticated".to_string(),
            is_anonymous: true,
            exp: 4_102_444_800, // year 2100
        };

        let valid_token = encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(b"super-secret-test-key"),
        )
        .unwrap();

        let verified = verifier
            .verify_bearer(Some(&format!("Bearer {valid_token}")))
            .await
            .unwrap();
        assert_eq!(verified.sub, "user-123");
        assert!(verified.is_anonymous);

        let forged = encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(b"wrong-secret"),
        )
        .unwrap();

        let err = verifier
            .verify_bearer(Some(&format!("Bearer {forged}")))
            .await
            .unwrap_err();
        assert!(matches!(err, ApiError::Unauthorized(_)));
    }
}

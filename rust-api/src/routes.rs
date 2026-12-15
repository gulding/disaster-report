use crate::auth::JwtVerifier;
use crate::config::AppConfig;
use crate::error::ApiError;
use crate::geo_bih::is_inside_bih;
use crate::media::sanitize_image;
use crate::notify::{
    dispatch_institution_alert, institution_for_category, AlertPayload, EmailDispatchConfig,
};
use crate::pii::detect_pii;
use crate::rate_limit::SlidingWindowLimiter;
use crate::supabase::{NewReportRecord, SupabaseClient};
use axum::extract::{ConnectInfo, Multipart, State};
use axum::http::HeaderMap;
use axum::{Extension, Json};
use reqwest::Client;
use serde::Serialize;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::Arc;

const MAX_PHOTOS: usize = 3;
const MIN_OPIS_LEN: usize = 5;
const MAX_OPIS_LEN: usize = 2000;

pub struct AppState {
    pub config: AppConfig,
    pub http: Client,
    pub jwt: JwtVerifier,
    pub supabase: SupabaseClient,
    pub ip_limiter: SlidingWindowLimiter,
    pub user_limiter: SlidingWindowLimiter,
}

#[derive(Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub service: &'static str,
    pub version: &'static str,
}

#[derive(Serialize)]
pub struct CreateReportResponse {
    pub id: String,
    pub moderation_status: String,
    pub photos_uploaded: usize,
    pub nadlezna_institucija: String,
}

pub async fn health() -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        service: "prijavi-problem-bih-api",
        version: env!("CARGO_PKG_VERSION"),
    })
}

fn extract_client_ip(
    headers: &HeaderMap,
    connect_info: Option<Extension<ConnectInfo<SocketAddr>>>,
) -> IpAddr {
    if let Some(ip) = headers
        .get("x-forwarded-for")
        .and_then(|v| v.to_str().ok())
        .and_then(|xff| xff.split(',').next())
        .map(str::trim)
        .and_then(|s| s.parse::<IpAddr>().ok())
    {
        return ip;
    }
    if let Some(Extension(ConnectInfo(addr))) = connect_info {
        return addr.ip();
    }
    IpAddr::V4(Ipv4Addr::LOCALHOST)
}

pub async fn create_report(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    connect_info: Option<Extension<ConnectInfo<SocketAddr>>>,
    mut multipart: Multipart,
) -> Result<Json<CreateReportResponse>, ApiError> {
    // 1. IP-level sliding-window rate limit (blocks floods even across fresh anon sessions)
    let client_ip = extract_client_ip(&headers, connect_info);
    if let Err(retry_after) = state.ip_limiter.check_and_record(&client_ip.to_string()) {
        return Err(ApiError::TooManyRequests(format!(
            "Previše zahtjeva sa ove mreže. Pokušajte ponovo za {retry_after} sek."
        )));
    }

    // 2. Cryptographically verify Supabase JWT
    let auth_header = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());
    let claims = state.jwt.verify_bearer(auth_header).await?;

    // 3. Parse multipart payload (fields + up to 3 photos)
    let mut kategorija: Option<String> = None;
    let mut opis: Option<String> = None;
    let mut prioritet = "srednji".to_string();
    let mut latitude: Option<f64> = None;
    let mut longitude: Option<f64> = None;
    let mut raw_photos: Vec<Vec<u8>> = Vec::new();

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| ApiError::BadRequest("Neispravan multipart zahtjev.".to_string()))?
    {
        let field_name = field.name().unwrap_or_default().to_string();
        match field_name.as_str() {
            "kategorija" => {
                kategorija = Some(
                    field
                        .text()
                        .await
                        .map_err(|_| ApiError::BadRequest("Nevažeća kategorija.".to_string()))?
                        .trim()
                        .to_string(),
                );
            }
            "opis" => {
                opis = Some(
                    field
                        .text()
                        .await
                        .map_err(|_| ApiError::BadRequest("Nevažeći opis.".to_string()))?
                        .trim()
                        .to_string(),
                );
            }
            "prioritet" => {
                prioritet = field
                    .text()
                    .await
                    .map_err(|_| ApiError::BadRequest("Nevažeći prioritet.".to_string()))?
                    .trim()
                    .to_string();
            }
            "latitude" => {
                let text = field
                    .text()
                    .await
                    .map_err(|_| ApiError::BadRequest("Nevažeća geografska širina.".to_string()))?;
                latitude = Some(
                    text.trim()
                        .parse::<f64>()
                        .map_err(|_| ApiError::BadRequest("Geografska širina mora biti broj.".to_string()))?,
                );
            }
            "longitude" => {
                let text = field
                    .text()
                    .await
                    .map_err(|_| ApiError::BadRequest("Nevažeća geografska dužina.".to_string()))?;
                longitude = Some(
                    text.trim()
                        .parse::<f64>()
                        .map_err(|_| ApiError::BadRequest("Geografska dužina mora biti broj.".to_string()))?,
                );
            }
            "photos" | "photo" => {
                if raw_photos.len() >= MAX_PHOTOS {
                    return Err(ApiError::BadRequest(format!(
                        "Možete poslati maksimalno {MAX_PHOTOS} fotografije."
                    )));
                }
                let bytes = field
                    .bytes()
                    .await
                    .map_err(|_| ApiError::BadRequest("Greška pri čitanju fotografije.".to_string()))?;
                raw_photos.push(bytes.to_vec());
            }
            _ => {}
        }
    }

    // 4. Validate domain inputs strictly
    let kategorija = kategorija
        .filter(|c| institution_for_category(c).is_some())
        .ok_or_else(|| ApiError::BadRequest("Odaberite valjanu kategoriju problema.".to_string()))?;

    if !matches!(prioritet.as_str(), "nizak" | "srednji" | "visok" | "kritican") {
        return Err(ApiError::BadRequest("Prioritet nije ispravan.".to_string()));
    }

    let opis = opis.unwrap_or_default();
    let opis_chars = opis.chars().count();
    if !(MIN_OPIS_LEN..=MAX_OPIS_LEN).contains(&opis_chars) {
        return Err(ApiError::BadRequest(format!(
            "Opis mora imati između {MIN_OPIS_LEN} i {MAX_OPIS_LEN} znakova."
        )));
    }
    if let Some(pii_err) = detect_pii(&opis) {
        return Err(ApiError::BadRequest(pii_err.to_string()));
    }

    let lat = latitude
        .ok_or_else(|| ApiError::BadRequest("Geografska širina (latitude) je obavezna.".to_string()))?;
    let lng = longitude
        .ok_or_else(|| ApiError::BadRequest("Geografska dužina (longitude) je obavezna.".to_string()))?;

    if !is_inside_bih(lat, lng) {
        return Err(ApiError::BadRequest(
            "Lokacija mora biti unutar granica Bosne i Hercegovine.".to_string(),
        ));
    }

    // 5. Sanitize all images (magic-byte check + decompression-bomb limits + EXIF strip) BEFORE rate-limiting user slot
    let mut sanitized_images = Vec::with_capacity(raw_photos.len());
    for raw in &raw_photos {
        sanitized_images.push(sanitize_image(raw)?);
    }

    // 6. Per-user cooldown check (5 min)
    if let Err(retry_after) = state.user_limiter.check_and_record(&claims.sub) {
        let mins = retry_after.div_ceil(60);
        return Err(ApiError::TooManyRequests(format!(
            "Zaštita od spama. Molimo sačekajte {mins} min. prije nove prijave."
        )));
    }

    // 7. Upload sanitized photos to Supabase Storage with rollback on failure
    let mut uploaded_paths = Vec::with_capacity(sanitized_images.len());
    for img in sanitized_images {
        match state.supabase.upload_sanitized_photo(&claims.sub, img).await {
            Ok(path) => uploaded_paths.push(path),
            Err(err) => {
                state.supabase.delete_photos(&uploaded_paths).await;
                return Err(err);
            }
        }
    }

    let institution = institution_for_category(&kategorija)
        .map(|i| i.naziv.to_string())
        .unwrap_or_else(|| "Nadležna općinska služba".to_string());

    let record = NewReportRecord {
        user_id: claims.sub.clone(),
        kategorija: kategorija.clone(),
        opis: opis.clone(),
        latitude: lat,
        longitude: lng,
        prioritet: prioritet.clone(),
        photos: uploaded_paths.clone(),
        nadlezna_institucija: institution.clone(),
    };

    let inserted = match state.supabase.insert_report(&record).await {
        Ok(row) => row,
        Err(err) => {
            state.supabase.delete_photos(&uploaded_paths).await;
            return Err(err);
        }
    };

    // 8. Fire-and-forget async notification dispatch to responsible BiH authority
    let http = state.http.clone();
    let webhook = state.config.institution_webhook_url.clone();
    let email_cfg = match (
        &state.config.resend_api_key,
        &state.config.alert_from_email,
        &state.config.alert_to_email,
    ) {
        (Some(api_key), Some(from_email), Some(to_email)) => Some(EmailDispatchConfig {
            resend_api_key: api_key.clone(),
            from_email: from_email.clone(),
            to_email: to_email.clone(),
        }),
        _ => None,
    };
    let alert_payload = AlertPayload {
        report_id: inserted.id.clone(),
        kategorija,
        prioritet,
        latitude: lat,
        longitude: lng,
        institucija: institution.clone(),
        opis,
    };
    tokio::spawn(async move {
        dispatch_institution_alert(&http, webhook.as_deref(), email_cfg.as_ref(), alert_payload)
            .await;
    });

    let moderation_status = inserted.moderation_status.unwrap_or_else(|| {
        if claims.is_anonymous && !uploaded_paths.is_empty() {
            "pending".to_string()
        } else {
            "approved".to_string()
        }
    });

    Ok(Json(CreateReportResponse {
        id: inserted.id,
        moderation_status,
        photos_uploaded: uploaded_paths.len(),
        nadlezna_institucija: institution,
    }))
}

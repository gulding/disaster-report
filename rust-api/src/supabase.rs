use crate::error::ApiError;
use crate::media::SanitizedImage;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use uuid::Uuid;

#[derive(Clone)]
pub struct SupabaseClient {
    http: Client,
    base_url: String,
    service_role_key: String,
}

#[derive(Serialize)]
pub struct NewReportRecord {
    pub user_id: String,
    pub kategorija: String,
    pub opis: String,
    pub latitude: f64,
    pub longitude: f64,
    pub prioritet: String,
    pub photos: Vec<String>,
    pub nadlezna_institucija: String,
}

#[derive(Debug, Deserialize)]
pub struct InsertedReport {
    pub id: String,
    #[serde(default)]
    pub moderation_status: Option<String>,
}

impl SupabaseClient {
    pub fn new(http: Client, base_url: String, service_role_key: String) -> Self {
        Self {
            http,
            base_url: base_url.trim_end_matches('/').to_string(),
            service_role_key,
        }
    }

    pub async fn upload_sanitized_photo(
        &self,
        user_id: &str,
        image: SanitizedImage,
    ) -> Result<String, ApiError> {
        let object_path = format!("{}/{}.{}", user_id, Uuid::new_v4(), image.extension);
        let url = format!(
            "{}/storage/v1/object/report-photos/{}",
            self.base_url, object_path
        );

        let resp = self
            .http
            .post(&url)
            .timeout(Duration::from_secs(15))
            .header("apikey", &self.service_role_key)
            .bearer_auth(&self.service_role_key)
            .header("Content-Type", image.content_type)
            .header("x-upsert", "false")
            .body(image.bytes)
            .send()
            .await
            .map_err(|_| ApiError::Upstream("Greška pri povezivanju sa Storage servisom.".to_string()))?;

        if !resp.status().is_success() {
            return Err(ApiError::Upstream(
                "Neuspješno pohranjivanje fotografije u Supabase Storage.".to_string(),
            ));
        }

        Ok(object_path)
    }

    pub async fn delete_photos(&self, paths: &[String]) {
        if paths.is_empty() {
            return;
        }
        let url = format!("{}/storage/v1/object/report-photos", self.base_url);
        let _ = self
            .http
            .delete(&url)
            .timeout(Duration::from_secs(10))
            .header("apikey", &self.service_role_key)
            .bearer_auth(&self.service_role_key)
            .json(&serde_json::json!({ "prefixes": paths }))
            .send()
            .await;
    }

    pub async fn insert_report(&self, record: &NewReportRecord) -> Result<InsertedReport, ApiError> {
        let url = format!("{}/rest/v1/reports", self.base_url);
        let resp = self
            .http
            .post(&url)
            .timeout(Duration::from_secs(12))
            .header("apikey", &self.service_role_key)
            .bearer_auth(&self.service_role_key)
            .header("Prefer", "return=representation")
            .json(record)
            .send()
            .await
            .map_err(|_| ApiError::Upstream("Greška pri povezivanju sa bazom podataka.".to_string()))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            if text.contains("USER_BANNED") {
                return Err(ApiError::Forbidden(
                    "Vaš račun je blokiran zbog kršenja pravila korištenja.".to_string(),
                ));
            }
            if text.contains("COOLDOWN_ACTIVE") {
                return Err(ApiError::TooManyRequests(
                    "Zaštita od spama. Molimo sačekajte 5 minuta prije nove prijave.".to_string(),
                ));
            }
            if status.is_client_error() {
                return Err(ApiError::BadRequest(
                    "Podaci prijave nisu prošli validaciju baze.".to_string(),
                ));
            }
            return Err(ApiError::Upstream(
                "Greška pri upisu prijave u bazu podataka.".to_string(),
            ));
        }

        let mut rows = resp
            .json::<Vec<InsertedReport>>()
            .await
            .map_err(|_| ApiError::Upstream("Nevažeći odgovor baze podataka.".to_string()))?;

        rows.pop()
            .ok_or_else(|| ApiError::Upstream("Baza nije vratila kreiranu prijavu.".to_string()))
    }
}

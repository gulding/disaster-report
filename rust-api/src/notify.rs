use reqwest::Client;
use serde::Serialize;
use std::time::Duration;
use tracing::{info, warn};

#[derive(Debug, Clone, Copy, Serialize)]
pub struct InstitutionInfo {
    pub naziv: &'static str,
    pub opis: &'static str,
}

/// Maps BiH disaster/infrastructure report categories to responsible authorities.
/// Preserved and modernized from legacy `backend/src/services/notify.js`.
pub fn institution_for_category(kategorija: &str) -> Option<InstitutionInfo> {
    match kategorija {
        "rupa" => Some(InstitutionInfo {
            naziv: "Komunalno preduzeće / Direkcija za ceste",
            opis: "Nadležni za održavanje cestovne infrastrukture",
        }),
        "pozar" => Some(InstitutionInfo {
            naziv: "Vatrogasna brigada / MUP",
            opis: "Nadležni za gašenje požara i spašavanje",
        }),
        "poplava" => Some(InstitutionInfo {
            naziv: "Civilna zaštita",
            opis: "Nadležni za zaštitu od poplava i prirodnih katastrofa",
        }),
        "zemljotres" => Some(InstitutionInfo {
            naziv: "Civilna zaštita / Seizmološki zavod",
            opis: "Nadležni za seizmološku aktivnost i posljedice zemljotresa",
        }),
        "kliziste" => Some(InstitutionInfo {
            naziv: "Civilna zaštita / Geološki zavod",
            opis: "Nadležni za geološke hazarde i klizišta",
        }),
        "infrastruktura" => Some(InstitutionInfo {
            naziv: "Komunalno preduzeće / Općina",
            opis: "Nadležni za komunalnu infrastrukturu",
        }),
        _ => None,
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct AlertPayload {
    pub report_id: String,
    pub kategorija: String,
    pub prioritet: String,
    pub latitude: f64,
    pub longitude: f64,
    pub institucija: String,
    pub opis: String,
}

/// Dispatches an alert to the configured institution webhook with bounded retries for urgent reports.
pub async fn dispatch_institution_alert(
    http: &Client,
    webhook_url: Option<&str>,
    payload: AlertPayload,
) {
    info!(
        report_id = %payload.report_id,
        kategorija = %payload.kategorija,
        prioritet = %payload.prioritet,
        institucija = %payload.institucija,
        "Routing report notification to BiH authority"
    );

    let Some(url) = webhook_url else {
        return;
    };

    // Only escalate urgent or emergency categories via webhook
    let is_urgent = matches!(payload.prioritet.as_str(), "visok" | "kritican")
        || matches!(
            payload.kategorija.as_str(),
            "pozar" | "poplava" | "zemljotres" | "kliziste"
        );
    if !is_urgent {
        return;
    }

    for attempt in 1..=3u8 {
        match http
            .post(url)
            .timeout(Duration::from_secs(6))
            .json(&payload)
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => {
                info!(report_id = %payload.report_id, attempt, "Institution webhook delivered");
                return;
            }
            Ok(resp) => {
                warn!(
                    report_id = %payload.report_id,
                    attempt,
                    status = %resp.status(),
                    "Institution webhook returned non-success status"
                );
            }
            Err(err) => {
                warn!(
                    report_id = %payload.report_id,
                    attempt,
                    error = %err,
                    "Institution webhook request failed"
                );
            }
        }
        tokio::time::sleep(Duration::from_millis(250 * u64::from(attempt))).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_all_six_categories() {
        for cat in [
            "rupa",
            "pozar",
            "poplava",
            "zemljotres",
            "kliziste",
            "infrastruktura",
        ] {
            assert!(institution_for_category(cat).is_some());
        }
        assert!(institution_for_category("nepoznato").is_none());
    }
}

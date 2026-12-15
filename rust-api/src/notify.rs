use reqwest::Client;
use serde::Serialize;
use std::time::Duration;
use tracing::{info, warn};

#[derive(Debug, Clone, Copy, Serialize)]
pub struct InstitutionInfo {
    pub naziv: &'static str,
    pub opis: &'static str,
}

#[derive(Debug, Clone)]
pub struct EmailDispatchConfig {
    pub resend_api_key: String,
    pub from_email: String,
    pub to_email: String,
}

/// Maps BiH disaster/infrastructure report categories to responsible authorities.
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

pub fn escape_html(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

/// Dispatches urgent alerts to optional webhook and optional Resend email API with bounded retries.
pub async fn dispatch_institution_alert(
    http: &Client,
    webhook_url: Option<&str>,
    email_cfg: Option<&EmailDispatchConfig>,
    payload: AlertPayload,
) {
    info!(
        report_id = %payload.report_id,
        kategorija = %payload.kategorija,
        prioritet = %payload.prioritet,
        institucija = %payload.institucija,
        "Routing report notification to BiH authority"
    );

    let is_urgent = matches!(payload.prioritet.as_str(), "visok" | "kritican")
        || matches!(
            payload.kategorija.as_str(),
            "pozar" | "poplava" | "zemljotres" | "kliziste"
        );
    if !is_urgent {
        return;
    }

    if let Some(url) = webhook_url {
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
                    break;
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

    if let Some(email) = email_cfg {
        let html_body = format!(
            "<h2>Hitna prijava — Prijavi Problem BiH</h2>\
             <p><strong>Kategorija:</strong> {}</p>\
             <p><strong>Prioritet:</strong> {}</p>\
             <p><strong>Nadležna institucija:</strong> {}</p>\
             <p><strong>Lokacija:</strong> {:.5}, {:.5}</p>\
             <p><strong>Opis:</strong><br/>{}</p>\
             <p><small>ID prijave: {}</small></p>",
            escape_html(&payload.kategorija),
            escape_html(&payload.prioritet),
            escape_html(&payload.institucija),
            payload.latitude,
            payload.longitude,
            escape_html(&payload.opis),
            escape_html(&payload.report_id),
        );

        let body = serde_json::json!({
            "from": email.from_email,
            "to": [email.to_email],
            "subject": format!("[Prijavi Problem BiH] {} ({})", payload.kategorija, payload.prioritet),
            "html": html_body,
        });

        for attempt in 1..=3u8 {
            match http
                .post("https://api.resend.com/emails")
                .timeout(Duration::from_secs(8))
                .bearer_auth(&email.resend_api_key)
                .json(&body)
                .send()
                .await
            {
                Ok(resp) if resp.status().is_success() => {
                    info!(report_id = %payload.report_id, attempt, "Resend alert email delivered");
                    break;
                }
                Ok(resp) => {
                    warn!(
                        report_id = %payload.report_id,
                        attempt,
                        status = %resp.status(),
                        "Resend API returned non-success status"
                    );
                }
                Err(err) => {
                    warn!(
                        report_id = %payload.report_id,
                        attempt,
                        error = %err,
                        "Resend API request failed"
                    );
                }
            }
            tokio::time::sleep(Duration::from_millis(300 * u64::from(attempt))).await;
        }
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

    #[test]
    fn escapes_html_in_email_bodies() {
        assert_eq!(
            escape_html("<script>alert(\"x\") & 'y'</script>"),
            "&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;"
        );
    }
}

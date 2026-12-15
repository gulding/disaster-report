/// Pure-Rust, zero-regex Bosnian PII detector (JMBG with Mod-11 checksum + BiH phone numbers).

pub fn is_valid_jmbg(digits: &str) -> bool {
    let bytes = digits.as_bytes();
    if bytes.len() != 13 || !bytes.iter().all(|b| b.is_ascii_digit()) {
        return false;
    }

    let d: Vec<u32> = bytes.iter().map(|b| u32::from(b - b'0')).collect();
    let day = d[0] * 10 + d[1];
    let month = d[2] * 10 + d[3];

    if !(1..=31).contains(&day) || !(1..=12).contains(&month) {
        return false;
    }
    if matches!(month, 4 | 6 | 9 | 11) && day > 30 {
        return false;
    }
    if month == 2 && day > 29 {
        return false;
    }

    let sum = 7 * (d[0] + d[6])
        + 6 * (d[1] + d[7])
        + 5 * (d[2] + d[8])
        + 4 * (d[3] + d[9])
        + 3 * (d[4] + d[10])
        + 2 * (d[5] + d[11]);

    let rem = 11 - (sum % 11);
    let expected = if rem >= 10 { 0 } else { rem };
    d[12] == expected
}

fn is_bih_area_prefix(prefix: &str) -> bool {
    if prefix.len() != 2 || !prefix.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    let val: u8 = prefix.parse().unwrap_or(0);
    (60..=67).contains(&val) || (30..=39).contains(&val) || val == 49 || (50..=59).contains(&val)
}

fn contains_bih_phone(text: &str) -> bool {
    let bytes = text.as_bytes();
    let len = bytes.len();
    let mut i = 0;

    while i < len {
        let prev_is_digit = i > 0 && bytes[i - 1].is_ascii_digit();
        if prev_is_digit {
            i += 1;
            continue;
        }

        // Match optional country code (+387 / 00387) or local leading 0
        let mut cursor = if bytes[i..].starts_with(b"+387") {
            i + 4
        } else if bytes[i..].starts_with(b"00387") {
            i + 5
        } else if bytes[i] == b'0' {
            i + 1
        } else {
            i += 1;
            continue;
        };

        // Allow at most one separator between country code and area prefix
        if cursor < len && matches!(bytes[cursor], b' ' | b'-' | b'/' | b'.') {
            cursor += 1;
        }

        if cursor + 2 > len {
            i += 1;
            continue;
        }
        let valid_prefix = std::str::from_utf8(&bytes[cursor..cursor + 2])
            .map(is_bih_area_prefix)
            .unwrap_or(false);
        if !valid_prefix {
            i += 1;
            continue;
        }
        cursor += 2;

        // Collect subscriber digits allowing single separators (` `, `-`, `/`, `.`)
        let mut subscriber_digits = 0usize;
        let mut last_was_sep = false;
        while cursor < len {
            let b = bytes[cursor];
            if b.is_ascii_digit() {
                subscriber_digits += 1;
                last_was_sep = false;
                cursor += 1;
            } else if matches!(b, b' ' | b'-' | b'/' | b'.') && !last_was_sep {
                last_was_sep = true;
                cursor += 1;
            } else {
                break;
            }
        }

        if (6..=7).contains(&subscriber_digits) {
            return true;
        }

        i += 1;
    }

    false
}

/// Scans public report descriptions for accidental Bosnian JMBG or phone numbers.
pub fn detect_pii(text: &str) -> Option<&'static str> {
    let bytes = text.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i].is_ascii_digit() {
            let start = i;
            while i < bytes.len() && bytes[i].is_ascii_digit() {
                i += 1;
            }
            let is_jmbg = (i - start == 13)
                && std::str::from_utf8(&bytes[start..i])
                    .map(is_valid_jmbg)
                    .unwrap_or(false);
            if is_jmbg {
                return Some(
                    "Radi zaštite vaše privatnosti, opis ne smije sadržavati JMBG broj.",
                );
            }
        } else {
            i += 1;
        }
    }

    if contains_bih_phone(text) {
        return Some("Radi zaštite vaše privatnosti, opis ne smije sadržavati broj telefona.");
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_jmbg_mod11_checksum() {
        assert!(is_valid_jmbg("1505995175000"));
        assert!(is_valid_jmbg("0101990170011"));
        assert!(!is_valid_jmbg("1505995175001"));
        assert!(!is_valid_jmbg("3515995175000"));
        assert!(!is_valid_jmbg("9999999999999"));
    }

    #[test]
    fn detects_jmbg_and_bih_phones_without_false_positives() {
        assert!(detect_pii("Moj JMBG je 1505995175000, javite se").is_some());
        assert!(detect_pii("Pozovite +387 61 123 456").is_some());
        assert!(detect_pii("Kontakt 062/555-888").is_some());
        assert!(detect_pii("Fiksni 033-123-456").is_some());
        assert!(detect_pii("Rupa na magistrali M-17 kod broja 42, 15.12.2026.").is_none());
        assert!(detect_pii("Serijski broj stuba 9999999999999").is_none());
    }
}

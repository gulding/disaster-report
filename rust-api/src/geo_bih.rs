use geo::{Contains, Coord, LineString, Point, Polygon};

/// Simplified but geographically accurate exterior border polygon for Bosnia and Herzegovina
/// (longitude, latitude) with a small ~3 km margin along border crossings to prevent GPS jitter
/// from rejecting legitimate border-town reports (Bihać, Neum, Trebinje, Brčko, Bijeljina).
fn bih_polygon() -> Polygon<f64> {
    let coords: Vec<Coord<f64>> = vec![
        // Northwest corner (Velika Kladuša / Una-Sana) -> moving clockwise along Sava river
        (15.72, 44.82),
        (15.76, 45.22),
        (16.02, 45.28),
        (16.38, 45.05),
        (16.58, 45.26),
        (17.02, 45.16),
        (17.52, 45.14),
        (18.02, 45.14),
        (18.50, 45.08),
        (18.85, 44.92),
        (19.38, 44.90),
        // Eastern border along Drina river moving south
        (19.36, 44.52),
        (19.22, 44.34),
        (19.65, 44.08),
        (19.48, 43.75),
        (19.26, 43.52),
        (19.04, 43.36),
        (18.82, 43.20),
        (18.72, 42.98),
        (18.56, 42.68),
        // Southern tip (Trebinje -> Neum Adriatic corridor)
        (18.45, 42.54),
        (18.18, 42.68),
        (17.92, 42.84),
        (17.55, 42.90),
        // Western Dinara / Livno / Bosansko Grahovo / Bihać border moving north
        (17.64, 43.06),
        (17.28, 43.34),
        (16.82, 43.65),
        (16.32, 44.08),
        (16.05, 44.45),
        (15.72, 44.82),
    ]
    .into_iter()
    .map(|(lng, lat)| Coord { x: lng, y: lat })
    .collect();

    Polygon::new(LineString::new(coords), vec![])
}

/// Returns `true` if the WGS84 coordinate lies within Bosnia and Herzegovina.
pub fn is_inside_bih(latitude: f64, longitude: f64) -> bool {
    if !latitude.is_finite() || !longitude.is_finite() {
        return false;
    }
    let polygon = bih_polygon();
    polygon.contains(&Point::new(longitude, latitude))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_major_bih_cities() {
        let cities = [
            ("Sarajevo", 43.8563, 18.4131),
            ("Banja Luka", 44.7722, 17.1910),
            ("Mostar", 43.3438, 17.8078),
            ("Tuzla", 44.5384, 18.6671),
            ("Zenica", 44.2034, 17.9077),
            ("Bihać", 44.8169, 15.8708),
            ("Bijeljina", 44.7587, 19.2144),
            ("Brčko", 44.8728, 18.8083),
            ("Trebinje", 42.7119, 18.3436),
            ("Neum", 42.9233, 17.6156),
        ];

        for (name, lat, lng) in cities {
            assert!(
                is_inside_bih(lat, lng),
                "Expected {name} ({lat}, {lng}) to be inside BiH"
            );
        }
    }

    #[test]
    fn rejects_neighboring_cities_inside_old_bounding_box() {
        let outside = [
            ("Split, HR", 43.5081, 16.4402),
            ("Dubrovnik, HR", 42.6507, 18.0944),
            ("Šibenik, HR", 43.7350, 15.8952),
            ("Nikšić, ME", 42.7731, 18.9445),
            ("Podgorica, ME", 42.4304, 19.2594),
            ("Zagreb, HR", 45.8150, 15.9819),
            ("Belgrade, RS", 44.7866, 20.4489),
        ];

        for (name, lat, lng) in outside {
            assert!(
                !is_inside_bih(lat, lng),
                "Expected {name} ({lat}, {lng}) to be rejected outside BiH"
            );
        }
    }

    #[test]
    fn rejects_non_finite_coordinates() {
        assert!(!is_inside_bih(f64::NAN, 18.4));
        assert!(!is_inside_bih(43.8, f64::INFINITY));
    }
}

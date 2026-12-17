import type { Report, ReportCategoryId } from '../constants/Categories';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface NearbyDuplicate {
  report: Report;
  distanceMeters: number;
}

export type MapClusterItem =
  | {
      kind: 'single';
      id: string;
      report: Report;
    }
  | {
      kind: 'cluster';
      id: string;
      latitude: number;
      longitude: number;
      count: number;
      reports: Report[];
    };

export interface GeocodedAddress {
  adresa: string;
  opcina: string | null;
}

const EARTH_RADIUS_M = 6_371_000;

export function distanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function findNearbyDuplicates(
  reports: Report[],
  category: ReportCategoryId,
  location: LatLng,
  radiusMeters = 150
): NearbyDuplicate[] {
  const matches: NearbyDuplicate[] = [];
  for (const report of reports) {
    if (report.status === 'rijeseno') continue;
    if (report.kategorija !== category) continue;
    const dist = distanceMeters(location, {
      latitude: report.latitude,
      longitude: report.longitude,
    });
    if (dist <= radiusMeters) {
      matches.push({ report, distanceMeters: Math.round(dist) });
    }
  }
  matches.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return matches.slice(0, 3);
}

export function zoomFromLongitudeDelta(longitudeDelta: number): number {
  if (!Number.isFinite(longitudeDelta) || longitudeDelta <= 0) return 10;
  return Math.max(4, Math.min(18, Math.round(Math.log2(360 / longitudeDelta))));
}

export function clusterMapReports(reports: Report[], zoom: number): MapClusterItem[] {
  if (zoom >= 14 || reports.length <= 1) {
    return reports.map((report) => ({
      kind: 'single',
      id: report.id,
      report,
    }));
  }

  const clampedZoom = Math.max(5, Math.min(13, zoom));
  const cellSizeDeg = 42 / Math.pow(2, clampedZoom);
  const buckets = new Map<string, Report[]>();

  for (const report of reports) {
    const gx = Math.floor(report.latitude / cellSizeDeg);
    const gy = Math.floor(report.longitude / cellSizeDeg);
    const key = `${gx}:${gy}`;
    const list = buckets.get(key);
    if (list) {
      list.push(report);
    } else {
      buckets.set(key, [report]);
    }
  }

  const items: MapClusterItem[] = [];
  for (const [key, group] of buckets.entries()) {
    if (group.length === 1) {
      items.push({ kind: 'single', id: group[0].id, report: group[0] });
    } else {
      let sumLat = 0;
      let sumLng = 0;
      for (const r of group) {
        sumLat += r.latitude;
        sumLng += r.longitude;
      }
      items.push({
        kind: 'cluster',
        id: `cluster-${key}-${group.length}`,
        latitude: sumLat / group.length,
        longitude: sumLng / group.length,
        count: group.length,
        reports: group,
      });
    }
  }
  return items;
}

interface NominatimResponse {
  display_name?: string;
  address?: {
    road?: string;
    pedestrian?: string;
    footway?: string;
    house_number?: string;
    neighbourhood?: string;
    suburb?: string;
    village?: string;
    town?: string;
    city?: string;
    municipality?: string;
    county?: string;
  };
}

export function parseNominatimAddress(data: NominatimResponse | null): GeocodedAddress | null {
  if (!data) return null;
  const a = data.address;
  if (!a) {
    const fallback = data.display_name?.split(',').slice(0, 2).join(', ').trim();
    return fallback ? { adresa: fallback.slice(0, 180), opcina: null } : null;
  }

  const streetBase = a.road || a.pedestrian || a.footway || a.neighbourhood || a.suburb || '';
  const street = streetBase
    ? a.house_number
      ? `${streetBase} ${a.house_number}`
      : streetBase
    : '';
  const locality = a.city || a.town || a.village || a.municipality || a.county || '';
  const rawOpcina = a.municipality || a.city || a.town || a.village || a.county || null;
  const opcina = rawOpcina ? rawOpcina.replace(/^(Općina|Opština|Grad)\s+/i, '').trim() : null;

  const parts = [street, locality].filter((p) => Boolean(p && p.trim()));
  const uniqueParts = parts.filter((p, idx) => parts.indexOf(p) === idx);
  const adresa =
    uniqueParts.join(', ') ||
    data.display_name?.split(',').slice(0, 2).join(', ').trim() ||
    '';

  if (!adresa && !opcina) return null;
  return {
    adresa: adresa.slice(0, 180),
    opcina: opcina ? opcina.slice(0, 90) : null,
  };
}

const geocodeCache = new Map<string, GeocodedAddress | null>();

export async function reverseGeocodeBiH(
  latitude: number,
  longitude: number
): Promise<GeocodedAddress | null> {
  const cacheKey = `${latitude.toFixed(4)},${longitude.toFixed(4)}`;
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey) ?? null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      latitude.toFixed(6)
    )}&lon=${encodeURIComponent(longitude.toFixed(6))}&zoom=18&accept-language=bs,hr,sr,en`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'PrijaviProblemBiH/1.1 (+https://github.com/gulding/disaster-report)',
      },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as NominatimResponse;
    const parsed = parseNominatimAddress(json);
    geocodeCache.set(cacheKey, parsed);
    return parsed;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

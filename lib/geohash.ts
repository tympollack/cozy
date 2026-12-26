/**
 * Pure TypeScript geohash encoder.
 * Used SERVER-SIDE ONLY during post upload.
 * Raw lat/lng values NEVER leave this module or the server action.
 *
 * Precision 4 → ~45km × 45km cell — enough for general area without
 * exposing a user's neighbourhood or street.
 */

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

export const GEOHASH_PUBLIC_PRECISION = 4;

/**
 * Encode a latitude/longitude pair into a geohash string.
 * @param lat  Latitude  (-90  to  90)
 * @param lng  Longitude (-180 to 180)
 * @param precision  Length of resulting hash (default 4 ≈ 45km cell)
 */
export function encodeGeohash(
  lat: number,
  lng: number,
  precision = GEOHASH_PUBLIC_PRECISION
): string {
  let idx = 0;
  let bit = 0;
  let evenBit = true;
  let geohash = '';

  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;

  while (geohash.length < precision) {
    if (evenBit) {
      // Bisect E–W longitude
      const lngMid = (lngMin + lngMax) / 2;
      if (lng >= lngMid) {
        idx = idx * 2 + 1;
        lngMin = lngMid;
      } else {
        idx = idx * 2;
        lngMax = lngMid;
      }
    } else {
      // Bisect N–S latitude
      const latMid = (latMin + latMax) / 2;
      if (lat >= latMid) {
        idx = idx * 2 + 1;
        latMin = latMid;
      } else {
        idx = idx * 2;
        latMax = latMid;
      }
    }
    evenBit = !evenBit;

    if (++bit === 5) {
      geohash += BASE32[idx];
      bit = 0;
      idx = 0;
    }
  }

  return geohash;
}

/**
 * Validates raw GPS coordinates and strictly obfuscates them into a
 * 4-character public Geohash (~45km cell).
 */
export function obfuscateCoordinatesToGeohash4(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new RangeError('Latitude must be a finite number between -90 and 90.');
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new RangeError('Longitude must be a finite number between -180 and 180.');
  }
  return encodeGeohash(lat, lng, GEOHASH_PUBLIC_PRECISION);
}

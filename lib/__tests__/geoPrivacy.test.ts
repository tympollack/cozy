import { describe, it, expect } from 'vitest';
import {
  GEOHASH_PUBLIC_PRECISION,
  encodeGeohash,
  obfuscateCoordinatesToGeohash4,
} from '@/lib/geohash';

describe('geohash privacy obfuscation', () => {
  it('truncates coordinates strictly to a 4-character base32 Geohash', () => {
    const samples: Array<[number, number, string]> = [
      [37.7749, -122.4194, '9q8y'], // San Francisco
      [40.7128, -74.006, 'dr5r'],   // New York City
      [51.5074, -0.1278, 'gcpv'],   // London
      [-33.8688, 151.2093, 'r3gx'], // Sydney
      [0, 0, 's000'],               // Null Island
    ];

    for (const [lat, lng, expected] of samples) {
      const hash = obfuscateCoordinatesToGeohash4(lat, lng);
      expect(hash).toHaveLength(GEOHASH_PUBLIC_PRECISION);
      expect(hash).toMatch(/^[0-9bcdefghjkmnpqrstuvwxyz]{4}$/);
      expect(hash).toBe(expected);
      expect(hash).not.toContain('.');
      if (lat !== 0) expect(hash).not.toContain(String(lat));
      if (lng !== 0) expect(hash).not.toContain(String(lng));
    }
  });

  it('defaults encodeGeohash to precision 4 and supports explicit precision', () => {
    expect(encodeGeohash(37.7749, -122.4194)).toBe('9q8y');
    expect(encodeGeohash(37.7749, -122.4194, 6)).toBe('9q8yyk');
  });

  it('maps boundary coordinates safely within valid range', () => {
    expect(obfuscateCoordinatesToGeohash4(-90, -180)).toHaveLength(4);
    expect(obfuscateCoordinatesToGeohash4(90, 180)).toHaveLength(4);
  });

  it('rejects out-of-range and non-finite coordinates', () => {
    expect(() => obfuscateCoordinatesToGeohash4(91, 0)).toThrow(RangeError);
    expect(() => obfuscateCoordinatesToGeohash4(-91, 0)).toThrow(RangeError);
    expect(() => obfuscateCoordinatesToGeohash4(Number.NaN, 0)).toThrow(RangeError);
    expect(() => obfuscateCoordinatesToGeohash4(0, 181)).toThrow(RangeError);
    expect(() => obfuscateCoordinatesToGeohash4(0, -181)).toThrow(RangeError);
    expect(() => obfuscateCoordinatesToGeohash4(0, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

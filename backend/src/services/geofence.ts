import db from '../config/db.js';

/**
 * Haversine formula: returns distance in meters between two GPS coordinates.
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export interface GeofenceResult {
  allowed: boolean;
  status: 'verified' | 'outside_radius' | 'gps_unavailable' | 'spoof_suspected';
  distanceMeters: number | null;
  officeId: number | null;
  officeName: string | null;
  reason: string;
}

export async function verifyEmployeeLocation(params: {
  employeeId: number;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  requireGps: boolean;
  maxAccuracyMeters: number;
}): Promise<GeofenceResult> {
  const offices = await db('office_locations').where({ is_active: true }).orderBy('is_primary', 'desc');
  if (offices.length === 0) {
    return {
      allowed: false,
      status: 'gps_unavailable',
      distanceMeters: null,
      officeId: null,
      officeName: null,
      reason: 'No active office location is configured by Admin.',
    };
  }

  if (!params.requireGps) {
    return {
      allowed: true,
      status: 'verified',
      distanceMeters: 0,
      officeId: offices[0].id,
      officeName: offices[0].name,
      reason: 'GPS verification disabled by Admin policy.',
    };
  }

  const { latitude, longitude, accuracy } = params;
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    Number.isNaN(latitude) ||
    Number.isNaN(longitude) ||
    (latitude === 0 && longitude === 0) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return {
      allowed: false,
      status: 'gps_unavailable',
      distanceMeters: null,
      officeId: offices[0].id,
      officeName: offices[0].name,
      reason: 'GPS location is unavailable or permission was denied. Please enable location services.',
    };
  }

  // Basic spoofing / accuracy heuristic: reject extremely poor accuracy if configured
  if (typeof accuracy === 'number' && accuracy > Math.max(params.maxAccuracyMeters, 500)) {
    return {
      allowed: false,
      status: 'spoof_suspected',
      distanceMeters: null,
      officeId: offices[0].id,
      officeName: offices[0].name,
      reason: `Location accuracy (${Math.round(accuracy)}m) is too low to verify office presence.`,
    };
  }

  // Impossible travel speed check against last location log within 10 minutes
  const lastLog = await db('attendance_location_logs')
    .where({ employee_id: params.employeeId })
    .whereNotNull('latitude')
    .whereNotNull('longitude')
    .orderBy('created_at', 'desc')
    .first();

  if (lastLog && lastLog.created_at) {
    const elapsedSec = (Date.now() - new Date(lastLog.created_at).getTime()) / 1000;
    if (elapsedSec > 5 && elapsedSec < 600) {
      const jumpMeters = calculateDistanceMeters(
        Number(lastLog.latitude),
        Number(lastLog.longitude),
        latitude,
        longitude
      );
      const speedMps = jumpMeters / elapsedSec;
      // > 150 m/s (~540 km/h) in under 10 mins strongly suggests GPS spoofing
      if (jumpMeters > 5000 && speedMps > 150) {
        return {
          allowed: false,
          status: 'spoof_suspected',
          distanceMeters: jumpMeters,
          officeId: offices[0].id,
          officeName: offices[0].name,
          reason: 'Suspicious location jump detected. Attendance blocked for security review.',
        };
      }
    }
  }

  // Find closest active office
  let closestOffice = offices[0];
  let minDistance = Infinity;
  for (const office of offices) {
    const d = calculateDistanceMeters(latitude, longitude, Number(office.latitude), Number(office.longitude));
    if (d < minDistance) {
      minDistance = d;
      closestOffice = office;
    }
  }

  const allowedRadius = Number(closestOffice.radius_meters || 100);
  if (minDistance <= allowedRadius) {
    return {
      allowed: true,
      status: 'verified',
      distanceMeters: minDistance,
      officeId: closestOffice.id,
      officeName: closestOffice.name,
      reason: `Verified within ${Math.round(minDistance)}m of ${closestOffice.name} (allowed: ${allowedRadius}m).`,
    };
  }

  return {
    allowed: false,
    status: 'outside_radius',
    distanceMeters: minDistance,
    officeId: closestOffice.id,
    officeName: closestOffice.name,
    reason: `You are outside the authorized office location (${Math.round(minDistance)}m away; allowed radius: ${allowedRadius}m). Attendance cannot be marked.`,
  };
}

import { env } from '../config/env.js';
import type { GeoPoint } from '../models/constants.js';
import type { IRoadSegment } from '../models/RoadSegment.js';

export interface ComputedRoute {
  waypoints: GeoPoint[];
  distanceKm: number;
  estimatedMinutes: number;
  riskScore: number;
  routeSource: 'osrm_live' | 'simulated_graph' | 'fallback_haversine';
  safetyStatus: 'unverified' | 'simulated_safe' | 'simulated_hazard' | 'blocked';
  confidenceLabel: string;
  avoidedSegments: string[];
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const q =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q));
}

function pointToSegmentDistanceKm(p: GeoPoint, a: GeoPoint, b: GeoPoint): number {
  const mid: GeoPoint = { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2 };
  return Math.min(haversineKm(p, a), haversineKm(p, b), haversineKm(p, mid));
}

function routeIntersectsSegment(origin: GeoPoint, dest: GeoPoint, seg: IRoadSegment): boolean {
  const midRoute: GeoPoint = { lat: (origin.lat + dest.lat) / 2, lng: (origin.lng + dest.lng) / 2 };
  const q1: GeoPoint = { lat: (origin.lat + midRoute.lat) / 2, lng: (origin.lng + midRoute.lng) / 2 };
  const q3: GeoPoint = { lat: (midRoute.lat + dest.lat) / 2, lng: (midRoute.lng + dest.lng) / 2 };
  const thresholdKm = 2.6;
  return (
    pointToSegmentDistanceKm(midRoute, seg.from, seg.to) < thresholdKm ||
    pointToSegmentDistanceKm(q1, seg.from, seg.to) < thresholdKm ||
    pointToSegmentDistanceKm(q3, seg.from, seg.to) < thresholdKm
  );
}

export async function computeSafeRoute(
  origin: GeoPoint,
  dest: GeoPoint,
  roadSegments: IRoadSegment[],
  vehicleSpeedKmh: number,
  weatherHazardScore: number,
  avoidHazards = true
): Promise<ComputedRoute> {
  const directKm = Math.max(0.8, haversineKm(origin, dest));
  const roadMultiplier = 1.24; // urban road curvature factor

  // Try optional OSRM live geometry first if enabled
  let osrmCoords: GeoPoint[] | null = null;
  let osrmDistanceKm: number | null = null;
  if (env.enableLiveRouting) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=simplified&geometries=geojson`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as {
          routes?: { distance: number; geometry: { coordinates: [number, number][] } }[];
        };
        if (json.routes?.[0]) {
          osrmDistanceKm = Number((json.routes[0].distance / 1000).toFixed(2));
          osrmCoords = json.routes[0].geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
        }
      }
    } catch {
      osrmCoords = null;
    }
  }

  // Identify simulated road hazards intersecting the corridor
  const intersecting = roadSegments.filter((seg) => routeIntersectsSegment(origin, dest, seg));
  const blockedOrFlooded = intersecting.filter((s) => s.status === 'blocked' || s.status === 'flooded');
  const congested = intersecting.filter((s) => s.status === 'congested');

  let waypoints: GeoPoint[];
  let distanceKm = osrmDistanceKm ?? Number((directKm * roadMultiplier).toFixed(2));
  const avoidedSegments: string[] = [];

  if (avoidHazards && blockedOrFlooded.length > 0) {
    // Compute a deterministic perpendicular bypass waypoint around the blocked corridor
    const hazard = blockedOrFlooded[0];
    const mid: GeoPoint = {
      lat: (origin.lat + dest.lat) / 2,
      lng: (origin.lng + dest.lng) / 2,
    };
    const dLat = dest.lat - origin.lat;
    const dLng = dest.lng - origin.lng;
    const norm = Math.sqrt(dLat * dLat + dLng * dLng) || 0.01;
    // Offset perpendicular (~3.2 km bypass)
    const offset = 0.032;
    const bypassA: GeoPoint = {
      lat: Number((mid.lat + (-dLng / norm) * offset).toFixed(5)),
      lng: Number((mid.lng + (dLat / norm) * offset).toFixed(5)),
    };
    const bypassB: GeoPoint = {
      lat: Number((mid.lat - (-dLng / norm) * offset).toFixed(5)),
      lng: Number((mid.lng - (dLat / norm) * offset).toFixed(5)),
    };
    const hazardMid: GeoPoint = {
      lat: (hazard.from.lat + hazard.to.lat) / 2,
      lng: (hazard.from.lng + hazard.to.lng) / 2,
    };
    const chosenBypass = haversineKm(bypassA, hazardMid) > haversineKm(bypassB, hazardMid) ? bypassA : bypassB;

    waypoints = [origin, chosenBypass, dest];
    distanceKm = Number(((haversineKm(origin, chosenBypass) + haversineKm(chosenBypass, dest)) * 1.15).toFixed(2));
    blockedOrFlooded.forEach((s) => avoidedSegments.push(s.name));
  } else if (osrmCoords && osrmCoords.length >= 2) {
    waypoints = osrmCoords;
  } else {
    const mid1: GeoPoint = {
      lat: Number((origin.lat + (dest.lat - origin.lat) * 0.35 + 0.004).toFixed(5)),
      lng: Number((origin.lng + (dest.lng - origin.lng) * 0.35 - 0.003).toFixed(5)),
    };
    const mid2: GeoPoint = {
      lat: Number((origin.lat + (dest.lat - origin.lat) * 0.68 - 0.003).toFixed(5)),
      lng: Number((origin.lng + (dest.lng - origin.lng) * 0.68 + 0.004).toFixed(5)),
    };
    waypoints = [origin, mid1, mid2, dest];
  }

  // Calculate risk score & ETA
  const baseWeatherPenalty = Math.round(weatherHazardScore * 0.25);
  const hazardPenalty =
    avoidHazards && blockedOrFlooded.length > 0
      ? 14 + congested.length * 8
      : blockedOrFlooded.length * 38 + congested.length * 14;

  const riskScore = Math.min(98, Math.max(8, 10 + baseWeatherPenalty + hazardPenalty));
  const effectiveSpeed = Math.max(18, vehicleSpeedKmh * (1 - riskScore / 220));
  const estimatedMinutes = Math.max(8, Math.round((distanceKm / effectiveSpeed) * 60 + (avoidedSegments.length > 0 ? 5 : 0)));

  const routeSource: ComputedRoute['routeSource'] = osrmCoords
    ? 'osrm_live'
    : roadSegments.length > 0
      ? 'simulated_graph'
      : 'fallback_haversine';

  // Never claim real-world verified safe using simulated data
  let safetyStatus: ComputedRoute['safetyStatus'] = 'unverified';
  if (!avoidHazards && blockedOrFlooded.length > 0) {
    safetyStatus = 'blocked';
  } else if (congested.length > 0 || riskScore >= 55) {
    safetyStatus = 'simulated_hazard';
  } else if (routeSource === 'simulated_graph') {
    safetyStatus = 'simulated_safe';
  }

  const confidenceLabel =
    routeSource === 'osrm_live'
      ? 'OSRM live geometry + simulated hazard overlay (field passability unverified)'
      : 'Simulated road graph — passability based on simulation state, not verified field GPS';

  return {
    waypoints,
    distanceKm,
    estimatedMinutes,
    riskScore,
    routeSource,
    safetyStatus,
    confidenceLabel,
    avoidedSegments,
  };
}

import { describe, it, expect } from 'vitest';
import { haversineKm, computeSafeRoute } from '../src/services/routingService.js';
import { fetchWeatherTelemetry } from '../src/services/weatherService.js';
import { runDeterministicOptimization } from '../src/services/optimizationEngine.js';
import type { IRoadSegment } from '../src/models/RoadSegment.js';
import type { IEmergencyZone } from '../src/models/EmergencyZone.js';
import type { IWarehouse } from '../src/models/Warehouse.js';
import type { IVehicle } from '../src/models/Vehicle.js';

describe('ResQSwarm Core Algorithms & Resilience Unit Tests', () => {
  it('computes accurate Haversine distance between Vijayawada and Guntur', () => {
    const vja = { lat: 16.5062, lng: 80.648 };
    const gnt = { lat: 16.3067, lng: 80.4365 };
    const km = haversineKm(vja, gnt);
    expect(km).toBeGreaterThan(28);
    expect(km).toBeLessThan(35);
  });

  it('routes around simulated blocked corridors and never claims real-world verified safety', async () => {
    const blockedSeg = {
      segmentCode: 'RD-TEST',
      name: 'Flooded Approach',
      from: { lat: 16.512, lng: 80.625 },
      to: { lat: 16.52, lng: 80.61 },
      status: 'blocked',
      riskScore: 95,
    } as unknown as IRoadSegment;

    const route = await computeSafeRoute(
      { lat: 16.5175, lng: 80.6318 },
      { lat: 16.5205, lng: 80.6012 },
      [blockedSeg],
      40,
      65,
      true
    );

    expect(route.avoidedSegments).toContain('Flooded Approach');
    expect(route.waypoints.length).toBe(3);
    expect(route.confidenceLabel.toLowerCase()).toContain('simulated');
    expect(['simulated_safe', 'simulated_hazard', 'unverified']).toContain(route.safetyStatus);
  });

  it('provides simulation weather telemetry and fallback cleanly without API keys', async () => {
    const simWeather = await fetchWeatherTelemetry(16.5, 80.64, {
      rainfallMmHr: 90,
      windKmh: 85,
      condition: 'Cyclone Gusts',
    });
    expect(simWeather.source).toBe('simulated_weather');
    expect(simWeather.floodRiskLevel).toBe('Critical');
    expect(simWeather.hazardScore).toBeGreaterThanOrEqual(75);
  });

  it('enforces vehicle capacity constraints and computes real optimization improvements', async () => {
    const zones = [
      {
        zoneCode: 'Z1',
        name: 'Zone One',
        coordinates: { lat: 16.5205, lng: 80.6012 },
        population: 1000,
        vulnerablePopulation: 350,
        severityLevel: 'critical',
        severityScore: 95,
        accessStatus: 'restricted',
        medicalUrgencyScore: 90,
        requiredSupplies: {
          food: 500,
          drinking_water: 900,
          medicines: 100,
          first_aid_kits: 50,
          blankets: 100,
          rescue_equipment: 20,
          shelter_materials: 40,
          hygiene_kits: 80,
        },
        deliveredSupplies: {
          food: 0,
          drinking_water: 0,
          medicines: 0,
          first_aid_kits: 0,
          blankets: 0,
          rescue_equipment: 0,
          shelter_materials: 0,
          hygiene_kits: 0,
        },
      },
    ] as unknown as IEmergencyZone[];

    const warehouses = [
      {
        warehouseCode: 'WH1',
        name: 'Depot 1',
        location: { lat: 16.5175, lng: 80.6318 },
        operationalStatus: 'operational',
        inventory: {
          food: 1200,
          drinking_water: 2000,
          medicines: 400,
          first_aid_kits: 200,
          blankets: 300,
          rescue_equipment: 100,
          shelter_materials: 200,
          hygiene_kits: 300,
        },
      },
    ] as unknown as IWarehouse[];

    const vehicles = [
      {
        vehicleCode: 'V1',
        name: 'Tanker 1',
        type: 'water_tanker',
        capacityUnits: 800,
        speedKmh: 40,
        currentLocation: { lat: 16.5175, lng: 80.6318, label: 'WH1' },
        status: 'available',
        fuelPercent: 90,
      },
    ] as unknown as IVehicle[];

    const out = await runDeterministicOptimization({
      zones,
      warehouses,
      suppliers: [],
      vehicles,
      roadSegments: [],
      weatherHazardScore: 55,
      maxMissions: 5,
    });

    expect(out.proposedMissions).toHaveLength(1);
    expect(out.proposedMissions[0].totalUnits).toBeLessThanOrEqual(800);
    expect(out.comparison.after.totalDeliveryMinutes).toBeLessThanOrEqual(out.comparison.before.totalDeliveryMinutes);
    expect(out.comparison.after.peopleServed).toBeGreaterThan(0);
  });
});

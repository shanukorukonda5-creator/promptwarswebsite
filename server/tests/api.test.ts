import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { seedVijayawadaDataset } from '../src/seed/vijayawadaSeed.js';
import { createApp } from '../src/app.js';

const app = createApp();

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.ENABLE_LIVE_WEATHER = 'false';
  process.env.ENABLE_LIVE_ROUTING = 'false';
  await connectDatabase();
  await seedVijayawadaDataset(true);
});

afterAll(async () => {
  await disconnectDatabase();
});

describe('ResQSwarm Backend API & Multi-Agent Engine', () => {
  it('returns health check and Resilience Mode metadata', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.records.zones).toBe(8);
    expect(res.body.records.vehicles).toBe(20);
    expect(res.body.records.missions).toBe(15);
  });

  it('returns populated Vijayawada command dashboard metrics', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.kpis.peopleAffected).toBe(5000);
    expect(res.body.zones).toHaveLength(8);
    expect(res.body.supplyOverview).toHaveLength(8);
    expect(res.body.latestAgentRun.agents).toHaveLength(8);
  });

  it('activates the 8-agent emergency swarm and computes real optimization comparison', async () => {
    const res = await request(app).post('/api/agents/activate').send({ scenarioName: 'Test Flood Activation' });
    expect(res.status).toBe(200);
    expect(res.body.run.agents).toHaveLength(8);
    expect(res.body.run.generatedMissionCodes.length).toBeGreaterThan(0);
    const cmp = res.body.run.optimizationComparison;
    expect(cmp.after.totalDeliveryMinutes).toBeLessThanOrEqual(cmp.before.totalDeliveryMinutes);
    expect(cmp.after.averageRiskScore).toBeLessThanOrEqual(cmp.before.averageRiskScore);
  });

  it('enforces human approval gate before dispatching pending missions', async () => {
    const fleetRes = await request(app).get('/api/fleet/overview');
    const pending = fleetRes.body.missions.find((m: any) => m.status === 'pending_approval');
    expect(pending).toBeDefined();

    const approveRes = await request(app)
      .post(`/api/fleet/missions/${pending.missionCode}/approve`)
      .send({ approvedBy: 'QA Commander' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.mission.status).toBe('en_route');
    expect(approveRes.body.mission.humanApprovedBy).toBe('QA Commander');
  });

  it('runs Simulation Lab scenario and triggers dynamic disruption replanning', async () => {
    const simRes = await request(app).post('/api/simulations/run').send({
      scenarioId: 'cyclone',
      severityScore: 92,
      affectedPopulation: 6500,
      supplyMultiplier: 0.85,
      activeVehicleLimit: 16,
      blockedRoadCount: 3,
      rainfallMmHr: 88,
      windKmh: 96,
    });
    expect(simRes.status).toBe(200);
    expect(simRes.body.run.triggerType).toBe('simulation');
    expect(simRes.body.run.events.length).toBeGreaterThanOrEqual(7);

    const disruptRes = await request(app).post('/api/simulations/disruption').send({
      disruptionType: 'road_blockage',
      description: 'QA simulated bridge collapse',
    });
    expect(disruptRes.status).toBe(200);
    expect(disruptRes.body.replannedMissions.length).toBeGreaterThan(0);
    expect(disruptRes.body.replannedMissions[0].disruptionHistory.length).toBeGreaterThan(0);
  });

  it('validates supply mutations and exports CSV mission report', async () => {
    const orderRes = await request(app).post('/api/supply/orders').send({
      zoneCode: 'ZONE-A',
      priority: 'critical',
      category: 'medicines',
      quantity: 50,
    });
    expect(orderRes.status).toBe(201);

    const csvRes = await request(app).get('/api/reports/export/csv');
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('MissionCode,Zone,Priority');

    const dsRes = await request(app).get('/api/datasets/real');
    expect(dsRes.status).toBe(200);
    expect(dsRes.body.under10MbLimit).toBe(true);
    expect(dsRes.body.sizeBytes).toBeLessThan(10 * 1024 * 1024);
    expect(dsRes.body.nasaEonetEvents.length).toBeGreaterThan(0);
    expect(dsRes.body.usgsEarthquakes.length).toBeGreaterThan(0);
    expect(dsRes.body.vijayawadaFacilities.length).toBeGreaterThan(0);
  });
});

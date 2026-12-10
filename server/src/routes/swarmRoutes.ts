import { Router } from 'express';
import { z } from 'zod';
import { AgentRun } from '../models/AgentRun.js';
import { DemandForecast } from '../models/DemandForecast.js';
import { EmergencyZone } from '../models/EmergencyZone.js';
import { runSwarmOrchestration } from '../agents/swarmOrchestrator.js';
import { generateDemandForecasts } from '../services/forecastService.js';
import { triggerDynamicDisruptionReplan } from '../services/executionEngine.js';
import { seedVijayawadaDataset } from '../seed/vijayawadaSeed.js';
import { socketBus } from '../socket/socketBus.js';

export const swarmRouter = Router();

swarmRouter.get('/agents/status', async (_req, res) => {
  const runs = await AgentRun.find().sort({ createdAt: -1 }).limit(8);
  res.json({
    latestRun: runs[0] || null,
    history: runs,
  });
});

swarmRouter.post('/agents/activate', async (req, res, next) => {
  try {
    const scenarioName = typeof req.body?.scenarioName === 'string' ? req.body.scenarioName : undefined;
    const run = await runSwarmOrchestration({
      triggerType: 'manual_swarm',
      scenarioName,
    });
    res.json({ run });
  } catch (err) {
    next(err);
  }
});

swarmRouter.get('/forecasts', async (req, res) => {
  const horizon = Number(req.query.horizon || 12) as 6 | 12 | 24;
  const validHorizon = [6, 12, 24].includes(horizon) ? horizon : 12;
  const allLatest = await DemandForecast.find({ horizonHours: validHorizon }).sort({ shortageRiskScore: -1 });
  // Deduplicate by zoneCode keeping newest
  const byZone = new Map<string, typeof allLatest[number]>();
  for (const f of allLatest) {
    if (!byZone.has(f.zoneCode) || f.generatedAt > byZone.get(f.zoneCode)!.generatedAt) {
      byZone.set(f.zoneCode, f);
    }
  }
  const latestRun = await AgentRun.findOne().sort({ createdAt: -1 });
  res.json({
    horizonHours: validHorizon,
    forecasts: Array.from(byZone.values()),
    optimizationComparison: latestRun?.optimizationComparison ?? null,
  });
});

swarmRouter.post('/forecasts/refresh', async (_req, res) => {
  const zones = await EmergencyZone.find();
  const created = await generateDemandForecasts(zones, [6, 12, 24]);
  res.json({ count: created.length, generatedAt: new Date().toISOString() });
});

export const SIMULATION_SCENARIOS = [
  {
    id: 'urban_flood',
    name: 'Severe Urban Flooding (Krishna River Surge)',
    description: 'Rapid barrage discharge inundating Bhavanipuram, Ibrahimpatnam, and low-lying Vijayawada wards.',
    defaults: { severityScore: 90, affectedPopulation: 6200, supplyMultiplier: 0.9, activeVehicleLimit: 16, blockedRoadCount: 2, rainfallMmHr: 68, windKmh: 48 },
  },
  {
    id: 'cyclone',
    name: 'Cyclone Approaching Coastal Corridor',
    description: 'Category-3 cyclonic gale impacting Machilipatnam-Kankipadu approaches with severe wind and rainfall.',
    defaults: { severityScore: 94, affectedPopulation: 7500, supplyMultiplier: 0.85, activeVehicleLimit: 15, blockedRoadCount: 3, rainfallMmHr: 92, windKmh: 105 },
  },
  {
    id: 'earthquake',
    name: 'Earthquake Damaging Road Infrastructure',
    description: 'Structural bridge closures isolating western & canal zones, requiring trauma kits and bypass routing.',
    defaults: { severityScore: 88, affectedPopulation: 5400, supplyMultiplier: 0.95, activeVehicleLimit: 14, blockedRoadCount: 4, rainfallMmHr: 12, windKmh: 18 },
  },
  {
    id: 'supply_disruption',
    name: 'Major Supply Chain & Medicine Shortage',
    description: 'Regional depot stockout reducing central medicine & drinking water reserves by 60%.',
    defaults: { severityScore: 82, affectedPopulation: 5000, supplyMultiplier: 0.55, activeVehicleLimit: 16, blockedRoadCount: 1, rainfallMmHr: 32, windKmh: 30, unexpectedShortageCategory: 'medicines' },
  },
  {
    id: 'multi_hazard',
    name: 'Multi-Region Concurrent Emergencies',
    description: 'Simultaneous flooding, blocked arterial corridors, and supply depletion across all 8 emergency zones.',
    defaults: { severityScore: 96, affectedPopulation: 8200, supplyMultiplier: 0.75, activeVehicleLimit: 18, blockedRoadCount: 3, rainfallMmHr: 84, windKmh: 76, unexpectedShortageCategory: 'drinking_water' },
  },
];

swarmRouter.get('/simulations/scenarios', (_req, res) => {
  res.json({ scenarios: SIMULATION_SCENARIOS });
});

const runSimSchema = z.object({
  scenarioId: z.enum(['urban_flood', 'cyclone', 'earthquake', 'supply_disruption', 'multi_hazard']),
  scenarioName: z.string().optional(),
  severityScore: z.number().min(20).max(100),
  affectedPopulation: z.number().min(500).max(50000),
  supplyMultiplier: z.number().min(0.2).max(2.0),
  activeVehicleLimit: z.number().int().min(4).max(20),
  blockedRoadCount: z.number().int().min(0).max(5),
  rainfallMmHr: z.number().min(0).max(200).optional(),
  windKmh: z.number().min(0).max(180).optional(),
  unexpectedShortageCategory: z.string().optional(),
});

swarmRouter.post('/simulations/run', async (req, res, next) => {
  try {
    const parsed = runSimSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid simulation parameters', details: parsed.error.flatten() });
    }
    const run = await runSwarmOrchestration({
      triggerType: 'simulation',
      scenarioName: parsed.data.scenarioName || `Simulation: ${parsed.data.scenarioId.replace(/_/g, ' ').toUpperCase()}`,
      simulationConfig: parsed.data,
    });
    res.json({ run });
  } catch (err) {
    next(err);
  }
});

const disruptionSchema = z.object({
  disruptionType: z.enum(['road_blockage', 'weather_hazard', 'supply_shortage']),
  targetSegmentCode: z.string().optional(),
  description: z.string().optional(),
  weatherHazardScore: z.number().min(30).max(100).optional(),
});

swarmRouter.post('/simulations/disruption', async (req, res) => {
  const parsed = disruptionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid disruption payload', details: parsed.error.flatten() });
  }
  const result = await triggerDynamicDisruptionReplan(parsed.data);
  res.json(result);
});

swarmRouter.post('/simulations/reset', async (_req, res) => {
  await seedVijayawadaDataset(true);
  socketBus.emit('system:reset', { timestamp: new Date().toISOString() });
  res.json({ reset: true, message: 'Vijayawada Flood Emergency baseline restored.' });
});

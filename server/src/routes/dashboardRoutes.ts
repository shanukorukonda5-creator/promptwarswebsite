import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { DisasterIncident } from '../models/DisasterIncident.js';
import { EmergencyZone } from '../models/EmergencyZone.js';
import { Warehouse } from '../models/Warehouse.js';
import { Supplier } from '../models/Supplier.js';
import { Vehicle } from '../models/Vehicle.js';
import { Mission } from '../models/Mission.js';
import { RoadSegment } from '../models/RoadSegment.js';
import { DemandForecast } from '../models/DemandForecast.js';
import { AgentRun } from '../models/AgentRun.js';
import { SUPPLY_CATEGORIES } from '../models/constants.js';
import { env } from '../config/env.js';
import { getDbMode } from '../config/db.js';
import { fetchWeatherTelemetry } from '../services/weatherService.js';

export const dashboardRouter = Router();

dashboardRouter.get('/health', async (_req, res) => {
  const [zones, missions, vehicles] = await Promise.all([
    EmergencyZone.countDocuments(),
    Mission.countDocuments(),
    Vehicle.countDocuments(),
  ]);
  res.json({
    status: 'ok',
    service: 'ResQSwarm AI Logistics Backend',
    timestamp: new Date().toISOString(),
    dbMode: getDbMode(),
    resilienceMode: !env.geminiApiKey,
    aiProvider: env.geminiApiKey ? `Gemini (${env.geminiModel})` : 'Deterministic Rule Engine (Fallback Active)',
    weatherProvider: env.enableLiveWeather ? 'Open-Meteo (with Simulation Fallback)' : 'Simulated Weather Dataset',
    routingProvider: env.enableLiveRouting ? 'OSRM Live + Hazard Overlay' : 'Simulated Road Graph + Haversine',
    googleServices: {
      geminiSdk: '@google/genai',
      geminiConfigured: Boolean(env.geminiApiKey),
      structuredJsonOutputs: true,
      toolCallingDeclared: true,
      googleMapsCorridorLinks: true,
      cloudRunReady: true,
    },
    records: { zones, missions, vehicles },
  });
});

dashboardRouter.get('/docs', (_req, res) => {
  res.json({
    name: 'ResQSwarm AI REST API',
    version: '1.0.0',
    endpoints: [
      { method: 'GET', path: '/api/health', description: 'System health & resilience status' },
      { method: 'GET', path: '/api/dashboard', description: 'Executive command center KPIs and charts' },
      { method: 'GET', path: '/api/zones', description: 'Affected emergency zones & supply deficits' },
      { method: 'GET', path: '/api/supply/overview', description: 'Warehouses, suppliers, orders & shortages' },
      { method: 'POST', path: '/api/supply/suppliers', description: 'Register new emergency supplier' },
      { method: 'PATCH', path: '/api/supply/inventory', description: 'Update warehouse/supplier inventory' },
      { method: 'POST', path: '/api/supply/transfer', description: 'Transfer stock between depots' },
      { method: 'POST', path: '/api/supply/orders', description: 'Create new relief supply order' },
      { method: 'GET', path: '/api/fleet/overview', description: 'Vehicles, missions, and road corridors' },
      { method: 'POST', path: '/api/fleet/missions', description: 'Manually create relief mission (pending approval)' },
      { method: 'POST', path: '/api/fleet/missions/:code/approve', description: 'Human-in-the-loop mission approval & dispatch' },
      { method: 'POST', path: '/api/fleet/missions/:code/reassign', description: 'Reassign vehicle on mission' },
      { method: 'POST', path: '/api/fleet/missions/:code/cancel', description: 'Cancel mission and release vehicle' },
      { method: 'GET', path: '/api/forecasts', description: 'Demand forecasts (6h, 12h, 24h)' },
      { method: 'POST', path: '/api/agents/activate', description: 'Activate 8-agent emergency swarm orchestration' },
      { method: 'POST', path: '/api/simulations/run', description: 'Run Emergency Simulation Lab scenario' },
      { method: 'POST', path: '/api/simulations/disruption', description: 'Inject live disruption & trigger dynamic replanning' },
      { method: 'POST', path: '/api/simulations/reset', description: 'Reset Vijayawada flood demo dataset' },
      { method: 'GET', path: '/api/reports/overview', description: 'Mission history, optimization metrics & audit trail' },
    ],
  });
});

dashboardRouter.get('/dashboard', async (_req, res) => {
  const [incidents, zones, warehouses, suppliers, vehicles, missions, roads, latestRun, forecasts] = await Promise.all([
    DisasterIncident.find().sort({ createdAt: -1 }).lean(),
    EmergencyZone.find().sort({ severityScore: -1 }).lean(),
    Warehouse.find().lean(),
    Supplier.find().lean(),
    Vehicle.find().lean(),
    Mission.find().sort({ createdAt: -1 }).lean(),
    RoadSegment.find().lean(),
    AgentRun.findOne().sort({ createdAt: -1 }).lean(),
    DemandForecast.find({ horizonHours: 12 }).lean(),
  ]);

  const activeIncident = incidents[0] || null;
  const peopleAffected = zones.reduce((acc, z) => acc + z.population, 0);
  const criticalZones = zones.filter((z) => z.severityLevel === 'critical' || z.severityLevel === 'high').length;
  const availableVehicles = vehicles.filter((v) => v.status === 'available').length;
  const activeMissions = missions.filter((m) => ['en_route', 'rerouted', 'approved'].includes(m.status));
  const pendingApproval = missions.filter((m) => m.status === 'pending_approval');
  const deliveredMissions = missions.filter((m) => m.status === 'delivered');
  const highRiskRoutes = roads.filter((r) => r.status === 'blocked' || r.status === 'flooded' || r.riskScore >= 70).length;

  const supplyOverview = SUPPLY_CATEGORIES.map((cat) => {
    const warehouseStock = warehouses.reduce((sum, w) => sum + (w.inventory[cat] || 0), 0);
    const supplierStock = suppliers.reduce((sum, s) => sum + (s.inventory[cat] || 0), 0);
    const required = zones.reduce((sum, z) => sum + (z.requiredSupplies[cat] || 0), 0);
    const delivered = zones.reduce((sum, z) => sum + (z.deliveredSupplies[cat] || 0), 0);
    const deficit = Math.max(0, required - delivered);
    return {
      category: cat,
      label: cat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      available: warehouseStock + supplierStock,
      warehouseStock,
      supplierStock,
      required,
      delivered,
      deficit,
    };
  });

  const criticalShortagesCount = supplyOverview.filter((s) => s.deficit > 0).length;
  const predictedShortageAlerts = forecasts.filter((f) => f.shortageRiskScore >= 60).length;

  const severityDistribution = [
    { name: 'Critical', count: zones.filter((z) => z.severityLevel === 'critical').length, color: '#EF4444' },
    { name: 'High', count: zones.filter((z) => z.severityLevel === 'high').length, color: '#F97316' },
    { name: 'Moderate', count: zones.filter((z) => z.severityLevel === 'moderate').length, color: '#EAB308' },
    { name: 'Low', count: zones.filter((z) => z.severityLevel === 'low').length, color: '#10B981' },
  ];

  const weather = activeIncident
    ? await fetchWeatherTelemetry(activeIncident.epicenter.lat, activeIncident.epicenter.lng)
    : null;

  res.json({
    kpis: {
      activeIncidents: incidents.filter((i) => i.status === 'active').length,
      criticalZones,
      peopleAffected,
      criticalShortagesCount,
      availableVehicles,
      totalVehicles: vehicles.length,
      activeMissionsCount: activeMissions.length,
      pendingApprovalCount: pendingApproval.length,
      deliveredCount: deliveredMissions.length,
      totalMissionsCount: missions.length,
      highRiskRoutes,
      predictedShortageAlerts,
      deliverySuccessRate:
        missions.length > 0 ? Math.round((deliveredMissions.length / Math.max(1, deliveredMissions.length + missions.filter((m) => m.status === 'failed').length)) * 100) : 100,
    },
    activeIncident,
    weather,
    zones,
    supplyOverview,
    severityDistribution,
    recentMissions: missions.slice(0, 8),
    latestAgentRun: latestRun,
    roads,
    resilienceStatus: {
      aiMode: env.geminiApiKey ? 'Gemini + Deterministic Engine' : 'Resilience Mode (Rule-Based AI)',
      weatherSource: weather?.provenanceLabel ?? 'Simulated Data',
      dbMode: getDbMode(),
    },
  });
});

dashboardRouter.get('/zones', async (_req, res) => {
  const zones = await EmergencyZone.find().sort({ severityScore: -1 });
  res.json({ zones });
});

dashboardRouter.get('/datasets/real', (_req, res) => {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(currentDir, '../../data/real_disaster_dataset.json'),
    path.resolve(currentDir, '../../../data/real_disaster_dataset.json'),
    path.resolve(process.cwd(), 'data', 'real_disaster_dataset.json'),
    path.resolve(process.cwd(), 'server', 'data', 'real_disaster_dataset.json'),
  ];
  const target = candidates.find((p) => fs.existsSync(p));

  if (!target) {
    return res.status(404).json({ error: 'Real dataset file not found' });
  }

  const stat = fs.statSync(target);
  const raw = JSON.parse(fs.readFileSync(target, 'utf-8'));
  return res.json({
    fileName: 'real_disaster_dataset.json',
    sizeBytes: stat.size,
    sizeKb: Number((stat.size / 1024).toFixed(2)),
    sizeMb: Number((stat.size / (1024 * 1024)).toFixed(4)),
    under10MbLimit: stat.size < 10 * 1024 * 1024,
    provenance: 'Live Data',
    ...raw,
  });
});

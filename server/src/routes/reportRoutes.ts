import { Router } from 'express';
import { Mission } from '../models/Mission.js';
import { AuditLog } from '../models/AuditLog.js';
import { AgentRun } from '../models/AgentRun.js';
import { EmergencyZone } from '../models/EmergencyZone.js';

export const reportRouter = Router();

reportRouter.get('/overview', async (_req, res) => {
  const [missions, auditLogs, agentRuns, zones] = await Promise.all([
    Mission.find().sort({ createdAt: -1 }),
    AuditLog.find().sort({ timestamp: -1 }).limit(100),
    AgentRun.find().sort({ createdAt: -1 }).limit(10),
    EmergencyZone.find(),
  ]);

  const delivered = missions.filter((m) => m.status === 'delivered');
  const failedOrCancelled = missions.filter((m) => m.status === 'failed' || m.status === 'cancelled');
  const rerouted = missions.filter((m) => m.disruptionHistory && m.disruptionHistory.length > 0);

  const totalPeopleServed = delivered.reduce((acc, m) => acc + (m.peopleServedEstimate || 0), 0);
  const totalUnitsDelivered = delivered.reduce((acc, m) => acc + (m.totalUnits || 0), 0);
  const totalPopulation = zones.reduce((acc, z) => acc + z.population, 0) || 1;

  const latestComparison = agentRuns.find((r) => r.optimizationComparison)?.optimizationComparison || null;

  res.json({
    impactSummary: {
      totalMissions: missions.length,
      deliveredCount: delivered.length,
      reroutedCount: rerouted.length,
      failedOrCancelledCount: failedOrCancelled.length,
      totalPeopleServed,
      populationCoveragePct: Math.min(100, Math.round((totalPeopleServed / totalPopulation) * 100)),
      totalUnitsDelivered,
      deliverySuccessRate:
        delivered.length + failedOrCancelled.length > 0
          ? Math.round((delivered.length / (delivered.length + failedOrCancelled.length)) * 100)
          : 100,
    },
    missions,
    auditLogs,
    latestComparison,
    agentRuns,
  });
});

reportRouter.get('/export/csv', async (_req, res) => {
  const missions = await Mission.find().sort({ createdAt: -1 });
  const header = [
    'MissionCode',
    'Zone',
    'Priority',
    'Source',
    'Vehicle',
    'Units',
    'DistanceKm',
    'ETA_Min',
    'RiskScore',
    'Status',
    'PeopleServed',
    'ApprovedBy',
    'RouteSource',
  ].join(',');

  const rows = missions.map((m) =>
    [
      m.missionCode,
      `"${m.zoneName}"`,
      m.priority,
      `"${m.sourceName}"`,
      `"${m.vehicleName}"`,
      m.totalUnits,
      m.route.distanceKm,
      m.etaMinutes,
      m.route.riskScore,
      m.status,
      m.peopleServedEstimate,
      `"${m.humanApprovedBy || 'Pending'}"`,
      m.route.routeSource,
    ].join(',')
  );

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="resqswarm-mission-report.csv"');
  res.send([header, ...rows].join('\n'));
});

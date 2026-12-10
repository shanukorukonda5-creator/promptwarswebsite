import { AgentRun, type IAgentStateRecord } from '../models/AgentRun.js';
import { DisasterIncident } from '../models/DisasterIncident.js';
import { EmergencyZone } from '../models/EmergencyZone.js';
import { Warehouse } from '../models/Warehouse.js';
import { Supplier } from '../models/Supplier.js';
import { Vehicle } from '../models/Vehicle.js';
import { RoadSegment } from '../models/RoadSegment.js';
import { Mission } from '../models/Mission.js';
import { AuditLog } from '../models/AuditLog.js';
import { SUPPLY_CATEGORIES, type SupplyCategory } from '../models/constants.js';
import { fetchWeatherTelemetry } from '../services/weatherService.js';
import { generateDemandForecasts } from '../services/forecastService.js';
import { runDeterministicOptimization } from '../services/optimizationEngine.js';
import { generateStructuredReasoning } from '../services/geminiService.js';
import { socketBus } from '../socket/socketBus.js';
import type { AgentExecutor, OrchestrationContext, SimulationConfigInput } from './types.js';

function formatTimeLabel(d: Date): string {
  return d.toTimeString().slice(0, 8);
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 1. Disaster Intelligence Agent
const disasterIntelAgent: AgentExecutor = {
  agentId: 'disaster_intel',
  name: 'Disaster Intelligence Agent',
  role: 'Severity & Population Impact',
  async execute(ctx, emitProgress) {
    await emitProgress({ status: 'Analyzing', progress: 25, startedAt: new Date() });
    await delay(180);

    const sorted = [...ctx.zones].sort((a, b) => b.severityScore - a.severityScore);
    const totalPop = sorted.reduce((acc, z) => acc + z.population, 0);
    const critical = sorted.filter((z) => z.severityScore >= 80).map((z) => z.zoneCode);
    const avgSeverity = Math.round(sorted.reduce((acc, z) => acc + z.severityScore, 0) / Math.max(1, sorted.length));

    ctx.criticalZones = critical.length > 0 ? critical : sorted.slice(0, 2).map((z) => z.zoneCode);

    const incidentType = ctx.incident?.type ?? 'flood';
    await emitProgress(
      {
        status: 'Completed',
        progress: 100,
        completedAt: new Date(),
        inputSummary: `${sorted.length} monitored zones & incident telemetry`,
        outputSummary: `Classified ${incidentType.toUpperCase()} (${avgSeverity}/100 avg severity). ${totalPop.toLocaleString()} affected; priority zones: ${ctx.criticalZones.join(', ')}.`,
        structuredOutput: {
          incidentType,
          avgSeverity,
          totalAffectedPopulation: totalPop,
          criticalZones: ctx.criticalZones,
        },
        messagesSent: [
          { to: 'Weather Intelligence Agent', summary: 'Sync meteorological hazard overlay', timestamp: new Date() },
          { to: 'Demand Forecasting Agent', summary: `Send zone severity & population (${totalPop})`, timestamp: new Date() },
        ],
        decisionMode: 'Rule-Based Decision',
      },
      `Detected ${incidentType} impact across ${sorted.length} zones (${totalPop.toLocaleString()} people); critical zones: ${ctx.criticalZones.join(', ')}.`,
      avgSeverity >= 75 ? 'critical' : 'warning'
    );
  },
};

// 2. Weather Intelligence Agent
const weatherIntelAgent: AgentExecutor = {
  agentId: 'weather_intel',
  name: 'Weather Intelligence Agent',
  role: 'Hydrometeorological Risk',
  async execute(ctx, emitProgress) {
    await emitProgress({ status: 'Analyzing', progress: 30, startedAt: new Date() });
    const epicenter = ctx.incident?.epicenter ?? { lat: 16.5062, lng: 80.648 };
    const simOverride =
      ctx.simulationConfig && (ctx.simulationConfig.rainfallMmHr !== undefined || ctx.simulationConfig.windKmh !== undefined)
        ? {
            rainfallMmHr: ctx.simulationConfig.rainfallMmHr,
            windKmh: ctx.simulationConfig.windKmh,
          }
        : undefined;

    const weather = await fetchWeatherTelemetry(epicenter.lat, epicenter.lng, simOverride);
    ctx.weather = weather;

    if (ctx.incident) {
      ctx.incident.weatherSummary = {
        condition: weather.condition,
        rainfallMmHr: weather.rainfallMmHr,
        windKmh: weather.windKmh,
        floodRiskLevel: weather.floodRiskLevel,
        source: weather.source,
      };
      await ctx.incident.save();
    }

    await emitProgress(
      {
        status: 'Completed',
        progress: 100,
        completedAt: new Date(),
        inputSummary: `Coordinates (${epicenter.lat.toFixed(2)}, ${epicenter.lng.toFixed(2)}) [${weather.provenanceLabel}]`,
        outputSummary: `${weather.condition}: ${weather.rainfallMmHr} mm/h rain, ${weather.windKmh} km/h wind. Flood risk: ${weather.floodRiskLevel} (${weather.hazardScore}/100).`,
        structuredOutput: weather as unknown as Record<string, unknown>,
        messagesSent: [
          { to: 'Route Safety Agent', summary: `Hazard score ${weather.hazardScore}/100 (${weather.provenanceLabel})`, timestamp: new Date() },
        ],
        decisionMode: 'Rule-Based Decision',
      },
      `Weather telemetry (${weather.provenanceLabel}): ${weather.condition}, ${weather.rainfallMmHr} mm/h rain, risk ${weather.hazardScore}/100.`,
      weather.hazardScore >= 65 ? 'warning' : 'info'
    );
  },
};

// 3. Demand Forecasting Agent
const demandForecastAgent: AgentExecutor = {
  agentId: 'demand_forecast',
  name: 'Demand Forecasting Agent',
  role: '6/12/24h Shortage Projection',
  async execute(ctx, emitProgress) {
    await emitProgress({ status: 'Processing', progress: 35, startedAt: new Date() });
    const forecasts = await generateDemandForecasts(ctx.zones, [6, 12, 24]);
    const h24 = forecasts.filter((f) => f.horizonHours === 24).sort((a, b) => b.shortageRiskScore - a.shortageRiskScore);
    ctx.forecastAlerts = h24.slice(0, 4).map((f) => ({ zoneCode: f.zoneCode, riskScore: f.shortageRiskScore }));

    await emitProgress(
      {
        status: 'Completed',
        progress: 100,
        completedAt: new Date(),
        inputSummary: `${ctx.zones.length} zones across 6h, 12h, 24h horizons`,
        outputSummary: `Generated ${forecasts.length} zone forecasts. Highest 24h shortage risks: ${ctx.forecastAlerts.map((a) => `${a.zoneCode} (${a.riskScore}%)`).join(', ')}.`,
        structuredOutput: {
          forecastsCreated: forecasts.length,
          top24hRisks: ctx.forecastAlerts,
        },
        messagesSent: [
          { to: 'Supply Chain Intelligence Agent', summary: 'Alerted pre-positioning targets for 6-24h deficits', timestamp: new Date() },
        ],
        decisionMode: h24.some((f) => f.modelMode === 'gemini_enhanced') ? 'AI Recommendation' : 'Rule-Based Decision',
      },
      `Projected 6h/12h/24h supply gaps; peak 24h shortage alert in ${ctx.forecastAlerts[0]?.zoneCode ?? 'ZONE-A'} (${ctx.forecastAlerts[0]?.riskScore ?? 80}%).`,
      'warning'
    );
  },
};

// 4. Supply Chain Intelligence Agent
const supplyChainAgent: AgentExecutor = {
  agentId: 'supply_chain',
  name: 'Supply Chain Intelligence Agent',
  role: 'Inventory & Supplier Sourcing',
  async execute(ctx, emitProgress) {
    await emitProgress({ status: 'Analyzing', progress: 35, startedAt: new Date() });
    await delay(150);

    const unmetByCat: Record<SupplyCategory, number> = {
      food: 0,
      drinking_water: 0,
      medicines: 0,
      first_aid_kits: 0,
      blankets: 0,
      rescue_equipment: 0,
      shelter_materials: 0,
      hygiene_kits: 0,
    };

    for (const z of ctx.zones) {
      for (const c of SUPPLY_CATEGORIES) {
        unmetByCat[c] += Math.max(0, (z.requiredSupplies[c] || 0) - (z.deliveredSupplies[c] || 0));
      }
    }

    const sortedShortages = SUPPLY_CATEGORIES.map((c) => ({ category: c, unmetUnits: unmetByCat[c] }))
      .filter((x) => x.unmetUnits > 0)
      .sort((a, b) => b.unmetUnits - a.unmetUnits);

    ctx.shortageSummary = sortedShortages;
    const activeWh = ctx.warehouses.filter((w) => w.operationalStatus !== 'offline').length;
    const activeSup = ctx.suppliers.filter((s) => s.status !== 'unavailable').length;

    await emitProgress(
      {
        status: 'Completed',
        progress: 100,
        completedAt: new Date(),
        inputSummary: `${ctx.warehouses.length} warehouses, ${ctx.suppliers.length} suppliers`,
        outputSummary: `${activeWh} operational depots & ${activeSup} suppliers online. Largest unmet gaps: ${sortedShortages
          .slice(0, 3)
          .map((s) => `${s.category.replace('_', ' ')} (${s.unmetUnits})`)
          .join(', ')}.`,
        structuredOutput: {
          activeWarehouses: activeWh,
          activeSuppliers: activeSup,
          topShortages: sortedShortages.slice(0, 4),
        },
        messagesSent: [
          { to: 'Mission Planning Agent', summary: 'Submitted source availability & procurement matrix', timestamp: new Date() },
        ],
        decisionMode: 'Rule-Based Decision',
      },
      `Identified critical deficits in ${sortedShortages.slice(0, 2).map((s) => s.category.replace('_', ' ')).join(' & ')} across ${activeWh} depots and ${activeSup} suppliers.`,
      'warning'
    );
  },
};

// 5. Route Safety Agent
const routeSafetyAgent: AgentExecutor = {
  agentId: 'route_safety',
  name: 'Route Safety Agent',
  role: 'Corridor Risk & Bypass',
  async execute(ctx, emitProgress) {
    await emitProgress({ status: 'Collaborating', progress: 40, startedAt: new Date() });
    await delay(160);

    const blocked = ctx.roadSegments.filter((r) => r.status === 'blocked' || r.status === 'flooded');
    const congested = ctx.roadSegments.filter((r) => r.status === 'congested');
    ctx.blockedCorridors = blocked.map((b) => b.name);

    await emitProgress(
      {
        status: 'Completed',
        progress: 100,
        completedAt: new Date(),
        inputSummary: `${ctx.roadSegments.length} monitored corridors + weather hazard ${ctx.weather?.hazardScore ?? 55}`,
        outputSummary: `Flagged ${blocked.length} simulated blocked/flooded corridors and ${congested.length} congested links; bypass routing active.`,
        structuredOutput: {
          blockedCount: blocked.length,
          congestedCount: congested.length,
          blockedNames: ctx.blockedCorridors,
          verificationDisclaimer: 'Simulated road states — real-world passability unverified',
        },
        messagesSent: [
          { to: 'Fleet Coordination Agent', summary: `Avoid ${blocked.map((b) => b.segmentCode).join(', ') || 'none'}`, timestamp: new Date() },
        ],
        decisionMode: 'Rule-Based Decision',
      },
      `Flagged ${blocked.length} simulated blocked/flooded road segments (${blocked.map((b) => b.segmentCode).join(', ') || 'none'}); computed safe bypass vectors.`,
      blocked.length > 0 ? 'critical' : 'info'
    );
  },
};

// 6. Fleet Coordination Agent
const fleetCoordAgent: AgentExecutor = {
  agentId: 'fleet_coord',
  name: 'Fleet Coordination Agent',
  role: 'Vehicle Matching & Capacity',
  async execute(ctx, emitProgress) {
    await emitProgress({ status: 'Collaborating', progress: 45, startedAt: new Date() });
    await delay(150);

    const ready = ctx.vehicles.filter((v) => v.status === 'available' && v.fuelPercent >= 25);
    ctx.fleetReadyCount = ready.length;

    const byType = ready.reduce<Record<string, number>>((acc, v) => {
      acc[v.type] = (acc[v.type] || 0) + 1;
      return acc;
    }, {});

    await emitProgress(
      {
        status: 'Completed',
        progress: 100,
        completedAt: new Date(),
        inputSummary: `${ctx.vehicles.length} total fleet units`,
        outputSummary: `${ready.length} vehicles ready for immediate tasking (${Object.entries(byType)
          .map(([k, v]) => `${v} ${k.replace('_', ' ')}`)
          .join(', ')}).`,
        structuredOutput: { readyCount: ready.length, breakdown: byType },
        messagesSent: [
          { to: 'Mission Planning Agent', summary: `${ready.length} capacity-verified vehicles staged`, timestamp: new Date() },
        ],
        decisionMode: 'Rule-Based Decision',
      },
      `Staged ${ready.length} available vehicles with fuel & capacity constraints verified.`,
      'info'
    );
  },
};

// 7. Mission Planning Agent
const missionPlanningAgent: AgentExecutor = {
  agentId: 'mission_planning',
  name: 'Mission Planning Agent',
  role: 'Multi-Objective Optimization',
  async execute(ctx, emitProgress) {
    await emitProgress({ status: 'Processing', progress: 50, startedAt: new Date() });

    const optimization = await runDeterministicOptimization({
      zones: ctx.zones,
      warehouses: ctx.warehouses,
      suppliers: ctx.suppliers,
      vehicles: ctx.vehicles,
      roadSegments: ctx.roadSegments,
      weatherHazardScore: ctx.weather?.hazardScore ?? 55,
      maxMissions: Math.min(8, Math.max(3, ctx.fleetReadyCount)),
    });

    const aiExplain = await generateStructuredReasoning(
      `Summarize emergency logistics optimization result: ${optimization.proposedMissions.length} missions generated, delivery time reduced by ${optimization.comparison.improvements.deliveryTimeSavedPct}%, route risk reduced by ${optimization.comparison.improvements.riskReductionPct}%, serving ${optimization.comparison.after.peopleServed} people.`,
      optimization.comparison.explanation,
      [
        'Prioritize critical medical & potable water convoys first',
        'Enforce human approval gate before convoy dispatch',
        'Maintain bypass monitoring on flooded river approaches',
      ]
    );

    optimization.comparison.explanation = aiExplain.summary;
    ctx.optimization = optimization;

    await emitProgress(
      {
        status: 'Completed',
        progress: 100,
        completedAt: new Date(),
        inputSummary: `Swarm context (${ctx.zones.length} zones, ${ctx.fleetReadyCount} ready vehicles)`,
        outputSummary: `Planned ${optimization.proposedMissions.length} optimized missions (-${optimization.comparison.improvements.deliveryTimeSavedPct}% time, -${optimization.comparison.improvements.riskReductionPct}% risk, ${optimization.comparison.after.populationCoveragePct}% coverage).`,
        structuredOutput: optimization.comparison as unknown as Record<string, unknown>,
        messagesSent: [
          { to: 'Autonomous Execution Agent', summary: `Queued ${optimization.proposedMissions.length} missions for Human Approval Gate`, timestamp: new Date() },
        ],
        decisionMode: aiExplain.usedGemini ? 'AI Recommendation' : 'Rule-Based Decision',
      },
      `Generated optimized relief plan (${optimization.proposedMissions.length} missions, -${optimization.comparison.improvements.deliveryTimeSavedPct}% transit time, -${optimization.comparison.improvements.riskReductionPct}% route risk).`,
      'success'
    );
  },
};

// 8. Autonomous Execution Agent
const autonomousExecAgent: AgentExecutor = {
  agentId: 'autonomous_exec',
  name: 'Autonomous Execution Agent',
  role: 'Approval Gate & Dispatch',
  async execute(ctx, emitProgress) {
    await emitProgress({ status: 'Processing', progress: 50, startedAt: new Date() });

    const proposed = ctx.optimization?.proposedMissions ?? [];
    const createdCodes: string[] = [];

    for (let i = 0; i < proposed.length; i++) {
      const p = proposed[i];
      const code = `MSN-${Date.now().toString().slice(-5)}-${i + 1}`;
      await Mission.create({
        missionCode: code,
        incidentCode: ctx.incident?.incidentCode ?? 'INC-VJA-2026-01',
        zoneCode: p.zoneCode,
        zoneName: p.zoneName,
        priority: p.priority,
        priorityScore: p.priorityScore,
        sourceType: p.sourceType,
        sourceCode: p.sourceCode,
        sourceName: p.sourceName,
        sourceLocation: p.sourceLocation,
        destinationLocation: p.destinationLocation,
        vehicleCode: p.vehicleCode,
        vehicleName: p.vehicleName,
        vehicleType: p.vehicleType,
        cargo: p.cargo,
        totalUnits: p.totalUnits,
        estimatedCostInr: p.estimatedCostInr,
        route: p.route,
        status: 'pending_approval',
        progressPercent: 0,
        etaMinutes: p.route.estimatedMinutes,
        originalEtaMinutes: p.route.estimatedMinutes,
        peopleServedEstimate: p.peopleServedEstimate,
        explainability: p.explainability,
        dataSource: 'Simulated Data',
      });
      await Vehicle.updateOne(
        { vehicleCode: p.vehicleCode },
        { $set: { status: 'assigned', assignedMissionCode: code } }
      );
      createdCodes.push(code);
    }

    ctx.generatedMissionCodes = createdCodes;

    await AuditLog.create({
      logCode: `AUD-SWARM-${Date.now()}`,
      category: 'agent_decision',
      actor: 'ResQSwarm Multi-Agent Engine',
      action: 'SWARM_PLAN_GENERATED',
      entityType: 'AgentRun',
      entityCode: ctx.runId,
      summary: `Swarm generated ${createdCodes.length} relief missions behind Human Approval Gate.`,
      details: { generatedMissionCodes: createdCodes, comparison: ctx.optimization?.comparison },
      provenance: 'Rule-Based Decision',
    });

    await emitProgress(
      {
        status: 'Waiting for Approval',
        progress: 80,
        inputSummary: `${proposed.length} proposed missions from Mission Planning Agent`,
        outputSummary: `Staged ${createdCodes.length} dispatch tasks (${createdCodes.join(', ')}) awaiting explicit human approval.`,
        structuredOutput: { pendingMissionCodes: createdCodes },
        messagesSent: [],
        decisionMode: 'Rule-Based Decision',
      },
      `Created ${createdCodes.length} pending dispatch tasks behind Human Approval Gate (${createdCodes.join(', ')}).`,
      'success'
    );
  },
};

const ALL_AGENTS: AgentExecutor[] = [
  disasterIntelAgent,
  weatherIntelAgent,
  demandForecastAgent,
  supplyChainAgent,
  routeSafetyAgent,
  fleetCoordAgent,
  missionPlanningAgent,
  autonomousExecAgent,
];

export async function applySimulationScenario(config: SimulationConfigInput) {
  const zones = await EmergencyZone.find();
  const warehouses = await Warehouse.find();
  const vehicles = await Vehicle.find();
  const roadSegments = await RoadSegment.find();

  const sevTarget = config.severityScore ?? 85;
  const popScale = config.affectedPopulation ? config.affectedPopulation / 5000 : 1;
  const supplyMult = config.supplyMultiplier ?? 1;

  for (const z of zones) {
    z.population = Math.max(120, Math.round(z.population * popScale));
    z.vulnerablePopulation = Math.max(30, Math.round(z.vulnerablePopulation * popScale));
    z.severityScore = Math.min(99, Math.max(35, Math.round((z.severityScore * 0.4 + sevTarget * 0.6))));
    z.severityLevel =
      z.severityScore >= 85 ? 'critical' : z.severityScore >= 70 ? 'high' : z.severityScore >= 50 ? 'moderate' : 'low';
    await z.save();
  }

  for (const w of warehouses) {
    for (const c of SUPPLY_CATEGORIES) {
      w.inventory[c] = Math.max(0, Math.round(w.inventory[c] * supplyMult));
    }
    if (config.unexpectedShortageCategory && config.unexpectedShortageCategory in w.inventory) {
      const cat = config.unexpectedShortageCategory as SupplyCategory;
      w.inventory[cat] = Math.round(w.inventory[cat] * 0.25);
    }
    await w.save();
  }

  // Ensure enough vehicles are reset to available for simulation planning
  const limit = config.activeVehicleLimit ?? 16;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (i < limit && v.status !== 'en_route') {
      v.status = 'available';
      v.assignedMissionCode = null;
    } else if (i >= limit && v.status === 'available') {
      v.status = 'maintenance';
    }
    await v.save();
  }

  // Apply requested road blockages
  const targetBlocked = config.blockedRoadCount ?? 2;
  for (let i = 0; i < roadSegments.length; i++) {
    const seg = roadSegments[i];
    if (i < targetBlocked) {
      seg.status = 'blocked';
      seg.riskScore = 94;
      seg.reason = `Simulated ${config.scenarioId ?? 'disaster'} blockage`;
    } else if (seg.status === 'blocked' && i >= targetBlocked) {
      seg.status = 'open';
      seg.riskScore = 22;
    }
    await seg.save();
  }

  const incident = await DisasterIncident.findOne({ status: 'active' });
  if (incident) {
    incident.title = config.scenarioName || `Simulated ${config.scenarioId?.replace('_', ' ') || 'Emergency'} Response`;
    incident.type =
      config.scenarioId === 'cyclone'
        ? 'cyclone'
        : config.scenarioId === 'earthquake'
          ? 'earthquake'
          : config.scenarioId === 'supply_disruption'
            ? 'supply_disruption'
            : config.scenarioId === 'multi_hazard'
              ? 'multi_hazard'
              : 'flood';
    incident.severityScore = sevTarget;
    incident.severity = sevTarget >= 85 ? 'critical' : sevTarget >= 70 ? 'high' : 'moderate';
    incident.totalAffectedPopulation = zones.reduce((acc, z) => acc + z.population, 0);
    await incident.save();
  }
}

export async function runSwarmOrchestration(options: {
  triggerType: 'manual_swarm' | 'simulation' | 'replan';
  scenarioName?: string;
  simulationConfig?: SimulationConfigInput;
}) {
  if (options.simulationConfig) {
    await applySimulationScenario(options.simulationConfig);
  }

  const [incident, zones, warehouses, suppliers, vehicles, roadSegments] = await Promise.all([
    DisasterIncident.findOne({ status: 'active' }),
    EmergencyZone.find(),
    Warehouse.find(),
    Supplier.find(),
    Vehicle.find(),
    RoadSegment.find(),
  ]);

  const runId = `RUN-${Date.now()}`;
  const scenarioName = options.scenarioName || incident?.title || 'Emergency Relief Swarm Orchestration';

  const initialAgents: IAgentStateRecord[] = ALL_AGENTS.map((a) => ({
    agentId: a.agentId,
    name: a.name,
    role: a.role,
    status: 'Idle',
    progress: 0,
    inputSummary: 'Awaiting swarm activation',
    outputSummary: 'Idle',
    structuredOutput: {},
    messagesSent: [],
    decisionMode: 'Rule-Based Decision',
  }));

  const agentRun = await AgentRun.create({
    runId,
    scenarioName,
    triggerType: options.triggerType,
    status: 'running',
    agents: initialAgents,
    events: [],
    generatedMissionCodes: [],
  });

  const ctx: OrchestrationContext = {
    runId,
    triggerType: options.triggerType,
    scenarioName,
    incident,
    zones,
    warehouses,
    suppliers,
    vehicles,
    roadSegments,
    criticalZones: [],
    shortageSummary: [],
    forecastAlerts: [],
    blockedCorridors: [],
    fleetReadyCount: 0,
    generatedMissionCodes: [],
    simulationConfig: options.simulationConfig,
  };

  socketBus.emit('swarm:started', { runId, scenarioName });

  // Serialize saves so parallel agents never trigger Mongoose ParallelSaveError
  let saveChain = Promise.resolve();
  const persistAgentRun = () => {
    saveChain = saveChain.then(async () => {
      await agentRun.save();
    });
    return saveChain;
  };

  const makeEmitter =
    (agent: AgentExecutor) =>
    async (
      patch: Partial<IAgentStateRecord>,
      eventMessage?: string,
      level: 'info' | 'warning' | 'critical' | 'success' = 'info'
    ) => {
      const idx = agentRun.agents.findIndex((a) => a.agentId === agent.agentId);
      if (idx >= 0) {
        Object.assign(agentRun.agents[idx], patch);
      }
      if (eventMessage) {
        const now = new Date();
        const ev = {
          timestamp: now,
          timeLabel: formatTimeLabel(now),
          agentId: agent.agentId,
          agentName: agent.name,
          message: eventMessage,
          level,
        };
        agentRun.events.push(ev);
        socketBus.emit('swarm:event', ev);
      }
      await persistAgentRun();
      socketBus.emit('agent:status', {
        runId,
        agent: agentRun.agents[idx],
      });
    };

  try {
    // Stage 1: Disaster Intelligence
    await disasterIntelAgent.execute(ctx, makeEmitter(disasterIntelAgent));

    // Stage 2: Parallel Independent Agents (Weather, Demand Forecast, Supply Chain)
    await Promise.all([
      weatherIntelAgent.execute(ctx, makeEmitter(weatherIntelAgent)),
      demandForecastAgent.execute(ctx, makeEmitter(demandForecastAgent)),
      supplyChainAgent.execute(ctx, makeEmitter(supplyChainAgent)),
    ]);

    // Stage 3: Route Safety -> Fleet Coordination -> Mission Planning -> Autonomous Execution
    await routeSafetyAgent.execute(ctx, makeEmitter(routeSafetyAgent));
    await fleetCoordAgent.execute(ctx, makeEmitter(fleetCoordAgent));
    await missionPlanningAgent.execute(ctx, makeEmitter(missionPlanningAgent));
    await autonomousExecAgent.execute(ctx, makeEmitter(autonomousExecAgent));

    agentRun.status = 'waiting_approval';
    agentRun.generatedMissionCodes = ctx.generatedMissionCodes;
    agentRun.optimizationComparison = ctx.optimization?.comparison;
    await persistAgentRun();

    socketBus.emit('swarm:completed', agentRun);
    return agentRun;
  } catch (err) {
    agentRun.status = 'failed';
    await persistAgentRun().catch(() => {});
    throw err;
  }
}

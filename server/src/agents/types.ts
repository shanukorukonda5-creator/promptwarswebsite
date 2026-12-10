import type { IEmergencyZone } from '../models/EmergencyZone.js';
import type { IWarehouse } from '../models/Warehouse.js';
import type { ISupplier } from '../models/Supplier.js';
import type { IVehicle } from '../models/Vehicle.js';
import type { IRoadSegment } from '../models/RoadSegment.js';
import type { IDisasterIncident } from '../models/DisasterIncident.js';
import type { WeatherTelemetry } from '../services/weatherService.js';
import type { OptimizationOutput } from '../services/optimizationEngine.js';
import type { IAgentStateRecord } from '../models/AgentRun.js';

export interface SimulationConfigInput {
  scenarioId?: 'urban_flood' | 'cyclone' | 'earthquake' | 'supply_disruption' | 'multi_hazard';
  scenarioName?: string;
  severityScore?: number;
  affectedPopulation?: number;
  supplyMultiplier?: number;
  activeVehicleLimit?: number;
  blockedRoadCount?: number;
  rainfallMmHr?: number;
  windKmh?: number;
  unexpectedShortageCategory?: string;
}

export interface OrchestrationContext {
  runId: string;
  triggerType: 'manual_swarm' | 'simulation' | 'replan';
  scenarioName: string;
  incident: IDisasterIncident | null;
  zones: IEmergencyZone[];
  warehouses: IWarehouse[];
  suppliers: ISupplier[];
  vehicles: IVehicle[];
  roadSegments: IRoadSegment[];
  weather?: WeatherTelemetry;
  criticalZones: string[];
  shortageSummary: { category: string; unmetUnits: number }[];
  forecastAlerts: { zoneCode: string; riskScore: number }[];
  blockedCorridors: string[];
  fleetReadyCount: number;
  optimization?: OptimizationOutput;
  generatedMissionCodes: string[];
  simulationConfig?: SimulationConfigInput;
}

export interface AgentExecutor {
  agentId: string;
  name: string;
  role: string;
  execute(
    ctx: OrchestrationContext,
    emitProgress: (patch: Partial<IAgentStateRecord>, eventMessage?: string, level?: 'info' | 'warning' | 'critical' | 'success') => Promise<void>
  ): Promise<void>;
}

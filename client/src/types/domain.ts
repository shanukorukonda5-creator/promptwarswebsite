export type SupplyCategory =
  | 'food'
  | 'drinking_water'
  | 'medicines'
  | 'first_aid_kits'
  | 'blankets'
  | 'rescue_equipment'
  | 'shelter_materials'
  | 'hygiene_kits';

export const SUPPLY_CATEGORIES: { key: SupplyCategory; label: string }[] = [
  { key: 'food', label: 'Food Packets' },
  { key: 'drinking_water', label: 'Drinking Water (L)' },
  { key: 'medicines', label: 'Medicines' },
  { key: 'first_aid_kits', label: 'First Aid Kits' },
  { key: 'blankets', label: 'Thermal Blankets' },
  { key: 'rescue_equipment', label: 'Rescue Equipment' },
  { key: 'shelter_materials', label: 'Shelter Materials' },
  { key: 'hygiene_kits', label: 'Hygiene Kits' },
];

export type SupplyInventory = Record<SupplyCategory, number>;

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface EmergencyZone {
  zoneCode: string;
  name: string;
  district: string;
  coordinates: GeoPoint;
  radiusKm: number;
  population: number;
  vulnerablePopulation: number;
  severityLevel: 'low' | 'moderate' | 'high' | 'critical';
  severityScore: number;
  accessStatus: 'open' | 'restricted' | 'blocked';
  sheltersCount: number;
  hospitalsCount: number;
  waterLevelMeters: number;
  requiredSupplies: SupplyInventory;
  deliveredSupplies: SupplyInventory;
  medicalUrgencyScore: number;
  dataSource: string;
}

export interface Warehouse {
  warehouseCode: string;
  name: string;
  city: string;
  location: GeoPoint;
  inventory: SupplyInventory;
  capacityUnits: number;
  operationalStatus: 'operational' | 'limited' | 'offline';
  managerName: string;
  dataSource: string;
}

export interface Supplier {
  supplierCode: string;
  name: string;
  city: string;
  location: GeoPoint;
  categories: SupplyCategory[];
  inventory: SupplyInventory;
  reliabilityScore: number;
  leadTimeHours: number;
  status: 'active' | 'delayed' | 'unavailable';
  dataSource: string;
}

export interface Vehicle {
  vehicleCode: string;
  name: string;
  type: 'relief_truck' | 'medical_van' | 'water_tanker' | 'ambulance' | 'rescue_vehicle';
  capacityUnits: number;
  maxWeightKg: number;
  speedKmh: number;
  currentLocation: GeoPoint & { label: string };
  homeWarehouseCode: string;
  status: 'available' | 'assigned' | 'en_route' | 'delivering' | 'returning' | 'maintenance';
  assignedMissionCode: string | null;
  fuelPercent: number;
  dataSource: string;
}

export interface Mission {
  missionCode: string;
  incidentCode: string;
  zoneCode: string;
  zoneName: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  priorityScore: number;
  sourceType: 'warehouse' | 'supplier';
  sourceCode: string;
  sourceName: string;
  sourceLocation: GeoPoint;
  destinationLocation: GeoPoint;
  vehicleCode: string;
  vehicleName: string;
  vehicleType: string;
  cargo: { category: SupplyCategory; quantity: number }[];
  totalUnits: number;
  estimatedCostInr: number;
  route: {
    waypoints: GeoPoint[];
    distanceKm: number;
    estimatedMinutes: number;
    riskScore: number;
    routeSource: 'osrm_live' | 'simulated_graph' | 'fallback_haversine';
    safetyStatus: 'unverified' | 'simulated_safe' | 'simulated_hazard' | 'blocked';
    confidenceLabel: string;
    avoidedSegments: string[];
  };
  status: 'pending_approval' | 'approved' | 'en_route' | 'rerouted' | 'delivered' | 'failed' | 'cancelled';
  progressPercent: number;
  etaMinutes: number;
  originalEtaMinutes: number;
  peopleServedEstimate: number;
  failureReason?: string;
  humanApprovedBy?: string;
  humanApprovedAt?: string;
  deliveredAt?: string;
  explainability: {
    decision: string;
    reasoning: string;
    contributingAgents: string[];
    constraints: string[];
    alternativesConsidered: string[];
    decisionMode: string;
  };
  disruptionHistory: {
    timestamp: string;
    type: string;
    description: string;
    previousEtaMinutes: number;
    newEtaMinutes: number;
    actionTaken: string;
  }[];
  dataSource: string;
}

export interface RoadSegment {
  segmentCode: string;
  name: string;
  corridor: string;
  from: GeoPoint;
  to: GeoPoint;
  status: 'open' | 'congested' | 'flooded' | 'blocked';
  riskScore: number;
  weatherHazard: string;
  reason: string;
  isSimulated: boolean;
}

export interface AgentStateRecord {
  agentId: string;
  name: string;
  role: string;
  status: string;
  progress: number;
  inputSummary: string;
  outputSummary: string;
  structuredOutput: Record<string, unknown>;
  messagesSent: { to: string; summary: string; timestamp: string }[];
  decisionMode: string;
}

export interface OptimizationComparison {
  before: {
    totalDeliveryMinutes: number;
    averageRiskScore: number;
    peopleServed: number;
    populationCoveragePct: number;
    supplyFulfillmentPct: number;
    vehiclesUtilized: number;
    wastageUnits: number;
    unmetDemandUnits: number;
  };
  after: {
    totalDeliveryMinutes: number;
    averageRiskScore: number;
    peopleServed: number;
    populationCoveragePct: number;
    supplyFulfillmentPct: number;
    vehiclesUtilized: number;
    wastageUnits: number;
    unmetDemandUnits: number;
  };
  improvements: {
    deliveryTimeSavedPct: number;
    riskReductionPct: number;
    coverageGainPct: number;
    fulfillmentGainPct: number;
    wastageReducedPct: number;
  };
  explanation: string;
}

export interface AgentRun {
  runId: string;
  scenarioName: string;
  triggerType: string;
  status: string;
  agents: AgentStateRecord[];
  events: {
    timestamp: string;
    timeLabel: string;
    agentId: string;
    agentName: string;
    message: string;
    level: 'info' | 'warning' | 'critical' | 'success';
  }[];
  generatedMissionCodes: string[];
  optimizationComparison?: OptimizationComparison;
  createdAt: string;
}

export interface DemandForecast {
  zoneCode: string;
  zoneName: string;
  horizonHours: 6 | 12 | 24;
  projectedDemand: SupplyInventory;
  availableAllocated: SupplyInventory;
  projectedShortage: SupplyInventory;
  shortageRiskScore: number;
  recommendedRedistribution: string[];
  explanation: string;
  modelMode: string;
}

export interface RealDatasetResponse {
  fileName: string;
  sizeBytes: number;
  sizeKb: number;
  sizeMb: number;
  under10MbLimit: boolean;
  provenance: string;
  metadata: {
    name: string;
    sources: string[];
    fetchedAt: string;
    maxAllowedSizeMb: number;
  };
  nasaEonetEvents: {
    id: string;
    title: string;
    category: string;
    date: string | null;
    coordinates: [number, number];
    sourceUrl: string | null;
  }[];
  usgsEarthquakes: {
    id: string;
    place: string;
    magnitude: number;
    time: string | null;
    coordinates: [number, number] | null;
    url: string | null;
  }[];
  vijayawadaFacilities: {
    osmId: number;
    type: string;
    name: string;
    fullAddress: string;
    lat: number;
    lng: number;
  }[];
}

export interface DashboardResponse {
  kpis: {
    activeIncidents: number;
    criticalZones: number;
    peopleAffected: number;
    criticalShortagesCount: number;
    availableVehicles: number;
    totalVehicles: number;
    activeMissionsCount: number;
    pendingApprovalCount: number;
    deliveredCount: number;
    totalMissionsCount: number;
    highRiskRoutes: number;
    predictedShortageAlerts: number;
    deliverySuccessRate: number;
  };
  activeIncident: {
    incidentCode: string;
    title: string;
    type: string;
    severity: string;
    severityScore: number;
    regionName: string;
    totalAffectedPopulation: number;
    riskFactors: string[];
    recommendedPriority: string;
    dataSource: string;
  } | null;
  weather: {
    condition: string;
    rainfallMmHr: number;
    windKmh: number;
    temperatureC: number;
    floodRiskLevel: string;
    hazardScore: number;
    provenanceLabel: string;
    advisory: string;
  } | null;
  zones: EmergencyZone[];
  supplyOverview: {
    category: SupplyCategory;
    label: string;
    available: number;
    warehouseStock: number;
    supplierStock: number;
    required: number;
    delivered: number;
    deficit: number;
  }[];
  severityDistribution: { name: string; count: number; color: string }[];
  recentMissions: Mission[];
  latestAgentRun: AgentRun | null;
  roads: RoadSegment[];
  resilienceStatus: {
    aiMode: string;
    weatherSource: string;
    dbMode: string;
  };
}

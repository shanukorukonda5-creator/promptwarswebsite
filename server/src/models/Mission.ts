import mongoose, { Schema, type Document } from 'mongoose';
import type { DataProvenance, GeoPoint, SupplyCategory } from './constants.js';

export interface IMissionCargo {
  category: SupplyCategory;
  quantity: number;
}

export interface IMissionExplainability {
  decision: string;
  reasoning: string;
  contributingAgents: string[];
  constraints: string[];
  alternativesConsidered: string[];
  decisionMode: 'AI Recommendation' | 'Rule-Based Decision';
}

export interface IDisruptionRecord {
  timestamp: Date;
  type: 'road_blockage' | 'weather_hazard' | 'vehicle_issue' | 'supply_shortage';
  description: string;
  previousEtaMinutes: number;
  newEtaMinutes: number;
  actionTaken: string;
}

export interface IMission extends Document {
  missionCode: string;
  incidentCode: string;
  orderCode: string;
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
  cargo: IMissionCargo[];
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
  status:
    | 'pending_approval'
    | 'approved'
    | 'en_route'
    | 'rerouted'
    | 'delivered'
    | 'failed'
    | 'cancelled';
  progressPercent: number;
  etaMinutes: number;
  originalEtaMinutes: number;
  peopleServedEstimate: number;
  failureReason?: string;
  humanApprovedBy?: string;
  humanApprovedAt?: Date;
  deliveredAt?: Date;
  explainability: IMissionExplainability;
  disruptionHistory: IDisruptionRecord[];
  dataSource: DataProvenance;
  createdAt: Date;
  updatedAt: Date;
}

const MissionSchema = new Schema<IMission>(
  {
    missionCode: { type: String, required: true, unique: true },
    incidentCode: { type: String, required: true },
    orderCode: { type: String, default: '' },
    zoneCode: { type: String, required: true },
    zoneName: { type: String, required: true },
    priority: { type: String, enum: ['critical', 'high', 'medium', 'low'], default: 'high' },
    priorityScore: { type: Number, default: 75 },
    sourceType: { type: String, enum: ['warehouse', 'supplier'], required: true },
    sourceCode: { type: String, required: true },
    sourceName: { type: String, required: true },
    sourceLocation: { lat: Number, lng: Number },
    destinationLocation: { lat: Number, lng: Number },
    vehicleCode: { type: String, required: true },
    vehicleName: { type: String, required: true },
    vehicleType: { type: String, required: true },
    cargo: [
      {
        category: { type: String, required: true },
        quantity: { type: Number, required: true },
      },
    ],
    totalUnits: { type: Number, default: 0 },
    estimatedCostInr: { type: Number, default: 0 },
    route: {
      waypoints: [{ lat: Number, lng: Number }],
      distanceKm: { type: Number, default: 0 },
      estimatedMinutes: { type: Number, default: 0 },
      riskScore: { type: Number, default: 0 },
      routeSource: {
        type: String,
        enum: ['osrm_live', 'simulated_graph', 'fallback_haversine'],
        default: 'simulated_graph',
      },
      safetyStatus: {
        type: String,
        enum: ['unverified', 'simulated_safe', 'simulated_hazard', 'blocked'],
        default: 'unverified',
      },
      confidenceLabel: { type: String, default: 'Simulated road network — unverified real-world passability' },
      avoidedSegments: [{ type: String }],
    },
    status: {
      type: String,
      enum: ['pending_approval', 'approved', 'en_route', 'rerouted', 'delivered', 'failed', 'cancelled'],
      default: 'pending_approval',
    },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    etaMinutes: { type: Number, default: 30 },
    originalEtaMinutes: { type: Number, default: 30 },
    peopleServedEstimate: { type: Number, default: 0 },
    failureReason: { type: String },
    humanApprovedBy: { type: String },
    humanApprovedAt: { type: Date },
    deliveredAt: { type: Date },
    explainability: {
      decision: { type: String, default: '' },
      reasoning: { type: String, default: '' },
      contributingAgents: [{ type: String }],
      constraints: [{ type: String }],
      alternativesConsidered: [{ type: String }],
      decisionMode: { type: String, default: 'Rule-Based Decision' },
    },
    disruptionHistory: [
      {
        timestamp: { type: Date, default: Date.now },
        type: { type: String },
        description: { type: String },
        previousEtaMinutes: { type: Number },
        newEtaMinutes: { type: Number },
        actionTaken: { type: String },
      },
    ],
    dataSource: { type: String, default: 'Simulated Data' },
  },
  { timestamps: true }
);

MissionSchema.index({ status: 1, priorityScore: -1 });
MissionSchema.index({ zoneCode: 1, createdAt: -1 });

export const Mission = mongoose.model<IMission>('Mission', MissionSchema);

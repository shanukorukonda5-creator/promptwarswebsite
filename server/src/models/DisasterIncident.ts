import mongoose, { Schema, type Document } from 'mongoose';
import type { DataProvenance, GeoPoint } from './constants.js';

export interface IDisasterIncident extends Document {
  incidentCode: string;
  title: string;
  type: 'flood' | 'cyclone' | 'earthquake' | 'supply_disruption' | 'multi_hazard';
  severity: 'low' | 'moderate' | 'high' | 'critical';
  severityScore: number;
  status: 'active' | 'contained' | 'resolved';
  epicenter: GeoPoint;
  regionName: string;
  affectedZoneCodes: string[];
  totalAffectedPopulation: number;
  riskFactors: string[];
  recommendedPriority: string;
  weatherSummary: {
    condition: string;
    rainfallMmHr: number;
    windKmh: number;
    floodRiskLevel: string;
    source: 'open_meteo_live' | 'simulated_weather';
  };
  dataSource: DataProvenance;
  isSimulated: boolean;
  startedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DisasterIncidentSchema = new Schema<IDisasterIncident>(
  {
    incidentCode: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    type: {
      type: String,
      enum: ['flood', 'cyclone', 'earthquake', 'supply_disruption', 'multi_hazard'],
      required: true,
    },
    severity: { type: String, enum: ['low', 'moderate', 'high', 'critical'], required: true },
    severityScore: { type: Number, required: true, min: 0, max: 100 },
    status: { type: String, enum: ['active', 'contained', 'resolved'], default: 'active' },
    epicenter: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    regionName: { type: String, required: true },
    affectedZoneCodes: [{ type: String }],
    totalAffectedPopulation: { type: Number, default: 0 },
    riskFactors: [{ type: String }],
    recommendedPriority: { type: String, default: 'Immediate multi-zone relief dispatch' },
    weatherSummary: {
      condition: { type: String, default: 'Heavy Monsoon Rain' },
      rainfallMmHr: { type: Number, default: 42 },
      windKmh: { type: Number, default: 48 },
      floodRiskLevel: { type: String, default: 'High' },
      source: { type: String, enum: ['open_meteo_live', 'simulated_weather'], default: 'simulated_weather' },
    },
    dataSource: { type: String, default: 'Simulated Data' },
    isSimulated: { type: Boolean, default: true },
    startedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const DisasterIncident = mongoose.model<IDisasterIncident>('DisasterIncident', DisasterIncidentSchema);

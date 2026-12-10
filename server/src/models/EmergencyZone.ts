import mongoose, { Schema, type Document } from 'mongoose';
import type { DataProvenance, GeoPoint, SupplyInventory } from './constants.js';

export interface IEmergencyZone extends Document {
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
  dataSource: DataProvenance;
  isSimulated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const supplyMapFields = {
  food: { type: Number, default: 0 },
  drinking_water: { type: Number, default: 0 },
  medicines: { type: Number, default: 0 },
  first_aid_kits: { type: Number, default: 0 },
  blankets: { type: Number, default: 0 },
  rescue_equipment: { type: Number, default: 0 },
  shelter_materials: { type: Number, default: 0 },
  hygiene_kits: { type: Number, default: 0 },
};

const EmergencyZoneSchema = new Schema<IEmergencyZone>(
  {
    zoneCode: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    district: { type: String, default: 'Vijayawada-Krishna Region' },
    coordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    radiusKm: { type: Number, default: 2.2 },
    population: { type: Number, required: true },
    vulnerablePopulation: { type: Number, default: 0 },
    severityLevel: { type: String, enum: ['low', 'moderate', 'high', 'critical'], required: true },
    severityScore: { type: Number, required: true, min: 0, max: 100 },
    accessStatus: { type: String, enum: ['open', 'restricted', 'blocked'], default: 'open' },
    sheltersCount: { type: Number, default: 1 },
    hospitalsCount: { type: Number, default: 1 },
    waterLevelMeters: { type: Number, default: 0 },
    requiredSupplies: supplyMapFields,
    deliveredSupplies: supplyMapFields,
    medicalUrgencyScore: { type: Number, default: 50, min: 0, max: 100 },
    dataSource: { type: String, default: 'Simulated Data' },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true }
);

EmergencyZoneSchema.index({ severityScore: -1 });

export const EmergencyZone = mongoose.model<IEmergencyZone>('EmergencyZone', EmergencyZoneSchema);

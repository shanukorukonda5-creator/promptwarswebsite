import mongoose, { Schema, type Document } from 'mongoose';
import type { SupplyInventory } from './constants.js';

export interface IDemandForecast extends Document {
  forecastBatchId: string;
  zoneCode: string;
  zoneName: string;
  horizonHours: 6 | 12 | 24;
  projectedDemand: SupplyInventory;
  availableAllocated: SupplyInventory;
  projectedShortage: SupplyInventory;
  shortageRiskScore: number;
  recommendedRedistribution: string[];
  explanation: string;
  modelMode: 'deterministic' | 'gemini_enhanced';
  generatedAt: Date;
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

const DemandForecastSchema = new Schema<IDemandForecast>(
  {
    forecastBatchId: { type: String, required: true },
    zoneCode: { type: String, required: true },
    zoneName: { type: String, required: true },
    horizonHours: { type: Number, enum: [6, 12, 24], required: true },
    projectedDemand: supplyMapFields,
    availableAllocated: supplyMapFields,
    projectedShortage: supplyMapFields,
    shortageRiskScore: { type: Number, default: 0 },
    recommendedRedistribution: [{ type: String }],
    explanation: { type: String, default: '' },
    modelMode: { type: String, enum: ['deterministic', 'gemini_enhanced'], default: 'deterministic' },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

DemandForecastSchema.index({ horizonHours: 1, zoneCode: 1, generatedAt: -1 });

export const DemandForecast = mongoose.model<IDemandForecast>('DemandForecast', DemandForecastSchema);

import mongoose, { Schema, type Document } from 'mongoose';
import type { DataProvenance, GeoPoint, SupplyCategory, SupplyInventory } from './constants.js';

export interface ISupplier extends Document {
  supplierCode: string;
  name: string;
  city: string;
  location: GeoPoint;
  categories: SupplyCategory[];
  inventory: SupplyInventory;
  unitCostMap: SupplyInventory;
  reliabilityScore: number;
  leadTimeHours: number;
  status: 'active' | 'delayed' | 'unavailable';
  dataSource: DataProvenance;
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

const SupplierSchema = new Schema<ISupplier>(
  {
    supplierCode: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    city: { type: String, required: true },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    categories: [{ type: String }],
    inventory: supplyMapFields,
    unitCostMap: supplyMapFields,
    reliabilityScore: { type: Number, default: 0.9, min: 0, max: 1 },
    leadTimeHours: { type: Number, default: 2 },
    status: { type: String, enum: ['active', 'delayed', 'unavailable'], default: 'active' },
    dataSource: { type: String, default: 'Simulated Data' },
  },
  { timestamps: true }
);

export const Supplier = mongoose.model<ISupplier>('Supplier', SupplierSchema);

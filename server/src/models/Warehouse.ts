import mongoose, { Schema, type Document } from 'mongoose';
import type { DataProvenance, GeoPoint, SupplyInventory } from './constants.js';

export interface IWarehouse extends Document {
  warehouseCode: string;
  name: string;
  city: string;
  location: GeoPoint;
  inventory: SupplyInventory;
  capacityUnits: number;
  operationalStatus: 'operational' | 'limited' | 'offline';
  managerName: string;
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

const WarehouseSchema = new Schema<IWarehouse>(
  {
    warehouseCode: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    city: { type: String, required: true },
    location: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    inventory: supplyMapFields,
    capacityUnits: { type: Number, required: true },
    operationalStatus: { type: String, enum: ['operational', 'limited', 'offline'], default: 'operational' },
    managerName: { type: String, default: 'Depot Officer' },
    dataSource: { type: String, default: 'Simulated Data' },
  },
  { timestamps: true }
);

export const Warehouse = mongoose.model<IWarehouse>('Warehouse', WarehouseSchema);

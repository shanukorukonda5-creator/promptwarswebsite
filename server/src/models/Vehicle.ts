import mongoose, { Schema, type Document } from 'mongoose';
import type { DataProvenance, GeoPoint, VehicleType } from './constants.js';

export interface IVehicle extends Document {
  vehicleCode: string;
  name: string;
  type: VehicleType;
  capacityUnits: number;
  maxWeightKg: number;
  speedKmh: number;
  currentLocation: GeoPoint & { label: string };
  homeWarehouseCode: string;
  status: 'available' | 'assigned' | 'en_route' | 'delivering' | 'returning' | 'maintenance';
  assignedMissionCode: string | null;
  fuelPercent: number;
  dataSource: DataProvenance;
  createdAt: Date;
  updatedAt: Date;
}

const VehicleSchema = new Schema<IVehicle>(
  {
    vehicleCode: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    type: {
      type: String,
      enum: ['relief_truck', 'medical_van', 'water_tanker', 'ambulance', 'rescue_vehicle'],
      required: true,
    },
    capacityUnits: { type: Number, required: true },
    maxWeightKg: { type: Number, required: true },
    speedKmh: { type: Number, default: 42 },
    currentLocation: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
      label: { type: String, default: 'Staging Depot' },
    },
    homeWarehouseCode: { type: String, required: true },
    status: {
      type: String,
      enum: ['available', 'assigned', 'en_route', 'delivering', 'returning', 'maintenance'],
      default: 'available',
    },
    assignedMissionCode: { type: String, default: null },
    fuelPercent: { type: Number, default: 95, min: 0, max: 100 },
    dataSource: { type: String, default: 'Simulated Data' },
  },
  { timestamps: true }
);

export const Vehicle = mongoose.model<IVehicle>('Vehicle', VehicleSchema);

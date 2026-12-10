import mongoose, { Schema, type Document } from 'mongoose';
import type { DataProvenance, SupplyCategory } from './constants.js';

export interface IReliefOrderItem {
  category: SupplyCategory;
  quantity: number;
  fulfilledQuantity: number;
}

export interface IReliefOrder extends Document {
  orderCode: string;
  zoneCode: string;
  zoneName: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  priorityScore: number;
  items: IReliefOrderItem[];
  deadlineMinutes: number;
  status: 'pending' | 'planned' | 'in_progress' | 'fulfilled' | 'partial' | 'cancelled';
  requestedBy: string;
  notes: string;
  dataSource: DataProvenance;
  createdAt: Date;
  updatedAt: Date;
}

const ReliefOrderSchema = new Schema<IReliefOrder>(
  {
    orderCode: { type: String, required: true, unique: true },
    zoneCode: { type: String, required: true },
    zoneName: { type: String, required: true },
    priority: { type: String, enum: ['critical', 'high', 'medium', 'low'], required: true },
    priorityScore: { type: Number, default: 50 },
    items: [
      {
        category: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        fulfilledQuantity: { type: Number, default: 0 },
      },
    ],
    deadlineMinutes: { type: Number, default: 120 },
    status: {
      type: String,
      enum: ['pending', 'planned', 'in_progress', 'fulfilled', 'partial', 'cancelled'],
      default: 'pending',
    },
    requestedBy: { type: String, default: 'District Emergency Officer' },
    notes: { type: String, default: '' },
    dataSource: { type: String, default: 'Simulated Data' },
  },
  { timestamps: true }
);

export const ReliefOrder = mongoose.model<IReliefOrder>('ReliefOrder', ReliefOrderSchema);

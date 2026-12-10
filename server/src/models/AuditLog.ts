import mongoose, { Schema, type Document } from 'mongoose';
import type { DataProvenance } from './constants.js';

export interface IAuditLog extends Document {
  logCode: string;
  category:
    | 'agent_decision'
    | 'human_approval'
    | 'mission_lifecycle'
    | 'route_replan'
    | 'inventory_change'
    | 'simulation_event';
  actor: string;
  action: string;
  entityType: string;
  entityCode: string;
  summary: string;
  details: Record<string, unknown>;
  provenance: DataProvenance;
  timestamp: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    logCode: { type: String, required: true, unique: true },
    category: {
      type: String,
      enum: [
        'agent_decision',
        'human_approval',
        'mission_lifecycle',
        'route_replan',
        'inventory_change',
        'simulation_event',
      ],
      required: true,
    },
    actor: { type: String, required: true },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityCode: { type: String, required: true },
    summary: { type: String, required: true },
    details: { type: Schema.Types.Mixed, default: {} },
    provenance: { type: String, default: 'Rule-Based Decision' },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

AuditLogSchema.index({ timestamp: -1 });
AuditLogSchema.index({ category: 1, timestamp: -1 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);

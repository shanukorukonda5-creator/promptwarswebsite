import mongoose, { Schema, type Document } from 'mongoose';
import type { GeoPoint } from './constants.js';

export interface IRoadSegment extends Document {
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
  createdAt: Date;
  updatedAt: Date;
}

const RoadSegmentSchema = new Schema<IRoadSegment>(
  {
    segmentCode: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    corridor: { type: String, required: true },
    from: { lat: { type: Number, required: true }, lng: { type: Number, required: true } },
    to: { lat: { type: Number, required: true }, lng: { type: Number, required: true } },
    status: { type: String, enum: ['open', 'congested', 'flooded', 'blocked'], default: 'open' },
    riskScore: { type: Number, default: 15, min: 0, max: 100 },
    weatherHazard: { type: String, default: 'Moderate Rain' },
    reason: { type: String, default: 'Passable under caution (simulated status)' },
    isSimulated: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const RoadSegment = mongoose.model<IRoadSegment>('RoadSegment', RoadSegmentSchema);

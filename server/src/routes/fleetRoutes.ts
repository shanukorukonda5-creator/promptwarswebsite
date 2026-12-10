import { Router } from 'express';
import { z } from 'zod';
import { Vehicle } from '../models/Vehicle.js';
import { Mission } from '../models/Mission.js';
import { RoadSegment } from '../models/RoadSegment.js';
import { EmergencyZone } from '../models/EmergencyZone.js';
import { Warehouse } from '../models/Warehouse.js';
import { AuditLog } from '../models/AuditLog.js';
import { SUPPLY_CATEGORIES } from '../models/constants.js';
import { computeSafeRoute } from '../services/routingService.js';
import { socketBus } from '../socket/socketBus.js';

export const fleetRouter = Router();

fleetRouter.get('/overview', async (_req, res) => {
  const [vehicles, missions, roads, zones, warehouses] = await Promise.all([
    Vehicle.find().sort({ vehicleCode: 1 }),
    Mission.find().sort({ priorityScore: -1, createdAt: -1 }),
    RoadSegment.find().sort({ segmentCode: 1 }),
    EmergencyZone.find().sort({ zoneCode: 1 }),
    Warehouse.find().sort({ warehouseCode: 1 }),
  ]);
  res.json({ vehicles, missions, roads, zones, warehouses });
});

const createMissionSchema = z.object({
  zoneCode: z.string().min(2),
  warehouseCode: z.string().min(2),
  vehicleCode: z.string().min(2),
  category: z.enum(SUPPLY_CATEGORIES),
  quantity: z.number().int().min(1).max(5000),
  priority: z.enum(['critical', 'high', 'medium', 'low']).default('high'),
});

fleetRouter.post('/missions', async (req, res) => {
  const parsed = createMissionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid mission payload', details: parsed.error.flatten() });
  }
  const { zoneCode, warehouseCode, vehicleCode, category, quantity, priority } = parsed.data;

  const [zone, wh, veh, roads] = await Promise.all([
    EmergencyZone.findOne({ zoneCode }),
    Warehouse.findOne({ warehouseCode }),
    Vehicle.findOne({ vehicleCode }),
    RoadSegment.find(),
  ]);
  if (!zone || !wh || !veh) {
    return res.status(404).json({ error: 'Zone, warehouse, or vehicle not found' });
  }
  if (veh.status !== 'available') {
    return res.status(400).json({ error: `Vehicle ${veh.vehicleCode} is currently ${veh.status}` });
  }
  if (quantity > veh.capacityUnits) {
    return res.status(400).json({ error: `Quantity (${quantity}) exceeds ${veh.name} capacity (${veh.capacityUnits})` });
  }

  const route = await computeSafeRoute(wh.location, zone.coordinates, roads, veh.speedKmh, 55, true);
  const code = `MSN-${Date.now().toString().slice(-5)}`;
  const priorityScore = priority === 'critical' ? 94 : priority === 'high' ? 80 : priority === 'medium' ? 60 : 40;

  const mission = await Mission.create({
    missionCode: code,
    incidentCode: 'INC-VJA-2026-01',
    zoneCode: zone.zoneCode,
    zoneName: zone.name,
    priority,
    priorityScore,
    sourceType: 'warehouse',
    sourceCode: wh.warehouseCode,
    sourceName: wh.name,
    sourceLocation: wh.location,
    destinationLocation: zone.coordinates,
    vehicleCode: veh.vehicleCode,
    vehicleName: veh.name,
    vehicleType: veh.type,
    cargo: [{ category, quantity }],
    totalUnits: quantity,
    estimatedCostInr: quantity * 120,
    route,
    status: 'pending_approval',
    progressPercent: 0,
    etaMinutes: route.estimatedMinutes,
    originalEtaMinutes: route.estimatedMinutes,
    peopleServedEstimate: Math.min(zone.population, Math.round(quantity * 0.45)),
    explainability: {
      decision: `Manual relief mission created: ${veh.name} (${wh.name} -> ${zone.name})`,
      reasoning: `Operator requested ${quantity} units of ${category.replace('_', ' ')}; Route Safety Agent calculated ${route.distanceKm} km path (risk ${route.riskScore}).`,
      contributingAgents: ['Route Safety Agent', 'Fleet Coordination Agent'],
      constraints: [`Capacity <= ${veh.capacityUnits}`, 'Pending Human Approval Gate'],
      alternativesConsidered: [],
      decisionMode: 'Rule-Based Decision',
    },
    dataSource: 'Human Approved Action',
  });

  veh.status = 'assigned';
  veh.assignedMissionCode = code;
  await veh.save();

  socketBus.emit('mission:created', mission);
  return res.status(201).json({ mission });
});

const approveBodySchema = z.object({
  approvedBy: z.string().trim().min(2).max(80).default('Command Center Operator'),
});

const reassignBodySchema = z.object({
  vehicleCode: z.string().trim().min(2).max(40),
});

const cancelBodySchema = z.object({
  reason: z.string().trim().min(2).max(200).default('Cancelled by command center operator'),
});

fleetRouter.post('/missions/:code/approve', async (req, res) => {
  const parsed = approveBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid approval payload' });

  const mission = await Mission.findOne({ missionCode: req.params.code });
  if (!mission) return res.status(404).json({ error: 'Mission not found' });
  if (mission.status !== 'pending_approval') {
    return res.status(400).json({ error: `Mission is already ${mission.status}` });
  }

  mission.status = 'en_route';
  mission.progressPercent = 8;
  mission.humanApprovedBy = parsed.data.approvedBy;
  mission.humanApprovedAt = new Date();
  await mission.save();

  await Vehicle.updateOne(
    { vehicleCode: mission.vehicleCode },
    { $set: { status: 'en_route', assignedMissionCode: mission.missionCode } }
  );

  await AuditLog.create({
    logCode: `AUD-APP-${Date.now()}`,
    category: 'human_approval',
    actor: mission.humanApprovedBy,
    action: 'MISSION_APPROVED_AND_DISPATCHED',
    entityType: 'Mission',
    entityCode: mission.missionCode,
    summary: `Operator approved ${mission.missionCode} (${mission.vehicleName} -> ${mission.zoneName}).`,
    provenance: 'Human Approved Action',
  });

  socketBus.emit('mission:updated', mission);
  return res.json({ mission });
});

fleetRouter.post('/missions/approve-all', async (req, res) => {
  const parsed = approveBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid approval payload' });

  const pending = await Mission.find({ status: 'pending_approval' });
  const actor = parsed.data.approvedBy;
  const approvedCodes: string[] = [];

  for (const m of pending) {
    m.status = 'en_route';
    m.progressPercent = 10;
    m.humanApprovedBy = actor;
    m.humanApprovedAt = new Date();
    await m.save();
    await Vehicle.updateOne(
      { vehicleCode: m.vehicleCode },
      { $set: { status: 'en_route', assignedMissionCode: m.missionCode } }
    );
    approvedCodes.push(m.missionCode);
  }

  if (approvedCodes.length > 0) {
    socketBus.emit('missions:batch_approved', { approvedCodes });
    await AuditLog.create({
      logCode: `AUD-BATCH-${Date.now()}`,
      category: 'human_approval',
      actor,
      action: 'BATCH_APPROVAL_DISPATCH',
      entityType: 'Mission',
      entityCode: approvedCodes.join(', '),
      summary: `Human operator approved ${approvedCodes.length} pending missions for autonomous execution.`,
      provenance: 'Human Approved Action',
    });
  }

  return res.json({ approvedCount: approvedCodes.length, approvedCodes });
});

fleetRouter.post('/missions/:code/reassign', async (req, res) => {
  const parsed = reassignBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'vehicleCode is required' });
  const { vehicleCode } = parsed.data;

  const [mission, newVehicle] = await Promise.all([
    Mission.findOne({ missionCode: req.params.code }),
    Vehicle.findOne({ vehicleCode }),
  ]);
  if (!mission || !newVehicle) return res.status(404).json({ error: 'Mission or vehicle not found' });
  if (newVehicle.status !== 'available') {
    return res.status(400).json({ error: `Vehicle ${vehicleCode} is not available (${newVehicle.status})` });
  }
  if (mission.totalUnits > newVehicle.capacityUnits) {
    return res.status(400).json({ error: `Cargo (${mission.totalUnits}) exceeds ${newVehicle.name} capacity (${newVehicle.capacityUnits})` });
  }

  const prevVehicleCode = mission.vehicleCode;
  await Vehicle.updateOne({ vehicleCode: prevVehicleCode }, { $set: { status: 'available', assignedMissionCode: null } });

  newVehicle.status = mission.status === 'pending_approval' ? 'assigned' : 'en_route';
  newVehicle.assignedMissionCode = mission.missionCode;
  await newVehicle.save();

  mission.vehicleCode = newVehicle.vehicleCode;
  mission.vehicleName = newVehicle.name;
  mission.vehicleType = newVehicle.type;
  await mission.save();

  await AuditLog.create({
    logCode: `AUD-REASSIGN-${Date.now()}`,
    category: 'mission_lifecycle',
    actor: 'Fleet Operator',
    action: 'VEHICLE_REASSIGNED',
    entityType: 'Mission',
    entityCode: mission.missionCode,
    summary: `Reassigned ${mission.missionCode} from ${prevVehicleCode} to ${newVehicle.name}.`,
    provenance: 'Human Approved Action',
  });

  socketBus.emit('mission:updated', mission);
  return res.json({ mission });
});

fleetRouter.post('/missions/:code/cancel', async (req, res) => {
  const parsed = cancelBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: 'Invalid cancellation payload' });

  const mission = await Mission.findOne({ missionCode: req.params.code });
  if (!mission) return res.status(404).json({ error: 'Mission not found' });
  if (mission.status === 'delivered' || mission.status === 'cancelled') {
    return res.status(400).json({ error: `Cannot cancel mission in ${mission.status} state` });
  }

  mission.status = 'cancelled';
  mission.failureReason = parsed.data.reason;
  await mission.save();

  await Vehicle.updateOne({ vehicleCode: mission.vehicleCode }, { $set: { status: 'available', assignedMissionCode: null } });

  await AuditLog.create({
    logCode: `AUD-CANCEL-${Date.now()}`,
    category: 'mission_lifecycle',
    actor: 'Command Center Operator',
    action: 'MISSION_CANCELLED',
    entityType: 'Mission',
    entityCode: mission.missionCode,
    summary: `Cancelled ${mission.missionCode} (${mission.failureReason}).`,
    provenance: 'Human Approved Action',
  });

  socketBus.emit('mission:updated', mission);
  return res.json({ mission });
});

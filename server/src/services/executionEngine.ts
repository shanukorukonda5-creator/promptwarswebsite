import { Mission, type IMission } from '../models/Mission.js';
import { Vehicle } from '../models/Vehicle.js';
import { EmergencyZone } from '../models/EmergencyZone.js';
import { RoadSegment } from '../models/RoadSegment.js';
import { AuditLog } from '../models/AuditLog.js';
import { computeSafeRoute } from './routingService.js';
import { socketBus } from '../socket/socketBus.js';

let tickerHandle: NodeJS.Timeout | null = null;

function interpolatePoint(waypoints: { lat: number; lng: number }[], progressPct: number) {
  if (!waypoints || waypoints.length === 0) return { lat: 16.5062, lng: 80.648 };
  if (waypoints.length === 1 || progressPct <= 0) return waypoints[0];
  if (progressPct >= 100) return waypoints[waypoints.length - 1];

  const totalSegs = waypoints.length - 1;
  const scaled = (progressPct / 100) * totalSegs;
  const idx = Math.min(totalSegs - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const a = waypoints[idx];
  const b = waypoints[idx + 1];
  return {
    lat: Number((a.lat + (b.lat - a.lat) * localT).toFixed(5)),
    lng: Number((a.lng + (b.lng - a.lng) * localT).toFixed(5)),
  };
}

export function startLiveExecutionTicker() {
  if (tickerHandle) return;
  tickerHandle = setInterval(async () => {
    try {
      const activeMissions = await Mission.find({ status: { $in: ['en_route', 'rerouted', 'approved'] } });
      if (activeMissions.length === 0) return;

      for (const mission of activeMissions) {
        if (mission.status === 'approved') {
          mission.status = 'en_route';
        }
        const step = 4; // 4% progress every 4 seconds during active demo
        const nextProgress = Math.min(100, (mission.progressPercent || 0) + step);
        mission.progressPercent = nextProgress;
        mission.etaMinutes = Math.max(0, Math.round((mission.route.estimatedMinutes * (100 - nextProgress)) / 100));

        const pos = interpolatePoint(mission.route.waypoints, nextProgress);
        await Vehicle.updateOne(
          { vehicleCode: mission.vehicleCode },
          {
            $set: {
              'currentLocation.lat': pos.lat,
              'currentLocation.lng': pos.lng,
              'currentLocation.label':
                nextProgress >= 100 ? `Delivered at ${mission.zoneCode}` : `En Route to ${mission.zoneCode}`,
              status: nextProgress >= 100 ? 'available' : 'en_route',
              assignedMissionCode: nextProgress >= 100 ? null : mission.missionCode,
            },
          }
        );

        if (nextProgress >= 100) {
          mission.status = 'delivered';
          mission.deliveredAt = new Date();
          const incOps: Record<string, number> = {};
          for (const item of mission.cargo) {
            incOps[`deliveredSupplies.${item.category}`] = item.quantity;
          }
          await EmergencyZone.updateOne({ zoneCode: mission.zoneCode }, { $inc: incOps });
          await AuditLog.create({
            logCode: `AUD-${Date.now()}-${mission.missionCode}`,
            category: 'mission_lifecycle',
            actor: 'Autonomous Execution Agent',
            action: 'MISSION_DELIVERED',
            entityType: 'Mission',
            entityCode: mission.missionCode,
            summary: `${mission.vehicleName} completed delivery of ${mission.totalUnits} units to ${mission.zoneName}.`,
            provenance: 'Rule-Based Decision',
          });
          socketBus.emit('mission:delivered', {
            missionCode: mission.missionCode,
            zoneName: mission.zoneName,
            vehicleName: mission.vehicleName,
          });
        }

        await mission.save();
        socketBus.emit('vehicle:moved', {
          vehicleCode: mission.vehicleCode,
          lat: pos.lat,
          lng: pos.lng,
          progressPercent: nextProgress,
          missionCode: mission.missionCode,
        });
      }
      socketBus.emit('execution:tick', { activeCount: activeMissions.length });
    } catch {
      // ignore transient tick errors during shutdown/seed resets
    }
  }, 4000);
}

export function stopLiveExecutionTicker() {
  if (tickerHandle) {
    clearInterval(tickerHandle);
    tickerHandle = null;
  }
}

export async function triggerDynamicDisruptionReplan(params: {
  disruptionType: 'road_blockage' | 'weather_hazard' | 'supply_shortage';
  targetSegmentCode?: string;
  description?: string;
  weatherHazardScore?: number;
}) {
  const { disruptionType, targetSegmentCode, description, weatherHazardScore = 78 } = params;
  const roadSegments = await RoadSegment.find();

  let affectedSegment = roadSegments.find((s) => s.segmentCode === targetSegmentCode);
  if (!affectedSegment && disruptionType === 'road_blockage') {
    affectedSegment = roadSegments.find((s) => s.status === 'open' || s.status === 'congested') || roadSegments[0];
  }

  if (affectedSegment && disruptionType === 'road_blockage') {
    affectedSegment.status = 'blocked';
    affectedSegment.riskScore = 96;
    affectedSegment.reason = description || 'Simulated sudden culvert collapse / flood surge during active convoy';
    await affectedSegment.save();
    socketBus.emit('road:updated', affectedSegment);
  }

  const activeMissions = await Mission.find({
    status: { $in: ['en_route', 'rerouted', 'pending_approval', 'approved'] },
  });

  const replannedMissions: IMission[] = [];
  const updatedSegments = await RoadSegment.find();

  // Replan up to 3 active missions (or all matching)
  for (const mission of activeMissions.slice(0, 4)) {
    const vehicle = await Vehicle.findOne({ vehicleCode: mission.vehicleCode });
    const speed = vehicle?.speedKmh ?? 40;
    const prevEta = mission.etaMinutes;

    const currentOrigin =
      mission.progressPercent > 0 && mission.progressPercent < 95 && vehicle
        ? { lat: vehicle.currentLocation.lat, lng: vehicle.currentLocation.lng }
        : mission.sourceLocation;

    const newRoute = await computeSafeRoute(
      currentOrigin,
      mission.destinationLocation,
      updatedSegments,
      speed,
      weatherHazardScore,
      true
    );

    const remainingFraction = Math.max(0.25, (100 - mission.progressPercent) / 100);
    const newEta = Math.max(6, Math.round(newRoute.estimatedMinutes * remainingFraction) + 4);
    const actionTaken =
      disruptionType === 'road_blockage'
        ? `Route Safety Agent flagged ${affectedSegment?.name ?? 'corridor'}; Fleet & Mission Planning Agents computed bypass route (ETA ${prevEta}m -> ${newEta}m).`
        : disruptionType === 'weather_hazard'
          ? `Weather Agent detected severe squall (${weatherHazardScore}/100); Mission Planning Agent adjusted speed & risk buffer (ETA ${prevEta}m -> ${newEta}m).`
          : `Supply Chain Agent re-balanced cargo priority and updated dispatch schedule (ETA ${prevEta}m -> ${newEta}m).`;

    mission.route = newRoute;
    mission.etaMinutes = newEta;
    if (mission.status === 'en_route' || mission.status === 'approved') {
      mission.status = 'rerouted';
    }
    mission.disruptionHistory.push({
      timestamp: new Date(),
      type: disruptionType,
      description:
        description ||
        (affectedSegment ? `${affectedSegment.name} became blocked while vehicle was en route` : 'Severe monsoon disruption'),
      previousEtaMinutes: prevEta,
      newEtaMinutes: newEta,
      actionTaken,
    });
    mission.explainability.reasoning = `${mission.explainability.reasoning} | Replanned: ${actionTaken}`;

    await mission.save();
    replannedMissions.push(mission);
    socketBus.emit('mission:updated', mission);
  }

  const eventSummary =
    disruptionType === 'road_blockage'
      ? `Disruption detected on ${affectedSegment?.name ?? 'active corridor'}. Swarm replanned ${replannedMissions.length} missions with bypass routes.`
      : `Dynamic ${disruptionType.replace('_', ' ')} triggered. Swarm replanned ${replannedMissions.length} active missions.`;

  await AuditLog.create({
    logCode: `AUD-REPLAN-${Date.now()}`,
    category: 'route_replan',
    actor: 'Route Safety Agent -> Fleet Agent -> Mission Planning Agent',
    action: 'DYNAMIC_REPLAN_COMPLETED',
    entityType: 'Swarm',
    entityCode: affectedSegment?.segmentCode ?? 'WEATHER-SURGE',
    summary: eventSummary,
    details: {
      disruptionType,
      replannedMissionCodes: replannedMissions.map((m) => m.missionCode),
    },
    provenance: 'Rule-Based Decision',
  });

  socketBus.emit('swarm:event', {
    timestamp: new Date().toISOString(),
    timeLabel: new Date().toTimeString().slice(0, 8),
    agentId: 'route_safety',
    agentName: 'Route Safety Agent',
    message: eventSummary,
    level: 'warning',
  });

  return {
    affectedSegment,
    replannedMissions,
    summary: eventSummary,
  };
}

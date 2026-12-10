import { useEffect, useMemo, useState } from 'react';
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import { ExternalLink, Filter, Hospital, Layers, MapPin, Navigation, ShieldAlert, Truck, Warehouse as WarehouseIcon } from 'lucide-react';
import type { EmergencyZone, Mission, RealDatasetResponse, RoadSegment, Supplier, Vehicle, Warehouse } from '../types/domain';
import { Panel, ProvenanceTag, StatusBadge } from '../components/ui/Primitives';
import { apiRequest } from '../lib/api';

function makeDivIcon(color: string, label: string, shape: 'circle' | 'square' | 'diamond' = 'circle') {
  const radius = shape === 'circle' ? '9999px' : shape === 'square' ? '4px' : '3px';
  const rotate = shape === 'diamond' ? 'transform: rotate(45deg);' : '';
  const innerRotate = shape === 'diamond' ? 'transform: rotate(-45deg);' : '';
  return L.divIcon({
    className: 'custom-map-marker',
    html: `<div style="width:24px;height:24px;border-radius:${radius};background:${color};border:2px solid #060b16;box-shadow:0 0 10px ${color}80;display:flex;align-items:center;justify-content:center;color:#060b16;font-weight:800;font-size:10px;${rotate}"><span style="${innerRotate}">${label}</span></div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

type SelectedItem =
  | { kind: 'zone'; data: EmergencyZone }
  | { kind: 'warehouse'; data: Warehouse }
  | { kind: 'supplier'; data: Supplier }
  | { kind: 'vehicle'; data: Vehicle }
  | { kind: 'mission'; data: Mission }
  | { kind: 'road'; data: RoadSegment }
  | { kind: 'hospital'; data: RealDatasetResponse['vijayawadaFacilities'][number] }
  | null;

export function LiveMapPage({
  zones,
  warehouses,
  suppliers,
  vehicles,
  missions,
  roads,
}: {
  zones: EmergencyZone[];
  warehouses: Warehouse[];
  suppliers: Supplier[];
  vehicles: Vehicle[];
  missions: Mission[];
  roads: RoadSegment[];
}) {
  const [filters, setFilters] = useState({
    zones: true,
    hospitals: true,
    warehouses: true,
    suppliers: true,
    vehicles: true,
    routes: true,
    roads: true,
  });
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [realFacilities, setRealFacilities] = useState<RealDatasetResponse['vijayawadaFacilities']>([]);

  useEffect(() => {
    apiRequest<RealDatasetResponse>('/api/datasets/real')
      .then((d) => setRealFacilities(d.vijayawadaFacilities || []))
      .catch(() => {});
  }, []);

  const activeMissions = useMemo(
    () => missions.filter((m) => ['en_route', 'rerouted', 'pending_approval', 'approved'].includes(m.status)),
    [missions]
  );

  const icons = useMemo(
    () => ({
      warehouse: makeDivIcon('#06b6d4', 'W', 'square'),
      supplier: makeDivIcon('#a855f7', 'S', 'diamond'),
      vehicleEnRoute: makeDivIcon('#10b981', 'V', 'circle'),
      vehicleReady: makeDivIcon('#38bdf8', 'V', 'circle'),
      shelter: makeDivIcon('#f59e0b', 'H', 'square'),
    }),
    []
  );

  const toggle = (key: keyof typeof filters) => setFilters((f) => ({ ...f, [key]: !f[key] }));

  return (
    <div className="space-y-4">
      {/* Filter & Legend Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
            <Filter className="h-3.5 w-3.5 text-cyan-400" /> Layers:
          </span>
          {(
            [
              ['zones', 'Disaster Zones'],
              ['hospitals', `OSM Hospitals (${realFacilities.length})`],
              ['warehouses', 'Warehouses'],
              ['suppliers', 'Suppliers'],
              ['vehicles', 'Fleet Vehicles'],
              ['routes', 'Delivery Routes'],
              ['roads', 'Road Hazards'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={filters[key]}
              onClick={() => toggle(key)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                filters[key]
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-slate-900/60 text-slate-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Critical / Blocked</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" /> Warehouse</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-purple-400" /> Supplier</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Active Vehicle</span>
          <ProvenanceTag label="Simulated Data" />
        </div>
      </div>

      {/* Map + Inspector */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="glass-panel overflow-hidden rounded-xl border border-cyan-500/20 lg:col-span-8">
          <div className="h-[580px] w-full">
            <MapContainer center={[16.51, 80.64]} zoom={11} className="h-full w-full">
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                className="brightness-[0.55] contrast-[1.15] invert hue-rotate-180 saturate-[0.6]"
              />

              {/* Emergency Zones */}
              {filters.zones &&
                zones.map((z) => {
                  const color =
                    z.severityLevel === 'critical'
                      ? '#ef4444'
                      : z.severityLevel === 'high'
                        ? '#f97316'
                        : '#eab308';
                  return (
                    <Circle
                      key={z.zoneCode}
                      center={[z.coordinates.lat, z.coordinates.lng]}
                      radius={z.radiusKm * 900}
                      pathOptions={{ color, fillColor: color, fillOpacity: 0.2, weight: 2 }}
                      eventHandlers={{ click: () => setSelected({ kind: 'zone', data: z }) }}
                    >
                      <Popup>
                        <div className="text-xs">
                          <div className="font-bold">{z.name}</div>
                          <div>Severity: {z.severityScore}/100 ({z.severityLevel})</div>
                          <div>Population: {z.population} ({z.vulnerablePopulation} vulnerable)</div>
                          <div>Shelters: {z.sheltersCount} · Hospitals: {z.hospitalsCount}</div>
                        </div>
                      </Popup>
                    </Circle>
                  );
                })}

              {/* Road Corridors */}
              {filters.roads &&
                roads.map((r) => {
                  const color =
                    r.status === 'blocked' || r.status === 'flooded'
                      ? '#ef4444'
                      : r.status === 'congested'
                        ? '#f59e0b'
                        : '#10b981';
                  return (
                    <Polyline
                      key={r.segmentCode}
                      positions={[
                        [r.from.lat, r.from.lng],
                        [r.to.lat, r.to.lng],
                      ]}
                      pathOptions={{
                        color,
                        weight: r.status === 'blocked' ? 5 : 3.5,
                        dashArray: r.status === 'blocked' || r.status === 'flooded' ? '6, 6' : undefined,
                      }}
                      eventHandlers={{ click: () => setSelected({ kind: 'road', data: r }) }}
                    />
                  );
                })}

              {/* Mission Delivery Routes */}
              {filters.routes &&
                activeMissions.map((m) => {
                  const color =
                    m.status === 'rerouted'
                      ? '#f59e0b'
                      : m.status === 'pending_approval'
                        ? '#a855f7'
                        : '#06b6d4';
                  return (
                    <Polyline
                      key={m.missionCode}
                      positions={m.route.waypoints.map((w) => [w.lat, w.lng] as [number, number])}
                      pathOptions={{ color, weight: 3, opacity: 0.85 }}
                      eventHandlers={{ click: () => setSelected({ kind: 'mission', data: m }) }}
                    />
                  );
                })}

              {/* Real OpenStreetMap Vijayawada Hospitals */}
              {filters.hospitals &&
                realFacilities.map((h) => (
                  <Marker
                    key={h.osmId}
                    position={[h.lat, h.lng]}
                    icon={icons.shelter}
                    eventHandlers={{ click: () => setSelected({ kind: 'hospital', data: h }) }}
                  >
                    <Popup>
                      <div className="text-xs font-semibold">{h.name}</div>
                      <div className="text-[11px] text-emerald-300">Live OpenStreetMap Facility (ID {h.osmId})</div>
                    </Popup>
                  </Marker>
                ))}

              {/* Warehouses */}
              {filters.warehouses &&
                warehouses.map((w) => (
                  <Marker
                    key={w.warehouseCode}
                    position={[w.location.lat, w.location.lng]}
                    icon={icons.warehouse}
                    eventHandlers={{ click: () => setSelected({ kind: 'warehouse', data: w }) }}
                  >
                    <Popup>
                      <div className="text-xs font-semibold">{w.name}</div>
                      <div className="text-[11px]">{w.city} · {w.operationalStatus}</div>
                    </Popup>
                  </Marker>
                ))}

              {/* Suppliers */}
              {filters.suppliers &&
                suppliers.map((s) => (
                  <Marker
                    key={s.supplierCode}
                    position={[s.location.lat, s.location.lng]}
                    icon={icons.supplier}
                    eventHandlers={{ click: () => setSelected({ kind: 'supplier', data: s }) }}
                  >
                    <Popup>
                      <div className="text-xs font-semibold">{s.name}</div>
                      <div className="text-[11px]">Reliability: {Math.round(s.reliabilityScore * 100)}%</div>
                    </Popup>
                  </Marker>
                ))}

              {/* Vehicles */}
              {filters.vehicles &&
                vehicles.map((v) => (
                  <Marker
                    key={v.vehicleCode}
                    position={[v.currentLocation.lat, v.currentLocation.lng]}
                    icon={v.status === 'en_route' ? icons.vehicleEnRoute : icons.vehicleReady}
                    eventHandlers={{ click: () => setSelected({ kind: 'vehicle', data: v }) }}
                  >
                    <Popup>
                      <div className="text-xs font-semibold">{v.name}</div>
                      <div className="text-[11px]">Status: {v.status} · {v.currentLocation.label}</div>
                    </Popup>
                  </Marker>
                ))}
            </MapContainer>
          </div>
        </div>

        {/* Right Detail Inspector & Route List */}
        <div className="space-y-4 lg:col-span-4">
          <Panel
            title="Location & Route Inspector"
            subtitle="Click any zone, depot, vehicle, road, or route on the map"
            right={<Layers className="h-4 w-4 text-cyan-400" />}
          >
            {!selected ? (
              <div className="rounded-lg border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                Select any marker, circle, or route polyline on the live map—or click a mission below—to inspect real-time telemetry, ETA, risk score, and data provenance.
              </div>
            ) : selected.kind === 'zone' ? (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{selected.data.name}</span>
                  <StatusBadge value={selected.data.severityLevel} />
                </div>
                <div className="text-slate-400">
                  {selected.data.district} · Access: <strong className="text-slate-200">{selected.data.accessStatus}</strong>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="rounded bg-slate-900/80 p-2">
                    <div className="text-slate-400">Population</div>
                    <div className="font-mono text-sm font-bold text-white">{selected.data.population}</div>
                  </div>
                  <div className="rounded bg-slate-900/80 p-2">
                    <div className="text-slate-400">Vulnerable</div>
                    <div className="font-mono text-sm font-bold text-orange-300">{selected.data.vulnerablePopulation}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 pt-1 text-slate-300">
                  <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-amber-400" /> {selected.data.sheltersCount} Shelters</span>
                  <span className="flex items-center gap-1"><Hospital className="h-3.5 w-3.5 text-red-400" /> {selected.data.hospitalsCount} Hospitals</span>
                </div>
              </div>
            ) : selected.kind === 'mission' ? (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-cyan-300">{selected.data.missionCode}</span>
                  <StatusBadge value={selected.data.status} />
                </div>
                <div className="font-semibold text-white">{selected.data.sourceName} → {selected.data.zoneName}</div>
                <div className="text-slate-300">Vehicle: {selected.data.vehicleName}</div>
                <div className="text-slate-300">
                  Cargo: {selected.data.cargo.map((c) => `${c.quantity} ${c.category.replace('_', ' ')}`).join(', ')}
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono">
                  <div className="rounded bg-slate-900 p-2"><div className="text-[10px] text-slate-400">Distance</div>{selected.data.route.distanceKm} km</div>
                  <div className="rounded bg-slate-900 p-2"><div className="text-[10px] text-slate-400">ETA</div>{selected.data.etaMinutes} min</div>
                  <div className="rounded bg-slate-900 p-2"><div className="text-[10px] text-slate-400">Risk</div>{selected.data.route.riskScore}/100</div>
                </div>
                <div className="rounded border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
                  Source: {selected.data.route.routeSource} · {selected.data.route.confidenceLabel}
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&origin=${selected.data.sourceLocation.lat},${selected.data.sourceLocation.lng}&destination=${selected.data.destinationLocation.lat},${selected.data.destinationLocation.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-cyan-300 underline hover:text-cyan-200"
                >
                  <ExternalLink className="h-3 w-3" /> Inspect Corridor in Google Maps (Verify Field Conditions)
                </a>
              </div>
            ) : selected.kind === 'road' ? (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{selected.data.name}</span>
                  <StatusBadge value={selected.data.status} />
                </div>
                <div className="text-slate-400">Corridor: {selected.data.corridor}</div>
                <div className="text-slate-300">Risk Score: {selected.data.riskScore}/100 · {selected.data.weatherHazard}</div>
                <div className="rounded bg-slate-900 p-2 text-[11px] text-amber-300">{selected.data.reason}</div>
              </div>
            ) : selected.kind === 'vehicle' ? (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{selected.data.name}</span>
                  <StatusBadge value={selected.data.status} />
                </div>
                <div className="text-slate-300">Capacity: {selected.data.capacityUnits} units · Fuel: {selected.data.fuelPercent}%</div>
                <div className="text-slate-400">Location: {selected.data.currentLocation.label}</div>
                {selected.data.assignedMissionCode && (
                  <div className="font-mono text-cyan-300">Assigned Mission: {selected.data.assignedMissionCode}</div>
                )}
              </div>
            ) : selected.kind === 'hospital' ? (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{selected.data.name}</span>
                  <ProvenanceTag label="Live Data" />
                </div>
                <div className="text-slate-400">OSM ID: {selected.data.osmId} · Type: {selected.data.type}</div>
                <div className="rounded bg-slate-900 p-2 text-[11px] text-slate-300">{selected.data.fullAddress}</div>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{selected.data.name}</span>
                  <ProvenanceTag label={selected.data.dataSource} />
                </div>
                <div className="text-slate-400">{selected.data.city}</div>
                <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                  {Object.entries(selected.data.inventory).map(([k, v]) => (
                    <div key={k} className="flex justify-between rounded bg-slate-900 px-2 py-1">
                      <span className="text-slate-400">{k.replace('_', ' ')}</span>
                      <span className="font-mono text-white">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Active & Pending Delivery Routes" subtitle={`${activeMissions.length} missions plotted`}>
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {activeMissions.map((m) => (
                <button
                  key={m.missionCode}
                  onClick={() => setSelected({ kind: 'mission', data: m })}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-left text-xs transition hover:border-cyan-500/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-cyan-300">{m.missionCode}</span>
                      <StatusBadge value={m.status} />
                    </div>
                    <div className="mt-0.5 truncate text-slate-200">{m.zoneName}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                      <Truck className="h-3 w-3" /> {m.vehicleCode}
                      <Navigation className="h-3 w-3" /> {m.route.distanceKm} km · ETA {m.etaMinutes}m
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px]">
                    <div className={m.route.riskScore >= 55 ? 'text-orange-400' : 'text-emerald-400'}>
                      Risk {m.route.riskScore}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </Panel>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-400">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
            <span>Road passability and route safety states reflect simulated disaster layers, not verified field GPS.</span>
          </div>
          <div className="hidden">
            <WarehouseIcon />
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { CheckCheck, CheckCircle2, ExternalLink, Info, Plus, RefreshCw, ShieldCheck, Truck, XCircle } from 'lucide-react';
import { SUPPLY_CATEGORIES, type EmergencyZone, type Mission, type SupplyCategory, type Vehicle, type Warehouse } from '../types/domain';
import { Panel, ProvenanceTag, StatusBadge } from '../components/ui/Primitives';
import { apiRequest, getErrorMessage } from '../lib/api';

export function FleetMissionsPage({
  vehicles,
  missions,
  zones,
  warehouses,
  onRefresh,
  onToast,
}: {
  vehicles: Vehicle[];
  missions: Mission[];
  zones: EmergencyZone[];
  warehouses: Warehouse[];
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [selectedMission, setSelectedMission] = useState<Mission | null>(missions[0] || null);
  const [zoneCode, setZoneCode] = useState(zones[0]?.zoneCode || 'ZONE-A');
  const [warehouseCode, setWarehouseCode] = useState(warehouses[0]?.warehouseCode || 'WH-VJA-01');
  const [vehicleCode, setVehicleCode] = useState(
    vehicles.find((v) => v.status === 'available')?.vehicleCode || 'VEH-01'
  );
  const [category, setCategory] = useState<SupplyCategory>('drinking_water');
  const [quantity, setQuantity] = useState(400);
  const [priority, setPriority] = useState<'critical' | 'high' | 'medium' | 'low'>('high');
  const [reassignVeh, setReassignVeh] = useState('');
  const [busy, setBusy] = useState(false);

  const availableVehicles = vehicles.filter((v) => v.status === 'available');
  const pendingMissions = missions.filter((m) => m.status === 'pending_approval');

  const approveMission = async (code: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/fleet/missions/${code}/approve`, {
        method: 'POST',
        body: JSON.stringify({ approvedBy: 'Command Center Operator' }),
      });
      onToast(`Mission ${code} approved and dispatched`, 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const approveAll = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ approvedCount: number }>('/api/fleet/missions/approve-all', {
        method: 'POST',
        body: JSON.stringify({ approvedBy: 'Command Center Operator' }),
      });
      onToast(`Approved & dispatched ${res.approvedCount} pending missions`, 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancelMission = async (code: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/fleet/missions/${code}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Operator cancelled simulated mission' }),
      });
      onToast(`Mission ${code} cancelled and vehicle released`, 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReassign = async (code: string) => {
    if (!reassignVeh) return;
    setBusy(true);
    try {
      await apiRequest(`/api/fleet/missions/${code}/reassign`, {
        method: 'POST',
        body: JSON.stringify({ vehicleCode: reassignVeh }),
      });
      onToast(`Reassigned ${code} to ${reassignVeh}`, 'success');
      setReassignVeh('');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateMission = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/fleet/missions', {
        method: 'POST',
        body: JSON.stringify({
          zoneCode,
          warehouseCode,
          vehicleCode,
          category,
          quantity: Number(quantity),
          priority,
        }),
      });
      onToast('Mission created behind Human Approval Gate', 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const detailMission = missions.find((m) => m.missionCode === selectedMission?.missionCode) || missions[0] || null;

  return (
    <div className="space-y-6">
      {/* Human Approval Gate Banner */}
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-2xl border border-orange-500/35 bg-orange-950/20 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-orange-400" />
          <div>
            <h2 className="text-base font-bold text-white">
              Human-in-the-Loop Dispatch Gate ({pendingMissions.length} Pending Missions)
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              AI proposes the routes and cargo loads below, but no vehicle leaves the depot until you review and click Approve.
            </p>
          </div>
        </div>
        {pendingMissions.length > 0 && (
          <button
            onClick={approveAll}
            disabled={busy}
            data-testid="approve-all-missions-btn"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 disabled:opacity-50"
          >
            <CheckCheck className="h-4 w-4" />
            Approve &amp; Dispatch All ({pendingMissions.length})
          </button>
        )}
      </div>

      {/* Create Mission + Mission Detail */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel title="Create Delivery Mission" subtitle="Manual convoy dispatch (routed safely)" className="lg:col-span-5" right={<Plus className="h-4 w-4 text-cyan-400" />}>
          <form onSubmit={handleCreateMission} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Mission source warehouse"
                value={warehouseCode}
                onChange={(e) => setWarehouseCode(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                {warehouses.map((w) => (
                  <option key={w.warehouseCode} value={w.warehouseCode}>{w.name}</option>
                ))}
              </select>
              <select
                aria-label="Mission target emergency zone"
                value={zoneCode}
                onChange={(e) => setZoneCode(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                {zones.map((z) => (
                  <option key={z.zoneCode} value={z.zoneCode}>{z.zoneCode} — {z.name}</option>
                ))}
              </select>
            </div>
            <select
              aria-label="Mission assigned vehicle"
              value={vehicleCode}
              onChange={(e) => setVehicleCode(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
            >
              {availableVehicles.map((v) => (
                <option key={v.vehicleCode} value={v.vehicleCode}>
                  {v.name} (Cap {v.capacityUnits}u)
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <select
                aria-label="Mission cargo category"
                value={category}
                onChange={(e) => setCategory(e.target.value as SupplyCategory)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                {SUPPLY_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
              <input
                aria-label="Mission cargo quantity"
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              />
              <select
                aria-label="Mission priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as 'critical' | 'high' | 'medium' | 'low')}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
              </select>
            </div>
            <button disabled={busy || availableVehicles.length === 0} className="w-full rounded-lg bg-cyan-600 py-2.5 font-semibold text-white hover:bg-cyan-500 disabled:opacity-50">
              Stage Mission for Approval
            </button>
          </form>
        </Panel>

        <Panel
          title={detailMission ? `Explainable AI Decision — ${detailMission.missionCode}` : 'Mission Explainability'}
          subtitle="Why this route, vehicle, and supplier were chosen"
          className="lg:col-span-7"
          right={detailMission && <ProvenanceTag label={detailMission.explainability.decisionMode || 'Rule-Based Decision'} />}
        >
          {detailMission ? (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-white">{detailMission.explainability.decision}</div>
                <StatusBadge value={detailMission.status} />
              </div>
              <p className="rounded-lg border border-cyan-500/20 bg-cyan-950/20 p-3 text-slate-200">
                {detailMission.explainability.reasoning}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Contributing Agents</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {detailMission.explainability.contributingAgents.map((a) => (
                      <span key={a} className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-cyan-300">{a}</span>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Constraints &amp; Alternatives</div>
                  <ul className="mt-1 list-disc pl-4 text-[11px] text-slate-300">
                    {detailMission.explainability.constraints.map((c, i) => <li key={i}>{c}</li>)}
                    {detailMission.explainability.alternativesConsidered.map((a, i) => <li key={`alt-${i}`} className="text-slate-400">Alt: {a}</li>)}
                  </ul>
                </div>
              </div>

              {detailMission.status !== 'delivered' && detailMission.status !== 'cancelled' && (
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
                  <select
                    aria-label="Reassign to available vehicle"
                    value={reassignVeh}
                    onChange={(e) => setReassignVeh(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="">Reassign to available vehicle...</option>
                    {availableVehicles.map((v) => (
                      <option key={v.vehicleCode} value={v.vehicleCode}>
                        {v.name} (Cap {v.capacityUnits}u)
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => handleReassign(detailMission.missionCode)}
                    disabled={!reassignVeh || busy}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 disabled:opacity-40"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Reassign
                  </button>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&origin=${detailMission.sourceLocation.lat},${detailMission.sourceLocation.lng}&destination=${detailMission.destinationLocation.lat},${detailMission.destinationLocation.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-cyan-300 underline hover:text-cyan-200"
                  >
                    <ExternalLink className="h-3 w-3" /> Google Maps Route
                  </a>
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-400">Select a mission below to view explainability details.</div>
          )}
        </Panel>
      </div>

      {/* Missions Table */}
      <Panel title={`All Relief Missions (${missions.length})`} subtitle="Click any mission row to inspect decision trace">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
              <tr>
                <th className="py-2">Mission</th>
                <th className="py-2">Route &amp; Cargo</th>
                <th className="py-2">Vehicle</th>
                <th className="py-2">ETA / Risk</th>
                <th className="py-2">Progress</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {missions.map((m) => (
                <tr
                  key={m.missionCode}
                  onClick={() => setSelectedMission(m)}
                  className={`cursor-pointer transition hover:bg-slate-900/70 ${
                    detailMission?.missionCode === m.missionCode ? 'bg-cyan-950/20' : ''
                  }`}
                >
                  <td className="py-2.5">
                    <div className="font-mono font-bold text-cyan-300">{m.missionCode}</div>
                    <StatusBadge value={m.priority} className="mt-1" />
                  </td>
                  <td className="py-2.5">
                    <div className="font-semibold text-white">{m.sourceName} → {m.zoneName}</div>
                    <div className="text-[11px] text-slate-400">
                      {m.cargo.map((c) => `${c.quantity} ${c.category.replace('_', ' ')}`).join(', ')}
                    </div>
                  </td>
                  <td className="py-2.5 text-slate-300">{m.vehicleName}</td>
                  <td className="py-2.5 font-mono">
                    <div>{m.etaMinutes}m ({m.route.distanceKm} km)</div>
                    <div className={m.route.riskScore >= 55 ? 'text-orange-400' : 'text-emerald-400'}>Risk {m.route.riskScore}</div>
                  </td>
                  <td className="py-2.5 w-28">
                    <div className="font-mono text-[10px] text-slate-400">{m.progressPercent}%</div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-cyan-500" style={{ width: `${m.progressPercent}%` }} />
                    </div>
                  </td>
                  <td className="py-2.5"><StatusBadge value={m.status} /></td>
                  <td className="py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1.5">
                      {m.status === 'pending_approval' && (
                        <button
                          onClick={() => approveMission(m.missionCode)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Approve
                        </button>
                      )}
                      {!['delivered', 'cancelled'].includes(m.status) && (
                        <button
                          onClick={() => cancelMission(m.missionCode)}
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-500/10 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
                        >
                          <XCircle className="h-3 w-3" /> Cancel
                        </button>
                      )}
                      <button
                        onClick={() => setSelectedMission(m)}
                        className="rounded border border-slate-700 p-1 text-slate-400 hover:text-white"
                        title="Inspect Decision"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Fleet Vehicles Grid */}
      <Panel title={`Fleet Inventory (${vehicles.length} Vehicles)`} right={<Truck className="h-4 w-4 text-cyan-400" />}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {vehicles.map((v) => (
            <div key={v.vehicleCode} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-white">{v.vehicleCode}</span>
                <StatusBadge value={v.status} />
              </div>
              <div className="mt-1 truncate font-medium text-slate-200">{v.name}</div>
              <div className="mt-1 text-[11px] text-slate-400">
                Cap: {v.capacityUnits}u · Speed: {v.speedKmh} km/h · Fuel: {v.fuelPercent}%
              </div>
              <div className="mt-1 truncate font-mono text-[10px] text-cyan-300">{v.currentLocation.label}</div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

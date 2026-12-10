import { useEffect, useState } from 'react';
import { AlertOctagon, CloudLightning, Database, FlaskConical, Play, RotateCcw, ShieldAlert, TrendingDown, Zap } from 'lucide-react';
import type { AgentRun, Mission, RealDatasetResponse, RoadSegment } from '../types/domain';
import { Panel, ProvenanceTag, StatusBadge } from '../components/ui/Primitives';
import { apiRequest, getErrorMessage } from '../lib/api';

interface ScenarioDef {
  id: 'urban_flood' | 'cyclone' | 'earthquake' | 'supply_disruption' | 'multi_hazard';
  name: string;
  description: string;
  defaults: {
    severityScore: number;
    affectedPopulation: number;
    supplyMultiplier: number;
    activeVehicleLimit: number;
    blockedRoadCount: number;
    rainfallMmHr: number;
    windKmh: number;
    unexpectedShortageCategory?: string;
  };
}

export function SimulationLabPage({
  roads,
  missions,
  latestRun,
  onRefresh,
  onToast,
}: {
  roads: RoadSegment[];
  missions: Mission[];
  latestRun: AgentRun | null;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  const [scenarios, setScenarios] = useState<ScenarioDef[]>([]);
  const [selectedId, setSelectedId] = useState<ScenarioDef['id']>('urban_flood');
  const [severityScore, setSeverityScore] = useState(90);
  const [affectedPopulation, setAffectedPopulation] = useState(6200);
  const [supplyMultiplier, setSupplyMultiplier] = useState(0.9);
  const [activeVehicleLimit, setActiveVehicleLimit] = useState(16);
  const [blockedRoadCount, setBlockedRoadCount] = useState(2);
  const [rainfallMmHr, setRainfallMmHr] = useState(68);
  const [windKmh, setWindKmh] = useState(48);
  const [unexpectedShortage, setUnexpectedShortage] = useState('');

  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<AgentRun | null>(latestRun);
  const [replanLog, setReplanLog] = useState<{
    summary: string;
    replannedMissions: Mission[];
  } | null>(null);
  const [realDataset, setRealDataset] = useState<RealDatasetResponse | null>(null);

  useEffect(() => {
    apiRequest<{ scenarios: ScenarioDef[] }>('/api/simulations/scenarios')
      .then((res) => setScenarios(res.scenarios))
      .catch(() => {});
    apiRequest<RealDatasetResponse>('/api/datasets/real')
      .then((res) => setRealDataset(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLastRun(latestRun);
  }, [latestRun]);

  const applyScenarioPreset = (sc: ScenarioDef) => {
    setSelectedId(sc.id);
    setSeverityScore(sc.defaults.severityScore);
    setAffectedPopulation(sc.defaults.affectedPopulation);
    setSupplyMultiplier(sc.defaults.supplyMultiplier);
    setActiveVehicleLimit(sc.defaults.activeVehicleLimit);
    setBlockedRoadCount(sc.defaults.blockedRoadCount);
    setRainfallMmHr(sc.defaults.rainfallMmHr);
    setWindKmh(sc.defaults.windKmh);
    setUnexpectedShortage(sc.defaults.unexpectedShortageCategory || '');
  };

  const runSimulation = async () => {
    setRunning(true);
    setReplanLog(null);
    try {
      const res = await apiRequest<{ run: AgentRun }>('/api/simulations/run', {
        method: 'POST',
        body: JSON.stringify({
          scenarioId: selectedId,
          severityScore,
          affectedPopulation,
          supplyMultiplier,
          activeVehicleLimit,
          blockedRoadCount,
          rainfallMmHr,
          windKmh,
          unexpectedShortageCategory: unexpectedShortage || undefined,
        }),
      });
      setLastRun(res.run);
      onToast(`Autonomous response generated ${res.run.generatedMissionCodes.length} missions`, 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  const injectDisruption = async (type: 'road_blockage' | 'weather_hazard' | 'supply_shortage') => {
    setRunning(true);
    try {
      const openRoad = roads.find((r) => r.status === 'open' || r.status === 'congested');
      const res = await apiRequest<{ summary: string; replannedMissions: Mission[] }>('/api/simulations/disruption', {
        method: 'POST',
        body: JSON.stringify({
          disruptionType: type,
          targetSegmentCode: openRoad?.segmentCode,
          description:
            type === 'road_blockage'
              ? `Sudden flood culvert collapse blocking ${openRoad?.name || 'primary corridor'} while vehicles are en route`
              : type === 'weather_hazard'
                ? 'Extreme cyclonic squall spike (115 mm/h rain, 95 km/h gust)'
                : 'Sudden central depot water & medical stockout',
          weatherHazardScore: type === 'weather_hazard' ? 92 : 76,
        }),
      });
      setReplanLog({ summary: res.summary, replannedMissions: res.replannedMissions });
      onToast('Dynamic disruption detected & swarm replanned affected missions', 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  const resetBaseline = async () => {
    setRunning(true);
    try {
      await apiRequest('/api/simulations/reset', { method: 'POST' });
      setReplanLog(null);
      onToast('Restored Vijayawada Flood Emergency baseline dataset', 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  const cmp = lastRun?.optimizationComparison;
  const reroutedMissions = missions.filter((m) => m.disruptionHistory && m.disruptionHistory.length > 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-2xl border border-orange-500/30 p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <FlaskConical className="h-5 w-5 text-orange-400" />
            <span className="text-xs font-semibold text-orange-300">Interactive Disaster Sandbox</span>
            <ProvenanceTag label="Simulated Data" />
          </div>
          <h2 className="mt-1 text-lg font-bold text-white">Test Disaster Scenarios &amp; Live Road Rerouting</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Pick a disaster below, adjust how severe it is, click Run Autonomous Response, and inject a blocked road to watch the AI reroute trucks automatically.
          </p>
        </div>
        <button
          onClick={resetBaseline}
          disabled={running}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset Baseline Demo
        </button>
      </div>

      {/* 5 Scenario Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {scenarios.map((sc) => (
          <button
            key={sc.id}
            onClick={() => applyScenarioPreset(sc)}
            data-testid={`scenario-${sc.id}`}
            className={`rounded-xl border p-3.5 text-left transition ${
              selectedId === sc.id
                ? 'border-cyan-400 bg-cyan-500/15 shadow-md shadow-cyan-500/10'
                : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
            }`}
          >
            <div className="text-xs font-bold text-white">{sc.name}</div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{sc.description}</p>
          </button>
        ))}
      </div>

      {/* Controls + Live Disruption Injectors */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel title="Scenario Parameters" subtitle="Customize disaster impact & logistics capacity" className="lg:col-span-7">
          <div className="grid gap-4 sm:grid-cols-2 text-xs">
            <label className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Emergency Severity</span>
                <span className="font-mono text-orange-300">{severityScore}/100</span>
              </div>
              <input
                type="range"
                min={30}
                max={100}
                value={severityScore}
                onChange={(e) => setSeverityScore(Number(e.target.value))}
                className="w-full accent-orange-500"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Affected Population</span>
                <span className="font-mono text-cyan-300">{affectedPopulation.toLocaleString()}</span>
              </div>
              <input
                type="range"
                min={1500}
                max={15000}
                step={250}
                value={affectedPopulation}
                onChange={(e) => setAffectedPopulation(Number(e.target.value))}
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Supply Availability Multiplier</span>
                <span className="font-mono text-emerald-300">{supplyMultiplier.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.5}
                step={0.05}
                value={supplyMultiplier}
                onChange={(e) => setSupplyMultiplier(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Active Fleet Vehicles</span>
                <span className="font-mono text-cyan-300">{activeVehicleLimit} / 20</span>
              </div>
              <input
                type="range"
                min={4}
                max={20}
                value={activeVehicleLimit}
                onChange={(e) => setActiveVehicleLimit(Number(e.target.value))}
                className="w-full accent-cyan-500"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Simulated Road Blockages</span>
                <span className="font-mono text-red-400">{blockedRoadCount} corridors</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                value={blockedRoadCount}
                onChange={(e) => setBlockedRoadCount(Number(e.target.value))}
                className="w-full accent-red-500"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-slate-300">
                <span>Rainfall / Wind</span>
                <span className="font-mono text-amber-300">{rainfallMmHr} mm/h · {windKmh} km/h</span>
              </div>
              <input
                type="range"
                min={0}
                max={150}
                value={rainfallMmHr}
                onChange={(e) => setRainfallMmHr(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
            <select
              aria-label="Unexpected supply shock category"
              value={unexpectedShortage}
              onChange={(e) => setUnexpectedShortage(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            >
              <option value="">No Unexpected Supply Shock</option>
              <option value="medicines">Unexpected Medicine Depletion (-75%)</option>
              <option value="drinking_water">Unexpected Water Contamination (-75%)</option>
              <option value="food">Unexpected Food Warehouse Loss (-75%)</option>
            </select>

            <button
              onClick={runSimulation}
              disabled={running}
              data-testid="run-autonomous-response-btn"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-500/25 transition hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              {running ? 'Running Swarm Simulation...' : 'RUN AUTONOMOUS RESPONSE'}
            </button>
          </div>
        </Panel>

        <Panel
          title="Dynamic Disruption Injection (Live Demo)"
          subtitle="Trigger mid-delivery failures to watch agents automatically replan"
          className="lg:col-span-5"
          right={<Zap className="h-4 w-4 text-red-400" />}
        >
          <div className="space-y-2.5">
            <button
              onClick={() => injectDisruption('road_blockage')}
              disabled={running}
              data-testid="inject-road-blockage-btn"
              className="flex w-full items-center justify-between rounded-xl border border-red-500/40 bg-red-950/30 px-4 py-3 text-left text-xs font-semibold text-red-200 transition hover:bg-red-950/50 disabled:opacity-50"
            >
              <span className="flex items-center gap-2.5">
                <AlertOctagon className="h-4 w-4 text-red-400" />
                Inject En-Route Road Blockage
              </span>
              <span className="font-mono text-[10px] text-red-300">Trigger Reroute →</span>
            </button>

            <button
              onClick={() => injectDisruption('weather_hazard')}
              disabled={running}
              className="flex w-full items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/25 px-4 py-3 text-left text-xs font-semibold text-amber-200 transition hover:bg-amber-950/40 disabled:opacity-50"
            >
              <span className="flex items-center gap-2.5">
                <CloudLightning className="h-4 w-4 text-amber-400" />
                Simulate Severe Weather Spike
              </span>
              <span className="font-mono text-[10px] text-amber-300">Recalculate ETA →</span>
            </button>

            <button
              onClick={() => injectDisruption('supply_shortage')}
              disabled={running}
              className="flex w-full items-center justify-between rounded-xl border border-orange-500/40 bg-orange-950/25 px-4 py-3 text-left text-xs font-semibold text-orange-200 transition hover:bg-orange-950/40 disabled:opacity-50"
            >
              <span className="flex items-center gap-2.5">
                <ShieldAlert className="h-4 w-4 text-orange-400" />
                Trigger Unexpected Supply Shock
              </span>
              <span className="font-mono text-[10px] text-orange-300">Rebalance Swarm →</span>
            </button>
          </div>

          {replanLog && (
            <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-950/20 p-3 text-xs">
              <div className="font-semibold text-amber-200">{replanLog.summary}</div>
              <div className="mt-2 space-y-1.5">
                {replanLog.replannedMissions.map((m) => {
                  const latestD = m.disruptionHistory[m.disruptionHistory.length - 1];
                  return (
                    <div key={m.missionCode} className="rounded bg-slate-900/80 p-2 text-[11px] text-slate-200">
                      <span className="font-mono font-bold text-cyan-300">{m.missionCode}</span> ({m.zoneName}) — ETA{' '}
                      <span className="text-slate-400">{latestD?.previousEtaMinutes}m</span> →{' '}
                      <span className="font-bold text-amber-300">{m.etaMinutes}m</span> · {latestD?.actionTaken}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* Optimization Comparison + Replan History */}
      {cmp && (
        <Panel
          title="Simulation Results: Baseline vs. Optimized Swarm Plan"
          subtitle={cmp.explanation}
          right={<TrendingDown className="h-4 w-4 text-emerald-400" />}
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Total Delivery Time', before: `${cmp.before.totalDeliveryMinutes}m`, after: `${cmp.after.totalDeliveryMinutes}m`, delta: `-${cmp.improvements.deliveryTimeSavedPct}%` },
              { label: 'Avg Route Risk', before: `${cmp.before.averageRiskScore}`, after: `${cmp.after.averageRiskScore}`, delta: `-${cmp.improvements.riskReductionPct}%` },
              { label: 'Population Served', before: cmp.before.peopleServed.toLocaleString(), after: cmp.after.peopleServed.toLocaleString(), delta: `+${cmp.improvements.coverageGainPct}% cov` },
              { label: 'Supply Fulfillment', before: `${cmp.before.supplyFulfillmentPct}%`, after: `${cmp.after.supplyFulfillmentPct}%`, delta: `+${cmp.improvements.fulfillmentGainPct}%` },
              { label: 'Wastage Avoided', before: `${cmp.before.wastageUnits}u`, after: `${cmp.after.wastageUnits}u`, delta: `-${cmp.improvements.wastageReducedPct}%` },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                <div className="text-[11px] text-slate-400">{item.label}</div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="font-mono text-xs text-slate-500 line-through">{item.before}</span>
                  <span className="font-mono text-lg font-bold text-white">{item.after}</span>
                </div>
                <div className="mt-1 font-mono text-xs font-semibold text-emerald-400">{item.delta}</div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Replanned Missions Audit */}
      {reroutedMissions.length > 0 && (
        <Panel title="Dynamic Replanning Decision History" subtitle="Missions automatically adjusted in response to route/weather disruptions">
          <div className="space-y-2">
            {reroutedMissions.map((m) => (
              <div key={m.missionCode} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-cyan-300">{m.missionCode}</span>
                    <span className="font-semibold text-white">{m.zoneName}</span>
                    <StatusBadge value={m.status} />
                  </div>
                  <span className="font-mono text-[11px] text-amber-300">
                    Original ETA {m.originalEtaMinutes}m → Revised ETA {m.etaMinutes}m
                  </span>
                </div>
                <div className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                  {m.disruptionHistory.map((d, i) => (
                    <div key={i}>• {d.description} → <span className="text-cyan-300">{d.actionTaken}</span></div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Real Open Disaster Dataset (< 10 MB) */}
      {realDataset && (
        <Panel
          title={`Real Open Disaster Dataset (${realDataset.sizeKb} KB / < 10 MB)`}
          subtitle={realDataset.metadata.sources.join(' · ')}
          right={
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-emerald-400" />
              <ProvenanceTag label="Live Data" />
            </div>
          }
        >
          <div className="grid gap-4 lg:grid-cols-3 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
              <div className="font-semibold text-cyan-300">NASA EONET Active Events ({realDataset.nasaEonetEvents.length})</div>
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                {realDataset.nasaEonetEvents.slice(0, 6).map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-2 rounded bg-slate-950/70 px-2 py-1">
                    <span className="truncate text-slate-200">{ev.title}</span>
                    <span className="shrink-0 font-mono text-[10px] text-amber-300">{ev.category}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
              <div className="font-semibold text-orange-300">USGS M4.5+ Earthquakes ({realDataset.usgsEarthquakes.length})</div>
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                {realDataset.usgsEarthquakes.slice(0, 6).map((eq) => (
                  <div key={eq.id} className="flex items-center justify-between gap-2 rounded bg-slate-950/70 px-2 py-1">
                    <span className="truncate text-slate-200">{eq.place}</span>
                    <span className="shrink-0 font-mono text-[10px] text-red-400">M{eq.magnitude}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
              <div className="font-semibold text-emerald-300">Vijayawada OSM Hospitals ({realDataset.vijayawadaFacilities.length})</div>
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                {realDataset.vijayawadaFacilities.slice(0, 6).map((fac) => (
                  <div key={fac.osmId} className="flex items-center justify-between gap-2 rounded bg-slate-950/70 px-2 py-1">
                    <span className="truncate text-slate-200">{fac.name}</span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">{fac.lat.toFixed(3)}, {fac.lng.toFixed(3)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}

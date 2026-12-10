import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudRain,
  Cpu,
  Navigation,
  Package,
  ShieldCheck,
  Truck,
  Users,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardResponse } from '../types/domain';
import { KpiCard, Panel, ProvenanceTag, StatusBadge } from '../components/ui/Primitives';
import type { PageId } from '../components/SidebarLayout';

export function DashboardPage({
  data,
  onNavigate,
  onActivateSwarm,
  isActivating,
}: {
  data: DashboardResponse;
  onNavigate: (page: PageId) => void;
  onActivateSwarm: () => void;
  isActivating: boolean;
}) {
  const { kpis, activeIncident, weather, supplyOverview, severityDistribution, recentMissions, latestAgentRun } = data;

  return (
    <div className="space-y-6">
      {/* Human-Friendly Situation Brief & Primary Next Actions */}
      {activeIncident && (
        <div className="glass-panel flex flex-col justify-between gap-5 rounded-2xl border border-orange-500/25 bg-gradient-to-r from-slate-900/95 via-slate-900/90 to-sky-950/40 p-5 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={activeIncident.severity} />
              <ProvenanceTag label={activeIncident.dataSource} />
              {weather && <ProvenanceTag label={`Weather: ${weather.provenanceLabel}`} />}
            </div>
            <h2 className="text-lg font-bold text-white">{activeIncident.title}</h2>
            <p className="text-xs leading-relaxed text-slate-300">
              <strong>Recommended focus:</strong> {activeIncident.recommendedPriority}.{' '}
              {kpis.pendingApprovalCount > 0 && (
                <span className="text-orange-300">
                  You have {kpis.pendingApprovalCount} relief deliveries waiting for your approval.
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {kpis.pendingApprovalCount > 0 && (
              <button
                onClick={() => onNavigate('fleet')}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md transition hover:bg-emerald-500"
              >
                <ShieldCheck className="h-4 w-4" />
                Review {kpis.pendingApprovalCount} Approvals
              </button>
            )}
            <button
              onClick={onActivateSwarm}
              disabled={isActivating}
              data-testid="dashboard-activate-swarm"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md transition hover:from-sky-400 hover:to-cyan-500 disabled:opacity-60"
            >
              <Zap className="h-4 w-4" />
              {isActivating ? 'Planning...' : 'Run AI Relief Planner'}
            </button>
            <button
              onClick={() => onNavigate('simulation')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-sky-500/40"
            >
              Test Flood Disruption <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Clear Plain-English KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label="Urgent Zones"
          value={`${kpis.criticalZones} / 8`}
          hint={`${kpis.activeIncidents} active emergency incident`}
          accent="red"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <KpiCard
          label="People Needing Help"
          value={kpis.peopleAffected.toLocaleString()}
          hint={`${kpis.predictedShortageAlerts} zones face 12h shortages`}
          accent="orange"
          icon={<Users className="h-4 w-4" />}
        />
        <KpiCard
          label="Items in Shortage"
          value={`${kpis.criticalShortagesCount} / 8`}
          hint="Essential supply categories"
          accent="amber"
          icon={<Package className="h-4 w-4" />}
        />
        <KpiCard
          label="Trucks & Vans Ready"
          value={`${kpis.availableVehicles} / ${kpis.totalVehicles}`}
          hint={`${kpis.activeMissionsCount} on the road · ${kpis.pendingApprovalCount} awaiting you`}
          accent="cyan"
          icon={<Truck className="h-4 w-4" />}
        />
        <KpiCard
          label="Deliveries Completed"
          value={`${kpis.deliveredCount} (${kpis.deliverySuccessRate}%)`}
          hint={`${kpis.highRiskRoutes} roads currently flooded/risky`}
          accent="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel
          title="Supplies Available vs. What Communities Need"
          subtitle="Compares current warehouse + supplier stock against total emergency demand"
          className="lg:col-span-8"
          right={<ProvenanceTag label="Simulated Data" />}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={supplyOverview} margin={{ top: 8, right: 12, left: 0, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} angle={-15} textAnchor="end" height={50} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#38bdf8', borderRadius: 10, fontSize: 12 }}
                />
                <Bar dataKey="available" name="Stock Available" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="required" name="Community Need" fill="#f97316" radius={[4, 4, 0, 0]} />
                <Bar dataKey="delivered" name="Already Delivered" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="How Severe Are the 8 Zones?"
          subtitle={weather ? `Current weather: ${weather.condition} (${weather.rainfallMmHr} mm/h)` : 'Zone breakdown'}
          className="lg:col-span-4"
          right={<CloudRain className="h-4 w-4 text-sky-400" />}
        >
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={severityDistribution.filter((d) => d.count > 0)}
                  dataKey="count"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={4}
                >
                  {severityDistribution
                    .filter((d) => d.count > 0)
                    .map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: 10 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {severityDistribution.map((item) => (
              <div key={item.name} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-1.5 text-xs">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="font-semibold text-white">{item.count}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Bottom Row: AI Team + Live Deliveries */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel
          title="What Your 8 AI Coordinators Are Doing"
          subtitle={latestAgentRun ? `Latest plan: ${latestAgentRun.scenarioName}` : 'Ready to assist'}
          className="lg:col-span-5"
          right={
            <button
              onClick={() => onNavigate('swarm')}
              className="text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              View AI Team →
            </button>
          }
        >
          <div className="space-y-2.5">
            {(latestAgentRun?.agents || []).map((agent) => (
              <div
                key={agent.agentId}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <span className="truncate">{agent.name}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">{agent.outputSummary}</p>
                </div>
                <StatusBadge value={agent.status} className="shrink-0" />
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title="Recent & Active Relief Deliveries"
          subtitle="Track where each vehicle is heading and how close it is to arrival"
          className="lg:col-span-7"
          right={
            <button
              onClick={() => onNavigate('fleet')}
              className="text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              Approve &amp; Manage →
            </button>
          }
        >
          <div className="space-y-2.5">
            {recentMissions.map((m) => (
              <div
                key={m.missionCode}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-sky-300">{m.missionCode}</span>
                    <StatusBadge value={m.priority} />
                    <StatusBadge value={m.status} />
                  </div>
                  <div className="mt-1 text-xs font-semibold text-white">
                    {m.sourceName} → {m.zoneName}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span>{m.vehicleName}</span>
                    <span>· {m.totalUnits} units</span>
                    <span className="inline-flex items-center gap-1">
                      <Navigation className="h-3 w-3 text-sky-400" />
                      {m.route.distanceKm} km · {m.etaMinutes} min left
                    </span>
                  </div>
                </div>
                <div className="w-full sm:w-28">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Progress</span>
                    <span className="font-medium text-slate-200">{m.progressPercent}%</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-500"
                      style={{ width: `${m.progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {latestAgentRun && latestAgentRun.events.length > 0 && (
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <div className="mb-2 text-xs font-semibold text-sky-300">Latest Activity Log</div>
              <div className="max-h-32 space-y-1.5 overflow-y-auto text-xs">
                {latestAgentRun.events.slice(-5).map((ev, idx) => (
                  <div key={idx} className="text-slate-300">
                    <span className="font-mono text-[11px] text-slate-500">{ev.timeLabel}</span>{' '}
                    <span className="font-medium text-sky-300">{ev.agentName}:</span> {ev.message}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

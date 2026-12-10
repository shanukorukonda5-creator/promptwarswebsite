import { useEffect, useState } from 'react';
import { BarChart3, Clock, Sparkles, TrendingDown } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DemandForecast, OptimizationComparison } from '../types/domain';
import { Panel, ProvenanceTag } from '../components/ui/Primitives';
import { apiRequest } from '../lib/api';

export function ForecastingPage() {
  const [horizon, setHorizon] = useState<6 | 12 | 24>(12);
  const [forecasts, setForecasts] = useState<DemandForecast[]>([]);
  const [comparison, setComparison] = useState<OptimizationComparison | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async (h: 6 | 12 | 24) => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        forecasts: DemandForecast[];
        optimizationComparison: OptimizationComparison | null;
      }>(`/api/forecasts?horizon=${h}`);
      setForecasts(res.forecasts);
      setComparison(res.optimizationComparison);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(horizon);
  }, [horizon]);

  const chartData = forecasts.map((f) => ({
    zone: f.zoneCode,
    waterShortage: f.projectedShortage.drinking_water,
    foodShortage: f.projectedShortage.food,
    medicineShortage: f.projectedShortage.medicines,
    riskScore: f.shortageRiskScore,
  }));

  const optChartData = comparison
    ? [
        { metric: 'Transit Time (min)', Before: comparison.before.totalDeliveryMinutes, After: comparison.after.totalDeliveryMinutes },
        { metric: 'Avg Route Risk', Before: comparison.before.averageRiskScore, After: comparison.after.averageRiskScore },
        { metric: 'Coverage (%)', Before: comparison.before.populationCoveragePct, After: comparison.after.populationCoveragePct },
        { metric: 'Fulfillment (%)', Before: comparison.before.supplyFulfillmentPct, After: comparison.after.supplyFulfillmentPct },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Horizon Selector */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-xl p-4">
        <div>
          <h2 className="text-base font-bold text-white">Predictive Shortage &amp; Resource Optimization Analytics</h2>
          <p className="text-xs text-slate-400">
            Deterministic consumption forecasting across 8 zones paired with multi-objective optimization telemetry
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-cyan-400" />
          {([6, 12, 24] as const).map((h) => (
            <button
              key={h}
              onClick={() => setHorizon(h)}
              data-testid={`horizon-${h}h`}
              className={`rounded-lg border px-3.5 py-2 font-mono text-xs font-semibold transition ${
                horizon === h
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              {h}-Hour Horizon
            </button>
          ))}
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel
          title={`Projected Unmet Supply Shortages (${horizon}h Window)`}
          subtitle={loading ? 'Refreshing...' : 'Units required above current delivered baseline'}
          className="lg:col-span-7"
          right={<BarChart3 className="h-4 w-4 text-orange-400" />}
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="zone" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#06b6d4', borderRadius: 8 }} />
                <Legend />
                <Bar dataKey="waterShortage" name="Drinking Water (L)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="foodShortage" name="Food Packets" fill="#f97316" radius={[4, 4, 0, 0]} />
                <Bar dataKey="medicineShortage" name="Medicines" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel
          title="Before vs. After Optimization Engine"
          subtitle="Measured performance delta from latest swarm run"
          className="lg:col-span-5"
          right={<TrendingDown className="h-4 w-4 text-emerald-400" />}
        >
          {comparison ? (
            <>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={optChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="metric" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#10b981', borderRadius: 8 }} />
                    <Legend />
                    <Bar dataKey="Before" fill="#64748b" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="After" fill="#10b981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="rounded bg-emerald-950/30 border border-emerald-500/30 p-2">
                  <div className="text-[10px] text-slate-400">Time Saved</div>
                  <div className="text-sm font-bold text-emerald-300">-{comparison.improvements.deliveryTimeSavedPct}%</div>
                </div>
                <div className="rounded bg-cyan-950/30 border border-cyan-500/30 p-2">
                  <div className="text-[10px] text-slate-400">Risk Cut</div>
                  <div className="text-sm font-bold text-cyan-300">-{comparison.improvements.riskReductionPct}%</div>
                </div>
                <div className="rounded bg-violet-950/30 border border-violet-500/30 p-2">
                  <div className="text-[10px] text-slate-400">People Served</div>
                  <div className="text-sm font-bold text-violet-300">{comparison.after.peopleServed}</div>
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400">Activate the swarm to compute optimization deltas.</div>
          )}
        </Panel>
      </div>

      {/* Natural Language Explanations & Redistribution */}
      <Panel
        title={`Zone Forecast Explanations & Proactive Redistribution (${horizon}h)`}
        right={<Sparkles className="h-4 w-4 text-violet-400" />}
      >
        <div className="grid gap-3 md:grid-cols-2">
          {forecasts.map((f) => (
            <div key={f.zoneCode} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">{f.zoneCode} — {f.zoneName}</span>
                <div className="flex items-center gap-2">
                  <span className={`font-mono font-bold ${f.shortageRiskScore >= 70 ? 'text-red-400' : 'text-amber-300'}`}>
                    Risk {f.shortageRiskScore}%
                  </span>
                  <ProvenanceTag label={f.modelMode === 'gemini_enhanced' ? 'AI Recommendation' : 'Rule-Based Decision'} />
                </div>
              </div>
              <p className="mt-2 text-slate-300">{f.explanation}</p>
              <div className="mt-2 space-y-1 text-[11px] text-cyan-300">
                {f.recommendedRedistribution.map((r, i) => (
                  <div key={i}>• {r}</div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

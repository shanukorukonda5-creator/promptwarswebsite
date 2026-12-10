import { useState } from 'react';
import { motion } from 'framer-motion';
import { Cpu, MessageSquare, Play, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import type { AgentRun, AgentStateRecord } from '../types/domain';
import { Panel, ProvenanceTag, StatusBadge } from '../components/ui/Primitives';

const NODE_POSITIONS: Record<string, { x: number; y: number }> = {
  disaster_intel: { x: 100, y: 150 },
  weather_intel: { x: 300, y: 65 },
  demand_forecast: { x: 300, y: 150 },
  supply_chain: { x: 300, y: 235 },
  route_safety: { x: 510, y: 105 },
  fleet_coord: { x: 510, y: 200 },
  mission_planning: { x: 705, y: 150 },
  autonomous_exec: { x: 890, y: 150 },
};

const EDGES: [string, string][] = [
  ['disaster_intel', 'weather_intel'],
  ['disaster_intel', 'demand_forecast'],
  ['disaster_intel', 'supply_chain'],
  ['weather_intel', 'route_safety'],
  ['demand_forecast', 'supply_chain'],
  ['supply_chain', 'mission_planning'],
  ['route_safety', 'fleet_coord'],
  ['route_safety', 'mission_planning'],
  ['fleet_coord', 'mission_planning'],
  ['mission_planning', 'autonomous_exec'],
];

export function AgentSwarmPage({
  latestRun,
  onActivateSwarm,
  isActivating,
}: {
  latestRun: AgentRun | null;
  onActivateSwarm: () => void;
  isActivating: boolean;
}) {
  const agents = latestRun?.agents || [];
  const [selectedAgent, setSelectedAgent] = useState<AgentStateRecord | null>(agents[0] || null);
  const activeAgent = agents.find((a) => a.agentId === selectedAgent?.agentId) || agents[0] || null;

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="glass-panel flex flex-col justify-between gap-4 rounded-xl border border-cyan-500/25 p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-cyan-400">Swarm Orchestration Engine</span>
            {latestRun && <StatusBadge value={latestRun.status} />}
          </div>
          <h2 className="mt-1 text-lg font-bold text-white">
            {latestRun?.scenarioName || '8-Agent Collaborative Emergency Logistics Swarm'}
          </h2>
          <p className="text-xs text-slate-400">
            Parallel intelligence gathering → deterministic multi-objective optimization → Human Approval Gate
          </p>
        </div>

        <button
          onClick={onActivateSwarm}
          disabled={isActivating}
          data-testid="activate-emergency-swarm-btn"
          className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-cyan-500/25 transition hover:from-cyan-400 hover:to-blue-500 disabled:opacity-60"
        >
          <Play className="h-4 w-4 fill-current" />
          {isActivating ? 'AGENTS COLLABORATING...' : 'ACTIVATE EMERGENCY SWARM'}
        </button>
      </div>

      {/* Animated Swarm Communication Graph */}
      <Panel
        title="Live Agent Communication Topology"
        subtitle="Click any agent node to inspect structured inputs, outputs, and peer messages"
        right={<ProvenanceTag label="Rule-Based Decision" />}
      >
        <div className="overflow-x-auto">
          <div className="relative min-w-[820px] rounded-xl border border-slate-800 bg-[#050A14] p-4">
            <svg viewBox="0 0 1000 300" className="h-72 w-full">
              <defs>
                <linearGradient id="beamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.3" />
                  <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.3" />
                </linearGradient>
              </defs>

              {EDGES.map(([fromId, toId], idx) => {
                const a = NODE_POSITIONS[fromId];
                const b = NODE_POSITIONS[toId];
                const fromAgent = agents.find((x) => x.agentId === fromId);
                const active = fromAgent && fromAgent.status !== 'Idle';
                return (
                  <g key={idx}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={active ? 'url(#beamGrad)' : '#1e293b'}
                      strokeWidth={active ? 2.5 : 1.5}
                      strokeDasharray={active ? '6 4' : undefined}
                    >
                      {active && (
                        <animate attributeName="stroke-dashoffset" from="20" to="0" dur="1.2s" repeatCount="indefinite" />
                      )}
                    </line>
                  </g>
                );
              })}

              {agents.map((agent) => {
                const pos = NODE_POSITIONS[agent.agentId];
                if (!pos) return null;
                const isSelected = activeAgent?.agentId === agent.agentId;
                const strokeColor =
                  agent.status === 'Completed'
                    ? '#10b981'
                    : agent.status === 'Waiting for Approval'
                      ? '#f97316'
                      : agent.status === 'Idle'
                        ? '#475569'
                        : '#06b6d4';

                return (
                  <g
                    key={agent.agentId}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setSelectedAgent(agent)}
                    className="cursor-pointer"
                  >
                    {agent.status !== 'Idle' && (
                      <circle r="36" fill="none" stroke={strokeColor} strokeOpacity="0.25" strokeWidth="2">
                        <animate attributeName="r" values="32;40;32" dur="2.2s" repeatCount="indefinite" />
                      </circle>
                    )}
                    <rect
                      x="-74"
                      y="-27"
                      width="148"
                      height="54"
                      rx="10"
                      fill="#0d172a"
                      stroke={isSelected ? '#38bdf8' : strokeColor}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <text x="0" y="-6" textAnchor="middle" fill="#f8fafc" fontSize="10.5" fontWeight="700">
                      {agent.name.replace(' Intelligence Agent', '').replace(' Agent', '')}
                    </text>
                    <text x="0" y="10" textAnchor="middle" fill={strokeColor} fontSize="9.5" fontFamily="JetBrains Mono">
                      {agent.status} · {agent.progress}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </Panel>

      {/* Agent Cards + Inspector + Event Log */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel title="Specialized Agents (8)" subtitle="Health, progress & decision mode" className="lg:col-span-5">
          <div className="space-y-2.5">
            {agents.map((agent) => (
              <motion.button
                key={agent.agentId}
                whileHover={{ x: 2 }}
                onClick={() => setSelectedAgent(agent)}
                className={`w-full rounded-lg border p-3 text-left transition ${
                  activeAgent?.agentId === agent.agentId
                    ? 'border-cyan-500/50 bg-cyan-500/10'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-cyan-400" />
                    <span className="text-xs font-semibold text-white">{agent.name}</span>
                  </div>
                  <StatusBadge value={agent.status} />
                </div>
                <div className="mt-1 text-[11px] text-slate-400">{agent.role}</div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all"
                    style={{ width: `${agent.progress}%` }}
                  />
                </div>
              </motion.button>
            ))}
          </div>
        </Panel>

        <div className="space-y-6 lg:col-span-7">
          {activeAgent && (
            <Panel
              title={`Agent Reasoning Inspector — ${activeAgent.name}`}
              subtitle={activeAgent.role}
              right={<ProvenanceTag label={activeAgent.decisionMode || 'Rule-Based Decision'} />}
            >
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Input Context</div>
                  <div className="mt-1 text-slate-200">{activeAgent.inputSummary}</div>
                </div>

                <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/20 p-3">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-cyan-300">
                    <Sparkles className="h-3.5 w-3.5" /> Decision &amp; Recommendation
                  </div>
                  <div className="mt-1 text-slate-100">{activeAgent.outputSummary}</div>
                </div>

                {activeAgent.messagesSent && activeAgent.messagesSent.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase text-slate-400">
                      <MessageSquare className="h-3.5 w-3.5 text-indigo-400" /> Inter-Agent Messages
                    </div>
                    <div className="space-y-1.5">
                      {activeAgent.messagesSent.map((msg, i) => (
                        <div key={i} className="rounded border border-slate-800 bg-slate-900/50 px-3 py-1.5 text-[11px] text-slate-300">
                          → <strong className="text-indigo-300">{msg.to}</strong>: {msg.summary}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-1 font-mono text-[10px] uppercase text-slate-400">Structured JSON Output</div>
                  <pre className="max-h-40 overflow-auto rounded-lg border border-slate-800 bg-[#050912] p-3 font-mono text-[11px] text-emerald-300">
                    {JSON.stringify(activeAgent.structuredOutput, null, 2)}
                  </pre>
                </div>
              </div>
            </Panel>
          )}

          <Panel
            title="Live Swarm Execution Event Log"
            subtitle="Chronological backend orchestration events"
            right={<Terminal className="h-4 w-4 text-cyan-400" />}
          >
            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-slate-800 bg-[#050912] p-3 font-mono text-xs">
              {(latestRun?.events || []).map((ev, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="shrink-0 text-slate-500">{ev.timeLabel}</span>
                  <span className="text-slate-600">—</span>
                  <span>
                    <span
                      className={
                        ev.level === 'critical'
                          ? 'text-red-400'
                          : ev.level === 'warning'
                            ? 'text-amber-300'
                            : ev.level === 'success'
                              ? 'text-emerald-400'
                              : 'text-cyan-300'
                      }
                    >
                      {ev.agentName}
                    </span>
                    : <span className="text-slate-200">{ev.message}</span>
                  </span>
                </div>
              ))}
              {(!latestRun || latestRun.events.length === 0) && (
                <div className="text-slate-500">Click ACTIVATE EMERGENCY SWARM to stream live orchestration events.</div>
              )}
            </div>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-400">
              <ShieldCheck className="h-4 w-4 text-orange-400" />
              All generated dispatch plans remain staged behind the Human Approval Gate until verified by an operator.
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

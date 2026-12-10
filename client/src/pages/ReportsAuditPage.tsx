import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, History, Search } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Mission, OptimizationComparison } from '../types/domain';
import { KpiCard, Panel, ProvenanceTag, StatusBadge } from '../components/ui/Primitives';
import { apiRequest, apiUrl } from '../lib/api';

interface AuditEntry {
  logCode: string;
  category: string;
  actor: string;
  action: string;
  entityCode: string;
  summary: string;
  provenance: string;
  timestamp: string;
}

interface ReportsData {
  impactSummary: {
    totalMissions: number;
    deliveredCount: number;
    reroutedCount: number;
    failedOrCancelledCount: number;
    totalPeopleServed: number;
    populationCoveragePct: number;
    totalUnitsDelivered: number;
    deliverySuccessRate: number;
  };
  missions: Mission[];
  auditLogs: AuditEntry[];
  latestComparison: OptimizationComparison | null;
}

export function ReportsAuditPage() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    apiRequest<ReportsData>('/api/reports/overview').then(setData).catch(() => {});
  }, []);

  if (!data) {
    return <div className="p-8 text-center text-xs text-slate-400">Loading mission reports and audit trail...</div>;
  }

  const filteredMissions = data.missions.filter(
    (m) =>
      m.missionCode.toLowerCase().includes(search.toLowerCase()) ||
      m.zoneName.toLowerCase().includes(search.toLowerCase()) ||
      m.vehicleName.toLowerCase().includes(search.toLowerCase())
  );

  const exportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('ResQSwarm AI — Emergency Relief Impact & Mission Report', 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Generated: ${new Date().toLocaleString()} | People Served: ${data.impactSummary.totalPeopleServed} | Success Rate: ${data.impactSummary.deliverySuccessRate}%`,
      14,
      26
    );

    autoTable(doc, {
      startY: 32,
      head: [['Mission', 'Zone', 'Priority', 'Vehicle', 'Units', 'ETA/Dist', 'Risk', 'Status', 'Approved By']],
      body: filteredMissions.map((m) => [
        m.missionCode,
        m.zoneName,
        m.priority.toUpperCase(),
        m.vehicleCode,
        String(m.totalUnits),
        `${m.etaMinutes}m / ${m.route.distanceKm}km`,
        String(m.route.riskScore),
        m.status,
        m.humanApprovedBy || 'Pending Gate',
      ]),
      styles: { fontSize: 8 },
    });

    doc.save('resqswarm-impact-report.pdf');
  };

  return (
    <div className="space-y-6">
      {/* Impact KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard label="People Served (Delivered)" value={data.impactSummary.totalPeopleServed.toLocaleString()} hint={`${data.impactSummary.populationCoveragePct}% zone coverage`} accent="emerald" />
        <KpiCard label="Total Units Delivered" value={data.impactSummary.totalUnitsDelivered.toLocaleString()} hint={`${data.impactSummary.deliveredCount} completed missions`} accent="cyan" />
        <KpiCard label="Delivery Success Rate" value={`${data.impactSummary.deliverySuccessRate}%`} hint={`${data.impactSummary.failedOrCancelledCount} failed/cancelled`} accent="emerald" />
        <KpiCard label="Dynamic Reroutes" value={data.impactSummary.reroutedCount} hint="Disruptions resolved autonomously" accent="amber" />
      </div>

      {/* Export Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
        <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            aria-label="Filter missions by code, zone, or vehicle"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter missions by code, zone, or vehicle..."
            className="w-64 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={apiUrl('/api/reports/export/csv')}
            download="resqswarm-mission-report.csv"
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Download CSV Report
          </a>
          <button
            onClick={exportPdf}
            data-testid="export-pdf-btn"
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white hover:from-cyan-400 hover:to-blue-500"
          >
            <Download className="h-4 w-4" />
            Download PDF Report
          </button>
        </div>
      </div>

      {/* Mission History */}
      <Panel title={`Mission Execution & Outcome Ledger (${filteredMissions.length})`} right={<FileText className="h-4 w-4 text-cyan-400" />}>
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
              <tr>
                <th className="py-2">Code</th>
                <th className="py-2">Destination</th>
                <th className="py-2">Source → Vehicle</th>
                <th className="py-2">Units</th>
                <th className="py-2">Status</th>
                <th className="py-2">Approval / Failure Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredMissions.map((m) => (
                <tr key={m.missionCode} className="hover:bg-slate-900/50">
                  <td className="py-2.5 font-mono font-bold text-cyan-300">{m.missionCode}</td>
                  <td className="py-2.5 font-medium text-white">{m.zoneName}</td>
                  <td className="py-2.5 text-slate-300">{m.sourceName} · {m.vehicleCode}</td>
                  <td className="py-2.5 font-mono">{m.totalUnits}</td>
                  <td className="py-2.5"><StatusBadge value={m.status} /></td>
                  <td className="py-2.5 text-[11px] text-slate-400">
                    {m.failureReason
                      ? `Reason: ${m.failureReason}`
                      : m.humanApprovedBy
                        ? `Approved by ${m.humanApprovedBy}`
                        : 'Awaiting operator approval'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Audit Trail */}
      <Panel title="Immutable Governance & Agent Decision Audit Trail" right={<History className="h-4 w-4 text-violet-400" />}>
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {data.auditLogs.map((log) => (
            <div key={log.logCode} className="flex flex-col justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] text-slate-400">{new Date(log.timestamp).toLocaleString()}</span>
                  <span className="font-semibold text-cyan-300">{log.actor}</span>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">{log.action}</span>
                </div>
                <p className="mt-1 text-slate-200">{log.summary}</p>
              </div>
              <ProvenanceTag label={log.provenance} />
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

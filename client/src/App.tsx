import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { apiRequest, getErrorMessage, getSocket } from './lib/api';
import type { DashboardResponse, Mission, RoadSegment, Vehicle, Warehouse, EmergencyZone, Supplier } from './types/domain';
import { LandingGate } from './components/LandingGate';
import { SidebarLayout, type PageId } from './components/SidebarLayout';
import type { SupplyOverviewData } from './pages/SupplyChainPage';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const LiveMapPage = lazy(() => import('./pages/LiveMapPage').then((m) => ({ default: m.LiveMapPage })));
const AgentSwarmPage = lazy(() => import('./pages/AgentSwarmPage').then((m) => ({ default: m.AgentSwarmPage })));
const SupplyChainPage = lazy(() => import('./pages/SupplyChainPage').then((m) => ({ default: m.SupplyChainPage })));
const FleetMissionsPage = lazy(() => import('./pages/FleetMissionsPage').then((m) => ({ default: m.FleetMissionsPage })));
const ForecastingPage = lazy(() => import('./pages/ForecastingPage').then((m) => ({ default: m.ForecastingPage })));
const SimulationLabPage = lazy(() => import('./pages/SimulationLabPage').then((m) => ({ default: m.SimulationLabPage })));
const ReportsAuditPage = lazy(() => import('./pages/ReportsAuditPage').then((m) => ({ default: m.ReportsAuditPage })));

interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error';
}

export function App() {
  const [entered, setEntered] = useState(false);
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [supplyData, setSupplyData] = useState<SupplyOverviewData | null>(null);
  const [fleetData, setFleetData] = useState<{
    vehicles: Vehicle[];
    missions: Mission[];
    roads: RoadSegment[];
    zones: EmergencyZone[];
    warehouses: Warehouse[];
    suppliers?: Supplier[];
  } | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [dash, sup, flt] = await Promise.all([
        apiRequest<DashboardResponse>('/api/dashboard'),
        apiRequest<SupplyOverviewData>('/api/supply/overview'),
        apiRequest<{
          vehicles: Vehicle[];
          missions: Mission[];
          roads: RoadSegment[];
          zones: EmergencyZone[];
          warehouses: Warehouse[];
        }>('/api/fleet/overview'),
      ]);
      setDashboard(dash);
      setSupplyData(sup);
      setFleetData(flt);
    } catch (err: unknown) {
      pushToast(getErrorMessage(err, 'Failed to sync command center state'), 'error');
    }
  }, [pushToast]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    const socket = getSocket();
    const pollInterval = !socket
      ? setInterval(() => {
          refreshAll();
        }, 8000)
      : null;

    if (!socket) {
      return () => {
        if (pollInterval) clearInterval(pollInterval);
      };
    }

    let syncTimer: ReturnType<typeof setTimeout> | null = null;
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onSync = () => {
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        refreshAll();
      }, 450);
    };
    const onDelivered = (payload: { missionCode: string; zoneName: string }) => {
      pushToast(`Convoy ${payload.missionCode} delivered to ${payload.zoneName}`, 'success');
      onSync();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('mission:updated', onSync);
    socket.on('mission:created', onSync);
    socket.on('missions:batch_approved', onSync);
    socket.on('execution:tick', onSync);
    socket.on('mission:delivered', onDelivered);
    socket.on('swarm:completed', onSync);
    socket.on('supply:updated', onSync);
    socket.on('system:reset', onSync);

    if (socket.connected) setSocketConnected(true);

    return () => {
      if (syncTimer) clearTimeout(syncTimer);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('mission:updated', onSync);
      socket.off('mission:created', onSync);
      socket.off('missions:batch_approved', onSync);
      socket.off('execution:tick', onSync);
      socket.off('mission:delivered', onDelivered);
      socket.off('swarm:completed', onSync);
      socket.off('supply:updated', onSync);
      socket.off('system:reset', onSync);
    };
  }, [refreshAll, pushToast]);

  const handleActivateSwarm = async () => {
    setIsActivating(true);
    try {
      const res = await apiRequest<{ run: { generatedMissionCodes: string[] } }>('/api/agents/activate', {
        method: 'POST',
        body: JSON.stringify({ scenarioName: dashboard?.activeIncident?.title }),
      });
      pushToast(
        `Swarm completed: ${res.run.generatedMissionCodes.length} relief missions staged behind Human Approval Gate`,
        'success'
      );
      await refreshAll();
    } catch (err: unknown) {
      pushToast(getErrorMessage(err, 'Swarm activation failed'), 'error');
    } finally {
      setIsActivating(false);
    }
  };

  if (!dashboard || !supplyData || !fleetData) {
    return (
      <div role="status" aria-live="polite" className="tactical-grid flex min-h-screen flex-col items-center justify-center bg-[#060B16] text-slate-300">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" aria-hidden="true" />
        <p className="mt-4 font-mono text-xs uppercase tracking-widest text-cyan-400">
          Initializing ResQSwarm AI Command Center...
        </p>
      </div>
    );
  }

  if (!entered) {
    return (
      <LandingGate
        onEnter={() => setEntered(true)}
        resilienceModeLabel={dashboard.resilienceStatus.aiMode}
        peopleAffected={dashboard.kpis.peopleAffected}
        activeMissions={dashboard.kpis.activeMissionsCount}
      />
    );
  }

  return (
    <>
      <SidebarLayout
        activePage={activePage}
        onNavigate={setActivePage}
        pendingApprovals={dashboard.kpis.pendingApprovalCount}
        resilienceLabel={dashboard.resilienceStatus.aiMode}
        weatherLabel={dashboard.resilienceStatus.weatherSource}
        socketConnected={socketConnected}
        onQuickActivateSwarm={handleActivateSwarm}
        isActivating={isActivating}
      >
        <Suspense
          fallback={
            <div role="status" className="p-8 text-center font-mono text-xs text-cyan-400">
              Loading module...
            </div>
          }
        >
          {activePage === 'dashboard' && (
            <DashboardPage
              data={dashboard}
              onNavigate={setActivePage}
              onActivateSwarm={handleActivateSwarm}
              isActivating={isActivating}
            />
          )}
          {activePage === 'map' && (
            <LiveMapPage
              zones={fleetData.zones}
              warehouses={fleetData.warehouses}
              suppliers={supplyData.suppliers}
              vehicles={fleetData.vehicles}
              missions={fleetData.missions}
              roads={fleetData.roads}
            />
          )}
          {activePage === 'swarm' && (
            <AgentSwarmPage
              latestRun={dashboard.latestAgentRun}
              onActivateSwarm={handleActivateSwarm}
              isActivating={isActivating}
            />
          )}
          {activePage === 'supply' && (
            <SupplyChainPage data={supplyData} onRefresh={refreshAll} onToast={pushToast} />
          )}
          {activePage === 'fleet' && (
            <FleetMissionsPage
              vehicles={fleetData.vehicles}
              missions={fleetData.missions}
              zones={fleetData.zones}
              warehouses={fleetData.warehouses}
              onRefresh={refreshAll}
              onToast={pushToast}
            />
          )}
          {activePage === 'forecasting' && <ForecastingPage />}
          {activePage === 'simulation' && (
            <SimulationLabPage
              roads={fleetData.roads}
              missions={fleetData.missions}
              latestRun={dashboard.latestAgentRun}
              onRefresh={refreshAll}
              onToast={pushToast}
            />
          )}
          {activePage === 'reports' && <ReportsAuditPage />}
        </Suspense>
      </SidebarLayout>

      {/* Accessible Live Region Toast Notifications */}
      <div
        role="region"
        aria-live="polite"
        aria-label="System notifications"
        className="fixed bottom-4 right-4 z-50 space-y-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`rounded-lg border px-4 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
              t.type === 'error'
                ? 'border-red-500/50 bg-red-950/90 text-red-100'
                : 'border-cyan-500/50 bg-slate-900/95 text-cyan-100'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
}

export default App;

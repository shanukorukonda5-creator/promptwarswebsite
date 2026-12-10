import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  Cpu,
  FileText,
  FlaskConical,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Package,
  Search,
  ShieldAlert,
  Truck,
  X,
  HeartHandshake,
} from 'lucide-react';
import { clsx } from 'clsx';

export type PageId =
  | 'dashboard'
  | 'map'
  | 'swarm'
  | 'supply'
  | 'fleet'
  | 'forecasting'
  | 'simulation'
  | 'reports';

export const NAV_ITEMS: { id: PageId; label: string; hint: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Overview', hint: 'Live summary & alerts', icon: LayoutDashboard },
  { id: 'map', label: 'Disaster Map', hint: 'Zones, hospitals & routes', icon: MapIcon },
  { id: 'swarm', label: 'AI Team', hint: 'See how agents collaborate', icon: Cpu },
  { id: 'supply', label: 'Supplies & Stock', hint: 'Food, water & medicine', icon: Package },
  { id: 'fleet', label: 'Fleet & Approvals', hint: 'Approve & track trucks', icon: Truck },
  { id: 'forecasting', label: 'Shortage Forecast', hint: '6h, 12h & 24h outlook', icon: BarChart3 },
  { id: 'simulation', label: 'Simulation Lab', hint: 'Test floods & rerouting', icon: FlaskConical },
  { id: 'reports', label: 'Reports & History', hint: 'Audit log & CSV/PDF', icon: FileText },
];

export function SidebarLayout({
  activePage,
  onNavigate,
  pendingApprovals,
  resilienceLabel,
  weatherLabel,
  socketConnected,
  onQuickActivateSwarm,
  isActivating,
  children,
}: {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  pendingApprovals: number;
  resilienceLabel: string;
  weatherLabel: string;
  socketConnected: boolean;
  onQuickActivateSwarm: () => void;
  isActivating: boolean;
  children: ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const filteredNav = NAV_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(query.toLowerCase()) ||
      item.hint.toLowerCase().includes(query.toLowerCase())
  );

  const currentNav = NAV_ITEMS.find((i) => i.id === activePage);

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0B1222] p-4">
      <div>
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-600 shadow-md shadow-sky-500/20">
              <HeartHandshake className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">ResQSwarm</div>
              <div className="text-[11px] text-sky-300">Relief Logistics Desk</div>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <button
          onClick={() => setPaletteOpen(true)}
          className="mt-4 flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-400 transition hover:border-sky-500/40 hover:text-slate-200"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" /> Quick jump...
          </span>
          <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px]">Ctrl+K</kbd>
        </button>

        <nav aria-label="Primary Command Navigation" className="mt-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                data-testid={`nav-${item.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                className={clsx(
                  'flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition',
                  active
                    ? 'border border-sky-500/35 bg-sky-500/15 text-white shadow-sm'
                    : 'border border-transparent text-slate-300 hover:bg-slate-900/80 hover:text-white'
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className={clsx('h-4 w-4 shrink-0', active ? 'text-sky-400' : 'text-slate-400')} />
                  <span>
                    <span className="block text-xs font-semibold">{item.label}</span>
                    <span className="block text-[10px] text-slate-400">{item.hint}</span>
                  </span>
                </span>
                {item.id === 'fleet' && pendingApprovals > 0 && (
                  <span className="rounded-full bg-orange-500/20 px-2 py-0.5 text-[11px] font-semibold text-orange-300">
                    {pendingApprovals}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-slate-800/80 pt-4">
        <button
          onClick={onQuickActivateSwarm}
          disabled={isActivating}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 px-3 py-2.5 text-xs font-semibold text-white shadow-md shadow-orange-500/20 transition hover:from-orange-400 hover:to-amber-500 disabled:opacity-60"
        >
          <ShieldAlert className="h-4 w-4" />
          {isActivating ? 'Planning Deliveries...' : 'Plan Emergency Deliveries'}
        </button>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-[11px] text-slate-400">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-300">Connection</span>
            <span className={clsx('flex items-center gap-1.5 font-medium', socketConnected ? 'text-emerald-400' : 'text-sky-300')}>
              <span className={clsx('h-1.5 w-1.5 rounded-full', socketConnected ? 'bg-emerald-400 animate-pulse' : 'bg-sky-400')} />
              {socketConnected ? 'Live Updates' : 'Auto Sync'}
            </span>
          </div>
          <div className="mt-1 truncate text-[11px] text-slate-400">{resilienceLabel}</div>
          <div className="mt-0.5 truncate text-[11px] text-amber-300">Weather: {weatherLabel}</div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="tactical-grid flex min-h-screen text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-sky-500 focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-slate-950"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside aria-label="Command Sidebar" className="hidden w-64 shrink-0 border-r border-slate-800/80 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 border-r border-slate-800">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#0B1222]/90 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-base font-bold text-white sm:text-lg">{currentNav?.label}</h1>
              <p className="hidden text-xs text-slate-400 sm:block">
                {currentNav?.hint} · Human approval required before any truck dispatches
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-[11px] font-medium text-slate-300 sm:inline-flex">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Safe Simulation Mode
            </span>
            {pendingApprovals > 0 && (
              <button
                onClick={() => onNavigate('fleet')}
                className="rounded-full border border-orange-500/40 bg-orange-500/15 px-3 py-1 text-xs font-semibold text-orange-200 transition hover:bg-orange-500/25"
              >
                {pendingApprovals} Need Your Approval
              </button>
            )}
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 focus:outline-none sm:p-6">
          {children}
        </main>
      </div>

      {/* Command Palette */}
      {paletteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="command-palette-title"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-24"
          onClick={() => setPaletteOpen(false)}
        >
          <div className="glass-panel w-full max-w-lg rounded-2xl border border-sky-500/30 p-4" onClick={(e) => e.stopPropagation()}>
            <h2 id="command-palette-title" className="sr-only">Quick Command Palette</h2>
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Search className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <input
                autoFocus
                aria-label="Search pages or trigger swarm command"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Where would you like to go?"
                className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
              />
            </div>
            <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      setPaletteOpen(false);
                      setQuery('');
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs text-slate-200 hover:bg-sky-500/15"
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 text-sky-400" />
                      <span className="font-medium">{item.label}</span>
                    </span>
                    <span className="text-[11px] text-slate-400">{item.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, HeartHandshake, MapPin, ShieldCheck, Truck } from 'lucide-react';

export function LandingGate({
  onEnter,
  resilienceModeLabel,
  peopleAffected,
  activeMissions,
}: {
  onEnter: () => void;
  resilienceModeLabel: string;
  peopleAffected: number;
  activeMissions: number;
}) {
  return (
    <div className="tactical-grid relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="glass-panel relative z-10 w-full max-w-4xl rounded-3xl border border-slate-700/70 p-6 sm:p-10"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-cyan-600 shadow-lg shadow-sky-500/20">
              <HeartHandshake className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">ResQSwarm AI</h1>
              <p className="text-xs text-slate-400">Emergency Relief &amp; Supply Chain Coordination Platform</p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {resilienceModeLabel}
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="text-sm font-medium text-sky-400">
              &ldquo;When disaster strikes, intelligence delivers hope.&rdquo;
            </p>
            <h2 className="mt-2 text-2xl font-extrabold leading-snug tracking-tight text-white sm:text-3xl">
              Get food, clean water, and medicine to affected communities faster.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              ResQSwarm brings 8 specialized AI coordinators together in one clear workspace. Spot shortages early,
              avoid flooded roads, assign the right trucks, and keep humans in charge of every final dispatch.
            </p>

            <div className="mt-6 space-y-2.5 text-xs text-slate-300">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span><strong>1. See where help is needed</strong> — live severity across 8 affected zones</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-400" />
                <span><strong>2. Let AI build the safest route plan</strong> — avoids flooded &amp; blocked roads</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-orange-400" />
                <span><strong>3. Review &amp; approve with one click</strong> — no convoy leaves without human sign-off</span>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                onClick={onEnter}
                data-testid="enter-dashboard-btn"
                className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:from-sky-400 hover:to-cyan-500"
              >
                Enter Simulation Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
              <span className="flex items-center gap-1.5 text-xs text-slate-400">
                <ShieldCheck className="h-4 w-4 text-sky-400" />
                Works offline &amp; with free open data
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-5">
            <div>
              <div className="text-xs font-semibold text-slate-400">Loaded Sample Scenario</div>
              <div className="mt-1 text-base font-bold text-white">Vijayawada Flood Corridor</div>
              <p className="mt-1 text-xs text-slate-400">
                Pre-loaded with realistic Krishna River flood data + 20 real OpenStreetMap hospitals so you can explore immediately.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <MapPin className="h-4 w-4 text-orange-400" />
                <div className="mt-2 text-lg font-bold text-white">{peopleAffected.toLocaleString()}</div>
                <div className="text-[11px] text-slate-400">Affected residents</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <Truck className="h-4 w-4 text-emerald-400" />
                <div className="mt-2 text-lg font-bold text-white">{activeMissions}</div>
                <div className="text-[11px] text-slate-400">Active relief convoys</div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-[11px] text-slate-400">
              Includes 8 AI coordinators · 5 depots · 10 suppliers · 20 vehicles · 6 road corridors
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

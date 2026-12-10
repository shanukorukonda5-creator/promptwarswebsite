import { useState, type FormEvent } from 'react';
import { ArrowRightLeft, Building2, PackageCheck, PlusCircle, ShoppingCart } from 'lucide-react';
import { SUPPLY_CATEGORIES, type EmergencyZone, type SupplyCategory, type Supplier, type Warehouse } from '../types/domain';
import { Panel, ProvenanceTag, StatusBadge } from '../components/ui/Primitives';
import { apiRequest, getErrorMessage } from '../lib/api';

export interface SupplyOverviewData {
  warehouses: Warehouse[];
  suppliers: Supplier[];
  orders: {
    orderCode: string;
    zoneCode: string;
    zoneName: string;
    priority: string;
    status: string;
    items: { category: SupplyCategory; quantity: number }[];
    notes: string;
  }[];
  zones: EmergencyZone[];
  categoryTotals: {
    category: SupplyCategory;
    warehouseQty: number;
    supplierQty: number;
    totalAvailable: number;
    requiredQty: number;
    deliveredQty: number;
    unmetQty: number;
    coveragePct: number;
  }[];
}

export function SupplyChainPage({
  data,
  onRefresh,
  onToast,
}: {
  data: SupplyOverviewData;
  onRefresh: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}) {
  // Add Supplier state
  const [supName, setSupName] = useState('');
  const [supCity, setSupCity] = useState('Vijayawada');
  const [supCategory, setSupCategory] = useState<SupplyCategory>('medicines');
  const [supQty, setSupQty] = useState(500);

  // Update Inventory state
  const [invEntityType, setInvEntityType] = useState<'warehouse' | 'supplier'>('warehouse');
  const [invCode, setInvCode] = useState(data.warehouses[0]?.warehouseCode || 'WH-VJA-01');
  const [invCategory, setInvCategory] = useState<SupplyCategory>('drinking_water');
  const [invQty, setInvQty] = useState(6000);

  // Transfer state
  const [fromWh, setFromWh] = useState(data.warehouses[1]?.warehouseCode || 'WH-GNT-02');
  const [toWh, setToWh] = useState(data.warehouses[0]?.warehouseCode || 'WH-VJA-01');
  const [xferCat, setXferCat] = useState<SupplyCategory>('food');
  const [xferQty, setXferQty] = useState(250);

  // Create Relief Order state
  const [ordZone, setOrdZone] = useState(data.zones[0]?.zoneCode || 'ZONE-A');
  const [ordPriority, setOrdPriority] = useState<'critical' | 'high' | 'medium' | 'low'>('critical');
  const [ordCat, setOrdCat] = useState<SupplyCategory>('medicines');
  const [ordQty, setOrdQty] = useState(120);

  const [busy, setBusy] = useState(false);

  const handleAddSupplier = async (e: FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return onToast('Supplier name is required', 'error');
    setBusy(true);
    try {
      await apiRequest('/api/supply/suppliers', {
        method: 'POST',
        body: JSON.stringify({
          name: supName.trim(),
          city: supCity.trim(),
          lat: 16.51 + (Math.random() - 0.5) * 0.12,
          lng: 80.64 + (Math.random() - 0.5) * 0.12,
          categories: [supCategory],
          initialQuantity: Number(supQty),
        }),
      });
      setSupName('');
      onToast('Supplier registered and added to swarm sourcing pool', 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateInventory = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/supply/inventory', {
        method: 'PATCH',
        body: JSON.stringify({
          entityType: invEntityType,
          code: invCode,
          category: invCategory,
          quantity: Number(invQty),
        }),
      });
      onToast(`Inventory updated for ${invCode}`, 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/supply/transfer', {
        method: 'POST',
        body: JSON.stringify({
          fromWarehouseCode: fromWh,
          toWarehouseCode: toWh,
          category: xferCat,
          quantity: Number(xferQty),
        }),
      });
      onToast(`Transferred ${xferQty} ${xferCat.replace('_', ' ')} to ${toWh}`, 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOrder = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/supply/orders', {
        method: 'POST',
        body: JSON.stringify({
          zoneCode: ordZone,
          priority: ordPriority,
          category: ordCat,
          quantity: Number(ordQty),
        }),
      });
      onToast(`Relief order created for ${ordZone}`, 'success');
      onRefresh();
    } catch (err: unknown) {
      onToast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Shortage Summary */}
      <Panel
        title="Essential Supply Readiness Matrix (8 Categories)"
        subtitle="Regional warehouses + verified suppliers vs. emergency demand"
        right={<ProvenanceTag label="Simulated Data" />}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {data.categoryTotals.map((c) => (
            <div key={c.category} className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  {SUPPLY_CATEGORIES.find((x) => x.key === c.category)?.label || c.category}
                </span>
                <span className={`font-mono text-xs font-bold ${c.unmetQty > 0 ? 'text-orange-400' : 'text-emerald-400'}`}>
                  {c.unmetQty > 0 ? `-${c.unmetQty} gap` : 'Covered'}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1 font-mono text-[10px] text-slate-400">
                <div>WH: <span className="text-cyan-300">{c.warehouseQty}</span></div>
                <div>SUP: <span className="text-purple-300">{c.supplierQty}</span></div>
                <div>REQ: <span className="text-amber-300">{c.requiredQty}</span></div>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full bg-cyan-500" style={{ width: `${c.coveragePct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Action Forms */}
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <Panel title="Create Relief Order" right={<ShoppingCart className="h-4 w-4 text-orange-400" />}>
          <form onSubmit={handleCreateOrder} className="space-y-2.5 text-xs">
            <select
              aria-label="Order target emergency zone"
              value={ordZone}
              onChange={(e) => setOrdZone(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
            >
              {data.zones.map((z) => (
                <option key={z.zoneCode} value={z.zoneCode}>{z.zoneCode} — {z.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Order priority"
                value={ordPriority}
                onChange={(e) => setOrdPriority(e.target.value as 'critical' | 'high' | 'medium' | 'low')}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select
                aria-label="Order supply category"
                value={ordCat}
                onChange={(e) => setOrdCat(e.target.value as SupplyCategory)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                {SUPPLY_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </div>
            <input
              aria-label="Order quantity"
              type="number"
              min={1}
              value={ordQty}
              onChange={(e) => setOrdQty(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              placeholder="Quantity"
            />
            <button disabled={busy} className="w-full rounded-lg bg-orange-500 py-2 font-semibold text-white hover:bg-orange-400 disabled:opacity-50">
              Submit Relief Order
            </button>
          </form>
        </Panel>

        <Panel title="Transfer Warehouse Stock" right={<ArrowRightLeft className="h-4 w-4 text-cyan-400" />}>
          <form onSubmit={handleTransfer} className="space-y-2.5 text-xs">
            <select
              aria-label="Transfer source warehouse"
              value={fromWh}
              onChange={(e) => setFromWh(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
            >
              {data.warehouses.map((w) => (
                <option key={w.warehouseCode} value={w.warehouseCode}>From: {w.name}</option>
              ))}
            </select>
            <select
              aria-label="Transfer destination warehouse"
              value={toWh}
              onChange={(e) => setToWh(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
            >
              {data.warehouses.map((w) => (
                <option key={w.warehouseCode} value={w.warehouseCode}>To: {w.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Transfer supply category"
                value={xferCat}
                onChange={(e) => setXferCat(e.target.value as SupplyCategory)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                {SUPPLY_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
              <input
                aria-label="Transfer quantity"
                type="number"
                min={1}
                value={xferQty}
                onChange={(e) => setXferQty(Number(e.target.value))}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              />
            </div>
            <button disabled={busy} className="w-full rounded-lg bg-cyan-600 py-2 font-semibold text-white hover:bg-cyan-500 disabled:opacity-50">
              Execute Stock Transfer
            </button>
          </form>
        </Panel>

        <Panel title="Update Inventory" right={<PackageCheck className="h-4 w-4 text-emerald-400" />}>
          <form onSubmit={handleUpdateInventory} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Inventory entity type"
                value={invEntityType}
                onChange={(e) => {
                  const t = e.target.value as 'warehouse' | 'supplier';
                  setInvEntityType(t);
                  setInvCode(t === 'warehouse' ? data.warehouses[0]?.warehouseCode : data.suppliers[0]?.supplierCode);
                }}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                <option value="warehouse">Warehouse</option>
                <option value="supplier">Supplier</option>
              </select>
              <select
                aria-label="Inventory entity code"
                value={invCode}
                onChange={(e) => setInvCode(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                {(invEntityType === 'warehouse' ? data.warehouses : data.suppliers).map((entity) => {
                  const code = 'warehouseCode' in entity ? entity.warehouseCode : entity.supplierCode;
                  return (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  );
                })}
              </select>
            </div>
            <select
              aria-label="Inventory category"
              value={invCategory}
              onChange={(e) => setInvCategory(e.target.value as SupplyCategory)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
            >
              {SUPPLY_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
            <input
              aria-label="Updated inventory quantity"
              type="number"
              min={0}
              value={invQty}
              onChange={(e) => setInvQty(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              placeholder="New Quantity"
            />
            <button disabled={busy} className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
              Update Stock Level
            </button>
          </form>
        </Panel>

        <Panel title="Register Supplier" right={<PlusCircle className="h-4 w-4 text-purple-400" />}>
          <form onSubmit={handleAddSupplier} className="space-y-2.5 text-xs">
            <input
              aria-label="New supplier name"
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              placeholder="Supplier Name (e.g. Krishna Meds)"
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                aria-label="New supplier city"
                value={supCity}
                onChange={(e) => setSupCity(e.target.value)}
                placeholder="City"
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              />
              <select
                aria-label="New supplier supply category"
                value={supCategory}
                onChange={(e) => setSupCategory(e.target.value as SupplyCategory)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              >
                {SUPPLY_CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
            </div>
            <input
              aria-label="New supplier initial stock"
              type="number"
              min={10}
              value={supQty}
              onChange={(e) => setSupQty(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
              placeholder="Initial Stock"
            />
            <button disabled={busy} className="w-full rounded-lg bg-purple-600 py-2 font-semibold text-white hover:bg-purple-500 disabled:opacity-50">
              Add Supplier
            </button>
          </form>
        </Panel>
      </div>

      {/* Warehouses & Suppliers Tables */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Regional Warehouses (5)" right={<Building2 className="h-4 w-4 text-cyan-400" />}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="py-2">Depot</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Food</th>
                  <th className="py-2">Water</th>
                  <th className="py-2">Meds</th>
                  <th className="py-2">Rescue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.warehouses.map((w) => (
                  <tr key={w.warehouseCode} className="hover:bg-slate-900/50">
                    <td className="py-2.5">
                      <div className="font-semibold text-white">{w.name}</div>
                      <div className="font-mono text-[10px] text-slate-400">{w.warehouseCode} · {w.city}</div>
                    </td>
                    <td><StatusBadge value={w.operationalStatus} /></td>
                    <td className="font-mono text-slate-200">{w.inventory.food}</td>
                    <td className="font-mono text-cyan-300">{w.inventory.drinking_water}</td>
                    <td className="font-mono text-orange-300">{w.inventory.medicines}</td>
                    <td className="font-mono text-slate-200">{w.inventory.rescue_equipment}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title={`Verified Suppliers (${data.suppliers.length})`} subtitle="Reliability scores & active relief orders">
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="py-2">Supplier</th>
                  <th className="py-2">Reliability</th>
                  <th className="py-2">Lead Time</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.suppliers.map((s) => (
                  <tr key={s.supplierCode} className="hover:bg-slate-900/50">
                    <td className="py-2">
                      <div className="font-semibold text-white">{s.name}</div>
                      <div className="font-mono text-[10px] text-slate-400">
                        {s.city} · {s.categories.join(', ')}
                      </div>
                    </td>
                    <td className="font-mono text-emerald-300">{Math.round(s.reliabilityScore * 100)}%</td>
                    <td className="font-mono text-slate-300">{s.leadTimeHours}h</td>
                    <td><StatusBadge value={s.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}

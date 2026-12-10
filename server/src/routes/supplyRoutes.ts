import { Router } from 'express';
import { z } from 'zod';
import { Warehouse } from '../models/Warehouse.js';
import { Supplier } from '../models/Supplier.js';
import { ReliefOrder } from '../models/ReliefOrder.js';
import { EmergencyZone } from '../models/EmergencyZone.js';
import { AuditLog } from '../models/AuditLog.js';
import { SUPPLY_CATEGORIES, emptySupplyInventory, type SupplyCategory } from '../models/constants.js';
import { socketBus } from '../socket/socketBus.js';

export const supplyRouter = Router();

const categoryEnum = z.enum(SUPPLY_CATEGORIES);

supplyRouter.get('/overview', async (_req, res) => {
  const [warehouses, suppliers, orders, zones] = await Promise.all([
    Warehouse.find().sort({ warehouseCode: 1 }),
    Supplier.find().sort({ reliabilityScore: -1 }),
    ReliefOrder.find().sort({ priorityScore: -1, createdAt: -1 }),
    EmergencyZone.find().sort({ severityScore: -1 }),
  ]);

  const categoryTotals = SUPPLY_CATEGORIES.map((category) => {
    const warehouseQty = warehouses.reduce((s, w) => s + (w.inventory[category] || 0), 0);
    const supplierQty = suppliers.reduce((s, sup) => s + (sup.inventory[category] || 0), 0);
    const requiredQty = zones.reduce((s, z) => s + (z.requiredSupplies[category] || 0), 0);
    const deliveredQty = zones.reduce((s, z) => s + (z.deliveredSupplies[category] || 0), 0);
    const unmetQty = Math.max(0, requiredQty - deliveredQty);
    return {
      category,
      warehouseQty,
      supplierQty,
      totalAvailable: warehouseQty + supplierQty,
      requiredQty,
      deliveredQty,
      unmetQty,
      coveragePct: requiredQty > 0 ? Math.min(100, Math.round(((deliveredQty + warehouseQty * 0.4) / requiredQty) * 100)) : 100,
    };
  });

  res.json({ warehouses, suppliers, orders, zones, categoryTotals });
});

const addSupplierSchema = z.object({
  name: z.string().min(2),
  city: z.string().min(2),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  categories: z.array(categoryEnum).min(1),
  initialQuantity: z.number().int().min(10).max(50000),
  reliabilityScore: z.number().min(0.1).max(1).default(0.92),
  leadTimeHours: z.number().min(0.5).max(72).default(2),
});

supplyRouter.post('/suppliers', async (req, res) => {
  const parsed = addSupplierSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid supplier payload', details: parsed.error.flatten() });
  }
  const d = parsed.data;
  const inventory = emptySupplyInventory();
  const unitCostMap = emptySupplyInventory();
  for (const cat of d.categories) {
    inventory[cat] = d.initialQuantity;
    unitCostMap[cat] = cat === 'medicines' ? 400 : cat === 'drinking_water' ? 18 : 150;
  }

  const code = `SUP-${Date.now().toString().slice(-4)}`;
  const supplier = await Supplier.create({
    supplierCode: code,
    name: d.name,
    city: d.city,
    location: { lat: d.lat, lng: d.lng },
    categories: d.categories,
    inventory,
    unitCostMap,
    reliabilityScore: d.reliabilityScore,
    leadTimeHours: d.leadTimeHours,
    status: 'active',
    dataSource: 'Human Approved Action',
  });

  await AuditLog.create({
    logCode: `AUD-SUP-${Date.now()}`,
    category: 'inventory_change',
    actor: 'Supply Chain Operator',
    action: 'SUPPLIER_ADDED',
    entityType: 'Supplier',
    entityCode: code,
    summary: `Registered supplier ${d.name} (${d.city}) with ${d.initialQuantity} units across ${d.categories.join(', ')}.`,
    provenance: 'Human Approved Action',
  });

  socketBus.emit('supply:updated', { type: 'supplier_added', supplier });
  return res.status(201).json({ supplier });
});

const updateInventorySchema = z.object({
  entityType: z.enum(['warehouse', 'supplier']),
  code: z.string().min(2),
  category: categoryEnum,
  quantity: z.number().int().min(0).max(100000),
});

supplyRouter.patch('/inventory', async (req, res) => {
  const parsed = updateInventorySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid inventory update', details: parsed.error.flatten() });
  }
  const { entityType, code, category, quantity } = parsed.data;

  if (entityType === 'warehouse') {
    const wh = await Warehouse.findOneAndUpdate(
      { warehouseCode: code },
      { $set: { [`inventory.${category}`]: quantity } },
      { new: true }
    );
    if (!wh) return res.status(404).json({ error: 'Warehouse not found' });
    await AuditLog.create({
      logCode: `AUD-INV-${Date.now()}`,
      category: 'inventory_change',
      actor: 'Supply Chain Operator',
      action: 'WAREHOUSE_STOCK_UPDATED',
      entityType: 'Warehouse',
      entityCode: code,
      summary: `Updated ${wh.name} ${category} stock to ${quantity} units.`,
      provenance: 'Human Approved Action',
    });
    socketBus.emit('supply:updated', { type: 'warehouse_updated', warehouse: wh });
    return res.json({ warehouse: wh });
  }

  const sup = await Supplier.findOneAndUpdate(
    { supplierCode: code },
    { $set: { [`inventory.${category}`]: quantity } },
    { new: true }
  );
  if (!sup) return res.status(404).json({ error: 'Supplier not found' });
  await AuditLog.create({
    logCode: `AUD-INV-${Date.now()}`,
    category: 'inventory_change',
    actor: 'Supply Chain Operator',
    action: 'SUPPLIER_STOCK_UPDATED',
    entityType: 'Supplier',
    entityCode: code,
    summary: `Updated ${sup.name} ${category} stock to ${quantity} units.`,
    provenance: 'Human Approved Action',
  });
  socketBus.emit('supply:updated', { type: 'supplier_updated', supplier: sup });
  return res.json({ supplier: sup });
});

const transferSchema = z.object({
  fromWarehouseCode: z.string().min(2),
  toWarehouseCode: z.string().min(2),
  category: categoryEnum,
  quantity: z.number().int().min(1),
});

supplyRouter.post('/transfer', async (req, res) => {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid transfer payload', details: parsed.error.flatten() });
  }
  const { fromWarehouseCode, toWarehouseCode, category, quantity } = parsed.data;
  if (fromWarehouseCode === toWarehouseCode) {
    return res.status(400).json({ error: 'Source and destination warehouses must differ' });
  }

  const [fromWh, toWh] = await Promise.all([
    Warehouse.findOne({ warehouseCode: fromWarehouseCode }),
    Warehouse.findOne({ warehouseCode: toWarehouseCode }),
  ]);
  if (!fromWh || !toWh) return res.status(404).json({ error: 'Warehouse not found' });

  const avail = fromWh.inventory[category as SupplyCategory] || 0;
  if (avail < quantity) {
    return res.status(400).json({ error: `Insufficient ${category} stock in ${fromWh.name} (${avail} available)` });
  }

  fromWh.inventory[category as SupplyCategory] = avail - quantity;
  toWh.inventory[category as SupplyCategory] = (toWh.inventory[category as SupplyCategory] || 0) + quantity;
  await Promise.all([fromWh.save(), toWh.save()]);

  await AuditLog.create({
    logCode: `AUD-XFER-${Date.now()}`,
    category: 'inventory_change',
    actor: 'Supply Chain Operator',
    action: 'INVENTORY_TRANSFER',
    entityType: 'Warehouse',
    entityCode: `${fromWarehouseCode}->${toWarehouseCode}`,
    summary: `Transferred ${quantity} units of ${category} from ${fromWh.name} to ${toWh.name}.`,
    provenance: 'Human Approved Action',
  });

  socketBus.emit('supply:updated', { type: 'transfer', fromWh, toWh });
  return res.json({ fromWarehouse: fromWh, toWarehouse: toWh });
});

const createOrderSchema = z.object({
  zoneCode: z.string().min(2),
  priority: z.enum(['critical', 'high', 'medium', 'low']),
  category: categoryEnum,
  quantity: z.number().int().min(1).max(20000),
  notes: z.string().optional(),
});

supplyRouter.post('/orders', async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid relief order payload', details: parsed.error.flatten() });
  }
  const { zoneCode, priority, category, quantity, notes } = parsed.data;
  const zone = await EmergencyZone.findOne({ zoneCode });
  if (!zone) return res.status(404).json({ error: 'Emergency zone not found' });

  const priorityScore = priority === 'critical' ? 95 : priority === 'high' ? 80 : priority === 'medium' ? 60 : 40;
  const orderCode = `ORD-${Date.now().toString().slice(-4)}`;

  const order = await ReliefOrder.create({
    orderCode,
    zoneCode: zone.zoneCode,
    zoneName: zone.name,
    priority,
    priorityScore,
    items: [{ category, quantity, fulfilledQuantity: 0 }],
    deadlineMinutes: priority === 'critical' ? 60 : 120,
    status: 'pending',
    requestedBy: 'Command Center Operator',
    notes: notes || '',
    dataSource: 'Human Approved Action',
  });

  zone.requiredSupplies[category] = (zone.requiredSupplies[category] || 0) + quantity;
  await zone.save();

  await AuditLog.create({
    logCode: `AUD-ORD-${Date.now()}`,
    category: 'inventory_change',
    actor: 'Command Center Operator',
    action: 'RELIEF_ORDER_CREATED',
    entityType: 'ReliefOrder',
    entityCode: orderCode,
    summary: `Created ${priority} relief order for ${zone.name}: ${quantity} units of ${category}.`,
    provenance: 'Human Approved Action',
  });

  socketBus.emit('supply:updated', { type: 'order_created', order });
  return res.status(201).json({ order });
});

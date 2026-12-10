export const SUPPLY_CATEGORIES = [
  'food',
  'drinking_water',
  'medicines',
  'first_aid_kits',
  'blankets',
  'rescue_equipment',
  'shelter_materials',
  'hygiene_kits',
] as const;

export type SupplyCategory = (typeof SUPPLY_CATEGORIES)[number];

export const SUPPLY_LABELS: Record<SupplyCategory, string> = {
  food: 'Food Packets',
  drinking_water: 'Drinking Water (L)',
  medicines: 'Essential Medicines',
  first_aid_kits: 'First Aid Kits',
  blankets: 'Thermal Blankets',
  rescue_equipment: 'Rescue Equipment',
  shelter_materials: 'Shelter Tarps & Tents',
  hygiene_kits: 'Hygiene Kits',
};

export const VEHICLE_TYPES = [
  'relief_truck',
  'medical_van',
  'water_tanker',
  'ambulance',
  'rescue_vehicle',
] as const;

export type VehicleType = (typeof VEHICLE_TYPES)[number];

export type DataProvenance =
  | 'Live Data'
  | 'Simulated Data'
  | 'AI Recommendation'
  | 'Rule-Based Decision'
  | 'Human Approved Action';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export type SupplyInventory = Record<SupplyCategory, number>;

export function emptySupplyInventory(): SupplyInventory {
  return {
    food: 0,
    drinking_water: 0,
    medicines: 0,
    first_aid_kits: 0,
    blankets: 0,
    rescue_equipment: 0,
    shelter_materials: 0,
    hygiene_kits: 0,
  };
}

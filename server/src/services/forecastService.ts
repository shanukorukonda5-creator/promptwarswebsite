import { SUPPLY_CATEGORIES, type SupplyInventory } from '../models/constants.js';
import { DemandForecast, type IDemandForecast } from '../models/DemandForecast.js';
import type { IEmergencyZone } from '../models/EmergencyZone.js';
import { generateStructuredReasoning } from './geminiService.js';

export async function generateDemandForecasts(
  zones: IEmergencyZone[],
  horizons: (6 | 12 | 24)[] = [6, 12, 24]
): Promise<IDemandForecast[]> {
  const batchId = `FCST-${Date.now()}`;
  const created: IDemandForecast[] = [];

  for (const zone of zones) {
    for (const horizon of horizons) {
      const timeFactor = horizon === 6 ? 0.38 : horizon === 12 ? 0.72 : 1.15;
      const severityFactor = zone.severityScore >= 85 ? 1.25 : zone.severityScore >= 70 ? 1.1 : 1.0;

      const projectedDemand = {} as SupplyInventory;
      const projectedShortage = {} as SupplyInventory;
      let totalShort = 0;
      let totalDemand = 0;

      for (const cat of SUPPLY_CATEGORIES) {
        const baseReq = zone.requiredSupplies[cat] || 0;
        const delivered = zone.deliveredSupplies[cat] || 0;
        const demand = Math.round(baseReq * timeFactor * severityFactor);
        const shortage = Math.max(0, demand - delivered);
        projectedDemand[cat] = demand;
        projectedShortage[cat] = shortage;
        totalDemand += demand;
        totalShort += shortage;
      }

      const shortageRiskScore = totalDemand > 0 ? Math.min(99, Math.round((totalShort / totalDemand) * 100)) : 0;

      const topDeficits = SUPPLY_CATEGORIES.map((c) => ({ cat: c, qty: projectedShortage[c] }))
        .filter((x) => x.qty > 0)
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 3);

      const recommendedRedistribution =
        topDeficits.length > 0
          ? topDeficits.map(
              (d) =>
                `Pre-position ${d.qty} units of ${d.cat.replace('_', ' ')} toward ${zone.zoneCode} within ${Math.max(2, Math.round(horizon / 3))}h`
            )
          : [`Stock adequate for ${zone.zoneCode} over next ${horizon}h`];

      const fallbackExplanation = `${horizon}h forecast for ${zone.name} (${zone.population} residents, ${zone.vulnerablePopulation} vulnerable): projected shortage risk ${shortageRiskScore}% led by ${topDeficits.map((d) => d.cat.replace('_', ' ')).join(', ') || 'none'}.`;

      let explanation = fallbackExplanation;
      let modelMode: 'deterministic' | 'gemini_enhanced' = 'deterministic';

      // Only invoke Gemini on critical 24h zone summaries to keep latency fast
      if (horizon === 24 && zone.severityLevel === 'critical') {
        const ai = await generateStructuredReasoning(
          `Explain ${horizon}h disaster relief supply shortage for ${zone.name}: population ${zone.population}, vulnerable ${zone.vulnerablePopulation}, severity ${zone.severityScore}/100, top shortages: ${topDeficits.map((d) => `${d.cat}:${d.qty}`).join(', ')}.`,
          fallbackExplanation,
          recommendedRedistribution
        );
        explanation = ai.summary;
        if (ai.usedGemini) modelMode = 'gemini_enhanced';
      }

      const doc = await DemandForecast.create({
        forecastBatchId: batchId,
        zoneCode: zone.zoneCode,
        zoneName: zone.name,
        horizonHours: horizon,
        projectedDemand,
        availableAllocated: zone.deliveredSupplies,
        projectedShortage,
        shortageRiskScore,
        recommendedRedistribution,
        explanation,
        modelMode,
        generatedAt: new Date(),
      });
      created.push(doc);
    }
  }

  return created;
}

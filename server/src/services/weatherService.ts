import { env } from '../config/env.js';

export interface WeatherTelemetry {
  condition: string;
  rainfallMmHr: number;
  windKmh: number;
  temperatureC: number;
  floodRiskLevel: 'Low' | 'Moderate' | 'High' | 'Critical';
  hazardScore: number; // 0-100
  source: 'open_meteo_live' | 'simulated_weather';
  provenanceLabel: 'Live Data' | 'Simulated Data';
  observedAt: string;
  advisory: string;
}

export async function fetchWeatherTelemetry(
  lat: number,
  lng: number,
  simulationOverride?: { rainfallMmHr?: number; windKmh?: number; condition?: string }
): Promise<WeatherTelemetry> {
  if (simulationOverride) {
    const rainfall = simulationOverride.rainfallMmHr ?? 58;
    const wind = simulationOverride.windKmh ?? 64;
    const hazardScore = Math.min(100, Math.round(rainfall * 0.8 + wind * 0.5));
    const floodRiskLevel =
      hazardScore >= 75 ? 'Critical' : hazardScore >= 55 ? 'High' : hazardScore >= 30 ? 'Moderate' : 'Low';
    return {
      condition: simulationOverride.condition ?? (rainfall > 50 ? 'Severe Monsoon Squall' : 'Heavy Rainfall'),
      rainfallMmHr: rainfall,
      windKmh: wind,
      temperatureC: 27.4,
      floodRiskLevel,
      hazardScore,
      source: 'simulated_weather',
      provenanceLabel: 'Simulated Data',
      observedAt: new Date().toISOString(),
      advisory:
        hazardScore >= 70
          ? 'Simulated severe weather hazard: avoid low-lying riverbanks and prioritize high-clearance vehicles.'
          : 'Simulated elevated rain risk: allow +20% travel time buffer on secondary roads.',
    };
  }

  if (env.enableLiveWeather && process.env.ENABLE_LIVE_WEATHER !== 'false' && process.env.NODE_ENV !== 'test') {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,wind_speed_10m,weather_code&timezone=auto`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as {
          current?: {
            temperature_2m?: number;
            precipitation?: number;
            wind_speed_10m?: number;
            weather_code?: number;
          };
        };
        const current = data.current;
        if (current) {
          const rainfall = Number(current.precipitation ?? 0);
          const wind = Number(current.wind_speed_10m ?? 12);
          const temp = Number(current.temperature_2m ?? 29);
          const code = Number(current.weather_code ?? 0);
          const hazardScore = Math.min(100, Math.round(rainfall * 2.2 + wind * 0.7 + (code >= 60 ? 22 : 5)));
          const floodRiskLevel =
            hazardScore >= 75 ? 'Critical' : hazardScore >= 55 ? 'High' : hazardScore >= 30 ? 'Moderate' : 'Low';
          const condition =
            code >= 95
              ? 'Thunderstorm'
              : code >= 61
                ? 'Active Rain'
                : code >= 51
                  ? 'Drizzle'
                  : code >= 2
                    ? 'Cloudy'
                    : 'Clear / Mild';
          return {
            condition,
            rainfallMmHr: rainfall,
            windKmh: wind,
            temperatureC: temp,
            floodRiskLevel,
            hazardScore,
            source: 'open_meteo_live',
            provenanceLabel: 'Live Data',
            observedAt: new Date().toISOString(),
            advisory: `Live Open-Meteo telemetry for (${lat.toFixed(2)}, ${lng.toFixed(2)}): ${condition}, ${rainfall} mm/h rain, ${wind} km/h wind.`,
          };
        }
      }
    } catch {
      // Fallback transparently to simulation dataset
    }
  }

  // Deterministic simulated fallback dataset for Vijayawada monsoon flood conditions
  return {
    condition: 'Heavy Monsoon Downpour (Simulated Fallback)',
    rainfallMmHr: 46,
    windKmh: 44,
    temperatureC: 26.8,
    floodRiskLevel: 'High',
    hazardScore: 68,
    source: 'simulated_weather',
    provenanceLabel: 'Simulated Data',
    observedAt: new Date().toISOString(),
    advisory: 'Simulated Krishna Basin monsoon weather active (Open-Meteo unavailable or bypassed).',
  };
}

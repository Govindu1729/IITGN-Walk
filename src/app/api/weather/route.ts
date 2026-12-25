import { NextResponse } from "next/server";
import { apiServerError } from "@/lib/api-error";
import { withRateLimit } from "@/lib/rate-limit";

/**
 * Weather API for IITGN campus (Gandhinagar, Gujarat).
 *
 * Primary source: wttr.in JSON API (free, no API key required).
 * Fallback: climate-band simulation based on the current month, so the
 * app degrades gracefully when the external service is unreachable.
 *
 * Responses are cached in-memory for 10 minutes to respect wttr.in's
 * fair-use policy (~1 request/second) and keep latency low.
 */

interface WeatherData {
  temperature: number;
  condition: "Sunny" | "Cloudy" | "Rainy" | "Hot";
  humidity: number;
  windSpeed: number;
  /** Weather impact factor: 1.0 = normal, <1.0 = slower walking */
  impactFactor: number;
  description: string;
  icon: string;
  /** "live" = fetched from wttr.in, "simulated" = climate-band fallback */
  source: "live" | "simulated";
}

const WTTR_URL = "https://wttr.in/Gandhinagar?format=j1";
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const FETCH_TIMEOUT_MS = 6000;

let cache: { data: WeatherData; at: number } | null = null;

/** Map a free-text wttr.in description to our four conditions. */
function classifyWeather(desc: string, tempC: number): WeatherData["condition"] {
  const d = desc.toLowerCase();
  if (/rain|drizzle|shower|thunder|squall/.test(d)) return "Rainy";
  if (tempC >= 40) return "Hot";
  if (/cloud|overcast|mist|haze|fog|smoke/.test(d)) return "Cloudy";
  return "Sunny";
}

/** Impact factor + copy for a given condition/temperature. */
function impactFor(
  condition: WeatherData["condition"],
  tempC: number,
): { impactFactor: number; description: string; icon: string } {
  if (condition === "Rainy") {
    return {
      impactFactor: 0.85,
      description: "Rain may slow walking — ETAs adjusted ×0.85",
      icon: "cloud-rain",
    };
  }
  if (condition === "Hot" || tempC >= 38) {
    return {
      impactFactor: 0.9,
      description: "Very hot — walking pace reduced, stay hydrated",
      icon: "thermometer-sun",
    };
  }
  if (condition === "Cloudy") {
    return { impactFactor: 1.0, description: "Cloudy skies", icon: "cloud" };
  }
  return { impactFactor: 1.0, description: "Clear skies — pleasant walk", icon: "sun" };
}

/** Fetch live weather from wttr.in. Throws on any failure. */
async function fetchLiveWeather(): Promise<WeatherData> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(WTTR_URL, {
      signal: controller.signal,
      headers: { "User-Agent": "IITGN-Walk/1.0 (campus weather)" },
      // Never cache at the fetch level; we manage our own TTL cache.
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`wttr.in responded ${res.status}`);
    const json = (await res.json()) as {
      current_condition?: Array<{
        temp_C: string;
        humidity: string;
        windspeedKmph: string;
        weatherDesc: Array<{ value: string }>;
      }>;
    };
    const cur = json.current_condition?.[0];
    if (!cur) throw new Error("wttr.in payload missing current_condition");

    const temperature = Number(cur.temp_C);
    const humidity = Number(cur.humidity);
    const windSpeed = Number(cur.windspeedKmph);
    const desc = cur.weatherDesc?.[0]?.value ?? "Unknown";
    if (!Number.isFinite(temperature)) throw new Error("Invalid temperature from wttr.in");

    const condition = classifyWeather(desc, temperature);
    const { impactFactor, description, icon } = impactFor(condition, temperature);
    return {
      temperature: Math.round(temperature * 10) / 10,
      condition,
      humidity: Number.isFinite(humidity) ? humidity : 50,
      windSpeed: Number.isFinite(windSpeed) ? windSpeed : 10,
      impactFactor,
      description: `${description} (${desc})`,
      icon,
      source: "live",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Climate-band fallback for Gandhinagar, used when wttr.in is unreachable.
 * - Summer (Mar–Jun): very hot, 38–45°C, dry
 * - Monsoon (Jul–Sep): hot + humid, 28–35°C, rainy
 * - Post-monsoon (Oct–Nov): warm, 25–33°C
 * - Winter (Dec–Feb): mild, 12–25°C
 */
function getSimulatedWeather(): WeatherData {
  const now = new Date();
  const month = now.getMonth(); // 0=Jan
  const hour = now.getHours();

  const seed = now.getFullYear() * 10000 + (month + 1) * 100 + now.getDate() + hour;
  const jitter = ((seed * 9301 + 49297) % 233280) / 233280; // 0..1

  let temperature: number;
  let condition: WeatherData["condition"];
  let humidity: number;
  let windSpeed: number;

  if (month >= 2 && month <= 5) {
    temperature = Math.round((38 + jitter * 7) * 10) / 10;
    humidity = Math.round(20 + jitter * 20);
    windSpeed = Math.round((8 + jitter * 12) * 10) / 10;
    condition = temperature > 42 ? "Hot" : "Sunny";
  } else if (month >= 6 && month <= 8) {
    temperature = Math.round((28 + jitter * 7) * 10) / 10;
    humidity = Math.round(70 + jitter * 25);
    windSpeed = Math.round((10 + jitter * 20) * 10) / 10;
    const rainChance = (seed * 1337 + 42) % 100;
    condition = rainChance < 60 ? "Rainy" : "Cloudy";
  } else if (month >= 9 && month <= 10) {
    temperature = Math.round((25 + jitter * 8) * 10) / 10;
    humidity = Math.round(40 + jitter * 25);
    windSpeed = Math.round((5 + jitter * 10) * 10) / 10;
    condition = jitter > 0.5 ? "Sunny" : "Cloudy";
  } else {
    temperature = Math.round((12 + jitter * 13) * 10) / 10;
    humidity = Math.round(30 + jitter * 30);
    windSpeed = Math.round((3 + jitter * 8) * 10) / 10;
    condition = jitter > 0.6 ? "Sunny" : "Cloudy";
  }

  const { impactFactor, description, icon } = impactFor(condition, temperature);
  return {
    temperature,
    condition,
    humidity,
    windSpeed,
    impactFactor,
    description: `${description} (climate estimate)`,
    icon,
    source: "simulated",
  };
}

export const GET = withRateLimit(
  async (): Promise<NextResponse> => {
    try {
      // Serve from cache when fresh.
      if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
        return NextResponse.json(cache.data);
      }

      let data: WeatherData;
      try {
        data = await fetchLiveWeather();
      } catch {
        // External weather unreachable — degrade to the climate simulation.
        data = getSimulatedWeather();
      }

      cache = { data, at: Date.now() };
      return NextResponse.json(data);
    } catch (err) {
      return apiServerError("Failed to load weather data", "WEATHER_LOAD_FAILED", err);
    }
  },
  { maxRequests: 30, windowMs: 60_000 },
);

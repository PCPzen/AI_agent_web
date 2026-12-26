import { tool } from 'ai';
import { z } from 'zod';

const REQUEST_TIMEOUT_MS = 8000;

const WMO_WEATHER_LABELS: Record<number, { en: string; th: string }> = {
  0: { en: 'Clear sky', th: 'ท้องฟ้าแจ่มใส' },
  1: { en: 'Mainly clear', th: 'ท้องฟ้าโปร่งเป็นส่วนใหญ่' },
  2: { en: 'Partly cloudy', th: 'มีเมฆบางส่วน' },
  3: { en: 'Overcast', th: 'มีเมฆมาก' },
  45: { en: 'Fog', th: 'มีหมอก' },
  48: { en: 'Depositing rime fog', th: 'หมอกลงจัด' },
  51: { en: 'Light drizzle', th: 'ฝนปรอยเบา' },
  53: { en: 'Moderate drizzle', th: 'ฝนปรอยปานกลาง' },
  55: { en: 'Dense drizzle', th: 'ฝนปรอยหนาแน่น' },
  61: { en: 'Slight rain', th: 'ฝนตกเล็กน้อย' },
  63: { en: 'Moderate rain', th: 'ฝนตกปานกลาง' },
  65: { en: 'Heavy rain', th: 'ฝนตกหนัก' },
  71: { en: 'Slight snow', th: 'หิมะตกเล็กน้อย' },
  73: { en: 'Moderate snow', th: 'หิมะตกปานกลาง' },
  75: { en: 'Heavy snow', th: 'หิมะตกหนัก' },
  80: { en: 'Slight rain showers', th: 'ฝนฟ้าคะนองเล็กน้อย' },
  81: { en: 'Moderate rain showers', th: 'ฝนฟ้าคะนองปานกลาง' },
  82: { en: 'Violent rain showers', th: 'ฝนตกหนักมาก' },
  95: { en: 'Thunderstorm', th: 'พายุฝนฟ้าคะนอง' },
  96: { en: 'Thunderstorm with slight hail', th: 'พายุฝนฟ้าคะนองและลูกเห็บเล็กน้อย' },
  99: { en: 'Thunderstorm with heavy hail', th: 'พายุฝนฟ้าคะนองและลูกเห็บหนัก' },
};

function describeWeatherCode(code: number | undefined): { en: string; th: string } {
  if (typeof code !== 'number') {
    return { en: 'Unknown conditions', th: 'ไม่ทราบสภาพอากาศ' };
  }
  return WMO_WEATHER_LABELS[code] ?? { en: `Weather code ${code}`, th: `รหัสสภาพอากาศ ${code}` };
}

interface GeoResult {
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

interface OpenMeteoForecastResponse {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    precipitation?: number;
    weather_code?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
  };
}

export const getWeather = tool({
  description:
    'Fetch current weather and a 3-day forecast for a city or location using the free Open-Meteo geocoding and forecast APIs.',
  inputSchema: z.object({
    location: z
      .string()
      .min(1)
      .max(100)
      .describe('City or location name in English or local language (e.g., "Bangkok", "Chiang Mai", "Tokyo")'),
  }),
  execute: async ({ location }) => {
    const query = location.trim();
    try {
      const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
      geoUrl.searchParams.set('name', query);
      geoUrl.searchParams.set('count', '1');
      geoUrl.searchParams.set('language', 'en');
      geoUrl.searchParams.set('format', 'json');

      const geoRes = await fetch(geoUrl.toString(), {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { Accept: 'application/json' },
      });

      if (!geoRes.ok) {
        return {
          ok: false,
          location: query,
          error: `Geocoding service returned HTTP ${geoRes.status}.`,
          suggestion: 'Please try again shortly or provide an English city name.',
        };
      }

      const geoData = (await geoRes.json()) as { results?: GeoResult[] };
      const match = geoData.results?.[0];

      if (!match) {
        return {
          ok: false,
          location: query,
          error: `Could not find coordinates for "${query}".`,
          suggestion: 'Try using a standard English city name (e.g., "Bangkok", "Chiang Mai", "Phuket").',
        };
      }

      const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
      forecastUrl.searchParams.set('latitude', String(match.latitude));
      forecastUrl.searchParams.set('longitude', String(match.longitude));
      forecastUrl.searchParams.set(
        'current',
        'temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m'
      );
      forecastUrl.searchParams.set(
        'daily',
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
      );
      forecastUrl.searchParams.set('timezone', 'auto');
      forecastUrl.searchParams.set('forecast_days', '3');

      const forecastRes = await fetch(forecastUrl.toString(), {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { Accept: 'application/json' },
      });

      if (!forecastRes.ok) {
        return {
          ok: false,
          location: match.name,
          error: `Weather forecast service returned HTTP ${forecastRes.status}.`,
          suggestion: 'Please try again in a moment.',
        };
      }

      const forecast = (await forecastRes.json()) as OpenMeteoForecastResponse;
      const current = forecast.current;
      const currentCondition = describeWeatherCode(current?.weather_code);

      const dailyDates = forecast.daily?.time ?? [];
      const dailyForecast = dailyDates.map((date, idx) => ({
        date,
        condition: describeWeatherCode(forecast.daily?.weather_code?.[idx]),
        tempMaxC: forecast.daily?.temperature_2m_max?.[idx] ?? null,
        tempMinC: forecast.daily?.temperature_2m_min?.[idx] ?? null,
        precipProbabilityMaxPct: forecast.daily?.precipitation_probability_max?.[idx] ?? null,
      }));

      return {
        ok: true,
        location: {
          name: match.name,
          region: match.admin1 ?? null,
          country: match.country ?? null,
          latitude: match.latitude,
          longitude: match.longitude,
          timezone: forecast.timezone ?? match.timezone ?? 'auto',
        },
        current: {
          observedAt: current?.time ?? null,
          temperatureC: current?.temperature_2m ?? null,
          feelsLikeC: current?.apparent_temperature ?? null,
          humidityPct: current?.relative_humidity_2m ?? null,
          precipitationMm: current?.precipitation ?? null,
          windSpeedKmh: current?.wind_speed_10m ?? null,
          condition: currentCondition,
        },
        dailyForecast,
      };
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      return {
        ok: false,
        location: query,
        error: isTimeout
          ? `Weather request timed out after ${REQUEST_TIMEOUT_MS / 1000} seconds.`
          : 'Weather service is currently unreachable.',
        suggestion: 'Let the user know live weather could not be retrieved right now.',
      };
    }
  },
});

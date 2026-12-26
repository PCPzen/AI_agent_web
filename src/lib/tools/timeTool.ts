import { tool } from 'ai';
import { z } from 'zod';

function formatInTimeZone(date: Date, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'long',
  }).format(date);
}

function getBangkokIso(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}:${map.second}+07:00`;
}

export const getCurrentTime = tool({
  description:
    'Get the current real-time date and time in both Asia/Bangkok (UTC+7) and UTC, including Thai and English formatted strings.',
  inputSchema: z.object({
    timezoneHint: z
      .string()
      .optional()
      .describe('Optional additional IANA timezone (e.g., "Asia/Tokyo", "America/New_York").'),
  }),
  execute: async ({ timezoneHint }) => {
    const now = new Date();
    const result: Record<string, unknown> = {
      ok: true,
      unixMs: now.getTime(),
      bangkok: {
        timeZone: 'Asia/Bangkok',
        iso: getBangkokIso(now),
        formattedEn: formatInTimeZone(now, 'Asia/Bangkok', 'en-GB'),
        formattedTh: formatInTimeZone(now, 'Asia/Bangkok', 'th-TH'),
      },
      utc: {
        timeZone: 'UTC',
        iso: now.toISOString(),
        formattedEn: formatInTimeZone(now, 'UTC', 'en-GB'),
      },
    };

    if (timezoneHint && timezoneHint.trim()) {
      try {
        result.requestedTimeZone = {
          timeZone: timezoneHint.trim(),
          formattedEn: formatInTimeZone(now, timezoneHint.trim(), 'en-GB'),
        };
      } catch {
        result.requestedTimeZoneError = `Unrecognized IANA timezone: "${timezoneHint}"`;
      }
    }

    return result;
  },
});

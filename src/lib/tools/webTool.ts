import { tool } from 'ai';
import { z } from 'zod';

const MAX_CONTENT_CHARS = 12_000;
const FETCH_TIMEOUT_MS = 8_000;

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local / metadata ranges
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // IPv6 unique local / link-local
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    return true;
  }

  return false;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function extractReadableTextFromHtml(html: string): { title: string; text: string } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';

  let cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<!--([\s\S]*?)-->/g, ' ')
    .replace(/<(?:br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|tr|section|article|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  cleaned = decodeHtmlEntities(cleaned)
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, text: cleaned };
}

export const fetchWebPage = tool({
  description:
    'Fetch and extract readable text content from a public http/https web page URL (articles, docs, news, plain text, or JSON). Blocks local/private network addresses for security.',
  inputSchema: z.object({
    url: z.string().url().describe('The public http:// or https:// URL to fetch and read.'),
  }),
  execute: async ({ url }) => {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return { error: 'Invalid URL format.' };
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { error: 'Only http:// and https:// URLs are allowed.' };
    }

    if (isBlockedHostname(parsed.hostname)) {
      return { error: 'Access to local or private network addresses is blocked for security.' };
    }

    try {
      const res = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          'User-Agent': 'AIResearchAgent/2.0 (+https://localhost)',
          Accept: 'text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.5',
        },
      });

      if (!res.ok) {
        return {
          url: parsed.toString(),
          error: `HTTP ${res.status} ${res.statusText || 'Error'}`,
        };
      }

      // Check final URL after redirects against SSRF as well
      if (res.url) {
        try {
          const finalParsed = new URL(res.url);
          if (isBlockedHostname(finalParsed.hostname)) {
            return { error: 'Redirect to a local or private network address was blocked.' };
          }
        } catch {
          // Ignore invalid redirect URL
        }
      }

      const contentType = (res.headers.get('content-type') || 'text/plain').toLowerCase();
      const isReadable =
        contentType.includes('text/') ||
        contentType.includes('application/json') ||
        contentType.includes('application/xml') ||
        contentType.includes('application/xhtml');

      if (!isReadable) {
        return {
          url: res.url || parsed.toString(),
          contentType,
          error: `Unsupported content type "${contentType}" (only HTML, text, JSON, or XML pages can be read).`,
        };
      }

      const rawText = await res.text();
      let title = '';
      let content = rawText;

      if (contentType.includes('text/html') || contentType.includes('xhtml')) {
        const extracted = extractReadableTextFromHtml(rawText);
        title = extracted.title;
        content = extracted.text;
      } else {
        content = rawText.trim();
      }

      const truncated = content.length > MAX_CONTENT_CHARS;
      const finalContent = truncated
        ? `${content.slice(0, MAX_CONTENT_CHARS)}\n\n[Content truncated at ${MAX_CONTENT_CHARS} characters]`
        : content;

      return {
        url: res.url || parsed.toString(),
        title: title || parsed.hostname,
        contentType,
        characterCount: content.length,
        truncated,
        content: finalContent || '(Page returned empty readable text)',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown network error';
      return {
        url: parsed.toString(),
        error: msg.includes('Timeout') || msg.includes('aborted')
          ? 'Request timed out after 8 seconds.'
          : `Failed to fetch URL: ${msg}`,
      };
    }
  },
});

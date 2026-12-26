import { tool } from 'ai';
import { z } from 'zod';

const ENGLISH_VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

export function inspectTextMetrics(
  text: string,
  options?: { targetSubstring?: string; includeLetterFrequency?: boolean }
) {
  let englishLetters = 0;
  let englishVowels = 0;
  let englishConsonants = 0;
  let thaiCharacters = 0;
  let digits = 0;
  const freq: Record<string, number> = {};

  for (const ch of text) {
    const lower = ch.toLowerCase();
    if (lower >= 'a' && lower <= 'z') {
      englishLetters += 1;
      if (ENGLISH_VOWELS.has(lower)) {
        englishVowels += 1;
      } else {
        englishConsonants += 1;
      }
      if (options?.includeLetterFrequency) {
        freq[lower] = (freq[lower] ?? 0) + 1;
      }
    } else if (ch >= '\u0E00' && ch <= '\u0E7F') {
      thaiCharacters += 1;
    } else if (ch >= '0' && ch <= '9') {
      digits += 1;
    }
  }

  const totalCharacters = Array.from(text).length;
  const charactersWithoutSpaces = Array.from(text.replace(/\s+/g, '')).length;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const lines = text.length === 0 ? 0 : text.split(/\r?\n/).length;

  let targetSubstringResult:
    | { query: string; exactMatches: number; caseInsensitiveMatches: number }
    | undefined;

  if (options?.targetSubstring && options.targetSubstring.length > 0) {
    const q = options.targetSubstring;
    let exactMatches = 0;
    let pos = 0;
    while ((pos = text.indexOf(q, pos)) !== -1) {
      exactMatches += 1;
      pos += q.length;
    }

    const lowerText = text.toLowerCase();
    const lowerQ = q.toLowerCase();
    let caseInsensitiveMatches = 0;
    pos = 0;
    while ((pos = lowerText.indexOf(lowerQ, pos)) !== -1) {
      caseInsensitiveMatches += 1;
      pos += lowerQ.length;
    }

    targetSubstringResult = {
      query: q,
      exactMatches,
      caseInsensitiveMatches,
    };
  }

  return {
    totalCharacters,
    charactersWithoutSpaces,
    englishLetters,
    englishVowels,
    englishConsonants,
    thaiCharacters,
    digits,
    words,
    lines,
    ...(targetSubstringResult ? { targetSubstring: targetSubstringResult } : {}),
    ...(options?.includeLetterFrequency
      ? {
          letterFrequency: Object.fromEntries(
            Object.entries(freq).sort(([a], [b]) => a.localeCompare(b))
          ),
        }
      : {}),
  };
}

export const analyzeText = tool({
  description:
    'Accurately count characters, English letters, English vowels (a, e, i, o, u), English consonants, Thai characters, digits, words, lines, and optional substring/letter frequencies. ALWAYS use this tool instead of counting letters mentally.',
  inputSchema: z.object({
    text: z.string().min(1).describe('The exact text or sentence to inspect and count.'),
    targetSubstring: z
      .string()
      .optional()
      .describe('Optional specific character or substring to count occurrences of.'),
    includeLetterFrequency: z
      .boolean()
      .optional()
      .describe('If true, returns a sorted frequency map of every English letter a-z.'),
  }),
  execute: async ({ text, targetSubstring, includeLetterFrequency }) => {
    return inspectTextMetrics(text, { targetSubstring, includeLetterFrequency });
  },
});

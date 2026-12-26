import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { tool } from 'ai';
import { z } from 'zod';

export interface StoredNote {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  createdAt: string;
}

const NOTES_FILE_PATH = path.join(process.cwd(), 'src', 'data', 'notes.json');

async function readNotesSafe(): Promise<StoredNote[]> {
  try {
    const raw = await fs.readFile(NOTES_FILE_PATH, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is StoredNote =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as StoredNote).id === 'string' &&
        typeof (item as StoredNote).title === 'string' &&
        typeof (item as StoredNote).content === 'string'
    );
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return [];
    }
    return [];
  }
}

async function writeNotesSafe(notes: StoredNote[]): Promise<void> {
  await fs.mkdir(path.dirname(NOTES_FILE_PATH), { recursive: true });
  const tempPath = `${NOTES_FILE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(notes, null, 2)}\n`, 'utf8');
  await fs.rename(tempPath, NOTES_FILE_PATH);
}

export const saveNote = tool({
  description:
    'Save a persistent note with a title, content, optional category, and optional tags into the local notes store.',
  inputSchema: z.object({
    title: z.string().min(1).max(120).describe('Short descriptive title of the note'),
    content: z.string().min(1).max(4000).describe('Body content of the note'),
    category: z
      .string()
      .max(60)
      .optional()
      .describe('Optional category such as "work", "research", "personal", "finance"'),
    tags: z
      .array(z.string().min(1).max(40))
      .max(10)
      .optional()
      .describe('Optional list of tags for easier filtering'),
  }),
  execute: async ({ title, content, category, tags }) => {
    try {
      const notes = await readNotesSafe();
      const normalizedTags = Array.from(
        new Set((tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean))
      );
      const note: StoredNote = {
        id: `note_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        title: title.trim(),
        content: content.trim(),
        category: category?.trim() || 'general',
        tags: normalizedTags,
        createdAt: new Date().toISOString(),
      };

      notes.push(note);
      await writeNotesSafe(notes);

      return {
        ok: true,
        saved: note,
        totalNotes: notes.length,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save note.',
      };
    }
  },
});

export const listNotes = tool({
  description:
    'List saved notes from the local notes store, with optional filtering by category, tag, or search keyword.',
  inputSchema: z.object({
    category: z.string().optional().describe('Filter by exact category (case-insensitive)'),
    tag: z.string().optional().describe('Filter by tag (case-insensitive)'),
    query: z
      .string()
      .optional()
      .describe('Case-insensitive substring search across title, content, and tags'),
    limit: z
      .number()
      .int()
      .min(1)
      .max(50)
      .optional()
      .describe('Maximum number of most-recent notes to return (default 20)'),
  }),
  execute: async ({ category, tag, query, limit = 20 }) => {
    try {
      const allNotes = await readNotesSafe();
      let filtered = [...allNotes].reverse();

      if (category?.trim()) {
        const cat = category.trim().toLowerCase();
        filtered = filtered.filter((n) => (n.category || '').toLowerCase() === cat);
      }

      if (tag?.trim()) {
        const targetTag = tag.trim().toLowerCase();
        filtered = filtered.filter((n) =>
          (n.tags ?? []).some((t) => t.toLowerCase() === targetTag)
        );
      }

      if (query?.trim()) {
        const q = query.trim().toLowerCase();
        filtered = filtered.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.content.toLowerCase().includes(q) ||
            (n.tags ?? []).some((t) => t.toLowerCase().includes(q))
        );
      }

      const notes = filtered.slice(0, limit);
      return {
        ok: true,
        count: notes.length,
        totalStored: allNotes.length,
        notes,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to list notes.',
      };
    }
  },
});

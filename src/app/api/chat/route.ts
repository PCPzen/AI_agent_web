import { convertToModelMessages, createUIMessageStream, createUIMessageStreamResponse, stepCountIs, streamText, type ModelMessage, type UIMessage } from 'ai';
import { getDebateModels, getModel } from '@/lib/model';
import { MODE_CONFIG, resolveAgentMode, type AgentMode } from '@/lib/prompts/modes';
import { buildSystemPrompt } from '@/lib/prompts/systemPrompt';
import { ADVOCATE_SYSTEM_PROMPT, CRITIC_SYSTEM_PROMPT, JUDGE_SYSTEM_PROMPT } from '@/lib/prompts/debatePrompts';
import { agentTools } from '@/lib/tools';

export const maxDuration = 60;

type RawMessage = {
  id?: string;
  role?: string;
  parts?: Array<Record<string, unknown>>;
  content?: unknown;
};

function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/AQ\.[A-Za-z0-9._-]+/g, '[REDACTED_KEY]')
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/GOOGLE_GENERATIVE_AI_API_KEY\s*=\s*\S+/gi, 'GOOGLE_GENERATIVE_AI_API_KEY=[REDACTED]')
    .slice(0, 300);
}

function jsonError(status: number, code: string, message: string): Response {
  return Response.json(
    {
      error: {
        code,
        message: sanitizeErrorMessage(message),
      },
    },
    { status }
  );
}

function inferMediaTypeFromDataUrl(url: string): string {
  const match = /^data:([^;,]+);/i.exec(url);
  return match?.[1] || 'image/jpeg';
}

function normalizePart(part: Record<string, unknown>): Record<string, unknown> | null {
  const type = part.type;
  if (type === 'text' && typeof part.text === 'string') {
    return { type: 'text', text: part.text };
  }

  if (type === 'file' && typeof part.url === 'string') {
    const mediaType =
      typeof part.mediaType === 'string' && part.mediaType.trim()
        ? part.mediaType
        : inferMediaTypeFromDataUrl(part.url);
    return {
      type: 'file',
      url: part.url,
      mediaType,
      ...(typeof part.filename === 'string' ? { filename: part.filename } : {}),
    };
  }

  // Graceful fallback for lightweight/legacy image parts (e.g. { type: 'image', image: 'data:image/...' })
  if (type === 'image') {
    const rawUrl =
      typeof part.url === 'string'
        ? part.url
        : typeof part.image === 'string'
          ? part.image
          : null;
    if (rawUrl) {
      const mediaType =
        typeof part.mediaType === 'string' && part.mediaType.trim()
          ? part.mediaType
          : typeof part.mimeType === 'string' && part.mimeType.trim()
            ? part.mimeType
            : inferMediaTypeFromDataUrl(rawUrl);
      return {
        type: 'file',
        url: rawUrl,
        mediaType,
      };
    }
  }

  // Preserve valid tool / reasoning / step parts from AI SDK UIMessage history
  if (typeof type === 'string') {
    return part;
  }

  return null;
}

function normalizeMessages(rawMessages: unknown[]): UIMessage[] {
  const normalized: UIMessage[] = [];

  for (let i = 0; i < rawMessages.length; i++) {
    const item = rawMessages[i];
    if (!item || typeof item !== 'object') continue;
    const msg = item as RawMessage;

    if (msg.role !== 'user' && msg.role !== 'assistant' && msg.role !== 'system') {
      continue;
    }

    const id = typeof msg.id === 'string' && msg.id.trim() ? msg.id : `msg_${i}`;

    if (Array.isArray(msg.parts)) {
      const parts = msg.parts
        .map((p) => (p && typeof p === 'object' ? normalizePart(p) : null))
        .filter((p): p is Record<string, unknown> => p !== null);

      if (parts.length > 0) {
        normalized.push({
          id,
          role: msg.role,
          parts,
        } as unknown as UIMessage);
      }
      continue;
    }

    // Fallback for simple { role, content } payloads
    if (typeof msg.content === 'string' && msg.content.trim()) {
      normalized.push({
        id,
        role: msg.role,
        parts: [{ type: 'text', text: msg.content }],
      } as unknown as UIMessage);
    } else if (Array.isArray(msg.content)) {
      const parts = msg.content
        .map((p) =>
          typeof p === 'string'
            ? { type: 'text', text: p }
            : p && typeof p === 'object'
              ? normalizePart(p as Record<string, unknown>)
              : null
        )
        .filter((p): p is Record<string, unknown> => p !== null);

      if (parts.length > 0) {
        normalized.push({
          id,
          role: msg.role,
          parts,
        } as unknown as UIMessage);
      }
    }
  }

  return normalized;
}

function isImageFilePart(part: unknown): boolean {
  if (!part || typeof part !== 'object') return false;
  const p = part as { type?: unknown; mediaType?: unknown; url?: unknown };
  if (p.type !== 'file') return false;
  if (typeof p.mediaType === 'string' && p.mediaType.startsWith('image/')) return true;
  if (typeof p.url === 'string' && p.url.startsWith('data:image/')) return true;
  return false;
}

function isHeavyAttachmentPart(part: unknown): boolean {
  if (isImageFilePart(part)) return true;
  if (!part || typeof part !== 'object') return false;
  const p = part as { type?: unknown; mediaType?: unknown; url?: unknown };
  if (p.type !== 'file') return false;
  if (typeof p.mediaType === 'string' && p.mediaType === 'application/pdf') return true;
  if (typeof p.url === 'string' && p.url.startsWith('data:application/pdf')) return true;
  return false;
}

function applySlidingWindowAndTrimImages(
  messages: UIMessage[],
  mode: AgentMode
): { trimmedMessages: UIMessage[]; hasImages: boolean } {
  const { maxHistoryMessages, maxImageTurnsToKeep } = MODE_CONFIG[mode];

  // Keep most recent window of messages
  const windowed =
    messages.length > maxHistoryMessages
      ? messages.slice(messages.length - maxHistoryMessages)
      : [...messages];

  // Find message indices that contain image file parts
  const imageTurnIndices: number[] = [];
  windowed.forEach((msg, idx) => {
    if (Array.isArray(msg.parts) && msg.parts.some((p) => isHeavyAttachmentPart(p))) {
      imageTurnIndices.push(idx);
    }
  });

  const keepSet = new Set(imageTurnIndices.slice(-maxImageTurnsToKeep));
  let hasImages = false;

  const trimmedMessages = windowed.map((msg, idx) => {
    if (!Array.isArray(msg.parts)) return msg;

    const containsHeavy = msg.parts.some((p) => isHeavyAttachmentPart(p));
    if (!containsHeavy) return msg;

    if (keepSet.has(idx)) {
      if (msg.parts.some((p) => isImageFilePart(p))) {
        hasImages = true;
      }
      return msg;
    }

    // Strip old raw base64 images/PDFs from older turns to save context tokens
    const strippedParts = msg.parts.map((part) => {
      if (isHeavyAttachmentPart(part)) {
        return {
          type: 'text',
          text: '[Earlier file attachment omitted to save context]',
        };
      }
      return part;
    });

    return {
      ...msg,
      parts: strippedParts,
    } as unknown as UIMessage;
  });

  return { trimmedMessages, hasImages };
}


async function runDebateStream(modelMessages: ModelMessage[]): Promise<Response> {
  const { advocate, critic, judge } = getDebateModels();
  const textPartId = 'debate-text-0';

  const stream = createUIMessageStream({
    onError: (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      return sanitizeErrorMessage(msg || 'Debate orchestration error.');
    },
    execute: async ({ writer }) => {
      let totalInput = 0;
      let totalOutput = 0;

      writer.write({ type: 'text-start', id: textPartId });

      // Agent 1: Advocate
      writer.write({ type: 'text-delta', id: textPartId, delta: '<<<AGENT:advocate>>>\n' });
      const advocateResult = streamText({
        model: advocate,
        system: ADVOCATE_SYSTEM_PROMPT,
        messages: modelMessages,
        temperature: 0.45,
      });
      let advocateText = '';
      for await (const chunk of advocateResult.textStream) {
        advocateText += chunk;
        writer.write({ type: 'text-delta', id: textPartId, delta: chunk });
      }
      const u1 = await advocateResult.usage;
      totalInput += u1?.inputTokens ?? 0;
      totalOutput += u1?.outputTokens ?? 0;

      // Agent 2: Devil's Advocate (sees user question + Advocate's arguments)
      writer.write({ type: 'text-delta', id: textPartId, delta: '\n\n<<<AGENT:critic>>>\n' });
      const criticMessages: ModelMessage[] = [
        ...modelMessages,
        {
          role: 'assistant',
          content: `[Advocate's Arguments]\n${advocateText}`,
        },
        {
          role: 'user',
          content:
            'Now respond as the Devil\'s Advocate. Directly challenge the Advocate\'s points, uncover blind spots, risks, and counter-arguments.',
        },
      ];
      const criticResult = streamText({
        model: critic,
        system: CRITIC_SYSTEM_PROMPT,
        messages: criticMessages,
        temperature: 0.45,
      });
      let criticText = '';
      for await (const chunk of criticResult.textStream) {
        criticText += chunk;
        writer.write({ type: 'text-delta', id: textPartId, delta: chunk });
      }
      const u2 = await criticResult.usage;
      totalInput += u2?.inputTokens ?? 0;
      totalOutput += u2?.outputTokens ?? 0;

      // Agent 3: Judge (sees user question + both sides, synthesizes + Mermaid decision diagram)
      writer.write({ type: 'text-delta', id: textPartId, delta: '\n\n<<<AGENT:judge>>>\n' });
      const judgeMessages: ModelMessage[] = [
        ...modelMessages,
        {
          role: 'assistant',
          content: `[Advocate's Arguments]\n${advocateText}\n\n[Devil's Advocate's Critique]\n${criticText}`,
        },
        {
          role: 'user',
          content:
            'Now synthesize both sides as the impartial Judge, give a clear verdict, actionable steps, and end with a clean Mermaid flowchart decision diagram.',
        },
      ];
      const judgeResult = streamText({
        model: judge,
        system: JUDGE_SYSTEM_PROMPT,
        messages: judgeMessages,
        temperature: 0.25,
      });
      for await (const chunk of judgeResult.textStream) {
        writer.write({ type: 'text-delta', id: textPartId, delta: chunk });
      }
      const u3 = await judgeResult.usage;
      totalInput += u3?.inputTokens ?? 0;
      totalOutput += u3?.outputTokens ?? 0;

      writer.write({ type: 'text-end', id: textPartId });
      writer.write({
        type: 'message-metadata',
        messageMetadata: {
          mode: 'debate',
          usage: {
            inputTokens: totalInput,
            outputTokens: totalOutput,
            totalTokens: totalInput + totalOutput,
          },
        },
      });
    },
  });

  return createUIMessageStreamResponse({
    stream,
    headers: {
      'X-Agent-Mode': 'debate',
    },
  });
}

export async function POST(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }

  if (!body || typeof body !== 'object') {
    return jsonError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }

  const payload = body as { messages?: unknown; mode?: unknown };
  if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
    return jsonError(
      400,
      'INVALID_MESSAGES',
      'Field "messages" must be a non-empty array of chat messages.'
    );
  }

  const mode = resolveAgentMode(payload.mode);
  const normalizedMessages = normalizeMessages(payload.messages);

  if (normalizedMessages.length === 0) {
    return jsonError(
      400,
      'NO_VALID_MESSAGES',
      'No valid user or assistant messages were found in the request.'
    );
  }

  const { trimmedMessages, hasImages } = applySlidingWindowAndTrimImages(
    normalizedMessages,
    mode
  );

  try {
    const modelMessages = await convertToModelMessages(trimmedMessages);

    if (mode === 'debate') {
      return await runDebateStream(modelMessages);
    }

    const model = getModel(mode);
    const system = buildSystemPrompt({ mode, hasImages });

    const result = streamText({
      model,
      system,
      messages: modelMessages,
      tools: agentTools,
      stopWhen: stepCountIs(5),
      temperature: MODE_CONFIG[mode].temperature,
    });

    return result.toUIMessageStreamResponse({
      headers: {
        'X-Agent-Mode': mode,
      },
      onError: (err) => {
        const msg = err instanceof Error ? err.message : String(err);
        return sanitizeErrorMessage(msg || 'Model stream error.');
      },
      messageMetadata: ({ part }) => {
        if (part.type === 'finish') {
          const usage = part.totalUsage;
          return {
            mode,
            usage: {
              inputTokens: usage?.inputTokens ?? 0,
              outputTokens: usage?.outputTokens ?? 0,
              totalTokens:
                usage?.totalTokens ??
                (usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0),
            },
          };
        }
        return undefined;
      },
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Unexpected server error.';
    const isConfigError = rawMsg.includes('GOOGLE_GENERATIVE_AI_API_KEY');
    return jsonError(
      isConfigError ? 500 : 502,
      isConfigError ? 'SERVER_CONFIG_ERROR' : 'MODEL_STREAM_ERROR',
      isConfigError
        ? 'Server AI provider configuration is missing.'
        : `Failed to generate response: ${rawMsg}`
    );
  }
}

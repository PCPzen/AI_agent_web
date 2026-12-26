import { createGoogleGenerativeAI } from '@ai-sdk/google';

export type ModelMode = 'fast' | 'deep' | 'debate';

export interface ModelMetadata {
  id: string;
  label: string;
  description: string;
  provider: 'google-generative-ai';
}

export const MODEL_INFO: Record<ModelMode, ModelMetadata> = {
  fast: {
    id: 'gemini-3.5-flash-lite',
    label: 'Fast (Gemini 3.5 Flash-Lite)',
    description: 'Low-latency assistant for quick answers, summaries, and tool calls.',
    provider: 'google-generative-ai',
  },
  deep: {
    id: 'gemini-3-flash-preview',
    label: 'Deep Reasoning (Gemini 3 Flash)',
    description: 'Advanced reasoning, multimodal image analysis, and multi-step tool use.',
    provider: 'google-generative-ai',
  },
  debate: {
    id: 'gemini-3-flash-preview',
    label: 'Multi-Agent Debate (3 Agents)',
    description: 'Advocate vs Devil\'s Advocate + Judge synthesis with live Mermaid decision diagram.',
    provider: 'google-generative-ai',
  },
};

function getGoogleProvider() {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) {
    throw new Error('Missing GOOGLE_GENERATIVE_AI_API_KEY environment variable.');
  }
  return createGoogleGenerativeAI({ apiKey });
}

export function getModel(mode: ModelMode = 'fast') {
  const resolvedMode: ModelMode =
    mode === 'deep' || mode === 'debate' ? mode : 'fast';
  const google = getGoogleProvider();
  return google(MODEL_INFO[resolvedMode].id);
}

export function getDebateModels() {
  const google = getGoogleProvider();
  return {
    advocate: google(MODEL_INFO.fast.id),
    critic: google(MODEL_INFO.fast.id),
    judge: google(MODEL_INFO.deep.id),
  };
}

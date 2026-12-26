import type { ModelMode } from '@/lib/model';

export type AgentMode = ModelMode;

export interface ModeConfig {
  id: AgentMode;
  label: string;
  temperature: number;
  maxHistoryMessages: number;
  maxImageTurnsToKeep: number;
  reasoningDirective: string;
}

export const MODE_CONFIG: Record<AgentMode, ModeConfig> = {
  fast: {
    id: 'fast',
    label: 'Fast',
    temperature: 0.3,
    maxHistoryMessages: 16,
    maxImageTurnsToKeep: 2,
    reasoningDirective: [
      'Operating in FAST mode:',
      '- Prioritize clarity, speed, and directness.',
      '- Give the answer up front, followed by brief supporting points only when helpful.',
      '- Invoke tools immediately when live data, exact math, or note storage is needed; avoid unnecessary extra steps.',
    ].join('\n'),
  },
  deep: {
    id: 'deep',
    label: 'Deep Reasoning',
    temperature: 0.2,
    maxHistoryMessages: 24,
    maxImageTurnsToKeep: 3,
    reasoningDirective: [
      'Operating in DEEP REASONING mode:',
      '- Decompose complex, ambiguous, or multi-constraint problems systematically before concluding.',
      '- Surface hidden assumptions, trade-offs, edge cases, and second-order effects.',
      '- Cross-check calculations, dates, and logic using available tools whenever precision matters.',
      '- Present a structured, well-reasoned response with a clear conclusion or actionable recommendation.',
    ].join('\n'),
  },
  debate: {
    id: 'debate',
    label: 'Multi-Agent Debate',
    temperature: 0.4,
    maxHistoryMessages: 12,
    maxImageTurnsToKeep: 2,
    reasoningDirective: [
      'Operating in MULTI-AGENT DEBATE mode:',
      '- Orchestrate 3 distinct personas (Advocate, Devil\'s Advocate, Judge) to examine the topic from opposing sides before synthesizing a verdict and visual decision diagram.',
    ].join('\n'),
  },
};

export function resolveAgentMode(input: unknown): AgentMode {
  if (input === 'deep') return 'deep';
  if (input === 'debate') return 'debate';
  return 'fast';
}

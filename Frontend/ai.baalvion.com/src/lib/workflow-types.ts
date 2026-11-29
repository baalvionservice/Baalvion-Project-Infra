export type StepType = 'generate' | 'text' | 'approval' | 'save_to_library' | 'create_post' | 'queue_post';
export interface StepConfig {
  model?: string; task?: string; mode?: string; prompt?: string; media?: Record<string, string> | string[]; params?: Record<string, unknown>;
  template?: string; message?: string; from?: string; title?: string; body?: string; platforms?: string[]; hashtags?: string[]; brandId?: string; post?: string; queueId?: string;
}
export interface Step { key: string; type: StepType; name: string; config: StepConfig }
export interface Input { key: string; label: string; type: 'text' | 'image' | 'video' | 'audio' }
export interface Definition { inputs: Input[]; steps: Step[] }
export interface Workflow { id: string; name: string; description: string | null; definition: Definition; revision: number; updatedAt: string; runs?: number }
export interface Template { id: string; name: string; audience: 'creator' | 'business'; description: string; definition: Definition }
export interface Estimate { steps: { key: string; name: string; minCredits: number | null; maxCredits: number | null; ready: boolean }[]; minCredits: number; maxCredits: number; complete: boolean; canRun: boolean; note: string }
export type RunStatus = 'running' | 'waiting_approval' | 'succeeded' | 'failed' | 'canceled';
export interface RunSummary { id: string; workflowId: string | null; name: string; status: RunStatus; createdAt: string; finishedAt: string | null; spentCredits: number; maxCredits: number | null }
export interface Run extends RunSummary {
  steps: {
    position: number; key: string; type: StepType; name: string; status: 'pending' | 'running' | 'waiting' | 'succeeded' | 'failed'; attempt: number; jobId: string | null;
    message?: string; text: string | null; postId: string | null; previews: { id: string; kind: string; url?: string; text: string | null }[]; error: { code: string; message: string } | null;
  }[];
}

export const STEP_LABEL: Record<StepType, string> = {
  generate: 'Generate with AI', text: 'Write text', approval: 'Wait for approval', save_to_library: 'Save to library', create_post: 'Draft a post', queue_post: 'Put post in a queue',
};
export const RUN_LABEL: Record<RunStatus, string> = { running: 'Running', waiting_approval: 'Needs your approval', succeeded: 'Finished', failed: 'Stopped', canceled: 'Cancelled' };
export const RUN_TONE = { running: 'iris', waiting_approval: 'warn', succeeded: 'ok', failed: 'danger', canceled: 'neutral' } as const;

// Mirrors workflows/definition.js: what a later step may take from each input and step.
export function available(def: Definition, upTo: number, models: { id: string; family: string; task: string }[]) {
  const out: { ref: string; label: string; kind: 'text' | 'media' | 'post' }[] = def.inputs.map((i) => ({ ref: `input.${i.key}`, label: `Input: ${i.label || i.key}`, kind: i.type === 'text' ? 'text' : 'media' }));
  def.steps.slice(0, upTo).forEach((s, n) => {
    const task = s.config.model === 'auto' ? s.config.task : models.find((m) => m.id === s.config.model || m.family === s.config.model)?.task;
    const kind = s.type === 'generate' ? (task === 'transcribe' ? 'text' : 'media') : s.type === 'text' ? 'text' : s.type === 'save_to_library' ? 'media' : s.type === 'create_post' ? 'post' : null;
    if (kind) out.push({ ref: `steps.${s.key}`, label: `Step ${n + 1}: ${s.name || STEP_LABEL[s.type]}`, kind });
  });
  return out;
}

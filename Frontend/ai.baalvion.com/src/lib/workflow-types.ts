export type StepType = 'generate' | 'write' | 'text' | 'approval' | 'save_to_library' | 'video_clips' | 'extract_audio' | 'create_post' | 'queue_post' | 'publish_post';
export interface StepConfig {
  model?: string; task?: string; mode?: string; prompt?: string; media?: Record<string, string> | string[]; params?: Record<string, unknown>;
  template?: string; message?: string; from?: string; title?: string; body?: string; platforms?: string[]; hashtags?: string[]; brandId?: string; post?: string; queueId?: string;
  action?: string; input?: string; language?: string; platform?: string; count?: number; seconds?: number; aspect?: string; delayMinutes?: number; accounts?: string[];
}
export interface Condition { ref: string; op: 'contains' | 'not_contains' | 'equals' | 'empty' | 'not_empty'; value?: string }
export interface Step { key: string; type: StepType; name: string; config: StepConfig; when?: Condition | null }
export interface Input { key: string; label: string; type: 'text' | 'image' | 'video' | 'audio' }
export interface Definition { inputs: Input[]; steps: Step[] }
export interface Workflow { id: string; name: string; description: string | null; definition: Definition; revision: number; updatedAt: string; runs?: number }
export interface Template { id: string; name: string; audience: 'creator' | 'business'; description: string; definition: Definition }
export interface Estimate { steps: { key: string; name: string; minCredits: number | null; maxCredits: number | null; ready: boolean }[]; minCredits: number; maxCredits: number; complete: boolean; canRun: boolean; note: string }
export type RunStatus = 'running' | 'waiting_approval' | 'succeeded' | 'failed' | 'canceled';
export interface RunSummary { id: string; workflowId: string | null; name: string; status: RunStatus; createdAt: string; finishedAt: string | null; spentCredits: number; maxCredits: number | null }
export interface Run extends RunSummary {
  steps: {
    position: number; key: string; type: StepType; name: string; status: 'pending' | 'running' | 'waiting' | 'succeeded' | 'failed' | 'skipped'; attempt: number; jobId: string | null;
    message?: string; text: string | null; postId: string | null; previews: { id: string; kind: string; url?: string; text: string | null }[]; error: { code: string; message: string } | null;
  }[];
}

export const STEP_LABEL: Record<StepType, string> = {
  generate: 'Generate with AI', write: 'Write with AI', text: 'Fixed text', approval: 'Wait for approval', save_to_library: 'Save to library', video_clips: 'Cut video clips', extract_audio: 'Take the sound from a video', create_post: 'Draft a post', queue_post: 'Put post in a queue', publish_post: 'Schedule the post',
};
export const RUN_LABEL: Record<RunStatus, string> = { running: 'Running', waiting_approval: 'Needs your approval', succeeded: 'Finished', failed: 'Stopped', canceled: 'Cancelled' };
export const RUN_TONE = { running: 'iris', waiting_approval: 'warn', succeeded: 'ok', failed: 'danger', canceled: 'neutral' } as const;

// Mirrors workflows/definition.js: what a later step may take from each input and step.
export function available(def: Definition, upTo: number, models: { id: string; family: string; task: string }[]) {
  const out: { ref: string; label: string; kind: 'text' | 'media' | 'post' }[] = def.inputs.map((i) => ({ ref: `input.${i.key}`, label: `Input: ${i.label || i.key}`, kind: i.type === 'text' ? 'text' : 'media' }));
  def.steps.slice(0, upTo).forEach((s, n) => {
    const task = s.config.model === 'auto' ? s.config.task : models.find((m) => m.id === s.config.model || m.family === s.config.model)?.task;
    const kind = s.type === 'generate' ? (task === 'transcribe' ? 'text' : 'media') : s.type === 'text' || s.type === 'write' ? 'text' : s.type === 'save_to_library' || s.type === 'video_clips' || s.type === 'extract_audio' ? 'media' : s.type === 'create_post' ? 'post' : null;
    if (kind) out.push({ ref: `steps.${s.key}`, label: `Step ${n + 1}: ${s.name || STEP_LABEL[s.type]}`, kind });
  });
  return out;
}

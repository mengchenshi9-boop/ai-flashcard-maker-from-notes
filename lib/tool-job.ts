import { track } from "./events";

/** A finished or abandoned tool job, reported once as `tool_job` at the
 *  visitor's first action after the result or the failure (see
 *  .shipsite/plan/owner-accounts.md, Analytics: task/tool_job contract). */

export type ToolJobOutcome = "ok" | "error" | "stopped";
export type ToolJobNext = "play" | "download" | "adjust" | "retry" | "another" | "leave";

export type ToolJobProps = Record<string, string | number | boolean>;

/** In-memory only: a fresh id per attempt, never stored. */
export function newAttemptId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export class ToolJobTracker {
  private attempts = 0;
  private startedAt = 0;
  private pending: ToolJobProps | null = null;

  constructor(private readonly tool: string) {}

  /** Set when the job starts so an abandoned run still reports outcome "stopped". */
  begin(fmt: string, extra?: ToolJobProps): void {
    this.startedAt = Date.now();
    this.pending = { outcome: "stopped", reason: "", ms: 0, lane: "device", fmt, ...extra };
  }

  succeed(attemptId: string, extra?: ToolJobProps): void {
    if (!this.pending) return;
    const ms = Date.now() - this.startedAt;
    this.pending = { ...this.pending, outcome: "ok", reason: "", ms, ...extra };
    track("task_complete", { tool: this.tool, attempt_id: attemptId, ...extra });
  }

  fail(attemptId: string, reason: string): void {
    if (!this.pending) return;
    const ms = Date.now() - this.startedAt;
    this.pending = { ...this.pending, outcome: "error", reason, ms };
    track("task_error", { tool: this.tool, reason, attempt_id: attemptId });
  }

  /** A failure that happened before any attempt began (empty input, an
   *  oversized file refused before transcription): still an honest reason. */
  failBeforeStart(reason: string, fmt: string): void {
    const attemptId = newAttemptId();
    track("task_error", { tool: this.tool, reason, attempt_id: attemptId });
    this.pending = { outcome: "error", reason, ms: 0, lane: "device", fmt };
    this.startedAt = Date.now();
  }

  /** Report once at the visitor's first action after the result or failure. */
  end(next: ToolJobNext): void {
    const job = this.pending;
    if (!job) return;
    this.pending = null;
    track("tool_job", { tool: this.tool, ...job, next });
  }
}

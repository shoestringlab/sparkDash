/**
 * llm-mgr client — what /opt/llm-mgr's llm-mgr@ subsystem is doing on a
 * Spark. Read-only: status, the unit journal, and the per-rank crash logs a
 * cluster launcher leaves behind. Process management (switch/start/stop)
 * deliberately has no path here yet.
 *
 * Sits outside src/api/client.ts with a small local apiFetch copy — same
 * reasoning as llmTokenClient.ts: keep fork-sensitive surfaces out of the
 * shared client so upstream merges stay clean.
 */

import { authHeaders, reportAuthRequired } from "./authToken";

async function apiFetch<T>(path: string, opts?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts?.body) headers["Content-Type"] = "application/json";
  const res = await fetch(path, {
    ...opts,
    headers: { ...headers, ...authHeaders(), ...(opts?.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) {
    if (res.status === 401) reportAuthRequired();
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export interface LlmMgrClusterNode {
  node: string;
  container: string;
  state: string;
  head: boolean;
}

export interface LlmMgrClusterVram {
  node: string;
  vram: Record<string, unknown> | null;
}

/** The `llm-mgr status --json` document (fields the UI renders). */
export interface LlmMgrStatus {
  host: string;
  profile: string | null;
  unit_state: string | null;
  uptime: string | null;
  engine: string | null;
  port: number;
  ready: boolean;
  served_ids: string[] | null;
  crosscheck: string;
  cluster?: LlmMgrClusterNode[] | null;
  cluster_vram?: LlmMgrClusterVram[] | null;
  descriptor: Record<string, unknown>;
  [extra: string]: unknown;
}

export interface LlmMgrStatusResponse {
  ok: boolean;
  present: boolean;
  status?: LlmMgrStatus;
  error?: string;
}

export interface LlmMgrLogResponse {
  ok: boolean;
  present?: boolean;
  text?: string;
  error?: string;
}

export interface LlmMgrCrashLogFile {
  file: string;
  path?: string;
  mtime?: number;
  bytes?: number;
}

export interface LlmMgrCrashLogListResponse {
  ok: boolean;
  files?: LlmMgrCrashLogFile[];
  cliTooOld?: boolean;
  error?: string;
}

export interface LlmMgrCrashLogsResponse {
  ok: boolean;
  present?: boolean;
  profile?: string;
  cliTooOld?: boolean;
  nodes?: Array<{ node: string | null } & LlmMgrCrashLogListResponse>;
  error?: string;
}

export interface LlmMgrCrashLogTailResponse {
  ok: boolean;
  present?: boolean;
  file?: string;
  lines?: string[];
  error?: string;
}

function q(params: Record<string, string | number | undefined>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : "";
}

export function fetchLlmMgrStatus(id: string): Promise<LlmMgrStatusResponse> {
  return apiFetch(`/api/sparks/${id}/llmmgr`);
}

export function fetchLlmMgrLogs(
  id: string,
  opts?: { profile?: string; lines?: number }
): Promise<LlmMgrLogResponse> {
  return apiFetch(
    `/api/sparks/${id}/llmmgr/logs${q({
      profile: opts?.profile,
      lines: opts?.lines,
    })}`
  );
}

export function fetchLlmMgrCrashLogs(
  id: string,
  opts: { profile: string; lines?: number }
): Promise<LlmMgrCrashLogsResponse> {
  return apiFetch(
    `/api/sparks/${id}/llmmgr/crash-logs${q({
      profile: opts.profile,
      lines: opts.lines,
    })}`
  );
}

export function fetchLlmMgrCrashLogTail(
  id: string,
  opts: { profile: string; file: string; node?: string; lines?: number }
): Promise<LlmMgrCrashLogTailResponse> {
  return apiFetch(
    `/api/sparks/${id}/llmmgr/crash-logs/tail${q({
      profile: opts.profile,
      file: opts.file,
      node: opts.node,
      lines: opts.lines,
    })}`
  );
}

// ─── Process management (Tier 2) ──────────────────────────────────────────

export interface LlmMgrProfile {
  profile: string;
  live: boolean;
  engine?: string;
  weights?: string;
  approved_for?: string[];
  port?: number;
  [extra: string]: unknown;
}

export interface LlmMgrProfilesResponse {
  ok: boolean;
  present?: boolean;
  profiles?: LlmMgrProfile[];
  error?: string;
}

export interface LlmMgrActionJob {
  id: string;
  sparkId: string;
  action: "switch" | "start" | "stop";
  profile: string | null;
  startedAt: string;
  state: "running" | "done" | "failed";
  exitCode: number | null;
  error?: string | null;
  output?: string[];
}

export interface LlmMgrActionResponse {
  ok: boolean;
  job: LlmMgrActionJob | null;
  error?: string;
}

export function fetchLlmMgrProfiles(id: string): Promise<LlmMgrProfilesResponse> {
  return apiFetch(`/api/sparks/${id}/llmmgr/profiles`);
}

export function startLlmMgrAction(
  id: string,
  body: { action: "switch" | "start" | "stop"; profile?: string }
): Promise<LlmMgrActionResponse> {
  return apiFetch(`/api/sparks/${id}/llmmgr/action`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchLlmMgrAction(id: string): Promise<LlmMgrActionResponse> {
  return apiFetch(`/api/sparks/${id}/llmmgr/action`);
}

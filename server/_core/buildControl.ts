import { AsyncLocalStorage } from "node:async_hooks";

export class BuildCancelledError extends Error {
  constructor(buildId: number) {
    super(`Build ${buildId} stopped by builder`);
    this.name = "BuildCancelledError";
  }
}

type Control = { paused: boolean; cancelled: boolean };

const controls = new Map<number, Control>();
export const buildScope = new AsyncLocalStorage<number>();

function get(buildId: number): Control {
  let c = controls.get(buildId);
  if (!c) {
    c = { paused: false, cancelled: false };
    controls.set(buildId, c);
  }
  return c;
}

export function isPaused(buildId: number): boolean {
  return controls.get(buildId)?.paused === true;
}

export function isCancelled(buildId: number): boolean {
  return controls.get(buildId)?.cancelled === true;
}

export function controlSnapshot(buildId: number): Control {
  const c = controls.get(buildId);
  return { paused: c?.paused === true, cancelled: c?.cancelled === true };
}

export function pauseBuild(buildId: number) {
  const c = get(buildId);
  if (c.cancelled) return c;
  c.paused = true;
  return c;
}

export function resumeBuild(buildId: number) {
  const c = get(buildId);
  if (c.cancelled) return c;
  c.paused = false;
  return c;
}

export function cancelBuild(buildId: number) {
  const c = get(buildId);
  c.cancelled = true;
  c.paused = false;
  return c;
}

export function clearBuildControl(buildId: number) {
  controls.delete(buildId);
}

export async function respectBuildControl(buildId: number): Promise<void> {
  while (true) {
    const c = get(buildId);
    if (c.cancelled) throw new BuildCancelledError(buildId);
    if (!c.paused) return;
    await new Promise((r) => setTimeout(r, 400));
  }
}

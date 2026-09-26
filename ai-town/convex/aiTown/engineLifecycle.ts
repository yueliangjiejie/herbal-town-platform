import { ConvexError } from 'convex/values';
import { internal } from '../_generated/api';
import { Doc } from '../_generated/dataModel';
import { MutationCtx } from '../_generated/server';
import { ENGINE_ACTION_DURATION } from '../constants';

export const CURRENT_WORLD_RUNTIME_VERSION = 1;

export function worldNeedsRotation(
  worldStatus: Pick<Doc<'worldStatus'>, 'runtimeVersion'>,
) {
  return (worldStatus.runtimeVersion ?? 0) < CURRENT_WORLD_RUNTIME_VERSION;
}

export function engineNeedsRecovery(
  engine: Pick<Doc<'engines'>, 'currentTime' | 'running'>,
  now: number,
) {
  return (
    !engine.running ||
    engine.currentTime === undefined ||
    engine.currentTime < now - ENGINE_ACTION_DURATION * 2
  );
}

export async function ensureWorldEngineRunning(
  ctx: MutationCtx,
  worldStatus: Doc<'worldStatus'>,
  now = Date.now(),
) {
  if (worldStatus.status === 'stoppedByDeveloper') {
    throw new ConvexError('实时小镇正在维护，请稍后再试');
  }
  const engine = await ctx.db.get(worldStatus.engineId);
  if (!engine) {
    throw new Error(`Invalid engine ID: ${worldStatus.engineId}`);
  }
  if (worldStatus.status === 'running' && !engineNeedsRecovery(engine, now)) {
    return false;
  }

  const generationNumber = engine.generationNumber + 1;
  if (worldStatus.status !== 'running') {
    await ctx.db.patch(worldStatus._id, { status: 'running' });
  }
  await ctx.db.patch(engine._id, {
    lastStepTs: engine.currentTime,
    currentTime: now,
    running: true,
    generationNumber,
  });
  await ctx.scheduler.runAfter(0, internal.aiTown.main.runStep, {
    worldId: worldStatus.worldId,
    generationNumber,
    maxDuration: ENGINE_ACTION_DURATION,
  });
  return true;
}

import { ENGINE_ACTION_DURATION } from '../constants';
import {
  CURRENT_WORLD_RUNTIME_VERSION,
  engineNeedsRecovery,
  worldNeedsRotation,
} from './engineLifecycle';

test('keeps a recently advancing engine running', () => {
  expect(engineNeedsRecovery({ running: true, currentTime: 100_000 }, 100_001)).toBe(false);
});

test('recovers stopped and stale engines', () => {
  const now = 100_000;
  expect(engineNeedsRecovery({ running: false, currentTime: now }, now)).toBe(true);
  expect(
    engineNeedsRecovery(
      { running: true, currentTime: now - ENGINE_ACTION_DURATION * 2 - 1 },
      now,
    ),
  ).toBe(true);
  expect(engineNeedsRecovery({ running: true, currentTime: undefined }, now)).toBe(true);
});

test('rotates only worlds created before the current runtime version', () => {
  expect(worldNeedsRotation({ runtimeVersion: undefined })).toBe(true);
  expect(worldNeedsRotation({ runtimeVersion: CURRENT_WORLD_RUNTIME_VERSION - 1 })).toBe(true);
  expect(worldNeedsRotation({ runtimeVersion: CURRENT_WORLD_RUNTIME_VERSION })).toBe(false);
});

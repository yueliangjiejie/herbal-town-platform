import { jest } from '@jest/globals';
import { waitForInput } from './sendInput';
import type { ConvexReactClient } from 'convex/react';
import type { Id } from '../../convex/_generated/dataModel';

test('stalled engine input times out and unsubscribes', async () => {
  jest.useFakeTimers();
  const dispose = jest.fn();
  const client = {watchQuery: () => ({localQueryResult: () => null, onUpdate: () => dispose})} as unknown as ConvexReactClient;
  try {
    const result = expect(waitForInput(client, 'input' as Id<'inputs'>)).rejects.toThrow('仍未确认');
    await jest.advanceTimersByTimeAsync(75_000);
    await result;
    expect(dispose).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

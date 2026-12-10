import {
  funnelSessionId,
  resetFunnelEventsForTests,
  setFunnelEventSink,
  trackResult,
  trackUse,
} from './funnelEvents';

type CapturedEvent = { name: string; props: Record<string, string> };

function captureEvents(): CapturedEvent[] {
  const events: CapturedEvent[] = [];
  setFunnelEventSink((name, props) => events.push({ name, props }));
  return events;
}

beforeEach(() => {
  resetFunnelEventsForTests();
});

describe('funnelEvents', () => {
  it('records use exactly once per session with a non-empty payload', () => {
    const events = captureEvents();
    expect(trackUse({ action: 'open-resident-panel', playerId: 'player-1' })).toBe(true);
    expect(trackUse({ action: 'send-message', conversationId: 'conversation-1' })).toBe(false);
    expect(events.map((event) => event.name)).toEqual(['use']);
    expect(events[0].props.action).toBe('open-resident-panel');
    expect(events[0].props.sessionId).toBe(funnelSessionId());
    expect(events[0].props.playerId).toBe('player-1');
  });

  it('records fun:result for each new visible result without duplicating it', () => {
    const events = captureEvents();
    expect(trackResult({ action: 'npc-reply', conversationId: 'c1', messageId: 'm1' })).toBe(true);
    expect(trackResult({ action: 'npc-reply', conversationId: 'c1', messageId: 'm1' })).toBe(false);
    expect(trackResult({ action: 'knowledge-card', cardId: 'card-1' })).toBe(true);
    expect(events.map((event) => event.name)).toEqual(['fun:result', 'fun:result']);
    expect(events[1].props.cardId).toBe('card-1');
  });

  it('never sends an empty payload', () => {
    const events = captureEvents();
    expect(trackUse({ action: '   ' })).toBe(false);
    expect(trackResult({ action: '' })).toBe(false);
    expect(events).toHaveLength(0);
  });

  it('keeps one anonymous session id for the browser session', () => {
    const first = funnelSessionId();
    expect(first.length).toBeGreaterThan(8);
    expect(funnelSessionId()).toBe(first);
  });
});

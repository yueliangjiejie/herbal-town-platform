import { minimumViewportScale } from './viewportScale';

describe('minimumViewportScale', () => {
  it('contains the complete map in a tall conversation layout', () => {
    expect(minimumViewportScale(768, 772, 1216, 832)).toBeCloseTo(768 / 1216);
  });

  it('uses height when a wide viewport would otherwise crop the map', () => {
    expect(minimumViewportScale(1000, 400, 800, 800)).toBe(0.5);
  });

  it('waits for a measurable viewport', () => {
    expect(minimumViewportScale(0, 400, 800, 800)).toBe(0);
  });
});

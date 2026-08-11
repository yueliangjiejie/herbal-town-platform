import { minimumViewportScale } from './viewportScale';

describe('minimumViewportScale', () => {
  it('covers a tall conversation layout without exposing the stage background', () => {
    expect(minimumViewportScale(768, 772, 1216, 832)).toBeCloseTo(772 / 832);
  });

  it('uses width when the viewport is wider than the map', () => {
    expect(minimumViewportScale(1000, 400, 800, 800)).toBe(1.25);
  });

  it('waits for a measurable viewport', () => {
    expect(minimumViewportScale(0, 400, 800, 800)).toBe(0);
  });
});

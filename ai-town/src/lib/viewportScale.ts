export function minimumViewportScale(
  screenWidth: number,
  screenHeight: number,
  worldWidth: number,
  worldHeight: number,
) {
  if (screenWidth <= 0 || screenHeight <= 0 || worldWidth <= 0 || worldHeight <= 0) {
    return 0;
  }
  return Math.max(screenWidth / worldWidth, screenHeight / worldHeight);
}

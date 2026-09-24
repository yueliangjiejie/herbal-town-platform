export function minimumViewportScale(
  screenWidth: number,
  screenHeight: number,
  worldWidth: number,
  worldHeight: number,
) {
  if (screenWidth <= 0 || screenHeight <= 0 || worldWidth <= 0 || worldHeight <= 0) {
    return 0;
  }
  // contain（取 min）：默认缩放完整显示整张地图。旧逻辑取 max（cover）会在嵌入页的
  // 横向长条视口里裁掉上下，且 clamp 规则在该缩放下没有任何拖拽余量，用户既看不到
  // 全貌也无法平移。放大后由 clampZoom(maxScale) 与 clamp(direction:'all') 接管。
  return Math.min(screenWidth / worldWidth, screenHeight / worldHeight);
}

// Based on https://codepen.io/inlet/pen/yLVmPWv.
// Copyright (c) 2018 Patrick Brouwer, distributed under the MIT license.

import { PixiComponent, useApp } from '@pixi/react';
import { Viewport } from 'pixi-viewport';
import { Application } from 'pixi.js';
import { MutableRefObject, ReactNode } from 'react';
import { minimumViewportScale } from '../lib/viewportScale';

export type ViewportProps = {
  app: Application;
  viewportRef?: MutableRefObject<Viewport | undefined>;

  screenWidth: number;
  screenHeight: number;
  worldWidth: number;
  worldHeight: number;
  children?: ReactNode;
};

function updateBounds(viewport: Viewport, props: ViewportProps) {
  const minScale = minimumViewportScale(
    props.screenWidth,
    props.screenHeight,
    props.worldWidth,
    props.worldHeight,
  );
  if (!minScale) return;

  viewport.resize(props.screenWidth, props.screenHeight, props.worldWidth, props.worldHeight);
  viewport.plugins.remove('clamp-zoom');
  viewport.clampZoom({ minScale, maxScale: 3 });
  if (viewport.scale.x < minScale) {
    viewport.setZoom(minScale, true);
  }
  viewport.clamp({ direction: 'all', underflow: 'center' });
}

// https://davidfig.github.io/pixi-viewport/jsdoc/Viewport.html
export default PixiComponent('Viewport', {
  create(props: ViewportProps) {
    const { app, children, viewportRef, ...viewportProps } = props;
    const viewport = new Viewport({
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
      events: app.renderer.events,
      // 不劫持页面滚轮：地图嵌入首页长页，悬停在地图上时用户仍应能滚动页面；
      // 缩放通过地图角落的 +/−/全貌 按钮与触屏捏合完成。
      passiveWheel: true,
      ...viewportProps,
    });
    if (viewportRef) {
      viewportRef.current = viewport;
    }
    // Activate plugins（拖拽/捏合/惯性；不挂 wheel，滚轮还给页面滚动）
    viewport.drag().pinch({}).decelerate();
    updateBounds(viewport, props);
    return viewport;
  },
  applyProps(viewport, oldProps: any, newProps: any) {
    Object.keys(newProps).forEach((p) => {
      if (p !== 'app' && p !== 'viewportRef' && p !== 'children' && oldProps[p] !== newProps[p]) {
        // @ts-expect-error Ignoring TypeScript here
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
        viewport[p] = newProps[p];
      }
    });
    if (
      oldProps.screenWidth !== newProps.screenWidth ||
      oldProps.screenHeight !== newProps.screenHeight ||
      oldProps.worldWidth !== newProps.worldWidth ||
      oldProps.worldHeight !== newProps.worldHeight
    ) {
      updateBounds(viewport, newProps);
    }
  },
});

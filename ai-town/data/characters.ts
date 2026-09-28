import { data as f1SpritesheetData } from './spritesheets/f1';
import { data as f2SpritesheetData } from './spritesheets/f2';
import { data as f3SpritesheetData } from './spritesheets/f3';
import { data as f4SpritesheetData } from './spritesheets/f4';
import { data as f5SpritesheetData } from './spritesheets/f5';
import { data as f6SpritesheetData } from './spritesheets/f6';
import { data as f7SpritesheetData } from './spritesheets/f7';
import { data as f8SpritesheetData } from './spritesheets/f8';

import { npcAgentPrompts, npcProfiles } from '../convex/npcAgents.generated';

export const Descriptions = [
  { name: npcProfiles['li-shizhen'].name, character: 'f1', identity: npcAgentPrompts['li-shizhen'], plan: '先回应游客，再邀请完成一次角色科普小游戏。' },
  { name: npcProfiles['old-herbalist'].name, character: 'f4', identity: npcAgentPrompts['old-herbalist'], plan: '先回应游客，再邀请完成一次角色科普小游戏。' },
  { name: npcProfiles['seasonal-dietitian'].name, character: 'f6', identity: npcAgentPrompts['seasonal-dietitian'], plan: '先回应游客，再邀请完成一次角色科普小游戏。' },
  { name: npcProfiles['diet-kitchenkeeper'].name, character: 'f3', identity: npcAgentPrompts['diet-kitchenkeeper'], plan: '先回应游客，再邀请完成一次角色科普小游戏。' },
  { name: npcProfiles['clinic-guide'].name, character: 'f7', identity: npcAgentPrompts['clinic-guide'], plan: '先回应游客，再邀请完成一次角色科普小游戏。' },
  { name: npcProfiles['safety-inspector'].name, character: 'f2', identity: npcAgentPrompts['safety-inspector'], plan: '先回应游客，再邀请完成一次角色科普小游戏。' },
];

export const characters = [
  { name: 'f1', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f1SpritesheetData, speed: 0.1 },
  { name: 'f2', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f2SpritesheetData, speed: 0.1 },
  { name: 'f3', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f3SpritesheetData, speed: 0.1 },
  { name: 'f4', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f4SpritesheetData, speed: 0.1 },
  { name: 'f5', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f5SpritesheetData, speed: 0.1 },
  { name: 'f6', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f6SpritesheetData, speed: 0.1 },
  { name: 'f7', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f7SpritesheetData, speed: 0.1 },
  { name: 'f8', textureUrl: '/town/assets/chinese-town-characters.png', spritesheetData: f8SpritesheetData, speed: 0.1 },
];

export const movementSpeed = 0.75;

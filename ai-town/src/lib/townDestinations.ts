export type TownDestination = {
  id: 'herb-garden' | 'food-kitchen' | 'classic-school' | 'clinic' | 'herb-market';
  name: string;
  position: { x: number; y: number };
  aliases: string[];
};

export const TOWN_DESTINATIONS: TownDestination[] = [
  {
    id: 'herb-garden',
    name: '百草园',
    position: { x: 19, y: 6 },
    aliases: ['百草园', '中草药馆', '草药馆'],
  },
  {
    id: 'food-kitchen',
    name: '药膳食坊',
    position: { x: 20, y: 21 },
    aliases: ['药膳食坊', '药膳馆', '食坊'],
  },
  {
    id: 'classic-school',
    name: '本草书院',
    position: { x: 9, y: 6 },
    aliases: ['本草书院', '书院'],
  },
  {
    id: 'clinic',
    name: '经方医馆',
    position: { x: 31, y: 6 },
    aliases: ['经方医馆', '医馆'],
  },
  {
    id: 'herb-market',
    name: '药材集市',
    position: { x: 34, y: 18 },
    aliases: ['药材集市', '药材市场', '集市'],
  },
];

export function mentionedTownDestinations(texts: string[]) {
  const recentText = texts.slice(-12).join('\n');
  return TOWN_DESTINATIONS.filter((destination) =>
    destination.aliases.some((alias) => recentText.includes(alias)),
  );
}

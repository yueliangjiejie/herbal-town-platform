import { mentionedTownDestinations } from './townDestinations';

test('recognizes map destinations mentioned during a conversation', () => {
  expect(
    mentionedTownDestinations(['可以去中草药馆看看，再到经方医馆了解学习流程。']).map(
      (destination) => destination.name,
    ),
  ).toEqual(['百草园', '经方医馆']);
});

test('only inspects recent conversation messages', () => {
  expect(
    mentionedTownDestinations(['本草书院', ...Array.from({ length: 12 }, () => '继续聊聊')]),
  ).toEqual([]);
});

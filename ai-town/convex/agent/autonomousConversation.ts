export type AutonomousMessageType = 'start' | 'continue' | 'leave';

export function shouldUsePaidModel(otherPlayerHuman?: string): boolean {
  return Boolean(otherPlayerHuman);
}

export function autonomousNpcMessage(
  speaker: string,
  listener: string,
  type: AutonomousMessageType,
  seed: string,
): string {
  const messages = {
    start: [
      `${listener}，今日园中草木清润，我们聊聊各自见到的本草故事吧。`,
      `${listener}，我刚巡过小镇，正想与你交换一则节气与饮食的见闻。`,
    ],
    continue: [
      `这倒提醒了我：地方饮食要讲清来源与做法，才能留给后来的人查证。`,
      `有道理。我们把这条见闻记作线索，仍需等运营人员核对信源后再公开。`,
      `我也赞同，谈本草文化可以生动，但不能把饮食故事说成治疗承诺。`,
    ],
    leave: [
      `${listener}，今日先聊到这里，我去下一处地标看看，回头再续。`,
      `${listener}，多谢分享。我先去整理刚才的见闻，稍后再聊。`,
    ],
  } as const;
  const choices = messages[type];
  const index = [...`${speaker}:${listener}:${seed}`].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return choices[index % choices.length];
}

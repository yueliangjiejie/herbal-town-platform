const SESSION_KEY = 'herbal-town-human-session';

export type HumanSession = {
  tokenIdentifier: string;
  name: string;
  character: string;
};

export function characterFromTokenIdentifier(tokenIdentifier: string) {
  let hash = 0;
  for (const character of tokenIdentifier) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `f${(hash % 8) + 1}`;
}

export function getHumanSession(): HumanSession {
  const saved = localStorage.getItem(SESSION_KEY);
  if (saved) {
    try {
      const session = JSON.parse(saved) as HumanSession;
      if (session.tokenIdentifier && session.name) {
        const normalized = {
          ...session,
          character: session.character ?? characterFromTokenIdentifier(session.tokenIdentifier),
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(normalized));
        return normalized;
      }
    } catch {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  // 隐私默认：实时小镇昵称默认匿名（游客XXXX），不自动带出医馆账号的 real_name。
  // 这个名字对其他游客和 NPC 可见，用户可在进入弹窗中主动修改。
  const id = crypto.randomUUID();
  const session = {
    tokenIdentifier: `browser:${id}`,
    name: `游客${id.slice(0, 4).toUpperCase()}`,
    character: characterFromTokenIdentifier(`browser:${id}`),
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function updateHumanSessionName(name: string): HumanSession {
  const session = getHumanSession();
  const updated = { ...session, name: name.trim().slice(0, 32) };
  localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  return updated;
}

export function updateHumanSessionCharacter(character: string): HumanSession {
  const session = getHumanSession();
  const updated = { ...session, character };
  localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  return updated;
}

const SESSION_KEY = 'herbal-town-human-session';

export type HumanSession = {
  tokenIdentifier: string;
  name: string;
};

export function getHumanSession(): HumanSession {
  const saved = localStorage.getItem(SESSION_KEY);
  if (saved) {
    try {
      const session = JSON.parse(saved) as HumanSession;
      if (session.tokenIdentifier && session.name) return session;
    } catch {
      localStorage.removeItem(SESSION_KEY);
    }
  }

  const id = crypto.randomUUID();
  const session = {
    tokenIdentifier: `browser:${id}`,
    name: `游客${id.slice(0, 4).toUpperCase()}`,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

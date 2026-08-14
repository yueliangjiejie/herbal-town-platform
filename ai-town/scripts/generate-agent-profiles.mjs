import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ids = ['li-shizhen', 'old-herbalist', 'seasonal-dietitian', 'diet-kitchenkeeper', 'clinic-guide', 'safety-inspector'];
const profiles = Object.fromEntries(ids.map((id) => [id, readFileSync(resolve(root, 'agents', id, 'agent.md'), 'utf8').trim()]));
writeFileSync(resolve(root, 'convex', 'npcAgents.generated.ts'), `// Generated from agents/*/agent.md. Do not edit directly.\nexport const npcAgentPrompts = ${JSON.stringify(profiles, null, 2)} as const;\n`);

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ids = ['li-shizhen', 'old-herbalist', 'seasonal-dietitian', 'diet-kitchenkeeper', 'clinic-guide', 'safety-inspector'];
const profiles = Object.fromEntries(ids.map((id) => [id, readFileSync(resolve(root, 'agents', id, 'agent.md'), 'utf8').trim()]));
const metadata = Object.fromEntries(Object.entries(profiles).map(([id, text]) => [id, { name: text.split('\n')[0].replace(/^# /, ''), role: text.match(/^- 展示职责：(.*)$/m)[1] }]));
writeFileSync(resolve(root, 'convex', 'npcAgents.generated.ts'), `// Generated from agents/*/agent.md. Do not edit directly.\nexport const npcAgentPrompts = ${JSON.stringify(profiles, null, 2)} as const;\nexport const npcProfiles = ${JSON.stringify(metadata, null, 2)} as const;\n`);

writeFileSync(resolve(root, "../clinic/backend/app/data/npc_profiles.json"), JSON.stringify(profiles, null, 2) + "\n");

writeFileSync(resolve(root, "public/canvas-town/npc-profiles.json"), JSON.stringify(metadata, null, 2) + "\n");

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const sourceKnowledgeDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)), '../ai-town/public/knowledge',
);

export async function staticKnowledgePageIds() {
  return (await readdir(sourceKnowledgeDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

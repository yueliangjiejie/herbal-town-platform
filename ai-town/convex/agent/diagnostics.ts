import { internalAction } from '../_generated/server';

// Legacy Convex diagnostics must not bypass the platform gateway's budget and usage ledger.
// Use the administrator's active diagnostic or the post-deployment npc-readiness job.
export const llmPing = internalAction({
  args: {},
  handler: async () => ({
    ok: false,
    reason: 'use_platform_diagnostic',
    error: '请使用管理员后台的 NPC 诊断或部署后的 npc-readiness 检查。',
  }),
});

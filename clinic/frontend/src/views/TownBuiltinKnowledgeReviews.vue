<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import request from '../utils/request'

const items = ref<any[]>([])
const selected = ref<any>(null)
const evidenceRefs = ref<any[]>([])
const confirmedClaimIds = ref<string[]>([])
const reviewComment = ref('')
const loading = ref(false)
const saving = ref(false)

const cardStatus = (decision: string) => decision === 'approved' ? '已批准' : decision === 'rejected' ? '已驳回' : '待审核'
const statusType = (decision: string) => decision === 'approved' ? 'success' : decision === 'rejected' ? 'danger' : 'warning'
const allClaimsConfirmed = computed(() => Boolean(selected.value)
  && selected.value.card.evidence_refs.every((ref: any) => confirmedClaimIds.value.includes(ref.claim_id)))
const unconfirmedClaimIds = computed(() => evidenceRefs.value
  .filter((ref: any) => !confirmedClaimIds.value.includes(ref.claim_id))
  .map((ref: any) => ref.claim_id))
const evidenceGaps = computed(() => evidenceRefs.value.flatMap((ref: any) => {
  const source = selected.value?.sources[ref.source_id]
  if (!source) return [`${ref.claim_id}：来源 ID 不在来源清单`]
  const gaps: string[] = []
  const location = String(ref.source_location || '').trim()
  if (!location || ['需补', '待核对', '待补', '待复核'].some(marker => location.includes(marker))) gaps.push(`${ref.claim_id}：需补齐来源具体位置`)
  const url = String(ref.source_url || '').trim()
  if (source.source_url) {
    try {
      const submitted = new URL(url)
      if (submitted.protocol !== 'https:' || submitted.hostname !== new URL(source.source_url).hostname) gaps.push(`${ref.claim_id}：需提供该来源官方 HTTPS 链接`)
    } catch {
      gaps.push(`${ref.claim_id}：需提供该来源官方 HTTPS 链接`)
    }
  } else if (source.path && url) {
    gaps.push(`${ref.claim_id}：项目内部来源不应填写外部链接`)
  }
  return gaps
}))
const canSave = computed(() => reviewComment.value.trim().length >= 2)
const canApprove = computed(() => Boolean(selected.value)
  && evidenceGaps.value.length === 0
  && allClaimsConfirmed.value
  && canSave.value)
const approvalBlockers = computed(() => [
  ...evidenceGaps.value,
  ...unconfirmedClaimIds.value.map((claimId: string) => `${claimId}：请核对原文后勾选主张`),
  ...(!canSave.value ? ['请填写至少 2 字的审核意见'] : []),
])

async function load() {
  loading.value = true
  try {
    const response: any = await request.get('/town-builtin-reviews')
    items.value = response.data.items
    const next = items.value.find(item => item.card.id === selected.value?.card.id) || items.value[0]
    if (next) selectItem(next)
  } finally {
    loading.value = false
  }
}

async function exportSnapshot() {
  const response: any = await request.get('/town-builtin-reviews/export/snapshot')
  const payload = JSON.stringify(response.data, null, 2)
  const url = URL.createObjectURL(new Blob([`${payload}\n`], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'town_builtin_knowledge_review_audit.json'
  link.click()
  URL.revokeObjectURL(url)
  ElMessage.success(`已导出 ${response.data.total_reviews} 条版本化签核记录`)
}

function selectItem(item: any) {
  selected.value = item
  evidenceRefs.value = item.card.evidence_refs.map((ref: any) => ({ ...ref }))
  confirmedClaimIds.value = [...item.confirmed_claim_ids]
  reviewComment.value = item.review.review_comment || ''
}

async function save(decision: 'in_review' | 'approved' | 'rejected') {
  if (!selected.value) return
  saving.value = true
  try {
    await request.put(`/town-builtin-reviews/${selected.value.card.id}`, {
      decision,
      candidate_version: selected.value.candidate_version,
      candidate_sha256: selected.value.candidate_sha256,
      evidence_refs: evidenceRefs.value,
      confirmed_claim_ids: confirmedClaimIds.value,
      review_comment: reviewComment.value,
      expected_review_version: selected.value.review.review_version,
    })
    ElMessage.success(decision === 'approved' ? '已签核并进入小镇运行时' : decision === 'rejected' ? '已保留驳回记录' : '待审核版本已保存')
    await load()
  } finally {
    saving.value = false
  }
}

async function approve() {
  if (!selected.value) return
  if (!canApprove.value) {
    const claimId = evidenceGaps.value[0]?.split('：')[0] || unconfirmedClaimIds.value[0]
    document.getElementById(claimId ? `claim-${claimId}` : 'review-comment')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    ElMessage.warning(`批准前还需完成 ${approvalBlockers.value.length} 项；请按页面提示核对`)
    return
  }
  await save('approved')
}

onMounted(load)
</script>

<template>
  <div class="page builtin-review-page">
    <div class="page-head">
      <div>
        <span class="eyebrow">版本化签核 · 管理员 / 医师</span>
        <h1>小镇内置知识卡审核</h1>
        <p>逐条核对主张与来源。签核立即用于公开知识 API 和 NPC；静态知识页需后续正式构建发布。</p>
      </div>
      <div class="builtin-review-header-actions">
        <el-button tag="a" href="https://github.com/yueliangjiejie/herbal-town-platform/actions/workflows/deploy-production.yml" target="_blank" rel="noopener noreferrer" type="primary" plain>签核后发布静态页（GitHub）</el-button>
        <el-button @click="exportSnapshot">导出审核记录</el-button>
        <el-button :loading="loading" @click="load">刷新审核状态</el-button>
      </div>
    </div>

    <el-alert
      title="确认依据后再批准"
      description="每次保存都会形成不可覆盖的审核版本。证据缺口未消除或未逐条确认主张时，服务端会拒绝批准。"
      type="warning"
      :closable="false"
      show-icon
    />

    <div class="builtin-review-layout" v-loading="loading">
      <el-card class="builtin-review-list" shadow="never">
        <button
          v-for="item in items"
          :key="item.card.id"
          type="button"
          class="builtin-review-row"
          :class="{ active: selected?.card.id === item.card.id }"
          @click="selectItem(item)"
        >
          <span><b>{{ item.card.title }}</b><small>v{{ item.candidate_version }} · 审核 v{{ item.review.review_version }}</small></span>
          <el-tag :type="statusType(item.review.decision)" size="small">{{ item.review.decision === 'in_review' && item.evidence_gaps.length ? '待补证据' : cardStatus(item.review.decision) }}</el-tag>
        </button>
      </el-card>

      <el-card v-if="selected" class="builtin-review-detail" shadow="never">
        <div class="builtin-review-title">
          <div><span class="eyebrow">{{ selected.card.id }} · 候选版本 {{ selected.candidate_version }}</span><h2>{{ selected.card.title }}</h2></div>
          <el-tag :type="statusType(selected.review.decision)">{{ cardStatus(selected.review.decision) }}</el-tag>
        </div>
        <p class="review-summary">{{ selected.card.summary }}</p>
        <p class="review-source">来源：{{ selected.card.source }}</p>
        <div v-if="selected.card.sections?.length" class="candidate-sections">
          <h3>卡片正文</h3>
          <section v-for="section in selected.card.sections" :key="section.heading">
            <b>{{ section.heading }}</b><p>{{ section.body }}</p>
          </section>
        </div>

        <div v-for="(ref, index) in evidenceRefs" :id="`claim-${ref.claim_id}`" :key="ref.claim_id" class="claim-review">
          <div class="claim-heading">
            <b>{{ ref.claim_id }}</b>
            <el-checkbox v-model="confirmedClaimIds" :label="ref.claim_id">我已核对这条主张</el-checkbox>
          </div>
          <p>{{ ref.claim_scope }}</p>
          <div class="source-record">
            <b>{{ selected.sources[ref.source_id]?.title || ref.source_id }}</b>
            <span v-if="selected.sources[ref.source_id]?.author"> · {{ selected.sources[ref.source_id].author }}</span>
            <span v-if="selected.sources[ref.source_id]?.version"> · {{ selected.sources[ref.source_id].version }}</span>
            <a v-if="selected.sources[ref.source_id]?.source_url" :href="selected.sources[ref.source_id].source_url" target="_blank" rel="noopener noreferrer">打开来源原文</a>
            <span v-else-if="selected.sources[ref.source_id]?.path">项目内来源：{{ selected.sources[ref.source_id].path }}</span>
          </div>
          <el-form-item label="官方来源链接">
            <el-input v-model="evidenceRefs[index].source_url" placeholder="填写可直接打开的官方 HTTPS 页面" />
          </el-form-item>
          <el-form-item label="具体位置 / 页码">
            <el-input v-model="evidenceRefs[index].source_location" placeholder="填写条目、章节、页码或规范条款" />
          </el-form-item>
        </div>

        <el-form-item id="review-comment" label="审核意见（至少 2 字）">
          <el-input v-model="reviewComment" type="textarea" :rows="3" placeholder="保存证据修改、批准或驳回前，记录核对过程与理由" />
        </el-form-item>
        <div v-if="selected.review.reviewed_by" class="review-audit-line">
          上次记录：{{ selected.review.reviewed_by }}（{{ selected.review.reviewer_role }}）· {{ selected.review.reviewed_at }} · {{ selected.review.review_comment }}
        </div>
        <el-alert v-if="approvalBlockers.length" :title="`批准前还需完成 ${approvalBlockers.length} 项`" type="warning" :closable="false">
          <ul class="gap-list"><li v-for="blocker in approvalBlockers" :key="blocker">{{ blocker }}</li></ul>
          <p>可先保存证据修改；核对原文、逐条勾选并写明审核意见后，再点击批准。</p>
        </el-alert>
        <div class="builtin-review-actions">
          <el-button :loading="saving" :disabled="!canSave" @click="save('in_review')">保存待审核 / 证据修改</el-button>
          <el-button :loading="saving" :disabled="!canSave" type="danger" plain @click="save('rejected')">驳回并留档</el-button>
          <el-button :loading="saving" type="primary" @click="approve">确认批准并发布到小镇 API</el-button>
        </div>
      </el-card>
    </div>
  </div>
</template>

<style scoped>
.builtin-review-layout { display: grid; grid-template-columns: minmax(230px, 320px) minmax(0, 1fr); gap: 18px; margin-top: 18px; align-items: start; }
.builtin-review-list { display: grid; gap: 8px; }
.builtin-review-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding: 13px 10px; border: 1px solid var(--el-border-color-lighter); border-radius: 8px; background: var(--el-bg-color); color: inherit; text-align: left; cursor: pointer; }
.builtin-review-row.active { border-color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.builtin-review-row span { min-width: 0; display: grid; gap: 5px; }
.builtin-review-row b { line-height: 1.45; }
.builtin-review-row small, .review-source, .review-audit-line { color: var(--el-text-color-secondary); font-size: 13px; }
.builtin-review-title { display: flex; align-items: start; justify-content: space-between; gap: 12px; }
.builtin-review-title h2 { margin: 5px 0 12px; }
.review-summary { line-height: 1.8; }
.candidate-sections { padding: 14px; border-radius: 9px; background: var(--el-fill-color-lighter); }
.candidate-sections h3 { margin: 0 0 10px; }
.candidate-sections section + section { margin-top: 12px; }
.candidate-sections p { margin: 4px 0 0; line-height: 1.7; }
.claim-review { padding: 14px; margin: 14px 0; border: 1px solid var(--el-border-color-lighter); border-radius: 9px; background: var(--el-fill-color-lighter); }
.claim-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.claim-review p { color: var(--el-text-color-secondary); line-height: 1.65; }
.source-record { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; margin: 8px 0 14px; color: var(--el-text-color-secondary); font-size: 13px; }
.source-record a { margin-left: 6px; }
.gap-list { padding-left: 18px; margin: 0; line-height: 1.7; }
.review-audit-line { margin: 12px 0; line-height: 1.6; }
.builtin-review-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
.builtin-review-header-actions { display: flex; gap: 8px; }
@media (max-width: 850px) { .builtin-review-layout { grid-template-columns: 1fr; } .builtin-review-list { grid-template-columns: 1fr; } }
</style>

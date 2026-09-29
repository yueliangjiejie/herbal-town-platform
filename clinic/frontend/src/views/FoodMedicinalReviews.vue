<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import request from '../utils/request'
import { useUserStore } from '../stores/user'

const store = useUserStore()
const rows = ref<any[]>([])
const selected = ref<any>(null)
const keyword = ref('')
const status = ref<'all' | 'pending' | 'approved' | 'rejected'>('pending')
const loading = ref(false)
const saving = ref(false)
const form = ref({
  official_title: '',
  official_entry_id: undefined as number | undefined,
  official_url: '',
  pharmacopoeia_version: '',
  origin: '',
  medicinal_part: '',
  material_form: '',
  food_scope_confirmation: '',
  review_comment: '',
})

const filteredRows = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return rows.value.filter(row => {
    if (status.value === 'approved' && row.human_review?.decision !== 'approved') return false
    if (status.value === 'pending' && row.human_review?.decision !== 'in_review') return false
    if (status.value === 'rejected' && row.human_review?.decision !== 'rejected') return false
    if (!q) return true
    return `${row.name} ${(row.query_names || []).join(' ')}`.toLowerCase().includes(q)
  })
})

const pendingCount = computed(() => rows.value.filter(row => !row.human_review?.decision || row.human_review?.decision === 'in_review').length)
const approvedCount = computed(() => rows.value.filter(row => row.human_review?.decision === 'approved').length)
const rejectedCount = computed(() => rows.value.filter(row => row.human_review?.decision === 'rejected').length)
const canApprove = computed(() => ['admin', 'doctor'].includes(store.user?.role || ''))

async function load() {
  loading.value = true
  try {
    const response: any = await request.get('/food-medicinal-reviews', { params: { page: 1, page_size: 106 } })
    rows.value = response.data.items
    if (selected.value) {
      const refreshed = rows.value.find(row => row.catalog_item_id === selected.value.catalog_item_id)
      if (refreshed) selectRow(refreshed)
    } else if (rows.value[0]) {
      selectRow(rows.value[0])
    }
  } finally {
    loading.value = false
  }
}

function selectRow(row: any) {
  selected.value = row
  const review = row.human_review || {}
  form.value = {
    official_title: review.official_title || row.title || '',
    official_entry_id: review.official_entry_id || row.entry_id || undefined,
    official_url: review.official_url || row.source_url || '',
    pharmacopoeia_version: review.pharmacopoeia_version || row.official_database || '',
    origin: review.origin || '',
    medicinal_part: review.medicinal_part || '',
    material_form: review.material_form || '',
    food_scope_confirmation: review.food_scope_confirmation || '',
    review_comment: review.review_comment || '',
  }
}

async function save(decision: 'in_review' | 'approved' | 'rejected') {
  if (!selected.value) return
  saving.value = true
  try {
    await request.put(`/food-medicinal-reviews/${selected.value.catalog_item_id}`, { ...form.value, decision })
    ElMessage.success(decision === 'approved' ? '已记录人工批准；未同步公开知识或 NPC' : '审核记录已保存')
    await load()
  } finally {
    saving.value = false
  }
}

async function exportApproved() {
  const response: any = await request.get('/food-medicinal-reviews/export/snapshot')
  const payload = JSON.stringify(response.data, null, 2)
  const url = URL.createObjectURL(new Blob([`${payload}\n`], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'food_medicinal_review_decisions.json'
  link.click()
  URL.revokeObjectURL(url)
  ElMessage.success(`已导出完整审核快照：批准 ${response.data.decision_counts.approved}，待审 ${response.data.decision_counts.in_review}，驳回 ${response.data.decision_counts.rejected}；尚未发布`)
}

onMounted(load)
</script>

<template>
  <div class="page food-review-page">
    <div class="page-head">
      <div>
        <span class="eyebrow">证据审核工作台</span>
        <h1>106 条食药物质</h1>
        <p>逐条确认药典身份、基原、部位、形态和食品目录范围；待审、批准、驳回状态都会保留，审核记录不会自动发布。</p>
      </div>
      <div>
        <el-button v-if="canApprove && approvedCount" tag="a" href="https://github.com/yueliangjiejie/herbal-town-platform/actions/workflows/deploy-production.yml" target="_blank" rel="noopener noreferrer" type="primary" plain>发布已批准知识卡</el-button>
        <el-button v-if="canApprove" @click="exportApproved">导出完整审核快照</el-button>
        <el-button :loading="loading" @click="load">刷新</el-button>
      </div>
    </div>

    <el-alert
      title="批准不是发布"
      description="批准记录会保存在审核台。完成签核后点击“发布已批准知识卡”，在 GitHub Actions 选择 main 运行 Deploy production；构建会读取当前审核快照，仅发布有效批准的条目。待审和驳回条目不会公开。"
      type="warning"
      :closable="false"
      show-icon
    />

    <div class="food-review-toolbar">
      <el-input v-model="keyword" clearable placeholder="搜索目录名称或别名" />
      <el-radio-group v-model="status">
        <el-radio-button value="pending">待人工确认 {{ pendingCount }}</el-radio-button>
        <el-radio-button value="approved">已批准 {{ approvedCount }}</el-radio-button>
        <el-radio-button value="rejected">已驳回 {{ rejectedCount }}</el-radio-button>
        <el-radio-button value="all">全部 {{ rows.length }}</el-radio-button>
      </el-radio-group>
    </div>

    <div class="food-review-layout">
      <el-card class="food-review-list" shadow="never">
        <div class="food-review-list-head">
          <b>目录条目</b>
          <span>{{ filteredRows.length }} 条</span>
        </div>
        <button
          v-for="row in filteredRows"
          :key="row.catalog_item_id"
          type="button"
          class="food-review-row"
          :class="{ active: selected?.catalog_item_id === row.catalog_item_id }"
          @click="selectRow(row)"
        >
          <span>
            <strong>{{ row.name }}</strong>
            <small>{{ row.query_names?.length ? `别名：${row.query_names.join('、')}` : '未找到直接药典候选' }}</small>
          </span>
          <el-tag :type="row.human_review?.decision === 'approved' ? 'success' : row.human_review?.decision === 'rejected' ? 'danger' : 'warning'" size="small">
            {{ row.human_review?.decision === 'approved' ? '已批准' : row.human_review?.decision === 'rejected' ? '已驳回' : '待确认' }}
          </el-tag>
        </button>
        <el-empty v-if="!filteredRows.length" description="没有匹配的目录条目" />
      </el-card>

      <el-card v-if="selected" class="food-review-detail" shadow="never">
        <div class="detail-title">
          <div>
            <span class="eyebrow">{{ selected.match_type || '待核对' }} · {{ selected.catalog_item_id }}</span>
            <h2>{{ selected.name }}</h2>
            <p>{{ selected.review_reason }}</p>
          </div>
          <el-tag :type="selected.human_review?.decision === 'approved' ? 'success' : selected.human_review?.decision === 'rejected' ? 'danger' : 'warning'">
            {{ selected.human_review?.decision === 'approved' ? '人工已批准' : selected.human_review?.decision === 'rejected' ? '已驳回 / 待补证' : '等待人工确认' }}
          </el-tag>
        </div>

        <div class="evidence-panel">
          <div>
            <span>目录来源</span>
            <b>{{ selected.batch_label || '食药物质目录' }}</b>
          </div>
          <div>
            <span>食品范围原文</span>
            <b>{{ selected.food_scope || '待补充官方目录范围' }}</b>
          </div>
          <div>
            <span>自动核验</span>
            <b>{{ selected.checked_at || '未记录' }}</b>
          </div>
        </div>

        <div class="candidate-block">
          <div class="section-label">官方药典候选</div>
          <el-empty v-if="!selected.candidate_matches?.length" description="当前没有直接候选，不得用相似名称强行映射" :image-size="70" />
          <div v-for="candidate in selected.candidate_matches" :key="`${candidate.entry_id}-${candidate.title}`" class="candidate-row">
            <b>{{ candidate.title }}</b>
            <span>条目 {{ candidate.entry_id }} · 第 {{ candidate.page_num || '—' }} 页</span>
            <a v-if="candidate.source_url" :href="candidate.source_url" target="_blank" rel="noreferrer">打开官方条目 ↗</a>
          </div>
        </div>

        <el-divider content-position="left">人工核验记录</el-divider>
        <div class="review-form-grid">
          <el-form-item label="药典正式名称"><el-input v-model="form.official_title" placeholder="不能只填相似名称" /></el-form-item>
          <el-form-item label="药典条目 ID"><el-input-number v-model="form.official_entry_id" :min="1" controls-position="right" /></el-form-item>
          <el-form-item label="药典来源链接" class="wide"><el-input v-model="form.official_url" placeholder="官方平台的具体条目链接" /></el-form-item>
          <el-form-item label="药典版本"><el-input v-model="form.pharmacopoeia_version" placeholder="例如：中华人民共和国药典 2020 年版·一部" /></el-form-item>
          <el-form-item label="基原"><el-input v-model="form.origin" type="textarea" :rows="3" placeholder="官方基原、学名或动物来源" /></el-form-item>
          <el-form-item label="药用/可食部位"><el-input v-model="form.medicinal_part" type="textarea" :rows="3" placeholder="根、叶、花蕾、果皮、种子、鲜品/干品等" /></el-form-item>
          <el-form-item label="形态边界"><el-input v-model="form.material_form" type="textarea" :rows="3" placeholder="明确鲜/干、生/制、甜/苦、花/花蕾等差异" /></el-form-item>
          <el-form-item label="食品范围核对" class="wide"><el-input v-model="form.food_scope_confirmation" type="textarea" :rows="3" placeholder="根据卫健委目录确认可食范围、部位和限制；没有证据就写待补证" /></el-form-item>
          <el-form-item label="审核意见" class="wide"><el-input v-model="form.review_comment" type="textarea" :rows="3" placeholder="写明为何对应、为何拆分或为何继续待审" /></el-form-item>
        </div>

        <div class="review-actions">
          <el-button :loading="saving" @click="save('in_review')">保存待审记录</el-button>
          <el-button :loading="saving" type="danger" plain @click="save('rejected')">保留待补证</el-button>
          <el-button v-if="canApprove" :loading="saving" type="primary" @click="save('approved')">确认人工批准</el-button>
          <span v-else class="operator-hint">当前角色只能保存核验草稿，批准需管理员或老中医完成</span>
        </div>
      </el-card>
    </div>
  </div>
</template>

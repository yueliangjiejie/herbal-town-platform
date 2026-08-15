<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '../utils/request'

type AgentReview = { summary: string; blockers: string[]; warnings: string[] }
type FoodMemory = { id: number; hometown: string; province: string; title: string; story: string; ingredients: string[]; steps: string; season_term: string; status: number; status_label: string; review_comment: string; created_at: string; agent_review: AgentReview }
const rows = ref<FoodMemory[]>([])
const loading = ref(false)
const statusFilter = ref<number | undefined>(1)
const statusLabel = (status: number) => ({ 0: '草稿', 1: '待审核', 2: '已发布', 3: '已驳回', 4: '已归档' }[status] || '未知')

async function load() {
  loading.value = true
  try {
    const response: any = await request.get('/town/food-memories', { params: statusFilter.value == null ? {} : { status: statusFilter.value } })
    rows.value = response.data.items
  } finally { loading.value = false }
}

async function review(row: FoodMemory, decision: 'approve' | 'reject') {
  const result = await ElMessageBox.prompt('请填写审核意见（可选）', decision === 'approve' ? '发布药膳记录' : '驳回药膳记录', { inputType: 'textarea', inputValue: row.review_comment || '' }).catch(() => null)
  if (!result) return
  await request.post(`/town/food-memories/${row.id}/review`, { decision, comment: result.value || '' })
  ElMessage.success(decision === 'approve' ? '药膳记录已发布' : '药膳记录已驳回')
  await load()
}

onMounted(load)
</script>

<template>
  <div class="page food-memory-admin-page">
    <div class="page-head"><div><span class="eyebrow">用户内容治理 · 药膳记录</span><h1>家乡药膳审核</h1><p>只审核饮食记忆与地方文化；不得把用户分享改写成医疗功效或个体建议。</p></div><el-button @click="load">刷新</el-button></div>
    <el-card>
      <div class="toolbar"><el-select v-model="statusFilter" clearable placeholder="全部状态" @change="load"><el-option :value="0" label="草稿"/><el-option :value="1" label="待审核"/><el-option :value="2" label="已发布"/><el-option :value="3" label="已驳回"/></el-select><span class="city-template-count">共 {{ rows.length }} 条记录</span></div>
      <el-table v-loading="loading" :data="rows" row-key="id">
        <el-table-column label="地区" width="180"><template #default="scope">{{ scope.row.province || '未标注' }} · {{ scope.row.hometown }}</template></el-table-column><el-table-column prop="title" label="药膳名称" min-width="180"/><el-table-column prop="season_term" label="节气 / 场景" width="120"/><el-table-column label="Agent 预审" min-width="260"><template #default="scope"><el-tag :type="scope.row.agent_review.blockers.length ? 'danger' : 'warning'">{{ scope.row.agent_review.summary }}</el-tag><div v-if="scope.row.agent_review.blockers.length" class="food-memory-admin-story">阻断：{{ scope.row.agent_review.blockers.join('；') }}</div><div v-if="scope.row.agent_review.warnings.length" class="food-memory-admin-story">提醒：{{ scope.row.agent_review.warnings.join('；') }}</div></template></el-table-column><el-table-column label="内容摘要" min-width="240"><template #default="scope"><span class="food-memory-admin-story">{{ scope.row.story || '未填写故事' }}</span></template></el-table-column><el-table-column label="状态" width="100"><template #default="scope"><el-tag :type="scope.row.status === 2 ? 'success' : scope.row.status === 3 ? 'danger' : 'warning'">{{ statusLabel(scope.row.status) }}</el-tag></template></el-table-column><el-table-column label="操作" width="160"><template #default="scope"><el-button v-if="scope.row.status === 1" link type="success" :disabled="scope.row.agent_review.blockers.length > 0" @click="review(scope.row, 'approve')">发布</el-button><el-button v-if="scope.row.status === 1" link type="danger" @click="review(scope.row, 'reject')">驳回</el-button></template></el-table-column>
      </el-table>
      <el-empty v-if="!rows.length && !loading" description="暂无符合条件的药膳记录"/>
    </el-card>
  </div>
</template>

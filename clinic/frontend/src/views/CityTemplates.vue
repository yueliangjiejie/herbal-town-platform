<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '../utils/request'

type Fact = { id: number; fact_type: string; statement: string; source_url: string; source_title: string; status: number; status_label: string; verification_note: string }
type CityTemplate = { id: number; hometown: string; province: string; style: string; summary: string; landmarks: string[]; status: number; status_label: string; review_comment: string; facts: Fact[]; facts_total: number; facts_verified: number; facts_pending: number; facts_rejected: number }

const rows = ref<CityTemplate[]>([])
const selected = ref<CityTemplate | null>(null)
const statusFilter = ref<number | undefined>()
const loading = ref(false)
const createVisible = ref(false)
const templateForm = reactive({ hometown: '', province: '', style: 'water-town', summary: '', landmarks: '' })
const factForm = reactive({ fact_type: 'landmark', statement: '', source_url: '', source_title: '' })

const statusLabel = (status: number) => ({ 0: '草稿', 1: '待审核', 2: '已发布', 3: '已驳回', 4: '已归档' }[status] || '未知')
const factLabel = (status: number) => ({ 0: '待核对', 1: '已核对', 2: '已驳回' }[status] || '未知')

async function load() {
  loading.value = true
  try {
    const response: any = await request.get('/town/city-templates', { params: statusFilter.value == null ? {} : { status: statusFilter.value } })
    rows.value = response.data.items
    if (selected.value) await openTemplate(selected.value.id)
  } finally {
    loading.value = false
  }
}

async function openTemplate(id: number) {
  const response: any = await request.get(`/town/city-templates/${id}`)
  selected.value = response.data
}

function handleRowClick(row: CityTemplate) {
  void openTemplate(row.id)
}

async function createTemplate() {
  const response: any = await request.post('/town/city-templates', { ...templateForm, landmarks: templateForm.landmarks.split(/[，,、\n]/).map(item => item.trim()).filter(Boolean).slice(0, 5) })
  ElMessage.success(response.msg || '模板已保存')
  createVisible.value = false
  Object.assign(templateForm, { hometown: '', province: '', style: 'water-town', summary: '', landmarks: '' })
  await load()
  await openTemplate(response.data.id)
}

async function addFact() {
  if (!selected.value) return
  const response: any = await request.post(`/town/city-templates/${selected.value.id}/facts`, factForm)
  ElMessage.success(response.msg || '事实证据已添加')
  Object.assign(factForm, { fact_type: 'landmark', statement: '', source_url: '', source_title: '' })
  await openTemplate(selected.value.id)
  await load()
}

async function submitTemplate() {
  if (!selected.value) return
  await request.post(`/town/city-templates/${selected.value.id}/submit`)
  ElMessage.success('已提交审核')
  await load()
}

async function reviewFact(fact: Fact, decision: 'verify' | 'reject') {
  if (!selected.value) return
  const result = await ElMessageBox.prompt('请填写事实核对意见（可选）', decision === 'verify' ? '确认来源可靠' : '驳回事实证据', { inputType: 'textarea', inputValue: fact.verification_note || '' }).catch(() => null)
  if (!result) return
  await request.post(`/town/city-templates/${selected.value.id}/facts/${fact.id}/review`, { decision, comment: result.value || '' })
  ElMessage.success('事实核对结果已保存')
  await openTemplate(selected.value.id)
  await load()
}

async function reviewTemplate(decision: 'approve' | 'reject') {
  if (!selected.value) return
  const result = await ElMessageBox.prompt('请填写模板审核意见（可选）', decision === 'approve' ? '发布城市模板' : '驳回城市模板', { inputType: 'textarea', inputValue: selected.value.review_comment || '' }).catch(() => null)
  if (!result) return
  await request.post(`/town/city-templates/${selected.value.id}/review`, { decision, comment: result.value || '' })
  ElMessage.success(decision === 'approve' ? '模板已发布' : '模板已驳回')
  await load()
}

onMounted(load)
</script>

<template>
  <div class="page city-template-page">
    <div class="page-head">
      <div><span class="eyebrow">城市内容治理 · 来源核对</span><h1>城市模板审核</h1><p>只有事实证据全部核对通过的模板，才能进入公共小镇地图与 NPC 知识范围。</p></div>
      <div class="city-template-head-actions"><el-button @click="load">刷新</el-button><el-button type="primary" @click="createVisible = true">新建模板</el-button></div>
    </div>
    <el-card class="city-template-list-card">
      <div class="toolbar"><el-select v-model="statusFilter" clearable placeholder="全部状态" @change="load"><el-option :value="0" label="草稿"/><el-option :value="1" label="待审核"/><el-option :value="2" label="已发布"/><el-option :value="3" label="已驳回"/></el-select><span class="city-template-count">共 {{ rows.length }} 个模板</span></div>
      <el-table v-loading="loading" :data="rows" row-key="id" @row-click="handleRowClick">
        <el-table-column prop="hometown" label="家乡" min-width="130"/><el-table-column prop="province" label="地区" min-width="110"/><el-table-column prop="style" label="气质" min-width="100"/><el-table-column label="事实核对" min-width="120"><template #default="scope"><el-progress :percentage="scope.row.facts_total ? Math.round(scope.row.facts_verified / scope.row.facts_total * 100) : 0" :status="scope.row.facts_rejected ? 'exception' : undefined"/></template></el-table-column><el-table-column label="状态" width="100"><template #default="scope"><el-tag :type="scope.row.status === 2 ? 'success' : scope.row.status === 3 ? 'danger' : 'warning'">{{ statusLabel(scope.row.status) }}</el-tag></template></el-table-column>
      </el-table>
      <el-empty v-if="!rows.length && !loading" description="还没有城市模板"/>
    </el-card>

    <el-card v-if="selected" class="city-template-detail-card">
      <template #header><div class="detail-header"><div><span class="eyebrow">模板 #{{ selected.id }}</span><h2>{{ selected.hometown }}<small>{{ selected.province }}</small></h2></div><el-tag>{{ selected.status_label }}</el-tag></div></template>
      <p>{{ selected.summary || '暂无摘要' }}</p><div class="landmark-tags"><el-tag v-for="landmark in selected.landmarks" :key="landmark" effect="plain">{{ landmark }}</el-tag></div>
      <el-alert v-if="selected.status === 1" title="待审核模板：先逐条核对来源，再决定是否发布。" type="warning" :closable="false"/><el-alert v-if="selected.status === 2" title="已发布模板将作为公共学习地图内容，修改需重新走审核。" type="success" :closable="false"/>
      <div class="fact-section"><div class="section-title"><h3>事实证据</h3><span>{{ selected.facts_verified }}/{{ selected.facts_total }} 已核对</span></div><el-table :data="selected.facts"><el-table-column prop="fact_type" label="类型" width="100"/><el-table-column prop="statement" label="事实陈述" min-width="240"/><el-table-column label="来源" min-width="180"><template #default="scope"><a :href="scope.row.source_url" target="_blank" rel="noreferrer">{{ scope.row.source_title || scope.row.source_url }}</a></template></el-table-column><el-table-column label="状态" width="100"><template #default="scope"><el-tag :type="scope.row.status === 1 ? 'success' : scope.row.status === 2 ? 'danger' : 'warning'">{{ factLabel(scope.row.status) }}</el-tag></template></el-table-column><el-table-column label="操作" width="140"><template #default="scope"><template v-if="scope.row.status === 0 && selected.status === 1"><el-button link type="success" @click="reviewFact(scope.row, 'verify')">核对通过</el-button><el-button link type="danger" @click="reviewFact(scope.row, 'reject')">驳回</el-button></template></template></el-table-column></el-table><el-empty v-if="!selected.facts.length" description="请先添加带来源链接的事实证据"/></div>
      <el-form v-if="selected.status !== 2" class="fact-form" label-position="top"><el-form-item label="事实类型"><el-select v-model="factForm.fact_type"><el-option label="地标" value="landmark"/><el-option label="相对方位" value="relative-position"/><el-option label="历史文案" value="history"/><el-option label="城市风物" value="culture"/></el-select></el-form-item><el-form-item label="事实陈述"><el-input v-model="factForm.statement" type="textarea" placeholder="例如：某地标位于城市北部……"/></el-form-item><el-form-item label="来源标题"><el-input v-model="factForm.source_title" placeholder="政府/文旅/景区官网标题"/></el-form-item><el-form-item label="来源 URL"><el-input v-model="factForm.source_url" placeholder="https://…"/></el-form-item><el-button @click="addFact">添加事实证据</el-button></el-form>
      <div class="detail-actions"><el-button v-if="selected.status === 0 || selected.status === 3" type="primary" @click="submitTemplate">提交审核</el-button><el-button v-if="selected.status === 1" type="success" @click="reviewTemplate('approve')">发布模板</el-button><el-button v-if="selected.status === 1" type="danger" plain @click="reviewTemplate('reject')">驳回模板</el-button></div>
    </el-card>

    <el-dialog v-model="createVisible" title="新建城市模板" width="560px"><el-form label-position="top"><el-form-item label="家乡名称"><el-input v-model="templateForm.hometown"/></el-form-item><el-form-item label="省 / 地区"><el-input v-model="templateForm.province"/></el-form-item><el-form-item label="家乡气质"><el-select v-model="templateForm.style"><el-option label="水乡清润" value="water-town"/><el-option label="山野本草" value="mountain"/><el-option label="古城文脉" value="ancient-city"/><el-option label="平原田园" value="plain"/><el-option label="自定义" value="custom"/></el-select></el-form-item><el-form-item label="代表地标"><el-input v-model="templateForm.landmarks" placeholder="用逗号分隔，最多 5 个"/></el-form-item><el-form-item label="模板摘要"><el-input v-model="templateForm.summary" type="textarea"/></el-form-item></el-form><template #footer><el-button @click="createVisible = false">取消</el-button><el-button type="primary" @click="createTemplate">保存草稿</el-button></template></el-dialog>
  </div>
</template>

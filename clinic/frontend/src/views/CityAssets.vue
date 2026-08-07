<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '../utils/request'

type Gate = Record<string, boolean>
type CityAsset = {
  city_id: string; hometown: string; description: string; asset_status: number; asset_status_label: string
  rights_status: string; watermark_status: string; fact_check_status: string; public_ready: boolean
  collision_available: boolean; features: string[]; npc_spawns: Array<{ id: string; name: string; x: number; y: number }>
  source_refs: string[]; map_image: string | null; publish_gate: Gate; review_comment: string
}

const rows = ref<CityAsset[]>([])
const selected = ref<CityAsset | null>(null)
const loading = ref(false)
const governance = reactive({ rights_status: 'unknown', watermark_status: 'unknown', fact_check_status: 'pending', source_refs: '', map_image: '' })
const statusLabel = (status: number) => ({ 0: '草稿', 1: '待审核', 2: '已发布', 3: '已驳回', 4: '已归档' }[status] || '未知')
const gateLabels: Record<string, string> = { asset_reviewed: '运营审核', facts_verified: '事实核验', rights_approved: '版权授权', watermark_clear: '去水印', source_attached: '来源链接', map_image_attached: '地图文件', schema_valid: '结构校验' }
const blockers = computed(() => selected.value ? Object.entries(selected.value.publish_gate).filter(([key, value]) => !value && key !== 'asset_reviewed').map(([key]) => gateLabels[key] || key) : [])

async function load() {
  loading.value = true
  try {
    const response: any = await request.get('/town/city-assets')
    rows.value = response.data.items
    if (selected.value) selected.value = rows.value.find(item => item.city_id === selected.value?.city_id) || rows.value[0] || null
    else selected.value = rows.value[0] || null
    if (selected.value) fillGovernance(selected.value)
  } finally { loading.value = false }
}

function fillGovernance(asset: CityAsset) {
  governance.rights_status = asset.rights_status
  governance.watermark_status = asset.watermark_status
  governance.fact_check_status = asset.fact_check_status
  governance.source_refs = asset.source_refs.join('\n')
  governance.map_image = asset.map_image || ''
}

function selectAsset(asset: CityAsset) { selected.value = asset; fillGovernance(asset) }

async function saveGovernance() {
  if (!selected.value) return
  await request.post(`/town/city-assets/${selected.value.city_id}/governance`, { ...governance, source_refs: governance.source_refs.split(/\n|,|，/).map(item => item.trim()).filter(Boolean).slice(0, 10) })
  ElMessage.success('治理资料已保存，资产回到草稿状态')
  await load()
}

async function submit() {
  if (!selected.value) return
  await request.post(`/town/city-assets/${selected.value.city_id}/submit`)
  ElMessage.success('已提交运营审核')
  await load()
}

async function review(decision: 'approve' | 'reject') {
  if (!selected.value) return
  const result = await ElMessageBox.prompt('请填写审核意见（可选）', decision === 'approve' ? '发布城市资产' : '驳回城市资产', { inputType: 'textarea', inputValue: selected.value.review_comment || '' }).catch(() => null)
  if (!result) return
  await request.post(`/town/city-assets/${selected.value.city_id}/review`, { decision, comment: result.value || '' })
  ElMessage.success(decision === 'approve' ? '城市资产已发布' : '城市资产已驳回')
  await load()
}

onMounted(load)
</script>

<template>
  <div class="page city-asset-admin-page">
    <div class="page-head"><div><span class="eyebrow">地图资产治理 · WorkBuddy 导入</span><h1>城市资产审核</h1><p>四城 JSON 只作为预览输入；没有完成事实、版权、去水印和运营审核，不会下发公共地图地址。</p></div><el-button @click="load">刷新</el-button></div>
    <el-card class="city-asset-list-card"><el-table v-loading="loading" :data="rows" row-key="city_id" @row-click="selectAsset"><el-table-column prop="hometown" label="城市" width="120"/><el-table-column prop="city_id" label="资产 ID" width="140"/><el-table-column label="碰撞网格" width="110"><template #default="scope"><el-tag :type="scope.row.collision_available ? 'success' : 'info'">{{ scope.row.collision_available ? '可用' : '未提供' }}</el-tag></template></el-table-column><el-table-column label="发布门禁" min-width="260"><template #default="scope"><el-tag v-for="(value, key) in scope.row.publish_gate" :key="key" size="small" :type="value ? 'success' : 'warning'" class="city-asset-gate-tag">{{ gateLabels[key] || key }}</el-tag></template></el-table-column><el-table-column label="状态" width="100"><template #default="scope"><el-tag :type="scope.row.public_ready ? 'success' : 'warning'">{{ statusLabel(scope.row.asset_status) }}</el-tag></template></el-table-column></el-table><el-empty v-if="!rows.length && !loading" description="暂无城市资产"/></el-card>
    <el-card v-if="selected" class="city-asset-detail-card"><template #header><div class="detail-header"><div><span class="eyebrow">{{ selected.city_id }}</span><h2>{{ selected.hometown }}</h2></div><el-tag :type="selected.public_ready ? 'success' : 'warning'">{{ selected.asset_status_label }}</el-tag></div></template>
      <p>{{ selected.description || '暂无城市资产说明。' }}</p><div class="landmark-tags"><el-tag v-for="feature in selected.features" :key="feature" effect="plain">{{ feature }}</el-tag></div><el-alert v-if="blockers.length" :title="`尚不能发布：${blockers.join('、')}`" type="warning" :closable="false"/><el-alert v-else title="发布门禁已满足，可以提交审核或发布。" type="success" :closable="false"/><div class="city-asset-npc-list"><b>候选 NPC</b><span v-for="npc in selected.npc_spawns" :key="npc.id">{{ npc.name }}（{{ npc.id }}）</span><small v-if="!selected.npc_spawns.length">该 manifest 尚未提供 NPC 坐标。</small></div>
      <el-form class="city-asset-governance-form" label-position="top"><el-form-item label="版权状态"><el-select v-model="governance.rights_status"><el-option label="未知" value="unknown"/><el-option label="待核验" value="pending"/><el-option label="已授权" value="approved"/><el-option label="不通过" value="rejected"/></el-select></el-form-item><el-form-item label="水印状态"><el-select v-model="governance.watermark_status"><el-option label="未知" value="unknown"/><el-option label="存在水印" value="present"/><el-option label="已确认无水印" value="clear"/><el-option label="已合法去除" value="removed"/></el-select></el-form-item><el-form-item label="事实核验"><el-select v-model="governance.fact_check_status"><el-option label="待核验" value="pending"/><el-option label="已核验" value="verified"/><el-option label="不通过" value="rejected"/></el-select></el-form-item><el-form-item label="来源链接（每行一个）"><el-input v-model="governance.source_refs" type="textarea" :rows="3" placeholder="https://政府或文旅官方来源"/></el-form-item><el-form-item label="已授权地图文件路径"><el-input v-model="governance.map_image" placeholder="/town/assets/nanning.png；未授权时留空"/></el-form-item></el-form>
      <div class="detail-actions"><el-button @click="saveGovernance">保存治理资料</el-button><el-button v-if="selected.asset_status === 0 || selected.asset_status === 3" type="primary" @click="submit">提交审核</el-button><el-button v-if="selected.asset_status === 1" type="success" @click="review('approve')">发布</el-button><el-button v-if="selected.asset_status === 1" type="danger" plain @click="review('reject')">驳回</el-button></div>
    </el-card>
  </div>
</template>

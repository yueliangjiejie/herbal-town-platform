<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import request from '../utils/request'

type Preset = {
  presetId: string
  provider: 'deepseek' | 'zhipu' | 'custom' | 'tokendance'
  model: string
  label: string
  vendor: string
  tier: 'free' | 'cheap'
  note?: string
}
type Audit = {
  presetId: string
  provider: string
  chatModel: string
  actorRole: string
  actorSub: string
  createdAt: number
}
type ModelState = {
  override: { presetId: string; provider: string; chatModel: string } | null
  effective: { provider: string; model: string }
  presets: Preset[]
  keyStatus: Record<string, boolean>
  audits: Audit[]
}

const state = ref<ModelState | null>(null)
const loading = ref(false)
const switching = ref('')
const activeLabel = computed(() => {
  const active = state.value?.presets.find(item => item.presetId === state.value?.override?.presetId)
  return active?.label || state.value?.effective.model || '未知'
})

function configured(preset: Preset) {
  const key = preset.provider === 'custom' ? 'zen' : preset.provider
  return Boolean(state.value?.keyStatus[key])
}

async function load() {
  loading.value = true
  try {
    const response: any = await request.get('/town/admin/model-settings')
    state.value = response.data
  } finally {
    loading.value = false
  }
}

async function switchModel(preset: Preset) {
  if (!configured(preset) || switching.value) return
  await ElMessageBox.confirm(
    `确认将全站 NPC 模型切换为“${preset.label}”？此操作会记入审计日志。`,
    '切换生产模型',
    { type: 'warning' },
  )
  switching.value = preset.presetId
  try {
    await request.post('/town/admin/model-settings', { preset_id: preset.presetId })
    ElMessage.success('模型已切换')
    await load()
  } finally {
    switching.value = ''
  }
}

onMounted(load)
</script>

<template>
  <div class="page">
    <div class="page-head">
      <div>
        <span class="eyebrow">NPC 生产治理</span>
        <h1>对话模型</h1>
        <p>只显示模型与密钥是否已配置，不读取、不显示密钥内容。</p>
      </div>
      <el-button :loading="loading" @click="load">刷新状态</el-button>
    </div>

    <el-alert
      v-if="state"
      :title="`当前生效：${activeLabel}（${state.effective.provider}）`"
      type="success"
      :closable="false"
      show-icon
    />

    <el-card v-loading="loading" style="margin-top: 18px">
      <el-table :data="state?.presets || []" row-key="presetId">
        <el-table-column prop="vendor" label="供应商" width="150" />
        <el-table-column prop="label" label="模型" min-width="190" />
        <el-table-column prop="note" label="用途" min-width="240" />
        <el-table-column label="密钥状态" width="120">
          <template #default="scope">
            <el-tag :type="configured(scope.row) ? 'success' : 'info'">
              {{ configured(scope.row) ? '已配置' : '未配置' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="130">
          <template #default="scope">
            <el-button
              type="primary"
              link
              :disabled="!configured(scope.row) || state?.override?.presetId === scope.row.presetId"
              :loading="switching === scope.row.presetId"
              @click="switchModel(scope.row)"
            >
              {{ state?.override?.presetId === scope.row.presetId ? '当前模型' : '切换' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card style="margin-top: 18px">
      <template #header><b>最近切换审计</b></template>
      <el-table :data="state?.audits || []" empty-text="暂无切换记录">
        <el-table-column label="时间" width="190">
          <template #default="scope">{{ new Date(scope.row.createdAt).toLocaleString('zh-CN') }}</template>
        </el-table-column>
        <el-table-column prop="chatModel" label="模型" min-width="200" />
        <el-table-column prop="actorRole" label="角色" width="100" />
        <el-table-column prop="actorSub" label="操作人 ID" width="120" />
      </el-table>
    </el-card>
  </div>
</template>

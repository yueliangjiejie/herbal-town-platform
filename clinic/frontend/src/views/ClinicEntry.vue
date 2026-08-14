<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import request from '../utils/request'

const route = useRoute()
const router = useRouter()
const loading = ref(true)
const accepted = ref(false)
const needsLogin = ref(false)
const message = ref('正在验证一次性医馆入口…')
const townUrl = ((import.meta.env.VITE_TOWN_URL as string | undefined) || '/town').replace(/\/$/, '')

function backToTown() {
  window.location.href = `${townUrl}/`
}

async function consume() {
  const ticket = String(route.query.ticket || '')
  if (!ticket) {
    if (localStorage.getItem('token')) {
      try {
        const response: any = await request.post('/town/clinic-entry', null, { params: { scene_id: 'clinic' } })
        const url = response.data?.url
        if (url) {
          window.location.href = url
          return
        }
      } catch (error: any) {
        message.value = error.response?.data?.msg || '暂时无法签发医馆入口，请稍后重试。'
      }
    } else {
      needsLogin.value = true
      message.value = '请先登录，经方医馆会为本次进入签发一次性票据。'
    }
    loading.value = false
    return
  }
  try {
    const response: any = await request.post('/town/clinic-entry/consume', { ticket })
    accepted.value = response.data?.status === 'accepted'
    message.value = response.data?.notice || '入口已确认。'
  } catch (error: any) {
    message.value = error.response?.data?.msg || '票据无效、已过期或已经使用。'
    ElMessage.warning(message.value)
  } finally {
    loading.value = false
  }
}

onMounted(consume)
</script>

<template>
  <div class="clinic-entry-page">
    <el-card class="clinic-entry-card">
      <el-button class="full secondary" size="large" @click="backToTown">← 返回药膳小镇首页</el-button>
      <span class="seal large">经</span>
      <span class="eyebrow">同域入口 · /clinic</span>
      <h1>经方医馆</h1>
      <p class="clinic-entry-message">{{ message }}</p>
      <el-skeleton v-if="loading" :rows="3" animated />
      <template v-else-if="accepted">
        <el-alert title="入口验证成功" type="success" :closable="false" show-icon />
        <p class="medical-note">本次交接只确认入口身份，不把小镇中的健康资料、聊天内容或 NPC 记忆带入问诊。</p>
        <el-button type="primary" size="large" class="full" @click="router.replace('/home')">进入经方医馆首页</el-button>
      </template>
      <template v-else-if="needsLogin">
        <el-alert title="需要登录" type="info" :closable="false" show-icon />
        <el-button type="primary" class="full" size="large" @click="router.push({ path: '/login', query: { redirect: '/clinic', source: 'herbal-town' } })">登录后进入医馆</el-button>
        <el-button class="full secondary" size="large" @click="backToTown">返回药膳小镇首页</el-button>
      </template>
      <template v-else>
        <el-alert title="入口未能确认" type="warning" :closable="false" show-icon />
        <el-button class="full" size="large" @click="backToTown">返回药膳小镇首页</el-button>
      </template>
    </el-card>
  </div>
</template>

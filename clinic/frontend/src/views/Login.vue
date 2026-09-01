<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import GoogleSignInButton from '../components/GoogleSignInButton.vue'
import { useUserStore } from '../stores/user'
import request from '../utils/request'

const username = ref('')
const password = ref('')
const loading = ref(false)
const googleLoading = ref(false)
const googleLoginEnabled = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim())
const store = useUserStore()
const router = useRouter()
const route = useRoute()

function authQuery() {
  return { redirect: route.query.redirect, scene_id: route.query.scene_id, source: route.query.source }
}

async function handoffToClinic() {
  const redirect = String(route.query.redirect || '')
  if (!redirect.startsWith('/clinic')) return false
  const sceneId = String(route.query.scene_id || 'clinic')
  const response: any = await request.post('/town/clinic-entry', null, { params: { scene_id: sceneId } })
  window.location.href = response.data.url
  return true
}

async function completeLogin() {
  if (await handoffToClinic()) return
  const redirect = String(route.query.redirect || '')
  const safeRedirect = redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : ''
  if (safeRedirect.startsWith('/town/')) { window.location.href = safeRedirect; return }
  router.push(safeRedirect || (store.user?.role === 'user' ? '/home' : '/dashboard'))
}

async function submit() {
  if (!username.value || !password.value) return ElMessage.warning('请填写用户名和密码')
  try {
    loading.value = true
    await store.login(username.value, password.value)
    await completeLogin()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.msg || '登录失败，请检查账号和密码')
  } finally {
    loading.value = false
  }
}

async function submitGoogle(credential: string) {
  try {
    googleLoading.value = true
    await store.loginWithGoogle(credential)
    await completeLogin()
  } catch (e: any) {
    ElMessage.error(e.response?.data?.msg || 'Google 登录失败，请稍后重试')
  } finally {
    googleLoading.value = false
  }
}
</script>

<template>
  <div class="auth"><div class="auth-overlay"></div><section class="auth-copy"><span class="eyebrow">经方·四诊·溯源</span><h1>以经典为根<br><em>以证据为度</em></h1><p>将六经辨证、舌脉体质与可溯源知识串联成一条清晰的研习路径。</p></section><el-card class="login-card"><span class="seal large">经</span><h2>欢迎回来</h2><p>登录辨证辅助平台</p><el-form @submit.prevent="submit" label-position="top"><el-form-item label="用户名"><el-input v-model="username" size="large" placeholder="请输入用户名" /></el-form-item><el-form-item label="密码"><el-input v-model="password" size="large" type="password" show-password placeholder="请输入密码" @keyup.enter="submit" /></el-form-item><el-button type="primary" size="large" :loading="loading" class="full" @click="submit">登录</el-button></el-form><template v-if="googleLoginEnabled"><div class="auth-divider"><span>或</span></div><div :class="['google-signin-wrap', { loading: googleLoading }]"><GoogleSignInButton @credential="submitGoogle" @error="(message: string) => ElMessage.error(message)" /></div></template><div class="auth-links"><el-button text @click="router.push('/')">返回介绍页</el-button><el-button text @click="router.push({path:'/register',query:authQuery()})">没有账号，去注册</el-button></div><div class="medical-note">本平台用于中医理论学习与辨证辅助，不代替执业医师面诊。</div></el-card></div>
</template>

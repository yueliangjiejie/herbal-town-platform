<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useUserStore } from '../stores/user'
const username=ref(''), realName=ref(''), password=ref(''), confirmPassword=ref(''), loading=ref(false)
const store=useUserStore(), router=useRouter(), route=useRoute()
const authQuery=()=>({redirect:route.query.redirect,scene_id:route.query.scene_id,source:route.query.source})
async function submit(){
  if(username.value.trim().length<3)return ElMessage.warning('用户名至少 3 个字符')
  if(!realName.value.trim())return ElMessage.warning('请填写称呼')
  if(password.value.length<6)return ElMessage.warning('密码至少 6 位')
  if(password.value!==confirmPassword.value)return ElMessage.warning('两次密码不一致')
  try{loading.value=true;await store.register(username.value.trim(),password.value,realName.value.trim());ElMessage.success('注册成功');const redirect=String(route.query.redirect||'');const safe=redirect.startsWith('/')&&!redirect.startsWith('//')?redirect:'/home';if(safe.startsWith('/town/')){window.location.href=safe;return}router.push(import.meta.env.BASE_URL.startsWith('/clinic')&&safe.startsWith('/clinic/')?safe.slice('/clinic'.length):safe)}
  catch(e:any){ElMessage.error(e.response?.data?.msg||'注册失败')}
  finally{loading.value=false}
}
</script>
<template><div class="auth"><div class="auth-overlay"></div><section class="auth-copy"><span class="eyebrow">建立你的研习档案</span><h1>从一次如实记录<br><em>开始循证。</em></h1><p>注册默认为普通用户；医师、管理员和知识运营权限需由管理员授予。</p></section><el-card class="login-card"><span class="seal large">经</span><h2>创建账号</h2><p>完成后即可进入功能首页</p><el-form label-position="top" @submit.prevent="submit"><el-form-item label="用户名"><el-input v-model="username" size="large" placeholder="至少 3 个字符" /></el-form-item><el-form-item label="您的称呼"><el-input v-model="realName" size="large" placeholder="用于平台内展示" /></el-form-item><el-form-item label="密码"><el-input v-model="password" size="large" type="password" show-password placeholder="至少 6 位" /></el-form-item><el-form-item label="确认密码"><el-input v-model="confirmPassword" size="large" type="password" show-password @keyup.enter="submit" /></el-form-item><el-button type="primary" size="large" class="full" :loading="loading" @click="submit">注册并进入</el-button></el-form><div class="auth-links"><el-button text @click="router.push('/')">返回介绍页</el-button><el-button text @click="router.push({path:'/login',query:authQuery()})">已有账号，去登录</el-button></div></el-card></div></template>

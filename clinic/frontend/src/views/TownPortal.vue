<script setup lang="ts">
import { trackEvent } from '../lib/analytics'
const townUrl = ((import.meta.env.VITE_TOWN_URL as string | undefined) || 'http://127.0.0.1:5173').replace(/\/$/, '')
// 门户页「进入小镇」「定制我的家乡」共用这一个入口：每次真实点击上报一条 use，
// 不在页面加载或渲染时上报，也不新增 use 之外的事件。
function openTown() {
  trackEvent('use', { surface: 'town-portal', target: 'town' })
  window.location.href = `${townUrl}/`
}
function openClinic() { window.location.href = '/clinic' }
</script>

<template>
  <div class="town-portal">
    <div class="town-portal-mark">本草</div>
    <span class="eyebrow">同域入口 · /town</span>
    <h1>进入本草纲目药膳小镇</h1>
    <p>从百草园、节气食坊和本草书院开始学习；个人健康资料只在经方医馆内独立处理。</p>
    <div class="town-portal-actions">
      <el-button type="primary" size="large" @click="openTown">进入小镇</el-button>
      <el-button size="large" @click="openTown">定制我的家乡</el-button>
      <el-button size="large" @click="openClinic">前往经方医馆</el-button>
    </div>
    <div class="medical-note">小镇 NPC 只使用已审核知识卡，不进行个体诊断、处方或剂量建议。</div>
  </div>
</template>

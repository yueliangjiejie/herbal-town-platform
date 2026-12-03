<script setup lang="ts">
import { useRouter } from 'vue-router'
import { trackEvent } from '../lib/analytics'
const router = useRouter()
const townUrl = ((import.meta.env.VITE_TOWN_URL as string | undefined) || '/town').replace(/\/$/, '')
const features = [
  ['多轮问诊', '围绕寒热、汗出、饮食、睡眠与二便循证追问。'],
  ['舌脉体质', '结构化舌象观察、28 脉知识、PPG 与九种体质筛查。'],
  ['经方知识', '检索条文、方剂、药材、穴位和医案，保留来源证据。'],
  ['图谱与安全', '图谱路径探索与配伍禁忌校验，不代替医师决策。'],
]

// 首页通往小镇的唯一上报口：真实点击时同步上报一次 use（入队即返回，不阻塞、不延迟跳转）。
// 页面加载、渲染与路由变化都不上报，只有用户实际点击进入小镇才记一条。
function enterTown(target: string) {
  trackEvent('use', { surface: 'landing', target })
  window.location.href = `${townUrl}/`
}
</script>

<template>
  <div class="landing">
    <header class="landing-nav">
      <div class="landing-brand"><span class="seal">经</span><div><b>仲景经方</b><small>辨证学习与协作平台</small></div></div>
      <div class="landing-nav-actions"><el-button text @click="enterTown('town')">← 药膳小镇</el-button><el-button text @click="router.push('/login')">登录</el-button><el-button type="primary" @click="router.push('/register')">开始使用</el-button></div>
    </header>
    <main>
      <section class="landing-hero">
        <div><span class="eyebrow">经方 · 四诊 · 溯源</span><h1>让辨证过程<br><em>有证据，可复核。</em></h1><p>以经方思维串联问诊、舌脉、体质、知识图谱与配伍安全，面向学习者、医师与知识运营人员。</p><div class="landing-actions"><el-button type="primary" size="large" @click="router.push('/register')">注册并开始</el-button><el-button size="large" @click="router.push('/login')">已有账号</el-button></div></div>
        <div class="landing-emblem">辨<small>寒热·虚实·表里·阴阳</small></div>
      </section>
      <section class="landing-features"><div class="section-title"><span>完整学习路径</span><h2>从感受采集到知识溯源</h2></div><div class="feature-grid"><article v-for="(item,index) in features" :key="item[0]"><b>0{{index+1}}</b><h3>{{item[0]}}</h3><p>{{item[1]}}</p></article></div></section>
      <section class="landing-boundary"><b>使用边界</b><p>本平台用于中医理论学习、资料检索与辨证辅助，不提供自动医疗诊断，不替代执业医师面诊。</p></section>
    </main>
  </div>
</template>

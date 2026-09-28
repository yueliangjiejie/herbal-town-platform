<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'

const store = useUserStore()
const route = useRoute()
const router = useRouter()
const townUrl = ((import.meta.env.VITE_TOWN_URL as string | undefined) || '/town').replace(/\/$/, '')
const isUser = computed(() => store.user?.role === 'user')
const menus = computed(() => {
  if (isUser.value) {
    return [
      ['/home', '首页'],
      ['/consultation', '智能问诊'],
      ['/diagnostics', '舌脉体质'],
      ['/knowledge', '知识检索'],
      ['/graph', '知识图谱'],
      ['/safety', '配伍校验'],
    ]
  }

  const items = [['/dashboard', '数据看板'], ['/consultation', '问诊管理'], ['/knowledge', '知识库'], ['/graph', '知识图谱']]
  if (['admin', 'doctor'].includes(store.user?.role || '')) items.push(['/reviews', '审核中心'])
  if (['admin', 'doctor'].includes(store.user?.role || '')) items.push(['/town-knowledge-reviews', '小镇知识卡审核'])
  items.push(['/city-templates', '城市模板'], ['/city-assets', '地图资产'], ['/food-memories', '药膳审核'], ['/food-medicinal-reviews', '106条审核台'])
  if (['admin', 'operator'].includes(store.user?.role || '')) items.push(['/model-settings', 'NPC 模型'])
  if (store.user?.role === 'admin') items.push(['/users', '用户管理'])
  items.push(['/safety', '安全规则'])
  return items
})
const activeMenuLabel = computed(() => menus.value.find(item => route.path === item[0])?.[1] || '导航')

function navigateTo(path: string) {
  router.push(path)
}

function backToTown() {
  window.location.href = `${townUrl}/`
}
</script>

<template>
  <div :class="['shell', isUser ? 'user-shell' : 'admin-shell']">
    <aside v-if="!isUser" class="sidebar">
      <div class="brand">
        <span class="seal">经</span>
        <div><b>仲景经方</b><small>辨证辅助平台</small></div>
      </div>
      <nav aria-label="主导航">
        <button v-for="m in menus" :key="m[0]" type="button" :class="{ active: route.path === m[0] }" @click="navigateTo(m[0])">
          {{ m[1] }}
        </button>
      </nav>
      <div class="boundary">仅供学习与辨证辅助<br />不替代医师诊断</div>
    </aside>

    <div class="main">
      <header>
        <div v-if="isUser" class="user-brand">
          <span class="seal">经</span>
          <b>仲景经方</b>
          <nav aria-label="用户导航">
            <button v-for="m in menus" :key="m[0]" type="button" :class="{ active: route.path === m[0] }" @click="navigateTo(m[0])">
              {{ m[1] }}
            </button>
          </nav>
        </div>
        <div class="mobile-nav">
          <el-dropdown trigger="click" @command="navigateTo">
            <el-button class="mobile-nav-trigger" plain aria-label="打开页面导航">
              {{ activeMenuLabel }}<span aria-hidden="true">⌄</span>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="m in menus" :key="m[0]" :command="m[0]" :class="{ 'is-current': route.path === m[0] }">
                  {{ m[1] }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
        <div class="profile">
          <el-button class="town-return" @click="backToTown">← 返回药膳小镇</el-button>
          <span class="profile-name">{{ store.user?.real_name }}</span>
          <el-tag effect="plain">{{ store.user?.role }}</el-tag>
          <el-button text @click="store.logout">退出</el-button>
        </div>
      </header>
      <main><router-view /></main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const townUrl = ((import.meta.env.VITE_TOWN_URL as string | undefined) || '/town').replace(/\/$/, '')
const showTownReturn = computed(() => ['/clinic', '/entry', '/clinic/entry'].includes(route.path))

function backToTown() {
  window.location.href = `${townUrl}/`
}
</script>

<template>
  <el-button v-if="showTownReturn" class="global-town-return" @click="backToTown">
    ← 返回药膳小镇首页
  </el-button>
  <router-view />
</template>

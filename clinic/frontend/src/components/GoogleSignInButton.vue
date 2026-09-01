<script setup lang="ts">
import { nextTick, onMounted, ref } from 'vue'

type GoogleCredentialResponse = { credential?: string }

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize(options: {
            client_id: string
            callback: (response: GoogleCredentialResponse) => void
          }): void
          renderButton(element: HTMLElement, options: Record<string, string | number>): void
        }
      }
    }
  }
}

const emit = defineEmits<{
  credential: [credential: string]
  error: [message: string]
}>()

const container = ref<HTMLElement | null>(null)
const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()

function loadGoogleIdentityScript() {
  if (window.google?.accounts.id) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Google 登录组件加载失败')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.dataset.googleIdentity = 'true'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Google 登录组件加载失败'))
    document.head.appendChild(script)
  })
}

onMounted(async () => {
  if (!clientId) return
  try {
    await loadGoogleIdentityScript()
    await nextTick()
    if (!window.google?.accounts.id || !container.value) throw new Error('Google 登录组件未就绪')
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: response => {
        if (response.credential) emit('credential', response.credential)
        else emit('error', '未获取到 Google 登录凭证')
      },
    })
    window.google.accounts.id.renderButton(container.value, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'left',
      width: Math.min(336, container.value.clientWidth || 336),
    })
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Google 登录组件加载失败')
  }
})
</script>

<template>
  <div v-if="clientId" ref="container" class="google-signin-button" aria-label="使用 Google 账号继续"></div>
</template>

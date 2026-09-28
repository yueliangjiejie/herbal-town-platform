import { createRouter, createWebHistory } from 'vue-router'
import { ElMessage } from 'element-plus'
import Landing from '../views/Landing.vue'
import Login from '../views/Login.vue'
import Register from '../views/Register.vue'
import Home from '../views/Home.vue'
import Consultation from '../views/Consultation.vue'
import Diagnostics from '../views/Diagnostics.vue'
import Knowledge from '../views/Knowledge.vue'
import Graph from '../views/Graph.vue'
import Safety from '../views/Safety.vue'
import Dashboard from '../views/Dashboard.vue'
import Users from '../views/Users.vue'
import Reviews from '../views/Reviews.vue'
import AppLayout from '../layouts/AppLayout.vue'
import TownPortal from '../views/TownPortal.vue'
import ClinicEntry from '../views/ClinicEntry.vue'
import CityTemplates from '../views/CityTemplates.vue'
import FoodMemories from '../views/FoodMemories.vue'
import CityAssets from '../views/CityAssets.vue'
import FoodMedicinalReviews from '../views/FoodMedicinalReviews.vue'
import TownBuiltinKnowledgeReviews from '../views/TownBuiltinKnowledgeReviews.vue'
import ModelSettings from '../views/ModelSettings.vue'

const clinicEntryPath = import.meta.env.BASE_URL.startsWith('/clinic') ? '/entry' : '/clinic/entry'

const routes = [
  { path: '/', component: Landing, meta: { public: true } },
  { path: '/login', component: Login, meta: { public: true } },
  { path: '/register', component: Register, meta: { public: true } },
  { path: '/town', component: TownPortal, meta: { public: true } },
  { path: '/clinic', component: ClinicEntry, meta: { public: true } },
  { path: clinicEntryPath, component: ClinicEntry, meta: { public: true } },
  { path: '/app', component: AppLayout, children: [
    { path: '/home', component: Home }, { path: '/consultation', component: Consultation },
    { path: '/diagnostics', component: Diagnostics }, { path: '/knowledge', component: Knowledge },
    { path: '/graph', component: Graph }, { path: '/safety', component: Safety },
    { path: '/dashboard', component: Dashboard, meta: { roles: ['admin','doctor','operator'] } },
    { path: '/users', component: Users, meta: { roles: ['admin'] } },
    { path: '/reviews', component: Reviews, meta: { roles: ['admin','doctor'] } },
    { path: '/city-templates', component: CityTemplates, meta: { roles: ['admin','doctor','operator'] } },
    { path: '/city-assets', component: CityAssets, meta: { roles: ['admin','doctor','operator'] } },
    { path: '/food-memories', component: FoodMemories, meta: { roles: ['admin','doctor','operator'] } },
    { path: '/food-medicinal-reviews', component: FoodMedicinalReviews, meta: { roles: ['admin','doctor','operator'] } },
    { path: '/town-knowledge-reviews', component: TownBuiltinKnowledgeReviews, meta: { roles: ['admin','doctor'] } },
    { path: '/model-settings', component: ModelSettings, meta: { roles: ['admin','operator'] } },
  ] },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]
const router = createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes })
router.beforeEach(to => {
  if (to.meta.public) return true
  const token = localStorage.getItem('token')
  if (!token) return { path: '/login', query: { redirect: to.fullPath } }
  const user = JSON.parse(localStorage.getItem('user') || 'null')
  const roles = to.meta.roles as string[] | undefined
  if (roles && !roles.includes(user?.role)) {
    ElMessage.error('当前账号没有审核权限，请使用管理员账号登录')
    return '/home'
  }
  return true
})
export default router

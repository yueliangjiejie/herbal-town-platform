<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import request from "../utils/request";

type ModelOption = { id: string; label: string };
type Provider = {
  id: string;
  label: string;
  models: ModelOption[];
  docs: string;
  url: string;
};
type Credential = {
  provider: string;
  model: string;
  last_four: string;
  active: boolean;
  validation_status: string;
  validated_at: string;
  updated_at: string;
};
type Audit = {
  action: string;
  provider: string;
  model: string;
  actor_id: number;
  result: string;
  detail: string;
  created_at: string;
};
type ModelState = {
  effective: { provider: string; model: string } | null;
  providers: Provider[];
  credentials: Credential[];
  audits: Audit[];
};

const state = ref<ModelState | null>(null);
const usage = ref<{ day: string; timezone: string; scenarios: Record<string, { requests: number; templates: number; reported_tokens: number; unknown_usage_requests: number }> } | null>(null);
const diagnosing = ref(false);
const diagnosticStatus = ref("");
const usageNames: Record<string, string> = { human_npc: "真人对话", npc_npc: "NPC 自主聊天", diagnostic: "探活诊断", knowledge_compile: "知识编译" };
const usageRows = computed(() => Object.entries(usage.value?.scenarios || {}).map(([scenario, values]) => ({ scenario: usageNames[scenario] || scenario, ...values })));
async function diagnose() {
  diagnosing.value = true;
  try {
    const response: any = await request.post("/town/admin/npc-readiness", {}, { timeout: 195000 });
    diagnosticStatus.value = response.data.model_generated && !response.data.degraded ? "NPC 模型探活通过" : "NPC 智能服务暂时降级";
    await load();
  } catch {
    diagnosticStatus.value = "NPC 诊断失败，请检查服务状态";
  } finally { diagnosing.value = false; }
}

const loading = ref(false);
const dialogOpen = ref(false);
const testing = ref(false);
const saving = ref(false);
const form = reactive({
  provider: "tencent-token-plan",
  model: "tc-code-latest",
  api_key: "",
  base_url: "",
});

const selectedProvider = computed(() =>
  state.value?.providers.find((item) => item.id === form.provider),
);
const modelOptions = computed(() => selectedProvider.value?.models || []);
const canSave = computed(() =>
  Boolean(form.provider && form.model && form.api_key.trim()),
);
const providerLabel = (provider: string) =>
  state.value?.providers.find((item) => item.id === provider)?.label ||
  provider;
const formatAuditTime = (value: string) => {
  if (!value) return "";
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const date = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized) ? normalized : normalized + "Z");
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("zh-CN", { hour12: false });
};

const actionLabel: Record<string, string> = {
  create: "新增",
  replace: "替换",
  test: "测试",
  switch: "切换到",
  switch_from: "切换前",
  delete: "删除",
};
const errorText = (error: any, fallback: string) =>
  error?.response?.data?.detail || error?.response?.data?.msg || fallback;

watch(
  () => form.provider,
  () => {
    if (!modelOptions.value.some((item) => item.id === form.model))
      form.model = modelOptions.value[0]?.id || "";
    form.base_url = selectedProvider.value?.url || "";
  },
);

async function load() {
  loading.value = true;
  try {
    const response: any = await request.get("/town/admin/model-settings");
    state.value = response.data;
    const usageResponse: any = await request.get("/town/admin/model-usage");
    usage.value = usageResponse.data;
  } finally {
    loading.value = false;
  }
}

function openModelDialog(credential?: Credential) {
  form.provider = credential?.provider || "tencent-token-plan";
  form.base_url = form.base_url || selectedProvider.value?.url || "";
  form.model =
    credential?.model ||
    state.value?.providers.find((item) => item.id === form.provider)?.models[0]
      ?.id ||
    "";
  form.api_key = "";
  dialogOpen.value = true;
}

function clearSecretInput() {
  form.api_key = "";
}

async function testConnection() {
  if (!form.api_key || !form.model)
    return ElMessage.warning("请先填写 API Key 并选择模型");
  testing.value = true;
  try {
    const response: any = await request.post(
      "/town/admin/model-credentials/test",
      form,
      { timeout: 30000 },
    );
    ElMessage.success(`连接成功，耗时 ${response.data.latency_ms}ms`);
  } catch (error: any) {
    ElMessage.error(
      errorText(error, "连接测试失败，请核对 Key、模型和账户额度"),
    );
  } finally {
    testing.value = false;
  }
}

async function saveModel() {
  if (!canSave.value) return ElMessage.warning("请填写 API Key 并选择模型");
  saving.value = true;
  try {
    await request.put("/town/admin/model-credentials", form, {
      timeout: 30000,
    });
    ElMessage.success("模型已安全保存并设为全站生效");
    dialogOpen.value = false;
    clearSecretInput();
    await load();
  } catch (error: any) {
    ElMessage.error(errorText(error, "保存失败，未写入生产凭证"));
  } finally {
    saving.value = false;
  }
}

async function activate(credential: Credential) {
  try {
    const { value: reason } = await ElMessageBox.prompt(
      `将全站 NPC 切换为 ${credential.model}，请填写原因`,
      "切换生产模型",
      { inputValidator: (value: string) => Boolean(value?.trim()) && value.length <= 80 || "请输入 1 至 80 字的原因" },
    );
    await request.post("/town/admin/model-settings", {
      provider: credential.provider,
      model: credential.model,
      reason,
    });
    ElMessage.success("全站 NPC 模型已切换");
    await load();
  } catch (error: any) {
    if (error !== "cancel" && error !== "close")
      ElMessage.error(errorText(error, "模型切换失败"));
  }
}

async function remove(credential: Credential) {
  try {
    await ElMessageBox.confirm(
      `确认删除 ${providerLabel(credential.provider)} 的凭证？删除后无法从系统恢复。`,
      "删除生产凭证",
      { type: "error", confirmButtonText: "确认删除" },
    );
    await request.delete(
      `/town/admin/model-credentials/${credential.provider}`,
    );
    ElMessage.success("模型凭证已删除");
    await load();
  } catch (error: any) {
    if (error !== "cancel" && error !== "close")
      ElMessage.error(errorText(error, "模型凭证删除失败"));
  }
}

onMounted(load);
</script>

<template>
  <div class="page model-page">
    <div class="page-head">
      <div>
        <span class="eyebrow">NPC 生产治理</span>
        <h1>模型</h1>
        <p>管理员配置一套全站共用模型。游客看不到、也不需要填写 API Key。</p>
      </div>
      <el-button :loading="loading" @click="load">刷新状态</el-button>
    </div>

    <el-card class="settings-card">
      <template #header><b>调用统计 · {{ usage?.day }} {{ usage?.timezone }}</b></template>
      <p>只记录调用元数据。未返回用量的请求单列，不能当作零消耗；统计从本版本启用时开始。自主聊天暂用本地剧情模板，付费预算为 0。</p>
      <el-table :data="usageRows">
        <el-table-column prop="scenario" label="场景" />
        <el-table-column prop="requests" label="供应商请求数（含重试）" />
        <el-table-column prop="templates" label="本地模板次数" />
        <el-table-column prop="reported_tokens" label="已报告 Token" />
        <el-table-column prop="unknown_usage_requests" label="用量未知请求" />
      </el-table>
      <el-button :loading="diagnosing" @click="diagnose">主动诊断 NPC</el-button>
      <span role="status">{{ diagnosticStatus }}</span>
    </el-card>

    <section class="custom-model-panel">
      <div>
        <h2>自定义模型</h2>
        <p>Key 只提交到服务端加密保存；页面不回显完整内容。</p>
      </div>
      <el-button type="primary" @click="openModelDialog()">添加模型</el-button>
    </section>

    <el-alert
      :title="
        state?.effective
          ? `当前全站生效：${providerLabel(state.effective.provider)} · ${state.effective.model}`
          : '尚未配置生产模型，NPC 将使用安全降级回答'
      "
      :type="state?.effective ? 'success' : 'warning'"
      :closable="false"
      show-icon
    />

    <el-card v-loading="loading" class="settings-card">
      <template #header><b>已保存模型</b></template>
      <el-table :data="state?.credentials || []" empty-text="尚未添加模型">
        <el-table-column label="供应商" min-width="220"
          ><template #default="scope">{{
            providerLabel(scope.row.provider)
          }}</template></el-table-column
        >
        <el-table-column prop="model" label="模型" min-width="190" />
        <el-table-column label="API Key" width="130"
          ><template #default="scope"
            >•••• {{ scope.row.last_four }}</template
          ></el-table-column
        >
        <el-table-column label="验证状态" width="130"
          ><template #default
            ><el-tag type="success">已验证</el-tag></template
          ></el-table-column
        >
        <el-table-column label="验证时间" min-width="180"
          ><template #default="scope">{{
            formatAuditTime(scope.row.validated_at)
          }}</template></el-table-column
        >
        <el-table-column label="操作" width="230" fixed="right">
          <template #default="scope">
            <el-button
              v-if="!scope.row.active"
              link
              type="primary"
              @click="activate(scope.row)"
              >启用</el-button
            >
            <el-tag v-else type="success" effect="plain">当前</el-tag>
            <el-button link @click="openModelDialog(scope.row)">替换</el-button>
            <el-button link type="danger" @click="remove(scope.row)"
              >删除</el-button
            >
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card class="settings-card">
      <template #header><b>最近操作审计</b></template>
      <el-table :data="state?.audits || []" empty-text="暂无操作记录">
        <el-table-column label="时间" min-width="180"
          ><template #default="scope">{{
            formatAuditTime(scope.row.created_at)
          }}</template></el-table-column
        >
        <el-table-column label="动作" width="90"
          ><template #default="scope">{{
            actionLabel[scope.row.action] || scope.row.action
          }}</template></el-table-column
        >
        <el-table-column label="供应商" min-width="180"
          ><template #default="scope">{{
            providerLabel(scope.row.provider)
          }}</template></el-table-column
        >
        <el-table-column prop="model" label="模型" min-width="170" />
        <el-table-column prop="result" label="结果" width="90" />
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogOpen"
      title="添加模型"
      width="min(640px, 94vw)"
      destroy-on-close
      @closed="clearSecretInput"
    >
      <el-form label-position="top" @submit.prevent="saveModel">
        <el-form-item label="供应商（仅支持 OpenAI 兼容协议）">
          <el-select v-model="form.provider" style="width: 100%">
            <el-option
              v-for="provider in state?.providers || []"
              :key="provider.id"
              :label="provider.label"
              :value="provider.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <template #label
            ><span class="field-label"
              ><span>API Key</span
              ><a
                v-if="selectedProvider"
                :href="selectedProvider.docs"
                target="_blank"
                rel="noopener noreferrer"
                >查看官方文档 ↗</a
              ></span
            ></template
          >
          <div class="key-row">
            <el-input
              v-model="form.api_key"
              type="password"
              show-password
              autocomplete="new-password"
              placeholder="输入生产 API Key"
              maxlength="512"
            /><el-button :loading="testing" @click="testConnection"
              >测试连接</el-button
            >
          </div>
          <p class="field-hint">
            不会写入浏览器存储、日志或前端构建；保存时会再次验证连接，成功后仅显示末四位。
          </p>
        </el-form-item>
        <el-form-item label="模型名称">
          <el-select v-model="form.model" filterable style="width: 100%"
            ><el-option
              v-for="model in modelOptions"
              :key="model.id"
              :label="model.label"
              :value="model.id"
          /></el-select>
        </el-form-item>
        <el-form-item label="接口地址">
          <el-input
            v-model="form.base_url"
            placeholder="已按供应商预填官方地址；如使用订阅专用端点可修改"
            clearable
          />
          <div class="field-hint">
            已预填该供应商的官方地址。若你的账户使用订阅制或专用网关（如智谱
            Coding Plan），请以供应商控制台公布的地址为准修改后测试。
          </div>
        </el-form-item>
      </el-form>
      <template #footer
        ><el-button @click="dialogOpen = false">取消</el-button
        ><el-button
          type="primary"
          :disabled="!canSave"
          :loading="saving"
          @click="saveModel"
          >保存并应用</el-button
        ></template
      >
    </el-dialog>
  </div>
</template>

<style scoped>
.model-page {
  max-width: 1180px;
}
.custom-model-panel {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin: 18px 0;
  padding: 24px;
  border: 1px solid #e7e2d8;
  border-radius: 14px;
  background: #fff;
}
.custom-model-panel h2 {
  margin: 0 0 6px;
  font-size: 20px;
}
.custom-model-panel p,
.field-hint {
  margin: 0;
  color: #72706a;
  font-size: 13px;
}
.settings-card {
  margin-top: 18px;
}
.field-label {
  display: flex;
  justify-content: space-between;
  width: 100%;
}
.field-label a {
  color: var(--el-color-primary);
  text-decoration: none;
  font-weight: 400;
}
.key-row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  width: 100%;
}
.field-hint {
  margin-top: 8px;
}
@media (max-width: 640px) {
  .custom-model-panel {
    align-items: flex-start;
    flex-direction: column;
  }
  .key-row {
    grid-template-columns: 1fr;
  }
}
</style>

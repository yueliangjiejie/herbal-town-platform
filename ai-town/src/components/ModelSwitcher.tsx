import { useEffect, useRef, useState } from 'react';
import { useAction, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { TIER_LABEL, type ModelPreset } from '../../convex/modelPresets';

const VENDOR_ORDER = ['OpenCode Zen', '智谱', 'TokenDance', 'DeepSeek'] as const;

/** 与经方医馆后端 require_roles("admin", "operator") 对齐的角色白名单。 */
const CAN_MANAGE_ROLES = ['admin', 'operator'];

function readClinicIdentity(): { token: string; role?: string; name?: string } {
  const token = localStorage.getItem('token') ?? '';
  let role: string | undefined;
  let name: string | undefined;
  try {
    const user = JSON.parse(localStorage.getItem('user') ?? 'null') as
      | { role?: string; real_name?: string; username?: string }
      | null;
    role = typeof user?.role === 'string' ? user.role : undefined;
    name = user?.real_name || user?.username || undefined;
  } catch {
    // localStorage 内容不可信时仅视为未登录，真实校验在 Convex 验签。
  }
  return { token, role, name };
}

/**
 * 对话页面的"一键换模型"按钮。
 * 读取 llmSettings.current（生效模型 + 预设清单 + 密钥可用性），
 * 点击预设写入 llmSettings.setActive，下一个 LLM 请求即使用新模型，
 * 无需重新部署。切换是全局的：影响所有 NPC 与访客对话。
 */
export function ModelSwitcher() {
  const current = useQuery(api.llmSettings.current);
  const requestSwitch = useAction(api.llmSettings.requestSwitch);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  // 登录态只在打开下拉时读取一次，避免 localStorage 变化不触发重渲染。
  const [identity, setIdentity] = useState(() => readClinicIdentity());

  useEffect(() => {
    if (open) setIdentity(readClinicIdentity());
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDocClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  if (!current) return null;

  const canManage = !!identity.token && CAN_MANAGE_ROLES.includes(identity.role ?? '');

  const isAvailable = (preset: ModelPreset) => {
    switch (preset.provider) {
      case 'deepseek':
        return current.keyStatus.deepseek;
      case 'zhipu':
        return current.keyStatus.zhipu;
      case 'custom':
        return current.keyStatus.zen;
      case 'tokendance':
        return current.keyStatus.tokendance;
    }
  };

  const activePreset = current.override
    ? current.presets.find((p) => p.presetId === current.override!.presetId)
    : undefined;
  const currentLabel = activePreset
    ? activePreset.label
    : current.override
      ? current.override.chatModel
      : `默认 · ${current.effective.model}`;

  const onPick = async (preset: ModelPreset) => {
    if (!canManage || !isAvailable(preset) || pending) return;
    setPending(preset.presetId);
    setError('');
    try {
      await requestSwitch({ presetId: preset.presetId, token: identity.token });
      setOpen(false);
    } catch (e) {
      setError(String((e as Error)?.message ?? e));
    } finally {
      setPending(null);
    }
  };

  return (
    <div ref={rootRef} className="pointer-events-auto relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="切换对话模型"
        className="flex items-center gap-1.5 border border-amber-300/70 bg-emerald-950/90 px-3 py-2 text-sm font-bold text-amber-100 shadow-lg transition hover:bg-emerald-900"
      >
        <span aria-hidden>🧠</span>
        <span className="max-w-[180px] truncate">模型：{currentLabel}</span>
        <span aria-hidden className="text-xs opacity-70">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 max-h-[70vh] w-80 overflow-y-auto border border-amber-300/70 bg-emerald-950 p-3 text-left shadow-2xl">
          <p className="mb-2 text-xs leading-snug text-white/70">
            {canManage
              ? '切换后立即对全站 NPC 与访客对话生效，无需重新部署。'
              : '模型切换仅限管理员 / 运营：请先用经方医馆管理员账号登录平台。'}
          </p>
          {VENDOR_ORDER.map((vendor) => {
            const presets = current.presets.filter((p) => p.vendor === vendor);
            if (presets.length === 0) return null;
            return (
              <div key={vendor} className="mb-3 last:mb-0">
                <div className="mb-1 text-xs font-bold uppercase tracking-wide text-amber-200/80">
                  {vendor}
                </div>
                <div className="space-y-1">
                  {presets.map((preset) => {
                    const available = isAvailable(preset) && canManage;
                    const isActive = current.override
                      ? current.override.presetId === preset.presetId
                      : false;
                    return (
                      <button
                        key={preset.presetId}
                        type="button"
                        disabled={!available || pending !== null}
                        onClick={() => void onPick(preset)}
                        className={`w-full rounded border px-2 py-1.5 text-left text-sm transition ${
                          isActive
                            ? 'border-amber-300 bg-emerald-800 text-amber-100'
                            : 'border-white/10 bg-white/5 text-white hover:bg-white/10'
                        } ${!available ? 'cursor-not-allowed opacity-40' : ''}`}
                      >
                        <span className="flex items-center gap-2">
                          <span className="flex-grow font-semibold">{preset.label}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              preset.tier === 'free'
                                ? 'bg-emerald-600/80 text-white'
                                : 'bg-amber-500/80 text-emerald-950'
                            }`}
                          >
                            {TIER_LABEL[preset.tier]}
                          </span>
                          {isActive && <span aria-hidden>✓</span>}
                        </span>
                        <span className="mt-0.5 block text-xs text-white/60">
                          {!canManage
                            ? '需要管理员 / 运营账号'
                            : !isAvailable(preset)
                              ? '密钥未配置，暂不可选'
                              : pending === preset.presetId
                                ? '切换中…'
                                : preset.note}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {error && (
            <p role="alert" className="mt-2 rounded bg-red-900/60 px-2 py-1 text-xs text-red-100">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';

type Challenge = {
  challenge_id: 'autumn-2026';
  title: string;
  price_label: string;
  benefits: string[];
  notice: string;
  registered?: boolean;
};

const env = import.meta.env as unknown as Record<string, string | undefined>;
const API_BASE = (env.VITE_TCM_API_URL ?? '/api').replace(/\/$/, '');
const CLINIC_BASE = (env.VITE_CLINIC_URL ?? '/clinic').replace(/\/$/, '');

class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem('token');
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const payload = await response.json().catch(() => ({})) as { data?: T; msg?: string };
  if (!response.ok || !payload.data) {
    throw new ApiError(payload.msg ?? `请求失败（${response.status}）`, response.status);
  }
  return payload.data as T;
}

const INTENT_DRAFT_KEY = 'seasonal-challenge-intent-draft';

export default function SeasonalChallengePanel() {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [contact, setContact] = useState('');

  useEffect(() => {
    // 登录跳转回来时恢复之前填写的意向草稿，避免用户重复输入
    try {
      const draft = JSON.parse(sessionStorage.getItem(INTENT_DRAFT_KEY) ?? 'null') as { contact?: string; consent?: boolean } | null;
      if (draft?.contact) setContact(draft.contact);
      if (draft?.consent) setConsent(true);
    } catch {
      sessionStorage.removeItem(INTENT_DRAFT_KEY);
    }
    const path = localStorage.getItem('token') ? '/town/seasonal-challenge/intent' : '/town/seasonal-challenge';
    request<Challenge>(path).then(setChallenge).catch((error) => {
      if (error instanceof ApiError && error.status === 401) {
        localStorage.removeItem('token'); localStorage.removeItem('user');
        request<Challenge>('/town/seasonal-challenge').then(setChallenge).catch(() => undefined);
        setNotice('登录已过期，请重新登录后登记。');
        return;
      }
      // 页面已有同版本的公开活动信息；读取失败不应把登记入口误报为不可用。
      if (localStorage.getItem('token')) {
        setNotice('暂时无法读取你的登记状态；仍可重新提交，系统会自动更新原记录。');
      }
    });
  }, []);

  async function register() {
    if (!consent) {
      setNotice('请先确认：本次仅登记意向，不会扣款。');
      return;
    }
    if (!contact.trim()) {
      setNotice('请填写手机号或邮箱，以便正式开放前通知你确认。');
      return;
    }
    if (!localStorage.getItem('token')) {
      // 未登录：先暂存草稿，登录回来自动回填
      sessionStorage.setItem(INTENT_DRAFT_KEY, JSON.stringify({ contact: contact.trim(), consent: true }));
      window.location.href = `${CLINIC_BASE}/login?redirect=${encodeURIComponent('/town/')}&source=seasonal-challenge`;
      return;
    }
    setBusy(true);
    try {
      const data = await request<Challenge>('/town/seasonal-challenge/intent', {
        method: 'POST',
        body: JSON.stringify({ challenge_id: 'autumn-2026', consent: true, contact: contact.trim() }),
      });
      setChallenge(data);
      sessionStorage.removeItem(INTENT_DRAFT_KEY);
      setNotice('已登记。正式开放前，我们会通过你留下的手机号或邮箱邀请你确认。');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        localStorage.removeItem('token'); localStorage.removeItem('user');
        sessionStorage.setItem(INTENT_DRAFT_KEY, JSON.stringify({ contact: contact.trim(), consent: true }));
        setNotice('登录已过期，正在前往登录页（已保留你填写的内容）。');
        window.setTimeout(() => { window.location.href = `${CLINIC_BASE}/login?redirect=${encodeURIComponent('/town/')}&source=seasonal-challenge`; }, 500);
        return;
      }
      setNotice(error instanceof Error ? error.message : '登记失败，请稍后再试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="seasonal-challenge" aria-label="季节主题挑战意向测试">
      <div>
        <span className="town-kicker">SEASONAL CHALLENGE · 意向测试</span>
        <h2>{challenge?.title ?? '2026 秋季本草药膳漫游挑战'}</h2>
        <p>首发面向中国大陆中文用户。用一季时间完成城市漫游、节气学习与个人记录。</p>
        <ul>{(challenge?.benefits ?? ['季节主题城市漫游任务（研习地图打卡）', '已审核节气与药膳学习卡', '个人挑战记录与 NPC 学习足迹', '单元学习纪念卡（规划中，上线后开放）']).map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
      <div className="seasonal-challenge-cta">
        <strong>{challenge?.price_label ?? '¥39/季'}</strong>
        <small>{challenge?.notice ?? '意向测试：当前未开放支付，不会扣款、不创建订单。'}</small>
        {!challenge?.registered && <input type="text" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="中国大陆手机号或邮箱" aria-label="通知联系方式" />}
        {!challenge?.registered && <label><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />我理解当前不会扣款，并同意仅用此联系方式接收本挑战开放通知</label>}
        <small className="seasonal-privacy">联系方式仅用于开放通知与意向统计，不作其他用途、不对外提供；通知发送完成后不再使用。如需撤回登记或删除联系方式，可通过页面底部 GitHub 仓库联系项目维护者处理。</small>
        <button type="button" disabled={busy || challenge?.registered} onClick={() => { void register(); }}>
          {challenge?.registered ? '已登记意向' : busy ? '登记中…' : localStorage.getItem('token') ? '登记付费意向' : '登录后登记'}
        </button>
        {notice && <p role="status">{notice}</p>}
      </div>
    </section>
  );
}

import { useEffect, useState } from 'react';

type FoodMemory = {
  id: number;
  hometown: string;
  province: string;
  title: string;
  story: string;
  ingredients: string[];
  steps: string;
  season_term: string;
  photo_paths: string[];
  status_label?: string;
  published_at?: string | null;
  safety_notice: string;
};

type ProvinceCount = { name: string; count: number };

const API_BASE = ((import.meta.env as unknown as Record<string, string | undefined>).VITE_TCM_API_URL ?? 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const CLINIC_BASE = ((import.meta.env as unknown as Record<string, string | undefined>).VITE_CLINIC_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const MEDIA_BASE = API_BASE.endsWith('/api') ? API_BASE.slice(0, -4) : API_BASE;

async function readEnvelope<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem('token');
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers ?? {}) },
  });
  const payload = await response.json().catch(() => ({})) as { data?: T; msg?: string };
  if (response.status === 401) throw new Error('登录已失效，请重新登录后提交');
  if (!response.ok) throw new Error(payload.msg ?? `请求失败（${response.status}）`);
  return payload.data as T;
}

function formatDate(value?: string | null) {
  if (!value) return '';
  return new Intl.DateTimeFormat('zh-CN', { month: '2-digit', day: '2-digit' }).format(new Date(value));
}

export default function FoodMemoryPanel() {
  const [items, setItems] = useState<FoodMemory[]>([]);
  const [provinces, setProvinces] = useState<ProvinceCount[]>([]);
  const [selectedProvince, setSelectedProvince] = useState('');
  const [hometown, setHometown] = useState('');
  const [province, setProvince] = useState('广西壮族自治区');
  const [title, setTitle] = useState('');
  const [story, setStory] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [steps, setSteps] = useState('');
  const [seasonTerm, setSeasonTerm] = useState('');
  const [shareConsent, setShareConsent] = useState(false);
  const [photoPaths, setPhotoPaths] = useState<string[]>([]);
  const [notice, setNotice] = useState('记录一道家乡药膳，先保存，再提交运营审核。');
  const [formNotice, setFormNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const query = selectedProvince ? `?province=${encodeURIComponent(selectedProvince)}` : '';
    readEnvelope<{ items: FoodMemory[]; provinces: ProvinceCount[] }>(`/town/food-memories/published${query}`)
      .then((data) => { setItems(data.items); setProvinces(data.provinces ?? []); })
      .catch(() => setNotice('公开记录暂时无法加载，请稍后再试。'));
  }, [selectedProvince]);

  function requireLogin() {
    if (localStorage.getItem('token')) return true;
    setFormNotice('发布药膳记录需要先登录；你仍可浏览已审核记录。');
    window.setTimeout(() => { window.location.href = `${CLINIC_BASE}/login?redirect=${encodeURIComponent('/town/')}`; }, 350);
    return false;
  }

  async function uploadPhotos(event: React.ChangeEvent<HTMLInputElement>) {
    if (!requireLogin()) return;
    const files = Array.from(event.target.files ?? []).slice(0, 3 - photoPaths.length);
    if (!files.length) return;
    setBusy(true);
    try {
      const uploaded: string[] = [];
      for (const file of files) {
        const form = new FormData();
        form.append('file', file);
        const token = localStorage.getItem('token');
        const response = await fetch(`${API_BASE}/upload`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
        const payload = await response.json() as { data?: { path?: string }; msg?: string };
        if (!response.ok || !payload.data?.path) throw new Error(payload.msg ?? '图片上传失败');
        uploaded.push(payload.data.path);
      }
      setPhotoPaths((previous) => [...previous, ...uploaded].slice(0, 3));
      setFormNotice(`已上传 ${uploaded.length} 张图片；提交时会一并进入人工审核。`);
    } catch (error) {
      setFormNotice(error instanceof Error ? error.message : '图片上传失败');
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requireLogin() || busy) return;
    setFormNotice('');
    if (!shareConsent) {
      setFormNotice('提交前请确认内容和图片可以公开分享。');
      return;
    }
    setBusy(true);
    try {
      const created = await readEnvelope<FoodMemory>('/town/food-memories', {
        method: 'POST',
        body: JSON.stringify({
          hometown: hometown.trim(),
          province: province.trim(),
          title: title.trim(),
          story: story.trim(),
          ingredients: ingredients.split(/[，,、\n]/).map((item) => item.trim()).filter(Boolean),
          steps: steps.trim(),
          season_term: seasonTerm.trim(),
          photo_paths: photoPaths,
          source_note: '用户家乡饮食记忆，待运营核对',
          share_consent: shareConsent,
        }),
      });
      await readEnvelope<FoodMemory>(`/town/food-memories/${created.id}/submit`, { method: 'POST' });
      try {
        await readEnvelope(`/town/tasks/food-memory-share/progress`, { method: 'POST', body: JSON.stringify({ progress: 1 }) });
        window.dispatchEvent(new CustomEvent('town-progress-updated'));
        setFormNotice('已提交运营审核，并记入“家乡药膳”投稿自评任务；这不代表内容已审核通过。');
      } catch {
        setFormNotice('已提交运营审核；学习积分暂未同步，不影响本次提交。');
      }
      setHometown(''); setTitle(''); setStory(''); setIngredients(''); setSteps(''); setSeasonTerm(''); setShareConsent(false); setPhotoPaths([]);
    } catch (error) {
      setFormNotice(error instanceof Error ? error.message : '提交失败，请检查内容。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="food-memory-panel" aria-label="家乡药膳记录">
      <div className="food-memory-head">
        <div>
          <span className="town-kicker">HOMETOWN FOOD · 家乡药膳</span>
          <h2>把一顿家宴，留在本草小镇</h2>
          <p role="status">{notice}</p>
        </div>
        <span className="food-memory-rule">公开内容均需人工审核</span>
      </div>
      <div className="food-memory-grid">
        <form className="food-memory-form" onSubmit={(event) => { void submit(event); }}>
          <label>家乡城市<input value={hometown} onChange={(event) => setHometown(event.target.value)} required maxLength={64} placeholder="例如：南宁、桂林" /></label>
          <label>省 / 地区<input value={province} onChange={(event) => setProvince(event.target.value)} maxLength={64} /></label>
          <label>药膳名称<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} placeholder="例如：外婆的八角鸡汤" /></label>
          <label>家乡故事<textarea value={story} onChange={(event) => setStory(event.target.value)} rows={3} maxLength={2000} placeholder="记录谁做、何时吃、与家乡有什么关系" /></label>
          <label>主要食材<textarea value={ingredients} onChange={(event) => setIngredients(event.target.value)} rows={2} maxLength={500} placeholder="用逗号分隔，例如：鸡肉、八角、生姜" /></label>
          <label>制作步骤<textarea value={steps} onChange={(event) => setSteps(event.target.value)} rows={3} maxLength={3000} placeholder="记录家常做法，不填写治疗或功效保证" /></label>
          <label>节气 / 场景<input value={seasonTerm} onChange={(event) => setSeasonTerm(event.target.value)} maxLength={32} placeholder="例如：立冬、家庭聚餐" /></label>
          <label>美食图片（最多 3 张）<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { void uploadPhotos(event); }} disabled={busy || photoPaths.length >= 3} /></label>
          {photoPaths.length > 0 && <div className="food-memory-photo-preview">{photoPaths.map((path) => <img key={path} src={`${MEDIA_BASE}${path}`} alt="待审核的家乡药膳" />)}</div>}
          <label className="food-memory-consent"><input type="checkbox" checked={shareConsent} onChange={(event) => setShareConsent(event.target.checked)} />我拥有文字与图片的分享权，同意审核通过后公开展示</label>
          <button className="food-memory-submit" type="submit" disabled={busy}>{busy ? '提交中…' : '保存并提交审核'}</button>
          {formNotice && <small className="food-memory-form-notice" role="status">{formNotice}</small>}
          <small>仅分享饮食与地方文化，不构成诊断、处方或治疗建议；请勿填写个人健康资料。</small>
        </form>
        <div className="food-memory-feed">
          <div className="food-memory-feed-title"><span>已审核记录</span><small>{items.length} 条公开内容</small></div>
          <div className="food-memory-provinces" aria-label="按省份浏览">
            <button type="button" className={!selectedProvince ? 'active' : ''} onClick={() => setSelectedProvince('')}>全部</button>
            {provinces.map((item) => <button type="button" className={selectedProvince === item.name ? 'active' : ''} key={item.name} onClick={() => setSelectedProvince(item.name)}>{item.name} · {item.count}</button>)}
          </div>
          <div className="food-memory-feed-list" aria-live="polite">
          {items.length ? items.map((item) => (
            <article key={item.id} className="food-memory-card">
              <div className="food-memory-card-meta"><span>{item.province ? `${item.province} · ` : ''}{item.hometown}</span><small>{formatDate(item.published_at)}</small></div>
              <h3>{item.title}</h3>
              {item.story && <p>{item.story}</p>}
              {item.photo_paths.length > 0 && <div className="food-memory-card-photos">{item.photo_paths.map((path) => <img key={path} src={`${MEDIA_BASE}${path}`} alt={`${item.title}美食图片`} loading="lazy" />)}</div>}
              <div className="food-memory-ingredients">{item.ingredients.slice(0, 6).map((ingredient) => <span key={ingredient}>{ingredient}</span>)}</div>
              <small className="food-memory-safety">{item.safety_notice}</small>
            </article>
          )) : <div className="food-memory-empty"><strong>第一道家乡药膳，等你来记录</strong><p>审核通过后，内容才会进入公开小镇和后续城市像素名片。</p></div>}
          </div>
        </div>
      </div>
    </section>
  );
}

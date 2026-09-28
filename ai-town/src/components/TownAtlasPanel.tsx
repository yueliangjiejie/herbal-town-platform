import { useEffect, useMemo, useState } from 'react';
import {
  MAP_CONNECTIONS,
  SCENE_KNOWLEDGE_IDS,
  TOWN_LANDMARK_GUIDES,
  TOWN_NPCS,
  TOWN_SCENES,
  TOWN_TASKS,
  TOWN_UNITS,
  TownKnowledgeCard,
  TownTask,
} from '../townData.ts';

type ProgressItem = TownTask & { progress: number; completed: boolean; completed_at?: string | null };
type UnitProgress = { id: string; title: string; description: string; taskIds: string[]; completed_count: number; total_count: number; completed: boolean };
type SeasonalCard = { title: string; summary: string; foods: string[]; dish_name: string | null; safety_notice: string; page_url: string; review_status: 'approved'; reviewed_by: string; reviewed_at: string };
type ProgressState = { solar_term: string; completed_count: number; total_count: number; percent: number; points: number; units?: UnitProgress[]; items: ProgressItem[] };

const API_BASE = (import.meta.env.VITE_TCM_API_URL as string | undefined) ?? 'http://127.0.0.1:8000/api';
const STORAGE_KEY = 'herbal-town-learning-progress-v1';

// 节气以后端为唯一权威（/town/public/solar-term，多年份数据文件），前端不再维护本地对照表。
function localUnitProgress(items: ProgressItem[]): UnitProgress[] {
  const doneById = new Map(items.map((item) => [item.id, item.completed]));
  return TOWN_UNITS.map((unit) => {
    const doneCount = unit.taskIds.filter((taskId) => doneById.get(taskId)).length;
    return { id: unit.id, title: unit.title, description: unit.description, taskIds: unit.taskIds, completed_count: doneCount, total_count: unit.taskIds.length, completed: doneCount === unit.taskIds.length };
  });
}

function displayName(): string {
  try {
    const user = JSON.parse(localStorage.getItem('user') ?? 'null') as { real_name?: string } | null;
    return user?.real_name?.trim() || '小镇学员';
  } catch {
    return '小镇学员';
  }
}

// 用 canvas 绘制纪念卡并下载 PNG（与页面 DOM 卡片同款版式）
function drawMemorialCard(unit: UnitProgress, name: string, term: string, date: string): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 450;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const background = g.createLinearGradient(0, 0, 800, 450);
  background.addColorStop(0, '#f7ecd2');
  background.addColorStop(1, '#eddfb8');
  g.fillStyle = background;
  g.fillRect(0, 0, 800, 450);
  g.strokeStyle = '#b98a3e';
  g.lineWidth = 8;
  g.strokeRect(14, 14, 772, 422);
  g.textAlign = 'center';
  g.fillStyle = '#8a5a1e';
  g.font = '600 20px system-ui, sans-serif';
  g.fillText('HERBAL TOWN · 学习纪念', 400, 84);
  g.fillStyle = '#5a3a10';
  g.font = '900 72px "Noto Serif SC", "Songti SC", serif';
  g.fillText(unit.title, 400, 196);
  g.fillStyle = '#3c2a12';
  g.font = '400 26px system-ui, sans-serif';
  g.fillText(`${name} 完成本单元 ${unit.total_count} 项研习任务`, 400, 268);
  g.fillStyle = 'rgba(90, 58, 16, .82)';
  g.font = '400 20px system-ui, sans-serif';
  g.fillText(`${term} · ${date}`, 400, 324);
  g.fillStyle = 'rgba(90, 58, 16, .6)';
  g.font = '400 15px system-ui, sans-serif';
  g.fillText('文化学习记录，不构成诊断、处方或个体化用药建议', 400, 404);
  return canvas;
}

const demoProgress = (): ProgressState => {
  const saved = localStorage.getItem(STORAGE_KEY);
  const values = saved ? (JSON.parse(saved) as Record<string, number>) : {};
  const items = TOWN_TASKS.map((task) => ({ ...task, progress: Math.min(values[task.id] ?? 0, task.target), completed: (values[task.id] ?? 0) >= task.target }));
  const completed = items.filter((item) => item.completed).length;
  return { solar_term: '', completed_count: completed, total_count: items.length, percent: Math.round((completed / items.length) * 100), points: items.filter((item) => item.completed).reduce((total, item) => total + item.points, 0), units: localUnitProgress(items), items };
};

async function apiData<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem('token');
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers ?? {}) } });
  if (!response.ok) {
    throw Object.assign(new Error(`town api ${response.status}`), { status: response.status });
  }
  const payload = (await response.json()) as { data: T };
  return payload.data;
}

// 进度同步状态：cloud=云端为准；guest=游客（本机）；expired=登录过期（已清理本地凭证）；error=同步失败
type SyncState = 'loading' | 'cloud' | 'guest' | 'expired' | 'error';

export default function TownAtlasPanel({ onClinicEntry }: { onClinicEntry: (sceneId: string) => void }) {
  const [activeSceneId, setActiveSceneId] = useState('herb-garden');
  const [progress, setProgress] = useState<ProgressState>(() => demoProgress());
  const [knowledgeCards, setKnowledgeCards] = useState<TownKnowledgeCard[]>([]);
  const [solarTerm, setSolarTerm] = useState('');
  const [seasonalCard, setSeasonalCard] = useState<SeasonalCard | null>(null);
  const [seasonalNotice, setSeasonalNotice] = useState('');
  const [syncState, setSyncState] = useState<SyncState>(() => (localStorage.getItem('token') ? 'loading' : 'guest'));
  const [notice, setNotice] = useState(() => {
    if (localStorage.getItem('token')) return '正在读取此账号保存的进度。';
    return localStorage.getItem(STORAGE_KEY) ? '已读取此浏览器上次保存的自评记录。' : '此浏览器还没有本机自评记录。';
  });
  const [busyTask, setBusyTask] = useState<string>();

  const activeScene = TOWN_SCENES.find((scene) => scene.id === activeSceneId) ?? TOWN_SCENES[0];
  const activeGuide = TOWN_LANDMARK_GUIDES[activeScene.id];
  const sceneNpcs = useMemo(() => TOWN_NPCS.filter((npc) => npc.sceneId === activeScene.id), [activeScene.id]);
  const sceneCards = useMemo(() => {
    const cardIds = new Set(SCENE_KNOWLEDGE_IDS[activeScene.id] ?? []);
    return knowledgeCards.filter((card) => card.review_status === 'approved' && card.reviewed_by && card.reviewed_at && cardIds.has(card.id));
  }, [activeScene.id, knowledgeCards]);
  const sceneTasks = progress.items.filter((task) => task.sceneId === activeScene.id);
  const units = progress.units ?? [];
  const completedUnits = units.filter((unit) => unit.completed);
  const solarTermLabel = solarTerm || progress.solar_term || '四时轮转';

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/town/public/solar-term`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`solar term ${response.status}`))))
      .then((payload: { data?: { solar_term?: string; seasonal_card?: SeasonalCard | null; seasonal_notice?: string } }) => {
        if (cancelled) return;
        if (payload.data?.solar_term) setSolarTerm(payload.data.solar_term);
        // 只展示后端判定为已审核的当令卡；无卡时展示可解释降级文案
        if (payload.data?.seasonal_card?.review_status === 'approved' && payload.data.seasonal_card.reviewed_by && payload.data.seasonal_card.reviewed_at) setSeasonalCard(payload.data.seasonal_card);
        else if (payload.data?.seasonal_notice) setSeasonalNotice(payload.data.seasonal_notice);
      })
      .catch(() => { /* 节气接口不可用时回退到进度数据或占位文案 */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/town/public/knowledge-cards`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`knowledge cards ${response.status}`))))
      .then((payload: { data?: { cards?: TownKnowledgeCard[] } }) => {
        setKnowledgeCards((payload.data?.cards ?? []).filter((card) => card.review_status === 'approved' && card.reviewed_by && card.reviewed_at));
      })
      .catch(() => setKnowledgeCards([]));
  }, []);

  useEffect(() => {
    const refresh = () => {
      if (!localStorage.getItem('token')) {
        setSyncState('guest');
        setProgress(demoProgress());
        setNotice(localStorage.getItem(STORAGE_KEY) ? '已读取此浏览器上次保存的自评记录。' : '此浏览器还没有本机自评记录。');
        return;
      }
      apiData<ProgressState>('/town/progress')
        .then((data) => {
          setSyncState('cloud');
          setProgress(data);
          setNotice('已读取此账号的云端自评进度；打开网页不会自动完成任务。');
        })
        .catch((error: unknown) => {
          const status = (error as { status?: number })?.status;
          if (status === 401) {
            // 登录过期：清理本地凭证并切回游客态，绝不把过期会话下的本机数据冒充云端进度
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            setSyncState('expired');
            setProgress(demoProgress());
            setNotice('登录已过期，已切换为游客模式；重新登录后可继续同步云端进度。');
          } else {
            // 同步失败：展示本机数据但暂停打卡落盘，避免本机缓存与云端进度继续分叉
            setSyncState('error');
            setNotice('学习进度暂未同步，打卡已暂停；请检查网络后重试，登录状态下不会误记到本机。');
          }
        });
    };
    refresh();
    window.addEventListener('town-progress-updated', refresh);
    return () => window.removeEventListener('town-progress-updated', refresh);
  }, []);

  function resetLocalProgress() {
    localStorage.removeItem(STORAGE_KEY);
    setProgress(demoProgress());
    setNotice('本机进度已重置归零；登录后打卡会直接同步云端。');
  }

  function selectScene(sceneId: string) {
    setActiveSceneId(sceneId);
    const scene = TOWN_SCENES.find((item) => item.id === sceneId);
    if (scene) setNotice(`${scene.name}：${scene.description}`);
  }

  function saveMemorialCard(unit: UnitProgress, term: string) {
    const canvas = drawMemorialCard(unit, displayName(), term, new Date().toLocaleDateString('zh-CN'));
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `药膳小镇-${unit.title}-纪念卡.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }, 'image/png');
  }

  async function completeTask(taskId: string) {
    if (busyTask) return;
    const task = TOWN_TASKS.find((item) => item.id === taskId);
    if (!task) return;
    setBusyTask(taskId);
    try {
      if (localStorage.getItem('token')) {
        const data = await apiData<ProgressState>(`/town/tasks/${taskId}/progress`, { method: 'POST', body: JSON.stringify({ progress: task.target }) });
        setProgress(data);
        setSyncState('cloud');
        setNotice(`已记录「${task.title}」自评打卡；这不代表知识掌握或内容审核通过。`);
      } else {
        const values = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, number>;
        values[taskId] = task.target;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
        setProgress(demoProgress());
        setNotice(`已在本机记录「${task.title}」自评打卡；这不代表知识掌握或内容审核通过。`);
      }
    } catch (error) {
      const status = (error as { status?: number })?.status;
      if (status === 401) {
        // 登录过期：清理凭证切回游客态，本次打卡不落盘
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        setSyncState('expired');
        setProgress(demoProgress());
        setNotice('登录已过期，本次打卡未记录；已切换为游客模式，重新登录后打卡会直接同步云端。');
      } else {
        // 关键修复：云端失败不再静默写本机，防止本机缓存与云端进度分叉污染
        setSyncState('error');
        setNotice(`云端同步失败，「${task.title}」本次未记录；请检查网络后重试。`);
      }
    } finally {
      setBusyTask(undefined);
    }
  }

  return (
    <section className="town-atlas" aria-label="本草小镇地图与学习进度">
      <div className="town-atlas-head">
        <div>
          <span className="town-kicker">HERBAL ATLAS · 研习地图</span>
          <h2>本草小镇 · 五处学习地标</h2>
          <p>{notice}</p>
          <small className="town-progress-explainer">{syncState === 'loading' ? '正在读取账号云端进度。' : `${syncState === 'cloud' ? '显示此账号云端' : '本机记录保存在此浏览器'}自评进度；打开网页不会自动完成任务，自评点不代表知识掌握或内容审核通过。`}</small>
        </div>
        <div className="town-progress-summary" title="当前学习进度">
          <span>{solarTermLabel}</span>
          <strong>{progress.percent}%</strong>
          <small>{progress.completed_count}/{progress.total_count} 任务 · {progress.points} 自评点 · {syncState === 'cloud' ? '云端记录' : syncState === 'loading' ? '正在同步' : '本机记录'}</small>
          {syncState !== 'cloud' && syncState !== 'loading' && localStorage.getItem(STORAGE_KEY) && (
            <button type="button" className="town-progress-reset" onClick={resetLocalProgress}>重置本机进度</button>
          )}
        </div>
      </div>
      {units.length > 0 && (
        <div className="town-units" role="list" aria-label="一季四个学习单元进度">
          {units.map((unit) => (
            <div key={unit.id} role="listitem" className={`town-unit ${unit.completed ? 'is-complete' : ''}`} title={unit.description}>
              <strong>{unit.title}</strong>
              <small>{unit.completed ? '已完成 ✓' : `${unit.completed_count}/${unit.total_count}`}</small>
            </div>
          ))}
        </div>
      )}
      {seasonalCard && (
        <a className="town-seasonal-food" href={seasonalCard.page_url} aria-label={`阅读当前节气食养卡：${seasonalCard.title}`}>
          <span className="town-kicker">{solarTermLabel} · 当令推荐（已审核）</span>
          <strong>{seasonalCard.title}</strong>
          <p>{seasonalCard.summary}</p>
          {seasonalCard.foods.length > 0 && <small>当令食材：{seasonalCard.foods.join('、')}</small>}
          {seasonalCard.dish_name && <small>家常做法：{seasonalCard.dish_name}</small>}
          <small className="town-seasonal-safety">{seasonalCard.safety_notice}</small>
        </a>
      )}
      {!seasonalCard && seasonalNotice && <p className="town-seasonal-pending">{seasonalNotice}</p>}
      <div className="town-atlas-grid">
        <div className="town-map" role="navigation" aria-label="小镇地标导航">
          <div className="town-map-grid" />
          <svg className="town-map-lines" viewBox="0 0 100 100" aria-hidden="true" preserveAspectRatio="none">
            {MAP_CONNECTIONS.map(([fromId, toId]) => {
              const from = TOWN_SCENES.find((scene) => scene.id === fromId)!;
              const to = TOWN_SCENES.find((scene) => scene.id === toId)!;
              return <line key={`${fromId}-${toId}`} x1={from.mapPosition.x} y1={from.mapPosition.y} x2={to.mapPosition.x} y2={to.mapPosition.y} />;
            })}
          </svg>
          <div className="town-map-compass">北<br /><span>↑</span></div>
          {TOWN_SCENES.map((scene) => (
            <button key={scene.id} className={`town-landmark town-landmark-${scene.accent} ${activeScene.id === scene.id ? 'is-active' : ''}`} style={{ left: `${scene.mapPosition.x}%`, top: `${scene.mapPosition.y}%` }} onClick={() => selectScene(scene.id)} aria-label={`查看${scene.name}`}>
              <span className="town-landmark-mark">{scene.name.slice(0, 1)}</span>
              <span className="town-landmark-label">{scene.name}</span>
              <small>{scene.landmark}</small>
            </button>
          ))}
          <div className="town-map-note">点地标查看学习指南、审核卡与任务</div>
        </div>
        <aside className="town-knowledge-rail">
          <div className="town-scene-heading">
            <span className={`town-scene-dot town-dot-${activeScene.accent}`} />
            <div><span>{activeScene.subtitle}</span><h3>{activeScene.name}</h3></div>
            {activeScene.id === 'clinic' && <button className="town-clinic-button" onClick={() => onClinicEntry(activeScene.id)}>进入医馆</button>}
          </div>
          <p className="town-scene-copy">{activeScene.description}</p>
          <div className="town-rail-section"><span className="town-section-label">本地 NPC</span><div className="town-npc-list">{sceneNpcs.map((npc) => <span key={npc.id} className="town-npc-chip"><b>{npc.name.slice(0, 1)}</b>{npc.name}<small>{npc.role}</small></span>)}</div></div>
          <div className="town-rail-section">
            <span className="town-section-label">审核通过的知识卡</span>
            {sceneCards.length ? sceneCards.slice(0, 2).map((card) => <a className="town-knowledge-card" key={card.id} href={`/town/knowledge/${card.id}/`} aria-label={`阅读${card.title}`}><div><span>{card.type}</span><strong>{card.title}</strong></div><p>{card.summary}</p><small>来源：{card.source} · 点击阅读全文</small></a>) : <div className="town-empty-card"><p>当前没有可展示的审核通过知识卡。</p></div>}
            {activeGuide && <div className="town-empty-card town-learning-guide"><strong>{activeGuide.title}</strong><ol>{activeGuide.steps.map((step) => <li key={step}>{step}</li>)}</ol><p>{activeGuide.notice}</p></div>}
          </div>
          <div className="town-rail-section"><span className="town-section-label">今日自评任务</span>{sceneTasks.map((task) => <button key={task.id} className={`town-task ${task.completed ? 'is-complete' : ''}`} onClick={() => { void completeTask(task.id); }} disabled={task.completed || busyTask === task.id}><span className="town-task-check">{task.completed ? '✓' : '○'}</span><span><strong>{task.title}</strong><small>{task.description}</small></span><em>+{task.points} 自评点</em></button>)}</div>
        </aside>
      </div>
      {completedUnits.length > 0 && (
        <div className="town-memorial" aria-label="单元学习纪念卡">
          <span className="town-section-label">单元纪念卡 · 已完成 {completedUnits.length}/{units.length} 单元 · 长按或截图保存</span>
          <div className="town-memorial-row">
            {completedUnits.map((unit) => (
              <div key={unit.id} className="town-memorial-card" role="img" aria-label={`${unit.title}单元纪念卡`}>
                <span className="town-memorial-kicker">HERBAL TOWN · 学习纪念</span>
                <strong>{unit.title}</strong>
                <p>{displayName()} 完成本单元 {unit.total_count} 项研习任务</p>
                <small>{solarTermLabel} · {new Date().toLocaleDateString('zh-CN')} · 文化学习记录，不构成诊断、处方或个体化用药建议</small>
                <button type="button" className="town-memorial-download" onClick={() => saveMemorialCard(unit, solarTermLabel)}>保存为图片</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

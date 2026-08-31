import { useEffect, useMemo, useState } from 'react';
import {
  APPROVED_KNOWLEDGE,
  MAP_CONNECTIONS,
  SCENE_KNOWLEDGE_IDS,
  TOWN_NPCS,
  TOWN_SCENES,
  TOWN_TASKS,
  TownTask,
} from '../townData.ts';

type ProgressItem = TownTask & { progress: number; completed: boolean; completed_at?: string | null };
type ProgressState = { solar_term: string; completed_count: number; total_count: number; percent: number; points: number; items: ProgressItem[] };

const API_BASE = (import.meta.env.VITE_TCM_API_URL as string | undefined) ?? 'http://127.0.0.1:8000/api';
const STORAGE_KEY = 'herbal-town-learning-progress-v1';

// 2026 年二十四节气（UTC+8 近似日期），用于显示真实"当前节气"
const SOLAR_TERMS_2026: Array<{ date: string; name: string }> = [
  { date: '2026-01-05', name: '小寒' }, { date: '2026-01-20', name: '大寒' },
  { date: '2026-02-04', name: '立春' }, { date: '2026-02-18', name: '雨水' },
  { date: '2026-03-05', name: '惊蛰' }, { date: '2026-03-20', name: '春分' },
  { date: '2026-04-04', name: '清明' }, { date: '2026-04-20', name: '谷雨' },
  { date: '2026-05-05', name: '立夏' }, { date: '2026-05-21', name: '小满' },
  { date: '2026-06-05', name: '芒种' }, { date: '2026-06-21', name: '夏至' },
  { date: '2026-07-07', name: '小暑' }, { date: '2026-07-22', name: '大暑' },
  { date: '2026-08-07', name: '立秋' }, { date: '2026-08-23', name: '处暑' },
  { date: '2026-09-07', name: '白露' }, { date: '2026-09-23', name: '秋分' },
  { date: '2026-10-08', name: '寒露' }, { date: '2026-10-23', name: '霜降' },
  { date: '2026-11-07', name: '立冬' }, { date: '2026-11-22', name: '小雪' },
  { date: '2026-12-07', name: '大雪' }, { date: '2026-12-22', name: '冬至' },
];

function currentSolarTerm(): string {
  const now = new Date();
  let current = SOLAR_TERMS_2026[0].name;
  for (const term of SOLAR_TERMS_2026) {
    if (now >= new Date(term.date)) current = term.name;
    else break;
  }
  return current;
}

const demoProgress = (): ProgressState => {
  const saved = localStorage.getItem(STORAGE_KEY);
  const values = saved ? (JSON.parse(saved) as Record<string, number>) : {};
  const items = TOWN_TASKS.map((task) => ({ ...task, progress: Math.min(values[task.id] ?? 0, task.target), completed: (values[task.id] ?? 0) >= task.target }));
  const completed = items.filter((item) => item.completed).length;
  return { solar_term: currentSolarTerm(), completed_count: completed, total_count: items.length, percent: Math.round((completed / items.length) * 100), points: items.filter((item) => item.completed).reduce((total, item) => total + item.points, 0), items };
};

async function apiData<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem('token');
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.headers ?? {}) } });
  if (!response.ok) throw new Error(`town api ${response.status}`);
  const payload = (await response.json()) as { data: T };
  return payload.data;
}

export default function TownAtlasPanel({ onClinicEntry }: { onClinicEntry: (sceneId: string) => void }) {
  const [activeSceneId, setActiveSceneId] = useState('herb-garden');
  const [progress, setProgress] = useState<ProgressState>(() => demoProgress());
  const [notice, setNotice] = useState('地图知识来自已审核卡片；个人健康资料不会进入 NPC 记忆。');
  const [busyTask, setBusyTask] = useState<string>();

  const activeScene = TOWN_SCENES.find((scene) => scene.id === activeSceneId) ?? TOWN_SCENES[0];
  const sceneNpcs = useMemo(() => TOWN_NPCS.filter((npc) => npc.sceneId === activeScene.id), [activeScene.id]);
  const sceneCards = useMemo(() => {
    const cardIds = new Set(SCENE_KNOWLEDGE_IDS[activeScene.id] ?? []);
    return APPROVED_KNOWLEDGE.filter((card) => cardIds.has(card.id));
  }, [activeScene.id]);
  const sceneTasks = progress.items.filter((task) => task.sceneId === activeScene.id);

  useEffect(() => {
    const refresh = () => {
      if (!localStorage.getItem('token')) {
        setProgress(demoProgress());
        return;
      }
      apiData<ProgressState>('/town/progress').then(setProgress).catch(() => setNotice('学习进度暂未同步，已保留本机进度。'));
    };
    refresh();
    window.addEventListener('town-progress-updated', refresh);
    return () => window.removeEventListener('town-progress-updated', refresh);
  }, []);

  function selectScene(sceneId: string) {
    setActiveSceneId(sceneId);
    const scene = TOWN_SCENES.find((item) => item.id === sceneId);
    if (scene) setNotice(`${scene.name}：${scene.description}`);
  }

  async function completeTask(taskId: string) {
    if (busyTask) return;
    const task = TOWN_TASKS.find((item) => item.id === taskId);
    if (!task) return;
    setBusyTask(taskId);
    try {
      if (localStorage.getItem('token')) {
        setProgress(await apiData<ProgressState>(`/town/tasks/${taskId}/progress`, { method: 'POST', body: JSON.stringify({ progress: task.target }) }));
      } else {
        const values = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, number>;
        values[taskId] = task.target;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
        setProgress(demoProgress());
      }
      setNotice(`已完成「${task.title}」，学习记录只用于进度统计，不构成诊断结论。`);
    } catch {
      const values = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, number>;
      values[taskId] = task.target;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
      setProgress(demoProgress());
      setNotice(`已在本机完成「${task.title}」；登录状态恢复后再同步云端进度。`);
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
        </div>
        <div className="town-progress-summary" title="当前学习进度">
          <span>{progress.solar_term}</span>
          <strong>{progress.percent}%</strong>
          <small>{progress.completed_count}/{progress.total_count} 任务 · {progress.points} 学习点</small>
        </div>
      </div>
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
          <div className="town-map-note">点击地标查看 NPC、审核知识卡与任务</div>
        </div>
        <aside className="town-knowledge-rail">
          <div className="town-scene-heading">
            <span className={`town-scene-dot town-dot-${activeScene.accent}`} />
            <div><span>{activeScene.subtitle}</span><h3>{activeScene.name}</h3></div>
            {activeScene.id === 'clinic' && <button className="town-clinic-button" onClick={() => onClinicEntry(activeScene.id)}>进入医馆</button>}
          </div>
          <p className="town-scene-copy">{activeScene.description}</p>
          <div className="town-rail-section"><span className="town-section-label">本地 NPC</span><div className="town-npc-list">{sceneNpcs.map((npc) => <span key={npc.id} className="town-npc-chip"><b>{npc.name.slice(0, 1)}</b>{npc.name}<small>{npc.role}</small></span>)}</div></div>
          <div className="town-rail-section"><span className="town-section-label">已审核知识</span>{sceneCards.length ? sceneCards.slice(0, 2).map((card) => <a className="town-knowledge-card" key={card.id} href={`/town/knowledge/${card.id}/`} aria-label={`阅读${card.title}`}><div><span>{card.type}</span><strong>{card.title}</strong></div><p>{card.summary}</p><small>来源：{card.source} · 点击阅读全文</small></a>) : <div className="town-empty-card">医馆入口只负责安全交接，健康资料不会注入 NPC。</div>}</div>
          <div className="town-rail-section"><span className="town-section-label">今日任务</span>{sceneTasks.map((task) => <button key={task.id} className={`town-task ${task.completed ? 'is-complete' : ''}`} onClick={() => { void completeTask(task.id); }} disabled={task.completed || busyTask === task.id}><span className="town-task-check">{task.completed ? '✓' : '○'}</span><span><strong>{task.title}</strong><small>{task.description}</small></span><em>+{task.points}</em></button>)}</div>
        </aside>
      </div>
    </section>
  );
}

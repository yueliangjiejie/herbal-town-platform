import { AnalyticsScripts, USE_EVENT, trackPlausibleEvent } from './components/Analytics.tsx';

import { ToastContainer } from 'react-toastify';
import starImg from '../assets/star.svg';
import helpImg from '../assets/help.svg';
// import { UserButton } from '@clerk/clerk-react';
// import { Authenticated, Unauthenticated } from 'convex/react';
// import LoginButton from './components/buttons/LoginButton.tsx';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import ReactModal from 'react-modal';
import MusicButton from './components/buttons/MusicButton.tsx';
import Button from './components/buttons/Button.tsx';
import InteractButton from './components/buttons/InteractButton.tsx';
import TownAtlasPanel from './components/TownAtlasPanel.tsx';
import SeasonalChallengePanel from './components/SeasonalChallengePanel.tsx';

const RealtimeTown = lazy(() => import('./components/Game.tsx'));
const CityCustomizationPanel = lazy(() => import('./components/CityCustomizationPanel.tsx'));
const FoodMemoryPanel = lazy(() => import('./components/FoodMemoryPanel.tsx'));

function RealtimeTownStatus({ loading = false }: { loading?: boolean }) {
  return (
    <section className="town-realtime-status" aria-live="polite" aria-label="实时小镇入口">
      <span className="town-kicker">REALTIME TOWN · 实时互动</span>
      <h2>进入实时小镇</h2>
      <p>{loading
        ? '正在载入实时地图和 NPC 互动模块…'
        : '在线区域：与本草小镇中的 NPC 实时交流。首次载入需要数 MB 地图资源，建议 Wi-Fi 环境。'}</p>
    </section>
  );
}

function DeferredRealtimeTown({ activated }: { activated: boolean }) {
  return (
    <div id="realtime-town-shell" className="scroll-mt-6">
      {activated
        ? <Suspense fallback={<RealtimeTownStatus loading />}><RealtimeTown /></Suspense>
        : null}
    </div>
  );
}

function DeferredPanel({ kicker, title, description, children }: { kicker: string; title: string; description: string; children: ReactNode }) {
  const [activated, setActivated] = useState(false);
  return (
    <details className="town-deferred-panel" onToggle={(event) => {
      if (event.currentTarget.open) setActivated(true);
    }}>
      <summary>
        <span className="town-kicker">{kicker}</span>
        <strong>{title}</strong>
        <small>{description}</small>
        <b aria-hidden="true">展开</b>
      </summary>
      {activated && <div className="town-deferred-content"><Suspense fallback={<div className="town-deferred-loading">正在载入…</div>}>{children}</Suspense></div>}
    </details>
  );
}

export default function Home() {
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [realtimeActivated, setRealtimeActivated] = useState(false);
  const env = import.meta.env as unknown as Record<string, string | undefined>;
  const clinicBaseUrl = (env.VITE_CLINIC_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
  const canvasTownUrl = `${import.meta.env.BASE_URL}canvas-town/guangxi/`;

  // strat-2026-12-03-fbf21bec：漏斗「用了工具」（use）——点击「进入实时小镇」这一真实交互时同步记录，
  // 之后再执行既有的激活与滚动逻辑，交互行为不变。
  function openRealtimeTown() {
    trackPlausibleEvent(USE_EVENT, { surface: 'ai-town-home', target: 'realtime-town' });
    setRealtimeActivated(true);
    document.getElementById('realtime-town-shell')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

  // strat-2026-12-03-fbf21bec：「进入广西像素小镇」是同一漏斗的小镇入口；同步记录后放行默认跳转，
  // 不改 href、不阻断导航。
  function enterCanvasTown() {
    trackPlausibleEvent(USE_EVENT, { surface: 'ai-town-home', target: 'canvas-town' });
  }

  async function handleClinicEntry(sceneId: string) {
    const token = localStorage.getItem('token');
    if (!token) {
      window.location.href = `${clinicBaseUrl}/login?redirect=${encodeURIComponent('/clinic/entry')}&scene_id=${encodeURIComponent(sceneId)}&source=herbal-town`;
      return;
    }
    try {
      const apiBase = (env.VITE_TCM_API_URL ?? 'http://127.0.0.1:8000/api').replace(/\/$/, '');
      const response = await fetch(`${apiBase}/town/clinic-entry?scene_id=${encodeURIComponent(sceneId)}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const payload = (await response.json()) as { msg?: string; data?: { url?: string } };
      if (!response.ok || !payload.data?.url) throw new Error(payload.msg ?? 'entry failed');
      window.location.href = payload.data.url;
    } catch {
      window.location.href = `${clinicBaseUrl}/login?redirect=${encodeURIComponent('/clinic/entry')}&scene_id=${encodeURIComponent(sceneId)}&source=herbal-town`;
    }
  }
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-between font-body game-background">
      <AnalyticsScripts />
      <ReactModal
        isOpen={helpModalOpen}
        onRequestClose={() => setHelpModalOpen(false)}
        style={modalStyles}
        contentLabel="药膳小镇使用帮助"
        ariaHideApp={false}
      >
        <div className="font-system text-base leading-7">
          <div className="sticky -top-6 z-10 mb-5 flex items-center justify-between border-b border-amber-300/40 bg-[#23263a] py-3">
            <div><p className="text-xs tracking-[0.25em] text-amber-300">HERBAL TOWN GUIDE</p><h1 className="text-3xl font-black text-amber-200">本草纲目数智中医 · 药膳小镇使用帮助</h1></div>
            <button className="border border-amber-300 px-3 py-2 text-sm text-amber-200 hover:bg-amber-300 hover:text-slate-900" onClick={() => setHelpModalOpen(false)}>关闭帮助</button>
          </div>
          <p>这里是百草、节气、药膳与经方知识的互动学习入口。游客可以浏览公开内容；登录经方医馆账号后可保留学习进度和 NPC 知识检索记录。</p>
          <h2 className="mt-6 text-2xl font-bold text-amber-200">一、从哪里开始</h2>
          <p className="mt-2">总览页提供五处学习地标、家乡像素名片和家乡药膳记录。顶部并列提供两种玩法：“像素小镇漫游”先在广西选城，目前南宁已开放；“实时小镇”进入在线区域与 NPC 交流。</p>
          <h2 className="mt-6 text-2xl font-bold text-amber-200">二、漫游与采集</h2>
          <ul className="mt-2 list-disc space-y-2 pl-6">
            <li>电脑使用 WASD、方向键或点击地面移动；手机使用方向按钮。</li>
            <li>靠近闪光采集点后点击“看看”，阅读已审核的药膳与地方文化内容，并收进个人手账。</li>
            <li>结束漫游后，可生成包含姓名、完成度、收录地点和步数的个人药膳明信片。</li>
          </ul>
          <h2 className="mt-6 text-2xl font-bold text-amber-200">三、NPC 与学习记录</h2>
          <p className="mt-2">靠近李时珍、老药工、食养师、经方先生、药膳掌柜或安全巡检官后，可以发起交谈。登录用户可点“查阅已审核知识”保存学习足迹，并一键生成学习成果草稿；草稿提交运营审核通过后才会进入知识库，个人中心只保存知识标题、来源和学习时间，不保存原始健康问题。完成研习地图上的学习单元后，可以在首页领取单元纪念卡。</p>
          <h2 className="mt-6 text-2xl font-bold text-amber-200">四、家乡药膳与内容审核</h2>
          <p className="mt-2">可以记录家乡菜品、食材、做法和故事。用户上传内容必须确认分享权，并经过运营审核后才能公开；不得填写诊断、疗效保证、处方剂量或个人健康资料。</p>
          <h2 className="mt-6 text-2xl font-bold text-amber-200">五、进入经方医馆</h2>
          <p className="mt-2">需要结构化问诊、舌脉体质、知识图谱或配伍校验时，请点击“进入经方医馆”。系统会要求登录并签发一次性入口票据，小镇聊天与健康资料保持隔离。</p>
          <div className="mt-6 border-l-4 border-amber-300 bg-white/10 p-4 text-sm text-slate-200">本项目用于中医知识学习与辨证辅助，不替代执业医师诊断；出现急症信号时应立即联系急救或前往正规医疗机构。</div>
        </div>
      </ReactModal>
      {/*<div className="p-3 absolute top-0 right-0 z-10 text-2xl">
        <Authenticated>
          <UserButton afterSignOutUrl="/ai-town" />
        </Authenticated>

        <Unauthenticated>
          <LoginButton />
        </Unauthenticated>
      </div> */}

      <div className="w-full min-h-screen relative isolate overflow-x-hidden p-4 pb-28 pt-8 sm:p-6 sm:pb-28 sm:pt-10 lg:p-8 lg:pb-28 lg:pt-10 shadow-2xl flex flex-col justify-start">
        <header className="town-hero">
          <p className="town-hero-kicker">本草纲目数智中医 · HEALGARDENS</p>
          <h1 className="game-title font-system">
            本草纲目数智中医
          </h1>
          <div className="town-hero-actions">
            <div className="town-hero-summary shadow-solid">
              「药膳小镇」——百草、节气、药膳与经方学习的互动小镇。
          {/* <Unauthenticated>
            <div className="my-1.5 sm:my-0" />
            Log in to join the town
            <br className="block sm:hidden" /> and the conversation!
          </Unauthenticated> */}
            </div>
            <div className="town-hero-entry-grid" aria-label="选择小镇玩法">
              <a href={canvasTownUrl} className="town-hero-cta" onClick={enterCanvasTown}>
                <span>进入广西像素小镇</span>
                <small>先选城市 · 南宁已开放，桂林整城审核中</small>
                <b aria-hidden="true">→</b>
              </a>
              <button type="button" className="town-hero-cta town-hero-cta-realtime" onClick={openRealtimeTown}>
                <span>进入实时小镇</span>
                <small>在线互动 · 与 NPC 走近后面对面交流</small>
                <b aria-hidden="true">↓</b>
              </button>
            </div>
          </div>
          <p className="town-hero-hint">像素漫游先在广西地图选城；实时小镇可与在线 NPC 交谈。未完成整城审核的城市只展示进度，不开放漫游。</p>
        </header>

        <TownAtlasPanel onClinicEntry={(sceneId) => { void handleClinicEntry(sceneId); }} />

        <DeferredRealtimeTown activated={realtimeActivated} />

        <SeasonalChallengePanel />

        <DeferredPanel kicker="MY HOMETOWN" title="城市定制与像素名片" description="需要时展开，不影响小镇首屏加载。">
          <CityCustomizationPanel />
        </DeferredPanel>

        <DeferredPanel kicker="HOMETOWN FOOD" title="家乡药膳记忆" description="展开后再载入记录与投稿面板。">
          <FoodMemoryPanel />
        </DeferredPanel>

        <footer className="town-footer fixed z-40 bottom-0 left-0 w-full flex items-center border-t border-amber-300/30 bg-slate-950/90 pointer-events-auto backdrop-blur-sm">
          <div className="town-footer-actions flex pointer-events-auto">
            <MusicButton />
            <Button
              href="https://github.com/yueliangjiejie/herbal-town-showcase"
              imgUrl={starImg}
              plain
              title="打开项目 GitHub 仓库"
            >
              <span className="town-footer-label">GitHub</span>
            </Button>
            <Button plain imgUrl={helpImg} onClick={() => { void handleClinicEntry('clinic'); }}>
              <span className="town-footer-label town-footer-label-wide">经方医馆</span>
              <span className="town-footer-label town-footer-label-compact">医馆</span>
            </Button>
            <InteractButton />
            <Button plain imgUrl={helpImg} onClick={() => setHelpModalOpen(true)}>
              <span className="town-footer-label">帮助</span>
            </Button>
          </div>
          <a
            href={`${import.meta.env.BASE_URL}entity/`}
            className="px-3 text-sm tracking-wide text-amber-200/85 hover:text-amber-100 pointer-events-auto"
            title="本草纲目数智中医是什么？与蕲春小镇、数智本草、名太医的区别｜HealGardens"
          >
            品牌说明
          </a>
          <span className="town-footer-brand px-3 text-xl font-bold tracking-wider text-white font-display">
            药膳小镇
          </span>
        </footer>
        <ToastContainer position="bottom-right" autoClose={2000} closeOnClick theme="dark" />
      </div>
    </main>
  );
}

const modalStyles = {
  overlay: {
    backgroundColor: 'rgb(0, 0, 0, 75%)',
    zIndex: 12,
  },
  content: {
    top: '50%',
    left: '50%',
    right: 'auto',
    bottom: 'auto',
    marginRight: '-50%',
    transform: 'translate(-50%, -50%)',
    width: 'min(720px, calc(100vw - 32px))',
    maxWidth: '720px',
    maxHeight: 'calc(100vh - 32px)',
    overflowY: 'auto' as const,

    border: '10px solid rgb(23, 20, 33)',
    borderRadius: '0',
    background: 'rgb(35, 38, 58)',
    color: 'white',
    padding: '24px',
  },
};

import * as funnelEvents from '../lib/funnelEvents';

const BASE_URL = import.meta.env.BASE_URL;

type HomeLandingProps = {
  canvasTownUrl: string;
  onEnterTown: () => void;
  onOpenHelp: () => void;
};

type FunnelTrack = (event: Record<string, unknown>) => void;

// 「用了工具」统一走 funnel-events 任务提供的上报接口，本页不自建上报通道。
function reportUse(action: string) {
  const track = (funnelEvents as unknown as { trackUse?: FunnelTrack }).trackUse;
  if (typeof track !== 'function') return;
  try {
    track({ action, surface: 'home-landing' });
  } catch {
    // 上报失败不能挡住进入小镇；漏斗数据缺一条也不该让访客走不进去。
  }
}

// 展示用知识卡：内容取自 clinic/backend/app/data/town_builtin_knowledge_cards.json，
// 审核版本取自同目录 town_builtin_knowledge_reviews.json。
// 当前该卡决策仍是 in_review，这里如实标注状态，绝不写成「已批准」。
const FEATURED_CARD = {
  typeLabel: 'HERB · 本草',
  title: '生姜｜怎么挑、怎么存、鲜姜和干姜怎么分',
  summary:
    '选表皮完整、颜色自然、质地坚硬且无霉变的姜；家庭储存重在阴凉、通风、干燥。鲜姜、干姜和中药材炮制品属于不同处理语境，家庭切片或爆香不能直接等同于炮制；软烂、霉点、黏液或异味时停止使用。',
  source: '广州市南沙区市场监管局姜消费提示（2026）· 国家卫生健康委食药物质名单（2002）',
  sourceRefs: 3,
  claims: 4,
  contentVersion: 1,
  reviewVersion: 1,
  reviewStatus: '待老中医复核（in_review）',
};

export default function HomeLanding({ canvasTownUrl, onEnterTown, onOpenHelp }: HomeLandingProps) {
  function enterTown(source: string) {
    reportUse(`enter-town:${source}`);
    onEnterTown();
  }

  return (
    <div className="home-landing">
      <header className="town-hero home-hero">
        <p className="town-hero-kicker">本草纲目数智中医 · HEALGARDENS</p>
        <h1 className="game-title font-system">本草纲目数智中医</h1>
        <div className="home-hero-grid">
          <div className="home-hero-copy">
            <p className="home-hero-oneliner">
              健康小镇「药膳小镇」是一座可漫游的像素小镇：在南宁像素地图上走动，与居民对话，按节气打开已审核的本草与药膳知识卡。
            </p>
            <div className="home-hero-actions">
              <button type="button" className="home-hero-enter" onClick={() => enterTown('hero')}>
                <span>进入小镇</span>
                <small>落地即工具 · 南宁已开放，手机可玩</small>
              </button>
            </div>
            <div className="home-hero-links" aria-label="其他入口">
              <a href={canvasTownUrl} onClick={() => reportUse('open-canvas-town')}>
                进入广西像素小镇（先选城市）
              </a>
              <button type="button" onClick={() => enterTown('hero-realtime')}>实时小镇 · 与居民对话</button>
              <button type="button" onClick={onOpenHelp}>使用帮助</button>
            </div>
            <p className="town-hero-summary shadow-solid">「药膳小镇」——百草、节气、药膳与经方学习的互动小镇。</p>
            <p className="town-hero-hint">
              像素漫游先在广西地图选城；实时小镇可与在线 NPC 交谈。未完成整城审核的城市只展示进度，不开放漫游。
            </p>
          </div>
          <figure className="home-hero-canvas">
            <img
              src={`${BASE_URL}assets/home/town-canvas-preview.svg`}
              alt="药膳小镇像素画布预览：南宁地图上的本草书院、药膳堂与百草园"
              width={960}
              height={520}
            />
            <figcaption>小镇画布最优先：先看它能做什么，再决定从哪儿走进来。</figcaption>
          </figure>
        </div>
        <ul className="home-keywords" aria-label="小镇主题关键词">
          <li>健康小镇</li>
          <li>药膳小镇</li>
          <li>本草纲目 药膳</li>
          <li>节气 药膳</li>
          <li>像素小镇 中医</li>
        </ul>
      </header>

      <section className="home-section" aria-labelledby="home-abilities">
        <span className="town-kicker">WHAT YOU CAN DO · 小镇里能做什么</span>
        <h2 id="home-abilities">小镇里能做什么</h2>
        <p className="home-section-lead">
          一座像素小镇 中医 的三件事：走得动、聊得上、查得到。所有知识只来自已审核知识卡，没有签核的内容不会被居民引用。
        </p>
        <div className="home-ability-grid">
          <article className="home-ability">
            <img src={`${BASE_URL}assets/home/walk-town.svg`} alt="在南宁像素地图上漫游的实时画面" width={760} height={460} />
            <h3>① 漫游</h3>
            <p>
              点地面，或用 WASD／方向键行走；手机用右下角方向键。当前南宁已开放漫游，桂林、防城港、玉林在整城审核通过前不开放入口。
            </p>
          </article>
          <article className="home-ability">
            <img src={`${BASE_URL}assets/home/talk-resident.svg`} alt="与小镇居民对话的实时画面：居民头上出现对话气泡" width={760} height={460} />
            <h3>② 与居民对话</h3>
            <p>
              走近李时珍、老药工、食养师等居民发起交谈；他们只基于已审核知识回答，没有依据时直接说「未找到已审核依据」。
            </p>
          </article>
          <article className="home-ability">
            <img src={`${BASE_URL}assets/home/open-knowledge-card.svg`} alt="打开知识卡的实时画面：卡片上写着内容、来源与审核版本" width={760} height={460} />
            <h3>③ 打开知识卡</h3>
            <p>
              每张卡都写明来源、内容版本与审核状态；写不出来源的卡片不会出现在小镇里，也不会被居民引用。
            </p>
          </article>
        </div>
      </section>

      <section className="home-section" aria-labelledby="home-steps">
        <span className="town-kicker">THREE STEPS · 三步上手</span>
        <h2 id="home-steps">三步上手</h2>
        <p className="home-section-lead">不用注册也能开始：进入 → 选择节气 → 打开知识卡。</p>
        <ol className="home-steps">
          <li>
            <b>1</b>
            <strong>进入</strong>
            <span>点「进入小镇」，画布优先加载南宁像素地图；手机建议横屏，首次载入地图资源较大，建议 Wi-Fi。</span>
          </li>
          <li>
            <b>2</b>
            <strong>选择节气</strong>
            <span>在研习地图上按当前节气挑一个主题，比如立秋的节气 药膳 餐桌记录；系统只展示已审核的当令推荐。</span>
          </li>
          <li>
            <b>3</b>
            <strong>打开知识卡</strong>
            <span>点开卡片读本草、药膳与经方文化内容，卡片下方就是来源与审核版本；想继续问，就找对应居民对话。</span>
          </li>
        </ol>
      </section>

      <section className="home-section" aria-labelledby="home-card">
        <span className="town-kicker">A REAL CARD · 一张真实知识卡</span>
        <h2 id="home-card">一张真实知识卡</h2>
        <p className="home-section-lead">
          小镇里的本草纲目 药膳 内容长这样：内容、来源、版本与审核状态都写在卡上，状态没通过就不进公开检索。
        </p>
        <article className="home-knowledge-card" aria-label="示例知识卡：生姜">
          <span className="home-card-type">{FEATURED_CARD.typeLabel}</span>
          <h3>{FEATURED_CARD.title}</h3>
          <p>{FEATURED_CARD.summary}</p>
          <dl className="home-card-fields">
            <div>
              <dt>来源</dt>
              <dd>{FEATURED_CARD.source}</dd>
            </div>
            <div>
              <dt>引用</dt>
              <dd>{FEATURED_CARD.sourceRefs} 条来源引用 · {FEATURED_CARD.claims} 条主张逐条标注出处</dd>
            </div>
            <div>
              <dt>版本</dt>
              <dd>内容版本 v{FEATURED_CARD.contentVersion} · 审核版本 {FEATURED_CARD.reviewVersion}</dd>
            </div>
            <div>
              <dt>审核状态</dt>
              <dd>{FEATURED_CARD.reviewStatus}：签核通过后才进入公开检索与居民引用，未签核前如实标注。</dd>
            </div>
            <div>
              <dt>安全提示</dt>
              <dd>仅供中医文化与食养文化学习，不构成诊断、处方或个体化用药建议。</dd>
            </div>
          </dl>
          <a className="home-card-link" href={`${BASE_URL}knowledge/method/`}>查看来源与审核方法 →</a>
        </article>
      </section>

      <section className="home-section home-safety" aria-labelledby="home-safety">
        <span className="town-kicker">SAFETY · 免责与安全边界</span>
        <h2 id="home-safety">免责与安全边界</h2>
        <ul>
          <li>不诊断：不判断病症、不给证型结论、不做任何形式的线上辨证。</li>
          <li>不开方、不给剂量：不针对个人推荐方剂、配伍、克数、疗程或频次。</li>
          <li>不宣称疗效、不卖药：本站不销售药材、保健品或诊疗服务，获奖与资质也不代表健康效果。</li>
          <li>不收集健康信息去问诊：小镇里的行为与提问不会被用来做诊断或个体化建议。</li>
          <li>药膳内容是饮食文化与传统食养文化学习材料，不是食疗处方，不能替代执业医师诊断。</li>
          <li>急症（胸痛、呼吸困难、意识改变、剧烈腹痛、大出血、严重过敏等）请立即拨打 120 或就近急诊。</li>
        </ul>
        <p className="home-section-lead">
          完整七条公开承诺见 <a href={`${BASE_URL}safety/`}>安全边界页</a>。
        </p>
      </section>

      <section className="home-section" aria-labelledby="home-faq">
        <span className="town-kicker">FAQ · 常见问题</span>
        <h2 id="home-faq">常见问题</h2>
        <div className="home-faq">
          <details open>
            <summary>要不要注册？</summary>
            <p>不需要。游客可以直接进入小镇漫游、与居民对话、打开已审核知识卡；登录「经方医馆」账号后才会保存学习进度、学习足迹与个人挑战记录。</p>
          </details>
          <details>
            <summary>内容依据是什么？</summary>
            <p>
              小镇只展示已审核知识卡，每张卡标注来源、证据等级、内容版本与审核状态；判断标准公开在
              <a href={`${BASE_URL}knowledge/method/`}>知识来源方法</a>。找不到已审核依据时，我们直接说「未找到已审核依据」，不用模型常识补全。
            </p>
          </details>
          <details>
            <summary>手机能不能用？</summary>
            <p>可以。手机浏览器打开即可，横屏地图更清楚，右下角有方向键；首次载入地图资源较大，建议 Wi-Fi。弱网时先读知识卡，再进画布漫游。</p>
          </details>
        </div>
      </section>

      <section className="home-closing" aria-labelledby="home-closing">
        <h2 id="home-closing">现在就走进去</h2>
        <p>不用注册：先漫游，再找一位居民聊聊，最后打开一张写着来源和审核版本的知识卡。</p>
        <button type="button" className="home-hero-enter" onClick={() => enterTown('closing')}>
          <span>进入小镇</span>
          <small>南宁已开放漫游 · 手机可玩</small>
        </button>
      </section>
    </div>
  );
}

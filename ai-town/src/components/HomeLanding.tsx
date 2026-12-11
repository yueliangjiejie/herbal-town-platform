import * as funnelEvents from '../lib/funnelEvents';
import '../home-landing.css';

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

// 分区顺序（增长策划 2026-12-12）：① 首屏工具直接可玩 ② 一句话说明+三步上手
// ③ 节气药膳：今日玩法 ④ 本草纲目药膳小抄 ⑤ 像素小镇的中医元素 ⑥ 常见问题
// ⑦ 创始人背景与站点信任信息（页尾） ⑧ 回到工具开始（锚点回跳首屏工具）。
export default function HomeLanding({ canvasTownUrl, onEnterTown, onOpenHelp }: HomeLandingProps) {
  function enterTown(source: string) {
    reportUse(`enter-town:${source}`);
    onEnterTown();
  }

  return (
    <div className="home-landing">
      {/* ① 首屏：工具直接可玩，画布即首屏主内容；无加载占位文案，创始人信息一律不在首屏 */}
      <header id="home-tool-top" className="town-hero home-hero" aria-label="健康小镇工具首屏">
        <p className="town-hero-kicker">本草纲目数智中医 · HEALGARDENS · 像素小镇 中医 工具</p>
        <h1 className="game-title font-system">健康小镇 · 药膳小镇</h1>
        <p className="home-hero-oneliner">
          打开即玩：点画布直接进入南宁像素小镇，漫游、和居民对话、按节气翻开已审核的药膳知识卡。
        </p>
        <div className="home-tool-canvas">
          <button
            type="button"
            className="home-tool-canvas-play"
            onClick={() => enterTown('hero-canvas')}
            aria-label="直接开始玩：进入南宁像素小镇漫游"
          >
            <img
              src={`${BASE_URL}assets/home/town-canvas-preview.svg`}
              alt="药膳小镇像素画布预览：南宁地图上的本草书院、药膳堂与百草园"
              width={960}
              height={520}
            />
            <span className="home-tool-canvas-note">无需注册 · 手机可玩 · 南宁已开放漫游</span>
            <span className="home-tool-canvas-cta" aria-hidden="true">▶ 点画布直接玩</span>
          </button>
        </div>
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
          <button type="button" onClick={() => enterTown('hero-realtime')}>
            实时小镇 · 与居民对话
          </button>
          <button type="button" onClick={onOpenHelp}>使用帮助</button>
        </div>
        <p className="town-hero-hint">
          进入后先去「药膳食坊」看节气 药膳 当令推荐；像素漫游先在广西地图选城，未完成整城审核的城市只展示进度、不开放漫游。首次载入地图资源较大，建议 Wi-Fi。
        </p>
      </header>

      {/* ② 一句话说明 + 三步上手 */}
      <section className="home-section" aria-labelledby="home-how">
        <span className="town-kicker">ONE LINE + THREE STEPS · 一句话说明 + 三步上手</span>
        <h2 id="home-how">一句话说明 + 三步上手</h2>
        <p className="home-section-lead">
          「药膳小镇」是一座像素小镇 中医 学习场：走得动、聊得上、查得到，所有知识只来自已审核知识卡，没有签核的内容不会被居民引用。
        </p>
        <ol className="home-steps">
          <li>
            <b>1</b>
            <strong>进入</strong>
            <span>
              点首屏画布「直接玩」，画布优先加载南宁像素地图；手机建议横屏，首次载入地图资源较大，建议 Wi-Fi。
            </span>
          </li>
          <li>
            <b>2</b>
            <strong>选择节气</strong>
            <span>
              在研习地图上按当前节气挑一个主题，比如立秋的节气 药膳 餐桌记录；系统只展示已审核的当令推荐。
            </span>
          </li>
          <li>
            <b>3</b>
            <strong>打开知识卡</strong>
            <span>
              点开卡片读本草、药膳与经方文化内容，卡片下方就是来源与审核版本；想继续问，就找对应居民对话。
            </span>
          </li>
        </ol>
      </section>

      {/* ③ 节气药膳：今日玩法 */}
      <section className="home-section" aria-labelledby="home-seasonal">
        <span className="town-kicker">SOLAR TERM PLAY · 节气 药膳</span>
        <h2 id="home-seasonal">节气药膳：今日玩法</h2>
        <p className="home-section-lead">
          进入小镇后，页面下方「研习地图」顶部会显示当前节气与当令推荐（只展示已审核内容）。今天的三步：先读当令节气 药膳 卡，再走进药膳食坊与药膳掌柜聊这道菜的文化与家常做法，最后把卡片收进学习手账。
        </p>
        <ul className="home-seasonal-play">
          <li>
            <b>看</b>
            研习地图顶部直接显示当前节气与当令食养卡，点击卡片可读全文、看来源与审核版本。
          </li>
          <li>
            <b>走</b>
            点地面，或用 WASD／方向键走到「药膳食坊」，找药膳掌柜问「这个节气吃什么」；手机用右下角方向键。
          </li>
          <li>
            <b>记</b>
            确认卡片来源后收进手账；登录经方医馆账号后进度云端同步，游客模式保存在本机浏览器。
          </li>
        </ul>
        <p className="town-hero-hint">
          节气接口暂不可用或当令卡未过审时，页面会如实提示，不用未审核内容补位。
        </p>
      </section>

      {/* ④ 本草纲目药膳小抄 */}
      <section className="home-section" aria-labelledby="home-cheatsheet">
        <span className="town-kicker">CHEAT SHEET · 本草纲目 药膳</span>
        <h2 id="home-cheatsheet">本草纲目药膳小抄</h2>
        <p className="home-section-lead">
          从小镇的本草纲目 药膳 知识卡里抄下来的一页：内容、来源、版本与审核状态都写在卡上，状态没通过就不进公开检索。
        </p>
        <article className="home-knowledge-card" aria-label="小抄示例知识卡：生姜">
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
              <dd>
                {FEATURED_CARD.sourceRefs} 条来源引用 · {FEATURED_CARD.claims} 条主张逐条标注出处
              </dd>
            </div>
            <div>
              <dt>版本</dt>
              <dd>
                内容版本 v{FEATURED_CARD.contentVersion} · 审核版本 {FEATURED_CARD.reviewVersion}
              </dd>
            </div>
            <div>
              <dt>审核状态</dt>
              <dd>
                {FEATURED_CARD.reviewStatus}：签核通过后才进入公开检索与居民引用，未签核前如实标注。
              </dd>
            </div>
            <div>
              <dt>安全提示</dt>
              <dd>仅供中医文化与食养文化学习，不构成诊断、处方或个体化用药建议。</dd>
            </div>
          </dl>
          <a className="home-card-link" href={`${BASE_URL}knowledge/method/`}>
            查看来源与审核方法 →
          </a>
        </article>
      </section>

      {/* ⑤ 像素小镇的中医元素 */}
      <section className="home-section" aria-labelledby="home-pixel">
        <span className="town-kicker">PIXEL TOWN · 像素小镇 中医</span>
        <h2 id="home-pixel">像素小镇的中医元素</h2>
        <p className="home-section-lead">
          药膳小镇把中医元素放进五处像素地标：百草园认药草、药膳食坊看节气 药膳、本草书院读知识卡、经方医馆学经方、药材集市逛行市。
        </p>
        <div className="home-ability-grid">
          <article className="home-ability">
            <img
              src={`${BASE_URL}assets/home/walk-town.svg`}
              alt="在南宁像素地图上漫游的实时画面"
              width={760}
              height={460}
            />
            <h3>① 漫游</h3>
            <p>
              点地面，或用 WASD／方向键行走；手机用右下角方向键。当前南宁已开放漫游，桂林、防城港、玉林在整城审核通过前不开放入口。
            </p>
          </article>
          <article className="home-ability">
            <img
              src={`${BASE_URL}assets/home/talk-resident.svg`}
              alt="与小镇居民对话的实时画面：居民头上出现对话气泡"
              width={760}
              height={460}
            />
            <h3>② 与居民对话</h3>
            <p>
              走近李时珍、老药工、食养师等居民发起交谈；他们只基于已审核知识回答，没有依据时直接说「未找到已审核依据」。
            </p>
          </article>
          <article className="home-ability">
            <img
              src={`${BASE_URL}assets/home/open-knowledge-card.svg`}
              alt="打开知识卡的实时画面：卡片上写着内容、来源与审核版本"
              width={760}
              height={460}
            />
            <h3>③ 打开知识卡</h3>
            <p>
              每张卡都写明来源、内容版本与审核状态；写不出来源的卡片不会出现在小镇里，也不会被居民引用。
            </p>
          </article>
        </div>
        <ul className="home-landmarks">
          <li><b>百草园</b>按节气认当令药草，看它们的性味与文化记录，不是用药指导。</li>
          <li><b>药膳食坊</b>药膳掌柜只讲已审核的节气 药膳 做法与饮食文化，不讲疗效、不给剂量。</li>
          <li>
            <b>本草书院</b>
            翻阅带来源与审核版本的本草纲目 药膳 知识卡，写不出来源的卡不进书院。
          </li>
          <li>
            <b>经方医馆</b>
            经方文化学习入口；需要结构化问诊时先登录并签发一次性票据，与小镇聊天隔离。
          </li>
          <li><b>药材集市</b>逛集市学药材常识，比如生姜怎么挑、怎么存、鲜姜和干姜怎么分。</li>
        </ul>
      </section>

      {/* ⑥ 常见问题 */}
      <section className="home-section" aria-labelledby="home-faq">
        <span className="town-kicker">FAQ · 常见问题</span>
        <h2 id="home-faq">常见问题</h2>
        <div className="home-faq">
          <details open>
            <summary>要不要注册？</summary>
            <p>不需要。游客可以直接进入小镇漫游、与居民对话、打开已审核知识卡；登录「经方医馆」账号后才会保存学习进度、学习足迹与个人挑战记录。</p>
          </details>
          <details>
            <summary>工具要付费吗？</summary>
            <p>不用。首屏画布免费即玩，本页不设付费墙、不展示价格、不推销升级；页面下方的季节主题挑战等运营模块如有收费，会在其面板内如实标注当前是否开放支付。</p>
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

      {/* ⑦ 创始人背景与站点信任信息（页尾） */}
      <section className="home-section home-trust" aria-labelledby="home-trust">
        <span className="town-kicker">FOUNDER &amp; TRUST · 创始人背景与站点信任</span>
        <h2 id="home-trust">创始人背景与站点信任信息</h2>
        <div className="home-trust-grid">
          <article className="home-trust-founder">
            <h3>创始人：谭璐璐（月亮姐姐Moon）</h3>
            <p>
              做了十五年景观设计（其中恒大十年设计管理），2024 年 6 月启动本草纲目数智中医，把《本草纲目》的药膳文化做成可漫游、可学习的像素小镇「药膳小镇」。2026 年开年作为 AI 破局俱乐部智能体教练，教了 1500 多人次上手做 AI 智能体。
            </p>
            <h4>获奖记录（可提供证书核验，公开页面能核对到什么也如实标注）</h4>
            <ul>
              <li>
                2025 第三届全国人工智能应用场景创新挑战赛（CICAS）· 通用人工智能场景赛 · 个人开发组 三等奖（官网公示附名单 PDF）。
              </li>
              <li>
                2025 第三届全国人工智能应用场景创新挑战赛 · AI Agent 全球专项赛 · 第一轮巡回赛线上积分赛 最佳国学传承奖（特别奖，按证书记录陈述）。
              </li>
              <li>
                2025 首届（中国·南宁）人工智能应用创新创业邀请赛 ·「创新大比拼」阶段 · AI+医疗健康赛道 三等奖（具体名单需对照主办方公告或证书）。
              </li>
              <li>
                2026 第六届亚洲游戏化研究与发展大会（GCA）「游戏化设计与应用案例大赛」· 游戏化文化体验赛道 铜奖、人气奖（获奖等级需证书复核）。
              </li>
            </ul>
            <p className="home-trust-links">
              <a href={`${BASE_URL}founder/`}>创始人手记全文</a>
              <a href={`${BASE_URL}awards/`}>获奖与资质清单</a>
              <a href={`${BASE_URL}entity/`}>品牌与实体说明</a>
            </p>
          </article>
          <article className="home-trust-safety">
            <h3>站点信任：免责与安全边界</h3>
            <ul>
              <li>不诊断：不判断病症、不给证型结论、不做任何形式的线上辨证。</li>
              <li>不开方、不给剂量：不针对个人推荐方剂、配伍、克数、疗程或频次。</li>
              <li>
                不宣称疗效、不卖药：本站不销售药材、保健品或诊疗服务，获奖与资质也不代表健康效果。
              </li>
              <li>不收集健康信息去问诊：小镇里的行为与提问不会被用来做诊断或个体化建议。</li>
              <li>
                药膳内容是饮食文化与传统食养文化学习材料，不是食疗处方，不能替代执业医师诊断。
              </li>
              <li>
                急症（胸痛、呼吸困难、意识改变、剧烈腹痛、大出血、严重过敏等）请立即拨打 120 或就近急诊。
              </li>
            </ul>
            <p>
              完整七条公开承诺见 <a href={`${BASE_URL}safety/`}>安全边界页</a>；内容来源与审核标准见 <a href={`${BASE_URL}knowledge/method/`}>知识来源方法</a>。本页不设付费墙，工具免费可玩。
            </p>
          </article>
        </div>
      </section>

      {/* ⑧ 回到工具开始：锚点回跳首屏工具 */}
      <section className="home-closing" aria-labelledby="home-back">
        <h2 id="home-back">回到工具开始</h2>
        <p>
          工具就在首屏：逛完小抄和常见问题，随时回到顶部画布再来一轮。不用注册，点开就能走进药膳小镇。
        </p>
        <div className="home-back-actions">
          <a
            className="home-hero-enter"
            href="#home-tool-top"
            onClick={(event) => {
              event.preventDefault();
              reportUse('back-to-tool');
              document.getElementById('home-tool-top')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              });
            }}
          >
            <span>回到首屏工具</span>
            <small>锚点直达首屏画布</small>
          </a>
          <button type="button" className="home-hero-enter" onClick={() => enterTown('closing')}>
            <span>进入小镇</span>
            <small>南宁已开放漫游 · 手机可玩</small>
          </button>
        </div>
      </section>
    </div>
  );
}

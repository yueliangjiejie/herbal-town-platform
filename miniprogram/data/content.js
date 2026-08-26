// 小程序离线内容包：与仓库审核白名单同步（零域名依赖方案的数据源）。
// 同步来源：
//   - 知识卡 / NPC：clinic/backend/app/routers/town.py 的 APPROVED_KNOWLEDGE 与 NPCS
//   - 英文 TCM 卡：clinic/backend/app/data/tcm_cards_en.json（与网站 /tcm/ 共享同一数据源）
// 内容更新时须同步修改上述来源并重新生成本文件。
const KNOWLEDGE_NOTICE = '知识卡均来自已审核内容，仅用于文化学习，不构成诊断、处方或个体化用药建议。';
const TCM_NOTICE = "English TCM study cards adapt approved knowledge cards for cultural learning only; not medical advice, diagnosis, or prescription.";

const knowledgeCards = [
  {
    "id": "herb-gui-zhi",
    "type": "herb",
    "title": "桂枝：来源与性味学习卡",
    "summary": "用于认识药材来源、性味与传统归经字段，不提供个人用量建议。",
    "source": "审核本草卡片 · v1",
    "scopes": [
      "herb",
      "classic"
    ]
  },
  {
    "id": "herb-ginger-processing",
    "type": "processing",
    "title": "生姜炮制与储存要点",
    "summary": "围绕鉴别、储存、炮制差异建立学习提示，遇到来源不明应停止使用。",
    "source": "审核药材运营条目 · v1",
    "scopes": [
      "processing",
      "source"
    ]
  },
  {
    "id": "seasonal-autumn",
    "type": "seasonal-food",
    "title": "立秋节气食养观察",
    "summary": "记录当季食材与饮食习惯，过敏、孕期、儿童及慢病情况请先咨询专业人员。",
    "source": "审核节气食养卡片 · v1",
    "scopes": [
      "seasonal-food",
      "ingredient",
      "allergy-warning"
    ]
  },
  {
    "id": "compatibility-eighteen",
    "type": "compatibility",
    "title": "十八反：风险规则导览",
    "summary": "展示规则来源和复核入口，不自动判断处方，也不替代医师审核。",
    "source": "配伍安全规则库 · 已审核",
    "scopes": [
      "compatibility",
      "review-status"
    ]
  },
  {
    "id": "classic-safety",
    "type": "classic",
    "title": "经方条文阅读方法",
    "summary": "先区分原文、注家与后世医案，再记录证据、反证与未覆盖维度。",
    "source": "经方学习导读 · 已审核",
    "scopes": [
      "classic",
      "clause",
      "case"
    ]
  }
];

const tcmCards = [
  {
    "id": "gui-zhi-cinnamon-twig",
    "base_id": "herb-gui-zhi",
    "type": "herb",
    "title": "Gui Zhi (Cinnamon Twig): Origin and Traditional Flavor Nature",
    "summary": "A cultural study card on Gui Zhi, the young cinnamon twig treasured in classical Chinese herbalism — where it comes from, how tradition records its flavor nature, and why learners begin with the source.",
    "sections": [
      {
        "heading": "From Tree to Herb",
        "body": "Gui Zhi (桂枝) is the dried young twig of the cassia tree (Cinnamomum cassia), a fragrant evergreen native to southern China. In the materia medica tradition that culminated in works such as the Bencao Gangmu (Compendium of Materia Medica), every herb is introduced through its origin, harvest season and traditional processing before anything else is discussed. Learning an herb the classical way therefore starts with the countryside it grows in, not with what it might be used for."
      },
      {
        "heading": "Reading the Traditional Fields",
        "body": "Classical records describe Gui Zhi as pungent and sweet in flavor and warm in nature, and associate it with traditional channel categories. These fields are a literary system of description refined over centuries of scholarship. For a cultural learner, the exercise is learning to read such fields as the tradition's own vocabulary — as one would read a wine label or a historical gazetteer — rather than as instructions for use."
      },
      {
        "heading": "A Gateway Herb for Learners",
        "body": "Gui Zhi appears in Gui Zhi Tang, a formula honored in teaching tradition as a founding composition of the Shang Han Lun (Treatise on Cold Damage). This makes the herb a common first stop in classical study. In our herbal town, visitors meet Gui Zhi through its source, processing and textual lineage, and any personal health question is directed to the classical-formula clinic rather than answered on the street."
      }
    ],
    "source": "English adaptation of approved card “桂枝：来源与性味学习卡” · v1",
    "scopes": [
      "herb",
      "classic"
    ]
  },
  {
    "id": "ginger-processing-craft",
    "base_id": "herb-ginger-processing",
    "type": "processing",
    "title": "Fresh Ginger in the Herbal Craft: Processing and Storage",
    "summary": "How traditional herb craft treats fresh ginger — the cultural logic of pao zhi processing, fresh versus dried forms, and the craft habit of stopping whenever an herb's origin is unclear.",
    "sections": [
      {
        "heading": "Why Processing Is a Craft",
        "body": "Pao zhi (炮制) is the traditional craft of preparing crude herbs — cleaning, slicing, drying, roasting or steaming — before they ever reach a formula or a kitchen. It is treated in Chinese herbal culture as a discipline of respect: the same plant can serve different roles depending on how it is prepared. Watching an old herbalist process ginger by hand is closer to watching a bookbinder than a factory line."
      },
      {
        "heading": "Fresh, Dried, and In Between",
        "body": "Classical records distinguish fresh ginger, dried ginger and processed forms as distinct materials with distinct names and histories. The distinctions live in the texture, aroma and season of the material — knowledge kept by apprentices through years of handling. For learners, the point is not to memorize uses, but to notice that traditional herb culture classifies by preparation as carefully as by species."
      },
      {
        "heading": "Storage Wisdom and a Safety Habit",
        "body": "The craft's storage rules are plain: keep materials dry, cool and ventilated, away from strong-smelling neighbors, and record when they arrived. And the first safety habit taught in the herb garden is the simplest one — if an herb's origin or identity is unclear, stop using it. Craft knowledge begins with knowing what you are holding."
      }
    ],
    "source": "English adaptation of approved card “生姜炮制与储存要点” · v1",
    "scopes": [
      "processing",
      "source"
    ]
  },
  {
    "id": "autumn-seasonal-eating",
    "base_id": "seasonal-autumn",
    "type": "seasonal",
    "title": "Start of Autumn: A Cultural Guide to Seasonal Eating",
    "summary": "Li Qiu (Start of Autumn) opens the harvest half of the traditional calendar. A cultural tour of how Chinese food culture reads autumn — pears, lily bulbs and white fungus at the market — with modern safety notes.",
    "sections": [
      {
        "heading": "A Calendar of Twenty-four Seasons",
        "body": "The traditional Chinese calendar divides the year into twenty-four solar terms, each with its own climate signal, agricultural task and table custom. Li Qiu (立秋, Start of Autumn) traditionally marks the turn toward harvest, even while the weather stays hot. Food culture treats the terms as a rhythm for the kitchen: what the markets bring, what families cook, what stories are told at the table."
      },
      {
        "heading": "What Autumn Brings to the Table",
        "body": "With the turn of the season, markets fill with ingredients that Chinese cooking has long associated with autumn — crisp pears, lily bulbs, white fungus, lotus root and warming soups. These associations belong to food culture: seasonal cooking, family recipes and regional custom recorded and passed on for generations, in the spirit of the Bencao Gangmu's attention to food and herbs alike."
      },
      {
        "heading": "Eating Well, Eating Safely",
        "body": "Seasonal food culture is enjoyed as culture first. For anyone with food allergies, for pregnant women, for young children and for people managing chronic conditions, dietary changes are worth discussing with a qualified professional. In the herbal town, seasonal observation is a learning activity — and the clinic, not the kitchen, is where personal health questions go."
      }
    ],
    "source": "English adaptation of approved card “立秋节气食养观察” · v1",
    "scopes": [
      "seasonal-food",
      "ingredient",
      "allergy-warning"
    ]
  },
  {
    "id": "eighteen-incompatibilities",
    "base_id": "compatibility-eighteen",
    "type": "compatibility",
    "title": "The Eighteen Incompatibilities: Reading a Classic Caution List",
    "summary": "One of the most famous mnemonics in Chinese herbal culture lists eighteen pairings that tradition treats with special caution. What the list is, where it comes from, and why it is read as a caution — never as a verdict.",
    "sections": [
      {
        "heading": "A Mnemonic Centuries Old",
        "body": "The “Eighteen Incompatibilities” (十八反) is a verse mnemonic transmitted alongside the classics, listing herb pairings that traditional teaching flagged for special care. Mnemonics like this were how pre-modern scholarship carried safety culture across generations of students — compact, memorable, and meant to be unpacked with a teacher."
      },
      {
        "heading": "Caution, Not Verdict",
        "body": "The list's role in the living tradition is to slow people down, not to replace judgment. Historical commentaries debate its scope and exceptions; experienced practitioners treat it as a checkpoint that invites a second look. Any attempt to read it as a simple yes-no quiz flattens centuries of interpretation into a party trick."
      },
      {
        "heading": "Why Humans Stay in the Loop",
        "body": "In our herb market scene, the incompatibility list is displayed the way a museum displays a warning bell: with its source, its history and its review status. No automatic judgment is made about any recipe or prescription. Pairing decisions belong to qualified practitioners in the classical-formula clinic, where review by a licensed doctor is part of the workflow."
      }
    ],
    "source": "English adaptation of approved card “十八反：风险规则导览” · v1",
    "scopes": [
      "compatibility",
      "review-status"
    ]
  },
  {
    "id": "reading-classic-formulas",
    "base_id": "classic-safety",
    "type": "classic",
    "title": "How to Read a Classic Formula Text: A Beginner's Method",
    "summary": "Classical formula texts layer original lines, later commentaries and case records into a single page. A beginner-friendly method for telling the three voices apart and keeping honest study notes.",
    "sections": [
      {
        "heading": "Three Voices in One Page",
        "body": "Open a classical formula book and you are usually hearing three voices at once: the original text, commentaries written centuries later, and case records collected by individual physicians. The first skill of classical study is learning to hear them separately — noticing where the original line ends and the gloss begins, the way a musician separates the score from the performance."
      },
      {
        "heading": "Notes That Respect Evidence",
        "body": "The study method taught in the town's academy is deliberately plain: record what the text says, where it says it, which edition it comes from, what evidence supports a reading, and — just as important — what the text does not cover. Honest notes about the blank spaces are what keep classical study from drifting into folklore."
      },
      {
        "heading": "From Reading to the Clinic Door",
        "body": "Reading culture and clinical practice are kept politely separate in the herbal town. Study groups, source-checking tasks and knowledge cards stay in the cultural learning spaces; anything involving a real person's health is walked to the classical-formula clinic, where structured intake and doctor review take over. The boundary is the town's quietest and most important feature."
      }
    ],
    "source": "English adaptation of approved card “经方条文阅读方法” · v1",
    "scopes": [
      "classic",
      "clause",
      "case"
    ]
  }
];

const npcs = [
  {
    "id": "li-shizhen",
    "name": "李时珍",
    "role": "本草整理者",
    "scene": "本草书院"
  },
  {
    "id": "old-herbalist",
    "name": "老药工",
    "role": "炮制与鉴别者",
    "scene": "百草园"
  },
  {
    "id": "seasonal-dietitian",
    "name": "节气食养师",
    "role": "食养教育者",
    "scene": "药膳食坊"
  },
  {
    "id": "diet-kitchenkeeper",
    "name": "药膳掌柜",
    "role": "药膳与任务引导者",
    "scene": "药膳食坊"
  },
  {
    "id": "clinic-guide",
    "name": "经方医馆先生",
    "role": "医馆入口引导者",
    "scene": "经方医馆"
  },
  {
    "id": "safety-inspector",
    "name": "安全巡检官",
    "role": "配伍风险提示者",
    "scene": "药材集市"
  }
];

module.exports = {KNOWLEDGE_NOTICE, TCM_NOTICE, knowledgeCards, tcmCards, npcs};

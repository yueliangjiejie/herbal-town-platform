// 小程序离线内容包：与仓库审核白名单同步（零域名依赖方案的数据源）。
// 同步来源：
//   - 知识卡 / NPC：clinic/backend/app/routers/town.py 的 APPROVED_KNOWLEDGE 与 NPCS
//   - 英文 TCM 卡：clinic/backend/app/data/tcm_cards_en.json（与网站 /tcm/ 共享同一数据源）
// 原有学习卡保留在本文件；目录派生卡只有同时具备审核人和审核时间才允许合并发布。
const KNOWLEDGE_NOTICE = '知识卡仅用于文化学习，不构成诊断、处方或个体化用药建议。';
const TCM_NOTICE = "English TCM study cards adapt approved knowledge cards for cultural learning only; not medical advice, diagnosis, or prescription.";

const foodMedicinalCards = require('./food_medicinal_cards');
const foodMedicinalCatalog = require('./food_medicinal_catalog');

const knowledgeCards = [
  {
    "id": "herb-gui-zhi",
    "type": "herb",
    "title": "桂枝｜先分清桂枝、桂皮，再读本草字段",
    "summary": "从植物部位、名称辨析、传统性味字段和经典阅读入口认识桂枝；传统字段用于学习，不等于个人用药建议。",
    "keywords": ["桂枝", "桂皮", "肉桂", "桂枝汤", "来源", "性味", "归经", "本草"],
    "sections": [
      {"heading": "先记一个区别", "body": "桂枝、桂皮、肉桂在日常称呼中容易混淆，但它们不是同一个商品名。学习时先看包装上的品名、来源、部位和规格，不要因为都带“桂”字就互相替代。"},
      {"heading": "看卡片的四个字段", "body": "来源回答“它来自哪里”，部位回答“取植物哪一部分”，炮制回答“经过怎样的处理”，性味与归经是传统本草的分类语言。四类字段要分开阅读，不能把分类字段直接翻译成个人功效。"},
      {"heading": "怎样读得更可靠", "body": "按“原文—版本—注家—医案”的顺序记录。先确认原文和版本，再看后世解释，最后标出文本没有覆盖的内容；不要只凭短视频或单句功效介绍下结论。"},
      {"heading": "小镇里的学习任务", "body": "你可以继续追问：桂枝与桂皮怎样区分？这张卡的来源字段是什么？它在经典文本中出现在哪里？涉及个人症状、处方或用量时，请转到经方医馆。"}
    ],
    "source": "项目审核本草卡片 · v2（传统字段需核对原文）",
    "scopes": [
      "herb",
      "classic"
    ]
  },
  {
    "id": "herb-ginger-processing",
    "type": "processing",
    "title": "生姜｜怎么挑、怎么存、鲜姜和干姜怎么分",
    "summary": "买姜看完整、自然、坚实和无霉变；家庭储存重在阴凉、通风、干燥；鲜姜、干姜和药材炮制品不能按同一种材料理解。",
    "keywords": ["生姜", "姜", "嫩姜", "老姜", "姜母", "干姜", "炮制", "储存", "发霉", "变质", "怎么挑", "怎么存"],
    "sections": [
      {"heading": "买姜先看四件事", "body": "选表皮完整、颜色自然、块体饱满、质地坚硬的生姜。避开软化、出水、有黏液、虫蛀、霉变、腐烂或切口明显变褐变黑的姜；刺鼻化学气味也应提高警惕。"},
      {"heading": "家庭怎么保存", "body": "放在阴凉、通风、干燥处，避免阳光直射和潮湿闷袋，不要与强气味物品混放。官方消费提示给出约10—15℃、相对湿度70%—80%的储存参考；家庭最重要的是保持干燥通风并定期检查。"},
      {"heading": "鲜姜、干姜、炮制品不是一回事", "body": "鲜姜是日常厨房食材；干姜是经过干燥处理的另一种材料；炮制是中药材加工语境中的专业术语，家庭切片、爆香或煮汤不能直接等同于药材炮制。名称和处理方式不同，不能自行替换。"},
      {"heading": "发芽和腐败要分开看", "body": "看到芽、软烂、霉点、黏液、酸败味或其他异常时，不要继续把异常部分混入食物；尤其不要用“削掉一点”来掩盖明显腐烂。来源、状态不清楚时，停止使用并咨询食品或药材专业人员。"},
      {"heading": "可以怎么学", "body": "拿一块姜记录：品名、购买日期、外观、气味、储存位置和几天后的变化。这样比背“暖身”“祛湿”等泛化标签更能建立可复查的食材观察能力。"}
    ],
    "source": "广州市南沙区市场监管局食品安全提示（2026）· 国家卫生健康委食药物质目录",
    "scopes": [
      "processing",
      "source"
    ]
  },
  {
    "id": "seasonal-autumn",
    "type": "seasonal-food",
    "title": "立秋｜把节气变成一张可观察的餐桌记录",
    "summary": "立秋是传统历法中的节气节点；用市场食材、家常做法和地域习惯记录季节变化，不把节气饮食写成治病承诺。",
    "keywords": ["立秋", "节气", "秋天", "梨", "百合", "银耳", "莲藕", "食材", "餐桌", "季节"],
    "sections": [
      {"heading": "立秋看什么", "body": "先记录日期、天气、市场上常见的食材和家里实际做了什么。节气是观察时间和饮食文化的入口，不代表当天必须吃某一种食物。"},
      {"heading": "把“养生”写具体", "body": "与其写“秋季必吃、吃了就能怎样”，不如记录食材名称、产地或购买渠道、处理方式、口感、家庭记忆和当地叫法。具体记录才方便复查和比较。"},
      {"heading": "一张家庭观察卡", "body": "可以填写：本周一味食材、一道家常做法、一个地域故事、一个需要核对的来源。把文化叙事和个人健康判断分开，卡片会更可靠。"},
      {"heading": "安全边界", "body": "过敏、孕期、儿童、慢病或正在用药的人，不要依据节气卡自行改变饮食或停药；遇到个人健康问题，请咨询合格专业人员。"}
    ],
    "source": "2026年节气数据（香港天文台）· 项目节气食养观察卡",
    "scopes": [
      "seasonal-food",
      "ingredient",
      "allergy-warning"
    ]
  },
  {
    "id": "compatibility-eighteen",
    "type": "compatibility",
    "title": "十八反｜把口诀当作复核提醒，不当成处方结论",
    "summary": "十八反是传统本草学习中的配伍警示口诀；学习重点是核对版本、原文和解释，不把它简化成自动判方或自行配伍依据。",
    "keywords": ["十八反", "配伍", "禁忌", "甘草", "甘遂", "乌头", "半夏", "藜芦", "复核"],
    "sections": [
      {"heading": "它是什么", "body": "十八反通常以口诀形式出现在传统中药配伍学习中，用来提醒学习者对某些组合进行特别核对。它首先是一项需要追溯来源和解释传统的学习内容。"},
      {"heading": "不要只做对错题", "body": "遇到一组药名，要记录出处、版本、注家解释、适用语境和争议点。把复杂传统压缩成“绝对能用/绝对不能用”，会丢失重要上下文。"},
      {"heading": "小镇只做提醒", "body": "小镇可以展示规则来源、相关知识卡和复核入口，但不会根据用户输入自动判断处方，也不会告诉用户自行怎样组合药材。"},
      {"heading": "何时转医馆", "body": "只要问题涉及真实处方、个人疾病、正在服用的药物或剂量，就停止在小镇继续推断，转入经方医馆由专业人员审核。"}
    ],
    "source": "项目配伍安全规则库 · 传统文献版本与适用范围待复核",
    "scopes": [
      "compatibility",
      "review-status"
    ]
  },
  {
    "id": "classic-safety",
    "type": "classic",
    "title": "经方条文｜用“原文—注家—医案”三栏读经典",
    "summary": "读经方资料时先区分原文、后世注解和医案，再记录版本、证据、反证与未覆盖内容，避免把学习笔记当成诊疗结论。",
    "keywords": ["经方", "条文", "伤寒论", "原文", "注家", "医案", "证据", "反证", "版本"],
    "sections": [
      {"heading": "第一栏：原文", "body": "抄下篇名、条文编号或页码，并注明所用版本。原文是证据起点，不能用搜索摘要、转述或记忆替代。"},
      {"heading": "第二栏：注家", "body": "把后世解释单独放一栏，标明作者和出处。不同注家可能有不同读法，不能把某一家的解释伪装成原文。"},
      {"heading": "第三栏：医案", "body": "医案是特定人物、时间和条件下的记录，不等于普遍适用规则。阅读时同时记录当时的背景和文本没有说明的部分。"},
      {"heading": "做一条诚实的学习笔记", "body": "最后补上：我确认了什么、依据在哪里、还缺什么、哪些内容需要老中医复核。涉及个人症状或用方时，回到经方医馆。"}
    ],
    "source": "经方学习导读 · 版本、原文与医案需逐条核对",
    "scopes": [
      "classic",
      "clause",
      "case"
    ]
  }
];

// 自动匹配和脚本生成不能替代人工审核。缺少审核人或审核时间的目录派生卡不进入公开页面和 NPC。
const reviewedFoodMedicinalCards = foodMedicinalCards.filter(card => (
  card.review_status === 'approved' && card.reviewed_by && card.reviewed_at
));
const publishedKnowledgeCards = knowledgeCards.concat(reviewedFoodMedicinalCards);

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

module.exports = {
  KNOWLEDGE_NOTICE,
  TCM_NOTICE,
  foodMedicinalCatalog,
  knowledgeCards: publishedKnowledgeCards,
  tcmCards,
  npcs
};

from __future__ import annotations

import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import TownSceneContent


DIET_CARDS = {
    "三街两巷·本草书院": ("老友粉文化观察", ["米粉", "豆豉", "酸笋", "蒜末"], "记录传统风味与制作步骤；按个人耐受调整辛辣。"),
    "南宁孔庙·典籍廊": ("壮乡五色糯米饭", ["糯米", "植物染色食材"], "认识节庆饮食文化；植物原料须来源清楚。"),
    "五象湖·四季食养亭": ("莲藕排骨汤", ["莲藕", "排骨", "姜"], "作为家常汤品记录食材与烹饪时间，不描述治疗效果。"),
    "美丽南方·节气田园": ("时蔬杂粮粥", ["当季蔬菜", "大米", "杂粮"], "依据当季供应选择食材，充分清洗并煮熟。"),
    "广西药用植物园·南方药圃": ("罗汉果饮食文化卡", ["罗汉果", "饮用水"], "只介绍广西特色物产与传统饮用方式，不提供个体用量。"),
    "青秀山·药香径": ("茉莉花茶文化卡", ["茶叶", "茉莉花"], "记录南宁花茶文化；儿童、孕期及对咖啡因敏感者需谨慎。"),
    "扬美古镇·古埠药膳摊": ("扬美沙糕文化卡", ["糯米", "糖", "芝麻"], "了解古镇糕点工艺；关注糖和糯米的个人耐受。"),
    "大明山·山野本草站": ("山野菌菇安全课", ["可食用菌菇", "时蔬"], "不采食来源不明的野生菌，必须充分煮熟。"),
    "南宁水街·百子柜": ("生榨米粉文化卡", ["米浆", "肉末", "葱花"], "记录水街饮食记忆，注意原料新鲜和彻底加热。"),
    "建政路·非遗食集": ("南宁酸嘢文化卡", ["时令果蔬", "食盐", "醋"], "了解腌渍风味；关注盐、糖与食品卫生。"),
    "邕江·水岸药膳廊": ("柠檬鸭文化卡", ["鸭肉", "酸柠檬", "姜蒜"], "作为地方菜文化记录，不宣传医疗功效。"),
    "民歌湖·草木听歌径": ("桂花米露文化卡", ["大米", "桂花", "饮用水"], "使用可食用且来源明确的桂花原料。"),
    "广西民族博物馆·壮乡食养馆": ("壮乡饮食文化导览", ["糯米", "时令蔬菜"], "尊重民族饮食资料来源，不虚构景区合作或医疗服务。"),
    "南宁园博园·八桂膳亭": ("八桂时蔬汤", ["当季蔬菜", "菌菇", "姜"], "以食材识别和烹饪安全为主，不根据体质自动推荐。"),
}

SCENE_CATALOG = [
    ("shuyuan", 0, "三街两巷·本草书院", "从老南宁街巷、骑楼与饮食记忆出发，认识地方饮食文化。", "广西文旅厅：老南宁·三街两巷历史文化街区", "📖", False),
    ("shuyuan", 1, "南宁孔庙·典籍廊", "以南宁孔庙博物馆为人文灵感，阅读典籍与地方草木故事。", "广西文旅厅：南宁孔庙博物馆", "🌿", False),
    ("yaoshanguan", 0, "五象湖·四季食养亭", "以五象湖公园为休憩灵感，记录四季家常食材与餐桌故事。", "南宁市文旅公开资料：五象湖公园", "🍲", False),
    ("yaoshanguan", 1, "美丽南方·节气田园", "以特色种植和乡村休闲为灵感，建立节气食材观察手账。", "南宁市文旅公开资料：美丽南方", "📋", False),
    ("baicaoyuan", 0, "广西药用植物园·南方药圃", "了解药用植物资源保护、科普教育与南方特色植物。", "广西药用植物园公开资料", "🌱", False),
    ("baicaoyuan", 1, "青秀山·药香径", "以青秀山植物景观和绿城生态为灵感，观察四季草木变化。", "青秀山风景名胜旅游区公开资料", "🥗", False),
    ("yeshi", 0, "扬美古镇·古埠药膳摊", "从古镇与古埠饮食记忆中收集家乡菜故事。", "南宁市江南区扬美古镇公开资料", "🍜", False),
    ("yeshi", 1, "大明山·山野本草站", "以大明山生态景观为灵感认识山野草木与采食安全。", "南宁大明山风景旅游区公开资料", "🥤", False),
    ("yaopu", 0, "南宁水街·百子柜", "从水街非遗美食与老南宁生活中认识食材名称和来源。", "南宁市文旅公开资料：水街", "🗃️", False),
    ("yaopu", 1, "建政路·非遗食集", "记录传统饮食商圈与制作技艺，不展示未经审核的疗效宣传。", "南宁市文旅公开资料：建政路", "🔥", False),
    ("jiangbian", 0, "邕江·水岸药膳廊", "沿邕江收集码头、桥梁与城市饮食记忆。", "南宁市文旅公开资料：百里秀美邕江", "🌉", False),
    ("jiangbian", 1, "民歌湖·草木听歌径", "把南宁民歌文化、滨水夜景与草木观察写进旅行手账。", "南宁市文旅公开资料：民歌湖", "⛰️", False),
    ("jyiguan", 0, "广西民族博物馆·壮乡食养馆", "从民族饮食文化进入小镇数字医馆，不暗示景区合作。", "广西民族博物馆公开资料", "🏥", True),
    ("jyiguan", 1, "南宁园博园·八桂膳亭", "从八桂园林文化进入食材与体质学习工具。", "南宁园博园公开资料", "📋", False),
]

# 桂林整城候选只进入待审队列；来源与逐点正文见 docs/city-packs/guilin/scene-content.candidate.json。
GUILIN_SCENE_CATALOG = [
    ("elephant-hill", 0, "象鼻山意象观察", "先看左上方拱起的山体：画师借用了象鼻山‘巨象临江饮水’的轮廓。文旅部介绍，真实象鼻山位于漓江与桃花江交汇处，水月洞是其景观之一；画中的拱洞与道路是艺术重组，不是景区导览。", "象鼻山：从轮廓读地标", "在图上指出拱形山体，再分开说出‘官方资料确认的地标’与‘画师设计的游戏道路’。", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
    ("elephant-hill", 1, "黄色花木色彩观察", "象鼻山意象旁铺着一片黄色花木，亭阁、石阶和花色把视线引向山体。这里能学的是画面如何构图；像素图没有叶、花、果的可核验细节，不能把黄色花木直接认作桂花或药材。", "花色与山体的构图", "先找花色、再找石阶、最后找山形，记录视线如何移动；植物品种留待真实标本核对。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("central-square", 0, "山水地图辨路", "从画中广场可以分别走向山体与石桥。真实桂林的‘两江四湖’指漓江、桃花江和榕湖、杉湖、桂湖、木龙湖；这六个名字来自文旅部资料，并不能从这幅虚构像素图的位置推定出来。", "两江四湖，与游戏地图分开读", "说出两条江、四座湖的名称，再在游戏里另找一条可行走道路；不要把二者当成同一张导航图。", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
    ("central-square", 1, "本草书院外观观察", "广场旁的传统屋顶建筑被设计成‘本草书院’，是游戏里的阅读站，不是桂林真实院校。文旅部的象山资料同时提到山水与历史人文：读一座城市，不能只看风景，还要分清真实史迹与画师增设的建筑。", "虚构书院里的真假线索", "找出书院屋顶，再回答：这栋建筑有无独立史料？目前没有，所以只保留为游戏场景。", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
    ("north-bridge", 0, "石桥结构观察", "北侧石桥被画成多孔桥：桥面是步行线，桥孔下是水。它是为漫游设计的像素桥，不对应‘两江四湖’资料中的任何一座真实桥；辨认桥面和水域，是理解这张地图碰撞网格的第一步。", "桥孔下是水，桥面上是路", "沿桥面移动一次，观察角色为何不能从桥孔直接走进水里。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("north-bridge", 1, "江岸亭阁观察", "桥东端的亭阁是画中转向标。真实象山景区资料列有普贤塔、水月洞和摩崖石刻；这些名称都有特定对象，不能把画中的任意亭阁叫作普贤塔，也不能把像素墙面称为摩崖石刻。", "亭阁不是普贤塔", "先辨认画中亭阁，再到来源中核对‘普贤塔’所指；不以画面外形代替文物认定。", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
    ("west-food-hall", 0, "桂林米粉资料核对", "桂林米粉不只是一个菜单名。广西人大网记载，2026 年《桂林市桂林米粉产业发展条例》获批准，立法讨论把卤菜粉作为代表，并围绕米粉、卤水、卤菜等要素厘清范围。这里谈的是地方饮食与产业文化，不是养生功效。", "一碗米粉，怎样成为城市文化", "比较‘卤菜粉’与泛称‘桂林米粉’的范围，想想为什么地方食品需要清晰的名称与标准。", "src-gxrd-guilin-rice-noodles-2026"),
    ("west-food-hall", 1, "家乡饮食记忆", "画中西侧厨房只是虚构场景，却适合存一份真实的饮食记忆：你熟悉的米粉是什么口感、由谁制作、什么时候吃？这些是个人经历，不应被写成‘桂林所有人都这样吃’；投稿与照片也不会自动公开。", "我的桂林味道从哪来", "用‘我见过／我尝过’记录具体人、地点和做法；把个人记忆与官方资料中的公共事实分开。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("east-herb-hall", 0, "草木陈列观察", "东侧馆舍画着成排绿色陈列，与山水配色呼应；但图像没有叶脉、花果和产地等鉴定信息。‘看起来像草药’不是植物名称证据，更不能据此写出药性、用量或食用建议。", "先观察，再决定能否命名", "列出颜色与摆放位置两项可见事实，再列出品种、用途两项仍需真实标本和审核的未知项。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("east-herb-hall", 1, "恭城油茶资料核对", "从桂林市区把视线移到恭城：文旅部的恭城乡村线路把‘恭城油茶、恭城月柿’并列为特色美食。两者是地方饮食文化线索，并不是画中馆舍售卖的商品；这里也不推断油茶的配方或健康效果。", "恭城油茶与月柿的地方记忆", "在资料中找出油茶与月柿同列的位置，再说清‘地方特色’与‘个人适合饮用’是两种不同问题。", "src-mct-gongcheng-oil-tea-2023"),
    ("south-landing", 0, "南岸石桥观察", "南侧窄桥把广场和画中江岸连在一起，走到桥上能同时看到近处的石栏、水面和远处层叠的山峰。桥是虚构画面中的路，不等于漓江或桃花江上的某一座真实桥。", "站在桥上读三层景", "按‘桥栏—水面—远山’顺序描述所见，再核对角色仍站在桥面可行走区。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("south-landing", 1, "水岸景观观察", "回看画中的水面，山峰和桥影被放在同一幅图里。现实资料则指出，象山景区位于漓江与桃花江交汇处；画中水道的形状、方向与距离都经过艺术创作，不能据此辨认真实河道。", "画中水道与真实两江", "用一句话描述画中的水，再准确说出官方资料中的两条江；不要画出未经核验的真实路线。", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
]
GUILIN_SCENE_ART = {
    ("elephant-hill", 0): "⛰️", ("elephant-hill", 1): "🌼",
    ("central-square", 0): "🗺️", ("central-square", 1): "📖",
    ("north-bridge", 0): "🌉", ("north-bridge", 1): "🏮",
    ("west-food-hall", 0): "🍜", ("west-food-hall", 1): "📋",
    ("east-herb-hall", 0): "🌿", ("east-herb-hall", 1): "🍵",
    ("south-landing", 0): "🚶", ("south-landing", 1): "🌊",
}


def seed_town_scene_contents(db: Session) -> None:
    if not db.scalar(select(TownSceneContent.id).where(TownSceneContent.city_id == "nanning").limit(1)):
        for zone_id, scene_index, name, summary, source, art, clinic_entry in SCENE_CATALOG:
            dish_title, ingredients, preparation = DIET_CARDS[name]
            db.add(TownSceneContent(
                city_id="nanning", zone_id=zone_id, scene_index=scene_index, name=name,
                summary=summary, dish_title=dish_title, ingredients_json=json.dumps(ingredients, ensure_ascii=False),
                preparation=preparation, source=source,
                safety_notice="文化学习与饮食记录，不构成医疗建议；过敏、孕期、儿童及慢病饮食请咨询专业人员。",
                art=art, clinic_entry=1 if clinic_entry else 0,
                status=1,
            ))
    existing = set(db.execute(select(TownSceneContent.zone_id, TownSceneContent.scene_index).where(
        TownSceneContent.city_id == "guilin",
    )).all())
    for zone_id, scene_index, name, summary, dish_title, preparation, source in GUILIN_SCENE_CATALOG:
        if (zone_id, scene_index) in existing:
            continue
        db.add(TownSceneContent(
            city_id="guilin", zone_id=zone_id, scene_index=scene_index, name=name,
            summary=summary, dish_title=dish_title, ingredients_json="[]", preparation=preparation,
            source=source,
            safety_notice="仅供地方文化学习；地图是艺术创作，不是真实景区导览，不构成诊断、处方或个体化饮食建议。",
            art=GUILIN_SCENE_ART[zone_id, scene_index], status=1,
        ))


def scene_content_payload(item: TownSceneContent) -> dict:
    try:
        ingredients = json.loads(item.ingredients_json or "[]")
    except json.JSONDecodeError:
        ingredients = []
    return {
        "id": item.id, "city_id": item.city_id, "zone_id": item.zone_id,
        "scene_index": item.scene_index, "name": item.name, "summary": item.summary,
        "dish_title": item.dish_title, "ingredients": ingredients,
        "preparation": item.preparation, "source": item.source,
        "safety_notice": item.safety_notice, "art": item.art,
        "clinic_entry": bool(item.clinic_entry), "status": item.status,
    }

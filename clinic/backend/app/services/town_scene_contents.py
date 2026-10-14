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
    ("elephant-hill", 0, "象鼻山意象观察", "画面左上，一座山向江面伸出长鼻，像巨象俯身饮水。真实的象鼻山立在漓江与桃花江交汇处；山体中的水月洞，让这幅桂林意象有了值得细看的轮廓。", "象鼻山：从轮廓读地标", "先找象鼻与水月洞的形状，再试着说说：为什么这座山会成为桂林的城市记忆？", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
    ("elephant-hill", 1, "黄色花木色彩观察", "黄色花木沿石阶铺开，亭阁藏在山与树之间。暖色的花园与青绿山水相映，让目光自然走向象鼻山。", "花色与山体的构图", "按花园、石阶、山形的顺序看一遍，找出画面里最吸引你的一处颜色。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("central-square", 0, "山水地图辨路", "从画中广场出发，能走向山、桥与水岸。桂林的‘两江四湖’有六个真实名字：漓江、桃花江、榕湖、杉湖、桂湖和木龙湖。认识它们，再去看这张山水画的布局。", "两江四湖，与游戏地图分开读", "试着记住两条江、四座湖的名字，再选一条游戏中的步道继续走。", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
    ("central-square", 1, "本草书院外观观察", "广场旁的本草书院是游戏里的阅读站。桂林的山水也承载人文故事：象山景区资料还提到摩崖石刻。走进书院，就从‘看山’转向‘读山’。", "虚构书院里的真假线索", "看一眼书院屋顶，再想想：一处景观可以留下哪些文字与故事？", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
    ("north-bridge", 0, "石桥结构观察", "北侧的多孔石桥跨过青绿水面，把两岸亭阁连在一起。桥孔透出水色，桥面则是一条可漫步的线。", "桥孔下是水，桥面上是路", "沿桥走一段，找出你最喜欢的一处桥孔与倒影。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("north-bridge", 1, "江岸亭阁观察", "桥东端的亭阁让人停下来回望山水。真实象山景区还有普贤塔、水月洞和摩崖石刻；画里的亭阁则是漫游时用来转向的视觉标记。", "亭阁与普贤塔", "站在亭阁边回望石桥，再从资料里找出普贤塔的名字。", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
    ("west-food-hall", 0, "桂林米粉资料核对", "一碗桂林米粉，串起米粉、卤水和卤菜。广西人大网介绍当地推动桂林米粉立法时，专门讨论了以卤菜粉为代表的品类与制作要素。地方味道，也能成为一座城认真守护的文化。", "一碗米粉，怎样成为城市文化", "看看‘米粉、卤水、卤菜’三个词，选一个你最想了解的制作环节。", "src-gxrd-guilin-rice-noodles-2026"),
    ("west-food-hall", 1, "家乡饮食记忆", "画中西侧飘着厨房的热气。你记忆里的一碗米粉，可能连着清晨的街巷、熟悉的手艺和一次与家人同桌的时光。城市味道，也藏在每个人不同的经历里。", "我的桂林味道从哪来", "想起一段与米粉有关的个人记忆：那是在什么时候、和谁一起吃的？", "src-guilin-user-selected-gallery-2026-10-13"),
    ("east-herb-hall", 0, "草木陈列观察", "东侧馆舍里，一排排绿植与窗外山水呼应。走近时，先看颜色、形状和摆放方式；真正认识一株草木，还需要看到它的叶、花与果。", "先观察，再决定能否命名", "找出两处绿色陈列，说说它们在画里有哪些相同与不同。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("east-herb-hall", 1, "恭城油茶资料核对", "离开市区，桂林还有恭城的味道。文化和旅游部的恭城乡村线路把恭城油茶与恭城月柿并列介绍：一杯茶、一枚柿子，都是认识地方饮食的入口。", "恭城油茶与月柿的地方记忆", "记住‘油茶’与‘月柿’两个名字，下次遇见恭城故事时再找找它们。", "src-mct-gongcheng-oil-tea-2023"),
    ("south-landing", 0, "南岸石桥观察", "南侧窄桥把广场与江岸连成一条路。近处石栏、中间水面、远处山峰，三个层次一叠，便有了桂林山水画的纵深感。", "站在桥上读三层景", "站上桥面，按‘桥栏—水面—远山’的顺序说出你看到的景色。", "src-guilin-user-selected-gallery-2026-10-13"),
    ("south-landing", 1, "水岸景观观察", "水面把桥影和远山收进同一幅画。离开游戏画面，真实象山景区所在的是漓江与桃花江交汇处；两个江名，为这段山水记忆落下了地理坐标。", "画中水道与真实两江", "回望画中的水，再说出真实象山景区旁的两条江。", "src-guilin-user-selected-gallery-2026-10-13；src-mct-xiangshan"),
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

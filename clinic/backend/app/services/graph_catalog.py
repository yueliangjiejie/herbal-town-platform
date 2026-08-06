import json
from collections import deque
from pathlib import Path
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models import GraphRelation, KnowledgeItem

CATALOG = json.loads((Path(__file__).parents[1] / "data" / "graph_catalog.json").read_text(encoding="utf-8"))
NODES = CATALOG["nodes"]
EDGES = CATALOG["edges"]
# The imported 133-edge catalog contained three referenced syndrome IDs that
# were absent from its node list. Materialize them instead of creating ghosts.
_known_ids = {node["id"] for node in NODES}
for _edge in EDGES:
    for _endpoint in (_edge["source"], _edge["target"]):
        if _endpoint not in _known_ids and _endpoint.startswith("syndrome_"):
            _name = _endpoint.removeprefix("syndrome_")
            NODES.append({"id": _endpoint, "label": _name, "type": "Syndrome", "properties": {"name": _name, "migration_note": "补齐原图谱边引用的缺失证型节点"}})
            _known_ids.add(_endpoint)
NODE_BY_ID = {node["id"]: node for node in NODES}
TYPE_MAP = {"Formula": "经方", "Herb": "药材", "Syndrome": "证型", "Clause": "条文", "Acupoint": "穴位", "Symptom": "症状"}
TYPE_PREFIX = {"Formula": "formula", "Herb": "herb", "Syndrome": "syndrome", "Clause": "clause", "Acupoint": "acupoint", "Symptom": "symptom"}
NODE_SOURCES = {
    "Formula": "《伤寒论》经方知识整理", "Herb": "传统中药学知识整理", "Syndrome": "《伤寒论》六经证候整理",
    "Clause": "《伤寒论》条文", "Acupoint": "针灸学穴位知识整理", "Symptom": "六经证候症状关联整理",
}
EDGE_SOURCES = {
    "CONTAINS": "经方组成知识整理", "INDICATES": "《伤寒论》方证关联整理", "CITES": "《伤寒论》相关条文",
    "HAS_SYMPTOM": "六经证候特征整理", "TREATED_BY": "针灸配穴知识整理（需专业复核）",
}
ADJACENCY: dict[str, list[str]] = {}
for edge in EDGES:
    ADJACENCY.setdefault(edge["source"], []).append(edge["target"])
    ADJACENCY.setdefault(edge["target"], []).append(edge["source"])


def node_id(entity_type: str, entity_name: str) -> str:
    if entity_type not in TYPE_PREFIX:
        raise ValueError("不支持的节点类型")
    if entity_type == "Clause" and entity_name.startswith("伤寒论#"):
        entity_name = entity_name.replace("伤寒论#", "shanghanlun#", 1)
    return f"{TYPE_PREFIX[entity_type]}_{entity_name}"


def catalog_info() -> dict:
    types = []
    for key, label in TYPE_MAP.items():
        options = [{"id": node["id"], "name": node["label"]} for node in NODES if node["type"] == key]
        types.append({"value": key, "label": label, "count": len(options), "options": options})
    return {"version": CATALOG["version"], "node_count": len(NODES), "edge_count": len(EDGES), "types": types}


def subgraph(entity_type: str, entity_name: str, depth: int) -> dict:
    start = node_id(entity_type, entity_name)
    if start not in NODE_BY_ID:
        return {"found": False, "nodes": [], "links": [], "depth": depth}
    visited, frontier = {start}, {start}
    for _ in range(depth):
        next_frontier = {neighbor for current in frontier for neighbor in ADJACENCY.get(current, []) if neighbor not in visited}
        visited.update(next_frontier); frontier = next_frontier
        if not frontier: break
    return {"found": True, "nodes": [serialize_node(NODE_BY_ID[item]) for item in visited],
            "links": [serialize_edge(edge) for edge in EDGES if edge["source"] in visited and edge["target"] in visited], "depth": depth}


def shortest_path(from_type: str, from_name: str, to_type: str, to_name: str) -> dict:
    source, target = node_id(from_type, from_name), node_id(to_type, to_name)
    if source not in NODE_BY_ID or target not in NODE_BY_ID:
        return {"found": False, "nodes": [], "links": [], "depth": None}
    queue, visited, previous = deque([source]), {source}, {}
    while queue:
        current = queue.popleft()
        if current == target: break
        for neighbor in ADJACENCY.get(current, []):
            if neighbor not in visited:
                visited.add(neighbor); previous[neighbor] = current; queue.append(neighbor)
    if target not in visited:
        return {"found": False, "nodes": [], "links": [], "depth": None}
    path = [target]
    while path[-1] != source: path.append(previous[path[-1]])
    path.reverse(); pairs = {frozenset((path[i], path[i + 1])) for i in range(len(path) - 1)}
    links = [serialize_edge(edge) for edge in EDGES if frozenset((edge["source"], edge["target"])) in pairs]
    return {"found": True, "nodes": [serialize_node(NODE_BY_ID[item]) for item in path], "links": links, "depth": len(path) - 1}


def serialize_node(node: dict) -> dict:
    return {"id": node["id"], "name": node["label"], "category": node["type"], "category_label": TYPE_MAP[node["type"]], "properties": node.get("properties", {})}


def serialize_edge(edge: dict) -> dict:
    return {"source": edge["source"], "target": edge["target"], "name": edge["relation"], "evidence": EDGE_SOURCES.get(edge["relation"], "中医知识关联整理")}


def sync_catalog(db: Session) -> None:
    """Idempotently persist the catalog in Codex's governed knowledge tables."""
    item_ids: dict[str, int] = {}
    for node in NODES:
        item_type = TYPE_MAP[node["type"]]
        item = db.scalar(select(KnowledgeItem).where(KnowledgeItem.item_type == item_type, KnowledgeItem.title == node["label"]))
        source = node.get("properties", {}).get("source") or NODE_SOURCES[node["type"]]
        if not item:
            props = node.get("properties", {})
            item = KnowledgeItem(item_type=item_type, title=node["label"], summary=str(props.get("description") or props.get("text") or props.get("name") or "")[:500],
                                 content=json.dumps(props, ensure_ascii=False), source=source, status=2, created_by=None)
            db.add(item); db.flush()
        elif item.source.startswith("WorkBuddy 图谱目录"):
            item.source = source
        item_ids[node["id"]] = item.id
    for edge in EDGES:
        source_id, target_id = item_ids[edge["source"]], item_ids[edge["target"]]
        relation = db.scalar(select(GraphRelation).where(GraphRelation.source_item_id == source_id, GraphRelation.target_item_id == target_id,
                                                          GraphRelation.relation_type == edge["relation"]))
        evidence = EDGE_SOURCES.get(edge["relation"], "中医知识关联整理")
        if not relation:
            db.add(GraphRelation(source_item_id=source_id, target_item_id=target_id, relation_type=edge["relation"], evidence_source=evidence))
        elif relation.evidence_source.startswith("WorkBuddy 图谱目录"):
            relation.evidence_source = evidence

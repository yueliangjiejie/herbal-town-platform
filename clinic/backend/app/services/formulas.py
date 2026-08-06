import json
from typing import Optional
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models import Formula, FormulaHerb, Herb
from app.services.graph_catalog import EDGES, NODE_BY_ID


def sync_formulas(db: Session) -> None:
    formula_ids, herb_ids = {}, {}
    for node in NODE_BY_ID.values():
        props = node.get("properties", {})
        if node["type"] == "Formula":
            item = db.scalar(select(Formula).where(Formula.name == node["label"]))
            if not item:
                item = Formula(name=node["label"], description=props.get("description", ""), indications_json=json.dumps(props.get("indications", []), ensure_ascii=False), syndromes_json=json.dumps(props.get("syndromes", []), ensure_ascii=False), source=props.get("source", "《伤寒论》"))
                db.add(item); db.flush()
            formula_ids[node["id"]] = item.id
        elif node["type"] == "Herb":
            item = db.scalar(select(Herb).where(Herb.name == node["label"]))
            if not item:
                item = Herb(name=node["label"], nature=props.get("nature", ""), flavor=props.get("flavor", ""), meridians_json=json.dumps(props.get("meridians", []), ensure_ascii=False), functions_json=json.dumps(props.get("functions", []), ensure_ascii=False), toxicity=int(bool(props.get("toxicity"))), source="传统中药学知识整理")
                db.add(item); db.flush()
            herb_ids[node["id"]] = item.id
    for edge in EDGES:
        if edge["relation"] != "CONTAINS" or edge["source"] not in formula_ids or edge["target"] not in herb_ids: continue
        formula_id, herb_id = formula_ids[edge["source"]], herb_ids[edge["target"]]
        if not db.scalar(select(FormulaHerb.id).where(FormulaHerb.formula_id == formula_id, FormulaHerb.herb_id == herb_id)):
            db.add(FormulaHerb(formula_id=formula_id, herb_id=herb_id, dose="", role="待知识运营补录", source="经方组成知识整理"))


def formula_composition(db: Session, formula_id: int) -> Optional[dict]:
    formula = db.get(Formula, formula_id)
    if not formula: return None
    rows = db.execute(select(FormulaHerb, Herb).join(Herb, Herb.id == FormulaHerb.herb_id).where(FormulaHerb.formula_id == formula.id)).all()
    return {"id": formula.id, "name": formula.name, "description": formula.description, "indications": json.loads(formula.indications_json), "syndromes": json.loads(formula.syndromes_json), "source": formula.source,
            "composition": [{"herb_id": herb.id, "herb_name": herb.name, "dose": link.dose or None, "role": link.role, "source": link.source} for link, herb in rows],
            "notice": "空剂量表示尚未完成版本化原文复核，不得据此自行用药。"}

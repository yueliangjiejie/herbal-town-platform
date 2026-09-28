"""门禁：运行期知识库依赖必须显式登记，并在部署根下可用。

背景（一次真实生产故障）：

    clinic/backend 部署时只 rsync ``clinic/backend/app/``，仓库根的 ``knowledge/``
    不在部署范围内。但 app 内多处按「部署根 + knowledge/...」解析路径，于是生产上
    这些文件根本不存在：

    * 无兜底的读取会 FileNotFoundError → 接口 500（sources.json 曾导致部署链中断）；
    * 带 try/except 的读取会静默降级为空数据 → 功能悄悄失效，更难发现。

    本地与 CI 都在完整仓库里跑，这些文件始终存在，所以测试永远绿灯 —— 故障只在生产暴露。

    因此运行期需要读取的知识库文件必须在 deployment/knowledge-runtime-assets.txt 显式登记，
    由部署脚本逐条下沉；本测试负责断言「没有漏登记」和「登记的在部署根下真的能用」。

判据：app/ 内的路径解析只允许落在 clinic/backend 以内；读取部署根（仓库根）的内容
一律算「越界依赖」，必须登记。
"""

from __future__ import annotations

import ast
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

TESTS_DIR = Path(__file__).resolve().parent
BACKEND_DIR = TESTS_DIR.parent          # clinic/backend
APP_DIR = BACKEND_DIR / "app"
REPO_ROOT = BACKEND_DIR.parent.parent   # 仓库根
RUNTIME_ASSET_MANIFEST = REPO_ROOT / "deployment" / "knowledge-runtime-assets.txt"

# 知识库中可作为运行期依赖的文件后缀（用于把散落的字符串常量拼回完整路径）
ASSET_SUFFIXES = (".json", ".md", ".csv", ".txt", ".yaml", ".yml")
_PATH_CHUNK = re.compile(r"[A-Za-z0-9_.\-]+")


def _read_manifest() -> list[str]:
    """读取已登记的运行期依赖清单（忽略注释与空行）。"""
    if not RUNTIME_ASSET_MANIFEST.is_file():
        pytest.fail(f"缺少运行期依赖清单：{RUNTIME_ASSET_MANIFEST}")
    entries: list[str] = []
    for raw in RUNTIME_ASSET_MANIFEST.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if line and not line.startswith("#"):
            entries.append(line)
    return entries


def _docstring_nodes(tree: ast.AST) -> set[int]:
    """收集 docstring 常量的对象 id，避免把文档里的路径当代码依赖。"""
    docstrings: set[int] = set()
    for node in ast.walk(tree):
        if isinstance(node, (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            body = getattr(node, "body", [])
            if body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant):
                if isinstance(body[0].value.value, str):
                    docstrings.add(id(body[0].value))
    return docstrings


def _knowledge_literals(py_file: Path) -> set[str]:
    """从源码中提取形如 knowledge/... 的路径字面量。

    覆盖两种既有写法：单字符串（``"knowledge/manifests/sources.json"``）
    与分段拼接（``"knowledge" / "catalog" / "x.json"``）。
    """
    source = py_file.read_text(encoding="utf-8")
    try:
        tree = ast.parse(source, filename=str(py_file))
    except SyntaxError as exc:  # pragma: no cover - 语法错误应由其他检查先报
        pytest.fail(f"{py_file.relative_to(REPO_ROOT)} 无法解析：{exc}")

    docstrings = _docstring_nodes(tree)
    constants = sorted(
        (
            (node.lineno, node.col_offset, node.value)
            for node in ast.walk(tree)
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and id(node) not in docstrings
        ),
        key=lambda item: (item[0], item[1]),
    )
    values = [value for _, _, value in constants]

    found: set[str] = set()
    for index, value in enumerate(values):
        normalized = value.replace("\\", "/")
        if normalized != "knowledge" and not normalized.startswith("knowledge/"):
            continue
        parts = [normalized]
        cursor = index + 1
        # 向后拼接连续路径片段，直到出现文件后缀（最多 4 段，避免吞掉无关字符串）
        while cursor < len(values) and cursor - index <= 4 and not parts[-1].endswith(ASSET_SUFFIXES):
            candidate = values[cursor].replace("\\", "/")
            if not _PATH_CHUNK.fullmatch(candidate):
                break
            parts.append(candidate)
            cursor += 1
        merged = re.sub(r"/{2,}", "/", "/".join(parts))
        found.add(merged)
    return found


def test_app_does_not_have_unregistered_knowledge_dependency() -> None:
    """app/ 中出现的每个 knowledge/ 路径都必须在清单里登记。"""
    declared = set(_read_manifest())
    discovered: dict[str, set[str]] = {}
    for py_file in sorted(APP_DIR.rglob("*.py")):
        if "__pycache__" in py_file.parts:
            continue
        for literal in _knowledge_literals(py_file):
            # 只关心真正的文件依赖（含后缀），目录前缀引用不算依赖
            if not literal.endswith(ASSET_SUFFIXES):
                continue
            discovered.setdefault(literal, set()).add(py_file.relative_to(REPO_ROOT).as_posix())

    unregistered = {path: sorted(files) for path, files in discovered.items() if path not in declared}
    assert not unregistered, (
        "以下运行期知识库依赖未登记进 deployment/knowledge-runtime-assets.txt，"
        "生产部署不会同步它们（会 FileNotFoundError 或静默降级）：\n"
        + "\n".join(f"  - {path}  ← {', '.join(files)}" for path, files in sorted(unregistered.items()))
    )


def test_declared_runtime_assets_exist() -> None:
    """清单里登记的每个文件都必须真实存在于仓库中。"""
    missing = [entry for entry in _read_manifest() if not (REPO_ROOT / entry).is_file()]
    assert not missing, f"清单登记的运行期依赖在仓库中不存在：{missing}"


def test_backend_starts_with_only_deployed_assets(tmp_path: Path) -> None:
    """在只含「app/ + 清单文件」的部署根下，知识检索链路必须可用。

    这是对生产故障的回归锁：此前 sources.json 不在部署根，POST /api/town/knowledge-context
    直接 500；另外两处 verification.json 则静默降级为空数据。
    """
    declared = _read_manifest()
    if not declared:
        pytest.skip("清单为空，无需验证")

    deploy_root = tmp_path / "deploy-root"
    shutil.copytree(
        APP_DIR,
        deploy_root / "clinic" / "backend" / "app",
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
    )
    for entry in declared:
        destination = deploy_root / entry
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(REPO_ROOT / entry, destination)

    # 部署根必须「只有」app 与清单文件，才能证明没有偷偷依赖仓库里的其他内容
    assert not (deploy_root / "knowledge" / "catalog" / "seasonal_food_24_terms.json").exists()

    probe = """
import sys
from app.services.town_builtin_knowledge import load_candidates, SOURCES_PATH, CANDIDATES_PATH
from app.services import food_medicinal_catalog as catalog
from app.routers import food_medicinal_reviews as reviews

candidates, sources = load_candidates()
assert candidates, "load_candidates() 返回空的候选卡"
assert sources, "load_candidates() 返回空的来源清单"

required = {
    "SOURCES_PATH": SOURCES_PATH,
    "CANDIDATES_PATH": CANDIDATES_PATH,
    "catalog.VERIFICATION_PATH": catalog.VERIFICATION_PATH,
    "reviews.VERIFICATION_PATH": reviews.VERIFICATION_PATH,
}
missing = {name: str(path) for name, path in required.items() if not path.is_file()}
assert not missing, f"部署根下缺少运行期依赖：{missing}"
sys.stdout.write("deploy-root-ok\\n")
"""
    environment = dict(os.environ)
    environment["PYTHONPATH"] = "."
    environment.pop("PYTHONDONTWRITEBYTECODE", None)
    completed = subprocess.run(
        [sys.executable, "-c", probe],
        cwd=deploy_root / "clinic" / "backend",
        env=environment,
        capture_output=True,
        text=True,
    )
    assert completed.returncode == 0, (
        "在只含部署产物（app/ + 清单文件）的目录下，后端知识检索链路不可用：\n"
        f"{completed.stdout}\n{completed.stderr}"
    )
    assert "deploy-root-ok" in completed.stdout

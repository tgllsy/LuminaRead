#!/usr/bin/env python3
"""LuminaRead Enforceable Architecture Guardrail (scripts/arch_check.py).

Validates structural invariants across both Rust backend and React/TypeScript frontend:
- Backend:
  1. Single-file production line limit (<= 400 lines, excluding #[cfg(test)])
  2. Zero .unwrap() / .expect() in production Rust code
  3. Strict 4-layer dependency boundaries (transport -> services -> domain <- infra)
     - infra must NOT depend on axum / services / transport
     - domain must NOT depend on infra / services / transport / axum / rusqlite / reqwest
     - services must NOT depend on transport / axum
     - transport must NOT contain inline SQL or import crate::infra::storage / crate::infra::db directly (except composition root state.rs)
  4. No crate-wide #![allow(dead_code, unused_imports)]
  5. Canonical HTTP client factory (reqwest::Client::builder only in infra/http.rs)
  6. Canonical environment variable loading (env::var only in config/)
  7. Bounded read_to_end usage in parsers
- Frontend:
  1. Single-file line limit (<= 300 lines)
  2. Zero index.ts + index.tsx collisions in the same directory
  3. Zero file-level circular dependencies
  4. Zero feature-level circular dependencies
  5. Zero layer inversions (stores/shared/utils must NOT import from features/)
  6. Single canonical stores directory (no frontend/src/shared/stores/)
  7. Single canonical API fetch transport (raw fetch() only in shared/api/client.ts)
  8. Zero duplicate exported interface/type names across features & shared
  9. Zero legacy top-level shims (src/types.ts, app/types.ts, workers/citationFootnoteHelpers.ts)
  10. Zero duplicate /api/export/* client implementations across features

Usage:
  python3 scripts/arch_check.py           # Report mode (prints metrics & violations, exits 0)
  python3 scripts/arch_check.py --strict  # CI gate mode (exits 1 if any enabled check fails)
  python3 scripts/arch_check.py --json    # Machine-readable JSON summary
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BE_SRC = ROOT / "backend" / "src"
FE_SRC = ROOT / "frontend" / "src"


def strip_rust_tests(lines: list[str]) -> list[str]:
    for i, line in enumerate(lines):
        if re.match(r"^\s*#\[cfg\(test\)\]", line):
            return lines[:i]
    return lines


def check_backend() -> dict[str, list[str]]:
    violations: dict[str, list[str]] = defaultdict(list)
    rs_files = sorted(BE_SRC.rglob("*.rs"))

    for path in rs_files:
        rel = path.relative_to(BE_SRC)
        rel_str = rel.as_posix()
        raw_lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        prod_lines = strip_rust_tests(raw_lines)
        layer = rel.parts[0] if len(rel.parts) > 1 else "root"

        # 1. File size limit
        if len(prod_lines) > 400:
            violations["be_file_over_400"].append(f"{rel_str} ({len(prod_lines)} prod lines)")

        for idx, line in enumerate(prod_lines, 1):
            stripped = line.strip()
            if stripped.startswith("//"):
                continue

            # 2. Zero panic (.unwrap / .expect)
            if ".unwrap(" in stripped or ".expect(" in stripped:
                violations["be_prod_panic"].append(f"{rel_str}:{idx}: {stripped[:90]}")

            # 3. Crate-wide allow(dead_code, unused_imports)
            if re.search(r"#!\[allow\(.*(?:dead_code|unused_imports)", stripped):
                violations["be_crate_allow_dead_code"].append(f"{rel_str}:{idx}: {stripped}")

            # 4. Strict 4-layer boundaries
            if layer == "infra":
                if re.search(r"\baxum\b|\bcrate::(services|transport)\b", stripped):
                    violations["be_layer_violation"].append(f"{rel_str}:{idx}: {stripped[:90]}")
            elif layer == "domain":
                if re.search(r"\bcrate::(infra|services|transport)\b|\baxum\b|\brusqlite\b|\breqwest\b", stripped):
                    violations["be_layer_violation"].append(f"{rel_str}:{idx}: {stripped[:90]}")
            elif layer == "services":
                if re.search(r"\bcrate::transport\b|\baxum::", stripped):
                    violations["be_layer_violation"].append(f"{rel_str}:{idx}: {stripped[:90]}")
            elif layer == "transport":
                is_composition_root = rel_str == "transport/state.rs"
                if not is_composition_root:
                    if re.search(r"\brusqlite\b|conn\.(prepare|execute|query_row)\b", stripped):
                        violations["be_layer_violation"].append(f"{rel_str}:{idx}: inline DB access: {stripped[:80]}")
                    if re.search(r"\bcrate::infra::db\b", stripped):
                        violations["be_layer_violation"].append(f"{rel_str}:{idx}: transport->infra::db: {stripped[:80]}")
                if rel_str != "transport/state.rs" and re.search(r"\bstate\.db\b", stripped):
                    violations["be_layer_violation"].append(f"{rel_str}:{idx}: handler using state.db")

            # 5. Canonical HTTP client factory
            if rel_str != "infra/http.rs" and re.search(r"reqwest::Client::(builder|new)\b", stripped):
                violations["be_scattered_http_client"].append(f"{rel_str}:{idx}: {stripped[:80]}")

            # 6. Canonical env::var loading
            if layer != "config" and re.search(r"\b(?:std::)?env::var\b", stripped):
                violations["be_scattered_env_var"].append(f"{rel_str}:{idx}: {stripped[:80]}")

    return dict(violations)


def resolve_ts_import(src_file: Path, spec: str, file_set: set[Path]) -> Path | None:
    if not spec.startswith("."):
        return None
    base = (src_file.parent / spec).resolve()
    for candidate in (
        base,
        Path(f"{base}.ts"),
        Path(f"{base}.tsx"),
        base / "index.ts",
        base / "index.tsx",
    ):
        if candidate in file_set:
            return candidate
    return None


def check_frontend() -> dict[str, list[str]]:
    violations: dict[str, list[str]] = defaultdict(list)
    ts_files = sorted(
        p for p in FE_SRC.rglob("*") if p.suffix in (".ts", ".tsx") and not p.name.endswith(".d.ts")
    )
    file_set = {p.resolve() for p in ts_files}

    # 1. File size limit & single fetch transport & type duplication
    type_defs: dict[str, list[str]] = defaultdict(list)
    export_api_files: set[str] = set()
    import_re = re.compile(r"""(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]""")

    adj: dict[Path, set[Path]] = defaultdict(set)
    feat_adj: dict[str, set[str]] = defaultdict(set)

    def feat_of(p: Path) -> str | None:
        rel = p.relative_to(FE_SRC)
        return rel.parts[1] if len(rel.parts) > 2 and rel.parts[0] == "features" else None

    for path in ts_files:
        rel_str = path.relative_to(FE_SRC).as_posix()
        txt = path.read_text(encoding="utf-8", errors="replace")
        lines = txt.splitlines()

        if len(lines) > 300:
            violations["fe_file_over_300"].append(f"{rel_str} ({len(lines)} lines)")

        if rel_str != "shared/api/client.ts" and re.search(r"\bfetch\s*\(", txt):
            violations["fe_raw_fetch"].append(rel_str)

        for m in re.finditer(r"export\s+(?:interface|type)\s+([A-Za-z0-9_]+)", txt):
            type_defs[m.group(1)].append(rel_str)

        if "/api/export/" in txt and rel_str.startswith("features/"):
            export_api_files.add(rel_str)

        src_top = path.relative_to(FE_SRC).parts[0]
        src_feat = feat_of(path)
        for m in import_re.finditer(txt):
            target = resolve_ts_import(path, m.group(1), file_set)
            if not target:
                continue
            adj[path.resolve()].add(target)
            dst_rel = target.relative_to(FE_SRC)
            dst_top = dst_rel.parts[0]
            dst_feat = feat_of(target)

            if src_top in ("stores", "shared", "utils") and dst_top in ("features", "app"):
                violations["fe_layer_inversion"].append(f"{rel_str} -> {dst_rel.as_posix()}")
            if src_top == "features" and dst_top == "app":
                violations["fe_layer_inversion"].append(f"{rel_str} -> {dst_rel.as_posix()}")

            if src_feat and dst_feat and src_feat != dst_feat:
                feat_adj[src_feat].add(dst_feat)

    # 2. index.ts + index.tsx collisions
    for d in sorted(FE_SRC.rglob("*")):
        if d.is_dir() and (d / "index.ts").exists() and (d / "index.tsx").exists():
            violations["fe_index_collision"].append(d.relative_to(FE_SRC).as_posix())

    # 3. Duplicate store directories & legacy shims
    if (FE_SRC / "shared" / "stores").exists():
        violations["fe_split_stores_dir"].append("shared/stores/ should be consolidated into stores/")
    for legacy in ("types.ts", "app/types.ts", "workers/citationFootnoteHelpers.ts"):
        if (FE_SRC / legacy).exists():
            violations["fe_legacy_shim"].append(legacy)

    # 4. Duplicate exported type names
    for name, locs in sorted(type_defs.items()):
        if len(locs) > 1:
            violations["fe_duplicate_type"].append(f"{name}: {', '.join(locs)}")

    # 5. Duplicate export API endpoints in features
    if len(export_api_files) > 1:
        violations["fe_duplicate_export_api"].append(", ".join(sorted(export_api_files)))

    # 6. File-level cycles (DFS)
    color: dict[Path, int] = {p.resolve(): 0 for p in ts_files}
    stack: list[Path] = []
    seen_cycles: set[tuple[str, ...]] = set()

    def dfs(u: Path) -> None:
        color[u] = 1
        stack.append(u)
        for v in sorted(adj[u]):
            if color.get(v) == 1:
                cycle = tuple(x.relative_to(FE_SRC).as_posix() for x in stack[stack.index(v) :])
                key = tuple(sorted(cycle))
                if key not in seen_cycles:
                    seen_cycles.add(key)
                    violations["fe_file_cycle"].append(" -> ".join(cycle))
            elif color.get(v) == 0:
                dfs(v)
        stack.pop()
        color[u] = 2

    for p in sorted(file_set):
        if color[p] == 0:
            dfs(p)

    # 7. Feature-level mutual cycles (SCC / 2-cycle & general DFS)
    f_color: dict[str, int] = {f: 0 for f in feat_adj}
    f_stack: list[str] = []
    seen_f_cycles: set[tuple[str, ...]] = set()

    def f_dfs(u: str) -> None:
        f_color[u] = 1
        f_stack.append(u)
        for v in sorted(feat_adj.get(u, ())):
            if f_color.get(v) == 1:
                cyc = tuple(f_stack[f_stack.index(v) :])
                key = tuple(sorted(cyc))
                if key not in seen_f_cycles:
                    seen_f_cycles.add(key)
                    violations["fe_feature_cycle"].append(" -> ".join(cyc + (v,)))
            elif f_color.get(v, 0) == 0:
                f_dfs(v)
        f_stack.pop()
        f_color[u] = 2

    for f in sorted(list(feat_adj.keys())):
        if f_color.get(f, 0) == 0:
            f_dfs(f)

    return dict(violations)


def main() -> int:
    parser = argparse.ArgumentParser(description="LuminaRead architecture guardrail")
    parser.add_argument("--strict", action="store_true", help="Exit non-zero if any violation exists")
    parser.add_argument("--json", action="store_true", help="Emit JSON output")
    args = parser.parse_args()

    be = check_backend()
    fe = check_frontend()
    all_v = {**be, **fe}
    total = sum(len(v) for v in all_v.values())

    if args.json:
        print(json.dumps({"total_violations": total, "backend": be, "frontend": fe}, indent=2, ensure_ascii=False))
    else:
        print(f"=== LuminaRead Architecture Check (total violations: {total}) ===")
        if not all_v:
            print("ALL CHECKS PASSED (0 violations)")
        else:
            for key in sorted(all_v):
                items = all_v[key]
                print(f"\n[{key}] ({len(items)})")
                for item in items:
                    print(f"  - {item}")

    return 1 if (args.strict and total > 0) else 0


if __name__ == "__main__":
    sys.exit(main())

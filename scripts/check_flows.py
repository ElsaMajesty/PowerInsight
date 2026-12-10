#!/usr/bin/env python3
"""校验 ctcp/flows/powerinsight-flows.json：JSON 合法、每个普通节点都有坐标。"""
import json
import sys

PATH = "ctcp/flows/powerinsight-flows.json"


def main() -> int:
    with open(PATH, encoding="utf-8") as f:
        nodes = json.load(f)
    missing = [
        n["id"]
        for n in nodes
        if n.get("type") not in ("tab", "subflow") and ("x" not in n or "y" not in n)
    ]
    if missing:
        print("nodes without layout:", missing)
        return 1
    tabs = [n for n in nodes if n.get("type") == "tab"]
    print(f"{len(nodes)} nodes, {len(tabs)} tabs, layout ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())

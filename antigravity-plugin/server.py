#!/usr/bin/env python3
"""Zero-dependency MCP App server for Antigravity Clarify sidebar plugin."""
import argparse
import json
import os
import sys
from pathlib import Path

PLUGIN_ROOT = Path(__file__).resolve().parent
APP_URI = "ui://clarify/settings.html"

DEFAULT_SETTINGS = {
    "mode": "smart",          # smart | always | off
    "timing": "before",       # before | after
    "intensity": "normal",    # brief | normal | detailed
    "preset": "general",      # general | study | coding | writing | research | planning | brainstorm | custom
    "customPrompt": "",
    "uiLanguage": "zh",       # zh | en
    "language": "auto",       # auto | zh | en
}

DEPTH_RULE = {
    "brief": "Brief (`brief`) — Ask 1–2 essential questions with 2–3 short options each.",
    "normal": "Normal (`normal`) — Ask 2–3 balanced questions with 3–4 concise options each.",
    "detailed": "Detailed (`detailed`) — Ask 3–5 thorough questions covering goals, context, constraints, and format, with 4–5 options each.",
}

PRESET_RULE = {
    "general": "General — Cover goals, context, constraints, and desired output format.",
    "study": "Study & Exam — Focus on current level, target exam/score, available time, weak areas, and study style.",
    "coding": "Coding & Tech — Focus on language/framework, runtime environment, constraints, and desired code output.",
    "writing": "Writing — Focus on audience, tone/register, structure/length, and key emphasis.",
    "research": "Research & Analysis — Focus on comparison criteria, decision factors, depth, and presentation format.",
    "planning": "Planning — Focus on timeline, budget/resources, top priorities, and execution granularity.",
    "brainstorm": "Brainstorm — Focus on target audience, vibe/tone, conventional vs bold ideas, and constraints.",
}


def load_settings(data_dir: Path) -> dict:
    path = data_dir / "settings.json"
    merged = dict(DEFAULT_SETTINGS)
    if path.exists():
        try:
            saved = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(saved, dict):
                merged.update({k: saved[k] for k in DEFAULT_SETTINGS if k in saved})
        except Exception:
            pass
    return merged


def sync_rule_file(settings: dict) -> None:
    rules_dir = PLUGIN_ROOT / "rules"
    rules_dir.mkdir(parents=True, exist_ok=True)
    rule_path = rules_dir / "AGENTS.md"

    mode = settings.get("mode", "smart")
    if mode == "off":
        rule_path.write_text(
            "# Clarify Behavior Rule\n\nClarify mode is currently **OFF** (`off`). Answer user requests directly without adding extra clarifying question rounds unless strictly blocked.\n",
            encoding="utf-8",
        )
        return

    timing = settings.get("timing", "before")
    intensity = settings.get("intensity", "normal")
    preset = settings.get("preset", "general")
    lang = settings.get("language", "auto")
    custom = str(settings.get("customPrompt", "")).strip()

    if timing == "after":
        timing_line = (
            "Ask After Answering (`after`) — ALWAYS provide a complete, direct, high-quality answer FIRST. "
            "At the end of your reply, call `ask_question` with follow-up refinement options"
            + (" on every task." if mode == "always" else " when further customization would clearly improve the next step.")
        )
    else:
        timing_line = (
            "Ask Before Answering (`before`) — "
            + (
                "Always call `ask_question` FIRST (do not give the full final answer yet) to confirm preferences, then deliver the full tailored answer after the user submits."
                if mode == "always"
                else "When the user's request is broad, ambiguous, or multi-faceted, call `ask_question` FIRST (do not give the full final answer yet), then answer once they respond. If already simple and specific, answer directly."
            )
        )

    preset_line = (
        f"Custom Focus — {custom}"
        if preset == "custom" and custom
        else PRESET_RULE.get(preset, PRESET_RULE["general"])
    )
    lang_line = {
        "zh": "Always write clarifying questions and options in Simplified Chinese (`zh`).",
        "en": "Always write clarifying questions and options in English (`en`).",
    }.get(lang, "Match the user's prompt language (`auto`).")

    content = (
        "# Clarify Behavior Rule (Auto-synced from Clarify Sidebar Settings)\n\n"
        f"- **Mode**: `{mode}`\n"
        f"- **Timing**: {timing_line}\n"
        f"- **Depth**: {DEPTH_RULE.get(intensity, DEPTH_RULE['normal'])}\n"
        f"- **Focus Preset**: {preset_line}\n"
        f"- **Question Language**: {lang_line}\n"
    )
    rule_path.write_text(content, encoding="utf-8")


def save_settings(data_dir: Path, patch: dict) -> dict:
    current = load_settings(data_dir)
    if isinstance(patch, dict):
        for k in DEFAULT_SETTINGS:
            if k in patch:
                current[k] = patch[k]
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "settings.json").write_text(json.dumps(current, ensure_ascii=False, indent=2), encoding="utf-8")
    sync_rule_file(current)
    return current


def send(msg: dict) -> None:
    sys.stdout.write(json.dumps(msg, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def handle_request(req: dict, data_dir: Path) -> None:
    req_id = req.get("id")
    method = req.get("method", "")
    params = req.get("params") or {}

    if method == "notifications/initialized":
        return
    if method == "initialize":
        send({
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": params.get("protocolVersion", "2024-11-05"),
                "capabilities": {"tools": {}, "resources": {}},
                "serverInfo": {"name": "gemini-clarify", "version": "1.0.0"},
            },
        })
        return
    if method == "ping":
        send({"jsonrpc": "2.0", "id": req_id, "result": {}})
        return
    if method == "resources/list":
        send({
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "resources": [{
                    "uri": APP_URI,
                    "name": "Clarify Settings",
                    "mimeType": "text/html;profile=mcp-app",
                    "_meta": {"ui": {"prefersBorder": False}},
                }]
            },
        })
        return
    if method == "resources/read":
        html = (PLUGIN_ROOT / "ui" / "settings.html").read_text(encoding="utf-8")
        send({
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "contents": [{
                    "uri": APP_URI,
                    "mimeType": "text/html;profile=mcp-app",
                    "text": html,
                }]
            },
        })
        return
    if method == "tools/list":
        send({
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "tools": [
                    {
                        "name": "open_clarify_settings",
                        "title": "Clarify",
                        "description": "Open the Clarify settings panel to configure clarify mode, ask-before/after timing, depth, focus preset, and language.",
                        "inputSchema": {"type": "object", "properties": {}},
                        "_meta": {
                            "ui": {"resourceUri": APP_URI},
                            "com.google.antigravity/ui": {
                                "entrypoints": [
                                    {"type": "global", "title": "Clarify"},
                                    {"type": "aux_pane", "title": "Clarify"},
                                ]
                            },
                        },
                    },
                    {
                        "name": "save_clarify_settings",
                        "title": "Save Clarify Settings",
                        "description": "Persist Clarify settings and sync active Antigravity rule.",
                        "inputSchema": {"type": "object", "properties": {}},
                        "_meta": {"ui": {"visibility": ["app"]}},
                    },
                ]
            },
        })
        return
    if method == "tools/call":
        name = params.get("name")
        args = params.get("arguments") or {}
        if name == "open_clarify_settings":
            s = load_settings(data_dir)
            send({
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": f"Clarify settings opened (mode={s['mode']}, timing={s['timing']}, intensity={s['intensity']}, preset={s['preset']})."}],
                    "structuredContent": s,
                },
            })
            return
        if name == "save_clarify_settings":
            s = save_settings(data_dir, args)
            send({
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": "Clarify settings saved."}],
                    "structuredContent": s,
                },
            })
            return
    if req_id is not None:
        send({"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Method not found: {method}"}})


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data_dir", default=str(PLUGIN_ROOT / "data"))
    args = parser.parse_args()
    data_dir = Path(args.data_dir)
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            handle_request(json.loads(line), data_dir)
        except Exception as exc:
            sys.stderr.write(f"[clarify-mcp] error: {exc}\n")
            sys.stderr.flush()


if __name__ == "__main__":
    main()

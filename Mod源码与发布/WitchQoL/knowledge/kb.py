#!/usr/bin/env python3
"""Categorized, evidence-aware local knowledge base for the witch game mod project.

SQLite is the source of truth. README.md is a generated view. No network access.
Run with bundled Python (stdlib only). The DB holds local research notes only and
is never included in a release archive or copied into the game.
"""
from __future__ import annotations
import argparse
import os
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_DB = HERE / "project-knowledge.sqlite3"
STATUSES = {
    "verified": "已验证：实机、自动测试或直接字节检查得到，注明范围",
    "observed": "已观察：一次或少量直接观察，尚不足以外推",
    "reported": "外部报告：公开玩家反馈或审计转述，未独立复验",
    "hypothesis": "假设：有线索但尚未证实",
    "decision": "决定：产品/架构取舍及理由",
    "unknown": "未知：待动态验证的问题",
    "superseded": "已废止：保留历史，不再作为当前行为",
}
TZ = timezone.utc
TIER_BY_STATUS = {
    "verified": "A", "decision": "A",
    "observed": "B", "reported": "C",
    "hypothesis": "D", "unknown": "D", "superseded": "X",
}
TIER_DESCRIPTIONS = {
    "A": "A 已复核事实或已定产品决定", "B": "B 直接观察（样本/版本受限）",
    "C": "C 外部转述（未独立验证）", "D": "D 假设或未知（不得当事实引用）",
    "X": "X 已废止（只保留历史）",
}

SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL UNIQUE,
  parent_code TEXT REFERENCES categories(code),
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100
);
CREATE TABLE IF NOT EXISTS entries (
  uid TEXT PRIMARY KEY,
  category_code TEXT NOT NULL REFERENCES categories(code),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('verified','observed','reported','hypothesis','decision','unknown','superseded')),
  tier TEXT NOT NULL CHECK(tier IN ('A','B','C','D','X')),
  scope TEXT NOT NULL DEFAULT '',
  confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
  importance INTEGER NOT NULL CHECK(importance BETWEEN 1 AND 5),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  supersedes TEXT
);
CREATE TABLE IF NOT EXISTS tags (
  name TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS entry_tags (
  entry_uid TEXT NOT NULL REFERENCES entries(uid) ON DELETE CASCADE,
  tag TEXT NOT NULL REFERENCES tags(name),
  PRIMARY KEY(entry_uid, tag)
);
CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_uid TEXT NOT NULL REFERENCES entries(uid) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  locator TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  observed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sources_entry ON sources(entry_uid);
CREATE TABLE IF NOT EXISTS relations (
  from_uid TEXT NOT NULL REFERENCES entries(uid) ON DELETE CASCADE,
  predicate TEXT NOT NULL,
  to_uid TEXT NOT NULL REFERENCES entries(uid) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(from_uid, predicate, to_uid)
);
CREATE TABLE IF NOT EXISTS measurements (
  entry_uid TEXT NOT NULL REFERENCES entries(uid) ON DELETE CASCADE,
  experiment TEXT NOT NULL,
  variant TEXT NOT NULL,
  metric TEXT NOT NULL,
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  sample_size INTEGER NOT NULL DEFAULT 1,
  conditions TEXT NOT NULL DEFAULT '',
  evidence_path TEXT NOT NULL DEFAULT '',
  recorded_at TEXT NOT NULL,
  PRIMARY KEY(entry_uid, experiment, variant, metric)
);
CREATE VIEW IF NOT EXISTS v_entries AS
SELECT e.uid, c.title AS category, e.title, e.summary, e.status, e.tier, e.scope,
       e.confidence, e.importance, e.updated_at,
       (SELECT group_concat(tag, ', ') FROM (SELECT tag FROM entry_tags WHERE entry_uid=e.uid ORDER BY tag)) AS tags
FROM entries e JOIN categories c ON c.code=e.category_code;
CREATE VIEW IF NOT EXISTS v_current AS SELECT * FROM v_entries WHERE tier <> 'X';
CREATE VIEW IF NOT EXISTS v_canonical AS SELECT * FROM v_entries WHERE tier = 'A';
"""


def now():
    return datetime.now(TZ).isoformat(timespec="seconds")


def connect(path=DEFAULT_DB):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(path))
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def initialize(con):
    con.executescript(SCHEMA)
    con.execute("INSERT OR IGNORE INTO meta(key,value) VALUES ('schema_version','1')")
    con.execute("INSERT OR IGNORE INTO meta(key,value) VALUES ('created_at',?)", (now(),))
    con.commit()


def put_category(con, code, title, parent=None, description="", order=100):
    con.execute("INSERT INTO categories(code,title,parent_code,description,sort_order) VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET title=excluded.title,parent_code=excluded.parent_code,description=excluded.description,sort_order=excluded.sort_order", (code,title,parent,description,order))


def put_entry(con, e):
    stamp = now()
    previous = con.execute("SELECT created_at FROM entries WHERE uid=?", (e["uid"],)).fetchone()
    created = previous["created_at"] if previous else stamp
    tier = TIER_BY_STATUS[e["status"]]
    con.execute("""INSERT INTO entries(uid,category_code,title,summary,details,status,tier,scope,confidence,importance,created_at,updated_at,supersedes)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET
      category_code=excluded.category_code,title=excluded.title,summary=excluded.summary,details=excluded.details,
      status=excluded.status,tier=excluded.tier,scope=excluded.scope,confidence=excluded.confidence,importance=excluded.importance,updated_at=excluded.updated_at,supersedes=excluded.supersedes""",
      (e["uid"],e["category"],e["title"],e["summary"],e.get("details",""),e["status"],tier,e.get("scope",""),float(e["confidence"]),int(e.get("importance",3)),created,stamp,e.get("supersedes")))
    con.execute("DELETE FROM entry_tags WHERE entry_uid=?", (e["uid"],))
    for tag in sorted(set(e.get("tags", []))):
        con.execute("INSERT OR IGNORE INTO tags(name) VALUES(?)", (tag,))
        con.execute("INSERT INTO entry_tags(entry_uid,tag) VALUES(?,?)", (e["uid"],tag))
    if e.get("sources") is not None:
        con.execute("DELETE FROM sources WHERE entry_uid=?", (e["uid"],))
        for src in e["sources"]:
            kind,locator = src[0],src[1]
            note = src[2] if len(src)>2 else ""
            seen = src[3] if len(src)>3 else None
            con.execute("INSERT INTO sources(entry_uid,kind,locator,note,observed_at) VALUES(?,?,?,?,?)", (e["uid"],kind,locator,note,seen))
    if e.get("relations") is not None:
        con.execute("DELETE FROM relations WHERE from_uid=?", (e["uid"],))
        for rel in e["relations"]:
            pred,target = rel[0],rel[1]
            note = rel[2] if len(rel)>2 else ""
            con.execute("INSERT INTO relations(from_uid,predicate,to_uid,note) VALUES(?,?,?,?)", (e["uid"],pred,target,note))
    if e.get("measurements") is not None:
        for m in e["measurements"]:
            experiment,variant,metric,value,unit = m[:5]
            sample = m[5] if len(m)>5 else 1
            cond = m[6] if len(m)>6 else ""
            path = m[7] if len(m)>7 else ""
            con.execute("""INSERT INTO measurements(entry_uid,experiment,variant,metric,value,unit,sample_size,conditions,evidence_path,recorded_at)
              VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(entry_uid,experiment,variant,metric) DO UPDATE SET
              value=excluded.value,unit=excluded.unit,sample_size=excluded.sample_size,conditions=excluded.conditions,evidence_path=excluded.evidence_path,recorded_at=excluded.recorded_at""",
              (e["uid"],experiment,variant,metric,float(value),unit,int(sample),cond,path,stamp))


def export_markdown(con, output):
    nl = chr(10)
    rows = con.execute("SELECT * FROM categories ORDER BY sort_order,code").fetchall()
    total = con.execute("SELECT count(*) FROM entries").fetchone()[0]
    out = ["# 项目知识库（SQLite 自动导出）", "", "> 请改种子/数据库后重新导出。这里只放经过分级的内部研究笔记，不包含原始存档、截图、OCR 原文或发布载荷。", ""]
    out += ["## 分级与防污染规则", "", "| 级别 | 含义 | 收录规则 |", "|---|---|---|"]
    admission = {"A":"直接复验或明确决定；附范围与来源", "B":"单次/小样本观察；不外推，升级需复验", "C":"公开报告；不能写成已证实事实", "D":"假设与未知；必须写明验证或排除方法", "X":"被新证据取代；默认查询和正文排除"}
    for k,v in TIER_DESCRIPTIONS.items(): out += [f"| {k} | {v[2:]} | {admission[k]} |"]
    out += ["", "- 细粒度状态：" + "；".join(f"`{k}` {v}" for k,v in STATUSES.items()) + "。", "- 分类回答“是什么领域”，等级回答“证据有多硬”，scope 回答“适用于哪个版本/环境”；三者不可互相替代。", "- 发布包与游戏目录都不包含本数据库。未经复核的子代报告不得自动升为 A。", ""]
    out += ["## 分级总览", "", "| 级别 | 词条数 |", "|---|---:|"]
    for tier in ["A","B","C","D","X"]:
        n=con.execute("SELECT count(*) FROM entries WHERE tier=?",(tier,)).fetchone()[0]
        out += [f"| {tier} | {n} |"]
    src_count=con.execute("SELECT count(*) FROM sources").fetchone()[0]
    meas_count=con.execute("SELECT count(*) FROM measurements").fetchone()[0]
    out += ["", f"词条合计 {total}；分类 {len(rows)}；来源记录 {src_count}；实测点 {meas_count}。A 也可包含已定产品决定，不是对客观真理的绝对背书。", ""]
    for root in [r for r in rows if r["parent_code"] is None]:
        children = [r for r in rows if r["parent_code"] == root["code"]]
        out += [f"## {root["title"]}", "", root["description"], ""]
        for cat in [root] + children:
            items = con.execute("SELECT * FROM entries WHERE category_code=? AND tier<>? ORDER BY tier,importance DESC,uid", (cat["code"],"X")).fetchall()
            if cat is not root and not items: continue
            if cat is not root: out += [f"### {cat["title"]}", "", cat["description"], ""]
            for e in items:
                tags = [r[0] for r in con.execute("SELECT tag FROM entry_tags WHERE entry_uid=? ORDER BY tag",(e["uid"],))]
                heading = f"#### [{e["title"]}](#{e["uid"]}) · `{e["uid"]}`"
                out += [heading, "", f"**{e["tier"]} · {e["status"]}** · 置信 {e["confidence"]:.2f} · 重要度 {e["importance"]}/5 · 标签：{", ".join(tags)}", ""]
                if e["scope"]: out += [f"**适用范围：** {e["scope"]}", ""]
                out += [e["summary"], ""]
                if e["details"]: out += [e["details"], ""]
                meas = con.execute("SELECT * FROM measurements WHERE entry_uid=? ORDER BY experiment,variant,metric",(e["uid"],)).fetchall()
                if meas:
                    out += ["| 实验 | 变体 | 指标 | 数值 | 样本 | 条件 |", "|---|---|---|---:|---:|---|"]
                    for m in meas: out += [f"| {m["experiment"]} | {m["variant"]} | {m["metric"]} | {m["value"]:g} {m["unit"]} | {m["sample_size"]} | {m["conditions"]} |"]
                    out += [""]
                src = con.execute("SELECT kind,locator,note FROM sources WHERE entry_uid=? ORDER BY id",(e["uid"],)).fetchall()
                if src: out += ["来源：" + "；".join((f"`{s["locator"]}`" + (f"（{s["note"]}）" if s["note"] else "")) for s in src), ""]
                rel = con.execute("SELECT predicate,to_uid,note FROM relations WHERE from_uid=? ORDER BY predicate,to_uid",(e["uid"],)).fetchall()
                if rel: out += ["关联：" + "；".join(f"`{r["predicate"]}` → `{r["to_uid"]}`" + (f"（{r["note"]}）" if r["note"] else "") for r in rel), ""]
    archived=con.execute("SELECT * FROM entries WHERE tier=? ORDER BY category_code,importance DESC,uid",("X",)).fetchall()
    out += ["## X 已废止归档（默认不参与查询）", "", "> 仅保留来龙去脉；不能把旧版本的数值或卖点当现行能力。", ""]
    for e in archived: out += [f"- `{e["uid"]}` **{e["title"]}**：{e["summary"]}（{e["scope"] or "历史范围未注明"}）"]
    Path(output).write_text(nl.join(out).rstrip()+nl,encoding="utf-8")


def emit_entry(con, r, full=False):
    tags = ", ".join(x[0] for x in con.execute("SELECT tag FROM entry_tags WHERE entry_uid=? ORDER BY tag",(r['uid'],)))
    print(f"[{r['tier']}:{r['status']}] [{r['uid']}] {r['title']}  ({r['category_code']} · confidence {r['confidence']:.2f} · importance {r['importance']})")
    print(f"  {r['summary']}")
    if 'scope' in r.keys() and r['scope']: print(f"  scope: {r['scope']}")
    if tags: print(f"  tags: {tags}")
    if full:
        if r['details']: print(r['details'])
        for s in con.execute("SELECT kind,locator,note FROM sources WHERE entry_uid=? ORDER BY id",(r['uid'],)):
            print(f"  source[{s['kind']}]: {s['locator']} {s['note']}")
        for m in con.execute("SELECT * FROM measurements WHERE entry_uid=? ORDER BY experiment,variant,metric",(r['uid'],)):
            print(f"  measure: {m['experiment']} / {m['variant']} / {m['metric']} = {m['value']:g} {m['unit']} (n={m['sample_size']}; {m['conditions']})")
        for rel in con.execute("SELECT predicate,to_uid,note FROM relations WHERE from_uid=?",(r['uid'],)):
            print(f"  relation: {rel['predicate']} -> {rel['to_uid']} {rel['note']}")


def main(argv=None):
    sys.stdout.reconfigure(encoding="utf-8")
    ap=argparse.ArgumentParser(description="Categorized project knowledge database")
    ap.add_argument("--db",default=str(DEFAULT_DB))
    sub=ap.add_subparsers(dest="cmd")
    sub.add_parser("summary"); sub.add_parser("export"); sub.add_parser("check")
    p=sub.add_parser("list"); p.add_argument("--category"); p.add_argument("--status"); p.add_argument("--tier",choices=list("ABCDX")); p.add_argument("--include-archived",action="store_true")
    p=sub.add_parser("search"); p.add_argument("query"); p.add_argument("--full",action="store_true"); p.add_argument("--include-archived",action="store_true")
    p=sub.add_parser("show"); p.add_argument("key")
    args=ap.parse_args(argv)
    if not args.cmd: ap.print_help(); return 0
    con=connect(args.db); initialize(con)
    if args.cmd=="export":
        export_markdown(con,HERE/"README.md"); print("exported knowledge/README.md"); return 0
    if args.cmd=="summary":
        print("词条",con.execute("SELECT count(*) FROM entries").fetchone()[0],"分类",con.execute("SELECT count(*) FROM categories").fetchone()[0],"来源",con.execute("SELECT count(*) FROM sources").fetchone()[0],"实测点",con.execute("SELECT count(*) FROM measurements").fetchone()[0])
        for r in con.execute("SELECT c.code,c.title,c.parent_code,count(e.uid) n FROM categories c LEFT JOIN entries e ON e.category_code=c.code GROUP BY c.code ORDER BY c.sort_order,c.code"):
            print(f"  {'  ' if r['parent_code'] else ''}{r['code']:<28} {r['title']:<16} {r['n']}")
        return 0
    if args.cmd=="list":
        sql="SELECT * FROM entries WHERE 1=1"; params=[]
        if args.category: sql+=" AND category_code LIKE ?"; params.append(args.category+"%")
        if args.status: sql+=" AND status=?"; params.append(args.status)
        if args.tier: sql+=" AND tier=?"; params.append(args.tier)
        if not args.include_archived: sql+=" AND tier<>'X'"
        sql+=" ORDER BY category_code,importance DESC,uid"
        for r in con.execute(sql,params): emit_entry(con,r)
        return 0
    if args.cmd=="search":
        q="%"+args.query+"%"
        archived = "" if args.include_archived else " AND e.tier<>'X'"
        rows=con.execute("SELECT DISTINCT e.* FROM entries e LEFT JOIN entry_tags t ON t.entry_uid=e.uid LEFT JOIN sources s ON s.entry_uid=e.uid WHERE (e.uid LIKE ? OR e.title LIKE ? OR e.summary LIKE ? OR e.details LIKE ? OR e.scope LIKE ? OR t.tag LIKE ? OR s.locator LIKE ?)"+archived+" ORDER BY e.tier,e.importance DESC,e.uid",(q,q,q,q,q,q,q)).fetchall()
        for r in rows: emit_entry(con,r,args.full)
        if not rows: print("没有匹配的词条")
        return 0
    if args.cmd=="show":
        r=con.execute("SELECT * FROM entries WHERE uid=? OR title=?",(args.key,args.key)).fetchone()
        if not r: print("未找到词条"); return 1
        emit_entry(con,r,True); return 0
    if args.cmd=="check":
        print("integrity:",con.execute("PRAGMA integrity_check").fetchone()[0],"foreign_keys:",len(con.execute("PRAGMA foreign_key_check").fetchall()))
        return 0
    return 0


if __name__=="__main__":
    raise SystemExit(main())
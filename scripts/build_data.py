#!/usr/bin/env python3
"""Build data/data.json + sprite atlases from champions_logic DB and Smogon usage stats.

Usage: python3 scripts/build_data.py [--db PATH] [--sprites DIR] [--stats-month YYYY-MM]
Writes: data/data.json, img/species.webp, img/items.webp
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sqlite3
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_LOGIC = Path("/home/nuc1/Documents/Coding Projects/champions_logic")
FORMAT = "M-D"
SPECIES_PX = 56
ITEM_PX = 40
CACHE = ROOT / ".cache"


def toid(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def fetch(url: str, dest: Path) -> Path | None:
    if dest.exists():
        return dest
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            dest.write_bytes(r.read())
        return dest
    except Exception:
        return None


def load_stats(month: str | None) -> tuple[dict, str]:
    """Return (usage json, label). Prefers Reg M-D, falls back to M-C."""
    CACHE.mkdir(exist_ok=True)
    idx = urllib.request.urlopen("https://www.smogon.com/stats/", timeout=60).read().decode()
    months = sorted(set(re.findall(r'href="(\d{4}-\d{2})/"', idx)))
    if month:
        months = [m for m in months if m <= month]
    for fmt in ("gen9championsvgc2026regmd", "gen9championsvgc2026regmc"):
        for m in reversed(months[-3:]):
            p = fetch(f"https://www.smogon.com/stats/{m}/chaos/{fmt}-1500.json", CACHE / f"{m}-{fmt}-1500.json")
            if p:
                return json.loads(p.read_text()), f"{fmt} {m} (1500+)"
    raise SystemExit("no usage stats found")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--logic", default=str(DEFAULT_LOGIC))
    ap.add_argument("--stats-month")
    a = ap.parse_args()
    logic = Path(a.logic)
    db = sqlite3.connect(logic / "data" / "champions_logic.db")
    db.row_factory = sqlite3.Row
    q = lambda sql, *p: db.execute(sql, p).fetchall()

    legal = {k: set() for k in ("species", "mega", "item", "move", "ability")}
    for r in q("select entity_kind, entity_key from format_legality where format_id=? and status='legal'", FORMAT):
        if r["entity_kind"] in legal:
            legal[r["entity_kind"]].add(r["entity_key"])

    # ---- moves
    moves, move_idx = [], {}
    for r in q("select * from move order by name"):
        if r["slug"] not in legal["move"]:
            continue
        move_idx[r["slug"]] = len(moves)
        props = json.loads(r["properties"]) if r["properties"] else {}
        flags = [f["flag"] for f in q("select flag from move_flag where move_slug=?", r["slug"])] if has_table(db, "move_flag") else []
        moves.append({
            "id": r["showdown_id"] or toid(r["name"]), "n": r["name"], "t": r["type"], "c": r["category"][0],
            "bp": r["power"] or (-1 if r["variable_power"] else 0), "acc": r["accuracy"] or 0, "pp": r["pp"],
            "pr": r["priority"], "tg": r["target"], "d": r["short_desc"] or "",
            **({"f": flags} if flags else {}),
        })

    # ---- abilities
    abilities, ab_idx = [], {}
    for r in q("select * from ability order by name"):
        ab_idx[r["slug"]] = len(abilities)
        abilities.append({"id": r["showdown_id"] or toid(r["name"]), "n": r["name"], "d": r["short_desc"] or ""})

    # ---- items
    cat_order = ["Mega Stone", "Berry", "Power Boost", "Stat Boost", "Defense", "Recovery",
                 "Effect Extend", "Consumable", "Other", "Held"]
    items, item_idx = [], {}
    for r in q("select * from item order by name"):
        if r["slug"] not in legal["item"]:
            continue
        cats = [c["category"] for c in q("select category from item_category where item_slug=?", r["slug"])]
        cats.sort(key=lambda c: cat_order.index(c) if c in cat_order else 99)
        item_idx[r["slug"]] = len(items)
        items.append({"id": r["showdown_id"] or toid(r["name"]), "n": r["name"], "cat": cats[0] if cats else "Other",
                      "d": r["short_desc"] or r["description"] or "", "slug": r["slug"]})

    # ---- sprites
    sprite_path = {}
    for r in q("select entity_kind, entity_slug, variant, path from sprite where variant in ('menu','front','item')"):
        key = (r["entity_kind"], r["entity_slug"])
        if r["variant"] == "menu" or key not in sprite_path:
            sprite_path[key] = r["path"]

    def sp_for(kind: str, slug: str, dex: int | None) -> str | None:
        p = sprite_path.get((kind, slug))
        if not p and dex:
            for c in (logic / f"sprites/menu/{dex}.png", logic / f"sprites/species/{dex}.png",
                      logic.parent / f"ChampsDex/sprites/species/{dex}.png"):
                if c.exists():
                    return str(c)
        return p

    # ---- species (+ megas as their own entries)
    species = []
    for r in q("select * from species order by name"):
        if r["slug"] not in legal["species"]:
            continue
        abil = [ab_idx[x["ability_slug"]] for x in
                q("select ability_slug from species_ability where species_slug=? order by slot", r["slug"])]
        ls = sorted(move_idx[x["move_slug"]] for x in q("select move_slug from learnset where species_slug=?", r["slug"])
                    if x["move_slug"] in move_idx)
        species.append({
            "id": r["showdown_id"] or toid(r["name"]), "n": r["name"], "dex": r["national_dex"],
            "t": [x for x in (r["type1"], r["type2"]) if x],
            "bs": [r["hp"], r["atk"], r["def"], r["spa"], r["spd"], r["spe"]],
            "ab": abil, "ls": ls, "_sp": sp_for("species", r["slug"], r["national_dex"]), "_slug": r["slug"],
        })
    by_slug = {s["_slug"]: s for s in species}
    for r in q("select * from mega_evolution order by name"):
        if r["slug"] not in legal["mega"] or r["base_slug"] not in by_slug:
            continue
        base = by_slug[r["base_slug"]]
        ab = ab_idx.get(r["ability_slug"]) if r["ability_slug"] else None
        if ab is None and r["ability_name"]:
            ab_idx[r["slug"] + "-ab"] = len(abilities)
            abilities.append({"id": toid(r["ability_name"]), "n": r["ability_name"], "d": ""})
            ab = len(abilities) - 1
        species.append({
            "id": r["slug"], "n": r["name"], "dex": base["dex"], "t": [x for x in (r["type1"], r["type2"]) if x],
            "bs": [r["hp"], r["atk"], r["def"], r["spa"], r["spd"], r["spe"]],
            "ab": [ab] if ab is not None else [], "base": base["id"],
            "stone": item_idx.get(r["mega_stone"]), "_sp": sp_for("mega", r["slug"], None), "_slug": r["slug"],
        })
    species.sort(key=lambda s: s["n"])

    # ---- usage
    stats, label = load_stats(a.stats_month)
    data = stats["data"]
    move_by_id = {m["id"]: i for i, m in enumerate(moves)}
    item_by_id = {it["id"]: i for i, it in enumerate(items)}
    ab_by_id = {}
    for i, x in enumerate(abilities):
        ab_by_id.setdefault(x["id"], i)
    sp_by_id = {s["id"]: i for i, s in enumerate(species)}
    total = sum(v["usage"] for v in data.values()) / 6 or 1

    def pct(d: dict, lookup: dict, n: int) -> list:
        tot = sum(d.values()) or 1
        out = []
        for k, v in sorted(d.items(), key=lambda kv: -kv[1]):
            if k in lookup and v / tot >= 0.002:
                out.append([lookup[k], round(100 * v / tot, 1)])
            if len(out) >= n:
                break
        return out

    for name, v in data.items():
        i = sp_by_id.get(toid(name))
        if i is None:
            continue
        s = species[i]
        cnt = sum(v["Abilities"].values()) or 1
        s["u"] = round(100 * v["usage"], 2)
        s["um"] = [[m, round(100 * c / cnt, 1)] for m, c in
                   sorted(((move_by_id[k], c) for k, c in v["Moves"].items() if k in move_by_id), key=lambda x: -x[1])
                   if 100 * c / cnt >= 0.2]
        s["ui"] = pct(v["Items"], item_by_id, 40)
        s["ua"] = pct(v["Abilities"], ab_by_id, 5)
        tot = sum(v["Spreads"].values()) or 1
        s["us"] = [[k, round(100 * c / tot, 1)] for k, c in sorted(v["Spreads"].items(), key=lambda kv: -kv[1])[:10]]
        s["tm"] = [[sp_by_id[toid(k)], round(100 * c / cnt, 1)] for k, c in
                   sorted(v["Teammates"].items(), key=lambda kv: -kv[1]) if toid(k) in sp_by_id][:12]

    # global item usage for sorting the item grid when species has no data
    gi = {}
    for v in data.values():
        for k, c in v["Items"].items():
            gi[k] = gi.get(k, 0) + c
    gtot = sum(gi.values()) or 1
    for it in items:
        it["u"] = round(100 * gi.get(it["id"], 0) / gtot, 2)

    # ---- atlases
    img = ROOT / "img"
    img.mkdir(exist_ok=True)

    def atlas(entries: list, px: int, out: Path, path_key) -> None:
        cols = 32
        rows = (len(entries) + cols - 1) // cols
        sheet = Image.new("RGBA", (cols * px, rows * px), (0, 0, 0, 0))
        for i, e in enumerate(entries):
            p = path_key(e)
            e["sp"] = i
            if not p or not (logic / p).exists():
                e["sp"] = -1
                continue
            im = Image.open(logic / p).convert("RGBA")
            bbox = im.getbbox()
            if bbox:
                im = im.crop(bbox)
            im.thumbnail((px, px), Image.LANCZOS)
            sheet.paste(im, ((i % cols) * px + (px - im.width) // 2, (i // cols) * px + (px - im.height) // 2))
        sheet.save(out, "WEBP", quality=88, method=6)

    atlas(species, SPECIES_PX, img / "species.webp", lambda s: s["_sp"])
    atlas(items, ITEM_PX, img / "items.webp", lambda it: f"sprites/items/{it['slug'].replace('-', '')}.png")
    for s in species:
        s.pop("_sp", None); s.pop("_slug", None)
    for it in items:
        it.pop("slug", None)

    aligns = [[r["alignment"], r["raises"], r["lowers"]] for r in q("select * from stat_alignment order by alignment")]
    out = {"format": FORMAT, "stats": label, "battles": stats["info"].get("number of battles"),
           "species": species, "moves": moves, "items": items, "abilities": abilities, "aligns": aligns,
           "spx": SPECIES_PX, "ipx": ITEM_PX, "cols": 32}
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data" / "data.json").write_text(json.dumps(out, separators=(",", ":")))
    print(f"species {len(species)} moves {len(moves)} items {len(items)} stats {label}")
    missing = [s["n"] for s in species if s["sp"] < 0] + [i["n"] for i in items if i["sp"] < 0]
    if missing:
        print("missing sprites:", missing)


def has_table(db, name):
    return bool(db.execute("select 1 from sqlite_master where name=?", (name,)).fetchone())


if __name__ == "__main__":
    main()

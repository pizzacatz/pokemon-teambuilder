#!/usr/bin/env python3
"""Stamp index.html with the next build number + date (run by the pre-commit hook).

Version = number of commits after this one lands; also used as a ?v= cache-buster on assets
so a deploy shows up on the next page load instead of waiting out the GitHub Pages cache.
"""
import datetime, re, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
n = int(subprocess.run(["git", "rev-list", "--count", "HEAD"], capture_output=True, text=True, cwd=ROOT).stdout.strip() or 0) + 1
day = datetime.date.today().isoformat()
p = ROOT / "index.html"
s = p.read_text()
s = re.sub(r'data-ver="\d+"', f'data-ver="{n}"', s)
s = re.sub(r'(<span class="ver" id="ver"[^>]*>)[^<]*(</span>)', rf"\g<1>v{n} · {day}\g<2>", s)
s = re.sub(r'\?v=\d+', f'?v={n}', s)
p.write_text(s)
css = ROOT / "style.css"
css.write_text(re.sub(r"\?v=\d+", f"?v={n}", css.read_text()))
print(f"stamped v{n} · {day}")

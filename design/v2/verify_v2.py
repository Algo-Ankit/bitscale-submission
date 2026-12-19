#!/usr/bin/env python3
"""Automated QA verifier for Outplan v2 SVG frame suite."""

import re
from pathlib import Path

DIR = Path(__file__).parent / "figma-frames"

def srgb_to_lin(c):
    c /= 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

def lum(hx):
    h = hx.lstrip("#")
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return 0.2126 * srgb_to_lin(r) + 0.7152 * srgb_to_lin(g) + 0.0722 * srgb_to_lin(b)

def blend(fg, bg, alpha):
    fh, bh = fg.lstrip("#"), bg.lstrip("#")
    out = []
    for i in (0, 2, 4):
        f, b = int(fh[i:i+2], 16), int(bh[i:i+2], 16)
        out.append(round(f * alpha + b * (1 - alpha)))
    return "#{:02X}{:02X}{:02X}".format(*out)

def contrast(c1, c2):
    l1, l2 = sorted([lum(c1), lum(c2)], reverse=True)
    return (l1 + 0.05) / (l2 + 0.05)

errors = []
svgs = sorted(DIR.glob("*.svg"))
assert len(svgs) == 12, f"Expected 12 SVGs, found {len(svgs)}"

for p in svgs:
    txt = p.read_text(encoding="utf-8")
    # 1. No em dashes
    if "\u2014" in txt:
        errors.append(f"{p.name}: contains em dash")
    # 2. Copy rules
    for bad in ["Saturday", "/person", "/ person", " pp<", " pp "]:
        if bad in txt:
            errors.append(f"{p.name}: forbidden copy '{bad}'")
    # 3. No stray white fills (#FFFFFF or #FFFDF9) outside road lines/strokes
    for m in re.finditer(r'fill="(#FFFFFF|#FFFDF9)"', txt, re.I):
        errors.append(f"{p.name}: stray white fill {m.group(0)}")
    # 4. No black primary button fills
    for m in re.finditer(r'id="ButtonPrimary"[^>]*>.*?fill="(#000000|#1C1917|#1F1A17)"', txt, re.I | re.S):
        errors.append(f"{p.name}: black primary button found")
    # 5. Night mode strictly dark (zero light fills)
    if "alt-b-night" in p.name:
        for m in re.finditer(r'fill="(#[0-9A-Fa-f]{6})"', txt):
            col = m.group(1)
            if col.upper() in ("#F6EFE6", "#EFE6D8", "#FFF8F0", "#FFFDF8", "#FFFFFF", "#F8EEDC", "#F3E4D6"):
                errors.append(f"{p.name}: light fill {col} inside night mode")

# Check WCAG AA contrast ratios for all design system text pairs
pairs = [
    ("Day ink on paper", "#1F1A17", "#F6EFE6", 4.5),
    ("Day muted 60% on paper", blend("#1F1A17", "#F6EFE6", 0.60), "#F6EFE6", 4.5),
    ("Day muted 60% on evening", blend("#1F1A17", "#F3E4D6", 0.60), "#F3E4D6", 4.5),
    ("Day terracotta CTA text", "#FFF8F0", "#C2552D", 4.5),
    ("Day ink on Glass/Day (over land)", "#1F1A17", blend("#FFF8F0", "#EFE6D8", 0.62), 4.5),
    ("Day ink on Glass/Day (over terracotta route)", "#1F1A17", blend("#FFF8F0", "#C2552D", 0.62), 4.5),
    ("Night bone on bg", "#F3ECE3", "#0F1014", 4.5),
    ("Night muted 68% on bg", blend("#F3ECE3", "#0F1014", 0.68), "#0F1014", 4.5),
    ("Night CTA ink on accent", "#0F1014", "#E07A4F", 4.5),
    ("Night bone on Glass/Night", "#F3ECE3", blend("#17161C", "#121217", 0.58), 4.5),
]
print("=== WCAG AA Contrast Verification ===")
for label, fg, bg, req in pairs:
    cr = contrast(fg, bg)
    ok = cr >= req
    print(f"  {'PASS' if ok else 'FAIL'}  {label:<44} {fg} on {bg} = {cr:.2f}:1")
    if not ok:
        errors.append(f"Contrast FAIL: {label} ({cr:.2f}:1 < {req}:1)")

print(f"\n=== SVG Audit ({len(svgs)} files) ===")
if errors:
    for e in errors:
        print("  ERROR:", e)
    raise SystemExit(1)
else:
    print("  ALL 12 SVGS PASSED 100% OF OUTPLAN V2 CHECKS.")

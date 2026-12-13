"""Derive the Pigment token ladder for every variant.

Every variant shares one OKLCH lightness ladder; only hue (and the historical
base swatch) changes. Text-level accents are searched along the pigment hue
until they clear WCAG 2 contrast targets on the surfaces they sit on.
Run: python design/pigment/derive-tokens.py  -> tokens.json, tokens.css
"""
import json, math, pathlib

PIGMENTS = {  # id: (中文名, 英文名, 历史色值, 年代标签)
    'tyrian':        ('泰尔紫',   'Tyrian Purple',  '#66023C', 'c. 1200 BCE'),
    'vermilion':     ('朱砂',     'Vermilion',      '#E34234', 'Neolithic'),
    'indian-yellow': ('印度黄',   'Indian Yellow',  '#E3A857', 'Mughal era'),
    'prussian':      ('普鲁士蓝', 'Prussian Blue',  '#003153', '1706'),
    'paris-green':   ('巴黎绿',   'Paris Green',    '#50C878', '1814'),
    'klein':         ('克莱因蓝', 'Klein Blue',     '#002FA7', '1960'),
}

def h2r(h): return [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def delin(c):
    c = max(0.0, min(1.0, c))
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
def lum(h): r, g, b = [lin(x) for x in h2r(h)]; return 0.2126 * r + 0.7152 * g + 0.0722 * b
def cr(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True)
    return (la + 0.05) / (lb + 0.05)

def to_oklch(h):
    r, g, b = [lin(x) for x in h2r(h)]
    l = (0.4122214708*r + 0.5363325363*g + 0.0514459929*b) ** (1/3)
    m = (0.2119034982*r + 0.6806995451*g + 0.1073969566*b) ** (1/3)
    s = (0.0883024619*r + 0.2817188376*g + 0.6299787005*b) ** (1/3)
    L = 0.2104542553*l + 0.7936177850*m - 0.0040720468*s
    A = 1.9779984951*l - 2.4285922050*m + 0.4505937099*s
    B = 0.0259040371*l + 0.7827717662*m - 0.8086757660*s
    return L, math.hypot(A, B), math.degrees(math.atan2(B, A)) % 360

def lab_to_rgb(L, A, B):
    l = (L + 0.3963377774*A + 0.2158037573*B) ** 3
    m = (L - 0.1055613458*A - 0.0638541728*B) ** 3
    s = (L - 0.0894841775*A - 1.2914855480*B) ** 3
    return (4.0767416621*l - 3.3077115913*m + 0.2309699292*s,
            -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
            -0.0041960863*l - 0.7034186147*m + 1.7076147010*s)

def mk(L, C, H):
    """OKLCH -> hex, reducing chroma until inside sRGB."""
    while True:
        A, B = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
        rgb = lab_to_rgb(L, A, B)
        if all(-1e-4 <= x <= 1 + 1e-4 for x in rgb) or C <= 0: break
        C -= 0.002
    return '#' + ''.join('%02X' % round(delin(x) * 255) for x in rgb)

def search(L, C, H, against, target, step):
    """Move lightness by `step` until contrast against every surface >= target."""
    col = mk(L, C, H)
    while min(cr(col, s) for s in against) < target and 0 < L < 1:
        L += step; col = mk(L, C, H)
    return col, L

def mix(a, b, t):
    """Mix two hex colours in OKLab (t = share of b)."""
    def lab(h):
        L, C, H = to_oklch(h); return L, C*math.cos(math.radians(H)), C*math.sin(math.radians(H))
    x, y = lab(a), lab(b)
    L, A, B = [x[i]*(1-t) + y[i]*t for i in range(3)]
    return '#' + ''.join('%02X' % round(delin(v) * 255) for v in lab_to_rgb(L, A, B))

out, report = {}, []
for pid, (cn, en, base, era) in PIGMENTS.items():
    L0, C0, H = to_oklch(base)
    nc = lambda k: min(k, C0 * 0.2)          # neutral chroma: faint pigment cast
    day = {
        'bg':        mk(0.985, nc(0.006), H),
        'bg-alt':    mk(0.968, nc(0.010), H),
        'bg-soft':   mk(0.945, nc(0.014), H),
        'divider':   mk(0.885, nc(0.016), H),
        'border-hover': mk(0.72, nc(0.03), H),
        'text-1':    mk(0.235, nc(0.016), H),
        'text-2':    mk(0.43, nc(0.018), H),
    }
    day['text-3'], _ = search(0.56, nc(0.018), H, [day['bg'], day['bg-soft']], 4.5, -0.005)
    day['ink'], Li = search(min(L0, 0.62), C0, H, [day['bg'], day['bg-soft']], 4.5, -0.005)
    day['ink-strong'] = mk(max(Li - 0.07, 0.2), C0, H)
    day['ink-soft'] = mk(min(Li + 0.12, 0.8), C0 * 0.8, H)
    day['wash'] = mix(day['bg'], base, 0.10)
    day['wash-strong'] = mix(day['bg'], base, 0.22)
    night = {
        'bg':        mk(0.165, nc(0.012), H),
        'bg-alt':    mk(0.195, nc(0.014), H),
        'bg-soft':   mk(0.235, nc(0.018), H),
        'divider':   mk(0.32, nc(0.02), H),
        'border-hover': mk(0.50, nc(0.04), H),
        'text-1':    mk(0.93, nc(0.010), H),
        'text-2':    mk(0.79, nc(0.014), H),
    }
    night['text-3'], _ = search(0.66, nc(0.016), H, [night['bg'], night['bg-soft']], 4.5, 0.005)
    night['ink'], Ln = search(max(L0, 0.62), C0, H, [night['bg'], night['bg-soft']], 5.0, 0.005)
    night['ink-strong'] = mk(min(Ln + 0.08, 0.95), C0 * 0.85, H)
    night['ink-soft'] = mk(max(Ln - 0.12, 0.4), C0, H)
    night['wash'] = mix(night['bg'], base, 0.16)
    night['wash-strong'] = mix(night['bg'], base, 0.30)
    on = '#FFFFFF' if cr(base, '#FFFFFF') >= 4.5 else '#14110D'
    t = 0.6                                      # secondary text on the field, still >= 4.5
    on_alt = mix(base, on, t)
    while cr(on_alt, base) < 4.5 and t < 1:
        t = min(1, t + 0.02); on_alt = mix(base, on, t)
    # Dark fields melt into the night page; give them a hairline edge there.
    night['field-edge'] = mix(base, night['text-1'], 0.28) if cr(base, night['bg']) < 3 else 'transparent'
    day['field-edge'] = mix(base, day['text-1'], 0.2) if cr(base, day['bg']) < 1.6 else 'transparent'
    # Small marks (h2 chip, progress, active rail) show the true pigment when it
    # clears 3:1 on the page; otherwise they fall back to the derived ink.
    day['chip'] = base if cr(base, day['bg']) >= 3 else day['ink']
    night['chip'] = base if cr(base, night['bg']) >= 3 else night['ink']
    out[pid] = dict(name=cn, en=en, era=era, base=base, on=on, onMuted=on_alt,
                    oklch=[round(L0, 3), round(C0, 3), round(H, 1)], day=day, night=night)
    checks = [
        ('day text-1/bg', cr(day['text-1'], day['bg'])), ('day text-2/bg', cr(day['text-2'], day['bg'])),
        ('day text-3/soft', cr(day['text-3'], day['bg-soft'])), ('day ink/soft', cr(day['ink'], day['bg-soft'])),
        ('day ink/wash', cr(day['ink'], day['wash'])),
        ('night text-1/bg', cr(night['text-1'], night['bg'])), ('night text-3/soft', cr(night['text-3'], night['bg-soft'])),
        ('night ink/soft', cr(night['ink'], night['bg-soft'])), ('night ink/wash', cr(night['ink'], night['wash'])),
        ('on/base', cr(on, base)), ('night field-edge/bg', cr(night['field-edge'], night['bg']) if night['field-edge'] != 'transparent' else 0), ('onMuted/base', cr(on_alt, base)),
        ('base/day bg (field edge)', cr(base, day['bg'])), ('base/night bg (field edge)', cr(base, night['bg'])),
    ]
    report.append((pid, checks))

here = pathlib.Path(__file__).parent
(here / 'tokens.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
(here / 'tokens.js').write_text('window.__TOKENS__ = ' + json.dumps(out, ensure_ascii=False) + ';\n', encoding='utf-8')

css = ['/* Generated by derive-tokens.py; do not edit by hand. */']
for pid, t in out.items():
    for mode, sel in (('day', f":root[data-pigment='{pid}']"), ('night', f":root.dark[data-pigment='{pid}']")):
        v = t[mode]
        css.append(f"{sel} {{")
        css.append(f"  --pg-base:{t['base']}; --pg-on:{t['on']}; --pg-on-muted:{t['onMuted']};")
        css.append('  ' + ' '.join(f"--pg-{k}:{c};" for k, c in v.items()))
        css.append('}')
(here / 'tokens.css').write_text('\n'.join(css) + '\n', encoding='utf-8')
# The site imports the same generated palette.
site = here.parent.parent / 'docs' / '.vitepress' / 'theme' / 'styles' / 'pigment-tokens.css'
site.write_text('\n'.join(css).replace('do not edit by hand.', 'do not edit by hand (design/pigment/derive-tokens.py).') + '\n', encoding='utf-8')

for pid, checks in report:
    print(pid, out[pid]['base'], 'on', out[pid]['on'])
    print('   ' + ' | '.join(f"{n} {v:.2f}" for n, v in checks))

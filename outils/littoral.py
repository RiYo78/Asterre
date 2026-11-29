#!/usr/bin/env python3
"""Amène la côte jusqu'aux villes portuaires sans déplacer les villes (les distances canon restent intactes).

Pour chaque lieu demandé, le point de côte le plus proche est tiré vers la ville jusqu'à `marge`
unités d'elle ; les sommets voisins du contour suivent avec une atténuation douce (gaussienne),
ce qui creuse une baie naturelle. Le contour est d'abord densifié pour que la baie soit arrondie.

Usage : python3 outils/littoral.py <pays.json> <sortie.json> lieu1 lieu2 … [--marge 12] [--rayon 90]
"""
import json, math, sys

opt, args, it = {}, [], iter(sys.argv[1:])
for a in it:
    if a.startswith("--"): opt[a[2:]] = float(next(it))
    else: args.append(a)
src, out, ids = args[0], args[1], args[2:]
MARGE, RAYON = opt.get("marge", 12), opt.get("rayon", 90)
d = json.load(open(src, encoding="utf-8"))
L = {l["id"]: l for l in d["lieux"]}


def densifier(poly, pas=25):
    res = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        n = max(1, int(math.dist(a, b) // pas))
        for k in range(n):
            res.append([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n])
    return res


def plus_proche(p, poly):
    best = (1e9, None)
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        dx, dy = b[0] - a[0], b[1] - a[1]; l2 = dx * dx + dy * dy or 1
        t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
        q = (a[0] + t * dx, a[1] + t * dy); dd = math.dist(p, q)
        if dd < best[0]: best = (dd, q)
    return best


for lid in ids:
    l = L[lid]; ile = next(i for i in d["iles"] if i["id"] == l["ile"])
    forme = densifier(ile["forme"])
    dd, q = plus_proche(l["pos"], forme)
    if dd <= MARGE:
        print(f"{l['nom']} : déjà sur la côte"); continue
    # déplacement : le point q va jusqu'à MARGE de la ville
    v = ((l["pos"][0] - q[0]) * (1 - MARGE / dd), (l["pos"][1] - q[1]) * (1 - MARGE / dd))
    for p in forme:
        w = math.exp(-(math.dist(p, q) / RAYON) ** 2)
        p[0] += v[0] * w; p[1] += v[1] * w
    ile["forme"] = [[round(x), round(y)] for x, y in forme]
    nd, _ = plus_proche(l["pos"], ile["forme"])
    print(f"{l['nom']} : côte ramenée de {dd:.0f} à {nd:.0f} unités")

# aucun lieu ne doit se retrouver dans la mer
def dans(p, poly):
    c = False; j = len(poly) - 1
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[j]
        if (yi > p[1]) != (yj > p[1]) and p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi: c = not c
        j = i
    return c
hors = [l["nom"] for l in d["lieux"] for i in d["iles"] if i["id"] == l.get("ile") and not dans(l["pos"], i["forme"])]
print("lieux tombés dans la mer :", hors or "aucun")
open(out, "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=1))

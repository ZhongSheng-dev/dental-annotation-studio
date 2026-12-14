PERMANENT = [
    ("正中門齒", "central incisor"), ("側門齒", "lateral incisor"),
    ("犬齒", "canine"), ("第一小臼齒", "first premolar"),
    ("第二小臼齒", "second premolar"), ("第一大臼齒", "first molar"),
    ("第二大臼齒", "second molar"), ("第三大臼齒", "third molar"),
]
PRIMARY = [
    ("乳正中門齒", "central incisor"), ("乳側門齒", "lateral incisor"),
    ("乳犬齒", "canine"), ("第一乳臼齒", "first molar"), ("第二乳臼齒", "second molar"),
]


def quadrant_entries(q):
    upper = q in (1, 2, 5, 6)
    right = q in (1, 4, 5, 8)
    arch = "upper" if upper else "lower"
    side = "right" if right else "left"
    prefix = ("右" if right else "左") + ("上" if upper else "下")
    for i, (zh, en) in enumerate(PERMANENT if q <= 4 else PRIMARY, 1):
        yield dict(fdi=q * 10 + i, quadrant=q, arch=arch, patient_side=side,
                   dentition="permanent" if q <= 4 else "deciduous",
                   zh_tw=prefix + zh,
                   en=f"{arch.title()} {side} " + ("deciduous " if q > 4 else "") + en)


FDI_CATALOG = {e["fdi"]: e for q in range(1, 9) for e in quadrant_entries(q)}

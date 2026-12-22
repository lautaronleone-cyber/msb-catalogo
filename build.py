import csv, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)

CATS = {
    "PER": "Perfumes árabes",
    "DIS": "Perfumes de diseñador",
    "BEL": "Belleza",
    "LIB": "Libros",
    "TEC": "Tecnología y lifestyle",
}
CSV_PATH = os.path.join("..", "MSB_catalogo_septiembre_2026.csv")
DATA_LINE = re.compile(r"^const D=(\[.*\]);const NUM=.*$", re.M)


def from_csv():
    rows = list(csv.DictReader(open(CSV_PATH, encoding="utf-8-sig")))
    items = []
    for r in rows:
        k = r["ID"].split("-")[0]
        has = os.path.exists(f"img/products/{r['ID']}.jpg")
        items.append(
            dict(
                id=r["ID"],
                cat=CATS.get(k, r["Categoría"]),
                sec=r["Sección"],
                marca=r["Marca"],
                prod=r["Producto"],
                pres=r["Presentación/variante"],
                ref=r["Referencia olfativa (dupe / inspirado en)"],
                dur=r["Duración (según catálogo)"],
                img=1 if has else 0,
            )
        )
    return items


def from_index():
    html = open("index.html", encoding="utf-8").read()
    match = DATA_LINE.search(html)
    if not match:
        raise SystemExit("No encontré la línea const D= en index.html")
    return json.loads(match.group(1))


items = from_csv() if os.path.exists(CSV_PATH) else from_index()
data = json.dumps(items, ensure_ascii=False)
tpl = open("template.html", encoding="utf-8").read().replace("__DATA__", data)
open("index.html", "w", encoding="utf-8").write(tpl)
print(len(items), "products;", sum(i["img"] for i in items), "with image")

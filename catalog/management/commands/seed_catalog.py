import json
import math
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from catalog.models import Category, Product
from core.utils import make_slug

SECTIONS = [
    ("Доска", ["doska-obreznaya", "doska-obreznaya-suhaya", "doska-stroganaya"]),
    ("Брус", ["brus-obreznoy", "brus-obreznoy-suhoy", "brus-stroganyy", "brus-profilirovannyy", "brus-kleenyy"]),
    ("Брусок", ["brusok-obreznoy", "brusok"]),
    ("Имитация бруса", ["imitaciya-brusa"]),
    ("Блок-хаус", ["blok-haus"]),
    ("Вагонка", ["evrovagonka", "vagonka-shtil"]),
    ("Планкен", ["planken-pryamoy", "planken", "planken-termo"]),
    ("Половая, террасная и палубная доска", ["polovaya-doska", "terrasnaya-doska", "palubnaya-doska"]),
    ("Изделия из липы, ольхи и абаша", ["vagonka-lipa", "polok"]),
    ("Фанера", ["fanera", "fanera-fsf", "fanera-laminirovannaya"]),
    ("OSB-3 (ОСП-3)", ["osb"]),
    ("Мебельный щит", ["mebelnyy-shchit"]),
]

UNIT_MAP = {"m3": "m3", "m2": "m2", "pcs": "pcs", "sheet": "pcs", "lm": "pm"}


def load_reference():
    path = Path(settings.BASE_DIR) / "static" / "js" / "calc-data.js"
    raw = path.read_text(encoding="utf-8")
    return json.loads(raw[raw.index("=") + 1:].rstrip().rstrip(";"))


def unique_slug(base, taken):
    slug = base
    counter = 2
    while slug in taken:
        slug = f"{base}-{counter}"
        counter += 1
    taken.add(slug)
    return slug


class Command(BaseCommand):
    help = "Наполняет каталог категориями и размерами из справочника (идемпотентно)."

    def handle(self, *args, **options):
        reference = {cat["id"]: cat for cat in load_reference()}
        taken_cat_slugs = set(Category.objects.values_list("slug", flat=True))
        taken_prod_slugs = set(Product.objects.values_list("slug", flat=True))
        created_cats = 0
        created_prods = 0
        order = 100

        for title, ids in SECTIONS:
            for ref_id in ids:
                ref = reference.get(ref_id)
                if not ref:
                    continue
                order += 1
                category = Category.objects.filter(name=ref["name"]).first()
                if not category:
                    slug = unique_slug(make_slug(ref["name"]), taken_cat_slugs)
                    category = Category.objects.create(
                        name=ref["name"],
                        slug=slug,
                        short_description="Размеры, характеристики и расчёт заказа.",
                        order=order,
                        is_active=True,
                    )
                    created_cats += 1
                else:
                    taken_cat_slugs.add(category.slug)

                unit = UNIT_MAP.get(ref["unit"], "pcs")
                for wood in ref["woods"]:
                    is_larch = "лиственниц" in wood["name"].lower()
                    rate = ref.get("rateLarch") if is_larch and ref.get("rateLarch") else ref["rate"]
                    for thick, width, length in wood["sizes"]:
                        size = f"{thick}×{width}×{length}"
                        name = f"{ref['name']} {size}"
                        if wood["name"] and wood["name"] != "Сосна / ель":
                            name += f" — {wood['name']}"
                        if Product.objects.filter(category=category, name=name).exists():
                            continue
                        vol = thick / 1000 * width / 1000 * length / 1000
                        area = width / 1000 * length / 1000
                        linear = length / 1000
                        if ref["unit"] == "m3":
                            price = rate * vol
                        elif ref["unit"] == "m2":
                            price = rate * area
                        elif ref["unit"] == "lm":
                            price = rate * linear
                        else:
                            price = rate
                        per_cube = str(math.floor(1 / vol)) if vol > 0 and unit != "pcs" or vol > 0 else ""
                        Product.objects.create(
                            category=category,
                            name=name,
                            slug=unique_slug(make_slug(name), taken_prod_slugs),
                            unit=unit,
                            price=Decimal(str(round(price, 2))),
                            size=size,
                            thickness=str(thick),
                            width=str(width),
                            length=str(length),
                            wood_type=wood["name"],
                            per_cube=per_cube if vol > 0 else "",
                            stock=Product.Stock.IN_STOCK,
                            is_active=True,
                        )
                        created_prods += 1

        self.stdout.write(self.style.SUCCESS(
            f"Готово: новых категорий {created_cats}, новых товаров {created_prods}. "
            f"Всего: категорий {Category.objects.count()}, товаров {Product.objects.count()}."
        ))

from django.core.paginator import Paginator
from django.shortcuts import get_object_or_404, render

from .models import Category, Product


def _catalog_groups(categories):
    sections = [
        ("Доска", ["Доска обрезная", "Доска обрезная сухая", "Доска строганая"]),
        ("Брус", ["Брус обрезной", "Брус обрезной сухой", "Брус строганый", "Брус профилированный", "Брус клеёный"]),
        ("Брусок", ["Брусок обрезной", "Брусок сухой строганый"]),
        ("Имитация бруса", ["Имитация бруса"]),
        ("Блок-хаус", ["Блок-хаус"]),
        ("Вагонка", ["Вагонка (евровагонка)", "Вагонка «Штиль»"]),
        ("Планкен", ["Планкен прямой", "Планкен скошенный", "Термопланкен (прямой и скошенный)"]),
        ("Половая, террасная и палубная доска", ["Половая доска (европол)", "Террасная доска", "Палубная доска"]),
        ("Изделия из липы, ольхи и абаша", ["Вагонка из липы", "Полок для бани"]),
        ("Фанера", ["Фанера ФК", "Фанера ФСФ", "Фанера ламинированная"]),
        ("OSB-3 (ОСП-3)", ["OSB-3 (ОСП-3)"]),
        ("Мебельный щит", ["Мебельный щит"]),
    ]
    by_name = {category.name: category for category in categories}
    used = set()

    def card(category):
        first = category.products.filter(is_active=True).order_by("price").first()
        return {
            "name": category.name,
            "sizes_count": category.products_count,
            "rate": category.min_price,
            "unit": first.get_unit_display() if first else "",
            "url": category.get_absolute_url(),
            "image": category.image.url if category.image else "",
            "description": category.short_description,
        }

    groups = []
    for title, names in sections:
        cards = []
        for name in names:
            category = by_name.get(name)
            if category:
                used.add(category.pk)
                cards.append(card(category))
        if cards:
            groups.append({"title": title, "cards": cards})
    rest = [card(category) for category in categories if category.pk not in used]
    if rest:
        groups.append({"title": "Другая продукция", "cards": rest})
    return groups


def _sort_products(qs, sort):
    mapping = {
        "price_asc": "price",
        "price_desc": "-price",
        "name_asc": "name",
        "name_desc": "-name",
        "new": "-created_at",
    }
    return qs.order_by(mapping.get(sort, "order"))


def catalog_list(request):
    products = Product.objects.filter(is_active=True).select_related("category")
    categories = Category.objects.filter(is_active=True)

    category_slug = request.GET.get("category")
    current_category = None
    if category_slug:
        current_category = categories.filter(slug=category_slug).first()
        if current_category:
            products = products.filter(category=current_category)

    query = request.GET.get("q", "").strip()
    if query:
        products = products.filter(name__icontains=query) | products.filter(size__icontains=query)

    sort = request.GET.get("sort", "")
    products = _sort_products(products, sort)

    context = {
        "products": products,
        "categories": categories,
        "current_category": current_category,
        "query": query,
        "sort": sort,
        "catalog_groups": _catalog_groups(categories),
        "show_groups": not query and not current_category,
    }
    return render(request, "catalog/list.html", context)


def category_detail(request, slug):
    category = get_object_or_404(Category, slug=slug, is_active=True)
    products = _sort_products(
        category.products.filter(is_active=True), request.GET.get("sort", "")
    )
    page = Paginator(products, 24).get_page(request.GET.get("page"))
    context = {
        "category": category,
        "categories": Category.objects.filter(is_active=True),
        "products": page.object_list,
        "page": page,
    }
    return render(request, "catalog/category.html", context)


def product_detail(request, slug):
    product = get_object_or_404(
        Product.objects.select_related("category"), slug=slug, is_active=True
    )
    related = (
        Product.objects.filter(is_active=True, category=product.category)
        .exclude(pk=product.pk)[:4]
    )
    context = {
        "product": product,
        "related": related,
    }
    return render(request, "catalog/product.html", context)

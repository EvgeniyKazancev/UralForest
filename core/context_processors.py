from .models import Article, CalculatorPreset, SiteSettings


def site_context(request):
    """Делает настройки сайта и корзину доступными во всех шаблонах."""
    from cart.cart import Cart
    from catalog.models import Category

    return {
        "site": SiteSettings.load(),
        "cart": Cart(request),
        "nav_categories": Category.objects.filter(is_active=True),
        "nav_articles": Article.objects.filter(is_published=True)[:4],
        "nav_presets": CalculatorPreset.objects.filter(is_active=True),
    }

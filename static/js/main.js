(function () {
    "use strict";

    function getCookie(name) {
        var match = document.cookie.match(new RegExp("(^|;)\s*" + name + "\s*=\s*([^;]+)"));
        return match ? decodeURIComponent(match.pop()) : "";
    }

    function showToast(text) {
        var toast = document.getElementById("toast");
        if (!toast) return;
        toast.textContent = text;
        toast.classList.add("is-visible");
        clearTimeout(toast._t);
        toast._t = setTimeout(function () { toast.classList.remove("is-visible"); }, 2600);
    }

    function updateCartCount(count) {
        document.querySelectorAll("[data-cart-count]").forEach(function (el) { el.textContent = count; });
    }

    // Burger
    var burger = document.getElementById("burger");
    var nav = document.getElementById("nav");
    if (burger && nav) {
        burger.addEventListener("click", function () { nav.classList.toggle("is-open"); });
        nav.querySelectorAll("a").forEach(function (a) {
            a.addEventListener("click", function () { nav.classList.remove("is-open"); });
        });
    }

    // Modals
    document.querySelectorAll("[data-modal-open]").forEach(function (btn) {
        btn.addEventListener("click", function () {
            var modal = document.getElementById("modal-" + btn.dataset.modalOpen);
            if (modal) modal.classList.add("is-open");
        });
    });
    document.querySelectorAll("[data-modal-close]").forEach(function (el) {
        el.addEventListener("click", function () { el.closest(".modal").classList.remove("is-open"); });
    });
    document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
            document.querySelectorAll(".modal.is-open").forEach(function (m) { m.classList.remove("is-open"); });
        }
    });

    // AJAX add to cart
    document.querySelectorAll("form.js-add-cart").forEach(function (form) {
        form.addEventListener("submit", function (e) {
            e.preventDefault();
            var data = new FormData(form);
            fetch(form.action, {
                method: "POST",
                headers: { "X-Requested-With": "XMLHttpRequest", "X-CSRFToken": getCookie("csrftoken") },
                body: data,
            })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    if (res.ok) {
                        updateCartCount(res.count);
                        showToast(res.message || "Product added to cart");
                    }
                })
                .catch(function () { form.submit(); });
        });
    });

    // AJAX lead forms
    document.querySelectorAll("form[data-lead-form]").forEach(function (form) {
        form.addEventListener("submit", function (e) {
            e.preventDefault();
            var note = form.querySelector("[data-lead-note]");
            fetch(form.action, {
                method: "POST",
                headers: { "X-Requested-With": "XMLHttpRequest", "X-CSRFToken": getCookie("csrftoken") },
                body: new FormData(form),
            })
                .then(function (r) { return r.json(); })
                .then(function (res) {
                    if (res.ok) {
                        form.reset();
                        if (note) { note.hidden = false; note.textContent = res.message; }
                        showToast(res.message);
                        var modal = form.closest(".modal");
                        if (modal) setTimeout(function () { modal.classList.remove("is-open"); }, 1400);
                    } else if (note) {
                        note.hidden = false;
                        note.textContent = "Please check the form.";
                    }
                })
                .catch(function () { form.submit(); });
        });
    });

    // Product gallery
    var mainImage = document.getElementById("mainImage");
    document.querySelectorAll(".thumb").forEach(function (thumb) {
        thumb.addEventListener("click", function () {
            if (!mainImage) return;
            mainImage.src = thumb.dataset.src;
            document.querySelectorAll(".thumb").forEach(function (t) { t.classList.remove("is-active"); });
            thumb.classList.add("is-active");
        });
    });

    // Phone mask
    document.querySelectorAll("input[data-phone]").forEach(function (input) {
        input.addEventListener("input", function () {
            var digits = this.value.replace(/\D/g, "");
            if (digits.startsWith("8")) digits = "7" + digits.slice(1);
            if (!digits.startsWith("7")) digits = "7" + digits;
            digits = digits.slice(0, 11);
            var out = "+7";
            if (digits.length > 1) out += " (" + digits.slice(1, 4);
            if (digits.length >= 4) out += ") " + digits.slice(4, 7);
            if (digits.length >= 7) out += "-" + digits.slice(7, 9);
            if (digits.length >= 9) out += "-" + digits.slice(9, 11);
            this.value = out;
        });
    });

    var hcCat = document.getElementById("hc-cat");
    if (hcCat) {
        var hcNum = function (value, digits) {
            return Number(value).toLocaleString("ru-RU", { maximumFractionDigits: digits });
        };
        var hcCalc = function () {
            var thick = Number(document.getElementById("hc-t").value) || 0;
            var width = Number(document.getElementById("hc-w").value) || 0;
            var length = Number(document.getElementById("hc-l").value) || 0;
            var qty = Number(document.getElementById("hc-q").value) || 0;
            var option = hcCat.options[hcCat.selectedIndex];
            var rate = Number(option.value);
            var unit = option.dataset.unit;
            var volOne = thick / 1000 * width / 1000 * length / 1000;
            var areaOne = width / 1000 * length / 1000;
            var vol = volOne * qty;
            var area = areaOne * qty;
            var cost = unit === "м²" ? area * rate : vol * rate;
            document.getElementById("hc-vol").textContent = hcNum(vol, 3) + " м³";
            document.getElementById("hc-area").textContent = hcNum(area, 1) + " м²";
            document.getElementById("hc-cost").textContent = Math.round(cost).toLocaleString("ru-RU") + " ₽";
            document.getElementById("hc-note").textContent = "Ставка категории: от " + rate.toLocaleString("ru-RU") + " ₽/" + unit + ". Для финального заказа цену согласовывают по комплектации.";
        };
        ["hc-t", "hc-w", "hc-l", "hc-q"].forEach(function (id) {
            document.getElementById(id).addEventListener("input", hcCalc);
        });
        hcCat.addEventListener("change", hcCalc);
        hcCalc();
    }
})();

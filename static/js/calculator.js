(function () {
    'use strict';
    var CATS = window.UF_CALC || [];
    if (!CATS.length || !document.getElementById('pc-cats')) return;

    var UNIT = { m3: 'м³', m2: 'м²', pcs: 'шт', sheet: 'лист', lm: 'пог. м' };
    var MODE_FIELD = { pcs: 'Количество, шт', cube: 'Объём, м³', area: 'Площадь, м²', linear: 'Длина, пог. м' };
    var MODE_SHORT = { pcs: 'шт', cube: 'м³', area: 'м²', linear: 'пог. м' };
    var DEFAULT_NEED = { pcs: 10, cube: 1, area: 20, linear: 60 };
    var SPEC_KEY = 'uf_calc_spec_v1';

    function el(id) { return document.getElementById(id); }
    function num(value, digits) {
        return Number(value).toLocaleString('ru-RU', { maximumFractionDigits: digits === undefined ? 2 : digits });
    }
    function rub(value) { return Math.round(value).toLocaleString('ru-RU') + ' ₽'; }
    function esc(text) {
        return String(text == null ? '' : text).replace(/[&<>"']/g, function (ch) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
        });
    }

    var state = { cat: CATS[0], mode: 'pcs' };

    function perPiece(size) {
        var thick = size[0] / 1000, width = size[1] / 1000, length = size[2] / 1000;
        return { cube: thick * width * length, area: width * length, linear: length };
    }
    function currentWood() {
        var name = el('pc-wood').value;
        return state.cat.woods.find(function (wood) { return wood.name === name; }) || state.cat.woods[0];
    }
    function currentSize() {
        var wood = currentWood();
        var section = el('pc-section').value, length = el('pc-length').value;
        return wood.sizes.find(function (size) {
            return sectionKey(size) === section && lengthKey(size) === length;
        }) || wood.sizes[0];
    }
    function sectionKey(size) { return state.cat.sheet ? String(size[0]) : size[0] + '×' + size[1]; }
    function lengthKey(size) { return state.cat.sheet ? size[1] + '×' + size[2] : String(size[2]); }
    function rate() {
        var wood = currentWood();
        if (wood && /лиственниц/i.test(wood.name) && state.cat.rateLarch) return state.cat.rateLarch;
        return state.cat.rate;
    }
    function fill(select, options) {
        var old = select.value;
        select.innerHTML = options.map(function (opt) {
            return '<option value="' + esc(opt[0]) + '">' + esc(opt[1]) + '</option>';
        }).join('');
        if (options.some(function (opt) { return opt[0] === old; })) select.value = old;
    }
    function uniq(list) { return list.filter(function (item, idx) { return list.indexOf(item) === idx; }); }

    function renderCats() {
        el('pc-cats').innerHTML = CATS.map(function (cat) {
            var unit = UNIT[cat.unit] || 'шт';
            return '<button type="button" class="pc-cat' + (cat.id === state.cat.id ? ' selected' : '') + '" data-id="' + esc(cat.id) + '">' +
                '<b>' + esc(cat.name) + '</b><small>' + cat.sizes.length + ' размеров</small>' +
                '<span class="pc-rate">от ' + num(cat.rate, 0) + ' ₽/' + unit + '</span></button>';
        }).join('');
    }

    function refreshPicker(level) {
        var cat = state.cat;
        el('pc-section-label').textContent = cat.sheet ? 'Толщина, мм' : 'Сечение, мм';
        el('pc-length-label').textContent = cat.sheet ? 'Формат листа, мм' : 'Длина';
        if (level <= 0) {
            fill(el('pc-wood'), cat.woods.map(function (wood) { return [wood.name, wood.name]; }));
        }
        var wood = currentWood();
        if (level <= 1) {
            var sections = uniq(wood.sizes.map(sectionKey));
            sections.sort(function (a, b) {
                var xa = a.split('×').map(Number), xb = b.split('×').map(Number);
                return xa[0] - xb[0] || (xa[1] || 0) - (xb[1] || 0);
            });
            fill(el('pc-section'), sections.map(function (sec) { return [sec, sec.replace('×', ' × ')]; }));
        }
        var bySection = wood.sizes.filter(function (size) { return sectionKey(size) === el('pc-section').value; });
        var lengths = uniq(bySection.map(lengthKey));
        lengths.sort(function (a, b) {
            var xa = a.split('×').map(Number), xb = b.split('×').map(Number);
            return xa[0] - xb[0] || (xa[1] || 0) - (xb[1] || 0);
        });
        fill(el('pc-length'), lengths.map(function (len) {
            return [len, cat.sheet ? len.replace('×', ' × ') : num(Number(len) / 1000, 1) + ' м'];
        }));
        recalc();
    }

    function setCategory(id) {
        state.cat = CATS.find(function (cat) { return cat.id === id; }) || CATS[0];
        el('pc-type').value = state.cat.id;
        renderCats();
        refreshPicker(0);
        setupModes();
    }

    function setupModes() {
        var allowed = state.cat.modes || ['pcs'];
        var buttons = el('pc-measure').querySelectorAll('button');
        buttons.forEach(function (btn) {
            var ok = allowed.indexOf(btn.dataset.mode) !== -1;
            btn.disabled = !ok;
            btn.classList.toggle('active', btn.dataset.mode === state.mode && ok);
        });
        if (allowed.indexOf(state.mode) === -1) setMode(allowed[0]);
        else updateNeedLabel();
    }
    function setMode(mode) {
        state.mode = mode;
        el('pc-need').value = DEFAULT_NEED[mode];
        el('pc-measure').querySelectorAll('button').forEach(function (btn) {
            btn.classList.toggle('active', btn.dataset.mode === mode);
        });
        updateNeedLabel();
        recalc();
    }
    function updateNeedLabel() {
        el('pc-need-label').textContent = state.cat.sheet && state.mode === 'pcs' ? 'Количество, листов' : MODE_FIELD[state.mode];
    }

    function compute() {
        var size = currentSize();
        var amount = Number(String(el('pc-need').value).replace(',', '.'));
        var reserve = Number(el('pc-reserve').value) || 0;
        el('pc-warn').textContent = '';
        if (!size || !(amount > 0) || amount > 1e6) {
            if (el('pc-need').value !== '') el('pc-warn').textContent = 'Введите количество больше нуля.';
            return null;
        }
        var per = perPiece(size);
        var factor = 1 + reserve / 100;
        var pieces = state.mode === 'pcs'
            ? Math.ceil(amount * factor - 1e-9)
            : Math.ceil((amount * factor) / per[state.mode] - 1e-9);
        pieces = Math.max(1, Math.min(pieces, 1e6));
        return {
            size: size, pieces: pieces,
            vol: pieces * per.cube, area: pieces * per.area, linear: pieces * per.linear,
            cost: pieces * per[state.cat.unit === 'm3' ? 'cube' : state.cat.unit === 'm2' ? 'area' : state.cat.unit === 'lm' ? 'linear' : 'cube'] * rate(),
            rate: rate()
        };
    }

    function specLabel(size) {
        return state.cat.sheet ? size[0] + ' × ' + size[1] + ' × ' + size[2] + ' мм'
            : size[0] + ' × ' + size[1] + ' × ' + size[2] + ' мм';
    }

    function recalc() {
        var result = compute();
        el('pc-res-cat').textContent = state.cat.name;
        var size = currentSize();
        el('pc-res-spec').textContent = (size ? specLabel(size) : '—') + ' · ' + (currentWood() ? currentWood().name : '');
        if (!result) {
            el('pc-total').textContent = '—';
            el('pc-rate').textContent = 'Ставка: от ' + num(rate(), 0) + ' ₽/' + (UNIT[state.cat.unit] || 'шт');
            ['pc-pieces', 'pc-cubic', 'pc-area', 'pc-linear'].forEach(function (id) { el(id).textContent = '—'; });
            return;
        }
        el('pc-total').textContent = rub(result.cost);
        el('pc-rate').textContent = 'Ставка: от ' + num(result.rate, 0) + ' ₽/' + (UNIT[state.cat.unit] || 'шт') + '. Стоимость — ориентир «от».';
        el('pc-pieces').textContent = num(result.pieces, 0) + (state.cat.sheet ? ' лист.' : ' шт');
        el('pc-cubic').textContent = num(result.vol, 3) + ' м³';
        el('pc-area').textContent = num(result.area, 2) + ' м²';
        el('pc-linear').textContent = num(result.linear, 1) + ' п. м.';
    }

    function readSpec() {
        try { var list = JSON.parse(localStorage.getItem(SPEC_KEY) || '[]'); return Array.isArray(list) ? list : []; }
        catch (err) { return []; }
    }
    function writeSpec(list) { try { localStorage.setItem(SPEC_KEY, JSON.stringify(list)); } catch (err) {} }

    function renderSpec() {
        var list = readSpec();
        var body = el('pc-spec-body');
        if (!list.length) {
            body.innerHTML = '<div class="pc-empty">Пока ничего не добавлено. Рассчитайте первую позицию выше.</div>';
            el('pc-spec-total').hidden = true;
            return;
        }
        var rows = list.map(function (item, idx) {
            return '<tr><td><b>' + esc(item.name) + '</b><br><span class="pc-muted">' + esc(item.spec) + ' · ' + esc(item.wood) + '</span></td>' +
                '<td>' + num(item.pieces, 0) + ' шт</td><td>' + num(item.vol, 3) + ' м³</td><td>' + num(item.area, 2) + ' м²</td>' +
                '<td>' + num(item.linear, 1) + ' п. м.</td><td><b>' + rub(item.cost) + '</b><br>' +
                '<button type="button" class="pc-del" data-idx="' + idx + '">Удалить</button></td></tr>';
        }).join('');
        body.innerHTML = '<div class="pc-scroll"><table class="pc-tbl"><thead><tr><th>Материал</th><th>Кол-во</th><th>Объём</th><th>Площадь</th><th>Пог. м</th><th>Стоимость</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
        var sum = list.reduce(function (acc, item) { return acc + item.cost; }, 0);
        el('pc-spec-sum').textContent = rub(sum);
        el('pc-spec-total').hidden = false;
    }

    function specText() {
        var list = readSpec();
        var lines = list.map(function (item, idx) {
            return (idx + 1) + '. ' + item.name + ' ' + item.spec + ' (' + item.wood + ') — ' + item.pieces + ' шт, ' +
                num(item.vol, 3) + ' м³, ' + num(item.area, 2) + ' м² — ' + rub(item.cost);
        });
        var sum = list.reduce(function (acc, item) { return acc + item.cost; }, 0);
        lines.push('Итого: ' + rub(sum));
        return lines.join('\n');
    }

    function toast(text) {
        var box = el('toast');
        if (!box) return;
        box.textContent = text;
        box.classList.add('is-visible');
        setTimeout(function () { box.classList.remove('is-visible'); }, 2600);
    }

    el('pc-cats').addEventListener('click', function (event) {
        var card = event.target.closest('.pc-cat');
        if (card) setCategory(card.dataset.id);
    });
    el('pc-type').addEventListener('change', function () { setCategory(this.value); });
    el('pc-wood').addEventListener('change', function () { refreshPicker(1); });
    el('pc-section').addEventListener('change', function () { refreshPicker(2); });
    el('pc-length').addEventListener('change', recalc);
    el('pc-need').addEventListener('input', recalc);
    el('pc-reserve').addEventListener('input', recalc);
    el('pc-measure').addEventListener('click', function (event) {
        var btn = event.target.closest('button');
        if (btn && !btn.disabled) setMode(btn.dataset.mode);
    });

    el('pc-add').addEventListener('click', function () {
        var result = compute();
        if (!result) { toast('Сначала введите количество'); return; }
        var list = readSpec();
        list.push({
            name: state.cat.name, spec: specLabel(result.size), wood: currentWood().name,
            pieces: result.pieces, vol: result.vol, area: result.area, linear: result.linear, cost: result.cost
        });
        writeSpec(list);
        renderSpec();
        toast('Добавлено в спецификацию');
    });
    el('pc-spec-body').addEventListener('click', function (event) {
        var btn = event.target.closest('.pc-del');
        if (!btn) return;
        var list = readSpec();
        list.splice(Number(btn.dataset.idx), 1);
        writeSpec(list);
        renderSpec();
    });
    el('pc-clear').addEventListener('click', function () {
        writeSpec([]);
        renderSpec();
    });
    el('pc-csv').addEventListener('click', function () {
        var list = readSpec();
        if (!list.length) { toast('Спецификация пуста'); return; }
        var head = 'Материал;Размер;Порода;Штук;Объём м3;Площадь м2;Пог. м;Стоимость руб';
        var rows = list.map(function (item) {
            return [item.name, item.spec, item.wood, item.pieces, item.vol.toFixed(3), item.area.toFixed(2), item.linear.toFixed(1), Math.round(item.cost)].join(';');
        });
        var blob = new Blob(['\uFEFF' + head + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
        var link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'raschet-pilomaterialov.csv';
        link.click();
        URL.revokeObjectURL(link.href);
    });

    el('pc-send').addEventListener('click', function () {
        if (!readSpec().length) { toast('Сначала добавьте позиции в спецификацию'); return; }
        el('pc-lead-message').value = 'Спецификация с калькулятора:\n' + specText();
        el('pc-modal').classList.add('is-open');
    });
    document.querySelectorAll('[data-pc-close]').forEach(function (node) {
        node.addEventListener('click', function () { el('pc-modal').classList.remove('is-open'); });
    });
    el('pc-lead').addEventListener('submit', function () {
        el('pc-lead-message').value = 'Спецификация с калькулятора:\n' + specText();
    });

    fill(el('pc-type'), CATS.map(function (cat) { return [cat.id, cat.name]; }));
    renderCats();
    refreshPicker(0);
    setupModes();
    renderSpec();
})();

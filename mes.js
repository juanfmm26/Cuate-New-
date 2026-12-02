
(function () {
  const num = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
  const COGS = ['Materia prima e ingredientes', 'Bebidas', 'Empaques y desechables', 'Compras mixtas'];
  window.rnBucket = (r) => {
    if (r.tipo_movimiento !== 'Gasto pagado') return 'Préstamo';
    if (r.categoria === 'Equipos y mobiliario') return 'Inversión';
    if (COGS.includes(r.categoria)) return 'Costo de ventas';
    if (r.categoria === 'Nómina y beneficios') return 'Nómina';
    if (r.categoria === 'Alquiler') return 'Alquiler';
    return 'Otros gastos operativos';
  };
  window.rnNum = num;
  // Suma de un rubro con los ajustes indicados por Juan (agregar o reemplazar)
  window.rnSum = (gastos, ajustes, bucket, field) => {
    let t = gastos.filter((r) => window.rnBucket(r) === bucket).reduce((s, r) => s + num(r[field]), 0);
    (ajustes || []).filter((a) => a.bucket === bucket).forEach((a) => { t = a.tipo === 'reemplazar' ? num(a[field]) : t + num(a[field]); });
    return t;
  };
})();

dash.calc('nv_pyg', {
  title: 'Estado de resultados de noviembre',
  description: 'Venta real de noviembre menos los gastos operativos del archivo de gastos, más la nómina del 7 de noviembre supuesta por Juan.',
  inputs: ['gastos', 'mensual', 'ajustes'],
  fn: (gastos, mensual, ajustes) => {
    const n = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
    const nov = mensual.find((m) => m.mes === '2026-11');
    if (!nov) return [];
    const venta = n(nov.venta_real);
    const sum = (b, cats) => gastos.filter((r) => window.rnBucket(r) === b && (!cats || cats.includes(r.categoria))).reduce((s, r) => s + n(r.usd_ajustado), 0);
    const ing = sum('Costo de ventas', ['Materia prima e ingredientes', 'Compras mixtas']);
    const beb = sum('Costo de ventas', ['Bebidas']);
    const emp = sum('Costo de ventas', ['Empaques y desechables']);
    const cogs = ing + beb + emp;
    const nom = window.rnSum(gastos, ajustes, 'Nómina', 'usd_ajustado');
    const alq = window.rnSum(gastos, ajustes, 'Alquiler', 'usd_ajustado');
    const otr = sum('Otros gastos operativos');
    const res = venta - cogs - nom - alq - otr;
    const imp = window.rnSum(gastos, ajustes, 'Impuestos', 'usd_ajustado');
    const eqp = window.rnSum(gastos, [], 'Inversión', 'usd_ajustado');
    const prest = window.rnSum(gastos, [], 'Préstamo', 'usd_ajustado');
    const row = (rubro, monto, tipo) => ({ rubro, monto: Math.round(monto * 100) / 100, pct: Math.round((monto / venta) * 1000) / 10, tipo });
    return [
      row('Venta real', venta, 'total'),
      row('Costo de ventas', cogs, 'linea'),
      row('Ingredientes y compras mixtas', ing, 'sub'),
      row('Bebidas', beb, 'sub'),
      row('Empaques y desechables', emp, 'sub'),
      row('Margen bruto', venta - cogs, 'total'),
      row('Nómina y beneficios', nom, 'linea'),
      row('Alquiler', alq, 'linea'),
      row('Otros gastos operativos', otr, 'linea'),
      row('Resultado operativo', res, 'total'),
      row('Impuestos SIGAT y SENIAT (aprox.)', imp, 'linea'),
      row('Equipos (sillas, panel LED)', eqp, 'linea'),
      row('Préstamo a Ángel', prest, 'linea'),
      row('Quedó después de todos los pagos', res - imp - eqp - prest, 'total'),
    ];
  },
});

dash.calc('nv_costos_cat', {
  title: 'Gasto operativo por categoría',
  description: 'Suma de dólares ajustados por categoría, sin equipos, abono de deuda ni préstamo, más la nómina del 7 de noviembre supuesta.',
  inputs: ['gastos', 'ajustes'],
  fn: (gastos, ajustes) => {
    const n = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
    const m = new Map();
    gastos.forEach((r) => {
      const b = window.rnBucket(r);
      if (b === 'Inversión' || b === 'Pago de deuda' || b === 'Préstamo') return;
      m.set(r.categoria, (m.get(r.categoria) || 0) + n(r.usd_ajustado));
    });
    ajustes.forEach((a) => m.set(a.categoria, a.tipo === 'reemplazar' ? n(a.usd_ajustado) : (m.get(a.categoria) || 0) + n(a.usd_ajustado)));
    return [...m].map(([categoria, monto]) => ({ categoria, monto: Math.round(monto * 100) / 100 })).sort((a, b) => b.monto - a.monto);
  },
});

dash.calc('nv_fuera', {
  title: 'Salidas que no son gasto del mes',
  description: 'Compras de equipos, abono a deuda y préstamo, sacados del resultado operativo.',
  inputs: ['gastos'],
  fn: (gastos) => {
    const n = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
    const tipos = { 'Inversión': 'Inversión en equipos', 'Pago de deuda': 'Abono a deuda', 'Préstamo': 'Préstamo por cobrar' };
    return gastos.filter((r) => tipos[window.rnBucket(r)]).map((r) => ({ concepto: r.concepto, tipo: tipos[window.rnBucket(r)], monto: Math.round(n(r.usd_ajustado) * 100) / 100 }));
  },
});

dash.calc('nv_canales_nov', {
  title: 'Canales en noviembre',
  description: 'Pedidos, venta real y ticket por canal en noviembre, con su parte de la venta.',
  inputs: ['canales_mes'],
  fn: (canales) => {
    const n = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
    const rows = canales.filter((r) => r.mes === '2026-11');
    const tot = rows.reduce((s, r) => s + n(r.venta_real), 0);
    return rows.map((r) => ({ canal: r.canal, pedidos: n(r.pedidos), venta_real: n(r.venta_real), ticket_real: n(r.ticket_real), pct: Math.round((n(r.venta_real) / tot) * 1000) / 10 })).sort((a, b) => b.venta_real - a.venta_real);
  },
});

dash.calc('nv_escenarios', {
  title: 'Resultado de noviembre con otras formas de medir',
  description: 'El resultado operativo con el factor de brecha de 0,85, y con venta y gastos a tasa BCV sin descontar la brecha.',
  inputs: ['gastos', 'mensual', 'ajustes'],
  fn: (gastos, mensual, ajustes) => {
    const n = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
    const nov = mensual.find((m) => m.mes === '2026-11');
    if (!nov) return [];
    const venta = n(nov.venta_real), nominal = n(nov.venta_nominal_bcv);
    const B = ['Costo de ventas', 'Nómina', 'Alquiler', 'Otros gastos operativos'];
    const base = venta - B.reduce((s, b) => s + window.rnSum(gastos, ajustes, b, 'usd_ajustado'), 0);
    const gastoBcv = B.reduce((s, b) => s + window.rnSum(gastos, ajustes, b, 'usd_bcv'), 0);
    const nominalRes = nominal - gastoBcv;
    const row = (escenario, r, base) => ({ escenario, resultado: Math.round(r * 100) / 100, margen: Math.round((r / (base || venta)) * 1000) / 10 });
    return [
      row('Base (factor 0,85 del archivo de gastos)', base),
      row('Todo a tasa BCV, sin descontar brecha', nominalRes, nominal),
    ];
  },
});

dash.calc('nv_tipico_calc', {
  title: 'Gasto de un mes normal',
  description: 'Gastos fijos de un mes normal con los montos indicados por Juan y el resto como en noviembre, más el costo de ventas con la venta de noviembre.',
  inputs: ['tipico', 'gastos', 'mensual'],
  fn: (tipico, gastos, mensual) => {
    const n = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
    const nov = mensual.find((m) => m.mes === '2026-11');
    if (!nov) return [];
    const venta = n(nov.venta_real);
    const cogs = gastos.filter((r) => window.rnBucket(r) === 'Costo de ventas').reduce((s, r) => s + n(r.usd_ajustado), 0);
    const pc = cogs / venta;
    const fijos = tipico.reduce((s, r) => s + n(r.usd_ajustado), 0);
    const r2 = (x) => Math.round(x * 100) / 100;
    const pct = (x) => (Math.round(x * 1000) / 10).toString().replace('.', ',') + '%';
    const eq = fijos / (1 - pc);
    const rows = tipico.map((r) => ({ concepto: r.concepto, monto: r2(n(r.usd_ajustado)), nota: r.nota, tipo: 'linea' }));
    rows.push({ concepto: 'Total gastos fijos del mes', monto: r2(fijos), nota: 'No cambia con lo que se vende', tipo: 'total' });
    rows.push({ concepto: 'Costo de ventas (con la venta de noviembre)', monto: r2(cogs), nota: pct(pc) + ' de la venta: sube o baja con lo que se vende', tipo: 'linea' });
    rows.push({ concepto: 'Gasto total del mes', monto: r2(fijos + cogs), nota: 'Gastos fijos + costo de ventas', tipo: 'total' });
    rows.push({ concepto: 'Venta mínima para cubrir todo', monto: r2(eq), nota: 'Unos ' + Math.round(eq / 30) + ' dólares por día', tipo: 'total' });
    return rows;
  },
});

dash.calc('nv_kpi', {
  title: 'Indicadores de noviembre',
  description: 'Venta, resultado, márgenes, punto de equilibrio y deudas de noviembre, y pedidos frente a noviembre de 2025.',
  inputs: ['gastos', 'mensual', 'deudas', 'historico', 'ajustes'],
  fn: (gastos, mensual, deudas, historico, ajustes) => {
    const n = (v) => (v === null || v === undefined || v === '' ? 0 : +v);
    const nov = mensual.find((m) => m.mes === '2026-11');
    const oct = mensual.find((m) => m.mes === '2026-10');
    if (!nov) return [];
    const venta = n(nov.venta_real);
    const by = (b, cats) => gastos.filter((r) => window.rnBucket(r) === b && (!cats || cats.includes(r.categoria))).reduce((s, r) => s + n(r.usd_ajustado), 0);
    const cogs = by('Costo de ventas');
    const food = by('Costo de ventas', ['Materia prima e ingredientes', 'Compras mixtas']);
    const nom = window.rnSum(gastos, ajustes, 'Nómina', 'usd_ajustado'), alq = window.rnSum(gastos, ajustes, 'Alquiler', 'usd_ajustado'), otr = by('Otros gastos operativos');
    const imp = window.rnSum(gastos, ajustes, 'Impuestos', 'usd_ajustado');
    const fijos = nom + alq + otr;
    const res = venta - cogs - fijos;
    const fuera = ['Inversión', 'Préstamo'].reduce((s, b) => s + window.rnSum(gastos, [], b, 'usd_ajustado'), 0);
    const neto = res - imp - fuera;
    const eq = (fijos + imp) / (1 - cogs / venta);
    const deuda = deudas.reduce((s, r) => s + n(r.saldo_usd), 0);
    const nov25 = historico.find((h) => h.mes === '2025-11');
    const r2 = (x) => Math.round(x * 100) / 100, p1 = (x) => Math.round(x * 1000) / 10;
    return [{
      venta: r2(venta),
      cambio_venta: oct ? p1(venta / n(oct.venta_real) - 1) : null,
      resultado: r2(res),
      margen: p1(res / venta),
      neto: r2(neto),
      neto_pct: p1(neto / venta),
      cogs_pct: p1(cogs / venta),
      food_pct: p1(food / venta),
      prime_pct: p1((cogs + nom) / venta),
      equilibrio: r2(eq),
      equilibrio_dia: r2(eq / n(nov.dias)),
      venta_dia: r2(venta / n(nov.dias)),
      pedidos: n(nov.pedidos),
      ticket: r2(n(nov.ticket_real)),
      pedidos_yoy: nov25 ? p1(n(nov.pedidos) / n(nov25.pedidos) - 1) : null,
      deudas: r2(deuda),
      deuda_meses: Math.round((deuda / res) * 10) / 10,
    }];
  },
});

;

(function () {
  const loc = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3], currency: ['$', ''] });
  const usd = loc.format('$,.0f');
  const usd2 = loc.format('$,.2f');
  const pct = (v) => loc.format(',.1f')(v) + '%';
  const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + loc.format(',.1f')(Math.abs(v)) + '%';
  window.rnFmt = { usd, usd2, pct, sgn };

  const kpi = () => { const k = dash.data('nv_kpi'); return k.status === 'ok' && k.data && k.data[0] ? k.data[0] : null; };
  const txt = (name, f, cls) => dash.draw(name, (el) => {
    const k = kpi();
    el.classList.remove('rn-good', 'rn-bad');
    if (!k) { el.textContent = '—'; return; }
    el.textContent = f(k);
    if (cls) { const c = cls(k); if (c) el.classList.add(c); }
  });
  txt('nv_venta', (k) => usd(k.venta));
  txt('nv_resultado', (k) => usd(k.resultado));
  txt('nv_margen', (k) => pct(k.margen));
  txt('nv_t_venta', (k) => usd(k.venta));
  txt('nv_t_cambio', (k) => sgn(k.cambio_venta), (k) => (k.cambio_venta >= 0 ? 'rn-good' : 'rn-bad'));
  txt('nv_t_res', (k) => usd(k.resultado));
  txt('nv_t_margen', (k) => pct(k.margen));
  txt('nv_neto', (k) => usd(k.neto));
  txt('nv_t_neto', (k) => usd(k.neto));
  txt('nv_t_netopct', (k) => pct(k.neto_pct));
  txt('nv_t_cogs', (k) => pct(k.cogs_pct));
  txt('nv_t_prime', (k) => pct(k.prime_pct));
  txt('nv_t_eq', (k) => usd(k.equilibrio));
  txt('nv_t_eqdia', (k) => usd(k.equilibrio_dia));
  txt('nv_t_deuda', (k) => usd(k.deudas));
  txt('nv_t_deudameses', (k) => loc.format(',.1f')(k.deuda_meses));
  txt('nv_h_prime', (k) => pct(k.prime_pct));
  txt('nv_h_cogs', (k) => pct(k.cogs_pct));
  txt('nv_h_food', (k) => pct(k.food_pct));
  txt('nv_h_ped', (k) => loc.format(',d')(k.pedidos));
  txt('nv_h_ticket', (k) => usd2(k.ticket));
  txt('nv_h_yoy', (k) => sgn(k.pedidos_yoy), (k) => (k.pedidos_yoy >= 0 ? 'rn-good' : 'rn-bad'));
  txt('nv_h_eqdia', (k) => usd(k.equilibrio_dia));
  txt('nv_h_dia', (k) => usd(k.venta_dia));
  txt('nv_h_deuda', (k) => usd(k.deudas));

  const tbody = (name, id, key, cells, rowClass) => dash.draw(name, (el) => {
    const d = dash.data(id);
    el.replaceChildren();
    if (d.status !== 'ok') {
      if (d.status === 'error') { const tr = el.insertRow(); const td = tr.insertCell(); td.colSpan = 5; td.textContent = 'No se pudieron cargar estos datos.'; }
      return;
    }
    d.data.forEach((r) => {
      const tr = el.insertRow();
      tr.dataset.key = encodeURIComponent(r[key]);
      if (rowClass) { const c = rowClass(r); if (c) tr.className = c; }
      cells.forEach(([f, cls, extra]) => { const td = tr.insertCell(); td.textContent = f(r); if (cls) td.className = cls; if (extra) { const c = extra(r); if (c) td.classList.add(c); } });
    });
  });
  tbody('nv_pyg', 'nv_pyg', 'rubro', [[(r) => r.rubro], [(r) => usd(r.monto), 'num'], [(r) => pct(r.pct), 'num']], (r) => (r.tipo === 'total' ? 'rn-total' : r.tipo === 'sub' ? 'rn-sub' : ''));
  tbody('nv_escenarios', 'nv_escenarios', 'escenario', [[(r) => r.escenario], [(r) => usd(r.resultado), 'num'], [(r) => pct(r.margen), 'num']]);
  tbody('nv_canales', 'nv_canales_nov', 'canal', [[(r) => r.canal], [(r) => loc.format(',d')(r.pedidos), 'num'], [(r) => usd(r.venta_real), 'num'], [(r) => usd2(r.ticket_real), 'num'], [(r) => pct(r.pct), 'num']]);
  tbody('nv_deudas', 'deudas', 'acreedor', [[(r) => r.acreedor + ' · ' + r.concepto], [(r) => usd(+r.saldo_usd), 'num'], [(r) => r.nota]]);
  tbody('nv_tipico', 'nv_tipico_calc', 'concepto', [[(r) => r.concepto], [(r) => usd(r.monto), 'num'], [(r) => r.nota]], (r) => (r.tipo === 'total' ? 'rn-total' : ''));
  tbody('nv_fuera', 'nv_fuera', 'concepto', [[(r) => r.concepto], [(r) => r.tipo], [(r) => usd(r.monto), 'num']]);
})();

;

(function () {
  const F = () => window.rnFmt;
  const tipIn = (el) => { let t = el.querySelector('.rn-tip'); if (!t) { t = document.createElement('div'); t.className = 'rn-tip'; t.hidden = true; el.appendChild(t); } return t; };
  const place = (el, tip, x, y) => { const w = el.clientWidth; tip.hidden = false; const tw = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(w - tw, x - tw / 2)) + 'px'; tip.style.top = Math.max(0, y - tip.offsetHeight - 8) + 'px'; };

  // Barras horizontales: gasto por categoría
  dash.draw('nv_costos', (el) => {
    const d = dash.data('nv_costos_cat');
    el.replaceChildren();
    if (d.status !== 'ok') { if (d.status === 'error') el.textContent = 'No se pudieron cargar los gastos.'; else el.textContent = '—'; return; }
    const rows = d.data;
    const W = el.clientWidth || 400, bh = 22, gap = 6;
    const svg = d3.select(el).append('svg').attr('width', W).attr('role', 'img').attr('aria-label', 'Gasto operativo de noviembre por categoría, en dólares');
    const lbl = svg.append('g');
    let lw = 0;
    rows.forEach((r) => { const t = lbl.append('text').text(r.categoria); lw = Math.max(lw, t.node().getComputedTextLength()); });
    lbl.remove();
    lw = Math.min(lw + 10, W * 0.45);
    const vw = 62;
    const x = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.monto) || 1]).range([0, Math.max(40, W - lw - vw)]);
    const H = rows.length * (bh + gap);
    svg.attr('height', H).attr('viewBox', `0 0 ${W} ${H}`);
    const g = svg.selectAll('g.r').data(rows).join('g').attr('class', 'r').attr('transform', (r, i) => `translate(0,${i * (bh + gap)})`);
    g.append('text').attr('x', lw - 8).attr('y', bh / 2).attr('dy', '0.35em').attr('text-anchor', 'end').text((r) => r.categoria);
    g.append('rect').attr('class', 'rn-bar').attr('x', lw).attr('height', bh).attr('rx', 3).attr('width', (r) => Math.max(1, x(r.monto))).style('fill', (r, i) => (i < 1 ? dash.colors[0] : dash.colors[0])).style('opacity', (r, i) => (i === 0 ? 1 : 0.72));
    g.append('text').attr('x', (r) => lw + x(r.monto) + 6).attr('y', bh / 2).attr('dy', '0.35em').text((r) => F().usd(r.monto));
  });

  // Columnas: venta real por mes
  dash.draw('nv_ventas', (el) => {
    const d = dash.data('mensual');
    el.replaceChildren();
    if (d.status !== 'ok') { if (d.status === 'error') el.textContent = 'No se pudieron cargar las ventas.'; else el.textContent = '—'; return; }
    const rows = d.data.map((r) => ({ mes: r.mes, nombre: r.nombre, venta: +r.venta_real, pedidos: +r.pedidos, ticket: +r.ticket_real }));
    const W = el.clientWidth || 400, H = 260, m = { t: 22, r: 8, b: 24, l: 8 };
    const x = d3.scaleBand().domain(rows.map((r) => r.mes)).range([m.l, W - m.r]).padding(0.22);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.venta) * 1.12]).range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Venta real por mes de enero a noviembre de 2026');
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', H - m.b).attr('y2', H - m.b).style('stroke', 'var(--cds-chart-axis)');
    const g = svg.selectAll('g.c').data(rows).join('g').attr('class', 'c');
    g.append('rect').attr('class', 'rn-bar').attr('x', (r) => x(r.mes)).attr('width', x.bandwidth()).attr('y', (r) => y(r.venta)).attr('height', (r) => H - m.b - y(r.venta)).attr('rx', 3)
      .style('fill', dash.colors[0]).style('opacity', (r) => (r.mes === '2026-11' ? 1 : 0.55));
    g.append('text').attr('x', (r) => x(r.mes) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').text((r) => r.nombre);
    const showVals = x.bandwidth() > 34;
    if (showVals) g.append('text').attr('x', (r) => x(r.mes) + x.bandwidth() / 2).attr('y', (r) => y(r.venta) - 5).attr('text-anchor', 'middle').text((r) => d3.format('.1f')(r.venta / 1000).replace('.', ',') + 'k');
    const tip = tipIn(el);
    g.append('rect').attr('x', (r) => x(r.mes)).attr('width', x.bandwidth()).attr('y', m.t).attr('height', H - m.b - m.t).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, r) => {
        tip.replaceChildren();
        const a = document.createElement('div'); a.textContent = r.nombre + ' 2026'; a.style.fontWeight = '600';
        const b = document.createElement('div'); b.textContent = 'Venta real: ' + F().usd(r.venta);
        const c = document.createElement('div'); c.textContent = 'Pedidos: ' + r.pedidos + ' · Ticket: ' + F().usd2(r.ticket);
        tip.append(a, b, c);
        place(el, tip, x(r.mes) + x.bandwidth() / 2, y(r.venta));
      })
      .on('pointerleave', () => { tip.hidden = true; });
  });
})();

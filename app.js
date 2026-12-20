import { exportCSV } from './export.js?v=a3fbd7ec684d';
import { summarize, deteriorations } from './metrics.js?v=1b930d0df7ab';

const $ = selector => document.querySelector(selector);
const service = $('select'), from = $('#from'), to = $('#to'), slider = $('#plot input');
const buttons = document.querySelectorAll('[data-key]');
const number = n => n.toLocaleString('en-US');
const percent = n => n == null ? '—' : n.toFixed(2) + '%';
const dollars = n => n == null ? '—' : '$' + n.toLocaleString('en-US', {minimumFractionDigits:2});
const day = date => new Date(date).toLocaleDateString('en-US', {month:'short', day:'numeric', timeZone:'UTC'});
const format = {requests:number, cost:dollars, rate:percent};
const compact = n => n.toLocaleString('en-US', {notation:'compact', maximumFractionDigits:2});
let rows, services, groups, daily, key = 'rate';

// Draw independent runs so missing readings never become zeroes or a connecting line.
function series(values, x, y, floor, id, stroke) {
  let run = [];
  let svg = `<defs><linearGradient id="${id}" x2="0" y2="1">
    <stop stop-color="currentColor" stop-opacity=".24"/>
    <stop offset="1" stop-color="currentColor" stop-opacity=".015"/>
  </linearGradient></defs>`;
  values.forEach((v,i) => {
    if (v == null) return;
    run.push([x(i),y(v)]);
    if (values[i+1] != null) return;
    const path = 'M' + run.join(' L');
    svg += `<path d="${path} V${floor} H${run[0][0]} Z" fill="url(#${id})"/>
      <path d="${path}" stroke="currentColor" stroke-width="${stroke}" fill="none" stroke-linejoin="round"/>`;
    if (run.length === 1) svg += `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="currentColor"/>`;
    run = [];
  });
  return svg;
}

function draw() {
  const svg = $('#plot svg');
  const width = svg.clientWidth;
  if (!width || !daily) return;
  const step = (width - 70) / Math.max(1,daily.length-1);
  const x = i => 50 + step*(daily.length === 1 ? .5 : i);
  const values = daily.map(d => d[key]);
  const top = Math.max(...values)*1.08 || 1;
  const y = v => 174 - v/top*160;
  const marks = [];
  for (let i = 0; i <= 4; i++) {
    const pos = 14 + 40*i, value = top*(4-i)/4;
    const label = key === 'rate' ? percent(value) : (key === 'cost' ? '$' : '') + compact(value);
    marks.push(`<path d="M50 ${pos} H${width-20}" stroke="var(--line)" stroke-dasharray="4 3"/>
      <text y="${pos+4}">${label}</text>`);
  }
  marks.push(series(values,x,y,174,'area',2.6));
  const interval = Math.ceil(64 / step);
  daily.forEach((d,i) => {
    if (i === Number(slider.value)) {
      marks.push(`<path d="M${x(i)} 10V174" stroke="currentColor" stroke-dasharray="4 3"/>`);
      if (d[key] != null) marks.push(`<circle cx="${x(i)}" cy="${y(d[key])}" r="5" fill="currentColor" stroke="var(--paper)" stroke-width="2"/>`);
    }
    if (d[key] == null) {
      marks.push(`<circle cx="${x(i)}" cy="181" r="3" fill="var(--paper)" stroke="var(--amber)" stroke-width="2"/>`);
    } else if (!d.complete || (key === 'cost' && d.missingCost)) {
      marks.push(`<circle cx="${x(i)}" cy="${y(d[key])}" r="4" fill="var(--amber)"/>`);
    }
    if ((daily.length-1-i) % interval === 0) {
      marks.push(`<text x="${x(i)}" y="197" text-anchor="middle">${day(d.date)}</text>`);
    }
  });
  svg.style.color = 'var(--blue)';
  svg.innerHTML = marks.join('');
  const selected = daily[slider.value];
  const value = selected[key] == null ? 'Unavailable' : format[key](selected[key]);
  const label = day(selected.date) + '  ·  ' + value;
  $('output').textContent = label;
  slider.setAttribute('aria-valuetext',label);
}

function rank(totals) {
  const panel = $('#leaders');
  panel.replaceChildren();
  $('#ranking h2').textContent = service.value || 'Top error contributors';
  if (service.value) {
    const g = groups[0];
    const region = rows.find(r => r.service === g.name).region;
    for (const [label,value] of [
      ['Region',region],['Errors',g.days ? number(g.errors) : '—'],
      ['Peak daily p95',g.peak == null ? '—' : g.peak+' ms'],['Days recorded',g.days+' / '+daily.length]
    ]) {
      const line = document.createElement('div');
      line.className = 'detail';
      line.textContent = label;
      const b = document.createElement('b');
      b.textContent = value;
      line.append(b);
      panel.append(line);
    }
    const back = document.createElement('button');
    back.textContent = '← All services';
    back.className = 'back';
    back.onclick = () => focus('');
    panel.append(back);
    return;
  }
  const colors = ['var(--blue)','var(--teal)','var(--purple)','#ed9357','#6a91b8'];
  const sorted = [...groups].filter(g => g.days).sort((a,b) => b.errors-a.errors);
  sorted.slice(0,5).forEach((g,i) => {
    const share = totals.errors ? 100*g.errors/totals.errors : 0;
    const button = document.createElement('button');
    button.innerHTML = `<b>${number(g.errors)} <small>${share.toFixed(1)}%</small></b>
      <span class="track"><i style="width:${share}%;background:${colors[i]}"></i></span>`;
    button.prepend(g.name);
    button.onclick = () => focus(g.name);
    panel.append(button);
  });
}

function focus(name) {
  service.value = name;
  $('#search').value = '';
  key = 'rate';
  render();
  service.focus();
}

let sortField = 'rate', direction = -1;
const headings = document.querySelectorAll('th');
headings.forEach((th,i) => {
  const field = ['name','requests','errors','rate','peak','cost','days'][i];
  th.dataset.field = field;
  th.querySelector('button').onclick = () => {
    direction = sortField === field ? -direction : i === 0 ? 1 : -1;
    sortField = field;
    table();
  };
});

function table() {
  headings.forEach(th => {
    if (th.dataset.field === sortField) th.setAttribute('aria-sort', direction > 0 ? 'ascending' : 'descending');
    else th.removeAttribute('aria-sort');
  });
  groups.sort((a,b) => {
    const left = a[sortField], right = b[sortField];
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    return direction * (sortField === 'name' ? left.localeCompare(right) : left-right);
  });
  const term = $('#search').value.trim().toLowerCase();
  const matches = groups.filter(g => g.name.includes(term));
  $('#count').textContent = matches.length;
  $('tbody').replaceChildren();
  for (const g of matches) {
    const tr = $('tbody').insertRow();
    const link = document.createElement('button');
    link.textContent = g.name;
    link.onclick = () => focus(g.name);
    tr.insertCell().append(link);
    const peak = g.peak == null ? '—' : g.peak + ' ms';
    for (const value of [number(g.requests),number(g.errors),percent(g.rate),peak,dollars(g.cost),g.days+'/'+daily.length]) {
      tr.insertCell().textContent = g.days ? value : '—';
    }
    tr.lastChild.textContent = g.days+'/'+daily.length;
  }
  if (!matches.length) {
    const cell = $('tbody').insertRow().insertCell();
    cell.colSpan = 7;
    cell.textContent = 'No matching services';
  }
}

function render() {
  const invalid = !from.value || !to.value || !from.validity.valid || !to.validity.valid || from.value > to.value;
  $('#invalid').hidden = !invalid;
  $('#results').hidden = invalid;
  $('#export').disabled = invalid;
  if (invalid) return;
  const params = new URLSearchParams();
  if (service.value) params.set('service',service.value);
  if (from.value !== from.min) params.set('from',from.value);
  if (to.value !== to.max) params.set('to',to.value);
  if (key !== 'rate') params.set('metric',key);
  const hash = params.size ? '#' + params : '';
  if (location.hash !== hash) history.replaceState(null,'',location.pathname+location.search+hash);

  const names = service.value ? [service.value] : services;
  const selected = rows.filter(r => names.includes(r.service) && r.date >= from.value && r.date <= to.value);
  $('#export').disabled = !selected.length;
  $('#export').onclick = () => exportCSV(selected);
  const totals = summarize(selected);
  daily = [];
  for (let t = Date.parse(from.value); t <= Date.parse(to.value); t += 86400000) {
    const date = new Date(t).toISOString().slice(0,10);
    const entries = selected.filter(r => r.date === date);
    const stats = summarize(entries);
    if (!entries.length) stats.requests = null;
    daily.push({date, complete:entries.length === names.length, ...stats});
  }
  groups = names.map(name => {
    const entries = selected.filter(r => r.service === name);
    return {name, days:entries.length, ...summarize(entries)};
  });
  rank(totals);
  for (const preset of document.querySelectorAll('[data-days]')) {
    preset.setAttribute('aria-pressed',to.value === to.max && daily.length === Number(preset.dataset.days));
  }

  const alert = deteriorations(selected,to.value)[0];
  $('aside').classList.toggle('alert', Boolean(alert));
  $('#focus').hidden = !alert || Boolean(service.value);
  if (alert) {
    const title = document.createElement('b');
    title.textContent = alert.service + ' needs attention. ';
    $('#signal').replaceChildren(title, `Error rate rose from ${percent(alert.before)} to ${percent(alert.after)} in the last 7 days vs. the previous 7.`);
    $('#focus').onclick = () => focus(alert.service);
  } else {
    $('#signal').textContent = !selected.length ? 'No readings for this selection.' :
      daily.length < 14 ? 'Select at least 14 days to compare weekly error rates.' :
      service.value && daily.slice(-14).some(d => !d.complete) ? 'Missing readings in the last 14 days prevent a weekly comparison.' :
      'No increase of 0.5 percentage points or more among services with two complete weeks.';
  }
  for (const button of buttons) {
    const metric = button.dataset.key;
    const n = totals[metric];
    const label = !selected.length || n == null ? '—' : format[metric](n);
    button.title = label;
    const values = daily.map(d => d[metric]);
    const high = Math.max(...values), low = Math.min(...values.filter(v => v != null));
    const x = i => values.length === 1 ? 50 : i/(values.length-1)*100;
    const y = v => high === low ? 21 : 38 - (v-low)/(high-low)*34;
    button.querySelector('.spark').innerHTML = series(values,x,y,42,'spark-'+metric,2);
    button.querySelector('strong').textContent = innerWidth <= 700 && n >= 1000 ?
      (metric === 'cost' ? '$' : '') + compact(n) : label;
    button.setAttribute('aria-pressed',metric === key);
  }
  $('#heading').textContent = {requests:'Daily requests',rate:'Daily error rate',cost:'Daily known spend'}[key];
  const missing = names.length*daily.length-selected.length;
  const notes = [`${selected.length} of ${names.length*daily.length} service-days recorded`];
  if (totals.missingCost) notes.push(`${totals.missingCost} unknown cost`);
  if (missing || (key === 'cost' && totals.missingCost)) notes.push('Amber dots mark incomplete days');
  $('#coverage').textContent = notes.join('  ·  ');
  slider.max = String(daily.length-1);
  slider.value = slider.max;
  draw();
  table();
}

function reset() {
  from.value = from.min;
  to.value = to.max;
  service.value = $('#search').value = '';
  key = 'rate';
  sortField = 'rate';
  direction = -1;
  render();
}

function restore() {
  const params = new URLSearchParams(location.hash.slice(1));
  const validDate = date => /^\d{4}-\d\d-\d\d$/.test(date) && date >= from.min && date <= to.max;
  from.value = validDate(params.get('from')) ? params.get('from') : from.min;
  to.value = validDate(params.get('to')) ? params.get('to') : to.max;
  service.value = services.includes(params.get('service')) ? params.get('service') : '';
  key = Object.hasOwn(format,params.get('metric')) ? params.get('metric') : 'rate';
  $('#search').value = '';
  render();
}

async function start() {
  const response = await fetch('./api/usage.json?v=d148638747ef');
  if (!response.ok) throw Error('Usage unavailable');
  const data = await response.json();
  rows = data.rows;
  if (!rows.length) throw Error('Empty dataset');
  services = [...new Set(rows.map(r => r.service))].sort();
  for (const name of services) service.add(new Option(name,name));
  const dates = rows.map(r => r.date).sort();
  from.min = to.min = dates[0];
  from.max = to.max = dates.at(-1);
  for (const note of data.notes) {
    const li = document.createElement('li');
    li.textContent = note;
    $('ul').append(li);
  }
  $('#notes').disabled = false;
  $('#notes').onclick = () => $('dialog').showModal();
  $('#reset').onclick = reset;
  service.onchange = () => {
    $('#search').value = '';
    render();
  };
  from.onchange = to.onchange = render;
  $('#search').oninput = table;
  for (const button of buttons) button.onclick = () => {
    key = button.dataset.key;
    render();
  };
  for (const preset of document.querySelectorAll('[data-days]')) {
    preset.onclick = () => {
      to.value = to.max;
      from.value = new Date(Date.parse(to.max)-(Number(preset.dataset.days)-1)*86400000).toISOString().slice(0,10);
      render();
    };
  }
  slider.oninput = draw;
  slider.onpointermove = event => {
    const box = slider.getBoundingClientRect();
    slider.value = Math.round((event.clientX-box.left)/box.width*(daily.length-1));
    draw();
  };
  $('#dashboard').hidden = false;
  restore();
  window.addEventListener("hashchange",restore);
  window.addEventListener('resize',render);
  $('#message').hidden = true;
}

function theme(dark) {
  document.documentElement.classList.toggle('dark',dark);
  $('#theme').setAttribute('aria-pressed',dark);
}

try { theme(localStorage.getItem('relay-theme') === 'dark'); }
catch { theme(false); }
$('#theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark');
  theme(dark);
  try { localStorage.setItem('relay-theme',dark ? 'dark' : 'light'); }
  catch { /* Theme remains active for this tab if storage is blocked. */ }
};

start().catch(error => {
  console.error(error);
  $('#dashboard').hidden = true;
  $('#message').textContent = 'Could not load usage. Refresh to try again.';
});

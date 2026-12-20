import { summarize, deteriorations } from './metrics.js';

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

function draw() {
  const svg = $('#plot svg');
  const width = svg.clientWidth;
  if (!width || !daily) return;
  const step = (width - 56) / daily.length;
  const top = Math.max(...daily.map(d => d[key])) * 1.08 || 1;
  const marks = [];
  for (let i = 0; i <= 4; i++) {
    const y = 14 + 40*i, value = top*(4-i)/4;
    const label = key === 'rate' ? percent(value) : (key === 'cost' ? '$' : '') + compact(value);
    marks.push(`<path d="M48 ${y} H${width-8}" stroke="#e0e6ef" stroke-dasharray="4 3"/>
      <text y="${y+4}">${label}</text>`);
  }
  const interval = Math.ceil(65 / step);
  daily.forEach((d,i) => {
    const x = 48 + step*(i+.5);
    const h = d[key] == null ? 0 : (d[key]/top)*160;
    const w = Math.min(54,step*.68);
    const active = i === Number(slider.value);
    const color = active ? '#163cb9' : '#537ef2';
    marks.push(`<rect x="${x-w/2}" y="${174-h}" width="${w}" height="${h}" rx="3" fill="${color}"/>`);
    if (!d.complete || (key === 'cost' && d.missingCost)) {
      marks.push(`<circle cx="${x}" cy="${167-h}" r="3" fill="#b76909"/>`);
    }
    if (i % interval === 0 && x < width-18) {
      marks.push(`<text x="${x}" y="197" text-anchor="middle">${day(d.date)}</text>`);
    }
  });
  svg.innerHTML = marks.join('');
  const selected = daily[slider.value];
  const value = selected[key] == null ? 'Unavailable' : format[key](selected[key]);
  const label = day(selected.date) + '  ·  ' + value;
  $('output').textContent = label;
  slider.setAttribute('aria-valuetext',label);
}

function focus(name) {
  service.value = name;
  $('#search').value = '';
  key = 'rate';
  render();
  service.focus();
}

function table() {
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
  if (invalid) return;

  const names = service.value ? [service.value] : services;
  const selected = rows.filter(r => names.includes(r.service) && r.date >= from.value && r.date <= to.value);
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
  }).sort((a,b) => b.rate - a.rate);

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
    button.querySelector('strong').textContent = innerWidth <= 540 && n >= 1000 ?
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
  render();
}

async function start() {
  const response = await fetch('./api/usage.json');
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
  slider.oninput = draw;
  slider.onpointermove = event => {
    const box = slider.getBoundingClientRect();
    slider.value = Math.floor((event.clientX-box.left)/box.width*daily.length);
    draw();
  };
  $('#dashboard').hidden = false;
  reset();
  window.addEventListener('resize',render);
  $('#message').hidden = true;
}

start().catch(error => {
  console.error(error);
  $('#dashboard').hidden = true;
  $('#message').textContent = 'Could not load usage. Refresh to try again.';
});

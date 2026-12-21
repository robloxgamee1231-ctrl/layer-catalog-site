const MODALITIES = [
  { key: 'image', label: 'Image', cls: 'image' },
  { key: 'video', label: 'Video', cls: 'video' },
  { key: '3d', label: '3D', cls: 'three-d' },
  { key: 'audio', label: 'Audio', cls: 'audio' },
];
const MODALITY_MAP = Object.fromEntries(MODALITIES.map((m) => [m.key, m]));
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const MODEL_PAGE_SIZE = 36;
const API_PAGE_SIZE = 40;
const MCP_PAGE_SIZE = 36;
const AUTH_LABELS = { bearerAuth: 'Bearer token', oauth2: 'OAuth 2.0', serviceAccount: 'Service account' };

const STATE = {
  view: 'models',
  rawQ: '',
  q: '',
  modality: 'all',
  modelSort: 'catalog',
  modelLimit: MODEL_PAGE_SIZE,
  apiTag: 'All',
  apiMethod: 'all',
  apiLimit: API_PAGE_SIZE,
  mcpServer: 'all',
  mcpLimit: MCP_PAGE_SIZE,
};

let DATA = null;
let currentCopy = {};

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

function highlight(text, query) {
  const source = String(text ?? '');
  if (!query) return esc(source);
  const lower = source.toLowerCase();
  const needle = query.toLowerCase();
  if (!needle) return esc(source);
  let out = '';
  let pos = 0;
  while (pos < source.length) {
    const hit = lower.indexOf(needle, pos);
    if (hit === -1) {
      out += esc(source.slice(pos));
      break;
    }
    out += esc(source.slice(pos, hit)) + '<mark>' + esc(source.slice(hit, hit + needle.length)) + '</mark>';
    pos = hit + needle.length;
  }
  return out;
}

const MOD_ICONS = {
  image: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.4" stroke="currentColor" stroke-width="1.8"/><circle cx="8.6" cy="9.6" r="1.5" fill="currentColor"/><path d="m4.5 17 5.2-5 3.5 3.3 2.4-2.2 3.9 3.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="13" height="14" rx="2.3" stroke="currentColor" stroke-width="1.8"/><path d="m16 10 5-2.6v9.2L16 14" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  '3d': '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.2 20 7.6v8.8L12 20.8 4 16.4V7.6L12 3.2Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M4.4 7.8 12 12l7.6-4.2M12 12v8.4" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  audio: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 10v4M8 7.5v9M12 4.5v15M16 8.5v7M20 10v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  other: '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.6" stroke="currentColor" stroke-width="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.6" stroke="currentColor" stroke-width="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.6" stroke="currentColor" stroke-width="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.6" stroke="currentColor" stroke-width="1.8"/></svg>',
};
const EMPTY_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.8"/><path d="m20 20-4-4M8.5 11h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const COPY_ICON = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke="currentColor" stroke-width="1.8"/></svg>';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');

const dom = {};

function cacheDom() {
  Object.assign(dom, {
    loading: $('#loading-state'),
    search: $('#search'),
    searchClear: $('#search-clear'),
    tabs: $$('.tab'),
    views: { models: $('#view-models'), api: $('#view-api'), mcp: $('#view-mcp') },
    baseUrl: $('#base-url'),
    copyBase: $('#copy-base'),
    counts: $$('[data-count]'),
    stats: $$('[data-goto]'),
    modalityFilters: $('#modality-filters'),
    modelsCount: $('#models-count'),
    modelsGrid: $('#models-grid'),
    modelsMore: $('#models-more'),
    modelSort: $('#model-sort'),
    apiTags: $('#api-tags'),
    methodFilters: $('#method-filters'),
    apiCount: $('#api-count'),
    endpointsList: $('#endpoints-list'),
    apiMore: $('#api-more'),
    mcpFilters: $('#mcp-filters'),
    mcpCount: $('#mcp-count'),
    mcpGrid: $('#mcp-grid'),
    mcpMore: $('#mcp-more'),
    dialog: $('#detail-dialog'),
    dialogKicker: $('#dialog-kicker'),
    dialogTitle: $('#dialog-title'),
    dialogBody: $('#dialog-body'),
    dialogClose: $('#dialog-close'),
  });
}

async function getJson(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

function modMeta(key) {
  return MODALITY_MAP[key] || { key, label: key || 'Other', cls: 'other' };
}

function emptyState(title, text, view) {
  return `<div class="empty-state">
    <div class="empty-icon">${EMPTY_ICON}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    <button class="btn" type="button" data-clear-view="${esc(view)}">Clear search and filters</button>
  </div>`;
}

/* ---------------- Models ---------------- */

function modelMatchesQuery(m) {
  return !STATE.q || m._search.includes(STATE.q);
}

function sortModels(list) {
  const arr = list.slice();
  if (STATE.modelSort === 'name') return arr.sort((a, b) => a.name.localeCompare(b.name));
  if (STATE.modelSort === 'name-desc') return arr.sort((a, b) => b.name.localeCompare(a.name));
  if (STATE.modelSort === 'modality') {
    const order = Object.fromEntries(MODALITIES.map((m, i) => [m.key, i]));
    return arr.sort((a, b) => (order[a.modality] ?? 9) - (order[b.modality] ?? 9) || a.name.localeCompare(b.name));
  }
  return arr;
}

function renderModalityFilters(counts) {
  const items = [{ key: 'all', label: 'All', count: counts.all || 0 }].concat(
    MODALITIES.map((m) => ({ key: m.key, label: m.label, count: counts[m.key] || 0, icon: MOD_ICONS[m.key] })),
  );
  dom.modalityFilters.innerHTML = items.map((item) => {
    const active = STATE.modality === item.key;
    return `<button class="chip${active ? ' active' : ''}" type="button" data-modality="${esc(item.key)}" aria-pressed="${active}">
      ${item.icon || ''}<span>${esc(item.label)}</span><span class="chip-count${item.count === 0 ? ' zero' : ''}">${fmt(item.count)}</span>
    </button>`;
  }).join('');
}

function renderModels() {
  const queryBase = DATA.models.filter(modelMatchesQuery);
  const counts = { all: queryBase.length };
  for (const key of Object.keys(MODALITY_MAP)) counts[key] = 0;
  for (const m of queryBase) counts[m.modality] = (counts[m.modality] || 0) + 1;
  renderModalityFilters(counts);

  const filtered = STATE.modality === 'all' ? queryBase : queryBase.filter((m) => m.modality === STATE.modality);
  const sorted = sortModels(filtered);
  const total = sorted.length;
  const visible = sorted.slice(0, STATE.modelLimit);
  const q = STATE.rawQ;

  dom.modelsCount.textContent = total
    ? `Showing ${fmt(visible.length)} of ${fmt(total)} model${total === 1 ? '' : 's'}${q ? ` for “${q}”` : ''}`
    : `0 models${q ? ` for “${q}”` : ''}`;

  dom.modelsGrid.innerHTML = visible.length
    ? visible.map((m) => {
        const meta = modMeta(m.modality);
        const icon = MOD_ICONS[m.modality] || MOD_ICONS.other;
        return `<article class="model-card" tabindex="0" role="button" data-slug="${esc(m.slug)}" aria-label="Open ${esc(m.name)}">
          <div class="card-top">
            <span class="mod-icon ${esc(meta.cls)}">${icon}</span>
            <span class="modality-pill">${esc(meta.label)}</span>
          </div>
          <h3>${highlight(m.name, q)}</h3>
          <div class="slug">${highlight(m.slug, q)}</div>
          ${m.aka ? `<div class="aka"><span>Also known as</span> ${highlight(m.aka, q)}</div>` : ''}
          <p class="desc">${highlight(m.desc, q)}</p>
          <div class="card-foot">
            <span class="open-hint">Open details →</span>
            <a class="ext-link" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">Model page ↗</a>
          </div>
        </article>`;
      }).join('')
    : emptyState(
        'No models found',
        q ? `No model matches “${q}”${STATE.modality !== 'all' ? ` in ${modMeta(STATE.modality).label}` : ''}. Try a different name, slug or modality.` : 'Try another modality filter.',
        'models',
      );

  const remaining = total - visible.length;
  dom.modelsMore.hidden = remaining <= 0;
  if (remaining > 0) dom.modelsMore.textContent = `Show ${Math.min(MODEL_PAGE_SIZE, remaining)} more of ${fmt(remaining)} remaining`;
}

/* ---------------- REST API ---------------- */

function parseParam(raw) {
  const first = raw.indexOf(':');
  const second = first < 0 ? -1 : raw.indexOf(':', first + 1);
  if (first < 0) return { location: 'param', name: raw, type: 'any', required: false };
  const location = raw.slice(0, first) || 'param';
  const name = raw.slice(first + 1, second < 0 ? undefined : second) || raw;
  let type = second < 0 ? '' : raw.slice(second + 1);
  const required = type.endsWith('*');
  if (required) type = type.slice(0, -1);
  return { location, name, type: type || 'any', required };
}

function endpointMatchesQuery(ep) {
  return !STATE.q || ep._search.includes(STATE.q);
}

function renderApi() {
  const queryBase = DATA.endpoints.filter(endpointMatchesQuery);
  const tags = DATA.meta.tags ? Object.keys(DATA.meta.tags) : [];
  for (const ep of queryBase) if (!tags.includes(ep.tag)) tags.push(ep.tag);

  const tagBase = queryBase.filter((ep) => STATE.apiMethod === 'all' || ep.method === STATE.apiMethod);
  const tagCounts = { All: tagBase.length };
  for (const tag of tags) tagCounts[tag] = 0;
  for (const ep of tagBase) tagCounts[ep.tag] = (tagCounts[ep.tag] || 0) + 1;

  dom.apiTags.innerHTML = ['All'].concat(tags).map((tag) => {
    const active = STATE.apiTag === tag;
    const count = tagCounts[tag] || 0;
    const label = tag === 'All' ? 'All APIs' : tag;
    return `<button class="tag-btn${active ? ' active' : ''}${count === 0 && !active ? ' zero' : ''}" type="button" data-tag="${esc(tag)}" aria-pressed="${active}">
      <span>${esc(label)}</span><span class="count">${fmt(count)}</span>
    </button>`;
  }).join('');

  const methodBase = queryBase.filter((ep) => STATE.apiTag === 'All' || ep.tag === STATE.apiTag);
  const methodCounts = { all: methodBase.length };
  for (const method of METHODS) methodCounts[method] = 0;
  for (const ep of methodBase) methodCounts[ep.method] = (methodCounts[ep.method] || 0) + 1;

  dom.methodFilters.innerHTML = [{ key: 'all', label: 'ALL' }].concat(METHODS.map((m) => ({ key: m, label: m }))).map((item) => {
    const active = STATE.apiMethod === item.key;
    const count = methodCounts[item.key] || 0;
    const cls = item.key === 'all' ? 'all' : item.key.toLowerCase();
    return `<button class="chip method-chip ${esc(cls)}${active ? ' active' : ''}" type="button" data-method="${esc(item.key)}" aria-pressed="${active}">
      <span>${esc(item.label)}</span><span class="chip-count${count === 0 ? ' zero' : ''}">${fmt(count)}</span>
    </button>`;
  }).join('');

  const filtered = methodBase.filter((ep) => STATE.apiMethod === 'all' || ep.method === STATE.apiMethod);
  const total = filtered.length;
  const visible = filtered.slice(0, STATE.apiLimit);
  const q = STATE.rawQ;

  dom.apiCount.textContent = total
    ? `Showing ${fmt(visible.length)} of ${fmt(total)} call${total === 1 ? '' : 's'}${q ? ` for “${q}”` : ''}`
    : `0 API calls${q ? ` for “${q}”` : ''}`;

  dom.endpointsList.innerHTML = visible.length
    ? visible.map((ep) => `<button class="endpoint-row" type="button" data-idx="${ep._idx}" aria-label="${esc(ep.method)} ${esc(ep.path)} — ${esc(ep.summary || ep.operationId)}">
        <span class="method ${ep.method.toLowerCase()}">${esc(ep.method)}</span>
        <span class="ep-main">
          <span class="ep-path">${highlight(ep.path, q)}</span>
          <span class="ep-summary">${highlight(ep.summary || ep.description || ep.operationId, q)}</span>
        </span>
        <span class="ep-meta">
          <span class="tag-chip">${esc(ep.tag)}</span>
          <span class="ep-opid">${esc(ep.operationId)}</span>
        </span>
        <span class="row-chevron" aria-hidden="true">›</span>
      </button>`).join('')
    : emptyState(
        'No API calls found',
        q ? `No endpoint matches “${q}”${STATE.apiTag !== 'All' ? ` in ${STATE.apiTag}` : ''}${STATE.apiMethod !== 'all' ? ` with ${STATE.apiMethod}` : ''}. Try another path, operation or filter.` : 'Try another tag or HTTP method.',
        'api',
      );

  const remaining = total - visible.length;
  dom.apiMore.hidden = remaining <= 0;
  if (remaining > 0) dom.apiMore.textContent = `Show ${Math.min(API_PAGE_SIZE, remaining)} more of ${fmt(remaining)} remaining`;
}

/* ---------------- MCP tools ---------------- */

function mcpMatchesQuery(tool) {
  return !STATE.q || tool._search.includes(STATE.q);
}

function renderMcp() {
  const queryBase = DATA.mcp.filter(mcpMatchesQuery);
  const servers = DATA.meta.mcpServers ? Object.keys(DATA.meta.mcpServers) : ['creative', 'management'];
  for (const t of queryBase) if (!servers.includes(t.server)) servers.push(t.server);
  const counts = { all: queryBase.length };
  for (const s of servers) counts[s] = 0;
  for (const t of queryBase) counts[t.server] = (counts[t.server] || 0) + 1;

  dom.mcpFilters.innerHTML = [{ key: 'all', label: 'All servers' }].concat(servers.map((s) => ({ key: s, label: s[0].toUpperCase() + s.slice(1) }))).map((item) => {
    const active = STATE.mcpServer === item.key;
    const count = counts[item.key] || 0;
    return `<button class="chip${active ? ' active' : ''}" type="button" data-server="${esc(item.key)}" aria-pressed="${active}">
      <span>${esc(item.label)}</span><span class="chip-count${count === 0 ? ' zero' : ''}">${fmt(count)}</span>
    </button>`;
  }).join('');

  const filtered = STATE.mcpServer === 'all' ? queryBase : queryBase.filter((t) => t.server === STATE.mcpServer);
  const total = filtered.length;
  const visible = filtered.slice(0, STATE.mcpLimit);
  const q = STATE.rawQ;

  dom.mcpCount.textContent = total
    ? `Showing ${fmt(visible.length)} of ${fmt(total)} tool${total === 1 ? '' : 's'}${q ? ` for “${q}”` : ''}`
    : `0 MCP tools${q ? ` for “${q}”` : ''}`;

  dom.mcpGrid.innerHTML = visible.length
    ? visible.map((tool) => `<button class="mcp-card" type="button" data-idx="${tool._idx}" aria-label="Open MCP tool ${esc(tool.name)}">
        <span class="mcp-top">
          <span class="mcp-name">${highlight(tool.name, q)}</span>
          <span class="mcp-server ${esc(tool.server)}">${esc(tool.server)}</span>
        </span>
        <span class="mcp-desc">${highlight(tool.description || 'No description saved.', q)}</span>
        <span class="mcp-foot"><span>Open tool →</span><span>${esc(tool.server)} server</span></span>
      </button>`).join('')
    : emptyState(
        'No MCP tools found',
        q ? `No MCP tool matches “${q}”${STATE.mcpServer !== 'all' ? ` in the ${STATE.mcpServer} server` : ''}. Try another name or description.` : 'Try another server filter.',
        'mcp',
      );

  const remaining = total - visible.length;
  dom.mcpMore.hidden = remaining <= 0;
  if (remaining > 0) dom.mcpMore.textContent = `Show ${Math.min(MCP_PAGE_SIZE, remaining)} more of ${fmt(remaining)} remaining`;
}

/* ---------------- View switching + search ---------------- */

const PLACEHOLDERS = {
  models: () => `Search ${fmt(DATA.meta.counts.models)} models by name, slug or description…`,
  api: () => `Search ${fmt(DATA.meta.counts.endpoints)} API calls by path, summary, tag or operation…`,
  mcp: () => `Search ${fmt(DATA.meta.counts.mcpTools)} MCP tools…`,
};

function updateTabs() {
  for (const btn of dom.tabs) {
    const active = btn.dataset.view === STATE.view;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  }
  for (const [key, view] of Object.entries(dom.views)) view.hidden = key !== STATE.view;
  if (DATA) dom.search.placeholder = PLACEHOLDERS[STATE.view]();
}

function renderActive() {
  if (!DATA) return;
  if (STATE.view === 'models') renderModels();
  else if (STATE.view === 'api') renderApi();
  else renderMcp();
}

function switchView(view, { scroll = false, updateHash = true } = {}) {
  if (!dom.views[view]) return;
  if (dom.dialog.open) dom.dialog.close();
  STATE.view = view;
  updateTabs();
  renderActive();
  if (updateHash) history.replaceState(null, '', '#' + view);
  if (scroll) {
    requestAnimationFrame(() => dom.views[view].scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
}

function syncSearchClear() {
  dom.searchClear.hidden = dom.search.value.length === 0;
}

function onSearchInput() {
  STATE.rawQ = dom.search.value.trim();
  STATE.q = STATE.rawQ.toLowerCase();
  STATE.modelLimit = MODEL_PAGE_SIZE;
  STATE.apiLimit = API_PAGE_SIZE;
  STATE.mcpLimit = MCP_PAGE_SIZE;
  syncSearchClear();
  renderActive();
}

function clearSearchFocus() {
  dom.search.value = '';
  onSearchInput();
  dom.search.focus();
}

function clearActiveView() {
  dom.search.value = '';
  STATE.rawQ = '';
  STATE.q = '';
  if (STATE.view === 'models') STATE.modality = 'all';
  if (STATE.view === 'api') {
    STATE.apiTag = 'All';
    STATE.apiMethod = 'all';
  }
  if (STATE.view === 'mcp') STATE.mcpServer = 'all';
  STATE.modelLimit = MODEL_PAGE_SIZE;
  STATE.apiLimit = API_PAGE_SIZE;
  STATE.mcpLimit = MCP_PAGE_SIZE;
  syncSearchClear();
  renderActive();
}

/* ---------------- Detail drawer ---------------- */

function showDialog(kindLabel, html) {
  dom.dialogKicker.textContent = kindLabel;
  dom.dialogBody.innerHTML = html;
  dom.dialogBody.scrollTop = 0;
  document.documentElement.style.overflow = 'hidden';
  if (!dom.dialog.open) dom.dialog.showModal();
  dom.dialogClose.focus();
}

function copyButton(copyKey, label = 'Copy', icon = true) {
  return `<button class="btn" type="button" data-copy="${esc(copyKey)}">${icon ? COPY_ICON : ''}${esc(label)}</button>`;
}

function curlFor(ep) {
  const base = DATA.meta.baseUrl || 'https://api.app.layer.ai/api';
  const parts = [
    `curl -X ${ep.method} '${base}${ep.path}'`,
    `  -H 'Authorization: Bearer $LAYER_API_TOKEN'`,
  ];
  if (ep.body) parts.push(`  -H 'Content-Type: ${ep.body_content_type || 'application/json'}'`);
  if (ep.body) parts.push(`  -d '{}'`);
  return parts.join(' \\\n');
}

function securityLabels(security) {
  const labels = [];
  for (const item of security || []) {
    if (!item || typeof item !== 'object') continue;
    for (const [name, scopes] of Object.entries(item)) {
      const base = AUTH_LABELS[name] || name;
      if (Array.isArray(scopes) && scopes.length) {
        for (const scope of scopes) labels.push(`${base} · ${scope}`);
      } else {
        labels.push(base);
      }
    }
  }
  return [...new Set(labels)];
}

function openModel(model, { updateHash = true } = {}) {
  const meta = modMeta(model.modality);
  const icon = MOD_ICONS[model.modality] || MOD_ICONS.other;
  currentCopy = { slug: model.slug, url: model.url };
  const html = `
    <div class="detail-badges">
      <span class="mod-icon ${esc(meta.cls)}">${icon}</span>
      <span class="modality-pill">${esc(meta.label)}</span>
    </div>
    <h2 class="detail-title" id="dialog-title">${esc(model.name)}</h2>
    ${model.aka ? `<p class="detail-sub">Also known as ${esc(model.aka)}</p>` : ''}
    <p class="detail-sub">${esc(model.desc || 'No description saved for this model.')}</p>
    <div class="code-row"><code>${esc(model.slug)}</code><button class="icon-btn" type="button" data-copy="slug" aria-label="Copy model slug" title="Copy model slug">${COPY_ICON}</button></div>
    <div class="detail-actions">
      <a class="btn btn-primary" href="${esc(model.url)}" target="_blank" rel="noopener noreferrer">Open model page ↗</a>
      ${copyButton('url', 'Copy model URL')}
      ${copyButton('slug', 'Copy slug', false)}
    </div>
    <div class="detail-section">
      <h3 class="detail-h3">Details</h3>
      <div class="info-grid">
        <div class="info-card"><span class="label">Modality</span><span class="value">${esc(meta.label)}</span></div>
        <div class="info-card"><span class="label">Slug</span><span class="value">${esc(model.slug)}</span></div>
        <div class="info-card"><span class="label">Also known as</span><span class="value">${esc(model.aka || '—')}</span></div>
        <div class="info-card"><span class="label">Catalog source</span><span class="value">layer.ai/models</span></div>
      </div>
    </div>
    <p class="dialog-note">Model pages open on layer.ai in a new tab.</p>`;
  showDialog(`Model · ${meta.label}`, html);
  if (updateHash) history.replaceState(null, '', `#models/${encodeURIComponent(model.slug)}`);
}

function openApiCall(ep, { updateHash = true } = {}) {
  const pathUrl = `${DATA.meta.baseUrl || 'https://api.app.layer.ai/api'}${ep.path}`;
  const curl = curlFor(ep);
  currentCopy = { path: ep.path, url: pathUrl, curl };

  const params = (ep.params || []).map(parseParam);
  const paramsHtml = params.length
    ? `<div class="detail-panel" style="padding:8px 12px 6px;overflow-x:auto;">
        <table class="param-table">
          <thead><tr><th>In</th><th>Name</th><th>Type</th><th>Required</th></tr></thead>
          <tbody>${params.map((p) => `<tr>
            <td><code>${esc(p.location)}</code></td>
            <td><code>${esc(p.name)}</code></td>
            <td><code>${esc(p.type)}</code></td>
            <td><span class="req-badge ${p.required ? 'required' : 'optional'}">${p.required ? 'Required' : 'Optional'}</span></td>
          </tr>`).join('')}</tbody>
        </table>
      </div>`
    : '<div class="detail-panel"><p>No parameters.</p></div>';

  let bodyHtml = '';
  if (ep.body) {
    const fields = ep.bodyFields || [];
    bodyHtml = `<div class="detail-section">
      <h3 class="detail-h3">Request body</h3>
      <div class="detail-panel schema-block">
        <div class="schema-name-row"><code>${esc(ep.body)}</code><span>${esc(ep.body_content_type || 'application/json')}</span></div>
        ${fields.length
          ? fields.map((f) => `<div class="field-row">
              <div class="field-head">
                <span class="field-name">${esc(f.name)}</span>
                <span class="field-type">${esc(f.type || 'any')}</span>
                <span class="req-badge ${f.required ? 'required' : 'optional'}">${f.required ? 'Required' : 'Optional'}</span>
              </div>
              ${f.description ? `<p class="field-desc">${esc(f.description)}</p>` : ''}
            </div>`).join('')
          : '<p style="margin:0;color:var(--muted);font-size:12.5px;">No top-level field details are available in the saved schema.</p>'}
      </div>
    </div>`;
  }

  const responses = ep.responses || {};
  const responseGroups = ['2xx', '4xx', '5xx'].filter((g) => Array.isArray(responses[g]) && responses[g].length);
  const responsesHtml = responseGroups.length
    ? `<div class="detail-section">
        <h3 class="detail-h3">Responses</h3>
        <div class="detail-panel response-groups">
          ${responseGroups.map((g) => `<div class="response-group">
            <span class="group-label">${esc(g)}</span>
            ${responses[g].map((r) => `<span class="resp-chip${g === '2xx' ? ' ok' : g === '4xx' ? ' warn' : ''}">${esc(r)}</span>`).join('')}
          </div>`).join('')}
        </div>
      </div>`
    : '';

  const security = securityLabels(ep.security);
  const securityHtml = security.length
    ? `<div class="detail-section">
        <h3 class="detail-h3">Authentication</h3>
        <div class="security-list">${security.map((s) => `<span class="security-item">${esc(s)}</span>`).join('')}</div>
      </div>`
    : '';

  const html = `
    ${ep.deprecated ? '<div class="notice">This operation is marked deprecated in the API schema.</div>' : ''}
    <div class="detail-badges">
      <span class="method ${ep.method.toLowerCase()}">${esc(ep.method)}</span>
      <span class="tag-chip">${esc(ep.tag)}</span>
      <span class="detail-code">${esc(ep.operationId)}</span>
    </div>
    <h2 class="detail-title" id="dialog-title">${esc(ep.summary || ep.operationId)}</h2>
    ${ep.description ? `<p class="detail-sub">${esc(ep.description)}</p>` : ''}
    <div class="code-row"><code>${esc(ep.path)}</code><button class="icon-btn" type="button" data-copy="path" aria-label="Copy API path" title="Copy API path">${COPY_ICON}</button></div>
    <div class="detail-actions">
      ${copyButton('url', 'Copy full URL')}
      ${copyButton('curl', 'Copy cURL')}
    </div>
    <div class="detail-section">
      <h3 class="detail-h3">Overview</h3>
      <div class="info-grid">
        <div class="info-card"><span class="label">Method</span><span class="value">${esc(ep.method)}</span></div>
        <div class="info-card"><span class="label">Operation ID</span><span class="value">${esc(ep.operationId)}</span></div>
        <div class="info-card"><span class="label">Tag</span><span class="value">${esc(ep.tag)}</span></div>
        <div class="info-card"><span class="label">Base URL</span><span class="value">${esc(DATA.meta.baseUrl)}</span></div>
      </div>
    </div>
    <div class="detail-section">
      <h3 class="detail-h3">Parameters</h3>
      ${paramsHtml}
    </div>
    ${bodyHtml}
    ${responsesHtml}
    ${securityHtml}
    <div class="detail-section">
      <h3 class="detail-h3">cURL example</h3>
      <div class="curl-block">
        <div class="curl-head"><span>Shell</span><button class="icon-btn" type="button" data-copy="curl" aria-label="Copy cURL command" title="Copy cURL command">${COPY_ICON}</button></div>
        <pre><code>${esc(curl)}</code></pre>
      </div>
      <p class="dialog-note">Replace <code>$LAYER_API_TOKEN</code> with your Layer token. Request bodies shown with <code>{}</code> need values from the field list above.</p>
    </div>`;
  showDialog(`REST API · ${ep.tag}`, html);
  if (updateHash) history.replaceState(null, '', `#api/${encodeURIComponent(ep.operationId)}`);
}

function openMcpTool(tool, { updateHash = true } = {}) {
  currentCopy = { name: tool.name };
  const schemaJson = tool.input_schema ? JSON.stringify(tool.input_schema, null, 2) : null;
  const html = `
    <div class="detail-badges">
      <span class="mcp-server ${esc(tool.server)}">${esc(tool.server)} server</span>
    </div>
    <h2 class="detail-title" id="dialog-title">${esc(tool.name)}</h2>
    <p class="detail-sub">${esc(tool.description || 'No description saved for this tool.')}</p>
    <div class="code-row"><code>${esc(tool.name)}</code><button class="icon-btn" type="button" data-copy="name" aria-label="Copy tool name" title="Copy tool name">${COPY_ICON}</button></div>
    <div class="detail-actions">${copyButton('name', 'Copy tool name', false)}</div>
    <div class="detail-section">
      <h3 class="detail-h3">Server</h3>
      <div class="info-grid">
        <div class="info-card"><span class="label">MCP server</span><span class="value">${esc(tool.server)}</span></div>
        <div class="info-card"><span class="label">Endpoint</span><span class="value">${esc(tool.server === 'creative' ? 'mcp.app.layer.ai/mcp' : 'mcp.app.layer.ai/mcp-management')}</span></div>
      </div>
    </div>
    <div class="detail-section">
      <h3 class="detail-h3">Input schema</h3>
      ${schemaJson
        ? `<pre class="schema-json">${esc(schemaJson)}</pre>`
        : '<div class="detail-panel"><p>The saved MCP manifest does not include an input schema for this tool.</p></div>'}
    </div>
    <p class="dialog-note">MCP tools are served by Layer's hosted MCP endpoints and require authentication with a Layer token.</p>`;
  showDialog(`MCP tool · ${tool.server}`, html);
  if (updateHash) history.replaceState(null, '', `#mcp/${encodeURIComponent(tool.name)}`);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* use fallback */ }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '-1000px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

async function handleCopyButton(btn, text) {
  if (typeof text !== 'string') return;
  const ok = await copyText(text);
  const original = btn.dataset.label || btn.textContent.trim();
  btn.dataset.label = original;
  if (btn.classList.contains('icon-btn')) {
    btn.classList.add('copied');
    setTimeout(() => btn.classList.remove('copied'), 1400);
  } else {
    btn.textContent = ok ? 'Copied!' : 'Copy failed';
    setTimeout(() => { btn.textContent = original; }, 1400);
  }
}

/* ---------------- Hash routing ---------------- */

function applyHash() {
  if (!DATA) return;
  const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (!raw) return;
  const slash = raw.indexOf('/');
  const view = slash === -1 ? raw : raw.slice(0, slash);
  const key = slash === -1 ? '' : raw.slice(slash + 1);
  if (!dom.views[view]) return;
  if (STATE.view !== view) {
    STATE.view = view;
    updateTabs();
    renderActive();
  }
  if (!key) return;
  if (view === 'models') {
    const item = DATA.models.find((m) => m.slug === key);
    if (item) openModel(item, { updateHash: false });
  } else if (view === 'api') {
    const item = DATA.endpoints.find((e) => e.operationId === key);
    if (item) openApiCall(item, { updateHash: false });
  } else if (view === 'mcp') {
    const item = DATA.mcp.find((t) => t.name === key);
    if (item) openMcpTool(item, { updateHash: false });
  }
}

/* ---------------- Event wiring ---------------- */

function bindEvents() {
  for (const btn of dom.tabs) {
    btn.addEventListener('click', () => switchView(btn.dataset.view, { scroll: true }));
  }
  for (const btn of dom.stats) {
    btn.addEventListener('click', () => switchView(btn.dataset.goto, { scroll: true }));
  }
  dom.copyBase.addEventListener('click', () => handleCopyButton(dom.copyBase, DATA.meta.baseUrl));

  dom.search.addEventListener('input', onSearchInput);
  dom.searchClear.addEventListener('click', clearSearchFocus);
  dom.modelSort.addEventListener('change', () => {
    STATE.modelSort = dom.modelSort.value;
    STATE.modelLimit = MODEL_PAGE_SIZE;
    renderModels();
  });

  dom.modelsMore.addEventListener('click', () => { STATE.modelLimit += MODEL_PAGE_SIZE; renderModels(); });
  dom.apiMore.addEventListener('click', () => { STATE.apiLimit += API_PAGE_SIZE; renderApi(); });
  dom.mcpMore.addEventListener('click', () => { STATE.mcpLimit += MCP_PAGE_SIZE; renderMcp(); });

  dom.modalityFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-modality]');
    if (!btn) return;
    STATE.modality = btn.dataset.modality;
    STATE.modelLimit = MODEL_PAGE_SIZE;
    renderModels();
  });

  const activateModel = (card) => {
    const item = DATA.models.find((m) => m.slug === card.dataset.slug);
    if (item) openModel(item);
  };
  dom.modelsGrid.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const card = e.target.closest('.model-card');
    if (card) activateModel(card);
  });
  dom.modelsGrid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('.model-card');
    if (!card || e.target.closest('a')) return;
    e.preventDefault();
    activateModel(card);
  });

  dom.apiTags.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tag]');
    if (!btn) return;
    STATE.apiTag = btn.dataset.tag;
    STATE.apiLimit = API_PAGE_SIZE;
    renderApi();
  });
  dom.methodFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-method]');
    if (!btn) return;
    STATE.apiMethod = btn.dataset.method;
    STATE.apiLimit = API_PAGE_SIZE;
    renderApi();
  });
  dom.endpointsList.addEventListener('click', (e) => {
    const row = e.target.closest('.endpoint-row');
    if (!row) return;
    const item = DATA.endpoints[Number(row.dataset.idx)];
    if (item) openApiCall(item);
  });

  dom.mcpFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-server]');
    if (!btn) return;
    STATE.mcpServer = btn.dataset.server;
    STATE.mcpLimit = MCP_PAGE_SIZE;
    renderMcp();
  });
  dom.mcpGrid.addEventListener('click', (e) => {
    const card = e.target.closest('.mcp-card');
    if (!card) return;
    const item = DATA.mcp[Number(card.dataset.idx)];
    if (item) openMcpTool(item);
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-clear-view]');
    if (btn) clearActiveView();
  });

  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (e.key === '/' && !typing && !dom.dialog.open) {
      e.preventDefault();
      dom.search.focus();
      dom.search.select();
    }
    if (e.key === 'Escape' && document.activeElement === dom.search && dom.search.value) {
      e.preventDefault();
      clearSearchFocus();
    }
  });

  dom.dialogClose.addEventListener('click', () => dom.dialog.close());
  dom.dialog.addEventListener('click', (e) => {
    if (e.target === dom.dialog) dom.dialog.close();
  });
  dom.dialog.addEventListener('close', () => {
    document.documentElement.style.overflow = '';
    dom.dialogBody.innerHTML = '';
    currentCopy = {};
    if (location.hash.includes('/')) history.replaceState(null, '', '#' + STATE.view);
  });
  dom.dialog.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn || !dom.dialog.contains(btn)) return;
    handleCopyButton(btn, currentCopy[btn.dataset.copy]);
  });

  window.addEventListener('hashchange', applyHash);
}

/* ---------------- Boot ---------------- */

async function init() {
  cacheDom();
  try {
    const [models, endpoints, mcp, meta] = await Promise.all([
      getJson('./data/models.json'),
      getJson('./data/endpoints.json'),
      getJson('./data/mcp-tools.json'),
      getJson('./data/meta.json'),
    ]);

    const modalityCounts = {};
    for (const m of models) {
      m.modality = String(m.modality || 'other').toLowerCase();
      m._search = [m.name, m.slug, m.aka, m.desc, m.modality].join(' ').toLowerCase();
      modalityCounts[m.modality] = (modalityCounts[m.modality] || 0) + 1;
    }
    endpoints.forEach((ep, idx) => {
      ep._idx = idx;
      ep.tag = ep.tag || 'General';
      ep._search = [ep.method, ep.path, ep.tag, ep.operationId, ep.summary, ep.description, ep.body, ...(ep.params || [])].join(' ').toLowerCase();
    });
    mcp.forEach((tool, idx) => {
      tool._idx = idx;
      tool._search = [tool.name, tool.description, tool.server].join(' ').toLowerCase();
    });
    meta.modalities = modalityCounts;

    DATA = { models, endpoints, mcp, meta };
    const counts = { models: models.length, endpoints: endpoints.length, mcpTools: mcp.length };
    for (const el of dom.counts) {
      const key = el.dataset.count;
      if (key in counts) el.textContent = fmt(counts[key]);
    }
    dom.baseUrl.textContent = meta.baseUrl;
    bindEvents();

    const initialView = (location.hash.replace(/^#/, '').split('/')[0]) || 'models';
    STATE.view = dom.views[initialView] ? initialView : 'models';
    updateTabs();
    renderActive();
    applyHash();
    dom.loading.classList.add('done');
  } catch (err) {
    console.error(err);
    if (dom.loading) dom.loading.textContent = 'Could not load catalog data. Run npm run build and reload.';
  }
}

init();

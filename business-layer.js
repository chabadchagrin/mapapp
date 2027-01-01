/**
 * Modular Business & Office Mivtzoim Layer for Canvassing Maps.
 *
 * Self-contained add-on: injects a clean `Homes | Businesses | Both` toggle,
 * business filter pills, commercial building markers, and a multi-suite DAAS
 * bottom sheet with separate Property Owner (landlord) vs. Tenant/Operator display.
 *
 * Gracefully no-ops if `parcel-data/businesses.json` (or `.enc`) is not present.
 */
(() => {
  const BIZ_CHECKS_KEY = 'mapapp-biz-checks-v1';
  let bizChecks = {};
  try { bizChecks = JSON.parse(localStorage.getItem(BIZ_CHECKS_KEY) || '{}') || {}; } catch (_) { bizChecks = {}; }

  const saveBizChecks = () => {
    try { localStorage.setItem(BIZ_CHECKS_KEY, JSON.stringify(bizChecks)); } catch (_) {}
  };

  const esc = s => String(s || '').replace(/[&<>'"]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[c]));

  function injectStyles() {
    if (document.getElementById('biz-layer-styles')) return;
    const style = document.createElement('style');
    style.id = 'biz-layer-styles';
    style.textContent = `
      .mode-bar {
        display: inline-flex; align-self: flex-start; gap: 2px; padding: 3px;
        border-radius: 999px; background: rgba(255,255,255,.97);
        border: 1px solid var(--line-strong); box-shadow: 0 1px 4px rgba(40,30,20,.10);
        pointer-events: auto;
      }
      .mode-btn {
        border: 0; background: transparent; color: var(--ink2);
        font-size: 12px; font-weight: 700; padding: 5px 12px; border-radius: 999px;
        cursor: pointer; transition: background .15s, color .15s; white-space: nowrap;
      }
      .mode-btn.active { background: var(--primary); color: #fff; }
      .mode-btn .m-cnt {
        font-weight: 600; opacity: .78; margin-left: 4px; font-size: 11px;
      }
      .biz-landlord {
        margin: 0 0 10px; padding: 8px 10px; border-radius: 10px;
        background: var(--field); border: 1px solid var(--line);
        font-size: 12px; color: var(--ink2); line-height: 1.4;
      }
      .biz-landlord strong { color: var(--ink); font-weight: 600; }
      .biz-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
      .biz-card {
        padding: 10px 11px; border-radius: 12px; background: #fff;
        border: 1px solid var(--line-strong); box-shadow: 0 1px 2px rgba(40,30,20,.04);
      }
      .biz-card.tier-strong { border-left: 4px solid #059669; }
      .biz-card.tier-borderline { border-left: 4px solid #D97706; }
      .biz-card.is-done { opacity: .65; background: #FAF8F4; }
      .biz-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .biz-title { font-weight: 700; font-size: 14px; color: var(--ink); line-height: 1.25; }
      .biz-sub { font-size: 12px; color: var(--ink2); margin-top: 2px; line-height: 1.35; }
      .biz-badge {
        flex: none; font-size: 10px; font-weight: 700; padding: 3px 7px;
        border-radius: 999px; white-space: nowrap;
      }
      .biz-badge.strong { background: #ECFDF5; color: #065F46; }
      .biz-badge.borderline { background: #FFFBEB; color: #92400E; }
      .biz-meta-row {
        display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
        margin-top: 6px; font-size: 11px; color: var(--ink3);
      }
      .biz-chip {
        display: inline-flex; align-items: center; gap: 3px;
        padding: 2px 7px; border-radius: 999px; background: var(--field);
        color: var(--ink2); text-decoration: none; font-weight: 600;
      }
      .biz-chip.link { color: var(--primary); border: 1px solid var(--line-strong); background: #fff; }
      .biz-checks {
        display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px;
        padding-top: 8px; border-top: 1px dashed var(--line);
      }
      .biz-chk {
        display: inline-flex; align-items: center; gap: 5px;
        padding: 4px 8px; border-radius: 8px; font-size: 11px; font-weight: 600;
        background: var(--field); color: var(--ink2); border: 1px solid var(--line);
        cursor: pointer; user-select: none;
      }
      .biz-chk.on { background: #ECFDF5; color: #065F46; border-color: #6EE7B7; }
      .biz-chk input { margin: 0; accent-color: #059669; }
      .biz-filter-in {
        width: 100%; padding: 7px 10px; margin: 0 0 10px;
        border: 1px solid var(--line-strong); border-radius: 9px;
        font-size: 13px; background: var(--field); color: var(--ink);
      }
    `;
    document.head.appendChild(style);
  }

  function makePinIcon(count, color, selected) {
    const label = count > 99 ? '99+' : String(count);
    const w = label.length >= 3 ? 34 : (label.length === 2 ? 28 : 24);
    const h = 24;
    const stroke = selected ? '#0F1E33' : '#FFFFFF';
    const sw = selected ? 2.5 : 1.8;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 4}" height="${h + 4}" viewBox="0 0 ${w + 4} ${h + 4}">
      <rect x="2" y="2" width="${w}" height="${h}" rx="12" fill="${color}" stroke="${stroke}" stroke-width="${sw}"/>
      <text x="${(w + 4) / 2}" y="${(h + 4) / 2 + 4}" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="700" fill="#FFFFFF">${label}</text>
    </svg>`;
    return {
      url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
      scaledSize: new google.maps.Size(w + 4, h + 4),
      anchor: new google.maps.Point((w + 4) / 2, (h + 4) / 2),
    };
  }

  async function fetchBusinesses() {
    if (typeof window.__mapFetchParcelJson !== 'function') return null;
    try {
      return await window.__mapFetchParcelJson('parcel-data/businesses.enc', { cache: 'no-cache' });
    } catch (_) {
      try {
        return await window.__mapFetchParcelJson('parcel-data/businesses.json', { cache: 'no-cache' });
      } catch (_) {
        return null;
      }
    }
  }

  window.addEventListener('mapapp:ready', async (ev) => {
    const { map, closeSheet } = ev.detail || {};
    if (!map) return;

    const data = await fetchBusinesses();
    if (!data || !Array.isArray(data.buildings) || !data.buildings.length) return;

    injectStyles();

    const buildings = data.buildings;
    let mode = 'homes'; // 'homes' | 'businesses' | 'both'
    let bizFilter = 'all'; // 'all' | 'leads' | 'medical' | 'dental' | 'therapy'
    let bizHideDone = false;
    let selectedBuilding = null;
    const markers = new Map();

    const topChrome = document.querySelector('.top-chrome');
    const homeFilterStrip = document.getElementById('filter-strip');
    const sheetWrap = document.getElementById('sheet-wrap');
    const sheetEl = document.getElementById('sheet');

    // 1. Insert 3-way Mode Bar (Homes | Businesses | Both)
    const modeBar = document.createElement('div');
    modeBar.className = 'mode-bar';
    modeBar.setAttribute('role', 'tablist');
    modeBar.setAttribute('aria-label', 'Map layer mode');
    modeBar.innerHTML = `
      <button type="button" class="mode-btn active" data-mode="homes">Homes</button>
      <button type="button" class="mode-btn" data-mode="businesses">Businesses<span class="m-cnt">${buildings.length}</span></button>
      <button type="button" class="mode-btn" data-mode="both">Both</button>
    `;
    topChrome.insertBefore(modeBar, homeFilterStrip);

    // 2. Insert Business Filter Strip (shown when in Businesses mode)
    const bizFilterStrip = document.createElement('div');
    bizFilterStrip.className = 'filter-strip';
    bizFilterStrip.id = 'biz-filter-strip';
    bizFilterStrip.hidden = true;
    bizFilterStrip.innerHTML = `
      <button type="button" class="pill active" data-bfilter="all">All Doors</button>
      <button type="button" class="pill" data-bfilter="leads"><span class="dot" style="background:#059669"></span>Likely Leads (${data.flagged_buildings || 0})</button>
      <button type="button" class="pill" data-bfilter="medical">Medical</button>
      <button type="button" class="pill" data-bfilter="dental">Dental</button>
      <button type="button" class="pill" data-bfilter="therapy">Therapy</button>
      <button type="button" class="pill dashed" id="biz-hide-done">Hide Done</button>
    `;
    topChrome.insertBefore(bizFilterStrip, homeFilterStrip.nextSibling);

    function entryDone(entryId) {
      const c = bizChecks[entryId];
      return !!(c && (c.visited || c.mitzvah || c.crm));
    }

    function buildingDone(b) {
      return b.entries.length > 0 && b.entries.every(e => entryDone(e.id));
    }

    function buildingMatches(b) {
      if (bizHideDone && buildingDone(b)) return false;
      if (bizFilter === 'all') return true;
      if (bizFilter === 'leads') return b.top_tier === 'strong' || b.top_tier === 'borderline';
      return (b.cats || []).includes(bizFilter);
    }

    function buildingColor(b) {
      if (buildingDone(b)) return '#94A3B8';
      if (b.top_tier === 'strong') return '#059669';
      if (b.top_tier === 'borderline') return '#D97706';
      return '#1E3A5F';
    }

    function refreshMarkers() {
      const showBiz = mode === 'businesses' || mode === 'both';
      for (const b of buildings) {
        let m = markers.get(b.id);
        const visible = showBiz && buildingMatches(b);
        if (visible && !m) {
          m = new google.maps.Marker({
            position: { lat: b.lat, lng: b.lng },
            map,
            title: `${b.address} (${b.entries.length} businesses/practitioners)`,
            icon: makePinIcon(b.entries.length, buildingColor(b), selectedBuilding === b),
            zIndex: b.top_tier === 'strong' ? 520 : (b.top_tier === 'borderline' ? 510 : 500),
          });
          m.addListener('click', () => openBuildingSheet(b));
          markers.set(b.id, m);
        } else if (m) {
          m.setMap(visible ? map : null);
          if (visible) {
            m.setIcon(makePinIcon(b.entries.length, buildingColor(b), selectedBuilding === b));
          }
        }
      }
    }

    function setMode(nextMode) {
      mode = nextMode;
      modeBar.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
      });

      if (mode === 'homes') {
        map.data.setMap(map);
        homeFilterStrip.hidden = false;
        bizFilterStrip.hidden = true;
        if (selectedBuilding) {
          selectedBuilding = null;
          if (closeSheet) closeSheet();
        }
      } else if (mode === 'businesses') {
        map.data.setMap(null);
        homeFilterStrip.hidden = true;
        bizFilterStrip.hidden = false;
        if (closeSheet) closeSheet();
      } else {
        // Both
        map.data.setMap(map);
        homeFilterStrip.hidden = false;
        bizFilterStrip.hidden = true;
      }
      refreshMarkers();
    }

    function openBuildingSheet(b, filterText = '') {
      if (closeSheet) closeSheet();
      selectedBuilding = b;
      refreshMarkers();

      const fullAddr = [b.address, b.city, b.zip].filter(Boolean).join(', ');
      const mapsUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(fullAddr);
      const landlordText = b.landlord_likely
        ? `${esc(b.landlord)} (${esc(b.landlord_likely)})`
        : esc(b.landlord || 'Unknown');

      const q = filterText.trim().toLowerCase();
      const shownEntries = q
        ? b.entries.filter(e =>
            `${e.biz} ${e.person} ${e.spec} ${e.suite} ${e.role}`.toLowerCase().includes(q)
          )
        : b.entries;

      const entriesHtml = shownEntries.map(e => {
        const c = bizChecks[e.id] || {};
        const done = entryDone(e.id);
        const title = e.biz || e.person;
        const subtitle = e.biz
          ? `${e.person ? esc(e.person) + (e.role ? ' · ' + esc(e.role) : '') : ''}`
          : `${esc(e.role)}${e.spec ? ' · ' + esc(e.spec) : ''}`;
        const badgeHtml = e.tier === 'strong'
          ? '<span class="biz-badge strong">Strong Name</span>'
          : e.tier === 'borderline'
          ? '<span class="biz-badge borderline">Borderline</span>'
          : '';
        const searchQ = encodeURIComponent(`${e.person || e.biz} ${b.city || ''} Jewish`);
        return `
          <div class="biz-card tier-${e.tier}${done ? ' is-done' : ''}" data-eid="${esc(e.id)}">
            <div class="biz-head">
              <div>
                <div class="biz-title">${esc(title)}${e.suite ? ' <span style="font-weight:500;color:var(--ink3)">(' + esc(e.suite) + ')</span>' : ''}</div>
                ${subtitle ? `<div class="biz-sub">${subtitle}</div>` : ''}
                ${e.biz && e.spec ? `<div class="biz-sub" style="color:var(--ink3)">${esc(e.spec)}</div>` : ''}
              </div>
              ${badgeHtml}
            </div>
            <div class="biz-meta-row">
              ${e.phone ? `<a class="biz-chip link" href="tel:${esc(e.phone.replace(/[^0-9+]/g, ''))}">📞 ${esc(e.phone)}</a>` : ''}
              <a class="biz-chip link" href="https://www.google.com/search?q=${searchQ}" target="_blank" rel="noopener">Search ↗</a>
            </div>
            <div class="biz-checks">
              <label class="biz-chk${c.visited ? ' on' : ''}"><input type="checkbox" data-chk="visited" data-eid="${esc(e.id)}" ${c.visited ? 'checked' : ''}>Visited</label>
              <label class="biz-chk${c.mitzvah ? ' on' : ''}"><input type="checkbox" data-chk="mitzvah" data-eid="${esc(e.id)}" ${c.mitzvah ? 'checked' : ''}>Tefillin / Mezuzah</label>
              <label class="biz-chk${c.crm ? ' on' : ''}"><input type="checkbox" data-chk="crm" data-eid="${esc(e.id)}" ${c.crm ? 'checked' : ''}>In CRM</label>
            </div>
          </div>
        `;
      }).join('');

      sheetEl.innerHTML = `
        <div class="sheet-grab"></div>
        <div class="sh-top">
          <div>
            <div class="sh-owner">${esc(b.address)}</div>
            <div class="sh-addr">${esc([b.city, b.zip].filter(Boolean).join(' '))} · ${b.entries.length} ${b.entries.length === 1 ? 'office / practitioner' : 'offices / practitioners'}</div>
          </div>
          <button type="button" class="sh-close" id="biz-sh-close" aria-label="Close">✕</button>
        </div>
        <div class="biz-landlord">
          <strong>Property Owner (Landlord):</strong> ${landlordText}${b.use ? ' · ' + esc(b.use) : ''}
        </div>
        ${b.entries.length > 5 ? `<input type="search" class="biz-filter-in" id="biz-sheet-filter" placeholder="Filter people or suites in this building…" value="${esc(filterText)}">` : ''}
        <div class="biz-list">${entriesHtml || '<p style="font-size:13px;color:var(--ink3)">No matching suites in this building.</p>'}</div>
        <div class="sh-actions">
          <a class="sh-act primary" href="${mapsUrl}" target="_blank" rel="noopener">Go ↗</a>
        </div>
      `;

      sheetWrap.hidden = false;

      const closeBtn = document.getElementById('biz-sh-close');
      if (closeBtn) {
        closeBtn.onclick = () => {
          selectedBuilding = null;
          sheetWrap.hidden = true;
          sheetEl.innerHTML = '';
          refreshMarkers();
        };
      }

      const filterIn = document.getElementById('biz-sheet-filter');
      if (filterIn) {
        filterIn.oninput = () => openBuildingSheet(b, filterIn.value);
        filterIn.focus();
        filterIn.setSelectionRange(filterIn.value.length, filterIn.value.length);
      }

      sheetEl.querySelectorAll('input[data-chk]').forEach(inp => {
        inp.onchange = () => {
          const eid = inp.dataset.eid;
          const field = inp.dataset.chk;
          bizChecks[eid] = { ...(bizChecks[eid] || {}), [field]: inp.checked };
          saveBizChecks();
          inp.closest('.biz-chk').classList.toggle('on', inp.checked);
          const card = inp.closest('.biz-card');
          if (card) card.classList.toggle('is-done', entryDone(eid));
          refreshMarkers();
        };
      });
    }

    // Mode bar & filter strip listeners
    modeBar.querySelectorAll('.mode-btn').forEach(btn => {
      btn.onclick = () => setMode(btn.dataset.mode);
    });
    bizFilterStrip.querySelectorAll('[data-bfilter]').forEach(btn => {
      btn.onclick = () => {
        bizFilter = btn.dataset.bfilter;
        bizFilterStrip.querySelectorAll('[data-bfilter]').forEach(b => b.classList.toggle('active', b === btn));
        refreshMarkers();
      };
    });
    const hideDoneBtn = document.getElementById('biz-hide-done');
    if (hideDoneBtn) {
      hideDoneBtn.onclick = () => {
        bizHideDone = !bizHideDone;
        hideDoneBtn.classList.toggle('active', bizHideDone);
        refreshMarkers();
      };
    }

    map.addListener('click', () => {
      if (selectedBuilding) {
        selectedBuilding = null;
        sheetWrap.hidden = true;
        sheetEl.innerHTML = '';
        refreshMarkers();
      }
    });
  });
})();

/* =========================================================
   SCHERMEN TERREIN
   - Startscherm
   - Voorraadlijst (op vloer m³ + aantal volle 30/40 m³)
   - Volle container aanmelden (los)
========================================================= */

"use strict";


/* =========================================================
   STARTSCHERM
========================================================= */

function renderTerrainHome(db) {
    const loc = device.location || LOCATIONS[0];
    const today = todayCount(db, loc);
    const containers = openUnits(db, "container", loc)
        .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
    const recent = countsFor(db, loc).slice(0, 6);

    return `
        <div class="page-head">
            <div>
                <h2>Terrein ${esc(loc)}</h2>
                <p>${fmtDate(dateKey())} · wat ligt er en wat moet er weg?</p>
            </div>
        </div>

        <section class="action-grid">
            <button class="action-card" type="button" data-action="start-count">
                <span class="action-icon">▤</span>
                <span class="action-title">Voorraadlijst invullen</span>
                <span class="action-sub ${today ? "ok" : "todo"}">
                    ${today ? `Vandaag ingevuld om ${fmtTime(today.updatedAt)}` : "Vandaag nog niet ingevuld"}
                </span>
            </button>

            <button class="action-card" type="button" data-action="start-container">
                <span class="action-icon">＋</span>
                <span class="action-title">Volle container aanmelden</span>
                <span class="action-sub">Ander materiaal, of later op de dag</span>
            </button>

        </section>

        <h3 class="section-title">Volle containers op het terrein</h3>
        ${containers.length
            ? `<section class="unit-grid">${containers.map(terrainContainerCard).join("")}</section>`
            : `<div class="empty small">Geen volle containers.</div>`}

        <h3 class="section-title">Recente voorraadlijsten</h3>
        ${recent.length ? `
            <section class="list-grid">
                ${recent.map(c => `
                    <article class="list-card">
                        <div class="list-date">${fmtDate(c.date)}</div>
                        <div class="list-meta">
                            ${esc(c.by)} · ${fmtTime(c.updatedAt)}
                            · ${totalFloor(c)} m³ op vloer · ${totalFull(c)} containers
                        </div>
                        <div class="card-actions">
                            ${c.date === dateKey()
                                ? `<button class="btn primary" type="button" data-action="start-count">Aanpassen</button>`
                                : `<button class="btn secondary" type="button" data-action="view-count" data-id="${c.id}">Bekijken</button>`}
                        </div>
                    </article>
                `).join("")}
            </section>
        ` : `<div class="empty small">Nog geen voorraadlijsten voor ${esc(loc)}.</div>`}
    `;
}

function totalFloor(count) {
    return Object.values(count.values).reduce((s, v) => s + (v.floor || 0), 0);
}

function totalFull(count) {
    return Object.values(count.values).reduce((s, v) => s + (v.full || 0), 0);
}

function statusPill(unit) {
    const map = {
        gemeld: ["orange", "Vol"],
        ingepland: ["blue", "Ingepland"],
        opgehaald: ["green", "Opgehaald"]
    };
    const [cls, label] = map[unit.status] || ["green", unit.status];
    return `<span class="signal ${cls}">${label}</span>`;
}

function terrainContainerCard(u) {
    return `
        <article class="unit-card ${containerIsLate(u) ? "is-late" : ""}">
            <div class="unit-top">
                <div>
                    <div class="unit-title">${esc(u.material)}</div>
                    <div class="unit-meta">${sizeText(u)}${u.fill === "half" ? " · half vol" : ""}${u.number ? ` · nr ${esc(u.number)}` : ""}</div>
                </div>
                ${statusPill(u)}
            </div>
            <div class="unit-info">
                ${u.source === "telling" ? "Uit voorraadlijst" : "Aangemeld"} ${fmtDateTime(u.reportedAt)} door ${esc(u.reportedBy)}
                ${u.status === "ingepland" ? `<br><strong>Ophalen ${fmtDate(u.plannedFor)}</strong>${u.processor ? ` · naar ${esc(u.processor)}` : ""}` : ""}
            </div>
            <div class="card-actions">
                <button class="btn secondary" type="button" data-action="unit-done" data-id="${u.id}">Is opgehaald</button>
            </div>
        </article>
    `;
}

/* =========================================================
   VOORRAADLIJST
========================================================= */

function startCount() {
    if (!requireProfile()) return;

    const db = Store.getAll();
    const loc = device.location;
    const existing = todayCount(db, loc);
    const base = existing || latestCount(db, loc);
    const containersNow = openContainersByStream(db, loc);

    // Op vloer: laatste telling. Volle containers: wat nu op het terrein staat.
    const values = {};
    activeStreams(db).forEach(s => {
        values[s.id] = {
            floor: base?.values?.[s.id]?.floor || 0,
            full: containersNow[s.id] || 0
        };
    });

    state.countDraft = {
        id: existing?.id || null,
        createdAt: existing?.createdAt || null,
        date: dateKey(),
        location: loc,
        prevDate: existing ? null : base?.date || null,
        values,
        note: existing?.note || ""
    };

    if (existing) toastMessage("Je past de voorraadlijst van vandaag aan.");

    state.openRows.clear();
    state.page = "count";
    render();
}

function renderCountForm(db) {
    const d = state.countDraft;

    return `
        <div class="form-shell">
            <button class="back-btn" type="button" data-action="home">← Terug</button>

            <div class="form-header">
                <h2>${d.id ? "Voorraadlijst aanpassen" : "Voorraadlijst"}</h2>
                <p>${fmtDate(d.date)} · ${esc(d.location)}</p>
            </div>

            <div class="form-body">
                <p class="hint">
                    Vul per afvalstroom de voorraad op de vloer (m³) en het aantal volle 30/40 m³ containers in.
                    ${d.prevDate ? `Op vloer staat de stand van ${fmtDate(d.prevDate)} al ingevuld.` : ""}
                    Bij containers staat wat nu als vol is aangemeld.
                </p>

                <div class="stream-list">
                    ${activeStreams(db).map(s => countRow(s, d.values[s.id])).join("")}
                </div>

                <section class="stream-section" style="margin-top:24px">
                    <h3>Opmerking</h3>
                    <textarea id="noteInput" placeholder="Bijvoorbeeld: vak B-hout loopt snel vol door sloopklus">${esc(d.note)}</textarea>
                </section>

                <div class="form-footer">
                    <button class="btn primary large" type="button" data-action="submit-count">✓ Voorraadlijst versturen</button>
                </div>
            </div>
        </div>
    `;
}

function countRow(stream, value) {
    const level = streamLevel(stream, value.floor);
    const open = state.openRows.has(stream.id);

    const field = (key, label, step, unit) => `
        <div class="field-group">
            <label for="in-${key}-${stream.id}">${label}</label>
            <div class="number-control">
                <button type="button" class="step" data-action="step" data-id="${stream.id}" data-field="${key}" data-delta="${-step}" aria-label="Minder">−</button>
                <input id="in-${key}-${stream.id}" class="number-input" data-count-input="${stream.id}" data-field="${key}"
                    type="number" inputmode="numeric" min="0" step="1" value="${value[key]}">
                <button type="button" class="step" data-action="step" data-id="${stream.id}" data-field="${key}" data-delta="${step}" aria-label="Meer">+</button>
            </div>
            <span class="unit">${unit}</span>
        </div>
    `;

    return `
        <div class="stream-row ${open ? "is-open" : ""}" data-stream="${stream.id}">
            <button type="button" class="stream-toggle" data-action="toggle-row" aria-expanded="${open}">
                <span class="stream-toggle-info">
                    <span class="stream-name">${esc(stream.name)}</span>
                </span>
                <span class="stream-toggle-right">
                    <span class="dot ${level.cls}" title="${level.label}"></span>
                    <span class="stream-preview">${previewText(value)}</span>
                    <span class="stream-chevron" aria-hidden="true">⌄</span>
                </span>
            </button>

            <div class="stream-fields-panel">
                <div class="fields">
                    ${field("floor", "Op vloer", FLOOR_STEP, "m³")}
                    ${field("full", "30/40 m³ vol", 1, "stuks")}
                </div>
            </div>
        </div>
    `;
}

function previewText(value) {
    return `${value.floor} m³ · ${value.full} vol`;
}

// Alleen de ene rij bijwerken, zodat uitgeklapte rijen open blijven.
function refreshCountRow(id) {
    const row = $(`.stream-row[data-stream="${id}"]`);
    const stream = Store.getAll().streams.find(s => s.id === id);
    if (!row || !stream) return;

    const value = state.countDraft.values[id];
    row.querySelector(".stream-preview").textContent = previewText(value);
    row.querySelector(".dot").className = `dot ${streamLevel(stream, value.floor).cls}`;

    row.querySelectorAll("[data-count-input]").forEach(input => {
        if (document.activeElement !== input) input.value = value[input.dataset.field];
    });
}

function setCountValue(id, field, value) {
    state.countDraft.values[id][field] = Math.max(0, num(value));
    refreshCountRow(id);
}

function submitCount() {
    const d = state.countDraft;
    d.note = ($("#noteInput")?.value || "").trim();

    // Getypte getallen die nog niet zijn verwerkt ook meenemen
    document.querySelectorAll("[data-count-input]").forEach(input => {
        d.values[input.dataset.countInput][input.dataset.field] = num(input.value);
    });

    const now = nowIso();
    const record = {
        id: d.id || uid("telling"),
        date: d.date,
        location: d.location,
        by: device.name,
        createdAt: d.createdAt || now,
        updatedAt: now,
        values: d.values,
        note: d.note
    };

    Store.saveCount(record);
    syncContainersWithCount(record, device.name);

    state.countDraft = null;
    state.page = "home";
    render();
    toastMessage("Voorraadlijst verstuurd naar kantoor.");
}

function renderCountView(db) {
    const c = db.counts.find(x => x.id === state.countViewId);
    if (!c) return renderTerrainHome(db);

    return `
        <div class="form-shell">
            <button class="back-btn" type="button" data-action="home">← Terug</button>
            <div class="form-header">
                <h2>Voorraadlijst ${fmtDate(c.date)}</h2>
                <p>${esc(c.location)} · ${esc(c.by)} · ${fmtTime(c.updatedAt)}</p>
            </div>
            <div class="form-body">
                <div class="table-scroll">
                    <table class="simple-table">
                        <thead><tr><th>Afvalstroom</th><th class="num">Op vloer</th><th class="num">30/40 m³ vol</th></tr></thead>
                        <tbody>
                            ${db.streams.filter(s => c.values[s.id]).map(s => `
                                <tr><td>${esc(s.name)}</td><td class="num">${c.values[s.id].floor} m³</td><td class="num">${c.values[s.id].full}</td></tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
                ${c.note ? `<div class="note-box"><strong>Opmerking</strong><p>${esc(c.note)}</p></div>` : ""}
            </div>
        </div>
    `;
}


/* =========================================================
   VOLLE CONTAINER AANMELDEN (LOS)
========================================================= */

function startContainer() {
    if (!requireProfile()) return;
    state.containerDraft = { size: null, material: "", query: "", fill: "vol", number: "", note: "" };
    state.page = "container";
    render();
}

function renderContainerForm(db) {
    const d = state.containerDraft;

    return `
        <div class="form-shell narrow">
            <button class="back-btn" type="button" data-action="home">← Terug</button>

            <div class="form-header">
                <h2>Volle container aanmelden</h2>
                <p>${esc(device.location)} · ${esc(device.name)}</p>
            </div>

            <div class="form-body">
                <section class="stream-section">
                    <h3>1. Maat</h3>
                    <div class="choice-row">
                        ${[30, 40].map(size => `
                            <button type="button" class="choice ${d.size === size ? "selected" : ""}" data-action="c-size" data-size="${size}">${size} m³</button>
                        `).join("")}
                    </div>
                </section>

                <section class="stream-section">
                    <h3>2. Materiaal</h3>
                    <div id="materialPicker">${materialPicker(db)}</div>
                </section>

                <section class="stream-section">
                    <h3>3. Hoe vol?</h3>
                    <div class="choice-row">
                        <button type="button" class="choice ${d.fill === "vol" ? "selected" : ""}" data-action="c-fill" data-fill="vol">Vol</button>
                        <button type="button" class="choice ${d.fill === "half" ? "selected" : ""}" data-action="c-fill" data-fill="half">Half vol</button>
                    </div>
                </section>

                <section class="stream-section">
                    <h3>4. Extra <span class="optional">(niet verplicht)</span></h3>
                    <label class="field-label" for="cNumber">Containernummer</label>
                    <input class="text-input" id="cNumber" type="text" value="${esc(d.number)}" placeholder="Bijvoorbeeld 4012">
                    <label class="field-label" for="cNote">Opmerking</label>
                    <textarea id="cNote" placeholder="Bijvoorbeeld: zit ook wat isolatie tussen">${esc(d.note)}</textarea>
                </section>

                <div class="form-footer">
                    <button class="btn primary large" type="button" data-action="submit-container">✓ Container aanmelden</button>
                </div>
            </div>
        </div>
    `;
}

function materialPicker(db) {
    const d = state.containerDraft;

    if (d.material) {
        return `
            <div class="picked">
                <span><strong>${esc(d.material)}</strong></span>
                <button type="button" class="link-btn" data-action="c-material-clear">Wijzigen</button>
            </div>
        `;
    }

    const q = d.query.trim().toLowerCase();
    const options = materialOptions(db);
    const matches = q ? options.filter(o => o.name.toLowerCase().includes(q)) : options;
    const exact = options.some(o => o.name.toLowerCase() === q);

    return `
        <input class="text-input search" id="materialSearch" type="search" autocomplete="off"
            placeholder="Zoek of typ materiaal, bijv. dakleer" value="${esc(d.query)}">
        <div class="option-list">
            ${q && !exact ? `
                <button type="button" class="option new" data-action="c-material" data-name="${esc(d.query.trim())}">
                    <span>+ “${esc(d.query.trim())}” als nieuw materiaal</span>
                    <small>Kantoor ziet dat dit nieuw is</small>
                </button>` : ""}
            ${matches.slice(0, q ? 12 : 40).map(o => `
                <button type="button" class="option" data-action="c-material" data-name="${esc(o.name)}">
                    <span>${esc(o.name)}</span><small>${o.kind}</small>
                </button>
            `).join("")}
        </div>
    `;
}

function refreshMaterialPicker() {
    const wrap = $("#materialPicker");
    if (wrap) wrap.innerHTML = materialPicker(Store.getAll());
}

function submitContainer() {
    const d = state.containerDraft;
    d.number = $("#cNumber").value.trim();
    d.note = $("#cNote").value.trim();

    if (!d.size) return toastMessage("Kies eerst de maat: 30 of 40 m³.");
    if (!d.material) return toastMessage("Kies of typ eerst het materiaal.");

    const db = Store.getAll();
    const stream = findStreamByName(db, d.material);
    const known = materialOptions(db).some(o => o.name.toLowerCase() === d.material.toLowerCase());

    if (!known) {
        Store.addMaterial({ id: slug(d.material) || uid("mat"), name: d.material, approved: false });
    }

    Store.addUnit({
        ...newContainer({
            location: device.location, material: d.material, streamId: stream?.id,
            size: d.size, fill: d.fill, number: d.number, note: d.note, by: device.name
        }),
        materialNew: !known
    });

    state.containerDraft = null;
    state.page = "home";
    render();
    toastMessage(`Container ${d.material} (${d.size} m³) aangemeld.`);
}

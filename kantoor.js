/* =========================================================
   SCHERMEN KANTOOR
   - Overzicht terrein (vakken en containers)
   - Container inplannen
   - Beheer (afvalstromen, grenzen, materialen)
========================================================= */

"use strict";


/* =========================================================
   OVERZICHT
========================================================= */

function renderOffice(db) {
    const sel = state.officeLocation;
    const locs = sel === "Alle" ? LOCATIONS : [sel];

    const containers = openUnits(db, "container", sel)
        .sort((a, b) => a.reportedAt.localeCompare(b.reportedAt));

    const toPlan = containers.filter(c => c.status === "gemeld").length;
    const late = containers.filter(containerIsLate).length;

    let overLimit = 0;
    locs.forEach(loc => {
        const c = latestCount(db, loc);
        if (!c) return;
        activeStreams(db).forEach(s => { if ((c.values[s.id]?.floor || 0) >= s.orange) overLimit++; });
    });

    const weekAgo = Date.now() - 7 * 864e5;
    const done = db.units
        .filter(u => DONE_STATUSES.includes(u.status))
        .filter(u => sel === "Alle" || u.location === sel)
        .filter(u => new Date(u.doneAt || 0).getTime() >= weekAgo)
        .sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || ""));

    return `
        <div class="page-head">
            <div>
                <h2>Overzicht terrein</h2>
                <p>Bijgewerkt ${fmtTime(nowIso())} · ververst vanzelf</p>
            </div>
            <div class="head-actions">
                <div class="segmented" role="group" aria-label="Locatie">
                    ${["Alle", ...LOCATIONS].map(l => `
                        <button type="button" class="${sel === l ? "active" : ""}" data-action="office-loc" data-loc="${l}">${l}</button>
                    `).join("")}
                </div>
                <button class="btn secondary" type="button" data-action="beheer">Beheer</button>
            </div>
        </div>

        <section class="planner-summary">
            <a class="summary-card ${toPlan ? "warn" : ""}" href="#containers">
                <small>Containers te plannen</small>
                <div class="number">${toPlan}</div>
                ${late ? `<div class="count-line stale">${late} langer dan ${CONTAINER_LONG_DAYS} dagen</div>` : ""}
            </a>
            <a class="summary-card ${overLimit ? "warn" : ""}" href="#vakken">
                <small>Vakken boven grens</small>
                <div class="number">${overLimit}</div>
            </a>
            <div class="summary-card">
                <small>Laatste voorraadlijst</small>
                ${locs.map(loc => {
                    const c = latestCount(db, loc);
                    const stale = !c || c.date !== dateKey();
                    return `<div class="count-line ${stale ? "stale" : ""}">${esc(loc)}: ${c ? `${fmtDate(c.date)} ${fmtTime(c.updatedAt)}` : "nog geen"}</div>`;
                }).join("")}
            </div>
        </section>

        <div class="office-grid">
            <div>
                <section class="panel" id="containers">
                    <div class="panel-head">
                        <h3>Volle containers</h3>
                        <span class="muted">${containers.length} op het terrein</span>
                    </div>
                    ${containers.length
                        ? containers.map(u => officeContainerRow(u, sel)).join("")
                        : `<div class="empty small">Geen volle containers.</div>`}
                </section>

            </div>

            <section class="panel" id="vakken">
                <div class="panel-head">
                    <h3>Voorraad op de vloer</h3>
                    <span class="muted">gesorteerd op urgentie</span>
                </div>
                ${locs.map(loc => stockBlock(db, loc, locs.length > 1)).join("")}
            </section>
        </div>

        <section class="panel">
            <div class="panel-head">
                <h3>Afgevoerd, laatste 7 dagen</h3>
                <span class="muted">${done.length} stuks</span>
            </div>
            ${done.length ? `
                <div class="table-scroll">
                    <table class="simple-table">
                        <thead><tr><th>Wanneer</th><th>Container</th><th>Materiaal</th><th>Locatie</th><th>Verwerker</th></tr></thead>
                        <tbody>
                            ${done.map(u => `
                                <tr>
                                    <td>${fmtDateTime(u.doneAt)}</td>
                                    <td>${sizeText(u)}</td>
                                    <td>${esc(u.material)}</td>
                                    <td>${esc(u.location)}</td>
                                    <td>${esc(u.processor || "")}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            ` : `<div class="empty small">Nog niets afgevoerd deze week.</div>`}
        </section>
    `;
}

function officeContainerRow(u, sel) {
    return `
        <article class="office-row ${containerIsLate(u) ? "is-late" : ""}">
            <div class="office-row-main">
                <div class="unit-title">
                    ${esc(u.material)}
                    ${u.materialNew ? `<span class="tag">nieuw materiaal</span>` : ""}
                </div>
                <div class="unit-meta">
                    ${sizeText(u)}${u.fill === "half" ? " · half vol" : ""}${u.number ? ` · nr ${esc(u.number)}` : ""}
                    ${sel === "Alle" ? ` · ${esc(u.location)}` : ""}
                    · staat er ${sinceText(u.reportedAt)}
                </div>
                ${u.status === "ingepland" ? `<div class="unit-meta strong">Ophalen ${fmtDate(u.plannedFor)}${u.processor ? ` · ${esc(u.processor)}` : ""}</div>` : ""}
                ${u.note ? `<div class="unit-note">${esc(u.note)}</div>` : ""}
            </div>
            <div class="office-row-side">
                ${statusPill(u)}
                ${u.status === "gemeld"
                    ? `<button class="btn primary small" type="button" data-action="plan-container" data-id="${u.id}">Inplannen</button>`
                    : `<button class="btn secondary small" type="button" data-action="plan-container" data-id="${u.id}">Wijzigen</button>`}
                <button class="btn secondary small" type="button" data-action="unit-done" data-id="${u.id}">Opgehaald</button>
            </div>
        </article>
    `;
}

function stockBlock(db, loc, showName) {
    const c = latestCount(db, loc);
    const title = showName ? `<h4 class="loc-title">${esc(loc)}</h4>` : "";

    if (!c) {
        return `${title}<div class="empty small">Nog geen voorraadlijst voor ${esc(loc)}.</div>`;
    }

    const containersNow = openContainersByStream(db, loc);
    const rows = activeStreams(db)
        .map(s => ({ s, v: c.values[s.id]?.floor || 0, full: containersNow[s.id] || 0 }))
        .sort((a, b) => (b.v / b.s.red) - (a.v / a.s.red) || b.full - a.full);
    const maxScale = Math.max(...rows.map(r => Math.max(r.v, r.s.red)), 1);

    return `
        ${title}
        <p class="muted small-text">
            Voorraadlijst ${fmtDate(c.date)} ${fmtTime(c.updatedAt)} door ${esc(c.by)}
            · ${rows.reduce((t, r) => t + r.v, 0)} m³ op de vloer
        </p>
        ${c.note ? `<div class="note-box"><strong>Opmerking terrein</strong><p>${esc(c.note)}</p></div>` : ""}
        <div class="bars">
            ${rows.map(({ s, v, full }) => {
                const level = streamLevel(s, v);
                return `
                    <div class="bar-row" title="Oranje vanaf ${s.orange} m³, rood vanaf ${s.red} m³">
                        <div class="bar-label">${esc(s.name)}</div>
                        <div class="bar-track">
                            <div class="bar-fill ${level.cls}" style="width:${(v / maxScale) * 100}%"></div>
                            <div class="bar-limit" style="left:${(s.red / maxScale) * 100}%"></div>
                        </div>
                        <div class="bar-value ${level.cls}">${v} m³</div>
                        <div class="bar-full">${full ? `<span class="full-badge" title="Volle containers">${full} vol</span>` : ""}</div>
                    </div>
                `;
            }).join("")}
        </div>
        <p class="legend"><span class="bar-limit-key"></span> rode grens per afvalstroom · <span class="full-badge">1 vol</span> volle containers op het terrein</p>
    `;
}


/* =========================================================
   CONTAINER INPLANNEN
========================================================= */

function openPlanContainer(id) {
    const db = Store.getAll();
    const u = db.units.find(x => x.id === id);
    if (!u) return;

    openSheet(`
        <h2>Container inplannen</h2>
        <p>${esc(u.material)} · ${sizeText(u)} · ${esc(u.location)}</p>
        <form class="sheet-form" data-form="plan-container" data-id="${u.id}">
            <label class="field-label" for="pDate">Ophalen op</label>
            <input class="text-input" id="pDate" name="date" type="date" required value="${u.plannedFor || addDays(dateKey(), 1)}">
            <label class="field-label" for="pProc">Verwerker</label>
            <input class="text-input" id="pProc" name="processor" type="text" list="procList" value="${esc(u.processor || "")}" placeholder="Naam verwerker">
            <datalist id="procList">${processorList(db).map(p => `<option value="${esc(p)}">`).join("")}</datalist>
            <div class="modal-actions">
                <button class="btn secondary" type="button" data-action="close-sheet">Annuleren</button>
                <button class="btn primary" type="submit">Opslaan</button>
            </div>
        </form>
    `);
}

function submitPlanContainer(id, data) {
    Store.updateUnit(id, {
        status: "ingepland",
        plannedFor: data.date,
        processor: data.processor.trim()
    });
    closeSheet();
    render();
    toastMessage("Container ingepland.");
}


/* =========================================================
   BEHEER
========================================================= */

function renderBeheer(db) {
    const newMaterials = db.materials.filter(m => !m.approved);

    return `
        <div class="form-shell">
            <button class="back-btn" type="button" data-action="home">← Terug naar overzicht</button>

            <div class="form-header">
                <h2>Beheer</h2>
                <p>Afvalstromen, grenzen en materialen</p>
            </div>

            <div class="form-body">
                ${newMaterials.length ? `
                    <section class="stream-section">
                        <h3>Nieuwe materialen van het terrein</h3>
                        ${newMaterials.map(m => `
                            <div class="beheer-row">
                                <strong>${esc(m.name)}</strong>
                                <div class="row-actions">
                                    <button class="btn primary small" type="button" data-action="mat-approve" data-id="${m.id}">Toevoegen aan lijst</button>
                                    <button class="btn secondary small" type="button" data-action="mat-delete" data-id="${m.id}">Weghalen</button>
                                </div>
                            </div>
                        `).join("")}
                    </section>
                ` : ""}

                <section class="stream-section">
                    <h3>Afvalstromen en grenzen</h3>
                    <p class="hint">Een vak wordt oranje (plannen) en rood (urgent) vanaf deze hoeveelheid op de vloer. Haal het vinkje weg om een stroom van de voorraadlijst te halen.</p>
                    <div class="table-scroll">
                        <table class="simple-table">
                            <thead><tr><th>Afvalstroom</th><th class="num">Oranje m³</th><th class="num">Rood m³</th><th>Op lijst</th></tr></thead>
                            <tbody>
                                ${db.streams.map(s => `
                                    <tr class="${s.active === false ? "inactive" : ""}">
                                        <td>${esc(s.name)}</td>
                                        <td class="num"><input class="mini-input" type="number" min="0" data-limit="orange" data-id="${s.id}" value="${s.orange}"></td>
                                        <td class="num"><input class="mini-input" type="number" min="0" data-limit="red" data-id="${s.id}" value="${s.red}"></td>
                                        <td><input type="checkbox" data-active="${s.id}" ${s.active === false ? "" : "checked"} aria-label="${esc(s.name)} op de lijst"></td>
                                    </tr>
                                `).join("")}
                            </tbody>
                        </table>
                    </div>
                    <form class="inline-form" data-form="add-stream">
                        <input class="text-input" name="name" type="text" placeholder="Nieuwe afvalstroom (nieuw vak)" required>
                        <button class="btn secondary" type="submit">Toevoegen</button>
                    </form>
                </section>

                <section class="stream-section">
                    <h3>Losse materialen voor containers</h3>
                    <div class="chip-list">
                        ${db.materials.filter(m => m.approved).map(m => `
                            <span class="chip">${esc(m.name)}
                                <button type="button" data-action="mat-delete" data-id="${m.id}" aria-label="${esc(m.name)} weghalen">×</button>
                            </span>
                        `).join("") || `<span class="muted">Nog geen losse materialen.</span>`}
                    </div>
                    <form class="inline-form" data-form="add-material">
                        <input class="text-input" name="name" type="text" placeholder="Bijvoorbeeld Isolatiemateriaal" required>
                        <button class="btn secondary" type="submit">Toevoegen</button>
                    </form>
                </section>
            </div>
        </div>
    `;
}

function addStreamByName(name) {
    const db = Store.getAll();
    if (findStreamByName(db, name)) return toastMessage("Die afvalstroom bestaat al.");
    Store.addStream({ id: slug(name) || uid("stroom"), name, orange: DEFAULT_ORANGE, red: DEFAULT_RED, active: true });
    render();
}

function addMaterialByName(name) {
    const db = Store.getAll();
    if (db.materials.some(m => m.name.toLowerCase() === name.toLowerCase())) return toastMessage("Dat materiaal bestaat al.");
    Store.addMaterial({ id: slug(name) || uid("mat"), name, approved: true });
    render();
}

/* =========================================================
   APP
   Bijhouden welk scherm open is, schermen tekenen en
   alle klikken en invoer afhandelen.
========================================================= */

"use strict";

let device = Store.getDevice();

const state = {
    view: safeGet("valorView") === "kantoor" ? "kantoor" : "terrein",
    page: "home",
    officeLocation: "Alle",
    countDraft: null,
    countViewId: null,
    containerDraft: null,
    openRows: new Set()
};


/* =========================================================
   TEKENEN
========================================================= */

let lastScreen = "";

function render() {
    document.querySelectorAll(".view-btn").forEach(btn => {
        btn.classList.toggle("active", btn.dataset.view === state.view);
    });

    $("#userChip").innerHTML = device.name
        ? `<span class="user-dot">${esc(device.name.charAt(0).toUpperCase())}</span>${esc(device.name)} · ${esc(device.location)}`
        : "Wie ben je?";

    const db = Store.getAll();
    const screens = {
        "kantoor/home": renderOffice,
        "kantoor/beheer": renderBeheer,
        "terrein/home": renderTerrainHome,
        "terrein/count": renderCountForm,
        "terrein/count-view": renderCountView,
        "terrein/container": renderContainerForm
    };
    const screen = `${state.view}/${state.page}`;
    $("#app").innerHTML = (screens[screen] || renderTerrainHome)(db);

    // Alleen naar boven bij een ander scherm, niet bij verversen
    if (screen !== lastScreen) window.scrollTo({ top: 0 });
    lastScreen = screen;
}

function goHome() {
    state.page = "home";
    render();
}


/* =========================================================
   PROFIEL (naam en locatie op dit toestel)
========================================================= */

function openProfile() {
    const current = device.location || LOCATIONS[0];
    openSheet(`
        <h2>Wie ben je?</h2>
        <p>Dit wordt bij je meldingen gezet. Later log je hier in met je Microsoft-account.</p>
        <form class="sheet-form" data-form="profile">
            <label class="field-label" for="profName">Naam</label>
            <input class="text-input" id="profName" name="name" type="text" required value="${esc(device.name || "")}" autocomplete="name">
            <label class="field-label">Locatie</label>
            <div class="choice-row">
                ${LOCATIONS.map(l => `
                    <label class="choice radio ${current === l ? "selected" : ""}">
                        <input type="radio" name="location" value="${l}" ${current === l ? "checked" : ""}>${l}
                    </label>
                `).join("")}
            </div>
            <div class="modal-actions">
                <button class="btn primary" type="submit">Opslaan</button>
            </div>
        </form>
    `);
}

function requireProfile() {
    if (device.name && device.location) return true;
    openProfile();
    return false;
}


/* =========================================================
   KLIKKEN
========================================================= */

document.addEventListener("click", event => {
    const viewBtn = event.target.closest(".view-btn");
    if (viewBtn) {
        state.view = viewBtn.dataset.view;
        safeSet("valorView", state.view);
        goHome();
        return;
    }

    if (event.target.id === "sheet") return closeSheet();

    const el = event.target.closest("[data-action]");
    if (!el) return;
    const { action, id } = el.dataset;

    switch (action) {
        case "home": goHome(); break;
        case "open-profile": openProfile(); break;
        case "close-sheet": closeSheet(); break;

        /* Voorraadlijst */
        case "start-count": startCount(); break;
        case "submit-count": submitCount(); break;

        case "view-count":
            state.countViewId = id;
            state.page = "count-view";
            render();
            break;

        case "toggle-row": {
            const row = el.closest(".stream-row");
            const open = row.classList.toggle("is-open");
            el.setAttribute("aria-expanded", String(open));
            if (open) state.openRows.add(row.dataset.stream);
            else state.openRows.delete(row.dataset.stream);
            break;
        }

        case "step": {
            const field = el.dataset.field;
            const current = state.countDraft.values[id][field] || 0;
            setCountValue(id, field, current + Number(el.dataset.delta));
            break;
        }

        /* Container aanmelden */
        case "start-container": startContainer(); break;
        case "submit-container": submitContainer(); break;

        case "c-size":
            state.containerDraft.size = Number(el.dataset.size);
            el.parentElement.querySelectorAll(".choice").forEach(b => b.classList.toggle("selected", b === el));
            break;

        case "c-fill":
            state.containerDraft.fill = el.dataset.fill;
            el.parentElement.querySelectorAll(".choice").forEach(b => b.classList.toggle("selected", b === el));
            break;

        case "c-material":
            state.containerDraft.material = el.dataset.name;
            refreshMaterialPicker();
            break;

        case "c-material-clear":
            state.containerDraft.material = "";
            state.containerDraft.query = "";
            refreshMaterialPicker();
            $("#materialSearch")?.focus();
            break;

        /* Afmelden: opgehaald */
        case "unit-done":
            markUnitDone(id, device.name || "Kantoor");
            render();
            toastMessage("Afgemeld.");
            break;

        /* Kantoor */
        case "office-loc":
            state.officeLocation = el.dataset.loc;
            render();
            break;

        case "plan-container": openPlanContainer(id); break;

        case "beheer":
            state.page = "beheer";
            render();
            break;

        case "mat-approve":
            Store.updateMaterial(id, { approved: true });
            render();
            break;

        case "mat-delete":
            Store.removeMaterial(id);
            render();
            break;
    }
});


/* =========================================================
   INVOER
========================================================= */

document.addEventListener("input", event => {
    const t = event.target;

    if (t.dataset.countInput) {
        state.countDraft.values[t.dataset.countInput][t.dataset.field] = num(t.value);
        refreshCountRow(t.dataset.countInput);
        return;
    }

    if (t.id === "materialSearch") {
        state.containerDraft.query = t.value;
        const pos = t.selectionStart;
        refreshMaterialPicker();
        const input = $("#materialSearch");
        input.focus();
        input.setSelectionRange(pos, pos);
        return;
    }

    if (t.id === "noteInput" && state.countDraft) {
        state.countDraft.note = t.value;
    }
});

document.addEventListener("change", event => {
    const t = event.target;

    if (t.dataset.limit) {
        Store.updateStream(t.dataset.id, { [t.dataset.limit]: num(t.value) });
        toastMessage("Grens opgeslagen.");
        return;
    }

    if (t.dataset.active) {
        Store.updateStream(t.dataset.active, { active: t.checked });
        t.closest("tr").classList.toggle("inactive", !t.checked);
        return;
    }

    if (t.type === "radio" && t.closest(".choice-row")) {
        t.closest(".choice-row").querySelectorAll(".choice").forEach(l => {
            l.classList.toggle("selected", l.contains(t));
        });
    }
});

document.addEventListener("submit", event => {
    const form = event.target.closest("[data-form]");
    if (!form) return;
    event.preventDefault();

    const data = Object.fromEntries(new FormData(form));

    switch (form.dataset.form) {
        case "profile":
            device = { name: data.name.trim(), location: data.location || LOCATIONS[0] };
            Store.saveDevice(device);
            closeSheet();
            render();
            toastMessage(`Welkom ${device.name}.`);
            break;

        case "plan-container": submitPlanContainer(form.dataset.id, data); break;
        case "add-stream": addStreamByName(data.name.trim()); break;
        case "add-material": addMaterialByName(data.name.trim()); break;
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && sheetOpen()) closeSheet();
});


/* =========================================================
   VERVERSEN
   Kantoor ververst als er in een ander tabblad iets is
   opgeslagen, en elke minuut (voor "staat er x uur").
   In fase 2: verversen zodra de database iets nieuws meldt.
========================================================= */

function refreshOffice() {
    if (state.view === "kantoor" && state.page === "home" && !sheetOpen()) render();
}

window.addEventListener("storage", event => {
    if (event.key === DB_KEY) refreshOffice();
});

setInterval(refreshOffice, 60000);


/* =========================================================
   START
========================================================= */

render();
if (!device.name) openProfile();

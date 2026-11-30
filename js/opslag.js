/* =========================================================
   OPSLAG
   Dit is het ENIGE bestand dat met opslag praat.
   Nu: lokaal in de browser (localStorage).
   Fase 2: deze functies vervangen door aanroepen naar de
   database (bijv. Supabase). De rest van de app blijft gelijk,
   zolang de functienamen en de vorm van de gegevens gelijk
   blijven.

   Gegevens:
   - streams    afvalstromen (vakken) met grenzen
   - materials  losse materialen voor containers (bijv. Dakleer)
   - counts     dagelijkse tellingen per locatie
                values: { <stroom-id>: { floor: m³, full: aantal } }
   - units      volle containers met status
========================================================= */

"use strict";

const DB_KEY = "valorVoorraad";
const OLD_KEYS = ["valorVoorraadV3", "valorStockListsV2"];
const DEVICE_KEY = "valorToestel";

function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
}

function safeSet(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
}

function readJson(key) {
    try { return JSON.parse(safeGet(key)); } catch { return null; }
}


const Store = {

    /* ---------- Lezen ---------- */

    // Alle gegevens in één keer. In fase 2: ophalen uit de database.
    getAll() {
        let db = readJson(DB_KEY);
        if (!db || db.version !== APP_VERSION) {
            db = this._createFresh();
            this._write(db);
        }
        // Walking floors zitten niet meer in de app: oude testgegevens opruimen
        if (db.units.some(u => u.type !== "container")) {
            db.units = db.units.filter(u => u.type === "container");
            this._write(db);
        }
        return db;
    },


    /* ---------- Tellingen ---------- */

    saveCount(record) {
        this._change(db => {
            const i = db.counts.findIndex(c => c.id === record.id);
            if (i >= 0) db.counts[i] = record;
            else db.counts.push(record);
        });
    },


    /* ---------- Containers ---------- */

    addUnit(unit) {
        this._change(db => db.units.push(unit));
    },

    updateUnit(id, changes) {
        this._change(db => {
            const u = db.units.find(x => x.id === id);
            if (u) Object.assign(u, changes);
        });
    },


    /* ---------- Beheer ---------- */

    addStream(stream) {
        this._change(db => db.streams.push(stream));
    },

    updateStream(id, changes) {
        this._change(db => {
            const s = db.streams.find(x => x.id === id);
            if (s) Object.assign(s, changes);
        });
    },

    addMaterial(material) {
        this._change(db => db.materials.push(material));
    },

    updateMaterial(id, changes) {
        this._change(db => {
            const m = db.materials.find(x => x.id === id);
            if (m) Object.assign(m, changes);
        });
    },

    removeMaterial(id) {
        this._change(db => { db.materials = db.materials.filter(m => m.id !== id); });
    },


    /* ---------- Toestel (naam en locatie) ----------
       In fase 2 komt dit uit de Microsoft-inlog. */

    getDevice() {
        return readJson(DEVICE_KEY) || {};
    },

    saveDevice(device) {
        safeSet(DEVICE_KEY, JSON.stringify(device));
    },


    /* ---------- Intern (alleen voor localStorage) ---------- */

    _change(fn) {
        const db = this.getAll();
        fn(db);
        this._write(db);
    },

    _write(db) {
        if (!safeSet(DB_KEY, JSON.stringify(db))) {
            toastMessage("Opslaan is niet gelukt op dit toestel.");
        }
    },

    _createFresh() {
        const db = {
            version: APP_VERSION,
            streams: DEFAULT_STREAMS.map(name => ({
                id: slug(name), name, orange: DEFAULT_ORANGE, red: DEFAULT_RED, active: true
            })),
            materials: DEFAULT_MATERIALS.map(name => ({ id: slug(name), name, approved: true })),
            counts: [],
            units: []
        };
        this._migrate(db);
        return db;
    },

    // Gegevens uit eerdere testversies overnemen.
    _migrate(db) {
        const v3 = readJson(OLD_KEYS[0]);
        if (v3 && Array.isArray(v3.counts)) {
            db.streams = v3.streams || db.streams;
            db.materials = v3.materials || db.materials;
            db.counts = v3.counts.map(c => ({
                ...c,
                values: Object.fromEntries(Object.entries(c.values || {}).map(([id, v]) =>
                    [id, typeof v === "object" ? v : { floor: num(v), full: 0 }]))
            }));
            db.units = (v3.units || [])
                .filter(u => u.status !== "gepland")
                .map(u => {
                    if (u.type === "container" && !u.streamId) {
                        const s = db.streams.find(x => x.name.toLowerCase() === String(u.material).toLowerCase());
                        if (s) u.streamId = s.id;
                    }
                    return u;
                });
            return;
        }

        const v2 = readJson(OLD_KEYS[1]);
        if (Array.isArray(v2)) {
            v2.filter(l => l.id !== "demo-1").forEach(l => {
                db.counts.push({
                    id: l.id, date: l.date, location: l.location || "Uden", by: "Eerste versie",
                    createdAt: new Date(`${l.date}T${l.createdAt || "07:00"}`).toISOString(),
                    updatedAt: new Date(`${l.date}T${l.updatedAt || "07:00"}`).toISOString(),
                    values: Object.fromEntries(Object.entries(l.streams || {}).map(([id, v]) =>
                        [id, { floor: num(v.floor), full: num(v.full3040) }])),
                    note: l.note || ""
                });
            });
        }
    }
};

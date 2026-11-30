/* =========================================================
   GEGEVENS
   Opvragen en de regels van de app (los van de schermen).
   Gebruikt alleen de functies uit opslag.js.
========================================================= */

"use strict";

const DONE_STATUSES = ["opgehaald"];


/* ---------- Opvragen ---------- */

function activeStreams(db) {
    return db.streams.filter(s => s.active !== false);
}

function findStreamByName(db, name) {
    const n = String(name).trim().toLowerCase();
    return db.streams.find(s => s.name.toLowerCase() === n) || null;
}

function countsFor(db, location) {
    return db.counts
        .filter(c => c.location === location)
        .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
}

function latestCount(db, location) {
    return countsFor(db, location)[0] || null;
}

function todayCount(db, location) {
    return countsFor(db, location).find(c => c.date === dateKey()) || null;
}

function openUnits(db, type, location) {
    return db.units.filter(u =>
        u.type === type &&
        !DONE_STATUSES.includes(u.status) &&
        (location === "Alle" || u.location === location)
    );
}

// Volle containers per afvalstroom die nu op het terrein staan.
function openContainersByStream(db, location) {
    const result = {};
    openUnits(db, "container", location).forEach(u => {
        if (u.streamId) result[u.streamId] = (result[u.streamId] || 0) + 1;
    });
    return result;
}

function materialOptions(db) {
    return [
        ...activeStreams(db).map(s => ({ name: s.name, kind: "Vaste stroom" })),
        ...db.materials.map(m => ({ name: m.name, kind: m.approved ? "Los materiaal" : "Nieuw, nog niet goedgekeurd" }))
    ];
}

function processorList(db) {
    return [...new Set(db.units.map(u => u.processor).filter(Boolean))].sort();
}

function streamLevel(stream, floor) {
    if (floor >= stream.red) return { cls: "red", label: "Urgent" };
    if (floor >= stream.orange) return { cls: "orange", label: "Plannen" };
    return { cls: "green", label: "Normaal" };
}

function containerIsLate(unit) {
    return unit.status === "gemeld" && hoursSince(unit.reportedAt) >= CONTAINER_LONG_DAYS * 24;
}

function sizeText(unit) {
    return unit.size ? `${unit.size} m³` : "30/40 m³";
}


/* ---------- Regels ---------- */

// Een container aanmelden (los, of vanuit de telling).
function newContainer({ location, material, streamId, size, fill, number, note, source, by }) {
    return {
        id: uid("container"),
        type: "container",
        location,
        material,
        streamId: streamId || null,
        size: size || null,
        fill: fill || "vol",
        number: number || "",
        note: note || "",
        source: source || "melding",
        status: "gemeld",
        reportedBy: by,
        reportedAt: nowIso()
    };
}

/*
   Na een telling: het aantal volle containers per afvalstroom
   in de telling is leidend.
   - Meer dan er nu staan: de ontbrekende containers worden aangemeld.
   - Minder: de overige worden afgemeld als opgehaald
     (eerst de nog niet ingeplande, nieuwste eerst).
*/
function syncContainersWithCount(count, by) {
    const db = Store.getAll();
    const open = openUnits(db, "container", count.location);

    activeStreams(db).forEach(stream => {
        const wanted = count.values[stream.id]?.full || 0;
        const present = open.filter(u => u.streamId === stream.id);

        if (wanted > present.length) {
            for (let i = present.length; i < wanted; i++) {
                Store.addUnit(newContainer({
                    location: count.location, material: stream.name, streamId: stream.id,
                    source: "telling", by
                }));
            }
        } else if (wanted < present.length) {
            present
                .sort((a, b) =>
                    (a.status === "gemeld" ? 0 : 1) - (b.status === "gemeld" ? 0 : 1) ||
                    b.reportedAt.localeCompare(a.reportedAt))
                .slice(0, present.length - wanted)
                .forEach(u => Store.updateUnit(u.id, {
                    status: "opgehaald", doneAt: nowIso(), doneBy: `${by} (telling)`
                }));
        }
    });
}

function markUnitDone(id, by) {
    const db = Store.getAll();
    const u = db.units.find(x => x.id === id);
    if (!u) return;
    Store.updateUnit(id, {
        status: "opgehaald",
        doneAt: nowIso(),
        doneBy: by
    });
}

/* =========================================================
   HULPFUNCTIES
   Datum en tijd, tekst veilig maken, melding (toast)
   en het venster (modal).
========================================================= */

"use strict";

const $ = sel => document.querySelector(sel);

function slug(text) {
    return String(text).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function nowIso() {
    return new Date().toISOString();
}

function pad(n) {
    return String(n).padStart(2, "0");
}

function dateKey(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(key, days) {
    const [y, m, d] = key.split("-").map(Number);
    return dateKey(new Date(y, m - 1, d + days));
}

const DAY_NAMES = ["zo", "ma", "di", "wo", "do", "vr", "za"];

function fmtDate(key) {
    if (!key) return "";
    if (key === dateKey()) return "vandaag";
    if (key === addDays(dateKey(), 1)) return "morgen";
    if (key === addDays(dateKey(), -1)) return "gisteren";
    const [y, m, d] = key.split("-").map(Number);
    return `${DAY_NAMES[new Date(y, m - 1, d).getDay()]} ${pad(d)}-${pad(m)}`;
}

function fmtTime(iso) {
    const d = new Date(iso);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmtDateTime(iso) {
    if (!iso) return "";
    return `${fmtDate(dateKey(new Date(iso)))} ${fmtTime(iso)}`;
}

function hoursSince(iso) {
    return (Date.now() - new Date(iso).getTime()) / 36e5;
}

function sinceText(iso) {
    const h = hoursSince(iso);
    if (h < 1) return "minder dan een uur";
    if (h < 24) return `${Math.floor(h)} uur`;
    const d = Math.floor(h / 24);
    return d === 1 ? "1 dag" : `${d} dagen`;
}

function esc(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function num(value) {
    const n = Number(String(value ?? "").replace(",", "."));
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}


/* ---------- Melding onderin ---------- */

function toastMessage(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastMessage.timer);
    toastMessage.timer = setTimeout(() => toast.classList.remove("show"), 3000);
}


/* ---------- Venster ---------- */

function openSheet(html) {
    const card = $("#sheetCard");
    card.innerHTML = `<button class="modal-close" type="button" data-action="close-sheet" aria-label="Sluiten">×</button>${html}`;
    $("#sheet").classList.remove("hidden");
    const first = card.querySelector("input:not([type=radio]), select, textarea");
    if (first) setTimeout(() => first.focus(), 50);
}

function closeSheet() {
    $("#sheet").classList.add("hidden");
    $("#sheetCard").innerHTML = "";
}

function sheetOpen() {
    return !$("#sheet").classList.contains("hidden");
}

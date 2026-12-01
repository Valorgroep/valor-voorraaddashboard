/* =========================================================
   INSTELLINGEN
   Vaste waarden van de app. Afvalstromen en grenzen kan
   kantoor later aanpassen onder Beheer.
========================================================= */

"use strict";

const APP_VERSION = 4;

const LOCATIONS = ["Uden", "Sittard"];

const DEFAULT_STREAMS = [
    "Bouw en Sloop", "Bedrijfsafval", "Bedrijfsafval grof voor Sittard",
    "Bedrijfsafval grof voor ARN", "Technisch niet verbrandbaar", "Volumineus afval",
    "A-Hout", "B-Hout", "C-Hout", "Vloerbedekking", "Vloerbedekking Zwart",
    "Metalen", "Tempex", "Huisvuil", "GFT", "PMD", "Karton", "Papier Bont",
    "Vlak glas", "Groen glas", "Bruin glas", "Wit glas", "Bont glas",
    "Folie Bont", "Folie Blank", "Big Bags"
];

const DEFAULT_MATERIALS = ["Dakleer", "Gipsplaten", "Asfalt"];

const DEFAULT_ORANGE = 100;      // m³ op vloer: plannen
const DEFAULT_RED = 300;        // m³ op vloer: urgent

const FLOOR_STEP = 5;           // + en − bij "op vloer" in m³
const CONTAINER_LONG_DAYS = 2;  // volle container staat te lang: rood


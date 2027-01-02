// record-art.mjs — Records, die sich den Namen eines Spieler-Items nur leihen.
//
// Neben dem Item, das ein Spieler kauft, findet oder anzieht, fuehrt das Spiel
// Records fuer Referenz und Test, Vorlagen, KI-Ausruestung, Schadensmodelle,
// unsichtbare Platzhalter und Requisiten, oft unter genau demselben Anzeigenamen. Ihre Werte
// sind nicht die des Items: „BR-2 Shotgun" zeigte bis 29.11.2026 den Record
// vlk_spewgun_ballistic_reference mit 95.000 Schaden und 99.999 Schuss statt
// behr_shotgun_ballistic_01 mit 8 Kugeln zu je 11.
//
// Regel: Ein solcher Record vertritt eine Seite nie, solange es unter dem Namen
// einen Spieler-Record gibt (scripts/datamine-items.mjs), und seine Werte zaehlen
// nicht gegen die Seite (verify:item-spieldaten [6]). Erkannt wird er allein am
// Dateinamen des Records; jede Marke steht hier mit ihrem Grund.

/** [Muster auf den Dateinamen, Grund] */
export const NICHT_SPIELER = [
  [/_reference(?:[_.]|$)/i, 'Referenz-Record'],
  [/_template(?:[_.]|$)/i, 'Vorlage'],
  // auch angehaengt: behr_binoculars_01_fakeoptic (die Optik des Fernglases
  // unter dem Namen „EE16 (16x Telescopic)"), …_mounted_s1_fakehologram
  [/_fake/i, 'Platzhalter'],
  // auch mit Geschlecht davor: m_invisible_jetpack, f_invisible_jetpack („Intrepid-OS")
  [/(?:^|_)invisible_/i, 'unsichtbarer Platzhalter'],
  [/_dmg_/i, 'Schadensmodell'],
  [/_ai_exclusive(?:[_.]|$)/i, 'nur fuer KI'],
  [/_fps_balance(?:[_.]|$)/i, 'Abgleich-Record'],
  [/_ea_elim(?:[_.]|$)/i, 'Record eines Spielmodus (Elimination)'],
  // Fernansicht der Javelin-Geschuetze (M9A S7/S9): ohne Feuerart, die
  // ballistische ohne Munitionsart — feuert nicht, eigene Werte zeigte nur
  // eine eigene Ausfuehrung ohne Kadenz (03.12.2026)
  [/_lowpoly(?:[_.]|$)/i, 'Fernansicht-Modell ohne Feuerart'],
  // Deko mit geliehenem Namen (dieselben Marken wie JUNK_FILE in scripts/datamine-items.mjs)
  [/_pob_/i, 'Requisite'],
  [/_hologram/i, 'Hologramm'],
  [/_generic/i, 'Requisite'],
  // 5.0 (22.12.2026): im Level platzierte Fallen unter
  // scitem/gameplayinteractables/ (gpi_tripmine_laser_behr unter dem Namen
  // „ADO-5 Laser Mine"): ausgeloest ueber TriggerableDevices, ohne
  // Minen-Komponente und ohne Tag; kein Item, das ein Spieler traegt.
  [/^gpi_/i, 'im Level platzierte Falle'],
];

/** Grund, warum der Record kein Spieler-Item ist, sonst null. */
export function nichtSpieler(datei) {
  const d = String(datei || '').replace(/^.*[\\/]/, '');
  for (const [rx, grund] of NICHT_SPIELER) if (rx.test(d)) return grund;
  return null;
}

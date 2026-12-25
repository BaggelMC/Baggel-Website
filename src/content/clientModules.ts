// Modules of the Baggel Client, shown on /client.
// Source: https://github.com/Phantom8174/baggel-releases#alle-56-module
export type ClientModule = { name: string; description: string };
export type ClientModuleGroup = { name: string; modules: ClientModule[] };

export const clientModules: ClientModuleGroup[] = [
  {
    name: "HUD",
    modules: [
      { name: "FPS", description: "Bilder pro Sekunde" },
      { name: "CPS", description: "Klicks pro Sekunde" },
      { name: "Keystrokes", description: "Gedrückte Tasten und Maustasten" },
      { name: "Koordinaten", description: "Position und Blickrichtung" },
      { name: "Rüstung", description: "Rüstung und Haltbarkeit mit Warnung" },
      { name: "Effekte", description: "Trank-Effekte mit Restzeit" },
      { name: "Ping", description: "Verbindung zum Server in ms" },
      { name: "Uhr", description: "Aktuelle Uhrzeit" },
      { name: "Server-IP", description: "Auf welchem Server du bist" },
      { name: "Geschwindigkeit", description: "Blöcke pro Sekunde" },
      { name: "Sättigung", description: "Sättigung und Vorschau beim Halten von Essen" },
      { name: "WAILA", description: "Was du gerade anschaust" },
      { name: "Custom F3", description: "Kompakte Debug-Anzeige mit wählbaren Zeilen" },
      { name: "Pack-Anzeige", description: "Aktives Ressourcenpaket" },
    ],
  },
  {
    name: "PvP",
    modules: [
      { name: "Attack-Indicator", description: "Abklingzeit deines Schlags am Fadenkreuz" },
      { name: "Totem-Zähler", description: "Deine Totems und verbrauchte Totems anderer Spieler" },
      { name: "Kombo-Zähler", description: "Treffer in Folge, ohne selbst getroffen zu werden" },
      { name: "Reach-Anzeige", description: "Entfernung deines letzten Treffers" },
      { name: "Cooldowns", description: "Abklingzeit von Perle, Schild, Goldapfel und mehr" },
      { name: "Item-Zähler", description: "Zählt ausgewählte Items im Inventar" },
    ],
  },
  {
    name: "Optik",
    modules: [
      { name: "Zoom", description: "Heranzoomen mit C, Stufe per Mausrad" },
      { name: "Fullbright", description: "Alles hell, auch in Höhlen und nachts" },
      { name: "Animationen", description: "View Bobbing, Hurtcam und mehr abschalten oder im Tempo ändern" },
      { name: "FOV-Changer", description: "Sichtfeld-Effekte von Sprint, Speed und Bogen anpassen" },
      { name: "Fog-Customizer", description: "Nebel je Umgebung einstellen" },
      { name: "Hitboxen", description: "Immer sichtbar, mit eigenen Farben" },
      { name: "Nametags", description: "Eigener Name in der Third-Person, Größe der Namen" },
      { name: "Partikel", description: "Jeder Typ an oder aus, mit Menge und Größe" },
      { name: "Block-Overlay", description: "Auswahl-Umriss mit Farbe, Dicke und Füllung" },
      { name: "Texture Tweaks", description: "Durchsichtige Inventare, Item-Größen, Schild, Feuer und Overlays" },
      { name: "Skin", description: "Eigener Skin mit Editor" },
      { name: "Capes", description: "Baggel-Capes bei dir und anderen, mit Stoff-Physik" },
      { name: "Damage Tint", description: "Roter Bildschirmrand bei wenig Leben" },
      { name: "Treffer-Farbe", description: "Farbe und Stärke der Färbung bei Treffern" },
      { name: "Motion Blur", description: "Bewegungsunschärfe" },
    ],
  },
  {
    name: "Welt",
    modules: [
      { name: "Wegpunkte", description: "Mit Lichtstrahl und Todespunkt, per Chat teilbar" },
      { name: "Blockmarker", description: "Geheime Eingänge, Kisten und Fallen markieren" },
      { name: "Explosions-Countdown", description: "Restzeit über TNT und Creepern" },
      { name: "Time Changer", description: "Eigene Tageszeit oder Zeitraffer, nur bei dir sichtbar" },
      { name: "Weather Changer", description: "Klar, Regen, Gewitter oder Schnee, nur bei dir sichtbar" },
    ],
  },
  {
    name: "Chat, Sound und Steuerung",
    modules: [
      { name: "Chat", description: "Unendlicher Verlauf, Zeitstempel, Stapeln, Erwähnungen und Filter" },
      { name: "Sound-Mixer", description: "Jeden Sound einzeln leiser oder lauter" },
      { name: "Toggle Sprint", description: "Sprint-Taste drücken statt halten" },
      { name: "Auto-Text", description: "Nachricht oder Befehl per Taste senden" },
      { name: "Freelook", description: "Kamera frei drehen, nur wo erlaubt" },
      { name: "Creative Flight", description: "Fliegen im Kreativmodus mit bis zu 3000 Blöcken pro Sekunde" },
    ],
  },
  {
    name: "Menüs",
    modules: [
      { name: "Fadenkreuz", description: "Eigenes Fadenkreuz mit Pixel-Editor" },
      { name: "Hauptmenü & Look", description: "Eigenes Hauptmenü mit Diashow und Schnellbeitritt" },
      { name: "GUI-Größen", description: "Stufenlose Größe für Inventare, Menüs und Hotbar" },
      { name: "Scoreboard", description: "Zahlen ausblenden, Größe, Position und Hintergrund" },
      { name: "Tab-Liste", description: "Ping als Zahl, Köpfe, Kopf- und Fußzeile, Größe" },
      { name: "Bossbar", description: "Ausblenden, verkleinern oder verschieben" },
      { name: "Titel & Untertitel", description: "Größe und Position, Actionbar ausblenden" },
      { name: "Shulker-Vorschau", description: "Inhalt von Shulker-Kisten und Endertruhe im Tooltip" },
      { name: "Screenshots", description: "Galerie im Spiel, Strg + F2 kopiert das Bild" },
      { name: "Fair-Play", description: "Schaltet Funktionen ab, die ein Server verbietet" },
    ],
  },
];

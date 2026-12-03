# Browsergame – Prototyp

Erster spielbarer Prototyp: Planetenübersicht, Gebäude und Forschung (GN-Techbaum), Kampfsystem mit Feuerverteilung (nach Galaxy-Network),
Bergbauroboter mit Kapern (Autolykos gegen Patroklos), Galaxien, NPCs, Testspieler
und eine vorspulbare Zeit.

- **Starten:** `index.html` im Browser öffnen. Details in [ANLEITUNG.md](ANLEITUNG.md).
- **Alle Zahlen:** `spiel/config.js`
- **Platzhalter und offene Deutungen:** [OFFENE-FRAGEN.md](OFFENE-FRAGEN.md)
- **Prüfungen:** `node tests/tests.js`

## Aufbau

| Datei | Inhalt |
|---|---|
| `spiel/config.js` | Alle Zahlen und Einheiten |
| `spiel/techbaum.js` | Gebäude und Forschungen mit Voraussetzungen |
| `spiel/kampf.js` | Kampftick mit Feuerverteilung und Kapern |
| `spiel/spiel.js` | Spieler, Galaxien, Bau, Flotten, Tick, NPCs |
| `spiel/oberflaeche.js`, `spiel/stil.css`, `index.html` | Oberfläche |
| `tests/tests.js` | Automatische Prüfungen |

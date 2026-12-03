# Unterlagen digital

Bescheinigungen fotografieren oder als PDF einfügen, automatisch benennen
(`TNB_Jahr_Name der Bescheinigung_NachnameNummer_Vorname.pdf`, z. B. `TNB_2026_RS Fortbildung_Mustermann9_Maximilian.pdf`; ohne Nummer `..._Mustermann_Maximilian.pdf`) und per eigenem Mail-Programm
an GL 13, die zuständige Direktion und den Teamleiter schicken. Außerdem: „Nur melden“
ohne Dokument (z. B. Maschinistenfortbildung, Teamleitersitzung).

## Datenschutz
- Alles läuft auf dem Handy: Zuschneiden, PDF erstellen, Texterkennung, PDF lesen.
- Die App lädt nur ihre eigenen Dateien. Eine Sicherheitsregel in `index.html` verbietet
  Verbindungen zu fremden Adressen.
- Im Code steht keine einzige E-Mail-Adresse. Jeder trägt die Empfänger bei der Einrichtung selbst ein.
- Gespeichert wird auf dem Handy: die Einrichtung (Name, Nr., Direktion, Adressen, Bereiche)
  und das Archiv (angefangene Dokumente mit Fotos, versendete als fertiges PDF).
  Das Archiv liegt nur im Browser-Speicher des Handys und lässt sich dort einzeln oder komplett löschen.
- Verschickt wird ausschließlich über das Mail-Programm des Kollegen.

## Veröffentlichen (einmalig)
Die App braucht eine https-Adresse, damit man sie installieren kann. Hochgeladen wird
nur dieser Ordner `app/` (das Programm), keine Daten.
1. Ordnerinhalt bei einem Anbieter für statische Seiten hochladen (z. B. GitHub Pages,
   Cloudflare Pages oder ein Server der Stadt).
2. Adresse am Handy öffnen → Teilen → „Zum Home-Bildschirm“ (iPhone) bzw.
   Menü → „App installieren“ (Android).

## Nach Änderungen
In `app.js` (`APP_VERSION`, `APP_STAND`) **und** in `sw.js` (`V`) die Versionsnummer erhöhen.
Die Handys laden die neue Version beim nächsten Öffnen mit Internet und zeigen
„Neue Version … geladen“. Die Nummer steht unten auf dem Startbildschirm.

## Bausteine
- `vendor/tesseract/` – Texterkennung (Tesseract.js 5, deutsches Sprachpaket), übernommen aus der Holzrechner-App
- `vendor/pdfjs/` – PDF-Leser (pdf.js, Mozilla), übernommen aus der Holzrechner-App
- PDF-Erstellung, Zuschneiden und Blatterkennung sind selbst geschrieben (`pdf.js`, `scan.js`).

## Lokal testen
Im Projektordner liegt `.claude/launch.json`. Weil der Testserver nicht direkt im
iCloud-Ordner laufen darf, wird `app/` vorher in einen Arbeitsordner kopiert.

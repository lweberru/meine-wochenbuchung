# Eigenständige Mac-App

**Meine Wochenbuchung 0.2.0** läuft als lokale macOS-Anwendung und steuert den normalen Google Chrome über Apple Events. Eine Chrome-Erweiterung, ein Debug-Port, ein Server und zusätzliche Laufzeitpakete sind nicht erforderlich. Die Erweiterung im Stammverzeichnis bleibt als alternative Variante erhalten.

## Starten

1. Das macOS-ZIP aus den [Releases](https://github.com/lweberru/meine-wochenbuchung/releases) entpacken und **Meine Wochenbuchung.app** in den eigenen Ordner `Programme` verschieben.
2. In Google Chrome unter **Darstellung → Entwickler → JavaScript von Apple Events erlauben** aktivieren. Wenn eine Unternehmensrichtlinie dies verbietet, muss die IT die Nutzung erlauben.
3. App öffnen. Bei der macOS-Abfrage den gewünschten Zugriff der App auf Google Chrome erlauben. Die Einstellung ist später unter **Systemeinstellungen → Datenschutz & Sicherheit → Automation** erreichbar.
4. **Chrome verbinden** drücken. Falls erforderlich im geöffneten Portal anmelden und danach erneut verbinden. Die App verwendet einen eigenen Tab für das Zeitformular, weil dieses in der Portal-Startseite auf einer anderen Domain eingebettet ist.
5. Woche auswählen, tatsächliche Zeiten prüfen, **Vorschau prüfen**, anschließend **Fehlende Zeiten buchen**.

Der bereitgestellte lokale Build ist für **Apple Silicon (arm64), ab macOS 12**. Er ist lokal signiert, nicht mit einem Apple-Developer-Zertifikat signiert oder notarisiert. Unternehmensrichtlinien können solche Apps blockieren. Quellcode und Build-Skript sind vollständig enthalten; eine öffentliche Distribution mit Developer-ID und Notarisierung ist ein gesonderter Schritt.

## Funktionen

- Diese/letzte Woche, Tagesauswahl, vier frei einstellbare Ereignisse pro Tag.
- Standard: 8,5 Nettoarbeitsstunden Mo–Do und 6 am Freitag.
- Gemeinsame Verschiebung aller Zeiten eines ungebuchten Tages um maximal die eingestellte Varianz. Tages- und Wochensumme bleiben erhalten. Wiederholtes Erzeugen addiert die Varianz nicht auf.
- Gespeicherte Teilbuchungen automatisch übernehmen und sperren. Fehlende Ereignisse ergänzen; auf bereits teilweise gebuchten Tagen keine zusätzliche Varianz.
- Widersprüchliche Teilbuchungen und Doppelungen stoppen den Vorgang.
- Vorschau ist vor jeder Buchung Pflicht; Änderungen machen die Freigabe ungültig.
- Zukunftssperre mit Zeitzone Europe/Berlin, auch unmittelbar vor dem Sichern und Bestätigen.
- Bestehende Prüfungen für Tagesarbeitszeit, Pausen und Ruhezeit. Ausnahmen bleiben beim Start ausgeschaltet und benötigen eine Begründung. Grenzen der Prüfung siehe [Hauptdokumentation](../README.md#arbeitszeitprüfungen-und-grenzen).
- Direkt vor jedem einzelnen Ereignis erneut nach bereits gespeicherten Ereignissen suchen. Bestätigungsdialog auf Datum, Ereignistyp und Zeit prüfen. Jede Speicherung im Portal nachlesen und abschließend die ganze gewählte Woche kontrollieren.
- **Stoppen** unterbricht weitere Schritte. Bereits bestätigte Buchungen bleiben bestehen. Bei einer unklaren Antwort wird nichts automatisch erneut abgesendet: zunächst wieder die Vorschau ausführen.
- Entwurf und Vorlage bleiben nach dem Schließen erhalten. Ein laufender Auftrag muss vor dem normalen Beenden abgeschlossen oder gestoppt werden.

Chrome und der Formular-Tab müssen während des Laufs geöffnet bleiben. Das Portal nicht gleichzeitig manuell bearbeiten und nicht parallel über die Erweiterung buchen. Nach einer Neuanmeldung oder einem Neuladen **Chrome verbinden** und die Vorschau erneut prüfen. Zeitvorschläge immer mit den tatsächlich geleisteten Zeiten abgleichen.

## Lokale Daten

Nur Vorlage und Entwurf werden in `~/Library/Application Support/Meine Wochenbuchung/settings.json` gespeichert (Dateirechte `0600`, Verzeichnis `0700`). Dazu gehören die eingegebenen Zeiten. Ausnahmeschalter, Ausnahmebegründung, Vorschaufreigabe und laufende Aufträge werden nicht dauerhaft gespeichert.

Passwörter und Cookies bleiben in Chrome. Die temporäre Formular-URL wird nur im Arbeitsspeicher verarbeitet und weder protokolliert noch gespeichert. Die App hat keinen eigenen Netzwerkdienst und sendet nichts an Google Apps Script oder einen anderen Backend-Dienst. Das lokale App-Fenster kann keine externen Seiten laden. Das Repository enthält keine Sitzungsdaten und keine persönlichen Zeitbuchungsexporte.

## Selbst bauen

Voraussetzungen: macOS, Xcode Command Line Tools mit Swift sowie Python 3. Keine Paketinstallation nötig.

```sh
./macos/build.sh
open "macos/build/Meine Wochenbuchung.app"
```

Das ZIP entsteht unter `macos/build/Meine-Wochenbuchung-macOS-0.2.0.zip`. Standardmäßig wird für die Architektur des Build-Macs gebaut. Optional lässt sich `WEEKBOOK_ARCHS="arm64 x86_64"` setzen, falls die installierte Apple-Toolchain beide Architekturen unterstützt. Der Build im Release wurde auf Apple Silicon erstellt.

## Tests

```sh
python3 -m unittest discover -s macos/tests -v
"macos/build/Meine Wochenbuchung.app/Contents/MacOS/Wochenbuchung" \
  --ui-tests "$PWD/macos/tests/ui-tests.js"
# Optional mit Node.js: echte Adapterlogik gegen simuliertes SAP/DOM
node macos/tests/agent-tests.js \
  "macos/build/Meine Wochenbuchung.app/Contents/Resources/portal-agent.js"
```

Die UI-Tests laufen im echten WKWebView der App, ersetzen aber den Portaltransport vollständig durch eine Simulation. Sie prüfen unter anderem alle 16 Teilbuchungskombinationen bei drei Stundenwerten, wiederholte Varianz, Stunden- und Pausenregeln, Zukunftssperre, Vorschau, 19 fehlende Ereignisse einer teilgebuchten Woche, Wiederanlauf, Doppelungen und Stoppen. Die Adaptertests prüfen SAP-Feldübernahme, übereinstimmende/abweichende Bestätigungen, bereits vorhandene Ereignisse, unklare Speicherung, Zukunftssperre und Abbruch.

Rein lesende Integrationstests mit dem angemeldeten echten Chrome:

```sh
"macos/build/Meine Wochenbuchung.app/Contents/MacOS/Wochenbuchung" --read-only-probe
"macos/build/Meine Wochenbuchung.app/Contents/MacOS/Wochenbuchung" --read-only-week 2026-11-30
```

Der Wochen-Test gibt ausschließlich Ereignisanzahl und Anzahl unterschiedlicher Typen aus; er schreibt keine Buchungen. Der Live-Test für 30.11.–04.12.2026 erkannte alle fünf Tage mit jeweils vier verschiedenen Ereignistypen. Die installierte App hat außerdem die vollständige Vorschau der leeren Woche 07.–11.12.2026 erfolgreich durchlaufen. Ein App-Neustart stellte den Entwurf einschließlich fünf Minuten Varianz wieder her und verwarf die Vorschaufreigabe. Neue echte Buchungen wurden mit der Mac-App für diesen Release nicht abgesendet. Die letzte vollständige reale Buchung wurde mit der Erweiterung getestet; der neue Apple-Events-Transport wurde rein lesend geprüft.

## Aufbau

- `App.swift`: App-Fenster, lokale Speicherung, begrenzte Nachrichtenbrücke, Apple-Events-Transport und Verbindungsaufbau.
- `bridge.js`: asynchrone Verbindung vom lokalen App-Fenster zu Swift.
- `agent-runtime.js`: Auftragszustand und direkter Zugriff auf die SAP-Steuerelemente im Formular-Tab.
- `generate.py`: erzeugt App-Oberfläche und Portaladapter aus der bestehenden `panel.js`, damit Buchungsregeln und Portalverhalten gemeinsam gewartet werden.
- `Icon.swift`: lokal gezeichnetes App-Symbol.
- `build.sh`: App-Bundle bauen, lokal signieren und ZIP erstellen.

Apple Events führen JavaScript in einer isolierten Umgebung aus. Ein kurzlebiges Script-Element vermittelt den Zugriff auf das SAP-Modell im normalen Seitenkontext und wird sofort entfernt. Browser-Schutzfunktionen und Content Security Policy werden nicht abgeschaltet. Falls eine spätere Portalrichtlinie diesen Zugriff blockiert, stoppt die App mit einer Fehlermeldung. Änderungen an SAP-Elementen können weiterhin Anpassungen des Adapters erfordern.

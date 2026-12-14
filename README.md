# Meine Wochenbuchung

Lokale Wochenbuchung für das angemeldete SAP-Zeitportal:

- **[Eigenständige Mac-App 0.2.0](macos/README.md)** für den normalen Google Chrome über Apple Events, ohne Erweiterung. [Download und Releases](https://github.com/lweberru/meine-wochenbuchung/releases).
- Chromium-Erweiterung **0.1.16** im Stammverzeichnis als alternative Variante.

Die folgenden Abschnitte beschreiben die Erweiterung; Installation, Datenschutz und Tests der Mac-App stehen in der [Mac-Anleitung](macos/README.md).

![Screenshot der Wochenbuchung](docs/wochenbuchung.png)

*Screenshot der Erweiterung während der Prüfung vorhandener Buchungen.*

## Funktionen

- Start über das Erweiterungssymbol von jeder Seite: vorhandenen Portal-Tab wiederverwenden oder einen neuen öffnen, zu „Meine Zeitbuchungen“ navigieren und den Dialog nach dem Laden automatisch öffnen. Anmeldung erfolgt weiterhin im Portal.
- Wochenvorlage für Montag bis Freitag und bearbeitbare Zeiten pro Tag.
- „Letzte Woche“, „Diese Woche“ und Link zur Portal-Startseite.
- Nettoarbeitsstunden Mo–Do und Fr direkt neben der Varianz; „Stunden übernehmen“ berechnet das Arbeitsende aus Beginn und Pausenlänge. Bestehende gespeicherte Vorlagen bleiben erhalten.
- Einzelne Tage überspringen und eigene Vorlage lokal speichern.
- Aktuellen Entwurf automatisch lokal wiederherstellen: Woche, Tageszeiten, Tagesauswahl, Stundenwerte und Varianz. Vorschau und Buchungsfreigabe werden erneut geprüft; Ausnahmen bleiben deaktiviert.
- Optionale Zeitvorschläge mit ±0–30 Minuten Varianz: Alle vier Zeiten eines Tages verschieben sich gemeinsam. Tagesdauer, Pausenlänge und Wochensumme bleiben konstant. Wiederholtes Erzeugen addiert die Verschiebung nicht auf.
- Vorschau liest vorhandene Ereignisse und ergänzt nur fehlende, passende Buchungen. Gespeicherte Zeiten werden vor Vorschlägen und Vorschau automatisch in den Entwurf übernommen und dort schreibgeschützt. Bei Doppelungen wird gestoppt. Auf teilgebuchten Tagen bleibt die Varianz aus; fehlende Anfangs-/Endzeiten werden nach Möglichkeit aus dem Stundenwert berechnet. Widersprechen feste Portalzeiten dem Stundenwert, wird keine Zeit überschrieben und eine Meldung angezeigt.
- Erfasst Kommen, Beginn Pause, Ende Pause und Gehen über die ausführliche Erfassung und kontrolliert gespeicherte Ereignisse anschließend im Portal.
- Berücksichtigt asynchrones Laden und erneutes Öffnen bereits ausgewählter Tage.
- Stoppschaltfläche unterbricht weitere Schritte; bereits gespeicherte Ereignisse bleiben bestehen.

Zeitvorschläge müssen vor dem Buchen mit den tatsächlich geleisteten Zeiten abgeglichen werden.

## Installation

1. Repository herunterladen oder klonen.
2. In Chromium `chrome://extensions` öffnen und Entwicklermodus aktivieren.
3. **Entpackte Erweiterung laden** wählen und den Repository-Ordner mit `manifest.json` auswählen.
4. Erweiterungssymbol auf einer beliebigen Seite anklicken und den einmaligen Zugriff auf das Portal und das eingebettete Zeitformular erlauben.
5. Falls nötig im Portal anmelden. Die Erweiterung öffnet „Meine Zeitbuchungen“ und anschließend den Buchungsdialog.

Kein Build-Schritt, keine Paketinstallation und kein eigener Server erforderlich.

## Benutzung

1. **Letzte Woche** oder ein Datum der gewünschten Woche auswählen.
2. Tatsächliche Zeiten pro Tag prüfen; freie Tage abwählen.
3. Optional Varianz eingeben und Zeitvorschläge erzeugen, anschließend abgleichen.
4. **Vorschau prüfen** und die fehlenden Ereignisse kontrollieren.
5. **Fehlende Zeiten buchen** anklicken und auf die Abschlussmeldung warten.

Browserfenster während des Laufs geöffnet lassen. Nach Abbruch zuerst erneut die Vorschau prüfen; keine Ereignisse blind erneut eintragen.

Standard ohne gespeicherte Vorlage: Mo–Do 8,5 Nettoarbeitsstunden (08:00–17:15, Pause 12:00–12:45); Fr 6 Nettoarbeitsstunden (08:00–14:30, Pause 12:00–12:30). Dezimalstunden: 8,5 entspricht 8 Stunden 30 Minuten. „Stunden übernehmen“ wendet die Zielwerte bewusst auf die angezeigte Woche an; „Zeitvorschläge erstellen“ berücksichtigt die aktuellen Stundenfelder direkt, auch ohne vorheriges „Stunden übernehmen“. Die Varianz erhält die gewünschte Nettoarbeitsdauer. Heutige Ereignisse sind erst ab ihrem jeweiligen Zeitpunkt zulässig. Enthält die Auswahl zukünftige Ereignisse, wird die Buchung vorab blockiert.

## Arbeitszeitprüfungen und Grenzen

Standardprüfungen nach ArbZG §§ 3–5: Pausenabschnitt mindestens 15 Minuten, mindestens 30 Minuten Pause bei mehr als sechs bis neun Arbeitsstunden bzw. 45 Minuten bei mehr als neun Stunden, höchstens sechs Stunden ohne Pause, höchstens zehn Stunden Tagesarbeitszeit und mindestens elf Stunden Ruhezeit zwischen ausgewählten Tagen.

**Ausnahmen erlauben** ist zunächst aus und wird nicht dauerhaft gespeichert. Eine Begründung ist Pflicht; Regelabweichungen bleiben in der Vorschau sichtbar. Der Schalter ist keine rechtliche Genehmigung.

Die Prüfung ist keine vollständige Rechtsprüfung: Insbesondere langfristiger Ausgleich bei Arbeit über acht Stunden, weitere Arbeitgeber, Feiertage und angrenzende Wochen sind nicht vollständig abgedeckt. Eine Pause pro Tag wird unterstützt. Zukunftsbuchungen sind immer gesperrt, auch bei aktivierten Ausnahmen. Datum und Uhrzeit werden in Europe/Berlin verglichen, in der Vorschau sowie vor dem Sichern und Bestätigen. Enthält ein ausgewählter Tag noch zukünftige Ereignisse, bleibt die gesamte Wochenbuchung gesperrt; den Tag abwählen oder später buchen.

## Datenschutz

Keine Passwörter, Tokens, Cookies, Sitzungsdaten oder persönlichen Zeitbuchungsexporte sind Bestandteil dieses Repositories. Anmeldung erfolgt direkt im Portal. Die Erweiterung speichert die Wochenvorlage und den letzten Wochenentwurf mit eingegebenen Zeiten über `chrome.storage.local`; sie sendet keine Daten an einen eigenen Server und verwendet keine externen Bibliotheken.

Berechtigungen: `storage`, `activeTab`, `scripting`; optional gezielter Zugriff auf das Portal und das eingebettete Formular. Die Portal-Hostnamen sind Konfiguration und keine Zugangsdaten. Fehler werden lokal in der Erweiterungskonsole angezeigt.

## Technik und Wartung

- `manifest.json`: Manifest V3 und Berechtigungen.
- `background.js`: Start per Symbol, gezielte Berechtigungsabfrage und Fehleranzeige.
- `panel.js`: Oberfläche, Prüfungen und DOM-basierter Portaladapter.

Der Adapter ist auf das konfigurierte Portal zugeschnitten. Änderungen an SAP-Elementen, Beschriftungen oder Ladeverhalten können Anpassungen erfordern. Nach Änderungen zunächst die Vorschau testen. Echte Buchungen verändern Personalzeitdaten.

Der Buchungslauf wurde im Zielportal mit einer vollständigen Woche getestet; alle 20 Ereignisse wurden anschließend unabhängig kontrolliert. Die Syntax wurde geprüft. Es existiert bislang keine automatisierte Browser-Test-Suite.

# RestoreLab

[Neustart vergleichen](https://onur160903.github.io/RestoreLab/?lang=de#service) · [Dateiprüfung öffnen](https://onur160903.github.io/RestoreLab/?case=changed&lang=de) · [English](README.md) · [Tests für Windows und Linux](https://github.com/Onur160903/RestoreLab/actions/workflows/checks.yml)

**Fünf Dateien stimmen, der Renndienst startet und trotzdem ist der Rundenrekord weg.** RestoreLab zeigt an einem kleinen Rennspiel, wie das passieren kann. Mit den mitgelieferten Spieldaten kannst du die Wiederherstellung selbst ausprobieren.

## Neustart des Renndienstes

1. Öffne [die ältere Sicherung](https://onur160903.github.io/RestoreLab/?lang=de&run=stale#service). Auto 04 ist zuletzt **81,050 Sekunden** gefahren. Nach dem Neustart meldet der Dienst wieder **83,420 Sekunden**. Das Backup stammt aus der Zeit vor der Rekordrunde.
2. Klicke auf **Aktuell**. Beide Sicherungen enthalten fünf korrekte Dateien. Nur die neuere enthält den letzten Rekord.
3. Klicke auf **Lückenhaft**. Die Datei für die Straßen fehlt. Die Prüfung stoppt den Neustart, bevor der Dienst eine unvollständige Strecke lädt.

Der obere Punkt markiert die letzte bestätigte Bestzeit. Der untere zeigt die Zeit nach der Wiederherstellung. Auf derselben Skala von 80 bis 84 Sekunden siehst du beim älteren Backup einen Verlust von **2,370 Sekunden**. Beim aktuellen Backup stehen beide Punkte bei 81,050 Sekunden. Ohne Neustart fehlt der zweite Punkt.

Die Webseite zeigt die [gemessenen Ergebnisse](docs/samples/service.json) der Python-Übung. **Lokal testen** zeigt dir die Befehle für den ausgewählten Fall. Du brauchst Git und Python ab 3.11. Zusätzliche Pakete sind für die Übung überflüssig.

```sh
git clone https://github.com/Onur160903/RestoreLab.git
cd RestoreLab
python restorelab.py service
```

| Sicherung | Dateien | Vor dem Stopp | Nach dem Neustart | Rückgabecode |
| --- | --- | --- | --- | --- |
| Aktuell | 5/5 | 81,050 s | 81,050 s | 0 |
| Älter | 5/5 | 81,050 s | 83,420 s | 1 |
| Lückenhaft | 4/5 | 81,050 s | Start blockiert | 1 |

Teste die Fehlerfälle einzeln. Beide schlagen absichtlich mit Rückgabecode 1 fehl. Mit `--json` erhältst du zusätzlich die Daten beider Autos und den Streckenverlauf. Die Zeiten stehen in Millisekunden.

```sh
python restorelab.py service --case stale
python restorelab.py service --case missing
```

### Was passiert dabei auf deinem Rechner?

1. Ein eigener Prozess lädt fünf Beispieldateien und öffnet einen freien Port auf `127.0.0.1`. Das Programm speichert die neue Bestzeit über `POST /records` und liest sie über `GET /race` zurück.
2. Während niemand schreibt, hält das Programm die Prüfsummen separat fest und erstellt eine ZIP-Datei. Im Fall **Älter** passiert das bereits vor der Rekordrunde. Im Fall **Lückenhaft** fehlt `world/roads.csv` in der ZIP-Datei.
3. Das Programm beendet den ersten Prozess, entfernt dessen temporären Spielstand und entpackt die Sicherung in ein neues Verzeichnis. Es vergleicht die Dateien mit den Prüfsummen vom Zeitpunkt der Sicherung.
4. Stimmen die Dateien überein, liest ein neuer Prozess den wiederhergestellten Spielstand. Die nächste HTTP-Abfrage zeigt, ob Strecke, Wetter, Rundenzahl, Reihenfolge der Kontrollpunkte und beide Bestzeiten dem letzten bestätigten Stand entsprechen.

Die Übung räumt ihre temporären Daten auf und beendet die Prozesse automatisch. Sie verwendet nur selbst erzeugte Spieldaten. Ein echter Spielserver, ein Stromausfall oder mehrere gleichzeitige Schreibvorgänge sind damit noch ungeprüft.

## Dateiprüfung

Öffne [Backup C](https://onur160903.github.io/RestoreLab/?case=changed&lang=de), klappe `config/server.ini` auf und wechsle zu **Backup A**. Die Datei hat in beiden Sicherungen 39 Byte. Aus drei Runden wurden aber acht. Schon diese eine Ziffer verändert die SHA-256-Prüfsumme.

Die geöffnete Datei bleibt beim Wechsel aufgeklappt. Wähle jetzt [Backup B](https://onur160903.github.io/RestoreLab/?case=missing&lang=de) und öffne `world/roads.csv`. Der Streckenplan liest die Kontrollpunkte in Metern und die Rundenzahl aus der ZIP-Datei. Drei orange Kreuze markieren die fehlenden Verbindungen. Die gestrichelten Linien zeigen, wo die Straßen im Original verlaufen. Bei einer vollständigen Strecke steht die gepunktete Linie von B nach C für Schotter.

Im Projektordner kannst du drei ZIP-Dateien auf der Festplatte prüfen.

```sh
python restorelab.py demo
```

| Beispiel | Ergebnis | Ursache |
| --- | --- | --- |
| [A](docs/samples/clean.zip) | 5/5 | Alle Dateien stimmen. |
| [B](docs/samples/missing.zip) | 4/5 | Die Straßen fehlen. |
| [C](docs/samples/changed.zip) | 4/5 | Die Rundenzahl hat sich geändert. |

`demo` gilt als erfolgreich, wenn das Programm die beiden eingebauten Fehler erkennt.

## Eigene ZIP prüfen

1. Nimm einen bekannten, unveränderten Ausgangsordner, hier `race-save`. Halte dessen Prüfsummen vor dem Sichern fest. Wähle dafür eine neue Datei außerhalb des Ordners und bewahre sie getrennt auf.

   ```sh
   python restorelab.py manifest race-save baseline.json
   ```

2. Packe den **Inhalt** von `race-save` in eine ZIP-Datei. Die Pfade in der ZIP müssen auf derselben Ebene wie die Einträge in `baseline.json` beginnen.
3. Prüfe die wiederhergestellten Dateien. Behalte das Original, bis du auch die zugehörige Anwendung getestet hast.

   ```sh
   python restorelab.py check race-save.zip baseline.json --json
   ```

Für einen ersten Test mit den Beispieldaten reicht dieser Befehl.

```sh
python restorelab.py check docs/samples/clean.zip docs/samples/manifest.json --json
```

Der Rückgabecode ist **0** bei Übereinstimmung, **1** bei Abweichungen und **2** bei Eingabe- oder Verarbeitungsfehlern. Geprüft werden Dateipfade und Inhalte. Berechtigungen, leere Ordner, die Echtheit der Referenz und der Start einer fremden Anwendung bleiben offen.

Verwende nur kleine, vertrauenswürdige ZIP-Dateien ohne Verschlüsselung, mit unkomprimierten oder Deflate-komprimierten Einträgen. Die Grenzen liegen bei 72 MiB für die ZIP, 64 MiB entpacktem Inhalt, 1.000 Einträgen einschließlich Verzeichnissen und 1 MiB für die Prüfsummenliste. Ein Pfad darf höchstens 12 Teile und 160 UTF-8-Bytes umfassen. Verknüpfungen und widersprüchliche Pfade sind ausgeschlossen.

## Entwickeln und testen

Die vollständigen Prüfungen brauchen Python ab 3.11 und Node.js ab 22. Starte die Befehle im Projektordner.

```sh
python -B -m unittest -v
python -B restorelab.py demo
python -B restorelab.py service
node --check docs/app.mjs
node --test test_engine.mjs test_service.mjs
python -B fixtures.py --service
git diff --exit-code -- docs/samples
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

`fixtures.py --service` erzeugt die Beispieldateien und die Ergebnisse der drei HTTP-Übungen in `docs/samples` neu. Der anschließende Git-Vergleich sollte keine Änderungen zeigen. Öffne danach die [lokale Dateiprüfung](http://127.0.0.1:8080/?lang=de) oder den [Neustartvergleich](http://127.0.0.1:8080/?lang=de#service). Mit Strg+C beendest du die lokale Webseite.

Der Browser prüft die mitgelieferten ZIP-Dateien im Arbeitsspeicher. Er bietet keinen Upload an. Die Schriften [Archivo](docs/fonts/OFL-archivo.txt) und [IBM Plex Mono](docs/fonts/OFL-ibm-plex-mono.txt) liegen lokal im Projekt und stehen unter der SIL Open Font License 1.1.

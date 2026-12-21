# Sternsinger Verwaltung v85 – Portainer

Webanwendung zur Planung und Verwaltung einer Sternsingeraktion mit Personen, Gruppen, Straßen/Routen, Hausanmeldungen, Helfereinsätzen, Mittagessen, Spenden, Druckcenter, Archiven und Serienbrief-Export.

## Neu in v85

Die **Übersicht** ist der Einstieg für Verwaltung und Superadmins. Das Spendenkonto öffnet wie bisher die Spendenerfassung. Die Spenden-Liveansicht bleibt unverändert.

- **Planungsstand** führt direkt zur passenden gefilterten Liste. Ein fehlendes Einverständnis und eine fehlende Fotoerlaubnis werden getrennt ausgewiesen. Unter **Sternsinger** lassen sich beide Filter kombinieren.
- **Offene Rollen** zeigt für jede unvollständige Gruppe die noch fehlenden Pflichtrollen. Der Sternhüter bleibt optional. Ein Klick auf eine Gruppe öffnet sie direkt.
- **Gruppen & Rollen** durchsucht auch Namen, Straßen und Treffpunkte. Mit **Auswählen** lässt sich eine freie Rolle per Klick oder Antippen besetzen. Für Drag-and-drop kann die **Personenliste** eingeblendet werden.
- Die Übersicht ermittelt offene Arbeit aus der laufenden Aktion. Sie zeigt Personen mit Gruppenrolle ohne Zuordnung, Gruppen ohne Straßen und Helfer ohne Einsatz. Bei aktivierten Hausanmeldungen führt der entsprechende Eintrag zur Zuteilung im Druckcenter.
- Auf kleinen Bildschirmen sind die häufigsten Ziele unten erreichbar. **Menü** öffnet die weiteren Bereiche. Der Wechsel zwischen **Hell** und **Dunkel** steht oben.

### Update von v84 in Portainer

1. Als Superadmin unter **Einstellungen** ein **Vollständiges Backup** herunterladen. Die bisherigen Umgebungsvariablen separat sichern.
2. Den Inhalt des entpackten Projektordners mit `Dockerfile` und `docker-compose.yml` als Build-Kontext verwenden. Im bestehenden Stack den Namen, die bisherigen Umgebungsvariablen und die Zuordnung des vorhandenen Volumes zu `/data` beibehalten.
3. Das Image neu bauen und den Stack aktualisieren. Nach dem Anmelden das Aktionsjahr, die Gruppen und einen vorhandenen Anhang kontrollieren. Für den Wechsel von v84 auf v85 ist kein Datenimport erforderlich.

### Oberfläche und lokale Ressourcen

Die gemeinsamen Farben, Schriften und Bedienelemente stehen in `static/base.css`. Die Verwaltungsansichten verwenden `static/app.css`, `static/workspace.js` und `static/planning.js`. Die Schriften Source Sans 3 und Source Serif 4 sowie die Lucide-Symbole werden lokal ausgeliefert. Die Lizenztexte liegen bei den Dateien im Verzeichnis `static`.

## Mehrfachrollen für Personen

Eine Person kann jetzt mehrere Rollen gleichzeitig übernehmen, ohne doppelt angelegt zu werden. Unterstützt werden:

- Sternsinger
- Begleiter
- Mittagessen
- Helfer

Typische Kombinationen sind damit z. B. **Begleiter + Helfer** oder **Helfer + Mittagessen**.

Beim Anlegen und Bearbeiten können mehrere Rollen ausgewählt werden. Die Person erscheint automatisch in allen passenden Rollenlisten. Helfer-Einsätze funktionieren zusätzlich zur Gruppenrolle; eine Person mit „Helfer + Mittagessen“ kann also Helfertätigkeiten erhalten und zugleich als Mittagessen einer Gruppe zugeordnet werden.

Bestehende Daten bleiben kompatibel: ältere Datensätze mit dem bisherigen Feld `category` werden automatisch als Ein-Rollen-Datensatz weiterverwendet. Neu gespeicherte Datensätze enthalten zusätzlich `roles`.

Auch Serienbrief-Excel, CSV, Drucklisten, Rollen-Zähler, Gruppenzuweisung und Jahreswechsel berücksichtigen Mehrfachrollen. Im Excel-Blatt „Alle Personen“ erscheint jede Person nur einmal mit allen Rollen; in den rollenbezogenen Blättern erscheint sie jeweils dort, wo sie dazugehört.

## Import-Sicherheit

Importe laufen über einen geschützten serverseitigen Importweg. Vor jedem Import wird automatisch ein Archivstand „Sicherung vor Import“ angelegt. Bestehende Archive, Spenden- und Datenschutzdaten werden durch eine Importdatei nicht überschrieben; Archive aus Importdateien werden nur ergänzend übernommen.

## HTTPS

Standardmäßig kann HTTPS erzwungen werden. Für den Betrieb hinter einem Reverse Proxy (z. B. Nginx Proxy Manager, Traefik oder Caddy) sind insbesondere diese Umgebungsvariablen relevant:

```text
FORCE_HTTPS=true
TRUST_PROXY_PROTO=true
SESSION_COOKIE_SECURE=true
APP_BASE_URL=https://sternsinger.example.de
```

Der Reverse Proxy stellt das TLS-Zertifikat bereit und muss `X-Forwarded-Proto: https` korrekt weitergeben. Der Container kann intern weiterhin per HTTP angesprochen werden.

Für lokale Tests ohne TLS kann `FORCE_HTTPS=false` gesetzt werden.

## Docker / Portainer

Der Stack verwendet ein persistentes `/data`-Volume. Nach einem Versionswechsel in Portainer bitte das Image neu bauen und den Browser-Cache einmal hart neu laden.

Wichtig: SMTP-Zugangsdaten, Passwörter und andere Secrets nicht in GitHub einchecken, sondern in Portainer als Environment Variables hinterlegen.


## Personenlisten

Auf breiten Bildschirmen stehen die Angaben nebeneinander in einer Tabelle. Bei wenig Platz erscheinen die Angaben zu jeder Person untereinander mit Feldbezeichnungen. Ein Klick auf den Namen öffnet die Bearbeitung. Erklärungen lassen sich direkt in der Sternsingerliste verwalten.


## Neu in v76 – Helfereinsatz
- Die separate Spalte „Aktionen“ entfällt; Bearbeiten/Löschen befinden sich bei der Aufgabe.
- Unter Helfer → Helfereinsatz zuweisen → Aufgaben verwalten lassen sich Dropdown-Einträge ergänzen und entfernen. „Sonstiges“ bleibt immer verfügbar.
- Entfernen einer Vorlage ändert keine bestehenden Einsätze. Nicht mehr angebotene Aufgaben bleiben auch beim Bearbeiten eines Einsatzes als Freitext erhalten.
- Die Aufgabenliste wird in den serverseitigen Einstellungen gespeichert und beim Jahreswechsel übernommen. Ältere Importe ohne Aufgabenliste behalten die aktuelle Liste.


## Neu in v78 – Titel für Einsatztage
- In der Datumsüberschrift im Helfereinsatzplan lässt sich ein optionaler Titel hinzufügen oder bearbeiten (z. B. „Vorbereitungen“). Ein leeres Feld entfernt den Titel.
- Die Titel gelten pro Datum für alle Helfer und Aufgaben, erscheinen im Gesamt- und persönlichen Einsatzplan sowie in der Liste „Helfer mit Tätigkeiten“.
- Titel werden serverseitig in den Einstellungen gespeichert, mit archiviert und beim Wiederherstellen eines Archivs aus diesem übernommen. Neue Jahresaktionen starten ohne alte Datumstitel. Importe ergänzen fehlende Datumstitel, ohne vorhandene Titel zu überschreiben.


## Einverständniserklärungen vorbereiten (v78)

Im Druckcenter gibt es die Word-Ausgabe fehlender Einverständniserklärungen. Als fehlend gelten aktive Sternsinger ohne gesetztes Häkchen „Einverständnis liegt vor“, auch bei Mehrfachrollen. Bereits bestätigte Papiererklärungen brauchen keinen Scan. Das Aktionsjahr stammt aus der aktiven Aktion (Fallback: Aktionsdatum, Gottesdienstdatum, nächster 6. Januar). Die Originalvorlage liegt in `document_templates/consent.docx` und wird beim Docker-Build mitkopiert. Das gemeinsame DOCX enthält für jedes Kind ein Formular mit Name und, falls vorhanden, Adresse; alle weiteren Felder und Einwilligungen bleiben offen. Die Generierung verändert keine Personen-, Archiv- oder Einwilligungsdaten. Zugriff nur Verwaltung/Superadmin.

Die Word-Bibliothek python-docx wird beim Docker-Rebuild automatisch installiert.

## Neu in v79 – Gestaffelte Kleiderausgabe

Unter **Einstellungen → Zentrale Angaben** Startzeit und Minutenabstand eingeben und auf alle Gruppen anwenden. Bei 16:00 Uhr und 20 Minuten erhalten die ersten drei Gruppen in der Gruppenübersicht Termine um 16:00, 16:20 und 16:40 Uhr. Die Gruppentermine erscheinen auch auf den Laufzetteln. Bei 0 Minuten gilt beim Anwenden für alle Gruppen dieselbe Uhrzeit.

Einzelne Termine lassen sich unter **Termine & Rückgabe** bearbeiten. Beim erneuten Anwenden der zentralen Angaben werden diese Einzeltermine durch den zentralen Zeitplan ersetzt.

## Neu in v80 – Gesamtkarte der Straßen und Routen

Unter **Straßen & Routen → Gesamtkarte öffnen** zeigt eine gemeinsame Karte alle zugeordneten Straßen. Jede Gruppe erhält eine eigene Farbe. Die Legende listet die Zuordnungen je Gruppe und lässt einzelne Gruppen ausblenden, etwa um überlappende Straßen zu prüfen. Die Karte kann wie die einzelnen Gruppenkarten gedruckt werden.

## Neu in v81 – Vollständiges Backup

Unter **Einstellungen → Vollständiges Backup** kann ein Superadmin eine ZIP-Datei herunterladen. Sie enthält eine eigenständige SQLite-Momentaufnahme mit den aktiven Daten, Jahresarchiven, Spenden, Benutzerkonten, serverseitig gespeicherten Einstellungen und dem Audit-Protokoll. Im Ordner `uploads/` liegen die gespeicherten Einverständniserklärungen. `backup-info.json` enthält den Erstellungszeitpunkt und die Anzahl der Anhänge.

Schütze diese ZIP-Datei wie das laufende Datenvolume. Sie enthält personenbezogene Daten, Passwort-Hashes und gegebenenfalls das in der App gespeicherte SMTP-Passwort. Portainer-Umgebungsvariablen, die Compose-Konfiguration und neu erzeugbare Karten-Caches sind separat zu sichern.

### Wiederherstellen mit Portainer

1. Erstelle auf dem Docker-Host ein neues, leeres Datenverzeichnis. Entpacke aus deiner eigenen Backup-ZIP `sternsinger.db` und den Ordner `uploads/` direkt dorthin. Beide gehören auf dieselbe Verzeichnisebene. Der Container braucht Schreibzugriff auf das Verzeichnis.
2. Richte eine separate Sternsinger-Installation derselben oder einer neueren Version mit einem freien Port ein. Binde das neue Verzeichnis in Portainer unter `/data` ein und übernimm die passenden Umgebungsvariablen deiner Installation.
3. Starte die separate Installation. Melde dich mit einem Konto aus dem gesicherten Stand an und prüfe Jahresarchive, Spenden und einige Anhänge. Das bisherige Datenvolume bleibt für den Rückwechsel erhalten.

Der JSON-Import in der App verarbeitet weiterhin Planungsdaten. Vollständige ZIP-Backups werden über das Datenverzeichnis wiederhergestellt.

## Neu in v82 – Fotoerlaubnis und Treffpunkte

Unter **Sternsinger** zeigt der Filter **Ohne Fotoerlaubnis** alle Kinder, für die keine Freigabe erfasst ist. Sie tragen den Hinweis **Keine Fotos** in der Personenliste, der Gruppenansicht und auf den Einsatzblättern. Maßgeblich ist das Häkchen für die Fotoerlaubnis. Das allgemeine Einverständnis wird getrennt erfasst.

Unter **Einstellungen → Treffpunkte** Ort und Uhrzeit eintragen, die gewünschten Gruppen markieren und **Treffpunkt hinzufügen** wählen. Über **Bearbeiten** lassen sich Ort, Uhrzeit und Zuordnungen später ändern. In der Gruppenansicht kann man unter **Treffpunkte zuweisen** weitere Termine auswählen oder abwählen.

Einzel- und Sammeldruck zeigen die zugewiesenen Treffpunkte unter den Straßen in zeitlicher Reihenfolge. Beim Jahreswechsel werden Orte und Uhrzeiten übernommen. Die Gruppen werden für die neue Aktion neu zugewiesen.

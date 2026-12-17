# Sternsinger Verwaltung v80 – Portainer

Webanwendung zur Planung und Verwaltung einer Sternsingeraktion mit Personen, Gruppen, Straßen/Routen, Hausanmeldungen, Helfereinsätzen, Mittagessen, Spenden, Druckcenter, Archiven und Serienbrief-Export.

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


## v75 – Tablet-Personenlisten
- Personenlisten wechseln bis 1180 px automatisch in eine vollständige Kartenansicht.
- iPad Querformat: zwei Karten nebeneinander; Hochformat/Handy: eine Karte.
- Alle Felder bleiben sichtbar, ohne horizontales Scrollen oder abgeschnittene Spalten.


## v75
- Dateiname der Einverständniserklärung wird in den Personenlisten nicht mehr angezeigt.
- Upload-Aktionen erscheinen auf großen Bildschirmen mit Symbol + Text und bis 1180 px automatisch nur als kompakte Symbole.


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

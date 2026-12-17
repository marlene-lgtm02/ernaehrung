# Ernährung

Eigene Web-App zum Tracken von Kalorien, Eiweiß, Kohlenhydraten und Ballaststoffen.
Läuft im Browser auf dem iPhone (zum Home-Bildschirm hinzufügen), Daten liegen in Supabase.

## Erste Version

- Login mit E-Mail und Passwort
- Profil mit Grundwerten, Zielberechnung (Mifflin-St-Jeor, Aktivität, Defizit)
- Eintragen: eigene und häufig/zuletzt genutzte Lebensmittel zuerst, Suche in Open Food Facts, Barcode, neues Lebensmittel, Schätz-Eintrag
- Eigene Rezepte nach Gramm mit Gesamtgewicht nach dem Kochen
- Startseite mit Restkalorien, Eiweiß, Kohlenhydraten, Ballaststoffen und Mahlzeiten
- Gewicht mit 7-Tage-Trend

## Aufbau

Keine Build-Schritte: `index.html`, `css/`, `js/` werden direkt von GitHub Pages ausgeliefert.
Das Datenbank-Schema liegt im Projektordner als SQL-Datei und wird im Supabase SQL Editor ausgeführt.

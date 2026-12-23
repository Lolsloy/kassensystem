# Kassensystem

**Öffnen: https://lolsloy.github.io/kassensystem/**

Kasse für einen Verkaufsstand: kassieren, Vorräte, Statistik und Schulden. Läuft auf Handy, Tablet und PC, auch ohne Internet.

- **Kasse**: Artikel mit Bild antippen, Rückgeld wird berechnet, bar, Karte oder aufschreiben, Rückgängig
- **Rabatte**: von Hand auf Bon oder Artikel, oder als Aktion geplant (Prozent oder neuer Preis, für alles, Kategorien oder Artikel, mit Tagen und Uhrzeit)
- **Artikel**: eigene Kategorien und Artikel mit Icon, eigenem Foto oder nur Text, Suche, Bestand
- **Einkaufszettel**: lernt aus jedem Verkaufstag, was wann leer ist und wie viel du brauchst
- **Statistik**: Plus, Umsatz, Renner, Verlauf, Ausgaben, Storno, Export für Excel, für einen Tag, 5 Tage oder von Datum bis Datum
- **Zutaten**: Bestand, Nachkauf und Verbrauch von allem, was nicht verkauft wird (feste Kategorie `zutaten`). Kasse und Kunden sehen sie nicht
- **Rückgeld als Guthaben**: ganz oder zum Teil aufs Konto schreiben
- **Konten**: ein Konto pro Person, vorher eingezahlt ist Guthaben, unter null sind es Schulden, ab einem Betrag rot markiert
- **Bestellungen**: Kunden bestellen über Link oder QR-Code (`#bestellen/<Stand>`) mit Vor- und Nachnamen. Der Betrag landet sofort auf dem Konto, Kasse und Zentrale sehen alles live. Kunden sehen ihr Konto, ihren Verlauf und Benachrichtigungen
- **Suche**: ohne Rücksicht auf Groß/klein, Umlaute und kleine Tippfehler (`src/lib/search.ts`)
- **Einkaufsliste**: was fertig ist, was bald fertig ist und was sich bis zum letzten Tag noch lohnt
- **Zentrale**: alle Stände mit Vergleich, Vorräten, Statistik und Codes, nur mit Admin-Key. Angelegt wird er im SQL-Editor: `select public.kasse_hq_create('15 eigene Zeichen')`
- **Tour**: führt beim ersten Öffnen durch alle Bereiche, Texte in `src/ui/Tour.tsx`
- **Mehrere Geräte**: Helfer treten mit dem Stand-Code bei

## Starten

```
npm install
npm run dev
```

Mit Test-Cloud (echtes Postgres, ohne Supabase): `npm run cloud` und in einem zweiten Fenster `npm run dev:cloud`.
`npm test` prüft Berechnungen und Datenbank, `npm run build` erzeugt die fertige Seite in `dist/`.

## Supabase

Verbunden mit dem Projekt „Proben-App“. Die Kasse nutzt dort nur eigene Tabellen und Funktionen mit dem Namen `kasse_...`.

Für ein anderes Projekt: [`supabase/setup.sql`](supabase/setup.sql) dort im SQL-Editor ausführen und Adresse und „publishable key“ in [`src/config.ts`](src/config.ts) eintragen. Niemals den „secret key“ oder „service_role“.

**Sicherheit:** Es gibt keine Konten. Wer den Stand-Code kennt, sieht und ändert alles, auch die Schulden. Unter „Stand“ lässt sich ein neuer Code machen, dann gilt der alte nicht mehr. Gehört der Stand zu einer Zentrale, geht das nur dort. Alle Stand-Codes liegen lesbar in der Datenbank (Ansicht `kasse_codes`), von außen ist sie gesperrt.

Kunden bekommen nie den Stand-Code, sondern nur den Bestell-Link. Darüber sind Name, Preis und Bild der Artikel lesbar, dazu das eigene Konto mit Verlauf, keine Einkaufspreise und keine Notizen des Verkäufers. Kunden melden sich mit Vorname, Nachname und einem 4-stelligen Code an, den sie beim ersten Mal selbst wählen. Nach 5 falschen Versuchen ist Pause (10 Minuten, dann immer länger). Den Code sieht niemand, Verkäufer und Admin können ihn nur zurücksetzen. Konten ohne Code gehören dem, der sich zuerst mit dem Namen anmeldet. Preise und Vorrat prüft die Datenbank (`kasse_shop_...`).

## Sicherungen

Die Datenbank sichert jeden Stand zweimal am Tag (3 und 15 Uhr Weltzeit), wenn sich etwas geändert hat. Die letzten 10 bleiben. Zurückholen: Zentrale → Stand → Sicherungen.

## Neue Version

In [`src/news.json`](src/news.json) oben einen Eintrag mit höherem `v` einfügen und auf `main` pushen. Alle Geräte müssen dann aktualisieren und sehen danach die Neuigkeiten. Alte Versionen liegen als Tag `version-1`, `version-2` … auf GitHub. Zurück zu einer alten: ihren Code auf `main` zurückspielen, `src/news.json` aber mit höherem `v` behalten.

## Aufbau

| Ort | Inhalt |
|---|---|
| `src/pages` | die Bereiche, der Startbildschirm und die Seite für Kunden (`Bestellen.tsx`) |
| `src/lib/store.ts` | Speichern auf dem Gerät und Abgleich |
| `src/lib/stats.ts` | Statistik und Prognose |
| `supabase/setup.sql` | Tabellen und Zugriffsregeln |
| `scripts/icons.mjs` | Liste der Icons, danach `npm run icons` |

Icons: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) von Microsoft (MIT).

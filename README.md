# Kassensystem

Kasse für einen Verkaufsstand: kassieren, Vorräte, Statistik und Schulden. Läuft auf Handy, Tablet und PC, auch ohne Internet.

- **Kasse**: Artikel mit Bild antippen, Rückgeld wird berechnet, bar, Karte oder aufschreiben, Rückgängig
- **Artikel**: eigene Kategorien und Artikel mit Icon, eigenem Foto oder nur Text, Suche, Bestand
- **Einkaufszettel**: lernt aus jedem Verkaufstag, was wann leer ist und wie viel du brauchst
- **Statistik**: Plus, Umsatz, Renner, Verlauf, Ausgaben, Storno, Export für Excel
- **Schulden**: Person suchen, Schulden erhöhen oder Zahlung eintragen
- **Mehrere Geräte**: Helfer treten mit dem Stand-Code bei

## Starten

```
npm install
npm run dev
```

Mit Test-Cloud (echtes Postgres, ohne Supabase): `npm run cloud` und in einem zweiten Fenster `npm run dev:cloud`.
`npm test` prüft Berechnungen und Datenbank, `npm run build` erzeugt die fertige Seite in `dist/`.

## Supabase anschließen

1. Den Inhalt von [`supabase/setup.sql`](supabase/setup.sql) im SQL-Editor des Projekts ausführen.
2. Adresse und „publishable key“ in [`src/config.ts`](src/config.ts) eintragen. Niemals den „secret key“ oder „service_role“.

Vorher angelegte Stände laden ihre Daten danach von selbst hoch.

**Sicherheit:** Es gibt keine Konten. Wer den Stand-Code kennt, sieht und ändert alles, auch die Schulden. Unter „Stand“ lässt sich ein neuer Code machen, dann gilt der alte nicht mehr.

## Aufbau

| Ort | Inhalt |
|---|---|
| `src/pages` | die fünf Bereiche und der Startbildschirm |
| `src/lib/store.ts` | Speichern auf dem Gerät und Abgleich |
| `src/lib/stats.ts` | Statistik und Prognose |
| `supabase/setup.sql` | Tabellen und Zugriffsregeln |
| `scripts/icons.mjs` | Liste der Icons, danach `npm run icons` |

Icons: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) von Microsoft (MIT).

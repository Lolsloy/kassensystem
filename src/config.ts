// Adresse und "publishable key" des Supabase-Projekts (Proben-App, eigene Tabellen kasse_...).
// Beides darf im Code stehen: ohne Stand-Code kommt damit niemand an Daten.
// Sind beide Werte leer, speichert die Kasse nur auf dem jeweiligen Gerät.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://dwgcyafflymzkethgqgs.supabase.co'
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_Qs65h06njsC5NzlqKIvOIQ_1FnEbMC7'

// Hier kommen Adresse und "publishable key" des Supabase-Projekts hinein.
// Beides darf im Code stehen: ohne Stand-Code kommt damit niemand an Daten.
// Solange die Felder leer sind, speichert die Kasse nur auf dem jeweiligen Gerät.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? ''

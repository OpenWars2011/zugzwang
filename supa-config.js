/* Zugzwang – Supabase connection for the web version (GitHub Pages).
   Fill in your project's URL and its PUBLIC "anon" key (Supabase → Project Settings → API).
   Never put the secret "service_role" key here: this file is public.
   Leave both empty to run without online features. */
/* Zugzwang nutzt die Tessera ID: Adresse und Schlüssel kommen aus /tessera/id/config.js.
   Nur ausfüllen, wenn Zugzwang ausnahmsweise ein eigenes Projekt nutzen soll. */
window.ZUG_SUPABASE = window.TESSERA_ID && window.TESSERA_ID.url ? window.TESSERA_ID : {
  url: '',
  anonKey: ''
};

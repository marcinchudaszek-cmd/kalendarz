/**
 * Test terminarzy sportowych na prawdziwych danych:  node narzedzia/sport-test.ts [dyscypliny…]
 * (np. `node narzedzia/sport-test.ts dart` — tylko dart; bez argumentów wszystkie).
 * Pobiera te same strony co aplikacja i wypisuje nadchodzące wydarzenia każdej dyscypliny.
 */
import { fetchSportEvents } from '../src/sport/fetchSport.ts';
import type { SportKey } from '../src/sport/parsers.ts';

// Wikipedia odrzuca (HTTP 429) zapytania z domyślnym podpisem Node'a „node”. Przeglądarka i WebView
// wysyłają własny User-Agent, więc w aplikacji tego problemu nie ma — tu dopisujemy go sami.
const plainFetch = globalThis.fetch;
globalThis.fetch = (input, init = {}) =>
  plainFetch(input, { ...init, headers: { ...(init.headers as Record<string, string>), 'User-Agent': 'KalendarzBeagleapps-test/1.0 (https://beagleapps.pl)' } });

const now = new Date();
const ALL: SportKey[] = ['pilka_m', 'pilka_k', 'kosz_m', 'kosz_k', 'reczna_m', 'reczna_k', 'hokej_m', 'hokej_k', 'skoki_m', 'skoki_k', 'biatlon_m', 'biatlon_k', 'zuzel', 'f1', 'dart', 'siatka_m', 'siatka_k'];
const asked = process.argv.slice(2) as SportKey[];
const { events, errors } = await fetchSportEvents(asked.length ? asked : ALL, now);
const bySport = new Map<string, typeof events>();
for (const e of events) for (const s of e.sports) bySport.set(s, [...(bySport.get(s) ?? []), e]);
for (const [s, list] of bySport) {
  console.log(`\n=== ${s}: ${list.length}`);
  for (const e of list.slice(0, 6)) console.log(`  ${e.start}  ${e.title}  [${e.competition ?? ''}]  ${e.place ?? ''}`);
}
const polacy = events.filter((e) => e.players?.some((p) => p.c === 'POL'));
if (polacy.length) {
  console.log(`\n=== dart – mecze Polaków: ${polacy.length}`);
  for (const e of polacy) console.log(`  ${e.start}  ${e.title}`);
}
const bezKraju = [...new Set(events.flatMap((e) => e.players ?? []).filter((p) => !p.c).map((p) => p.n))];
if (bezKraju.length) console.log('\ndart – gracze bez kraju:', bezKraju.join(', '));
console.log('\nbłędy:', errors);

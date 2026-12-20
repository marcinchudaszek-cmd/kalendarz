/**
 * Odczyt potwierdzenia zakupu biletów (Eventim i podobne) z wklejonej treści maila.
 * Wszystko dzieje się na urządzeniu — nic nie jest wysyłane do sieci.
 *
 * Wzór (eventim.de):
 *   EINZELHEITEN DEINER BESTELLUNG
 *   Lady Pank
 *   Datum: So., 04.04.2027, 19:00
 *   Ort: TonHalle München (im Werksviertel Mitte), Atelierstraße 24, 81671 MÜNCHEN
 *   Veranstalter: …
 *   Stehplatz, Normalpreis: 2 x € 69,10 = € 138,20
 * Etykiety rozpoznajemy też po polsku (Data, Miejsce) i angielsku (Date, Venue).
 */

export interface TicketEvent {
  title: string;
  start: Date;
  /** true, gdy w mailu nie było godziny. */
  allDay: boolean;
  place?: string;
  /** Numer zamówienia, rodzaj i liczba biletów — trafia do opisu wydarzenia. */
  details: string[];
  /** Skąd bilet (Eventim, jeśli mail o tym wspomina). */
  seller?: string;
}

const DATE_LABEL = /^(datum|data|date|termin|wann|kiedy|dzień|day)\s*:/i;
const PLACE_LABEL = /^(ort|miejsce|venue|location|lokalizacja|veranstaltungsort|spielstätte|adres|where|wo|gdzie)\s*:/i;
const ORDER_LABEL = /^(bestellnummer|ordernummer|numer zamówienia|nr zamówienia|zamówienie nr|order number|order no\.?|booking number|buchungsnummer)\s*:?\s*/i;
/** Linie, które nie mogą być nazwą wydarzenia. */
const NOT_TITLE = /^(einzelheiten|deine bestellung|bestell|szczegóły|twoje zamówienie|zamówienie|order details|your order|details|hinweise|im kalender|dodaj do kalendarza|add to calendar|gesamt|razem|suma|total|block|-{3,}|={3,})/i;

const MIESIACE: Record<string, number> = {
  // polskie (dopełniacz i mianownik)
  stycznia: 1, styczeń: 1, lutego: 2, luty: 2, marca: 3, marzec: 3, kwietnia: 4, kwiecień: 4, maja: 5, maj: 5,
  czerwca: 6, czerwiec: 6, lipca: 7, lipiec: 7, sierpnia: 8, sierpień: 8, września: 9, wrzesień: 9,
  października: 10, październik: 10, listopada: 11, listopad: 11, grudnia: 12, grudzień: 12,
  // niemieckie
  januar: 1, jänner: 1, februar: 2, märz: 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9,
  oktober: 10, november: 11, dezember: 12,
  // angielskie
  january: 1, february: 2, march: 3, may: 5, june: 6, july: 7, october: 10, december: 12,
};

function monthNumber(word: string): number | null {
  const w = word.toLowerCase().replace(/\.$/, '');
  if (MIESIACE[w]) return MIESIACE[w];
  // Skróty: „Apr”, „kwi”, „Okt”, „Dez”…
  if (w.length >= 3) {
    const hit = Object.entries(MIESIACE).find(([name]) => name.startsWith(w));
    if (hit) return hit[1];
  }
  return null;
}

/** Data i godzina z tekstu: „So., 04.04.2027, 19:00”, „4 kwietnia 2027, 20:00”, „Apr 4, 2027 7:00 PM”, „2027-04-04 19:00”. */
export function parseDateTime(raw: string): { y: number; m: number; d: number; hh: number | null; mm: number } | null {
  const s = raw.replace(/\s+/g, ' ');
  let y = 0, m = 0, d = 0;
  let rest = s;
  let x: RegExpMatchArray | null;
  if ((x = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/))) {
    [y, m, d] = [+x[1], +x[2], +x[3]];
  } else if ((x = s.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})\b/))) {
    [d, m, y] = [+x[1], +x[2], +x[3] < 100 ? 2000 + +x[3] : +x[3]];
  } else if ((x = s.match(/\b(\d{1,2})\.?\s+([A-Za-zÀ-ž]{3,}\.?)\s+(\d{4})\b/)) && monthNumber(x[2])) {
    [d, m, y] = [+x[1], monthNumber(x[2])!, +x[3]];
  } else if ((x = s.match(/\b([A-Za-zÀ-ž]{3,}\.?)\s+(\d{1,2}),?\s+(\d{4})\b/)) && monthNumber(x[1])) {
    [m, d, y] = [monthNumber(x[1])!, +x[2], +x[3]];
  } else {
    return null;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  rest = s.slice((x.index ?? 0) + x[0].length);
  const t = rest.match(/\b(\d{1,2})[:.](\d{2})\s*(am|pm|a\.m\.|p\.m\.)?/i);
  if (!t) return { y, m, d, hh: null, mm: 0 };
  let hh = +t[1];
  const ap = t[3]?.toLowerCase().replace(/\./g, '');
  if (ap === 'pm' && hh < 12) hh += 12;
  if (ap === 'am' && hh === 12) hh = 0;
  if (hh > 23 || +t[2] > 59) return { y, m, d, hh: null, mm: 0 };
  return { y, m, d, hh, mm: +t[2] };
}

function clean(line: string): string {
  return line.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
}

/** „Datum:” w jednej linii, a wartość w następnej (tak bywa po skopiowaniu z telefonu) → łączymy. */
function joinLabels(lines: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^[^:]{2,30}:$/.test(l) && i + 1 < lines.length && !/:$/.test(lines[i + 1])) {
      out.push(`${l} ${lines[i + 1]}`);
      i++;
    } else {
      out.push(l);
    }
  }
  return out;
}

/** Znajduje w mailu wszystkie wydarzenia (zamówienie może mieć bilety na kilka koncertów). */
export function parseTicketEmail(text: string): TicketEvent[] {
  const lines = joinLabels(text.split(/\r?\n/).map(clean).filter(Boolean));
  const seller = /eventim/i.test(text) ? 'Eventim' : undefined;
  const order = lines.map((l) => l.match(ORDER_LABEL) ? l.replace(ORDER_LABEL, '').match(/[A-Z0-9-]{5,}/i)?.[0] : null).find(Boolean) ?? null;

  const found: TicketEvent[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!DATE_LABEL.test(lines[i])) continue;
    const dt = parseDateTime(lines[i].replace(DATE_LABEL, ''));
    if (!dt) continue;

    // Nazwa: najbliższa wcześniejsza linia, która nie jest etykietą ani nagłówkiem.
    let title = '';
    for (let j = i - 1; j >= Math.max(0, i - 4); j--) {
      const c = lines[j];
      if (/^[^:]{1,30}:\s/.test(c) || NOT_TITLE.test(c) || c.length > 120) continue;
      title = c;
      break;
    }
    if (!title) continue;

    let place: string | undefined;
    const details: string[] = [];
    for (let k = i + 1; k < Math.min(lines.length, i + 8); k++) {
      const c = lines[k];
      if (DATE_LABEL.test(c)) break;
      if (PLACE_LABEL.test(c) && !place) place = c.replace(PLACE_LABEL, '').trim();
      else if (/^(veranstalter|organizator|promoter|organizer|organiser)\s*:/i.test(c)) continue;
      else if (/\b\d+\s*[x×]\s*(€|zł|pln|eur|chf|£|\$)?\s*\d/i.test(c) || /\b(bilet|ticket|stehplatz|sitzplatz|miejsce stojące|płyta|sektor|rząd|reihe|platz|block)\b/i.test(c)) {
        if (!details.includes(c) && details.length < 4) details.push(c);
      }
    }
    const start = new Date(dt.y, dt.m - 1, dt.d, dt.hh ?? 0, dt.mm);
    if (order) details.push(`${seller ? `Zamówienie ${seller}` : 'Zamówienie'} nr ${order}`);
    found.push({ title, start, allDay: dt.hh === null, place, details, seller });
  }

  // Ten sam koncert bywa w mailu dwa razy (szczegóły i „dodaj do kalendarza”).
  const unique = new Map<string, TicketEvent>();
  for (const e of found) {
    const key = `${e.title.toLowerCase()}|${e.start.getTime()}`;
    const prev = unique.get(key);
    if (!prev || (!prev.place && e.place)) unique.set(key, e);
  }
  return [...unique.values()].sort((a, b) => a.start.getTime() - b.start.getTime());
}

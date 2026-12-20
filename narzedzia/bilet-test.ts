/**
 * Test odczytu potwierdzeń biletów:  node narzedzia/bilet-test.ts [plik.txt]
 * Bez argumentu sprawdza wzorcowe maile (DE/PL/EN, też wersję „skopiowaną z telefonu”).
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { parseTicketEmail } from '../src/tickets/parseTicket.ts';

const show = (t: string) => parseTicketEmail(t).map((e) => `${e.start.toLocaleString('pl-PL')}${e.allDay ? ' (cały dzień)' : ''} | ${e.title} | ${e.place ?? '—'} | ${e.details.join(' / ')}`);

if (process.argv[2]) {
  console.log(show(fs.readFileSync(process.argv[2], 'utf8')).join('\n') || 'nic nie znaleziono');
  process.exit(0);
}

const DE = `BESTELLBESTÄTIGUNG
Vielen Dank für deine Bestellung bei EVENTIM.
Bestellnummer: 123456789
EINZELHEITEN DEINER BESTELLUNG
Beispielband
Datum: So., 04.04.2027, 19:00
Ort: Halle Beispiel, Hauptstraße 1, 80331 MÜNCHEN
Veranstalter: Beispiel GmbH
Stehplatz, Normalpreis: 2 x € 69,10 = € 138,20
Block Stehplatz
IM KALENDER SPEICHERN
Beispielband Halle Beispiel, So., 04.04.2027, 19:00`;

const PL = `Dziękujemy za zakup w eventim.pl
Numer zamówienia: PL-998877
Szczegóły zamówienia
Koncert Przykładowy
Data: sobota, 12 czerwca 2027, 20:00
Miejsce: Tauron Arena Kraków, ul. Lema 7, Kraków
Płyta, bilet normalny: 1 x 249,00 zł`;

const EN = `Your order
Order number: AB12345
Example Tour 2027
Date:
Sat, Jun 19, 2027 7:30 PM
Venue:
O2 Arena, London`;

const two = `Bestellnummer: 555
Erste Show
Datum: Fr., 01.10.2027, 20:00
Ort: Halle A
Zweite Show
Datum: 02.10.2027
Ort: Halle B`;

const de = parseTicketEmail(DE);
assert.equal(de.length, 1);
assert.equal(de[0].title, 'Beispielband');
assert.equal(de[0].start.getTime(), new Date(2027, 3, 4, 19, 0).getTime());
assert.equal(de[0].place, 'Halle Beispiel, Hauptstraße 1, 80331 MÜNCHEN');
assert.ok(de[0].details.some((d) => d.includes('2 x')));
assert.ok(de[0].details.includes('Zamówienie Eventim nr 123456789'));

const pl = parseTicketEmail(PL);
assert.equal(pl[0].title, 'Koncert Przykładowy');
assert.equal(pl[0].start.getTime(), new Date(2027, 5, 12, 20, 0).getTime());
assert.equal(pl[0].place, 'Tauron Arena Kraków, ul. Lema 7, Kraków');

const en = parseTicketEmail(EN);
assert.equal(en[0].title, 'Example Tour 2027');
assert.equal(en[0].start.getTime(), new Date(2027, 5, 19, 19, 30).getTime());
assert.equal(en[0].place, 'O2 Arena, London');

const t2 = parseTicketEmail(two);
assert.equal(t2.length, 2);
assert.equal(t2[1].allDay, true);
assert.equal(parseTicketEmail('Zwykły tekst bez daty').length, 0);

console.log('Wszystkie testy przeszły.');
for (const s of [DE, PL, EN, two]) console.log(show(s).join('\n'));

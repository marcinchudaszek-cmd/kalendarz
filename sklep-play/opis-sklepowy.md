# Materiały tekstowe do Sklepu Play

Limity Google podane przy każdej sekcji — teksty poniżej się w nich mieszczą.

---

## Nazwa aplikacji (max 30 znaków)

```
Kalendarz — plany i przypomnienia
```

Ma 33 znaki, więc do formularza użyj krótszej wersji:

```
Kalendarz: plany i alerty
```
(25 znaków)

---

## Krótki opis (max 80 znaków)

```
Prosty kalendarz po polsku z przypomnieniami. Bez konta, dane zostają u Ciebie.
```
(78 znaków)

---

## Pełny opis (max 4000 znaków)

```
Kalendarz, który po prostu przypomina o Twoich planach — bez zakładania konta, bez reklam i bez wysyłania Twoich danych do internetu.

PIĘĆ WIDOKÓW
• Rok — wszystkie miesiące na jednym ekranie z mapą zajętości dni
• Dzień — szczegółowy plan godzina po godzinie
• Tydzień — cały tydzień na jednym ekranie
• Miesiąc — szybki przegląd, co się dzieje
• Agenda — lista najbliższych 30 dni

ŚWIĘTA I DNI WOLNE
Polskie dni ustawowo wolne (także ruchome: Wielkanoc, Zielone Świątki, Boże Ciało)
oraz niemieckie święta — ogólnokrajowe i regionalne dla wybranego kraju związkowego.

WIDŻET NA EKRAN GŁÓWNY
Dzisiejsza data i wydarzenia z najbliższego tygodnia — bez otwierania aplikacji.
Stuknij wydarzenie, żeby otworzyć jego dzień, albo „+”, żeby od razu dodać nowe.

IKONA Z DNIEM TYGODNIA
Ikona aplikacji pokazuje dzisiejszy dzień (PN, WT, ŚR…) i dopasowuje się
do motywu ikon w Androidzie 13 i nowszym.

PRZYPOMNIENIA, KTÓRE SŁYCHAĆ
Ustaw przypomnienie na 5, 10, 15, 30 minut, godzinę, dwie albo dzień przed wydarzeniem.
Powiadomienie dotrze nawet wtedy, gdy aplikacja jest zamknięta.
Do wyboru pięć dźwięków: Dzwonek, Ping, Marimba, Gong i Sygnał — albo własna muzyka
lub dzwonek z telefonu. Z regulacją głośności.
Nie masz teraz czasu? Odłóż przypomnienie o 5 minut jednym stuknięciem.

WYDARZENIA CYKLICZNE
Codziennie, co tydzień, co miesiąc albo co rok — z dowolnym odstępem („co 2 tygodnie")
i datą zakończenia. Pojedyncze wystąpienie możesz usunąć bez ruszania całej serii.

WYGODNA OBSŁUGA
• Przeciągnij wydarzenie, żeby zmienić godzinę lub dzień
• Pociągnij dolną krawędź, żeby zmienić czas trwania
• Przeciągnij po siatce, żeby utworzyć nowe wydarzenie
• Cofnij ostatnią zmianę, jeśli coś poszło nie tak

WŁASNE KATEGORIE
Dodaj własne kategorie, nadaj im nazwy i kolory z palety dwunastu barw.
Ukryj kategorię jednym kliknięciem, gdy chcesz zobaczyć tylko część planów.

PODSUMOWANIE CZASU
Sprawdź, ile godzin w danym tygodniu czy miesiącu zajmuje praca, zdrowie
albo spotkania — z paskami udziału i sumą.

JASNY I CIEMNY MOTYW
Do wyboru jasny, ciemny albo zgodny z ustawieniem systemu.

WYDARZENIA WIELODNIOWE
Konferencja czy wyjazd pokazują się jako jeden ciągły pasek przez wszystkie dni.

IMPORT I EKSPORT
Przenieś swoje plany z innego kalendarza plikiem .ics albo zrób kopię zapasową
swoich wydarzeń. Obsługiwane są także reguły powtarzania i przypomnienia.

SPORT W KALENDARZU
Włącz terminarze i dostawaj przypomnienia przed zawodami: mecze reprezentacji Polski
w piłce nożnej, siatkówce, koszykówce, piłce ręcznej i hokeju (mężczyzn i kobiet), Puchar Świata w skokach
narciarskich i biatlonie, żużlowe Grand Prix, Formuła 1 oraz dart (mistrzostwa świata PDC
i duże turnieje — mecze Polaków, wybranych zawodników albo wszystkie). Godziny w czasie
polskim, terminarz odświeża się sam.

BILETY Z MAILA
Kupiłeś bilet na koncert? Wklej treść potwierdzenia zakupu (np. z Eventim), a kalendarz sam
odczyta nazwę, datę, godzinę i miejsce i doda wydarzenie z przypomnieniem. Tekst maila jest
czytany tylko na telefonie.

DZIAŁA BEZ INTERNETU
Aplikacja nie wymaga połączenia z siecią — łączy się tylko wtedy, gdy włączysz terminarze
sportowe, i wyłącznie po to, żeby je pobrać. Twoje wydarzenia zapisują się wyłącznie
na Twoim urządzeniu — nie ma serwera, konta ani logowania.

PRYWATNOŚĆ
Nie zbieramy żadnych danych. Nie ma analityki, reklam ani śledzenia.
Twoje wydarzenia nie opuszczają telefonu.

W CAŁOŚCI PO POLSKU
Polskie nazwy dni i miesięcy, tydzień zaczynający się w poniedziałek
i format 24-godzinny.
```

---

## Kategoria i oznaczenia

- **Kategoria:** Produktywność
- **Tagi:** kalendarz, przypomnienia, plan dnia, organizer, terminarz
- **Grupa docelowa:** 13+ (brak treści wrażliwych)
- **Reklamy:** nie
- **Zakupy w aplikacji:** nie

---

## Uprawnienia — wymagana dodatkowa deklaracja w Play Console

Od wersji 1.4.1 aplikacja używa uprawnienia **`USE_EXACT_ALARM`** (Android 13+, przyznawane
automatycznie), a `SCHEDULE_EXACT_ALARM` zostało tylko dla Androida 12. Bez dokładnych alarmów
Android 14+ przesuwał przypomnienia nawet o kilkanaście minut.

Przy wysyłce wersji z tym uprawnieniem Play Console poprosi o deklarację
**„Uprawnienie do dokładnych alarmów”** — wybierz, że to **aplikacja kalendarza**
(podstawowa funkcja: przypomnienia o wydarzeniach ustawiane przez użytkownika).

Uzasadnienie do wpisania w formularzu:

> Kalendarz z przypomnieniami o wydarzeniach ustawianymi przez użytkownika. Przypomnienie
> musi zadzwonić o dokładnej godzinie (np. 5 minut przed spotkaniem), także gdy aplikacja
> jest zamknięta. Uprawnienie nie jest używane do żadnego innego celu.

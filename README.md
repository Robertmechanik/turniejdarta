# Turniej Darta – ZSZ Nr 1 Dębica

Aplikacja turniejowa dla Zespołu Szkół Zawodowych Nr 1 im. Jana Pawła II w Dębicy.
Projekt korzysta ze wspólnej bazy Supabase i wspólnego logowania dla zawodnika oraz organizatora.

## Struktura projektu

```text
/
├── index.html                 # strona startowa (GitHub Pages)
├── config.js                  # publiczna konfiguracja aplikacji i Supabase
├── style.css                  # style i responsywność
├── js/
│   ├── core/
│   │   └── supabase.js        # jedno wspólne połączenie z Supabase
│   ├── auth/
│   │   └── player-auth.js     # logowanie, konto i profil zawodnika
│   └── organizer/
│       └── app.js             # obecna logika panelu organizatora i turnieju
└── docs/
    └── ARCHITECTURE.md        # plan i zasady dalszego rozwoju
```

## Backend i dane

- Supabase Auth – wspólne konta i sesje.
- `user_roles` – role użytkowników (`player`, `organizer`).
- `players` – profile zawodników.
- `tournaments` – turnieje i ustawienia zapisów.
- `registrations` – zgłoszenia zawodników.
- `tournament_state` – utrwalony stan grup, wyników i drabinki.
- Pozostałe istniejące tabele i funkcje SQL są zachowane.

## Ważne zasady

- Nie umieszczaj kluczy `service_role`, haseł ani sekretów w plikach front-endu.
- Klucz `sb_publishable` jest kluczem publicznym; dostęp do danych musi być kontrolowany przez RLS i funkcje bazodanowe.
- `index.html` ładuje skrypty w kolejności: konfiguracja, biblioteka Supabase, wspólny klient, panel organizatora, konto zawodnika.
- Nie usuwaj istniejących tabel ani funkcji SQL bez wcześniejszego audytu zależności.
- Przed wdrożeniem nowej wersji zachowaj kopię aktualnych plików.

## Publikacja

GitHub Pages: branch `main`, katalog `/(root)`. Plik startowy musi nazywać się `index.html`.

## Etap przebudowy

To pierwszy, bezpieczny etap porządkowania: wydzielono wspólną inicjalizację Supabase i uporządkowano katalogi. Logika turniejowa pozostaje na razie w jednym pliku, aby nie zmieniać jej zachowania przed testami. Kolejne etapy będą rozdzielać usługi danych, logikę turniejową i interfejs.


## Aktualizacja: klub i baza zawodników (30.11.2026)

1. W Supabase wykonaj kopię zapasową projektu.
2. Otwórz SQL Editor i uruchom plik `sql/2026-11-30_klub_baza_zawodnikow.sql`.
3. Dopiero po poprawnym zakończeniu SQL skopiuj pliki z paczki do repozytorium GitHub, zachowując strukturę folderów. Nie usuwaj własnego `logo.png` ani konfiguracji, jeśli różni się od tej w paczce.
4. Zatwierdź i wypchnij zmiany.
5. Po wdrożeniu sprawdź logowanie, bazę zawodników, dodawanie zawodnika, edycję profilu i zmianę hasła.

Klub jest polem tekstowym opcjonalnym. Dotychczasowe wartości klasy zostaną zastąpione wartością `Brak` w trakcie migracji. Zawodnik może edytować swój profil i hasło. Organizator może edytować profil, archiwizować go, powiązać profil z istniejącym kontem po e-mailu oraz wysłać link resetowania hasła (nie ma dostępu do aktualnego hasła). Powiązanie jest blokowane, jeśli konto ma już inny profil z historią. Jeżeli istniejący profil konta jest pusty (bez zgłoszeń turniejowych), zostaje bezpiecznie zarchiwizowany, a konto można przypisać do profilu z dotychczasową historią.

**Ważne:** migracja SQL jest wymagana przed wdrożeniem nowych plików. Nie czyść jeszcze danych testowych ani tabel. Najpierw wykonaj testy funkcjonalne. Migracja zachowuje istniejącą kolumnę `club_name`; nie wymaga zmiany jej nazwy, jeśli już istnieje.


## Aktualizacja v3 – edycja imienia i nazwiska oraz widok profilu

Przed podmianą plików uruchom w Supabase SQL Editor dodatkowy skrypt `sql/2026-11-30_edytuj_dane_zawodnika.sql`. Następnie wgraj pliki z paczki, zachowując strukturę katalogów. Skrypt dodaje bezpieczną funkcję RPC dla organizatora; nie zmienia historii turniejów. W panelu zawodnika karta „Twoje dane” pokazuje imię i nazwisko, klub, nick oraz e-mail konta.


## WAŻNE – aktualizacja z działającej wersji v3

Jeśli masz już wdrożoną wersję v3 i uruchomiłeś wcześniejsze migracje SQL, **uruchom teraz wyłącznie** `sql/2026-11-30_zapisy_z_konta_zawodnika.sql`. Pozostałe skrypty SQL w paczce są dołączone jako historia wcześniejszych etapów – nie uruchamiaj ich ponownie.

## Wersja 4 – jedno logowanie i zapisy z konta zawodnika

W tej wersji uproszczono wejście do aplikacji: pozostaje jeden formularz logowania Supabase. Po zalogowaniu aplikacja sprawdza rolę konta; zawodnik trafia do panelu zawodnika, a organizator do panelu organizatora. Konto z obiema rolami może przełączać panele bez ponownego logowania. Nie usuwaj ról `player` / `organizer` ani tabel `admins` / `user_roles`.

Dodano listę otwartych turniejów w panelu zawodnika i zapis przez RPC `submit_registration_for_current_player`. Funkcja używa istniejącego `players.user_id`, nie tworzy drugiego profilu, sprawdza aktywność profilu, terminy, status turnieju, limit miejsc i istniejące zgłoszenia. Migracja blokuje też starą, anonimową funkcję zapisu. Dodatkowo pozwala organizatorowi powiązać konto z profilem mającym historię, archiwizując pusty profil techniczny utworzony przy rejestracji konta.

### Wdrożenie v4
1. Wykonaj kopię zapasową projektu Supabase.
2. W Supabase SQL Editor uruchom wyłącznie `sql/2026-11-30_zapisy_z_konta_zawodnika.sql`.
3. Wgraj wszystkie pliki z paczki do repozytorium, zachowując ścieżki i zastępując pliki tej wersji.
4. Zrób commit/push i odśwież aplikację przez Ctrl+F5.
5. Przetestuj logowanie kontem zawodnika, zapis na turniej, ponowne kliknięcie zapisu oraz logowanie kontem organizatora.

Dotychczasowa anonimowa rejestracja do turnieju została usunięta z interfejsu. Zapisy odbywają się po zalogowaniu. Funkcje i tabele turniejowe, role oraz dotychczasowe dane pozostają zachowane.


## Wersja 5 – poprawki zapisu, wyszukiwarka i trwałe usuwanie kont

### Zmiany w aplikacji
- Po zapisie na turniej panel zawodnika pozostaje otwarty; odświeżenie zgłoszenia nie przełącza konta z rolą organizatora do panelu organizatora.
- Baza zawodników nie wyświetla całej listy automatycznie. Można wyszukiwać po imieniu, nazwisku, klubie i nicku (od 2 znaków), filtrować po klubie albo jawnie wyświetlić całą bazę.
- Zawodnik może zażądać trwałego usunięcia konta z poziomu swojego profilu. Organizator ma przycisk trwałego usunięcia w bazie zawodników.
- W historii turniejów i zapisanych stanach turniejów dane osobowe są anonimizowane, a wpis zawodnika zostaje jako „Usunięty zawodnik”, żeby zachować wyniki i klasyfikację.

### Wdrożenie v5
1. Zrób kopię zapasową bazy Supabase.
2. W SQL Editor uruchom wyłącznie nowy plik `sql/2026-11-30_trwale_usuwanie_kont_i_anonimizacja.sql`. Nie uruchamiaj ponownie wcześniejszych migracji v2–v4.
3. W Supabase CLI zaloguj się i połącz projekt, a następnie wdroż Edge Function:
   `supabase functions deploy delete-player-account`
4. Upewnij się, że funkcja ma dostęp do standardowych zmiennych środowiskowych Supabase: `SUPABASE_URL`, `SUPABASE_ANON_KEY` i `SUPABASE_SERVICE_ROLE_KEY`. Klucz service role pozostaje wyłącznie po stronie Edge Function i nigdy nie trafia do `config.js` ani do przeglądarki.
5. Skopiuj pliki z ZIP do repozytorium, zachowując strukturę folderów, i wykonaj commit/push. Folder `supabase/functions/delete-player-account/` musi pozostać w repozytorium.
6. Przetestuj najpierw na koncie testowym i testowym turnieju. Nie testuj trwałego usuwania na swoim koncie organizatora.

### Ważne
- Usuwanie konta jest nieodwracalne. Przed produkcyjnym użyciem sprawdź kopie zapasowe, retencję danych i obowiązki prawne organizatora. Prawo do usunięcia danych może podlegać wyjątkom ustawowym; zachowanie wyników w postaci anonimowej nie zastępuje polityki prywatności ani oceny podstawy prawnej retencji.
- Nie usuwaj ręcznie profili z `public.players`. Usuwanie konta musi przechodzić przez Edge Function, która korzysta z Supabase Auth Admin API i wywołuje trigger anonimizujący dane przed usunięciem konta.

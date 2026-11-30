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

# Architektura Turnieju Darta

## Cel

Jedna aplikacja i jeden backend, z których korzystają:

1. strona WWW organizatora,
2. panel zawodnika,
3. publiczna tablica wyników,
4. przyszła aplikacja mobilna Android/iOS.

Strona i aplikacja mobilna mają korzystać z tych samych kont, danych i reguł turniejowych. Nie tworzymy osobnej bazy ani osobnej logiki turniejowej dla telefonu.

## Stan obecny po etapie 1

- `js/core/supabase.js` tworzy jeden współdzielony klient Supabase.
- `js/auth/player-auth.js` obsługuje konto, logowanie i profil zawodnika.
- `js/organizer/app.js` zawiera obecną logikę panelu organizatora, rozgrywek, grup, playoffów, walkowerów i klasyfikacji.
- `config.js` zawiera wyłącznie konfigurację publiczną.
- Baza danych, tabele, funkcje SQL i polityki RLS nie zostały zmienione.

## Docelowy podział kodu

```text
js/
├── core/
│   ├── supabase.js
│   └── app-config.js
├── auth/
│   ├── auth-service.js
│   ├── roles-service.js
│   └── player-auth.js
├── data/
│   ├── tournaments-repository.js
│   ├── registrations-repository.js
│   ├── players-repository.js
│   └── tournament-state-repository.js
├── domain/
│   ├── groups.js
│   ├── standings.js
│   ├── playoffs.js
│   ├── walkovers.js
│   └── final-classification.js
├── features/
│   ├── organizer/
│   ├── player/
│   └── public-board/
└── app.js
```

Ten docelowy podział będzie wdrażany stopniowo. Obecny interfejs używa wielu funkcji wywoływanych z atrybutów `onclick`, dlatego przy przenoszeniu logiki do modułów trzeba zachować jawne API interfejsu lub zastąpić je obsługą zdarzeń. Nie należy mechanicznie przenosić funkcji bez sprawdzenia zależności.

## Zasady backendu

- `user_roles` ma być docelowym źródłem ról.
- Obecna tabela `admins` i funkcja `is_admin()` pozostają na razie bez zmian, ponieważ istniejące polityki RLS i funkcje SQL od nich zależą.
- Przed migracją uprawnień trzeba ujednolicić `is_admin()` z rolą `organizer`, a następnie przetestować operacje organizatora.
- Wszystkie operacje zapisu muszą być kontrolowane przez RLS albo przez funkcje RPC `SECURITY DEFINER` z kontrolą `auth.uid()` i uprawnień.
- Dane publiczne powinny być ograniczone do informacji potrzebnych tablicy wyników; w szczególności trzeba ponownie ocenić publiczny odczyt tabeli `players`.
- Nie umieszczać sekretów serwerowych w przeglądarce ani w aplikacji mobilnej.

## Model zawodnika

Docelowo konto Supabase powinno być powiązane z jednym rekordem `players` przez `players.user_id`. Rejestracja do kolejnych turniejów powinna używać tego profilu, zamiast tworzyć nowy rekord zawodnika za każdym razem. Zgłoszenia bez konta mogą pozostać osobnym, świadomie obsługiwanym trybem, jeśli organizator będzie go potrzebował.

Zmiany funkcji `submit_registration` wymagają najpierw ustalenia, jak obsłużyć istniejące profile, duplikaty oraz zgłoszenia anonimowe. Nie należy wdrażać ich bez migracji i testów.

## Kolejność dalszych etapów

1. Test wdrożenia obecnej wersji z wydzielonym klientem Supabase.
2. Wspólny moduł uwierzytelniania i ról; usunięcie podwójnej logiki sprawdzania uprawnień.
3. Wydzielenie repozytoriów danych Supabase.
4. Wydzielenie czystej logiki grup, tabel, playoffów, walkowerów i klasyfikacji.
5. Rozdzielenie widoków organizatora, zawodnika i tablicy publicznej.
6. PWA: manifest, ikony, service worker i testy instalacji/offline.
7. Aplikacja mobilna (np. Capacitor) korzystająca z tego samego backendu.

## Zasada bezpieczeństwa zmian

Najpierw zmiany kodu bez zmian bazy. Każda migracja SQL musi być osobnym etapem, z kopią, kontrolą zależności i testem na koncie zawodnika oraz organizatora.


## Profil i baza zawodników

`players.club_name` jest opcjonalną nazwą klubu w formie tekstowej. Profil jest niezależny od pojedynczego zgłoszenia turniejowego. Usunięcie zawodnika z turnieju usuwa wyłącznie rekord `registrations`; archiwizacja profilu ustawia `is_active=false`, nie kasuje historii. Zmiana hasła odbywa się przez Supabase Auth po zalogowaniu, a organizator może wysłać standardowy link resetowania hasła.

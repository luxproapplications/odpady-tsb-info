# Tucznawa/Sikorka/Bugaj Odpady – pliki publiczne

Regulamin, polityka prywatności i harmonogram pobierany przez aplikację.

- Strona: https://luxproapplications.github.io/odpady-tsb-info/
- `harmonogram.json` powstaje automatycznie: codzienne zadanie uruchamia `aktualizuj.mjs`,
  który odpytuje wyszukiwarkę MZGO (mzgodg.pl) dla ulic z `ulice.json`.
- To nie jest oficjalne API. Gdy MZGO zmieni stronę, zadanie kończy się błędem (e-mail z GitHuba),
  a aplikacja zostaje przy ostatnim dobrym harmonogramie.
- Ręczna poprawka: edytuj `harmonogram.json` i zwiększ `wersja`. Jeśli MZGO ma inne terminy,
  najbliższe codzienne zadanie je przywróci.
- Nową ulicę dodaj w `ulice.json`.

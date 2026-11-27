# Convolution sandbox

- Repozytorium i strona GitHub Pages mają być publiczne.
- Utrzymuj statyczną stronę bez zewnętrznych zależności. Publikacja GitHub Pages
  korzysta z katalogu głównego gałęzi `main`; nie dodawaj innego hostingu bez potrzeby.
- Zachowuj konwencję `(f * g)(x) = integral f(t) g(x - t) dt`:
  `t` jest zmienną całkowania, a `x` przesunięciem.
- Wykres splotu jest od początku narysowany w całości. Ruchomy punkt
  pokazuje bieżące `x` i całkę; pole pod iloczynem ma tę samą wartość ze znakiem.
- Zakresy widocznych osi nie są granicami całkowania. Licz splot po całej
  osi: po pełnym nośniku iloczynu, gdy jest znany, albo z adaptacyjnie
  całkowanymi ogonami nieskończonymi. Nie wracaj do obcinania całki do kadru.
  Przy braku stabilnej całki zgłaszaj błąd zamiast przedstawiać mylący wynik.
- Zachowuj niezależne przybliżanie i oddalanie osi `t` oraz `x` i ręczny wybór
  zakresów. Zoom nie może zmieniać wartości całki dla ustalonego `x`.
  Gdy pole wychodzi poza widok `t`, informuj o tym; wynik nadal obejmuje całe pole.
- Każda z funkcji ma edytowalny wzór lub definicję przedziałową.
  Wartość poza przedziałami jest osobnym polem. Obsługuj otwarte i domknięte
  krańce, wiele wierszy oraz wzory w wierszach. Przy nakładaniu stosuj pierwszy wiersz.
- Zachowuj podpowiedzi składni dostępne myszą i klawiaturą.
  Nigdy nie używaj `eval` ani `new Function` do wzorów użytkownika.
- Testuj matematykę poleceniem `node --test tests/math.test.cjs`.
  Po zmianach interfejsu sprawdzaj definiowanie przedziałami, autouzupełnianie,
  animację i brak poziomego przewijania przy szerokości 320 px.
- `.work/` służy do lokalnych podglądów i wyników kontroli; nie wersjonuj go.
- Podczas pracy przestrzegaj zasad EasyShut użytkownika: `-n`, kontrola `-status`,
  bez `-screen_on` i bez czasowego wyłączania. Po pracy pozostaw tryb „Nigdy”.

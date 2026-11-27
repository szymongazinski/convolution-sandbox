# Convolution sandbox

**Strona:** [szymongazinski.github.io/convolution-sandbox](https://szymongazinski.github.io/convolution-sandbox/)

Interaktywny splot funkcji w przeglądarce. Po lewej są wykresy `f(t)`,
`g(x − t)` i ich iloczynu. Po prawej cały wykres splotu oraz punkt dla
bieżącego przesunięcia `x`. Zacieniowane pole ze znakiem jest wartością
całki zaznaczoną na wykresie splotu.

## Definiowanie funkcji

Każdą funkcję można określić na dwa sposoby:

- **Wzór:** np. `max(1-abs(t),0)`, `exp(-t^2)` lub `2sin(t)`.
- **Przedziały:** wiersze z początkiem, końcem i wartością albo wzorem.
  Krańce mogą być domknięte lub otwarte. Osobno podaje się wartość
  poza wszystkimi przedziałami. Przy nakładaniu zakresów obowiązuje
  pierwszy pasujący wiersz.

Domyślnie `g(t) = 1` na `[-1,1]`, a poza nim `g(t) = 0`.

Wzory obsługują funkcje `sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`exp`, `sqrt`, `abs`, `log`, `ln`, `min`, `max`, `pow`, `floor`, `ceil`
i `sign`, stałe `pi`, `e`, potęgowanie `^` oraz warunki, np.
`abs(t)<1 ? 1 : 0`. Podpowiedzi pojawiają się podczas wpisywania nazwy.
Wybiera się je strzałkami oraz `Enter` lub `Tab`; `Escape` je zamyka.
Krańce przedziałów dopuszczają `-inf`, `inf` i stałe, np. `pi/2`.

Po edycji wybierz **Zastosuj funkcje**, a następnie przesuwaj suwak
albo uruchom animację. Stan funkcji i przesunięcia jest zachowywany
lokalnie w przeglądarce.

## Obliczenia

Całka jest liczona numerycznie na zadanym, skończonym przedziale `t`.
Dla funkcji o nieograniczonym nośniku należy dobrać odpowiednio duży zakres.
Przedział całkowania jest rozcinany w znanych punktach zmiany definicji
`f(t)` i `g(x − t)`. Na częściach stosowana jest kwadratura Gaussa-Legendre'a.
Jawnie zadane wąskie przedziały nie są pomijane między próbkami.

Wzory są parsowane przez ograniczony parser matematyczny, bez `eval`
i bez wykonywania kodu JavaScript wpisanego w polach.

## Uruchomienie lokalne

Otwórz `index.html` w przeglądarce albo uruchom w katalogu projektu:

```powershell
python -m http.server 8080
```

Następnie otwórz `http://localhost:8080/`.
Strona nie wymaga serwera aplikacji, instalacji pakietów ani zewnętrznych CDN.
GitHub Pages publikuje katalog główny gałęzi `main`.

## Pliki i testy

- `index.html` — interfejs.
- `styles.css` — wygląd i układ responsywny.
- `app.js` — edycja funkcji, podpowiedzi, wykresy i animacja.
- `math.js` — parser, funkcje przedziałowe i całkowanie.
- `tests/math.test.cjs` — testy matematyczne uruchamiane przez `npm test`
  lub `node --test tests/math.test.cjs` (Node.js 18 lub nowszy).

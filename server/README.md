# Server

Nakama-Module in TypeScript. Der Client schickt nur Absichten, der Server berechnet alle Werte.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `src/logic/economy.ts` | Ressourcenproduktion, Festungskosten und Bauzeiten, Ausbau, Sofortbau (Formeln wie im Wirtschaftsmodell) |
| `src/logic/wallet.ts` | Kristall-Buchhaltung: gekauft und erspielt getrennt, erspielte zuerst verbraucht, Erstattungen |
| `src/logic/shop.ts` | Kristallpakete mit Mengenbonus und doppelter Menge beim Erstkauf |
| `src/main.ts` | Nakama-RPCs: `get_state`, `upgrade_fortress`, `speedup_upgrade`, `shop_list`, `purchase_validate` |
| `../config/*.json` | Spielwerte, werden beim Build eingebunden |

## Befehle

```
npm install
npm test          # Logik-Tests (Node 22+)
npm run typecheck
npm run build     # erzeugt modules/index.js für Nakama
docker compose up # Nakama + PostgreSQL lokal, Konsole auf http://localhost:7351
```

## Offene Punkte

- Mit einem echten Nakama-Server noch nicht getestet; zuerst `docker compose up` und die RPCs in der Nakama-Konsole aufrufen.
- `nakama.d.ts` enthält nur die genutzten Typen; später durch die offiziellen Typen aus `heroiclabs/nakama-common` ersetzen.
- Kaufprüfung: Schlägt das Speichern nach erfolgreicher Belegprüfung fehl, gilt der Beleg als gesehen, ist aber nicht gutgeschrieben. Vor dem Live-Betrieb einen Abgleich-Job ergänzen.
- Store-Benachrichtigungen für Erstattungen (Apple, Google) sind noch nicht angebunden; `wallet.refund` ist vorbereitet.

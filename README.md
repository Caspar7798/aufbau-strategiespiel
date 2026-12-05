# Aufbau-Strategiespiel (Arbeitstitel)

Eigenes Mobile-Aufbau- und Strategiespiel mit Basisausbau, Clans, serverübergreifenden Events und fairer In-App-Monetarisierung.

Technisches Grundgerüst: https://claude.ai/artifact/GJ1FabZ3Q5Zpyh9Ve6QqQ2

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `client/` | Unity-Projekt (C#), Grafiken und Audio über Git LFS |
| `server/` | Nakama-Module (Go oder TypeScript), Docker Compose für lokale Entwicklung |
| `config/` | Spieldaten (Gebäude, Einheiten, Preise) als JSON, von Designern bearbeitbar |
| `tools/` | Admin-Panel, Balancing-Skripte |
| `docs/` | Game-Design-Dokument, Architektur |

## Grundregeln

- Der Server entscheidet alles: Ressourcen, Kämpfe, Bauzeiten und Käufe werden nur serverseitig berechnet.
- Jeder Kauf wird erst nach Prüfung des Store-Belegs gutgeschrieben.
- Gekaufte und erspielte Premiumwährung werden getrennt gebucht (Ledger).
- Zufallskäufe nur mit sichtbaren Wahrscheinlichkeiten und per Feature-Flag abschaltbar (Jugendschutz, EU Digital Fairness Act).

## Status

Konzeptphase. Engine (Unity empfohlen) und Backend (Nakama empfohlen) sind noch zu bestätigen.

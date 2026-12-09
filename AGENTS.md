# AGENTS.md — SolanaScope (трек Analytics, Data & Media)

Репозиторий `SolanaScope` (https://github.com/NIkOS-0/SolanaScope, на диске `I:\SolanaScope`) — веб-продукт
для ресёрчеров: поиск токенов Solana по поведению, проверяемые share-карточки с Memo-аттестацией в Solana,
«что было дальше» по историческим аналогам, ежедневный Behavior Report.
Движок — библиотека `sol-core` (`I:\CoinGeckoHack`, импорт `sol_core`).

Перед работой прочитай:
1. `docs/superpowers/specs/2026-12-09-solanascope-design.md` (§1, §4.6).
2. `I:\SolanaScope\docs\superpowers\plans\2026-12-09-00-master-plan.md`.
3. План своей дорожки: `I:\SolanaScope\docs\superpowers\plans\L<N>-*.md`.

**Планы и скиллы в `.gitignore`.** В git worktree их нет — читай и отмечай чекбоксы по абсолютному пути в `I:\SolanaScope`.

## Раскладка
```
backend/   Python-пакет `lens` (FastAPI): app, settings, scheduler, db, snapshots, cards, attest, history, reports, routes, scenarios/
web/       Vite + React + TS: src/api, src/lib, src/components, src/pages, src/wallet, src/mocks
```

## Правила
- Ветка `lane/<ID>` в отдельном worktree; мерж в `main` после ревью.
- До релиза ядра: `pip install -e ../../CoinGeckoHack` из `backend/`; после G2 — `sol-core @ git+https://github.com/NIkOS-0/sol-core@v0.1.0`.
- Ключи (CoinGecko, LLM) — только в `backend/.env`; во фронтенде ключей нет.
- Тесты без сети: CoinGecko — `FixtureProvider`, RPC — `respx`, фронтенд — моки из `web/src/mocks`.
- Каждый виджет с данными показывает «Data: CoinGecko».
- Числа в UI берутся из ответов бэкенда; объяснения не генерируются LLM.
- Перед PR: `cd backend && ruff check . && pytest -q`; `cd web && npm run lint && npm test`.
- Изменения API-контракта ядра здесь не делаются — только через `sol-core` и его `docs/contracts-changelog.md`.

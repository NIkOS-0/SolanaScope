# SolanaScope — переход к многопользовательскому веб-сервису (регистрация по email)

Статус: черновик на утверждение · Дата: 2026-12-14 · Аудитория: команда

Этот документ описывает превращение однопользовательского инструмента в публичный веб-сервис
с регистрацией и сессиями. Регистрация — **только email + пароль** через Supabase Auth.
Вход через крипто-кошелёк в этой итерации **не реализуется** (возможен позже как дополнительный
способ входа; кошелёк остаётся нужен только для Memo-аттестации share-карточек из основного дизайна).

## 1. Исходное состояние

- Нет пользователей и аккаунтов. Единственная «аутентификация» — общий `SERVICE_TOKEN` между
  agents и backend (`backend/lens/auth.py`).
- Agents спроектирован на одного пользователя: глобальный флаг `busy` (`agents/src/gateway.ts`),
  один `pendingAnswer`/`pendingRequest` в состоянии (`agents/src/runtime.ts`), один `createHuman` user,
  глобальный `lastSearch` (`agents/src/tools.ts`).
- Agents открыт наружу без авторизации и с `Access-Control-Allow-Origin: *` (`agents/src/main.ts`).
- Web — один экран без роутера, сессии и кошелька.
- Персистентности нет, кроме SQLite-кэша CoinGecko (`scope_cache.sqlite`).

## 2. Целевая архитектура

```
Браузер ──HTTPS──► Caddy (один домен)
                      ├── /            → web (static, Vite build)
                      └── /api/*       → backend (lens, FastAPI)
                                             │ X-Service-Token + X-User-Id
                                             ├──► agents (:8787, без published ports)
                                             │         │ X-Service-Token
                                             │         └──► backend /api/v1 (sol-core)
                                             ├──► Supabase Postgres (облако)
                                             └──► Supabase Auth (email/пароль, verify, reset)
```

Ключевые решения:
- **Один origin** (web и API на одном домене через Caddy): CORS не нужен, cookie сессии
  `SameSite=Lax` работает без обходных путей, agents доступен только внутри docker-сети.
- **Все Supabase-ключи только на backend.** Браузер видит лишь cookie сессии `ss_session`.
- **Supabase облачный** (не self-hosted): Auth, Postgres, бэкапы из коробки.

## 3. Модель данных

```
profiles(id uuid = auth.users.id, display_name, created_at, last_seen_at)
auth_sessions(id, user_id, token_hash, created_at, expires_at, revoked_at, user_agent, ip)
chat_sessions(id, user_id, title, created_at, updated_at)
messages(id, chat_session_id, role, content, created_at)
query_runs(id, chat_session_id, query_json, summary_json, calls_used, created_at)
usage_daily(user_id, date, searches, messages)
```

- Пароли, подтверждение email и сброс хранит Supabase Auth (`auth.*`); свои таблицы `auth.*` не трогаем,
  только FK `profiles.id → auth.users.id`.
- Миграции — Alembic против Supabase.

## 4. Аутентификация и сессии

- `POST /api/auth/register` → Supabase signup, отправляется письмо подтверждения.
- `POST /api/auth/login` → Supabase выдаёт токен → backend его проверяет → ставит `ss_session`.
- `POST /api/auth/recover`, `POST /api/auth/reset` → восстановление пароля через Supabase.
- `GET /api/auth/me`, `POST /api/auth/logout`.
- Наружу отдаётся только `ss_session` (HttpOnly cookie), **не** Supabase JWT.
- Токен сессии в БД хранится как sha256; ротация и отзыв поддерживаются.

## 5. Фазы

### Фаза 0. Подготовка
- Создать облачный Supabase-проект; получить `DATABASE_URL` (pooler), `SUPABASE_URL`,
  `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Настроить подтверждение email и шаблоны писем (встроенный SMTP для старта).
- Спайки: SSE через Caddy; мультисессионность `@mozaik-ai/core` (главный риск).

### Фаза 1. Backend auth (lens)
- Зависимости: `sqlalchemy>=2`, `alembic`, `psycopg[binary]`, `supabase` (или httpx к GoTrue).
- `settings.py`: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
  `SESSION_SECRET`, `SESSION_TTL_SECONDS`, `ENV`. В `prod` fail-fast без секретов; убрать дефолтный
  `dev-service-token`.
- Новые модули: `db.py`, `models.py`, `auth/session.py`, `routes/auth.py`, `migrations/`.
- `app.py`: auth-роутер публичный; core-роутер `/api/v1` остаётся за `require_service_token`
  (внутренний, agents→backend). CORS убрать (один origin) или сузить до dev.
- Тесты: валидный/невалидный токен, истёкшая/отозванная сессия, повторная регистрация, сброс пароля.

### Фаза 2. Web
- `Login.tsx`, `Register.tsx`, `VerifyEmail.tsx`, `Recover.tsx`, `Reset.tsx`.
- `AuthProvider` + `api/client.ts` (`credentials: "include"`), роутер (`react-router`), guard.
- Шапка: email/display name, logout. `VITE_API_URL` вместо `VITE_AGENTS_URL`.

### Фаза 3. Прокси чата и история
- `POST /api/chat` под сессией → SSE к agents (`X-Service-Token`, `X-User-Id`), запись
  `messages`/`query_runs`/`usage_daily`.
- `GET /api/chat/sessions`, `GET /api/chat/sessions/{id}/messages`, `DELETE`; `GET /api/usage`.
- Бесплатные квоты на пользователя (`USER_DAILY_SEARCHES`, `USER_DAILY_MESSAGES`) → 429 при превышении.

### Фаза 4. Agents: мультитенантность
- Убрать глобальные `busy` (`gateway.ts`), `pendingAnswer`/`pendingRequest` (`runtime.ts`),
  `lastSearch`/`searchRanThisTurn` (`tools.ts`) → состояние на turn/session.
- Убрать CORS `*` (`main.ts`); проверять `X-Service-Token` + `X-User-Id` на `/api/*`.
- `SERVICE_TOKEN` без дефолта (fail-fast).
- Семафор на Gemini RPM (глобальный) + очередь/лимит на пользователя (concurrency=1 на сессию).

### Фаза 5. Харденинг
- Cookie `HttpOnly; Secure; SameSite=Lax`, CSRF-защита мутаций (двойная cookie или проверка Origin).
- Rate limit на register/login/chat по IP и по user.
- Логи с request-id (без ключей и токенов), метрики расхода CoinGecko и Gemini.
- Страницы Terms/Privacy, политика хранения истории.

### Фаза 6. Деплой (Docker на сервере)
- `backend/Dockerfile`, `agents/Dockerfile`, `web/Dockerfile` (build → static).
- `docker-compose.yml`: `caddy`, `web`, `backend`, `agents` (без `ports`). Postgres-контейнера нет
  (Supabase облако).
- `Caddyfile`: автоматический TLS, `/` → web, `/api/*` → backend, `flush_interval -1` для SSE.
- `.env.production.example` (без секретов), миграции при старте backend, бэкап-стратегия Supabase.
- CI: `ruff check && pytest` (backend), `tsc --noEmit` (agents/web), `vite build`.

## 6. Монетизация

Пока сервис **бесплатный**. Схема `usage_daily` и квоты заложены так, чтобы позже добавить
подписку/token-gate без переделки данных.

## 7. Риски

1. **Мультисессионность Mozaik** (главный): если runtime односессионный — runtime на сессию с пулом
   или очередь на пользователя; решается спайком в фазе 0.
2. **Пул соединений Supabase**: маленький пул SQLAlchemy; transaction pooler требует
   `prepare_threshold=0` (или session mode :5432).
3. **SSE через Caddy** может буферизоваться без специальной конфигурации.
4. **Утечка `SUPABASE_SERVICE_ROLE_KEY`** = полный доступ к БД → только backend, никогда в `VITE_*`.
5. **Gemini RPM=10 на всех** — при росте пользователей нужен платный ключ или строгая очередь.

## 8. Явно вне этой итерации

- Вход и регистрация через крипто-кошелёк (Phantom/Solflare/Backpack).
- Demo-режим без логина.
- Монетизация и платежи.
- Memo-аттестация и share-карточки (из основного дизайна; кошелёк понадобится уже там).

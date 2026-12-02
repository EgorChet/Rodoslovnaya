# Деплой

Данные семьи в git не попадают (`data/`, `*.ged` в .gitignore).

1. **Supabase**: создать проект, в SQL Editor выполнить:
   ```sql
   create table app_state (key text primary key, value jsonb not null, updated_at timestamptz default now());
   alter table app_state enable row level security; -- без политик: доступ только у service key
   ```
2. **Загрузить дерево**: `SUPABASE_URL=… SUPABASE_SERVICE_KEY=… STORAGE=supabase npx tsx tools/import-gedcom.mts <файл.ged> "Имя Фамилия"`.
3. **Render (API)**: Web Service, root `api`, build `npm ci && npm run build`, start `npm start`. Переменные из `.env.example`.
4. **GitHub Pages (web)**: сборка `cd web && npm ci && npm run build` с `VITE_API_URL`; публикация папки `web/dist`.

Пароль админа один (правки и экспорт), пароль для семьи один (только просмотр).
Иконки: `node tools/make-icons.mjs`. Тесты: `cd api && npm test`.

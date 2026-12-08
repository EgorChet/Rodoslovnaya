# Деплой: GitHub + Supabase

Данные семьи лежат только в Supabase за паролем. В git их нет (`data/`, `*.ged` в .gitignore).

## 1. Supabase
1. Создать проект (supabase.com).
2. **Authentication → Users → Add user** (с галкой *Auto Confirm*):
   - `admin@rodoslovnaya.example` + ваш пароль админа
   - `family@rodoslovnaya.example` + общий пароль для семьи
   - при отдельном входе для ветки: `sergey@rodoslovnaya.example` + его пароль, затем **SQL Editor** → `supabase/branch-editor.sql` → Run
   (почты выдуманные, письма не отправляются; можно свои, тогда поменять их же в `supabase/schema.sql` / `branch-editor.sql` и в `VITE_*`).
3. **SQL Editor** → вставить `supabase/schema.sql` → Run.
4. **Settings → API**: скопировать *Project URL* и *anon public key* (они публичные).
5. В GitHub → Settings → Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ADMIN_EMAIL`, `VITE_FAMILY_EMAIL`, при необходимости `VITE_BRANCH_EMAIL`.

## 2. Загрузить дерево (в своём терминале, ключ не в чат)
```bash
SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_KEY=<service_role key> npm run import -- файл.ged "Имя Фамилия"
```

## 3. Сайт
Сборка: `cd web && npm ci && npm run build` с переменными из `.env.example` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_ADMIN_EMAIL`, `VITE_FAMILY_EMAIL`).
Папка `web/dist` выкладывается на GitHub Pages (публичный репозиторий или GitHub Pro) либо на Cloudflare Pages / Netlify (приватный репозиторий).

Админ (правки, экспорт) и семья (просмотр) входят в одно и то же поле пароля. Права проверяет Supabase (RLS), а не приложение.
Иконки: `node tools/make-icons.mjs`. Тесты: `npm test`.

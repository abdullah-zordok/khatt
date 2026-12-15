# خَطّ · KHATT

KHATT | Arabic typography lab, font pairing and poster design

مختبر محلي للخطوط العربية، مبني بـ React وTypeScript وVite. يحتاج Node.js حديثًا، واختُبر مع 24.16.0. نفّذ الأوامر من جذر هذا المجلد في PowerShell. عند العمل بالتوازي على هذا الجهاز استخدم المشغّل الموجود في المجلد الأب كما يلي.

## Quick start

Node.js 24 and npm

```sh
npm ci
npm test
npm run build
npm run dev
```

Open the local URL printed by the development server. The production build is in `dist/`.

This portfolio demo runs in the browser. Use sample data only.

[Asset credits and licensing](ASSETS.md)

## KHATT workspace domain

The guest toolbar saves only on explicit request. The snapshot includes editor and comparison settings, favorites, saved samples, active and saved font pairs, type systems and saved posters. It does not include unsaved poster drafts, font files, rendered images or unrelated storage. Use catalog fonts in the editor and comparison when saving. Saved recipes and posters can retain a local font fingerprint and require the original file again. The built-in catalog and OFL licenses are derived server-side.

In Posters → Poster projects, save a named project, edit its text or size and save again. Expand Previous versions under its row and choose Restore for editing. This loads a dirty draft with the current revision for conflict checks. Save to commit the edit or save a separate copy. Up to five earlier revisions per poster are retained. Deleting a poster removes its history from the next snapshot. The server rejects invalid sizes, unsupported weights, conflicting revisions, duplicate identifiers, orphan history and oversized snapshots.

Restore writes KHATT keys before reload. Reset removes the KHATT editor snapshot, collection, recipes, posters and both system-library keys. Run the local domain suite with `node --experimental-strip-types --test qa/domain-cloud.test.mjs`.

## Guest workspace API

الحفظ السحابي اختياري لكل متصفح. استخدم بيانات تجريبية فقط. الحفظ والاستعادة والحذف تتم من زر السحابة. مسح ملفات تعريف الارتباط يفقدك الوصول للنسخة المحفوظة.

The local UI works offline after loading. A manual save sends a validated snapshot to a Node Vercel Function. No sign-in is required. The server uses Zod, Drizzle and PostgreSQL. A random HttpOnly cookie identifies this browser for 30 days of inactivity. Only its scoped hash is stored in the database. Restore explicitly before editing a copy from another tab. A version conflict preserves the local changes and rejects the write.

1. Use Node 24 and run `npm ci`. In a disposable local PostgreSQL database run `db/schema.sql` once as an administrator. Set the generated application role's password separately using psql's `\password`.
2. Set `DATABASE_URL` in the server process environment with that restricted role. Use a loopback host for local tests. Never expose the URL through a Vite variable.
3. Run `npm test`, `npm run build`, `npm run test:api` and `npm run preview:api`. The standard front-end dev server alone does not serve the API. Integration tests require a disposable local database.
4. Deploy with the normal build command and a sensitive `DATABASE_URL` pointing to Supabase's transaction pooler on port 6543. Schedule `db/expire.sql` hourly as the migration owner. The build generates the server bundle outside the static site.

The endpoint at `/api/workspace` requires the header `X-Workspace: 1`. GET reads the snapshot. PUT and DELETE require same-origin JSON and a matching version. Writes replace the snapshot and its domain rows in one transaction under row-level security. Limits include 512 KiB input, 2,500 projected rows and 40 writes per IP per minute. Only use sample data.


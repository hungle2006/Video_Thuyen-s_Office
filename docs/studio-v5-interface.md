# V5 Studio — frontend
The original visual direction remains monochrome and task-driven, with a
neutral rail, white work surfaces, real original artwork as references, one
primary action per task and explicit human confirmations. The static browser
workspace and private V4.2 owner console are intentionally separate.
The monochrome palette applies to controls and layout only. Original artwork,
project thumbnails, video previews, and uploaded clips retain their source
colors for accurate visual review. No grading or recoloring is applied.
V5.3 uses concise Vietnamese task labels: remove redundant descriptions while
retaining explicit draft, manual handoff, review, and storage warnings.
Role labels are localized; stable English role keys and workspace storage
remain compatible with earlier versions.

## Build and run
- Local backend: `npm run start:local`, open `http://127.0.0.1:3000/studio`.
  Connect from Settings > Kết nối with the local owner token (memory only).
  Existing modules are reachable via the local-only "Dữ liệu sản xuất thật"
  panel. Owner API validations and actual media approvals remain unchanged.
- Static Vercel build: `node scripts/build-studio-preview.mjs`. Deploy **only**
  the allowlisted contents of `dist-studio/`. The root `vercel.json` also
  configures Git-linked Vercel deployments to run the same build and select
  that output directory rather than the legacy `public/index.html`. Keep the
  Vercel project build/output settings aligned with this file. No local API,
  token, private data, credentials, worker or paid model provider is deployed.
  The browser stores independent draft plans and manual review decisions in
  localStorage. It can export JSON/SRT drafts and open a clip temporarily from
  disk; clip bytes are not uploaded or retained. No actual model jobs or
  production approval are triggered.

## Design sources
Read the relevant primary SKILL.md files and supporting design guidance from
the five requested public GitHub repositories:
- Leonxlnx/taste-skill: workspace, hierarchy, real evidence, interaction.
- pbakaus/impeccable: operate mode, craft floor, polish, animate.
- nextlevelbuilder/ui-ux-pro-max-skill: UI system, accessibility, responsive,
  interaction and quick-reference checks.
- emilkowalski/skills: emil-design-eng, improve-animations and recipes.
- jakubkrehel/skills: better-ui, better-motion and better-interface.

These are design references, not runtime dependencies; their external launchers
and full skill catalogs are not installed or executed. Motion supports feedback
(150ms press/hover), focus (native dialogs with 280ms entrance and shorter
exit), and save feedback (180ms toast); CSS reduced-motion removes spatial
motion. Navigation and keyboard shortcuts change state immediately. No
animations hide navigation or depend on animation-end for correctness.

## Maintenance
- studio-model.js: data model, ordered gates, invalidation, export format.
- studio-views.js: escaped templates, navigation and form surfaces.
- studio.js: browser storage, actions, native dialogs, route and local adapter.
- studio.css: semantic tokens, responsive shell, state and motion.
- test/studio-browser-model.test.js: model persistence, approvals and output escaping.
- test/studio-deployment.test.js: regression check for Git-linked publishing,
  build isolation, unmodified media colors and neutral theme.
The preview is not a remote MCP client. Google Flow is a manual handoff;
Google Cloud Workflows remains unconfigured.

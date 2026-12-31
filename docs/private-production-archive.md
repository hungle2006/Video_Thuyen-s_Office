# Private production archive (owner-local)

Archive schema v1 stores a portable, metadata-only inventory for production handoff. Preserve the actual media, revision logs, QA receipts and source files in private storage; archive entries contain opaque references (not download links). Import never fetches those references, reads files, triggers model calls, changes production approval, or publishes content.

## Connect and import

1. Download the owner's previously saved private manifest to their computer. Never commit it (or any raw assets/credentials) to Git.
2. Start the authenticated localhost service with `npm run start:local`. Keep the generated owner token in memory only. Open `http://127.0.0.1:3000/archive` via the Owner Studio or Factory link.
3. Paste or select schema-v1 JSON (max 55 KB metadata). Click preview: the normalized manifest and deterministic SHA-256 are returned. Inspect before marking confirmation. Preview does not write state.
4. Import only that exact preview. The server validates the same hash and confirmation. Repeated equal IDs are unchanged; conflicting revisions are rejected atomically and must use a different revision ID.
5. Export compact JSON privately after each meaningful verified correction, and save the rich QA/skill companion in private storage. Never infer success from a reference alone.

## Schema

```json
{"schemaVersion":1,"productions":[{"id":"synthetic-v1","title":"Example","kind":"animation","status":"in_progress","episodeCount":1,"language":"en","subtitles":"vi","artifacts":[{"name":"Quality receipt","kind":"manifest","ref":"opaque_example","sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}],"note":"Synthetic example only"}]}
```

Artifact kinds: source, video, screenplay, storyboard, checkpoint, render_input, manifest, subtitle, audio, other. Optional ref/sha256/bytes fields are declarations, not proof of content. No live URLs, paths as refs, credential-like strings or unknown fields. A reported status is owner-declared metadata, not a final gate. Use human review and actual file verification separately. The credential detector is conservative, not comprehensive; do not put any secrets in free text.

The only archive routes are authenticated owner REST GET /api/v3/owner/archive and POST archive_preview / archive_import. Non-owner MCP is denied. Manifest records live in the protected local atomic state file and are not included in static Vercel build or MCP catalog. Owner token is not persisted by the page. The static preview remains a draft, not a private owner session.

## Related skills

Use `skills/film-production-recipes/SKILL.md` and `docs/production-recipes.md` for reusable, public-safe filming, dialogue, QA and revision workflows. For measured-dialogue interchange, see [timed dialogue manifest](timed-dialogue-manifest.md). Keep actual scripts, notes, media and job receipts off public GitHub.

---
name: credit-aware-film
description: Use before spending video-generation credits, repairing a movie, or scheduling a render. Route the smallest necessary repair while preserving native movement, approved media, commercial rights and zero paid spend.
---
# Credit-aware film
Read [ten-track research](../../docs/credit-aware-film-research.md). Verify exact licences/versions and current provider budgets.
1. Inspect source/rejected versions, lock approved hashes, assess actual defect visually. Never use camera/face micro-motion or interpolation to hide frozen bodies.
2. Copy/reuse approved picture; audio, SRT, cuts, mux and color are CPU-first. Use genuinely new pose-drawn motion only if authored path approved.
3. Lock screenplay, actual selected speech durations, 3–5 body poses, shot geography and hand/foot contact, timing, output format. Rough animatic is PREVIZ, not final.
4. Run the offline router `python tools/film-qa/credit_router.py < case.json`. Its recommendation is not permission, dispatch, or quality pass. All budget fields must be verified by operator. Use exact fresh receipt, zero cap, no persistent volumes, no duplicates. Reserve before any call; recover receipt/error and do not retry ambiguous jobs.
5. Test one highest-risk native shot, no batch until independent decode, full-body/camera-compensated QA, face/hand/foot/continuity, speech/viseme and actual cost checks. Use 1x/0.5x full playback and keyframes; technical PASS alone insufficient.
6. Record approved seconds and actual cost, revisit cheaper model only with regression. Use immutable motion/timeline keys, preserve rejected assets as evidence but exclude final.
7. Keep private assets, credentials, account receipts and exact private manifests out of public repo. Send completion event for verified job only, and never final completion until full movie accepted.

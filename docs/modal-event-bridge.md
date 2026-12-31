# Modal completion wake bridge (opt-in, fixed project)

The CPU supervisor emits exactly one public data-only marker on an owner-approved
dedicated pull request in this repository:
`OFFICE_MODAL_DONE v1 <random 32-lowerhex job ID> <PASS|FAIL>`.
It never publishes media, prompts, storage URLs, account tokens or error logs.
This is only a wake signal. Independently verify the job via a private job
receipt and authenticated Modal lookup before accepting the result.

- Assign a random job ID and store its Modal call ID, expected owner, input
  SHA-256 and private result receipt in authorized private state before launch.
- CPU supervisor waits for the GPU function and verifies/persists the private
  output; only then emits PASS. Errors emit FAIL; the receiver must still
  verify the actual terminal state. Signal transport failure does not become
  a render failure. For supervisor crashes, use a bounded scheduled fallback.
- Configure a separately approved GitHub fine-grained token restricted to this
  repository with Pull requests: Read and write, and metadata read. A token
  with that permission can do more than comment, so use a short lifetime,
  restricted secret access and revoke after the test. Never put it in code,
  CLI arguments, public issues, or render containers.
- In the selected Modal workspace, create secret
  `thuyen-office-event-github` containing only `OFFICE_EVENT_GITHUB_TOKEN`
  and the explicitly selected `OFFICE_EVENT_PR`. The probe is a bounded
  CPU-only ephemeral app. Do not deploy a public endpoint or schedule;
  invoke `modal run tools/modal-events/modal_probe.py --confirmed --job-id <32hex>`
  only after confirming free credits and a $0 net spend limit.
- The Dot subscription should be scoped to this exact PR, allow new
  conversation comments, verify exact marker and authenticated author
  hungle2006, deduplicate job ID and compare against private job receipt.
  A test marker is not a GPU job; no live proof until the event arrives.
- Direct tests: `cd tools/modal-events && python -m unittest -v`.

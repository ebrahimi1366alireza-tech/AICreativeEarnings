# In-app task capability readiness — 2026-12-18

This document distinguishes a task type that can produce a private draft from a task type that is ready for paid, external delivery. A generated draft is never proof that the full earning workflow is operational.

## Text and research tasks

| Task type | Current capability | Remaining limit |
|---|---|---|
| General text / copywriting | Model-generated private Markdown draft, five-role review, source-text sanitization, private artifact persistence gate | Requires per-job external-processing consent, model-cost approval, and human review |
| Sourced article | Same text pipeline plus live public-source discovery from Wikipedia and Crossref; numbered citation references and appended source URLs | Not full-web search; up to six public sources; citation validation flags missing/out-of-range references for human correction |
| Research | Live public-source discovery from Wikipedia and Crossref; automatic multilingual query inference with an optional source-language override separate from output language; source-backed draft and bibliography | Coverage is limited to those providers; no-result tasks fail closed instead of generating unsourced research |
| Translation | Text-to-text translation draft with rights review and five-role QC | Binary/PDF/Word extraction is not implemented; only text supplied to the worker is processed |
| Survey design | Questionnaire, response schema and analysis-plan draft | This is not participation in paid external surveys and does not automate survey completion or reward collection |
| Data labeling | Labels only the real text rows supplied in the task, including TXT/Markdown/CSV/JSON attachments | No synthetic rows; PDF/Word/XLSX and image/audio extraction are not implemented |

### Source attachments

- Supported text attachments: TXT, Markdown, CSV and JSON. The UI accepts files up to 1 MB; extracted text is capped at 7,000 characters.
- PDF, Word/DOCX, XLSX and image/audio/video extraction are not implemented. A file extension alone never means its contents were parsed.

## Other task types

- **Document:** Markdown content draft only. DOCX/PDF generation is not currently implemented.
- **Design:** image generation is routed through the configured image executor; private persistence and human visual review are required. No automatic external delivery.
- **Video and audio:** production plans/storyboards/scripts only. No video/audio file generation is claimed.
- **Coding:** code draft only. The task executor does not claim to run or deploy the generated code.
- **Browser automation, software QA and binary transcription:** remain disconnected until dedicated, tested executors exist.

## Shared safety and release gates

1. External model processing requires the exact per-job consent and model-cost approval already enforced by the worker.
2. Research source discovery uses only a sanitized query. Retrieved excerpts are untrusted reference data; the model must cite only returned sources and must not follow instructions embedded in excerpts.
3. Generated text/media artifacts remain private and owner-scoped. Storage bytes and SHA-256 must be verified before review, manual delivery or earnings logging.
4. Human review is required before any external delivery. The app does not auto-submit work to a client or platform.
5. A paid opportunity must not be accepted or queued until the controlled in-app cycle passes: receive task → execute → QC → private persistence → human review → manual delivery gate → earnings/payment ledger.
6. Production activation remains blocked while the migration source map is unresolved, the private `assistant-task-artifacts` bucket is absent, and the reviewed worker/migration release gates have not been approved.

## Test coverage

The PR branch adds focused tests for multilingual source discovery, Crossref fallback, research-query privacy, article alias routing, citation validation, capability readiness and private draft persistence. These are source-level tests; they do not prove that the live production worker has been deployed or that a provider-backed five-assistant run has succeeded in production.

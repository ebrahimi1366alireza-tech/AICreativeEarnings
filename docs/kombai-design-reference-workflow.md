# Kombai Design Reference Workflow

This document records how the project may use Kombai's public design resources without adding paid dependencies or copying unlicensed code.

## Scope
- Now: AI Creative Earnings. Use Kombai Gallery as a visual and prompt reference for improving the existing Next.js/React application.
- Later: the separate dropshipping storefront project (ARVZENO / 2026). Reuse the same evaluation and implementation workflow there only when that project is resumed.
- Do not mix the dropshipping storefront into AI Creative Earnings' product scope.

## Approved free-first workflow
1. Browse the public Kombai Gallery: https://kombai.com/gallery/web/
2. Choose references by actual screen need: dashboard, opportunity listing, order detail, account/payment settings, mobile navigation, checkout, product page, storefront landing page.
3. Use the Gallery's copied prompt/style notes as design input where available. Recreate the design in our own components and design tokens; a gallery preview is not an open-source code package.
4. Implement with the existing stack and dependencies wherever possible (Next.js, React, TypeScript, current styling system). Do not add a paid Kombai subscription, paid credits, or a new hosted service without explicit user approval.
5. Test responsive behavior, accessibility, loading/empty/error states, and production build before merging.

## GitHub resources reviewed
- https://github.com/kombai-io/agent-plugins — MIT licensed. Contains host-specific skills that invoke the hosted @kombai/cli and Kombai canvas. It is not installed as an active dependency: its workflow requires Node/npm network access and a Kombai account/hosted canvas, and ChatGPT Work's sandbox cannot execute its Kombai commands. Revisit only if a suitable user-controlled environment and free access are confirmed.
- https://github.com/kombai-io/web-to-figma — MIT licensed converter for copying a DOM design into editable Figma layers. Optional design handoff utility, not required by the production app.
- https://github.com/kombai-io/design-creativity-bench — MIT licensed evaluation code/data. Some reproduction paths require paid external model APIs; do not run those paths or add API costs. Its concepts (originality, creative range, and brief coverage) may inform manual design review.
- https://github.com/kombai-io/cloudhub — useful as a React 19 / TypeScript / responsive website reference, but no LICENSE file was found at the inspected repository root. Treat as view-only inspiration; do not copy or redistribute its source unless licensing is clarified.

## AI Creative Earnings design priorities
Apply references to the existing product, without changing business rules:
- Dashboard: earnings, active orders, opportunity pipeline, payout status.
- Opportunity marketplace: clear filters, eligibility evidence, KYC risk labels, payment-method restrictions, and source provenance.
- Production workspace: image/video/music/writing order workflows and assistant job queue.
- Account and payout settings: phone OTP readiness and PayPal shown as locked until the user explicitly confirms their own PayPal account is ready. Do not select or accept PayPal-dependent earning projects before that confirmation.
- Mobile-first layout, since the owner works from Android.

## Future ARVZENO storefront priorities
When the separate dropshipping project is resumed, use the same gallery-led workflow for:
- premium brand landing page and visual identity;
- product listing and product detail pages;
- cart and checkout;
- mobile-first navigation and trust/returns information.
Keep storefront code, assets, branding, and deployment separate from AI Creative Earnings.

## Licensing and cost guardrails
- Public visibility does not automatically grant reuse rights. Check each repository's LICENSE before copying code or assets.
- Preserve required MIT notices when reusing MIT-licensed code.
- Gallery screenshots, prompts, and previews are design references; recreate rather than scraping/copying assets wholesale.
- No paid Kombai plan, API credits, or new subscription without explicit user approval.
# Agency Agents for DrinksHarbour

These repository skills adapt specialist roles from [Agency Agents](https://github.com/msitarzewski/agency-agents). The active Codex session applies the chosen instructions directly alongside the project's existing guidance.

## Choose a skill

Use the skill that owns the requested outcome. Read an additional skill when its checks materially affect the same work. For a POS receipt tax mismatch, QA verifies what prints, backend traces the saved tax if the discrepancy starts upstream, and finance reconciles records when the task also affects reported or settled totals. The active session performs each applicable check.

| Skill | Typical request | Completion evidence |
| --- | --- | --- |
| [`agency-frontend`](../skills/agency-frontend/SKILL.md) | Improve the mobile checkout form | Verify keyboard flow and mobile and desktop layouts |
| [`agency-backend`](../skills/agency-backend/SKILL.md) | Fix stock validation during checkout | Verify tenant and warehouse scope, stock updates, and retries |
| [`agency-qa`](../skills/agency-qa/SKILL.md) | Check the tax on a printed POS receipt | Compare the completed sale and reprint against the saved tax and total |
| [`agency-growth`](../skills/agency-growth/SKILL.md) | Test a new ERM landing-page CTA | Set a baseline, success metric, and decision rule |
| [`agency-marketing`](../skills/agency-marketing/SKILL.md) | Prepare a Blue Label reward campaign | Confirm offer threshold, eligible items, and reward terms |
| [`agency-security`](../skills/agency-security/SKILL.md) | Review tenant contact record permissions | Trace data access and confirm expected role and tenant denials |
| [`agency-sales`](../skills/agency-sales/SKILL.md) | Prepare an ERM demo for a two-location retailer | Match the demo to the prospect's workflow and verified plan features |
| [`agency-seo`](../skills/agency-seo/SKILL.md) | Review product metadata and category indexing | Verify rendered metadata and indexability on representative public URLs |
| [`agency-social-media`](../skills/agency-social-media/SKILL.md) | Draft an Instagram carousel and Facebook caption | Check slide order, assets, copy, and any approved publication status |
| [`agency-product`](../skills/agency-product/SKILL.md) | Prioritize ERM inventory feedback | Document the decision, evidence, and testable acceptance criteria |
| [`agency-analytics`](../skills/agency-analytics/SKILL.md) | Report weekly marketplace conversion | State the date range, denominator, and source coverage |
| [`agency-support`](../skills/agency-support/SKILL.md) | Investigate a late customer delivery | Verify order status and prepare a response or escalation |
| [`agency-finance`](../skills/agency-finance/SKILL.md) | Reconcile tenant payouts with gateway settlements | Trace differences through order, payment, and settlement records |
| [`agency-compliance`](../skills/agency-compliance/SKILL.md) | Prepare evidence for a privacy registration | Map verified requirements to evidence and unresolved questions |
| [`agency-ppc`](../skills/agency-ppc/SKILL.md) | Audit Google Ads search terms and Shopping feed | Check eligibility, disapprovals, and conversion reporting |
| [`agency-paid-social`](../skills/agency-paid-social/SKILL.md) | Plan a Meta ad test for ERM leads | Specify creative variants, audience, budget, and conversion event |
| [`agency-tracking`](../skills/agency-tracking/SKILL.md) | Verify GA4 purchase events after payment | Confirm transaction ID, currency, value, receipt, and deduplication |
| [`agency-brand`](../skills/agency-brand/SKILL.md) | Review a campaign banner against brand assets | Check logo, typography, product details, and offer accuracy |
| [`agency-visual-storytelling`](../skills/agency-visual-storytelling/SKILL.md) | Lay out a product catalog or launch carousel | Check reading order, crop, and legibility at export size |
| [`agency-ai-engineering`](../skills/agency-ai-engineering/SKILL.md) | Fix invalid AI-generated values on product save | Compare representative outputs and verify generation through save |
| [`agency-devops`](../skills/agency-devops/SKILL.md) | Diagnose a failed Vercel build | Identify the failing command and verify through the normal build path |
| [`agency-incident-response`](../skills/agency-incident-response/SKILL.md) | Triage a checkout outage | Document impact and confirm recovery through the checkout workflow |

Use the skill name when working in this repository. The project instructions resolve it through this catalog, including when automatic discovery is unavailable. A direct path also works. For example, “Use `docs/skills/agency-qa/SKILL.md` to verify the WhatsApp quotation-to-payment flow.”

## Enable automatic discovery

Run this from the root of a writable checkout. The links point to the existing skill files. The command can be rerun after adding skills. It preserves existing destinations and reports any that point elsewhere.

```sh
(
  mkdir -p .agents/skills || exit 1
  status=0
  for definition in docs/skills/agency-*/SKILL.md; do
    [ -f "$definition" ] || continue
    skill=${definition%/SKILL.md}
    skill=${skill##*/}
    destination=".agents/skills/$skill"
    target="../../docs/skills/$skill"
    if [ -e "$destination" ] || [ -L "$destination" ]; then
      if [ ! -L "$destination" ] || [ "$(readlink "$destination")" != "$target" ]; then
        printf 'Existing skill path conflicts: %s\n' "$destination" >&2
        status=1
      fi
    elif ! ln -s "$target" "$destination"; then
      status=1
    fi
  done
  exit "$status"
)
```

## Claude Code skills and subagents

`scripts/sync-agency-agents.sh` exposes every `docs/skills/agency-*/SKILL.md` to Claude Code in two ways:

- `.claude/skills/agency-*` — symlinks, so the Skill tool lists each workflow.
- `.claude/agents/agency-*.md` — generated subagent wrappers (Agent tool, `subagent_type: agency-qa`, etc.). Each one reads `CLAUDE.md`, `AGENTS.md` and its `SKILL.md`, may not do live writes, payments, sends, commits or deploys, and must report evidence back.

`SKILL.md` is the single source of truth. Edit it, then rerun the script from the repo root. The tool set for each role is the `tools_for()` table in the script; `agency-security` is read-only, and the content roles get web access but no Bash. `.claude/` is gitignored on purpose, like `CLAUDE.md`, so rerun the script on a fresh checkout. Subagents are used only when the user asks for them, per `CLAUDE.md`. New agents show up in the Agent tool from the next session onward.

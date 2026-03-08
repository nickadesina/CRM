# Soc-Climb Demo Notes (Scope-Disciplined)

## Positioning
- "I didn't want to rebuild anything. The graph already worked, so I added a dealflow and meeting-prep layer on top of it."
- This is an internal workflow extension, not a new CRM product.
- Focus on operational utility: faster prep, better intro routing, less manual stitching.

---

## Demo Flow (Use This Exactly)
1. Start with an empty graph.
2. Add a founder via screenshot.
3. Show fields auto-populate.
4. Save and show auto-connection.
5. Click a connected person.
6. Toggle `Meeting Prep`.
7. Show ranked warm intro path.
8. Stop.

---

## What To Say (Calm, Matter-of-Fact)
- "The graph infers connection strength from multiple signals like school overlap, company overlap, and time overlap in org history."
- "Once a person is saved, the graph updates automatically so prep context is available immediately."
- "Meeting Prep stays optional; person details are always the default context."

---

## What Not To Explain Unless Asked
- Dijkstra/pathfinding internals
- Scoring weight math
- Architecture deep dives

If asked, answer briefly and return to workflow.

---

## Seed Data Checklist (Before Demo)
- 10-15 realistic people in the graph.
- Include at least:
  - One OpenAI-style overlap
  - One Stripe overlap
  - One angel investor
  - One board role with time overlap
  - One explicit strong tie
- Sanity check that intro paths look plausible (not synthetic).

---

## Interaction Readiness Checklist
- Path highlighting responds immediately on hover.
- No noticeable flicker when selecting nodes or paths.
- No console errors during the full 8-step run.
- Meeting Prep appears only when toggled and never replaces Person Details.

---

## Scope Guardrails
- Do not add pipeline dashboard, analytics, syndicate analysis, audit logging, auth, bulk import, SQLite migration, or predictive scoring.
- Keep changes limited to polish, positioning, and the existing meeting-prep flow.

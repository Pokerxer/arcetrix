# instagramDm — Instagram DMs answered by the storefront chatbot

Task file: `docs/superpowers/specs/RESUME-instagram-dm-chatbot.md` (env vars, go-live steps).

## Flow
Meta POSTs `/api/instagram/webhook` → `verifySignature` (HMAC-SHA256 of the **raw** body with
`INSTAGRAM_APP_SECRET`, header `x-hub-signature-256`) → `parseWebhook` → `handleMessage` per
message → `chatbot.service.handleChatbotQuery` (marketplace, `tenantId: null`) →
`formatReply` → Graph `POST /{page-id}/messages`.

## Rules (do not break)
1. **Signature first.** No valid signature → 401, nothing stored, nothing sent.
2. **Dedupe on `mid`.** Meta retries; the unique index on `InstagramDmMessage.mid` is the lock.
   Insert the inbound row *before* calling the chatbot, so a retry finds it and stops.
3. **Kill switch.** Replies are sent only when `INSTAGRAM_DM_AUTO_REPLY === 'on'`. Otherwise the
   inbound message is stored and nothing is sent.
4. **Never message first.** We only reply to an inbound message, immediately (24h window).
5. **Humans win.** An echo (our page's own message) whose `mid` we did not send = the owner
   typed in the Instagram app → pause that thread 12h. A customer asking for a
   human/agent/person → handover text, pause 24h.
6. **Bounded.** Max 20 bot replies per customer per hour; reply text ≤ 1000 chars (Graph limit).
7. **Catalogue truth comes from the chatbot only** — this module never prices or names
   products itself; it only turns the chatbot's answer + product list into plain text with
   `drinksharbour.com/product/<slug>` links.
8. Text only in v1; attachments get `NON_TEXT_REPLY`.

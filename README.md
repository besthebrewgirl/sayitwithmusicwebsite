# Say It With Music website

Rebuild of sayitwith-music.com, moving off Wix. The live Wix site stays in place until the new one is approved.

- `public/shop/` test version of the shop, cart and checkout. It takes no payment and is not yet joined to the server.
- `server/` order system: Stripe payment, books to Lulu, clothing to Printful, tracking back. It starts in sandbox and draft mode.

Order rules are in `server/src/catalog.js`: 30 copies minimum per student book, and at least one matching instructor's book with it.

## Still needed before live orders
Stripe, Lulu and Printful keys (stored as server secrets, never in this repository), print-ready book PDFs, Lulu product codes, Printful variant IDs, real shipping rates, and an email service for tracking messages.

## Tests
`cd server && npm test`

# Say It With Music website

Rebuild of sayitwith-music.com, moving off Wix. The live Wix site stays in place until the new one is approved.

- `public/` the rebuilt site: 82 pages, their embedded sections, pictures, fonts, and the shop, cart and checkout. Checkout is a test version: it takes no payment and is not yet joined to the server.
- `tools/convert.py` rebuilds `public/` from a saved copy of the old site. Hand edits to generated pages are lost if it is run again; `assets/site.*`, `assets/cart.*` and `checkout.html` are not touched.
- `server/` order system: Stripe payment, books to Lulu, clothing to Printful, tracking back. It starts in sandbox and draft mode.

Order rules are in `server/src/catalog.js`: 30 copies minimum per student book, and at least one matching instructor's book with it.

## Still needed before live orders
Stripe, Lulu and Printful keys (stored as server secrets, never in this repository), print-ready book PDFs, Lulu product codes, Printful variant IDs, real shipping rates, and an email service for tracking messages.

## Not rebuilt yet
The three password-protected ACCESS curriculum pages, category page filters and sorting, and an admin area.

## Tests
`cd server && npm test`

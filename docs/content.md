# Content and sourcing guidelines

Lessons live in `content/articles/<domain>/<slug>.md`, with YAML front matter (validated by
`packages/content/src/schema.ts`) and a Markdown body.

## Standards

- **2–5 minutes** of reading: about 400–1,000 words. Reading time is computed at build time at 200 words a minute.
- **Sources are required.** List at least two, and prefer primary works, encyclopedias with
  editorial review, and university or museum pages. Every URL must point to a real page. A source
  without a stable URL, such as a book or a 1936 journal paper, is cited by title, publisher and
  date.
- **No invented quotations.** A pull quote with no attribution is the lesson's own words. A pull
  quote with an attribution must be a real, verifiable quotation.
- **Accuracy over flourish.** If a claim is disputed, say so. Use round numbers when precision would
  be false.
- Each lesson ends with a **reflection question**.
- No images are fetched from the internet. Hero illustrations are generated SVGs, derived from the
  slug and the domain, which is why `content/images/` is empty.

## Workflow

1. Write the article. Draft articles use `status: draft` and are never assigned.
2. Run `pnpm content:build`. The catalog build rejects invalid front matter, unsafe links and
   duplicate slugs.
3. Run `pnpm db:seed:sql` to regenerate `supabase/seed/seed.sql`. CI fails if the seed is stale.

## Allowed Markdown

Headings (`##`, `###`), paragraphs, emphasis, strong text, inline code, links (http, https and
mailto only), lists, block quotes (rendered as pull quotes), horizontal rules and images. Raw HTML is
dropped. The renderers turn the block AST into React elements and never inject HTML.

import { resolveApplicationContext } from "../application/context.mjs";
import path from "node:path";

import { readCatalogs } from "./catalogs.mjs";
import { generateMessages } from "./generate.mjs";
import { runReview } from "./review.mjs";

const ROOT = resolveApplicationContext().appRoot;
const REVIEW_ROOT = path.resolve(process.env.I18N_REVIEW_ROOT ?? ROOT);
try {
  const catalogs = await readCatalogs({ root: ROOT });
  const generated = await generateMessages({ root: ROOT, catalogs, check: true });
  const reviewCatalogs = REVIEW_ROOT === path.resolve(ROOT) ? catalogs : await readCatalogs({ root: REVIEW_ROOT });
  const review = await runReview({ args: ["check"], root: REVIEW_ROOT, catalogs: reviewCatalogs });

  console.log(`${generated.modules} message modules; locales: ${generated.locales.join(", ")}`);
  if (review.exitCode === 0) {
    console.log(review.output);
  } else {
    console.error(review.output);
    process.exitCode = review.exitCode;
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
if (process.exitCode) {
  console.error("[guidance] Authored translations and generated contracts share one catalog source. Review meaning, placeholders and each enabled locale in context before accepting exact keys; never blanket-accept or edit generated messages.\nSee docs/i18n/translation-review.md and docs/engineering-governance/i18n.md.");
}

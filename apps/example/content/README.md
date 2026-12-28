# Authored publication source

The application owns these publication facts. [content-sources.ts](../config/content-sources.ts) selects the [guides](guides/README.md) tree as the docs collection; the shared build plugin validates it and derives virtual manifest/text inputs.

[Server content composition](../server/content.ts) injects those native files into shared ContentService. The same publication decisions feed the home page, typed operation and article route; browser code does not read these files directly.

README navigation is excluded from native article discovery. Editing publication content or frontmatter changes the product build input.

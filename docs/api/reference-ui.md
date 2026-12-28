# Swagger UI

> [文档地图](../README.md) · [领域入口](README.md)

The standalone localized page at `/swagger` embeds a static Swagger UI document from
`public/swagger-ui/index.html`. The existing RSC reference at `/docs/api` remains the primary
reference. Both use the public document at `/api/v1/openapi.json`; this browser neither imports nor
maintains a second OpenAPI document and never loads the admin specification. Swagger is a developer
tool, so its route and layout are independent of the MDX/CMS document hierarchy and docs sidebar.
The previous unshipped `/docs/api/playground` entry has been removed without a compatibility alias.

## Assets and license

The exact development dependency **`swagger-ui-dist@5.34.1`** (Apache-2.0) is installed and locked.
Refresh its local assets explicitly with:

```sh
pnpm run swagger:prepare
```

`pnpm dev` and `pnpm build` already invoke this preparation before Vinext. Production builds
must have development dependencies available during this preparation step.

The script resolves the installed package, refuses a version other than 5.34.1, and copies only:

| Generated file under `public/swagger-ui/vendor/` | Purpose |
| --- | --- |
| `swagger-ui-bundle.js` | Browser runtime, loaded by the iframe only |
| `swagger-ui.css` | Upstream UI styling |
| `LICENSE` | Full upstream Apache-2.0 license |
| `NOTICE` | Upstream copyright attribution |
| `swagger-ui-bundle.js.LICENSE.txt` | Bundled dependency license notices |

The generated `vendor/` directory is ignored by the repository `.gitignore` and recreated from the
locked dependency on every build. The checked-in HTML, initializer and embed styles remain the
owned shell. No CDN, standalone preset, React wrapper, source maps, sample specification, or OAuth
redirect page is copied. Never import the Swagger bundle from a Worker, server component or client
component. Cloudflare serves it as a static asset.

To upgrade, review the upstream release and license changes, change the exact dependency and the
version in `packages/tooling/src/commands/prepare-swagger-ui.mjs`, regenerate the assets, then have the coordinator run
the verification below. Keep all three attribution files with the copied bundle.

## Browser contract

- Opening the page renders translated guidance and links without fetching Swagger assets. Clicking
  **Open Swagger** mounts the iframe and loads the public specification. Swagger fetches the
  specification automatically; API operations require the user's explicit **Try it out** and
  **Execute** actions.
- `supportedSubmitMethods` enables only GET and HEAD. The request interceptor enforces the same
  allowlist, requires `/api/v1/`, and binds requests to the current origin so local previews never
  call a configured production origin. Cookies are omitted and redirects are refused. Scope,
  authentication and rate limits still apply on the API. This UI restriction does not change the
  API's supported methods.
- External validation, URL query configuration and authorization persistence are disabled. No
  credential is prefilled. A scoped API key or an existing OAuth access token can be entered in
  Swagger's bearer field; it remains in iframe memory. Closing or retrying unloads that document.
  Use the existing authentication guide for OAuth client setup; the iframe has no popup permission
  or OAuth callback resources.
- The iframe sandbox grants scripts and same-origin access for the local API, while omitting
  forms, popups, downloads and top-level navigation. It isolates styles and the document lifecycle;
  the scripts and same-origin combination is not a boundary against malicious same-origin code.
  Its CSP limits scripts and connections to this origin, disables forms/frames/objects, and allows
  only local or data images. There is no inline script or external validator request.
- The initializer posts `swagger-ui:ready` after reading an OpenAPI document and
  `swagger-ui:failed` if required assets or the specification fail. The parent accepts only
  same-origin messages from its own iframe window. A 30-second timeout handles a missing
  initializer, inaccessible frame or stalled request. Failure unmounts the iframe and exposes a
  retry action; reference and JSON download links remain available above the browser.
- The frame supports narrow screens, scrolling request/response content, keyboard focus and reduced
  motion. Its preferred color scheme follows the parent iframe's `color-scheme`, and the embed CSS
  supplies light/dark overrides for the upstream UI. Swagger's native UI and machine contract retain
  upstream English; all project guidance, actions and status labels are localized.

### Trusted iframe exception

`swagger-frame.tsx` scopes a `react/iframe-missing-sandbox` exception to the single iframe because
the rule rejects the required `allow-scripts allow-same-origin` pair. Its source is the fixed
`FRAME_PATH` (`/swagger-ui/index.html`), which loads the locally prepared, version-checked
`swagger-ui-dist@5.34.1` bundle and the checked-in initializer. No caller can provide another frame
or specification URL; `queryConfigEnabled` is false. These scripts are trusted deployed application
code. The iframe provides separate styles, scrolling and an unloadable credential lifecycle; it
does not protect the application against a compromised Swagger bundle.

Scripts are required to render Swagger. Keeping the document's origin is required for the
same-origin specification/API fetches and the parent's origin-checked readiness messages. Removing
`allow-same-origin` would give it an opaque origin and require a new transport adapter or broader
CORS. This exception retains the existing API's CORS policy and all current request restrictions.
The fixed document also sets a self-only script/connect CSP, and the sandbox withholds forms,
popups and top-level navigation. Neither restriction is treated as protection from malicious
same-origin code. If the frame or script sources become configurable or untrusted, remove this
exception and establish a separate origin/transport boundary before loading them.

## Integration and verification

The owning implementation task is
[`.controller/public-site/tasks/swagger.md`](../../.controller/public-site/tasks/swagger.md).
Project copy uses `PublicSite.Swagger`, including `PublicSite.Swagger.meta` for metadata. The RSC
page translates labels before passing them to the small client component, so no client namespace
registration is required. The English, Spanish and Chinese catalogs contain this namespace.

`API_SWAGGER_PATH` declares the `/swagger` path, registered in `STATIC_PUBLIC_ROUTES` with
`PublicSite.Swagger.meta` for metadata, sitemap, Markdown and llms discovery. It is not a docs route
or a docs search result. The API reference and public footer link directly to it. Its shared public
page layout supplies the introduction and content width, without the docs sidebar. Static resource
URLs include `.html` and asset extensions and bypass locale rewriting without a new non-localized
route segment.

The implementing worker ran no checks or builds. Actual coordinator results live in the
[integration task](../../.controller/public-site/tasks/integration.md). When upgrading, verify:

1. en/es/zh metadata, page copy and localized reference/authentication links; usable layout at
   375px and desktop widths, light/dark themes and keyboard navigation.
2. No Swagger assets or specification request before opening; local bundle/CSS and the sole public
   specification URL afterward; no validator/CDN/admin-spec traffic.
3. GET/HEAD operations require explicit execution. Other methods have no execution controls, and
   the interceptor rejects non-allowlisted methods/paths. Requests target the preview origin even
   if the specification declares a different server, and contain no cookie credentials.
4. Authorization is not restored after closing/reopening or reloading. No automatic API operation
   is sent after opening or entering a bearer credential.
5. Missing bundle, CSS, initializer and unavailable/invalid specification show the translated
   fallback and working reference/download links; retry recovers when resources return.
6. Generated attribution files are served with the static assets, and no Swagger JavaScript is
   imported into the Worker or regular page bundle.

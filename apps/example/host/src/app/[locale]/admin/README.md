# Staff Admin route group

The [optional catch-all]([[...path]]/README.md) redirects the exact old public `/admin/publications` address to `/library/preview` before admission. All remaining `/admin/*` routes require the native live staff host gate and mount the genuine AdminApp. The current shared identity installation is still required; the route supplies no fake staff identity.

The [runtime facade](../_components/runtime/README.md) preserves one application export for Host and standalone Vite. See [localized routes](../README.md) for the surrounding HTML and public pages.

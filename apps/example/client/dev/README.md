# Standalone library bootstrap

[main.tsx](main.tsx) loads canonical UI styles and the selected catalog. [application-entry.tsx](application-entry.tsx) dispatches the current document to the same Product, staff Admin or public preview export used by the Host. Both development origins reuse this boundary, so Admin sign-in document exits can return to the genuine Admin entry; the exact legacy preview address redirects before admission. No router or identity implementation is copied here.

Routes and state live in [src](../src/README.md); Vite/proxy configuration lives in the [client entry](../README.md). The production entry is composed by the [Host](../../host/README.md).

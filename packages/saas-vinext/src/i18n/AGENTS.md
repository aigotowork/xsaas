# Framework locale adapters

Read [the adapter map](README.md) and the [pure runtime boundary](../../../i18n/AGENTS.md). This directory alone owns Next headers/cookies, request-cached translation and framework navigation.

Keep `locale.ts#getUserLocale` precedence intact: disabled negotiation → default, bearer → enabled account preference/default without framework reads, then forwarded URL locale, device cookie, account preference and Accept-Language. The stored-preference step lazy-loads selected `@xsaas/app/server/request-locale.ts#readStoredLocale(): Promise<string | null>`. Starter composes the native session reader; an app without identity explicitly supplies no stored preference. Never import default auth/session composition from the generic locale pipeline. `new-account-locale.ts` uses an enabled entry locale before request fallback.

Browser locale persistence belongs to `@xsaas/i18n/locale-cookie.client.ts`; Vinext has no second facade or Actions implementation. Independent SPA routing belongs to its owning React router. Run task-scoped generation and checks per root [AGENTS](../../../../AGENTS.md#check-scope-and-ownership).

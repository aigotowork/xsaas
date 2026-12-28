# AI text

The public entry exports `runAiText` and its input contract. Callers supply the Workers AI binding explicitly; the module does not resolve an environment or create a default client. `DEFAULT_AI_MODEL` owns model selection, and the adapter returns supported provider text or `null` when no text field exists.

This is a stateless provider adapter. The existing function already isolates its dependency, so it needs no service instance or factory. CMS supplies it through the application composition boundary.

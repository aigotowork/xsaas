/** @aiPurpose Generated message contracts; regenerate with node scripts/i18n/generate.mjs. */
export interface MessageCatalog {
"Blog": {
"Common": {
"postCount": "{count, plural, =1 {1 post} other {# posts}}";
};
"ListPage": {
"meta": {
"title": "Blog";
"titleWithPage": "Blog - Page {page, number}";
"description": "Read our latest articles and updates";
};
"title": "Blog";
"description": "Read our latest articles and updates";
"browseByTags": "Browse by Tags";
"browseByAuthors": "Browse by Authors";
"empty": "No blog posts published yet.";
};
"Post": {
"backToBlog": "← Back to Blog";
"updated": "Updated: {date}";
"onThisPage": "On This Page";
};
"Authors": {
"meta": {
"title": "Blog Authors";
"description": "Browse blog posts by author";
};
"title": "Blog Authors";
"description": "Meet the people behind our content";
"backToBlog": "← Back to Blog";
"empty": "No authors found.";
};
"AuthorDetail": {
"meta": {
"title": "{name} - Blog Authors";
"description": "Browse blog posts by {name}";
"notFound": "Author Not Found";
};
"unknownAuthor": "Unknown Author";
"backToAuthors": "← Back to all authors";
};
"Tags": {
"meta": {
"title": "Blog Tags";
"description": "Browse blog posts by tag";
};
"title": "Blog Tags";
"description": "Browse articles by topic";
"backToBlog": "← Back to Blog";
"empty": "No tags found.";
};
"TagDetail": {
"meta": {
"title": "{name} - Blog Tags";
"description": "Browse blog posts tagged with {name}";
"notFound": "Tag Not Found";
};
"backToTags": "← Back to all tags";
"empty": "No blog posts found with this tag.";
};
};
"Breadcrumb": {
"home": "Home";
"blog": "Blog";
};
"Client": {
"Admin": {
"Analytics": {
"inspectEvent": "Inspect {event} contract";
"deliverySnapshot": "Local rows available";
"deliveryNotAvailable": "Local status unavailable";
"deliverySummary": "Pending {pending, number} · retry {retry, number} · unknown {unknown, number}";
"title": "Analytics";
"description": "Choose a business question, inspect its measurement rules and copy a GA query.";
"configuration": "Collection configuration";
"openConfiguration": "Open configuration";
"missingConfiguration": "Missing or invalid configuration";
"observationLimit": "GA observes consented browser identities only; blocking, processing delay, thresholds and missing attribution affect results. A valid consent context does not prove a fresh GA session; delayed server facts may lack session-channel attribution.";
"localDelivery": "Local delivery snapshot";
"browserConfigured": "Browser ready to attempt";
"serverConfigured": "Server ready to attempt";
"yes": "Yes";
"no": "No";
"deliveryUnavailable": "Local delivery data is unavailable. No zero counts or delivery outcome can be inferred.";
"deliveryLimit": "Counts describe retained local outbox rows at page load, not a selected GA date range. HTTP accepted does not prove ingestion or appearance in GA reports. Refresh the page for a new snapshot.";
"openJobs": "Open scheduled jobs";
"category": "Business area";
"allCategories": "All business areas";
"filters": "Filters";
"search": "Search questions, events or fields";
"reset": "Reset filters";
"scenarioDirectory": "Analysis scenarios";
"scenarioCount": "{count, number} scenarios";
"chooseScenario": "Choose a scenario";
"emptyScenarios": "No scenarios match these filters.";
"unknownScenario": "The requested scenario is unavailable in this selection.";
"denominator": "Population and denominator";
"dateWindow": "Report window";
"windowValue": "Previous {days, number} complete days through yesterday, in Property timezone";
"conversionWindow": "Per-step Within interval";
"conversionValue": "Within {days, number} days after the previous step (not a total entry deadline)";
"notSpecified": "No ordered conversion window";
"unit": "Counting unit";
"technique": "GA technique";
"dimensions": "Dimensions";
"metrics": "Metrics";
"exploreSteps": "GA UI steps";
"limitations": "Limits and interpretation";
"fallback": "Authoritative business source";
"copySteps": "Copy GA steps";
"copyJson": "Copy request JSON";
"copyEndpoint": "Copy endpoint";
"events": "Events / funnel steps";
"optionalEvents": "Optional product steps";
"noGaEvents": "No GA events; use the owning operational source.";
"prerequisites": "Required product capabilities";
"noCapabilities": "No additional capability required";
"wiringUnverified": "Wiring describes the producers present in source, within their documented scope. Deployment switches, consent, configuration and observed GA data remain separate checks.";
"querySetup": "Data API setup";
"queryRequirements": "Replace the Property ID placeholder in the endpoint with a numeric Property ID. Supply your own OAuth credentials with Property read access in your API client. Register the listed event-scoped custom dimensions in GA Admin → Custom definitions; changes are not retroactive. The JSON is a request body; it contains no credentials.";
"queryLimits": "GA observes consented browser identities only; blocking, processing delay, thresholds and missing attribution affect results. A valid consent context does not prove a fresh GA session; delayed server facts may lack session-channel attribution.\nCheck dimensions/metrics with Data API checkCompatibility and metadata; inspect thresholding, sampling and rowCount, then paginate if needed. runReport counts do not prove event order.\nProperty ID is not Measurement ID. Requires OAuth and Property read access; no token or API secret belongs in this recipe. Custom definitions are event-scoped and not retroactive.";
"requestBody": "Data API request body";
"customDefinitions": "Required custom dimensions";
"none": "None";
"eventName": "Event name / source";
"meaning": "Durable fact / meaning";
"requiredFields": "Required parameters";
"optionalFields": "Optional parameters";
"keyEvent": "Suggested key event";
"eventDeclarations": "Event contract directory";
"emptyEvents": "No events match these filters.";
"fieldValues": "Allowed field values and GA setup";
"customDefinitionSetup": "Register these event-scoped parameters in GA Admin → Custom definitions before using their customEvent: dimensions. Suggested key events require a separate GA Admin setting.";
"privacyFields": "Only registered safe values are allowed. Item identifiers and names come from the published catalog; no personal IDs, raw search queries, tenant text or queue payloads are displayed.";
"states": {
"off": "Feature off";
"incomplete": "Configuration incomplete";
"configured-to-attempt": "Ready to attempt collection";
};
"deliveryStates": {
"pending": "Pending";
"retry": "Retry scheduled";
"accepted": "HTTP accepted (ingestion unverified)";
"unknown": "Transport outcome unknown";
"skipped": "Skipped";
"expired": "Expired";
};
"views": {
"analysis": "Scenario analysis";
"queries": "Data API queries";
"events": "Event contracts";
};
"categories": {
"acquisition": "Acquisition";
"account": "Accounts and identity";
"collaboration": "Workspace collaboration";
"commerce": "Catalog and commerce";
"content": "Pages, actions and search";
"operations": "Machine operations";
};
"units": {
"users": "Observed users";
"events": "Events";
"transactions": "Transactions";
"items": "Item units";
};
"techniques": {
"funnel": "Closed funnel exploration";
"free_form": "Free form exploration";
"none": "Operational source only";
};
"capabilities": {
"accounts": "Accounts";
"email_verification": "Email verification";
"workspaces": "Workspaces";
"invitations": "Invitations";
"catalog": "Published catalog";
"checkout": "Checkout";
"payments": "Confirmed payments";
"refunds": "Confirmed refunds";
"search": "Submitted search";
};
"sources": {
"browser": "Browser";
"auth": "Authentication";
"workspace": "Workspace";
"commerce": "Commerce";
};
"scenarios": {
"acquisition": {
"title": "Acquisition to explicit workspace adoption";
"question": "Which session channels bring signups, verification and explicit workspace adoption?";
"denominator": "Consented browser users entering session_start in the same closed funnel and observation window; not all account rows.";
"steps": "Explore → Funnel exploration; closed user funnel, selected report dates are the last 30 complete days.\nAdd session_start → sign_up → email_verified → workspace_created; allow intervening events and set Within 30 days after the previous step on each transition.\nWithin is per step, not a total 30-day activation deadline from entry. Selected dates truncate visible follow-up; use D1 for an exact entry-cohort deadline.\nBreak down by session channel or sessionSourceMedium, not first-user acquisition scope.\nAppend a product-owned first-value event only after its durable success contract exists.";
"limits": "The query is a signup breakdown, not ordered activation conversion. Workspace creation is adoption, not a generic first-value event. Automatic personal-workspace bootstrap is excluded; personal-only products must replace that step with their own durable first-value event.\nExplore Within applies after the previous step; report dates truncate follow-up rather than give an entry cohort equal observation time. Exact 30-day activation cohorts and P50/P95 timing require D1.";
"fallback": "Full signup cohort joined to verification, explicit workspace creation and the product's first-value fact within the same 30-day window.";
"queryQuestions": "Which session channels produced observed signup events and users?";
};
"authentication": {
"title": "Registration and login methods";
"question": "Which enabled authentication methods do users choose?";
"denominator": "Each event's observed users separately; repeated login events are not new accounts.";
"steps": "Explore → Free form; use method rows and separate exact sign_up and login filters.\nCompare event counts with users; use the acquisition funnel for subsequent activation.";
"limits": "A user's repeated logins can exceed user counts. Existing OAuth accounts and linking do not count as sign_up.";
"fallback": "Authoritative new accounts and durable authentication facts, where retained; never infer login from session hydration.";
"queryQuestions": "Which methods create new accounts?\nWhich methods authenticate returning users?";
};
"collaboration": {
"title": "Workspace and invitation adoption";
"question": "Are people explicitly creating workspaces, inviting collaborators and accepting invitations?";
"denominator": "Observed event counts and distinct browser users per event; invite_accepted / invite_sent is not a linked invitation acceptance rate.";
"steps": "Explore → Free form; rows eventName with exact workspace_created, invite_sent and invite_accepted filters.\nBreak down by workspace_type; member_role exists only on invitation events.\nDo not build a same-user sent → accepted funnel: sender and recipient are different people.";
"limits": "No workspace/invitation IDs enter GA. It cannot join sender and recipient or calculate tenant adoption or exact acceptance.";
"fallback": "Invitations created in a fixed cohort window joined by invitation identity to memberships accepted within 7 days; denominator includes pending/expired invitations.";
"queryQuestions": "How much observed collaboration activity occurred?";
};
"catalog_browsing": {
"title": "Plan and item browsing";
"question": "Which purchasable plans and add-ons are seen, selected and inspected?";
"denominator": "Item-list exposures for list selection; detail item views are a separate population. Repeated exposure is not a unique shopper.";
"steps": "Explore → Free form; compare list views and list selections using the same list/item and date filters.\nUse a separate itemId report for detail views; do not call a price-grid exposure view_item.\nIf detail follows selection, configure a funnel in that actual order; some products have no detail or selection step.";
"limits": "Divide selections by list exposures only after matching window/list/item filters; this is an exposure ratio, not user conversion.\nCatalog must use stable public IDs and names; no Stripe Price IDs or private product descriptions.";
"fallback": "Released sale selections and verified provider prices define availability; neither system records browsing unless a separate consented source exists.";
"queryQuestions": "Which lists and items were actually shown?\nWhich listed items were actively selected?\nWhich item details were viewed?";
};
"checkout_funnel": {
"title": "Item detail to confirmed payment";
"question": "Where do observed shoppers drop between detail, usable checkout and confirmed payment?";
"denominator": "Consented browser users entering view_item in a closed ordered funnel; purchase users divided by entrants, not purchases divided by checkout events.";
"steps": "Explore → Funnel exploration; closed view_item → begin_checkout → purchase, selected dates last 28 complete days, intervening events allowed.\nSet Within 7 days after the previous step on each transition. This permits up to 14 days across two transitions; it is not a total 7-day conversion deadline.\nAdd select_item only where real product navigation places it; each added transition has its own Within interval.\nUse supported event/user breakdowns. Item-scoped metrics belong in the separate item report; check compatibility before item conditions.\nbegin_checkout means provider session created; purchase requires confirmed positive payment with the same consented attribution context.";
"limits": "runReport cannot enforce order, elapsed time, closed-funnel membership or same-item joins. Event-count ratios are not funnel conversion.\nExplore Within limits each transition. Selected dates truncate follow-up; an exact total 7-day entry-to-purchase cohort requires D1 or a separately verified API query.\nMissing consent/client identity, expired attribution or payment after the window creates gaps. runFunnelReport uses a separate v1alpha contract and is not generated here.";
"fallback": "Durable checkout attempts joined to canonical confirmed economic transactions within 7 days; reconcile all provider payments, including those unobservable in GA.";
"queryQuestions": "Which funnel steps have observed activity? (not conversion)";
};
"purchase_trend": {
"title": "Confirmed purchase trend";
"question": "How do observed transaction counts and gross merchandise revenue change over time?";
"denominator": "Confirmed positive economic transactions, once per canonical transaction_id; one invoice with several items is one purchase.";
"steps": "Explore → Free form; rows date (or yearWeek/yearMonth), exact eventName = purchase.\nUse ecommercePurchases for transactions and grossPurchaseRevenue for gross observed revenue; avoid item dimensions in this transaction report.\nCompare equal complete periods in Property timezone, request an explicit reporting currency when operating across currencies.";
"limits": "Missing reliable value is omitted, never replaced by list price. Report currency conversion is GA's reporting policy, not provider settlement.\nDo not sum transaction counts across item rows or treat gross revenue as MRR/net revenue. Renewals outside consent context remain only in billing.";
"fallback": "All canonical confirmed payments grouped by original occurrence date and currency; aggregate invoice lines once and reconcile provider settlement.";
"queryQuestions": "What is the daily observed confirmed purchase trend?";
};
"item_purchase_mix": {
"title": "Purchased item mix";
"question": "Which catalog items and quantities contribute observed sales?";
"denominator": "Purchased item units in the same window, not invoice count or distinct customers.";
"steps": "Reports → Monetization → Ecommerce purchases, or Explore → Free form.\nRows itemId/itemName; exact purchase filter; metrics itemsPurchased and itemRevenue.\nCompute mix as an item's units divided by all observed item units with the same filters; do not use user metrics as an item denominator.";
"limits": "Item revenue requires reliable discounted unit prices. Fractional minor-unit allocation may omit item price while transaction value remains reliable.\nNo arbitrary item ID filter is copied from tenant data; use only the published safe catalog.";
"fallback": "Canonical paid invoice lines joined to pinned catalog revisions, discounted net line amounts and actual quantities.";
"queryQuestions": "Which items make up observed purchases?";
};
"refund_trend": {
"title": "Confirmed refunds";
"question": "How do actual observed refund amounts and affected items change?";
"denominator": "Confirmed refund facts during the report window; several partial refunds may reference one original purchase.";
"steps": "Explore → Free form; exact eventName = refund, date rows and eventCount/refundAmount metrics.\nUse a separate itemId/itemRefundAmount report only when refund item allocation is reliable.\nA refund in this window may refer to a purchase in an earlier window; do not divide by this window's purchases to claim a cohort refund rate.";
"limits": "Refund transaction_id equals original purchase identity; deduplication uses each refund fact, not transaction_id alone.\nCancellation, chargeback/dispute and entitlement reversal are not refund. GA provides no general exactly-once refund guarantee.";
"fallback": "Confirmed refund facts joined to original canonical payments and purchase cohorts; calculate partial/full refund rates, currency-specific net revenue and reconciliation.";
"queryQuestions": "When were actual refunds observed?\nWhich reliably allocated items were refunded?";
};
"subscription_lifecycle": {
"title": "Subscription lifecycle signals";
"question": "Which actual subscription state transitions were observed?";
"denominator": "Observed effective state transitions, not active subscriptions or recurring revenue.";
"steps": "Explore → Free form; exact subscription_status_changed filter, rows subscription_status.\nInterpret canceled/ended only at their effective domain transition; a scheduled cancellation is not ended.";
"limits": "Snapshot reads are not transitions. Status does not imply payment, churn denominator or MRR; no subscription identity enters GA.";
"fallback": "Subscription lifecycle histories with effective timestamps and active-at-window-start population for actual churn/MRR.";
"queryQuestions": "What actual subscription transitions were observed?";
};
"content_actions": {
"title": "Content and product actions";
"question": "Which public content types and registered actions do observed visitors use?";
"denominator": "Observed page visits and CTA activations separately; without a CTA impression event, clicks/page views is not a button CTR.";
"steps": "Explore → Free form; separate page_view and cta_click exact-filter reports.\nUse page_type/app_locale for views, cta_id/placement for actions.\nFor content-to-signup sequence, create a closed page_view → cta_click → sign_up user funnel with an exact registered cta_id condition and fixed observation window.";
"limits": "Private pages use safe templates and fixed titles; no raw query, object identifier, DOM text or tenant title.\nCTA activation expresses intent, not successful signup/payment. Views and clicks have different exposure populations.";
"fallback": "Persisted signup or contact outcomes for all users; historical browsing and impressions cannot be reconstructed from business rows.";
"queryQuestions": "Which safe page types were visited?\nWhich registered actions and placements were activated?";
};
"site_search": {
"title": "Search use and result coverage";
"question": "How often does a submitted search produce no results?";
"denominator": "Completed submitted searches in the same search_scope and window; zero-result events divided by all such events.";
"steps": "Explore → Free form; exact site_search filter, search_scope and result_count_bucket rows.\nCompute bucket 0 eventCount / all bucket eventCount within the same scope/window; never sum distinct users across buckets.";
"limits": "No search_term, autocomplete, keystrokes or raw query. This custom event deliberately avoids GA's recommended search and automatic site-search collection.";
"fallback": "Approved aggregate search-service counts if retained; raw queries are not required and cannot be recovered from GA.";
"queryQuestions": "How many completed searches return results in each scope?";
};
"machine_operations": {
"title": "API, MCP and mail operations";
"question": "Which machine operations or mail delivery outcomes changed?";
"denominator": "API calls, tool operations and mail delivery facts in their own systems; never browser sessions.";
"steps": "Use API usage, audit/tracing and mail task/delivery state; this is not a GA report.";
"limits": "Machine clients and recipients do not share the GA consent/browser population. Mail opens do not prove deliberate interaction.";
"fallback": "Calls, operation outcomes, costs and confirmed mail delivery from the owning domain; account for tracing sampling.";
"queryQuestions": "No GA query applies. Use API usage, audit/tracing and mail delivery records from their owning systems.";
};
};
"eventFacts": {
"page_view": "Consented current page or committed pathname navigation; exclude query/hash-only changes.";
"cta_click": "Activation of a registered enabled CTA; not the subsequent business result.";
"site_search": "A submitted search completed; no autocomplete, raw query or search_term.";
"sign_up": "First durable account insert through native signup or OAuth; subsequent mail/session failure does not undo it. Existing accounts, OAuth linking and Passkey enrollment excluded.";
"login": "Existing account's explicit authentication established a session; signup, session refresh and hydration excluded.";
"email_verified": "Valid token or trusted provider verified-email claim caused the first durable verified state.";
"workspace_created": "Explicit user-requested workspace creation committed; automatic bootstrap excluded.";
"invite_sent": "New invitation insert committed; pending resend, unique collision and blocklist refusal excluded. Mail delivery is separate.";
"invite_accepted": "Verified invitation caused new membership or inactive membership reactivation; existing active membership/replay excluded.";
"view_item_list": "A published purchasable list was actually displayed; prefetch excluded.";
"view_item": "Published purchasable item details were actually viewed; list-only exposure excluded.";
"select_item": "User actively selected an item from a registered list.";
"begin_checkout": "Provider created a usable checkout session; failed creation and replay excluded.";
"purchase": "Complete economic transaction has confirmed positive payment; aggregate invoice lines once.";
"refund": "Actual confirmed refund references original purchase transaction; cancellation and dispute excluded.";
"subscription_status_changed": "Actual subscription lifecycle transition; scheduled cancellation is not ended.";
};
"sourceCoverage": "Source coverage";
"catalogSummary": "{visible, number} / {total, number} event types";
"coverageSummary": "{wired, number} / {total, number} declared event types wired";
"automaticEventDependency": "Automatic Google tag event; depends on a working consented tag and must be verified in the Property.";
"eventSource": "Event source";
"allSources": "All event sources";
"allWiring": "All wiring states";
"sourceLocations": "Producer source paths";
"noProducer": "No producer in the template; requires a product implementation.";
"gaRecommended": "GA recommended event";
"wiring": {
"wired": "Wired in source";
"product_extension": "Product extension";
};
"coverage": {
"wired": "Declared producers wired";
"partial": "Some producers missing";
"product_extension": "Product implementation required";
"operational": "Operational source only";
};
"wiringNotes": {
"approved_routes": "Only approved routes and safe page templates are covered. Dynamic content and unknown routes are excluded; source attribution is limited to approved referrer origins, without campaign or UTM text.";
"declared_ctas": "Only explicitly registered enabled CTAs are covered; arbitrary clicks and business outcomes are excluded.";
"search_completion_required": "The current docs search only provides debounced autocomplete and navigation. A product-owned submitted-and-completed search callback is required; no search terms are collected.";
"pricing_only": "Only published, purchasable native catalog entries on pricing and currencies accepted by the shared commerce policy are covered. Free or unavailable offers are excluded; collection requires current consent, a ready tag and a visible document on the matching pricing route and locale.";
"explicit_workspace_only": "Only explicit workspace creation is covered. Automatic personal-workspace bootstrap is excluded and is not account activation or first product value.";
"browser_attribution": "Requires a valid consented browser context. Missing or expired attribution is skipped; source wiring does not make business facts fully observable or recoverable in GA.";
"native_commerce_only": "Only supported native commerce facts with safe catalog and attribution context are covered. Legacy subscriptions and unrelated provider events are not inferred.";
"product_detail_required": "The template has no independent item-detail screen. A real product detail view must be implemented before this event can be produced.";
"viewport_per_card": "An item-list event is queued locally when a card is actually visible in the viewport, once while that mounted card's event payload stays unchanged. A payload change or remount can count again; compare item-scoped exposures, not whole-grid visits or unique shoppers.";
"billing_link_only": "Only trusted primary or keyboard activation of the card billing-review link counts as selection. It does not preselect an item in billing, create checkout or imply payment.";
};
"setupGuide": "Collection setup and GA tasks";
"openResources": "Open resource directory";
"setupProperty": "Use a dedicated GA4 Property for each product and environment. Create or select one Web stream; its Measurement ID and Measurement Protocol secret must belong to the same stream. These tasks are manual; Admin does not create Google resources.";
"setupSwitch": "Deployment switch, false by default. Enable only after the target and consent flow are prepared; it does not replace explicit consent or prove collection.";
"setupMeasurement": "Public G- identifier from GA Admin → Data streams → Web. Required for browser collection; allowed in the safe browser configuration.";
"setupPropertyId": "Numeric Property ID from GA Admin → Property details. Used only for resource/report links; it does not enable collection and cannot be derived from the Measurement ID.";
"setupSecret": "Measurement Protocol secret from the same Web stream. Set it only as a Worker secret for server delivery; browser collection does not require it. Never put its value in this page, public configuration, logs or the repository.";
"setupEnhancedMeasurement": "In the Web stream Enhanced measurement settings, disable automatic history page changes, forms, site search, outbound clicks, downloads, scroll and video collection. Remove duplicate GA/GTM installations; this template owns manual page views.";
"setupKeyEvents": "Review and mark only appropriate suggested key events in GA Admin → Events:";
"setupProductScope": "Choose scenarios that match the actual product. Personal-only products need their own durable first-value step instead of explicit workspace creation. Missing producer extensions:";
"setupObservation": "In a dedicated test Property, verify consent and withdrawal, committed navigation, browser-to-business attribution and actual report appearance. Check Data API metadata and dimension/metric compatibility; save useful reports in GA. Local readiness, script load and HTTP acceptance do not prove collection. No GA queries are executed here.";
"producerScope": "Producer scope and limits";
};
"Billing": {
"AssetsConsole": {
"assetsTitle": "Customer assets";
"operationsTitle": "Consumption records";
"customerSearchHelp": "Find personal or shared workspaces by name, slug, ID, billing email, owner email or member email.";
"search": "Search";
"reset": "Reset";
"name": "Name";
"slug": "Slug";
"kind": "Kind";
"all": "All";
"personal": "Personal";
"shared": "Shared";
"actions": "Actions";
"open": "Open";
"empty": "No records in this scope.";
"first": "First page";
"next": "Next page";
"scope": "Scope";
"platform": "Platform";
"workspace": "Workspace only";
"resources": "Workspace and resources";
"target": "Exact target";
"workspaceId": "Workspace ID";
"resourceKind": "Resource kind";
"resourceId": "Resource ID";
"operationId": "Operation ID";
"correlationId": "Correlation ID";
"businessOperation": "Business action";
"meter": "Fixed meter";
"revision": "Revision";
"state": "State";
"upperBound": "Usage upper bound";
"actualUsage": "Actual usage";
"unknown": "Unknown / not recorded";
"createdAt": "Created at (UTC)";
"updatedAt": "Updated at (UTC)";
"timeField": "Date field";
"from": "From (UTC, inclusive)";
"until": "Until (UTC, exclusive)";
"filter": "Apply filters";
"evaluatedAt": "Evaluated at (UTC)";
"operationHelp": "Usage upper bounds, actual usage and each debit are separate facts. A missing actual value is unknown. Staff cannot arbitrarily settle or release an operation.";
"timeHelp": "Broad searches default to the last 30 days and allow at most 90 days per interval. Exact operation IDs can be found across history. Dates use UTC.";
"back": "Back to results";
"operationDetail": "Consumption detail";
"evidence": "Execution evidence";
"adapterHelp": "Business resource names, detail links and execution-status presentation are not connected. Resource IDs are retained evidence; registered adapters only verify ownership.";
"bucket": "Bucket";
"definition": "Definition / revision";
"unit": "Unit";
"reservedDebit": "Reserved debit";
"actualDebit": "Actual debit";
"grantId": "Grant ID";
"source": "Source";
"purchase": "Purchase";
"sequence": "Sequence";
"eventType": "Event type";
"actor": "Actor";
"reason": "Reason";
"occurredAt": "Occurred at (UTC)";
"recordedAt": "Recorded at (UTC)";
"availableDelta": "Available change";
"heldDelta": "Held change";
"consumedDelta": "Consumed change";
"expiredDelta": "Expired change";
"reversedDelta": "Reversed change";
"pricing": "Fixed pricing rule";
"noDebits": "This meter has no debits.";
"flatFormula": "If usage > 0: {amount, number}; otherwise 0";
"perUnitFormula": "{amount, number} × usage";
"blockFormula": "{amount, number} × ceil(usage / {size, number})";
"simultaneousHelp": "Every listed debit applies together. Quota and credits are not an automatic fallback sequence.";
"requiredFeatures": "Required features";
"allocations": "Allocation → bucket → grant → source";
"allocationHelp": "Reserved debit is the cumulative amount allocated to this operation, not its current hold. Actual debit is this allocation’s consumed amount. Bucket totals may include other operations.";
"nextAllocations": "Next allocation page";
"events": "Process events";
"nextEvents": "Next event page";
"ledger": "Ledger entries";
"nextLedger": "Next ledger page";
"rawEvidence": "Technical evidence (JSON)";
"currentTitle": "Current effective assets";
"currentHelp": "Current rights are evaluated at this exact workspace or resource. Feature grants combine by union; capacity and quota use maximum base plus additions.";
"recoveryHelp": "Opening an exact customer detail runs the existing payment and due-grant recovery before reading the result. Platform and including-resource lists are read-only.";
"entitlements": "Effective features, capacity and quota";
"amount": "Amount";
"sources": "Grant sources";
"persisted": "Durable grant";
"legacy": "Legacy / free-plan projection";
"legacyContext": "View existing plan and subscription context";
"package": "Fixed package";
"startsAt": "Starts at (UTC)";
"expiresAt": "Expires at (UTC)";
"balances": "Current spendable balances";
"period": "Quota window (UTC)";
"noPeriod": "No quota window";
"available": "Available to spend";
"held": "Held";
"consumed": "Consumed";
"nextExpiry": "Next expiry (UTC)";
"noExpiry": "No expiry";
"balanceHelp": "Spendable balances follow the ledger’s expiry, revocation and quota rules. Stored bucket remainder is not current availability. Units and quota windows remain separate.";
"revoke": "Revoke this durable grant";
"scheduled": "Scheduled";
"active": "Active";
"expired": "Expired";
"revoked": "Revoked";
"feature": "Feature";
"capacity": "Capacity";
"period_quota": "Periodic quota";
"credit_grant": "Credit grant";
"resourcesHelp": "These are durable source records across this workspace and its resources, not combined current rights or spendable balances. Open an exact target to inspect its current state.";
"manualActions": "Manual package grant or credit adjustment";
};
"CatalogConsole": {
"title": "Products and benefits";
"intro": "Understand fixed catalog versions, their benefits and charging rules before preparing a new release.";
"name": "Name";
"id": "ID";
"identity": "Fixed version";
"summary": "Purpose";
"collection": "Subject type";
"products": "Products";
"packages": "Benefit packages";
"entitlements": "Entitlement definitions";
"wallets": "Wallet definitions";
"meters": "Metering and pricing rules";
"search": "Name, ID or explanation";
"searchAction": "Search";
"reset": "Reset filters";
"revision": "Exact revision";
"revisions": "Retained revisions";
"sales": "Sales selection";
"all": "All";
"offered": "Selected for new sales";
"not_offered": "Not selected for new sales";
"missingContent": "No explanation in this language";
"contentFallback": "The exact released rules remain visible below. No explanation from another language or revision has been substituted.";
"searchScope": "Search covers the complete selected catalog type, including retained revisions, in the current language.";
"noResults": "No definitions match these filters.";
"unavailable": "Unavailable";
"draftEditor": "Prepare catalog release";
"bindings": "Payment bindings";
"readiness": "Configuration readiness";
"ready": "Configured";
"unbound": "Binding missing";
"blocked": "Blocked";
"binding_missing": "Add a verified mapping for this fixed product in the configured account and mode.";
"binding_conflict": "Account, mode or retained binding configuration conflicts. Review the environment and mappings.";
"price_mismatch": "The verified Price terms differ from this fixed product. Prepare a correct mapping without editing history.";
"product_not_for_sale": "New checkout is unavailable. Review the checkout feature configuration and explicit sales selection.";
"invalid_quantity": "Quantity is outside the product limit.";
"request_conflict": "The request conflicts with an existing operation.";
"purchase_not_found": "Purchase not found.";
"provider_object_mismatch": "Provider object does not match.";
"invalid_coverage": "Invalid payment coverage.";
"rule_missing": "A pinned rule is missing.";
"invalid_grant": "Invalid grant target or effects.";
"fulfillment_not_found": "Fulfillment not found.";
"grant_not_found": "Grant not found.";
"provider_unavailable": "Provider is unavailable.";
"readinessHelp": "Configuration readiness is local evidence. It does not confirm a live provider check, completed payment or granted benefits.";
"bindingInstructions": "Verify account, mode and Price terms through the existing setup workflow, review the retained mapping, then publish through source review and deployment.";
"bindingDetails": "Configured mapping";
"provider": "Provider";
"account": "Stripe account";
"mode": "Test / live mode";
"stripeProduct": "Stripe Product";
"stripePrice": "Stripe Price";
"verifiedPrice": "Verified price snapshot";
"minorUnits": "currency minor units";
"environment": "Current environment";
"accountUnspecified": "No explicit account configured; readiness resolves the available binding scope.";
"retainedBindings": "Retained mappings by account and mode";
"noBindings": "No retained payment mappings are configured.";
"backToResults": "Back to results";
"prepareRevision": "Prepare a new revision";
"rawJson": "Technical source JSON";
"purchaseTerms": "Purchase terms";
"kind": "Kind";
"price": "Price";
"maximumQuantity": "Maximum purchase quantity";
"trialDays": "Trial days";
"none": "None declared";
"subscription": "Subscription";
"one_time": "One-time purchase";
"feature": "Feature";
"capacity": "Capacity";
"period_quota": "Periodic quota";
"credit_wallet": "Credit wallet";
"package": "Benefit package";
"meter": "Meter";
"credit_grant": "Credit grant";
"credit": "Credits";
"day": "Day";
"month": "Month";
"year": "Year";
"effects": "Declared effects";
"effect": "Effect ID";
"amount": "Amount per package unit";
"combination": "Combination rule";
"validity": "Validity and schedule";
"enabled": "Enabled when active";
"base": "Base capacity";
"add": "Additional capacity";
"paid_coverage": "Requires confirmed paid coverage";
"explicit_grant": "Requires explicit grant";
"payment_once": "Once per qualifying payment";
"recurringGrant": "Recurring: {interval}";
"after_days": "Expires after {days, number} days";
"never": "No scheduled expiry";
"grant_period_end": "Expires at grant-period end";
"subscription_access": "Valid during subscription access";
"grant_window": "Valid during the explicit grant window";
"packageHelp": "These are recipes, not current customer rights. Product quantity multiplies effects; active compatible capacity combines max(base) + sum(add).";
"meterRules": "Metering and debit rules";
"scope": "Scope";
"resourceScope": "Resource type: {type}";
"workspaceScope": "Exact workspace scope";
"usageUnit": "Measured usage unit";
"maximumUsage": "Maximum measured usage";
"requiredFeatures": "Required features";
"noDebits": "No debit declared; feature requirements still apply.";
"simultaneousDebits": "All declared debits apply together. This is not quota-first fallback to credits.";
"zeroUsage": "u is measured usage. Zero usage costs zero for every strategy.";
"formula": "Debit formula";
"flat": "For u > 0: {amount, number}";
"per_unit": "u × {amount, number}";
"block": "ceil(u / {size, number}) × {amount, number}";
"definitionRules": "Definition rules";
"unit": "Unit";
"unitMaximum": "Maximum: {maximum, number}";
"consumption": "Consumption order";
"earliest_expiry_first": "Earliest expiry first";
"union": "Union of active feature grants";
"max_base_plus_sum": "max(base) + sum(add)";
"period": "Quota period";
"calendar_utc": "UTC calendar anchor";
"subscription_start": "Subscription-start anchor";
"walletHelp": "A wallet definition is not a customer balance. Credits are not cash; inspect customer assets for usable and held balances.";
"relations": "Version-pinned relationships";
"relationshipMap": "One-hop relationship map";
"relationshipTable": "Equivalent relationship table";
"noRelations": "No direct references in either direction.";
"from": "Source";
"to": "Target";
"relationship": "Relationship";
"contains": "Contains";
"grants": "Grants";
"debits": "Debits";
"requires": "Requires";
"draftHelp": "Released rules are read-only. Create or clone a new revision, review the JSON, validate and download; publication requires source review and deployment.";
"failure": "The operation could not be completed.";
"released": "Released source version";
"definition": "Select a source definition";
"viewRules": "Inspect readable rules";
"clone": "Clone to a new revision";
"draft": "New release draft";
"createDraft": "Create draft";
"json": "Draft JSON";
"validateExport": "Validate and prepare export";
"invalidMetadata": "Enter a valid kind, ID and name within the field limits.";
"invalidDraft": "Draft validation failed";
"valid": "Draft validated";
"exportHelp": "These files are ready for source review. They are not published or active.";
"download": "Download JSON";
};
"CommerceConsole": {
"purchases": "Purchases";
"subscriptions": "Subscriptions";
"fulfillments": "Fulfillments";
"purchasesHelp": "Search stored purchases by checkout actor or workspace member email. Dates filter purchase creation; provider IDs require account, mode and object type.";
"subscriptionsHelp": "Native purchase projections and legacy team mirrors keep their source and relationship limits. Dates filter record creation.";
"fulfillmentsHelp": "Search original effects across an explicit scope. Select whether dates mean creation, due time or last update. Future plans are not delivered benefits.";
"search": "Apply filters";
"reset": "Reset";
"actorEmail": "Checkout actor email";
"memberEmail": "Workspace member email";
"purchaseId": "Purchase ID";
"fulfillmentId": "Fulfillment ID";
"subscriptionId": "Subscription ID";
"subscriptionItemId": "Subscription item ID";
"customerId": "Provider customer ID";
"sourceId": "Original source ID";
"source": "Source";
"allSources": "All sources";
"native": "Native purchase";
"legacy": "Legacy team mirror";
"purchase": "Purchase";
"manual": "Manual grant";
"status": "Recorded status";
"code": "Native reason code";
"from": "From (UTC, inclusive)";
"until": "Until (UTC, exclusive)";
"createdAt": "Created at (UTC)";
"updatedAt": "Updated at (UTC)";
"dueAt": "Due at (UTC)";
"timeField": "Date filter field";
"scopeAndReferences": "Scope and exact references";
"scope": "Search scope";
"platform": "Platform";
"workspace": "Workspace";
"exactTarget": "Exact workspace/resource target";
"workspaceId": "Workspace ID";
"includeResources": "Include resource branches";
"resourceKind": "Resource type";
"resourceId": "Resource ID";
"yes": "Yes";
"no": "No";
"unknown": "Unknown";
"productId": "Product ID";
"revision": "Fixed revision";
"packageId": "Package ID";
"effectId": "Effect ID";
"accountId": "Provider account ID";
"mode": "Provider mode";
"live": "Live";
"test": "Test";
"providerKind": "Provider object type";
"providerId": "Provider object ID";
"observed": "Stored facts observed at {at}";
"incomplete": "Coverage is limited";
"limitation": "{code, select, only_persisted_provider_links {Only persisted local provider links are searchable.} legacy_provider_scope_unverified {Legacy provider account and mode are unverified.} provider_history_not_mirrored {This is not a complete provider payment history.} cash_amount_not_available {Cash received is not recorded in these facts.} native_status_is_payment_projection {Native status is a purchase payment projection, not a full provider subscription status.} subscription_history_not_mirrored {Provider subscription history is not mirrored.} legacy_historical_product_unknown {Legacy fixed product revisions are unknown.} sources_not_deduplicated {Native and legacy records are not deduplicated without verified identity.} historical_rule_unavailable {The historical rule is unavailable; effect relationships cannot be proved.} confirmed_payment_not_available {No confirmed paid coverage is available for this relationship.} payment_fact_not_found_in_scope {The selected payment fact was not found in scope.} payment_relation_limit_exceeded {This relationship exceeds the supported bound.} other {Coverage limitation: {code}}}";
"queryDetails": "Query details";
"recordDetails": "Record details";
"openInvestigation": "Open full investigation";
"close": "Close";
"json": "Technical data";
"paging": "Commerce result navigation";
"pageCount": "{count, number} records on this page";
"firstPage": "First page";
"nextPage": "Next page";
"invalidFilters": "These filters are invalid. Check paired resource fields, fixed revisions, provider scope, dates (maximum 90 days), and cursor.";
"readFailed": "Records could not be loaded. Retry this URL; the failure does not mean there are no records.";
"empty": "No stored records match these filters.";
"beneficiary": "Beneficiary workspace / resource";
"actor": "Actor";
"fixedProduct": "Fixed product revision";
"paymentState": "Purchase / payment state";
"fulfillmentCounts": "Effect counts by execution state";
"review": "Investigation / review";
"reviewRequired": "Manual review required";
"paymentPending": "A confirmed payment fact awaits processing. This does not prove delivery.";
"nextAttemptAt": "Next attempt (UTC)";
"attemptCount": "Recorded attempt count";
"effect": "Effect";
"executionState": "Execution state";
"actualGrant": "Actual grant reference";
"purchaseRelation": "Purchase relationship";
"relationUnknown": "No verified native purchase link";
"providerScope": "Provider account / mode";
"scopeUnknown": "Account / mode unverified";
"accessExpiresAt": "Recorded access expiry (UTC)";
"cancelAtPeriodEnd": "Recorded period-end cancellation";
"subscriptionsLimit": "Native status reflects purchase payment state. Legacy records may lack fixed product, account or mode. Matching subscription IDs alone do not prove duplicate identity.";
"purchaseMeaning": "Payment, delivery and current access are separate facts. Fixed prices are terms, not cash received.";
"reviewHelp": "Processing a payment fact does not resolve refund or dispute review. Use the original review record.";
"purchaseFacts": "Purchase facts";
"quantity": "Quantity";
"fixedPrice": "Fixed price per unit";
"cancelAt": "Recorded cancellation time (UTC)";
"binding": "Original provider binding";
"providerProduct": "Provider product ID";
"providerPrice": "Provider price ID";
"sessionId": "Checkout session ID";
"dateWindow": "Detail date window";
"detailTimeHelp": "Empty dates show the original object’s retained history with bounded pages. An explicit range is limited to 90 days. Payment dates mean occurrence; effect dates mean creation; attempt dates mean start.";
"paymentFacts": "Payment facts and coverage periods";
"paymentFactId": "Payment fact ID";
"paymentFactsHelp": "Facts retain their original coverage and event identity. Processed time is not delivery proof. Cash totals are unavailable unless an explicit reversal records them.";
"coverage": "Coverage key / UTC period";
"occurredAt": "Occurred at (UTC)";
"recordedAt": "Recorded at (UTC)";
"processedAt": "Processed at (UTC)";
"reversal": "Recorded reversal";
"reversalAmount": "Reversed {amount} of recorded {total}";
"relatedEffects": "Related effects";
"inspectEffects": "Inspect this coverage’s effects";
"allEffects": "All purchase effects";
"effectsHelp": "Scheduled effects are plans. Success references an actual grant, whose present validity and usable balance require the customer assets view. Missing relationships remain unknown.";
"fulfillmentFacts": "Original fulfillment facts";
"noGrant": "No actual grant is referenced";
"grantReferenceHelp": "A grant reference proves a persisted result, not its current usable balance.";
"fixedEffect": "Fixed effect terms";
"definition": "Fixed definition";
"ruleAmount": "Rule amount per quantity";
"enabled": "Feature enabled";
"startsAt": "Starts at (UTC)";
"expiresAt": "Expires at (UTC)";
"periodEnd": "Coverage end (UTC)";
"attempts": "Original fulfillment attempts";
"attemptId": "Attempt ID";
"startedAt": "Started at (UTC)";
"endedAt": "Ended at (UTC)";
"attemptsHelp": "This is an independently paged attempt history. An empty page does not mean no attempts exist outside its date filter.";
"failureReason": "Original failure reason";
"purchaseDetail": "Purchase investigation";
"fulfillmentDetail": "Fulfillment investigation";
"backToResults": "Back to query results";
"retry": "Retry original fulfillment";
"retryHelp": "Confirm a reason before retrying this original effect. Applied effects stay deduplicated; this action creates no replacement grant.";
"reason": "Recovery reason";
"reasonRequired": "Enter a valid bounded reason.";
"requestKey": "Original request key";
"recoveryRecorded": "Original fulfillment result recorded.";
"recoveryUnknown": "Keep this request key and reason. If the reply is lost or fails, replay this exact request to confirm its result.";
"storageUnavailable": "Browser session storage is unavailable. Keep the visible request key before leaving this page.";
"originalResult": "Original fulfillment result: {id}";
"grantResult": "Actual grant reference: {id}";
"replayRequest": "Replay original request";
"newAttempt": "Start another confirmed attempt";
"phase": "Execution timing";
"state": "{value, select, pending {Pending} paid {Paid} refunded {Refunded} disputed {Disputed} canceled {Canceled} scheduled {Scheduled, not delivered} processing {Processing} retry_wait {Waiting to retry} blocked {Blocked} succeeded {Execution succeeded} active {Active} trialing {Trialing} past_due {Past due} unpaid {Unpaid} incomplete {Incomplete} incomplete_expired {Incomplete, expired} paused {Paused} unknown {Unknown} other {Recorded: {value}}}";
"phaseValue": "{value, select, future {Future plan} due {Due for execution} processing {Processing} waiting_retry {Waiting for automatic retry} retry_due {Retry due} blocked {Blocked} succeeded {Execution succeeded} canceled {Canceled} other {{value}}}";
"interval": "{value, select, month {month} year {year} once {one-time purchase} other {{value}}}";
"effectKind": "{value, select, feature {Feature access} capacity {Capacity} period_quota {Period quota} credit_grant {Credit grant} other {{value}}}";
"providerObject": "{value, select, session {Checkout session} customer {Customer} subscription {Subscription} item {Subscription item} invoice {Invoice} payment_intent {Payment intent} charge {Charge} event {Event} price {Price} product {Product} other {{value}}}";
"checkoutRecovery": {
"title": "Recover original Checkout link";
"inspectionTitle": "Original-account inspection";
"resolutionLabel": "Original identity";
"coverageLabel": "Inspected population";
"discoveryLabel": "Discovery anchor";
"observedAt": "Observed at";
"providerScope": "Stripe account and mode";
"originalSession": "Verified original Session";
"notRecorded": "Not recorded";
"emptyPopulation": "No matching Session in this queried population. This does not prove that no original Session exists.";
"sessionId": "Checkout Session";
"sessionState": "Session state";
"sessionPayment": "Session payment status";
"identityLabel": "Identity proof";
"expiresAt": "Expires at";
"reasonLabel": "Recovery reason";
"refreshLocal": "Refresh local links";
"sessionHint": "Original Session hint (optional)";
"inspect": "Inspect original account";
"readFailure": "The current recovery state could not be read. Refresh local links or inspect again explicitly.";
"localConfirmed": "Local purchase and admission links match the recorded recovery Session.";
"localUnconfirmed": "The recovery receipt is recorded; local links have not yet been confirmed. Refresh local links.";
"paymentIndependent": "Link recovery does not record payment, advance coverage, issue referral credit or grant assets. Retained money observations can exist independently.";
"linkLabel": "Local links";
"paymentLabel": "Retained payment processing";
"factCount": "{count, number} facts; {pending, number} unprocessed";
"admissionId": "Original admission";
"admissionSession": "Admission Session";
"recover": "Recover original link";
"reasonRequired": "Enter a recovery reason.";
"storageBlocked": "The original command cannot be safely saved or read. Recovery is blocked; do not replace its key or terms.";
"replay": "Replay saved original command";
"unknown": "The result is unconfirmed. Keep the saved Session, reason, target and request key; replay the original command.";
"failureCode": "Result code: {code}";
"recorded": "Original link recovery receipt recorded";
"replayed": "The original successful receipt was replayed.";
"firstResult": "The original association command succeeded.";
"savedCommand": "Saved original command — reuse its exact terms";
"requestKey": "Original request key";
"verifiedOnly": "Inspect the original account explicitly. Fresh recovery requires one verified original Session.";
"links": {
"unlinked": "No original links recorded";
"purchase_only": "Purchase linked; admission unresolved";
"admission_only": "Admission linked; purchase unresolved";
"linked": "Original links recorded";
"conflict": "Original links conflict";
};
"facts": {
"no_facts": "No retained payment facts";
"pending": "Retained facts await processing";
"recorded": "Retained facts processed";
};
"resolutions": {
"verified_original": "Original Session verified";
"no_match_in_population": "No match in queried population";
"incomplete": "Inspection incomplete";
"ambiguous": "Multiple possible originals";
"conflict": "Identity or links conflict";
"unavailable": "Provider unavailable";
};
"coverage": {
"complete": "Queried population complete";
"incomplete": "Queried population incomplete";
"not_performed": "Not queried";
};
"discovery": {
"saved_identity": "Saved original identity";
"owned_customer": "Original owned customer";
"stored_payment": "Stored payment anchor";
"not_performed": "No discovery performed";
};
"modes": {
"test": "Test mode";
"live": "Live mode";
};
"sessionStates": {
"open": "Open";
"complete": "Complete";
"expired": "Expired";
"unknown": "Unknown";
};
"paymentStates": {
"paid": "Paid";
"unpaid": "Unpaid";
"no_payment_required": "No payment required";
"unknown": "Unknown";
};
"identity": {
"verified": "Verified";
"mismatch": "Mismatch";
"incomplete": "Incomplete";
};
"reasons": {
"no_owned_provider_anchor": "No owned provider anchor";
"local_link_conflict": "Local original links conflict";
"provider_unavailable": "Provider unavailable";
"provider_scope_changed": "Provider account or mode changed";
"session_hint_conflict": "Session hint conflicts with saved identity";
"population_incomplete": "Queried population incomplete";
"multiple_original_sessions": "Multiple original Sessions";
"no_match_in_population": "No match in queried population";
"session_identity_mismatch": "Session identity mismatch";
"session_links_mismatch": "Session links mismatch";
"session_state_unknown": "Session state unknown";
"session_lines_incomplete": "Session lines incomplete";
"session_lines_mismatch": "Session lines mismatch";
"session_discount_mismatch": "Original discount mismatch";
"session_invoice_incomplete": "Invoice proof incomplete";
"session_invoice_mismatch": "Invoice identity mismatch";
"session_identity_incomplete": "Session identity incomplete";
};
};
"checkoutRecoveryFailure": "Original Checkout link recovery could not be confirmed. Keep the saved command unchanged.";
};
"ConsoleCommon": {
"navigation": "Billing management";
"workbench": "Workbench";
"catalog": "Products & entitlements";
"purchases": "Purchases & subscriptions";
"workspaces": "Customer assets";
"operations": "Usage records";
"audit": "Audit records";
};
"WorkbenchConsole": {
"eventId": "Event ID";
"title": "Billing workbench";
"description": "Investigate persisted billing exceptions and record staff decisions.";
"auditTitle": "Process event audit";
"reviewAuditTitle": "Review decisions";
"reviewTitle": "Review original record";
"auditDescription": "One row per immutable process event, ordered by sequence. Recorded and occurred times can differ.";
"reviewDescription": "Reviews record staff decisions. They do not change payment facts, grant rights, issue cash refunds or release holds.";
"reviewFailure": "The review could not be recorded. Keep the same request identity and retry.";
"loadFailure": "The records could not be read. Check the filters and retry.";
"empty": "No records match this scope and time window.";
"observedAt": "Observed at (UTC)";
"recordedAt": "Recorded at (UTC)";
"occurredAt": "Occurred at (UTC)";
"updatedAt": "Updated at (UTC)";
"createdAt": "Created at (UTC)";
"dueAt": "Due at (UTC)";
"nextAttemptAt": "Automatic retry at (UTC)";
"processedAt": "Payment processing recorded at (UTC)";
"unknown": "Unknown / not recorded";
"never": "Not recorded";
"category": "Queue";
"object": "Original object";
"scope": "Scope";
"workspaceId": "Workspace ID";
"resourceKind": "Resource kind";
"resourceId": "Resource ID";
"includeResources": "Include resource branches";
"platform": "Entire platform";
"workspace": "Workspace";
"target": "Exact target";
"yes": "Yes";
"no": "No";
"from": "From (UTC, inclusive)";
"until": "Until (UTC, exclusive)";
"apply": "Apply filters";
"reset": "Reset";
"next": "Next page";
"first": "First page";
"open": "Investigate / review";
"original": "Open original details and supported actions";
"back": "Return to query results";
"audit": "Process events";
"reviews": "Recorded reviews";
"status": "State";
"sourceId": "Source / correlation ID";
"code": "Reason code";
"definition": "Fixed definition";
"age": "Age at observation (minutes)";
"sequence": "Sequence";
"actorId": "Actor ID";
"actorKind": "Actor kind";
"action": "Event type";
"outcome": "Event payload kind";
"reason": "Reason";
"decision": "Decision";
"result": "Evidence and result";
"follow_up": "Follow up required";
"escalated": "Escalated";
"checked": "Checked and recorded";
"linkedActionKind": "Related action type (optional)";
"linkedActionId": "Related action ID (optional)";
"fulfillment_attempt": "Fulfillment attempt";
"billing_event": "Billing event";
"requestKey": "Request identity";
"recordReview": "Record review";
"reviewSaved": "Review recorded";
"newReview": "Start another review";
"reviewReceipt": "Durable review receipt";
"reviewHistory": "Recorded decisions for this object";
"subjectKind": "Object kind";
"subjectId": "Object ID";
"fulfillment": "Fulfillment";
"payment": "Payment fact";
"operation": "Usage operation";
"grant": "Grant";
"user": "User";
"system": "System";
"provider": "Provider";
"timeField": "Time filter basis";
"recorded": "Local recorded time";
"occurred": "External occurred time";
"evidence": "Execution evidence";
"providerObjectId": "Provider object ID";
"requiresReview": "Provider reversal requires review";
"salesTitle": "New sales blocked by configuration";
"salesDescription": "Current exact sale versions only. Readiness is configuration evidence, not a live payment test.";
"salesEmpty": "No current sales are blocked by configuration.";
"bindings": "Inspect bindings and setup requirements";
"sales": "Sale";
"coverageTitle": "Query coverage and exception thresholds";
"paging": "Result pagination";
"pageOnly": "This page only; use the next-page link for more records.";
"coverage": "Only persisted facts in the selected recorded-time window are covered; unrecorded webhook failures are unknown.";
"policy": "Investigation thresholds: overdue fulfillment {fulfillment, number} minutes; delayed paid fact {payment, number} minutes; stale usage {usage, number} minutes. Future scheduled effects are excluded.";
"settlementHelp": "Only the trusted execution or recovery service can certify actual usage or release a hold. This review records findings.";
"paymentHelp": "Processed means the receipt was handled; it does not prove fulfillment or clear a reversal review.";
"retryHelp": "Open the original fulfillment to inspect attempts and retry the same logical effect through the existing service.";
"fulfillment_blocked": "Blocked fulfillment";
"fulfillment_retry_wait": "Waiting for automatic retry";
"fulfillment_overdue": "Overdue fulfillment execution";
"payment_delayed": "Delayed paid receipt processing";
"payment_review": "Refund / dispute review";
"usage_reconciliation": "Usage outcome requires reconciliation";
"usage_stale": "Long-running hold or execution";
"usage": "Usage";
"balance": "Balance";
"declined": "Declined";
"details": "Original stored facts";
"rawEvent": "Event payload";
"invalidLink": "This action must belong to the reviewed object.";
"lockedReview": "A submitted request retains its original values. Retry it unchanged if its result is unknown; use a new identity only for another decision.";
"windowHelp": "Each query covers at most 90 days. Change the date window to investigate older records.";
};
"buckets": "Credit and quota batches";
"recordedAvailable": "Recorded remainder";
"currentBalancesHelp": "Current usable balances apply expiry, revocation and shared quota limits. Inspect batches for the underlying facts.";
"title": "Billing administration";
"catalog": "Catalog";
"workspaces": "Workspaces";
"catalogDescription": "Inspect fixed revisions, prepare a new release and review sales readiness.";
"released": "Released";
"immutable": "Released JSON is immutable. Clone a revision to prepare changes.";
"draft": "New release draft";
"draftHelp": "Choose a type, edit its JSON, then validate and download for repository review. Downloading does not publish.";
"kind": "Type";
"id": "Identifier";
"name": "Name";
"revision": "Revision";
"definition": "Definition";
"feature": "Feature";
"capacity": "Capacity";
"period_quota": "Period quota";
"credit_wallet": "Credit wallet";
"package": "Package";
"product": "Product";
"meter": "Meter";
"createDraft": "Create draft";
"clone": "Clone revision";
"json": "Release JSON";
"validateExport": "Validate and export";
"download": "Download JSON";
"valid": "Validated against the released catalog.";
"sales": "Sales and Stripe bindings";
"readinessHelp": "Readiness reflects configured account, mode and price terms.";
"status": "Status";
"source": "Source";
"scope": "Scope";
"workspaceScope": "Workspace";
"resourceKind": "Resource type";
"resourceId": "Resource identifier";
"search": "Search workspaces";
"searchHelp": "Search by workspace name, slug or member email.";
"open": "Open billing";
"back": "Back to workspace";
"previous": "Previous";
"next": "Next";
"empty": "No records match this scope.";
"grants": "Grants";
"balances": "Balances";
"operations": "Usage operations";
"fulfillments": "Fulfillment";
"ledger": "Ledger";
"events": "Events";
"available": "Available";
"held": "Held";
"consumed": "Consumed";
"startsAt": "Starts at (UTC)";
"expiresAt": "Expires at (UTC, optional)";
"never": "No expiry";
"reason": "Reason";
"grant": "Grant package";
"preview": "Preview grant";
"previewHelp": "Review the exact effects before executing. Dates and scope are fixed by this preview.";
"executeGrant": "Execute this grant";
"requestKey": "Request key";
"requestHelp": "Keep this key when retrying an uncertain response. Use a new key only for a new intended action.";
"newOperation": "New operation";
"adjust": "Adjust credits";
"wallet": "Wallet";
"amount": "Signed integer amount";
"adjustHelp": "Append a ledger adjustment. Negative amounts cannot remove held or consumed credits.";
"revoke": "Revoke grant";
"revokeHelp": "Reverse the unused remainder and retain held and consumed facts.";
"retry": "Retry original fulfillment";
"retryHelp": "Retry the original effect identity. Applied effects remain deduplicated.";
"success": "Operation recorded.";
"failure": "The operation could not be completed.";
"details": "Details";
"attempts": "Attempts";
"filter": "Apply filters";
"all": "All";
"from": "From (UTC)";
"until": "Until (UTC)";
"eventType": "Event type";
"operationId": "Operation identifier";
"ready": "Ready";
"unbound": "Unbound";
"blocked": "Blocked";
"scheduled": "Scheduled";
"pending": "Pending";
"processing": "Processing";
"retry_wait": "Waiting to retry";
"succeeded": "Succeeded";
"canceled": "Canceled";
"active": "Active";
"expired": "Expired";
"revoked": "Revoked";
"reserved": "Reserved";
"started": "Started";
"reconciliation_required": "Reconciliation required";
"committed": "Committed";
"actor": "Actor";
"time": "Time";
"reference": "Reference";
"raw": "Record JSON";
"noPackages": "Publish a package in the catalog before granting.";
"result": "Durable result";
"notFound": "Record not found in this workspace.";
};
"BlockedEmails": {
"metaTitle": "Blocked Emails";
"metaDescription": "Email patterns that cannot register an account";
"title": "Blocked emails";
"description": "Patterns that cannot create an account, newest first. An existing account is stopped by a ban instead.";
"loadError": "Failed to fetch the blocklist";
"removeError": "Could not remove the entry.";
"removed": "Blocklist entry removed.";
"loading": "Loading...";
"error": "Error: {message}";
"empty": "No blocked emails";
"itemSingular": "pattern";
"itemPlural": "patterns";
"pattern": "Pattern";
"matches": "Matches";
"reason": "Reason";
"addedBy": "Added by";
"added": "Added";
"oneAddress": "One address";
"wholeDomain": "Whole domain";
"domainAndSubdomains": "Domain and subdomains";
"remove": "Remove";
"removing": "Removing...";
"removeTitle": "Remove this blocklist entry?";
"removeDescription": "<pattern>{value}</pattern> will be able to register again. Accounts that already exist are unaffected either way — a blocklist entry never banned them.";
"addError": "Could not add the entry.";
"addedToast": "Pattern added to the blocklist.";
"blockAddress": "Block an address";
"addTitle": "Block an email address";
"addDescription": "A blocked pattern stops new account creation. It does not ban the accounts that already exist — ban those one at a time from the users list.";
"patternHelp": "<email>spam@example.com</email> blocks one address, <domain>*@example.com</domain> a whole domain, and <suffix>*@*.example.com</suffix> that domain and every subdomain.";
"noMatches": "No existing account matches this pattern.";
"matchPreview": "{count, plural, one {# existing account matches} other {# existing accounts match}} this pattern. They keep their access. <review>Review them</review>.";
"optionalReason": "Reason (optional)";
"reasonPlaceholder": "Disposable address provider";
"reasonHelp": "Staff-only. Nobody outside the panel sees it.";
"cancel": "Cancel";
"adding": "Adding...";
"add": "Add to blocklist";
"actions": "Actions";
"scopeNotice": "Registration restrictions prevent new accounts. Existing accounts keep their access until individually banned.";
"previewLoading": "Checking existing accounts…";
"previewError": "Could not preview matching accounts. You can retry by leaving the pattern field again.";
};
"CmsLabels": {
"blogSingular": "Blog";
"blogPlural": "Blogs";
"docSingular": "Doc";
"docPlural": "Docs";
"docsNavigation": "Docs Navigation";
"blogDescription": "Articles and updates from the team: product news, engineering notes, and guides published on the marketing site.";
"docsDescription": "Product documentation for this application: how it works, how to run and deploy it, and how to use its features.";
"docsNavigationDescription": "Manage the docs sidebar structure and canonical public URLs";
"excerpt": "Excerpt";
};
"CmsTools": {
"Media": {
"metaTitle": "Media Library | Admin";
"metaDescription": "Manage uploaded media files";
"title": "Media Library";
"description": "View and manage all uploaded media files";
"uploadedMedia": "Uploaded Media";
"uploadedDescription": "All images and files uploaded through the CMS";
"loadError": "Error loading media: {message}";
"emptyTitle": "No media files";
"emptyDescription": "Upload images through the CMS editor to see them here.";
"preview": "Preview";
"fileName": "File Name";
"altText": "Alt Text";
"type": "Type";
"size": "Size";
"usage": "Usage";
"uploaded": "Uploaded";
"actions": "Actions";
"noAltText": "No alt text";
"entryCount": "{count, plural, one {# entry} other {# entries}}";
"unused": "Unused";
"pagination": "Page {page, number} of {pages, number} ({total, number} total)";
"previous": "Previous";
"next": "Next";
"viewDetails": "View media details";
"deleteError": "Failed to delete media";
"deleteSuccess": "Media deleted successfully";
"edgePurgeFailedTitle": "Media deleted, but the edge cache purge failed";
"edgePurgeFailedDescription": "Cloudflare can keep serving the image for up to {days, number} days.";
"deleteUsedTooltip": "Cannot delete: Used in {count, plural, one {# entry} other {# entries}}";
"deleteTooltip": "Delete this media file";
"deleteTitle": "Delete Media File";
"deleteUsedDescription": "This media file is currently used in {count, plural, one {# entry} other {# entries}}. Remove it from all entries before deleting.";
"deleteDescription": "Are you sure you want to delete this media file? This action cannot be undone and the file will be permanently removed from storage.";
"cancel": "Cancel";
"deleting": "Deleting...";
"delete": "Delete";
"detailMetaTitle": "Media Details | Admin";
"detailMetaDescription": "View media file details and usage";
"detailTitle": "Media Details";
"backToLibrary": "Back to media library";
"noPreview": "No preview available";
"openNewTab": "Open in New Tab";
"fileInformation": "File Information";
"dimensions": "Dimensions";
"pixelDimensions": "{width, number} × {height, number} px";
"r2Key": "R2 Key";
"usedInEntries": "Used In Entries";
"usageDescription": "This media file is used in {entries, plural, one {# entry} other {# entries}} across {collections, plural, one {# collection} other {# collections}}";
"noUsage": "This media file is not used in any entries yet.";
"altUpdateSuccess": "Alt text updated successfully";
"altUpdateError": "Failed to update alt text";
"edit": "Edit";
"noAltTextSet": "No alt text set";
"altPlaceholder": "Enter descriptive alt text...";
"saveAltText": "Save alt text";
};
"Navigation": {
"metaFallbackTitle": "Navigation | Admin";
"metaTitle": "{label} | Admin";
"manageLabel": "Manage {label}";
"description": "Manage the {label}";
"saveError": "Failed to save {label}";
"saving": "Saving {label}...";
"saved": "{label} saved";
"newGroup": "New Group";
"translateError": "Failed to translate title";
"translateSuccess": "Titles translated with AI";
"translateUnavailable": "AI translation unavailable — filled with the source title. Edit manually.";
"addPageTitle": "Add Navigation Page";
"addPageDescription": "Choose which {collection} entry to add to the {navigation} tree.";
"searchEntries": "Search {collection} entries...";
"noMatchingEntries": "No matching {collection} entries found.";
"createEntryFirst": "Create another {collection} entry before adding a new navigation page.";
"addPageInline": "Add page";
"rootDropHint": "Drop here to move to root level";
"treeTitle": "{label} Tree";
"dragInstructions": "Drag rows to reorder or nest them. Drop near the top or bottom for sibling placement, or in the middle to nest under the target.";
"addGroup": "Add Group";
"addPage": "Add Page";
"save": "Save";
"emptyTree": "Add a group or a page to start your navigation tree.";
"hiddenStatusHint": "{status} — not shown in the public navigation until published";
"pathAfterSave": "Page path will be generated after save";
"groupWithoutSegment": "Group without URL segment";
"unsaved": "Unsaved changes";
"noChanges": "All changes saved";
"locateNode": "Locate a navigation item";
"entryNotInTree": "This entry is not in this navigation yet.";
};
"Panel": {
"emptyTitle": "No item selected";
"emptyDescription": "Pick a row in the tree to edit its title, icon, link, and translations.";
"untitled": "Untitled";
"changeIcon": "Change icon";
"page": "Page";
"group": "Group";
"deleteNode": "Delete node";
"deleteTitle": "Delete \"{title}\"?";
"deleteNestedDescription": "This also removes {count, plural, one {# nested item} other {# nested items}}. Nothing changes on the site until you save the tree.";
"deleteDescription": "Nothing changes on the site until you save the tree.";
"delete": "Delete";
"deleting": "Deleting...";
"copyPublicUrl": "Copy public URL";
"openPublicUrl": "Open public URL";
"saveForCanonicalPath": "Save to generate the canonical path.";
"noGroupUrl": "No URL segment — this group only organizes pages.";
"selectEntry": "Select {collection} entry";
"title": "Title";
"linkedCollection": "Linked {collection}";
"slugSegment": "Slug segment";
"groupUrlSegment": "Group URL segment";
"pageSegmentPlaceholder": "getting-started";
"groupSegmentPlaceholder": "guides";
"pageSegmentHelp": "The local URL segment the full path is built from.";
"groupSegmentHelp": "Leave blank to organize pages without adding a URL segment.";
"icon": "Icon";
"defaultIcon": "Default type icon";
"iconShownPublicly": "Shown in the public navigation.";
"pickIconHelp": "Pick one to replace the type icon.";
"change": "Change";
"choose": "Choose";
"removeIcon": "Remove icon";
"iconColor": "Icon color";
"defaultNodeColorTitle": "Use the node type color (default)";
"defaultNodeColor": "Use the node type color";
"customIconColor": "Custom icon color";
"iconColorPlaceholder": "{color} (node type color)";
"pageLocaleHelp": "Pages show the linked entry's translated title first; these apply when it has none.";
"groupLocaleHelp": "Overrides this group's label per language. Blank falls back to the title.";
"translate": "Translate";
"fallsBack": "falls back";
"content": "Content";
"style": "Style";
"locales": "Locales";
"parent": "Parent item";
"root": "Root level";
"moveUp": "Move up";
"moveDown": "Move down";
"rootFirst": "First at root";
"rootLast": "Last at root";
};
"Colors": {
"slate": "Slate";
"red": "Red";
"orange": "Orange";
"amber": "Amber";
"emerald": "Emerald";
"sky": "Sky";
"violet": "Violet";
"pink": "Pink";
};
"iconColorHelp": {
"recolorable": "Blank keeps the node type color, the same one the public navigation draws. A color here replaces it, in both themes.";
"selfPainted": "This icon paints its own colors, so a color here would change nothing. Pick an icon that follows the text color to recolor it.";
};
"IconPicker": {
"searchError": "Failed to search icons";
"uploadError": "That SVG could not be used as an icon";
"uploadTooLarge": "That SVG is larger than {limit, number} KB.";
"title": "Choose Icon";
"description": "One search covers every icon set, or upload your own SVG. The chosen icon is pinned to the row when you save, so the public site renders it without calling the icon service. An upload is stored as you drew it — gradients, filters and clip paths included, and its own colours kept. It is refused only if it embeds an image, carries script or a stylesheet, or points at anything outside itself.";
"searchPlaceholder": "Search all icon sets, for example house, book, or rocket...";
"uploadSvg": "Upload SVG";
"usedIcons": "Used in this navigation";
"searchHint": "Type a word to search every icon set.";
"noMatches": "No icons match “{query}” in any set.";
"chooseIcon": "Choose icon {key}";
};
};
"Cms": {
"leaveEditor": "Leave editor";
"retranslateConfirm": "Replace this translation with the latest source? Unsaved editor changes will be lost.";
"saveDraft": "Save draft";
"publishEntry": "Publish entry";
"saveSchedule": "Save schedule";
"retry": "Retry";
"adminTitle": "{title} | Admin";
"homeTitle": "Content Management";
"homeDescription": "Manage your content collections";
"collectionDescription": "{name} collection";
"manageCollection": "Manage your {name}";
"manageNavigation": "Manage {name}";
"viewEntries": "View Entries";
"createNew": "Create New";
"noCollections": "No collections defined";
"defineCollections": "Define collections in your src/config/cms-collections.ts file";
"openBuilder": "Open Builder";
"mediaLibrary": "Media Library";
"mediaDescription": "Manage uploaded images and files";
"viewMedia": "View Media";
"tags": "Tags";
"manageContentTags": "Manage content tags";
"manageTags": "Manage Tags";
"collection": "Collection";
"createItem": "Create {name}";
"editItem": "Edit {name}";
"editItemDescription": "Edit {name}";
"newItemDescription": "Add a new {name} to your collection";
"createEntry": "Create Entry";
"editEntry": "Edit Entry";
"navigation": "Navigation";
"tagsDescription": "Manage content tags and categories";
"createTag": "Create Tag";
"createTagDescription": "Add a new tag to categorize your content";
"editTag": "Edit Tag";
"editTagDescription": "Update tag details and view entries using this tag";
"name": "Name";
"slug": "Slug";
"color": "Color";
"description": "Description";
"usedIn": "Used in";
"translations": "Translations";
"actions": "Actions";
"noTags": "No tags found. Create one to get started.";
"edit": "Edit";
"tagUsage": "Tag Usage";
"tagUsageDescription": "This tag is used in {entries, plural, one {# entry} other {# entries}} across {collections, plural, one {# collection} other {# collections}}";
"tagUsageEmpty": "No entries using this tag yet.";
"entryCount": "{count, plural, one {# entry} other {# entries}}";
"entrySingular": "entry";
"entryPlural": "entries";
"tagDetails": "Tag Details";
"nameRequiredLabel": "Name *";
"slugRequiredLabel": "Slug *";
"namePlaceholder": "e.g. Technology";
"slugPlaceholder": "e.g. technology";
"tagSlugHelp": "Auto-generated from name, but you can customize it";
"tagDescriptionPlaceholder": "Optional description for this tag";
"creating": "Creating...";
"updating": "Updating...";
"updateTag": "Update Tag";
"cancel": "Cancel";
"delete": "Delete";
"confirmTitle": "Are you sure?";
"deleteTagDescription": "This action cannot be undone. This will permanently delete the tag and remove it from all associated entries.";
"tagCreated": "Tag created successfully";
"tagUpdated": "Tag updated successfully";
"tagDeleted": "Tag deleted successfully";
"tagCreateError": "Failed to create tag";
"tagUpdateError": "Failed to update tag";
"tagDeleteError": "Failed to delete tag";
"tagRequired": "Name and slug are required";
"translationCreateError": "Failed to create translation";
"translationCopyWarning": "Created as a copy — AI translation was unavailable. Translate it manually.";
"translationCreatedAi": "Translation created with AI";
"translationCreated": "Translation created";
"translating": "Translating to {language}…";
"translationCreating": "Creating translation…";
"editing": "editing";
"translationStaleTitle": "{language} translation is out of date";
"translationEditTitle": "Edit {language} translation";
"translationCreateTitle": "Create {language} translation";
"autoTranslate": "Auto-translate with AI";
"coverageTitle": "{language}: {status}";
"currentTranslation": "current translation";
"translated": "translated";
"missingTranslation": "missing translation";
"current": "current";
"missing": "missing";
"statusDraft": "Draft";
"statusPublished": "Published";
"statusScheduled": "Scheduled";
"statusArchived": "Archived";
"entryLoadError": "Failed to load entries";
"entryDeleteError": "Failed to delete entry";
"title": "Title";
"notInNavigation": "Not in navigation";
"status": "Status";
"author": "Author";
"unknown": "Unknown";
"updated": "Updated";
"loadingEntries": "Loading entries...";
"filterStatus": "Filter by status:";
"all": "All";
"cannotUndo": "This action cannot be undone.";
"deleteEntryDescription": "{count, plural, =0 {This will permanently delete this entry.} one {This will permanently delete this entry and its translation.} other {This will permanently delete this entry and all # of its translations.}}";
"deleting": "Deleting...";
"entryCreateError": "Failed to create entry";
"entryUpdateError": "Failed to update entry";
"entryCreating": "Creating entry...";
"entryUpdating": "Updating entry...";
"entryCreated": "Entry created successfully";
"entryUpdated": "Entry updated successfully";
"tagsLoadError": "Failed to load tags";
"namedTagCreated": "Tag \"{name}\" created successfully";
"seoGenerateError": "Failed to generate SEO description";
"seoGenerated": "SEO description generated successfully";
"versionCountError": "Failed to load version count";
"unsavedChanges": "You have unsaved changes. Are you sure you want to leave?";
"saveBeforeSeo": "Please save the entry first before generating SEO description";
"noMatchingTag": "No tag found for \"{query}\"";
"createNamedTag": "Create \"{name}\"";
"noTagsFound": "No tags found.";
"noPublicUrl": "No public URL";
"noPublicUrlHelp": "This entry is not added to navigation yet, so it does not have a public URL. <navigation>Add it in Navigation</navigation>.";
"versionHistoryButton": "Version history";
"saving": "Saving...";
"saveChanges": "Save Changes";
"basicInformation": "Basic Information";
"titleRequiredLabel": "Title *";
"titlePlaceholder": "Enter a compelling title...";
"entrySlugRequired": "Entry Slug *";
"urlSlugRequired": "URL Slug *";
"urlSlugPlaceholder": "url-friendly-slug";
"entrySlugHelp": "Internal identifier for this entry. The public URL is controlled from <navigation>Navigation</navigation>.";
"urlSlugHelp": "This will be used in the URL. Auto-generated from title, but you can customize it.";
"seoDescription": "SEO Description";
"seoPlaceholder": "Enter SEO meta description (max {max, number} characters)...";
"seoAiTooltip": "Auto-generate SEO description using AI";
"seoHelp": "Meta description for search engines (max {max, number} characters). Leave empty to auto-generate on save.";
"customFields": "Custom Fields";
"content": "Content";
"featuredImage": "Featured Image";
"featuredImageHelp": "Upload a featured image for this entry (recommended: 1200x630px)";
"publishing": "Publishing";
"publishDateRequired": "Publish Date & Time *";
"publishDateHelp": "Entry will be automatically published at this date and time";
"selectTags": "Select Tags";
"selectTagsPlaceholder": "Select tags...";
"tagsSearchHelp": "Type to search or create new tags. <tags>Manage tags</tags>";
"entryInformation": "Entry Information";
"createdLabel": "Created:";
"updatedLabel": "Last Updated:";
"scheduledLabel": "Scheduled for:";
"publishedLabel": "Published:";
"previewLabel": "Preview:";
"imageUploadError": "Failed to upload image";
"imageUploaded": "Image uploaded successfully";
"mediaLoadError": "Failed to load media";
"mediaNotFound": "Media not found";
"featuredImageSelected": "Featured image selected";
"selectImageFile": "Please select an image file";
"imageSizeError": "Image must be smaller than 10MB";
"featuredImageAlt": "Featured image";
"uploadNewImage": "Upload new image";
"chooseLibrary": "Choose from library";
"removeImage": "Remove image";
"uploading": "Uploading...";
"uploadFeaturedImage": "Upload Featured Image";
"imageUploadHelp": "Click to select an image (max 10MB)";
"or": "or";
"chooseMediaLibrary": "Choose from Media Library";
"selectFeaturedImage": "Select Featured Image";
"selectFeaturedImageHelp": "Choose an image from your media library";
"enterField": "Enter {name}...";
"enableField": "Enable {name}";
"selectField": "Select {name}...";
"staleTitle": "This translation is out of date";
"staleHelp": "The source content changed since this was translated{fields}. Re-translate to pull the latest, or mark it up to date if you've already handled it.";
"staleFieldTitle": "title";
"staleFieldSeo": "SEO description";
"staleFieldContent": "content";
"retranslating": "Re-translating…";
"translationUpdated": "Translation updated";
"retranslateError": "Failed to re-translate";
"updatingEllipsis": "Updating…";
"markedCurrent": "Marked as up to date";
"updateError": "Failed to update";
"retranslate": "Re-translate";
"markCurrent": "Mark up to date";
"scheduleCleared": "Entry restored as a draft. That version has no publish date, so set the schedule again.";
"none": "None";
"emptyContent": "(empty)";
"versionsLoadError": "Failed to load versions";
"entryReverted": "Entry reverted successfully";
"entryRevertError": "Failed to revert entry";
"versionDeleted": "Version deleted successfully";
"versionDeleteError": "Failed to delete version";
"versionHistory": "Version History";
"versionHistoryHelp": "View and restore previous versions of this entry.";
"versionsLoading": "Loading versions...";
"versionsEmpty": "No version history available.";
"versionNumber": "Version {number, number}";
"latest": "Latest";
"deleteVersion": "Delete version";
"comparingVersion": "Comparing Version {number, number} ({time})";
"restoreChanges": "Changes needed to restore this version from the current entry{time}";
"restoreVersion": "Restore This Version";
"currentVersion": "Current Version";
"noContentChanges": "No content changes between this version and the current entry.";
"currentUnavailable": "Current entry unavailable.";
"metadata": "Metadata";
"selectVersion": "Select a version";
"selectVersionHelp": "Choose a version from the list on the left to compare it with the current entry.";
"deleteVersionDescription": "This action cannot be undone. This will permanently delete this version.";
"restoreVersionTitle": "Restore this version?";
"restoreVersionDescription": "Are you sure you want to revert to this version? Current changes will be saved as a new version before reverting.";
"restoring": "Restoring...";
"restore": "Restore";
"entryNotFound": "Entry not found";
"tagNotFound": "Tag not found";
"postCommitFailedTitle": "Content saved; follow-up work failed";
"postCommitFailedDescription": "The content was saved. Some search, history, scheduling, or cache work failed. Check the current entry and its publication plan, then retry the relevant maintenance operation. Saving again may create another content change.";
"zoneFailedTitle": "The Cloudflare zone purge failed";
"zoneFailedDescription": "The change is saved. Other data centers can show the old page for up to {minutes, number} minutes. To clear them now, run Purge Edge HTML Cache in Admin > System.";
"workersFailedTitle": "The Workers Caching purge failed";
"workersFailedDescription": "The change is saved. Edge copies of the Markdown pages, the sitemap, and the other machine responses can stay until they expire. To clear them now, run Purge Workers CDN Cache in Admin > System.";
"zoneUnconfiguredTitle": "The Cloudflare zone purge is not configured";
"zoneUnconfiguredDescription": "Other data centers can show old pages for up to {minutes, number} minutes. See Admin > System.";
};
"Config": {
"metaTitle": "Configuration workspace";
"title": "Configuration";
"description": "Manage operational switches and inspect deployment configuration by service.";
"noticeTitle": "Deployment settings";
"noticeDescription": "Deployment values are read-only here. Credentials and arbitrary configuration cannot be edited in this workspace.";
"updateHelp": "This page is read-only. Editing .env does not update deployed services. Update the listed destination, then use the existing setup and GitHub Actions workflow to build or deploy when indicated.";
"featuresTitle": "Operational switches";
"featuresDescription": "Requested state comes from the database override or deployment default. Actual enablement also requires valid provider configuration; Turnstile remains bypassed in test mode.";
"readiness": "Configuration";
"activationState": "Activation";
"configured": "Configured";
"notReady": "Not ready";
"enabled": "Enabled";
"disabled": "Disabled";
"missingKeys": "Missing settings";
"variablesTitle": "Configuration variables";
"variablesDescription": "Status reflects the current server environment. Local setup inputs may be unset here; use setup --check to inspect local preparation. No values are shown.";
"variable": "Variable";
"status": "Status";
"purpose": "Purpose and requirement";
"source": "Source";
"updateLocation": "Update location and activation";
"sensitive": "Sensitive";
"features": {
"googleLogin": {
"title": "Google login";
"description": "Google OAuth credentials and the login switch.";
};
"turnstile": {
"title": "Turnstile";
"description": "Widget credentials, the verification switch, and test mode.";
};
"billing": {
"title": "Billing checkout";
"description": "Billing configuration readiness and activation of new checkout.";
};
};
"statuses": {
"configured": "Configured";
"missing": "Missing";
"invalid": "Invalid";
"unset": "Not set";
};
"issues": {
"missing": "Required for this feature.";
"invalid": "Invalid format or conflicting configuration.";
};
"destinations": {
"local": "Local .env or setup input";
"worker-var": "wrangler.jsonc → vars";
"worker-secret": "Worker secrets";
"github-variable": "GitHub Actions → Variables";
"github-secret": "GitHub Actions → Secrets";
};
"activation": {
"local": "Used on the next local tooling run; generated deployment changes still need deployment.";
"deploy": "Deploy to apply changes.";
"build": "Rebuild and deploy to apply changes.";
};
"variables": {
"SETUP_PROJECT": {
"purpose": "Project name and resource prefix.";
"source": "CLI, environment, or package.json name.";
"requirement": "Optional; defaults to the current project name.";
};
"SETUP_DOMAIN": {
"purpose": "Production domain.";
"source": "CLI, environment, or the Wrangler custom domain.";
"requirement": "Required for a new project; specify a new domain when renaming.";
};
"SETUP_REPO": {
"purpose": "GitHub repository in OWNER/REPO format.";
"source": "CLI, environment, existing repository, or gh account.";
"requirement": "Optional; newly created repositories are private.";
};
"SETUP_EMAIL": {
"purpose": "Reply address for notification emails; grants no admin access.";
"source": "CLI, environment, or Wrangler EMAIL_REPLY_TO.";
"requirement": "Optional.";
};
"SETUP_ADMIN_EMAIL": {
"purpose": "Email for the first platform administrator.";
"source": "CLI, environment, or interactive setup.";
"requirement": "Required for the first administrator; existing accounts are preserved.";
};
"SETUP_ADMIN_PASSWORD": {
"purpose": "Password for a newly created administrator.";
"source": "Environment, local .env, or hidden interactive input.";
"requirement": "Required when creating an administrator; never automatically saved or uploaded.";
};
"SETUP_STRIPE": {
"purpose": "Choose whether setup prepares Stripe test resources.";
"source": "CLI or environment.";
"requirement": "Optional; an unset value follows existing Stripe configuration. False preserves deployed billing.";
};
"SETUP_GOOGLE_CLIENT": {
"purpose": "Path to a Google Web OAuth client JSON file.";
"source": "Client JSON exported from Google Cloud Console.";
"requirement": "Used for client import; select explicitly when multiple files exist.";
};
"CLOUDFLARE_ACCOUNT_ID": {
"purpose": "Cloudflare account ID; explicit input limits the target account.";
"source": "Discovered by setup from the production domain.";
"requirement": "Needed for Cloudflare management operations.";
};
"CLOUDFLARE_API_TOKEN": {
"purpose": "Long-lived token for deployment, migrations, and cache purges.";
"source": "Cloudflare dashboard → API Tokens.";
"requirement": "Required for CI deployment; permissions and scopes are described in docs/setup.md.";
};
"CLOUDFLARE_ZONE_ID": {
"purpose": "Zone ID for the production domain; avoids runtime zone discovery.";
"source": "Discovered by setup from the domain.";
"requirement": "Optional; an explicit value must match the domain.";
};
"CLOUDFLARE_S3_ACCESS_KEY": {
"purpose": "R2 S3 access key ID for separately configured external clients.";
"source": "Cloudflare R2 S3 API credentials.";
"requirement": "Not needed by this app, which uses the R2_BUCKET binding.";
};
"CLOUDFLARE_S3_SECRET_KEY": {
"purpose": "R2 S3 signing secret paired with the access key ID.";
"source": "Cloudflare R2 S3 API credentials.";
"requirement": "Optional for external S3 clients; setup does not upload it.";
};
"CLOUDFLARE_S3_ENDPOINT": {
"purpose": "R2 S3 endpoint for an external client.";
"source": "Endpoint shown in the Cloudflare R2 dashboard.";
"requirement": "Optional for external S3 clients; jurisdiction can change the endpoint.";
};
"NEXT_PUBLIC_TURNSTILE_SITE_KEY": {
"purpose": "Public Turnstile widget site key.";
"source": "Cloudflare Turnstile; setup creates or reuses the widget.";
"requirement": "Pair with the secret key when verification is enabled.";
};
"TURNSTILE_SECRET_KEY": {
"purpose": "Server verification secret for the same Turnstile widget.";
"source": "Cloudflare Turnstile widget.";
"requirement": "Required for verification; retain the secret for an existing widget.";
};
"NEXT_PUBLIC_SITE_URL": {
"purpose": "Full public site origin.";
"source": "Generated by setup from --domain.";
"requirement": "Required for production; use the development origin locally.";
};
"GITHUB_TOKEN": {
"purpose": "Increase the GitHub API limit for the site star count.";
"source": "GitHub settings → Tokens.";
"requirement": "Optional; setup does not upload it. Distinct from gh authentication and the Actions token.";
};
"AUTH_SECRET": {
"purpose": "Private Better Auth signing secret for sessions and OAuth state.";
"source": "Generate a random value with openssl rand -base64 32.";
"requirement": "Required for authentication; at least 32 characters. Keep separate local and production values stable.";
};
"GITHUB_CLIENT_ID": {
"purpose": "GitHub OAuth App client ID for user sign-in.";
"source": "GitHub settings → Developer settings → OAuth Apps.";
"requirement": "Requires the matching client secret. Separate from the repository statistics token GITHUB_TOKEN.";
};
"GITHUB_CLIENT_SECRET": {
"purpose": "Private secret for the matching GitHub OAuth App.";
"source": "GitHub OAuth App → Generate a new client secret.";
"requirement": "Required for GitHub sign-in; register /api/auth/callback/github with the provider.";
};
"OIDC_ISSUER_URL": {
"purpose": "HTTPS issuer of the optional OpenID Connect provider, including any tenant path.";
"source": "Your identity provider’s application or tenant configuration.";
"requirement": "All five OIDC settings are required. Discovery uses issuer/.well-known/openid-configuration.";
};
"OIDC_CLIENT_ID": {
"purpose": "Client ID for the optional OpenID Connect application.";
"source": "Application registration at your OIDC provider.";
"requirement": "Required with the matching client secret, issuer, provider ID and display name.";
};
"OIDC_CLIENT_SECRET": {
"purpose": "Private client secret for the optional OpenID Connect application.";
"source": "The same OIDC application as the client ID.";
"requirement": "Required for OIDC sign-in; store as a Worker secret.";
};
"OIDC_PROVIDER_ID": {
"purpose": "Stable identifier for the optional OpenID Connect provider.";
"source": "A project-selected identifier, such as company.";
"requirement": "Up to 64 lowercase letters, digits or hyphens, starting with a letter; google, github and credential are reserved. Callback: /api/auth/callback/'{providerId}'.";
};
"OIDC_PROVIDER_NAME": {
"purpose": "Public display name on the optional OpenID Connect sign-in button.";
"source": "A project-selected provider display name.";
"requirement": "Required for OIDC sign-in; up to 100 characters. No credentials in this label.";
};
"GOOGLE_CLIENT_ID": {
"purpose": "Google Web OAuth client ID.";
"source": "Google Cloud Console → Auth → Clients, or client JSON.";
"requirement": "Required for Google login; use the same client as the secret.";
};
"GOOGLE_CLIENT_SECRET": {
"purpose": "Secret for the matching Google Web OAuth client.";
"source": "Google Cloud Console or client JSON.";
"requirement": "Required for Google login; configure the production origin and /api/auth/callback/google in Google.";
};
"STRIPE_SECRET_KEY": {
"purpose": "Server-side Stripe secret or restricted key.";
"source": "Stripe Dashboard → API keys.";
"requirement": "Required for billing; setup prepares test resources only.";
};
"NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY": {
"purpose": "Public key used by Stripe.js to display and confirm payments.";
"source": "API keys for the same Stripe account and mode.";
"requirement": "Required for billing; cannot replace the server secret.";
};
"STRIPE_ACCOUNT_ID": {
"purpose": "Expected Stripe account ID for billing account checks.";
"source": "Stripe account identifier.";
"requirement": "Optional; configure Wrangler vars manually if needed; does not replace the secret key.";
};
"STRIPE_MODE": {
"purpose": "Expected Stripe mode: test or live.";
"source": "Deployment configuration; otherwise inferred from the secret.";
"requirement": "Optional; mismatches are rejected. Does not enable live setup provisioning.";
};
"STRIPE_WEBHOOK_SECRET": {
"purpose": "Signing secret for the production /api/stripe/webhook endpoint.";
"source": "Stripe webhook endpoint; setup receives the secret on creation.";
"requirement": "Required for billing; a local stripe listen secret is not the production endpoint secret.";
};
"STRIPE_PORTAL_CONFIG_ID": {
"purpose": "Stripe customer portal configuration ID.";
"source": "Created or reused by setup.";
"requirement": "Optional; defaults to the account portal configuration.";
};
"ICONIFY_API_ORIGIN": {
"purpose": "Service origin for CMS icon search and icon content requests.";
"source": "Wrangler vars; the existing Iconify service by default.";
"requirement": "Needed for CMS icons; change Wrangler vars manually and redeploy if using another service.";
};
"EMAIL_FROM": {
"purpose": "Sender address for notification emails.";
"source": "Wrangler vars.";
"requirement": "Needed for sending email; presence does not confirm domain verification or delivery.";
};
"EMAIL_FROM_NAME": {
"purpose": "Sender display name for notification emails.";
"source": "Wrangler vars.";
"requirement": "Optional.";
};
"EMAIL_REPLY_TO": {
"purpose": "Reply address for notification emails; unrelated to admin identity.";
"source": "Wrangler vars or setup --email.";
"requirement": "Optional.";
};
"INSPECTION_PLUGIN_ENTRY": {
"purpose": "Absolute ESM entry of the external development Inspection plugin.";
"source": "A locally installed or unpacked Inspection toolchain.";
"requirement": "Optional; loaded only for explicitly enabled development observation.";
};
"INSPECTION_APP_CONFIG": {
"purpose": "Private Inspection configuration path for the SaaS development page.";
"source": "Project credentials issued by the central Inspection service.";
"requirement": "Optional; keep the owner-only file outside the repository and match the actual development origin.";
};
"INSPECTION_WORKBENCH_CONFIG": {
"purpose": "Private Inspection configuration path for the design system workbench.";
"source": "Project credentials issued for the workbench origin.";
"requirement": "Optional; used by development preview only, with no effect on the offline HTML.";
};
"APP_TEST_MODE": {
"purpose": "Application test mode; true bypasses Turnstile verification.";
"source": "Wrangler vars.";
"requirement": "Optional; defaults to false.";
};
"FEATURE_API_KEYS_ENABLED": {
"purpose": "Deployment default for API key authentication, creation and scope changes.";
"source": "Deployment configuration.";
"requirement": "Optional; defaults to true. Browser inspection, revocation and feature recovery remain available.";
};
"FEATURE_GOOGLE_LOGIN_ENABLED": {
"purpose": "Deployment switch for Google login.";
"source": "Deployment configuration.";
"requirement": "Optional; defaults to true. Credentials must also be configured.";
};
"FEATURE_TURNSTILE_ENABLED": {
"purpose": "Deployment switch for Turnstile verification.";
"source": "Deployment configuration.";
"requirement": "Optional; defaults to true. Test mode still bypasses verification.";
};
"FEATURE_CMS_ENABLED": {
"purpose": "Deployment capability for CMS management, APIs, media, and public CMS sources; data is retained when disabled.";
"source": "Build and deployment configuration.";
"requirement": "Optional; defaults to true. Changes require a rebuild and deployment.";
};
"FEATURE_SEO_INDEXING_ENABLED": {
"purpose": "Allow indexing in this deployment. Preview and new forks default to no indexing.";
"source": "Build and deployment configuration.";
"requirement": "Optional; defaults to false. Production must explicitly enable it and rebuild.";
};
"FEATURE_BILLING_CHECKOUT_ENABLED": {
"purpose": "Deployment switch for initiating new checkout.";
"source": "Deployment configuration.";
"requirement": "Optional; defaults to true. Webhooks, settlement, renewals, cancellations, and recovery continue.";
};
"FEATURE_PROMOTION_ADMISSIONS_ENABLED": {
"purpose": "Deployment switch for accepting new promotion participants and claims.";
"source": "Deployment configuration.";
"requirement": "Optional; defaults to false. Historical records, accepted rewards and recovery remain available. Local rewards do not require Stripe.";
};
"STRIPE_PRICE": {
"purpose": "Stripe product or add-on price ID from this project catalog.";
"source": "Setup or Stripe Dashboard.";
"requirement": "Needed by the matching catalog item; yearly prices are needed only when yearly billing is enabled.";
};
"unknown": {
"purpose": "Setting defined by the project configuration.";
"source": "src/config/definitions.ts";
"requirement": "Consult the configuration definition for its requirements.";
};
"CLOUDFLARE_QUEUE_IDS": {
"purpose": "Nonsecret account, name and ID records used to locate this project’s Queues.";
"source": "Authenticated Queue lookup or creation responses, saved by setup in Wrangler vars.";
"requirement": "Optional; setup generates it automatically. Rebuild after changes. Missing or mismatched records use the Queues platform entrance.";
};
"GITHUB_REPOSITORY": {
"purpose": "GitHub OWNER/REPO for this project’s source and deployment links.";
"source": "The current project repository, rather than the template upstream.";
"requirement": "Optional; without it, links open GitHub at platform level.";
};
"GOOGLE_CLOUD_PROJECT_ID": {
"purpose": "Google Cloud project containing the Google sign-in client.";
"source": "Google Cloud Console project selector.";
"requirement": "Optional; locates OAuth configuration without changing sign-in.";
};
"GOOGLE_ANALYTICS_PROPERTY_ID": {
"purpose": "Numeric GA4 Property ID used to open reports.";
"source": "Google Analytics → Admin → Property details.";
"requirement": "Optional; does not enable collection. This is not the G- Measurement ID.";
};
"GOOGLE_SEARCH_CONSOLE_PROPERTY": {
"purpose": "Exact Search Console domain or URL-prefix property.";
"source": "The Search Console property selector.";
"requirement": "Optional; use sc-domain:example.com or a full https://example.com/ prefix.";
};
"FEATURE_ANALYTICS_ENABLED": {
"purpose": "Allow this deployment to attempt Analytics collection after browser consent.";
"source": "Deployment configuration.";
"requirement": "Optional; defaults to false. Configuration and consent are checked separately.";
};
"GOOGLE_ANALYTICS_MEASUREMENT_ID": {
"purpose": "G- Measurement ID for the GA4 Web stream used by the browser tag and Measurement Protocol.";
"source": "Google Analytics → Admin → Data streams → Web stream.";
"requirement": "Required for browser and server collection. This is not the numeric Property ID.";
};
"GOOGLE_ANALYTICS_API_SECRET": {
"purpose": "Private Measurement Protocol credential for the same GA4 Web stream.";
"source": "Google Analytics → Admin → Data streams → Web stream → Measurement Protocol API secrets.";
"requirement": "Required only for server delivery. Store as a Worker secret; never expose it to the browser or reports.";
};
"FEATURE_GITHUB_LOGIN_ENABLED": {
"purpose": "Deployment switch for GitHub login.";
"source": "Deployment configuration.";
"requirement": "Optional; defaults to true. Both GitHub OAuth credentials must also be configured.";
};
"FEATURE_OIDC_LOGIN_ENABLED": {
"purpose": "Deployment switch for the single configured OIDC login provider.";
"source": "Deployment configuration.";
"requirement": "Optional; defaults to true. All five OIDC inputs must also be valid and complete.";
};
"HTTP_PROXY": {
"purpose": "Local HTTP proxy for setup and supported child commands. Its URL may contain private credentials.";
"source": "The HTTP or mixed listener address and actual port in your proxy client.";
"requirement": "Optional. Use HTTP(S), not a SOCKS port. Process values override .env; lowercase variants win within each source. Never synchronized to Worker or GitHub.";
};
"http_proxy": {
"purpose": "Local HTTP proxy for setup and supported child commands. Its URL may contain private credentials.";
"source": "The HTTP or mixed listener address and actual port in your proxy client.";
"requirement": "Optional. Use HTTP(S), not a SOCKS port. Process values override .env; lowercase variants win within each source. Never synchronized to Worker or GitHub.";
};
"HTTPS_PROXY": {
"purpose": "Local proxy for HTTPS requests, usually an HTTP listener that supports CONNECT.";
"source": "The HTTP or mixed listener address and actual port in your proxy client.";
"requirement": "Optional. Node 24.5+ fetch and supported commands read it on their next start. Credentials remain local and are never synchronized to Worker or GitHub.";
};
"https_proxy": {
"purpose": "Local proxy for HTTPS requests, usually an HTTP listener that supports CONNECT.";
"source": "The HTTP or mixed listener address and actual port in your proxy client.";
"requirement": "Optional. Node 24.5+ fetch and supported commands read it on their next start. Credentials remain local and are never synchronized to Worker or GitHub.";
};
"NO_PROXY": {
"purpose": "Comma-separated hosts that bypass the local proxy.";
"source": "Your local network and proxy bypass requirements.";
"requirement": "Optional. Setup always adds localhost, 127.0.0.1 and IPv6 loopback. Process values override .env; lowercase variants win within each source. Never synchronized remotely.";
};
"no_proxy": {
"purpose": "Comma-separated hosts that bypass the local proxy.";
"source": "Your local network and proxy bypass requirements.";
"requirement": "Optional. Setup always adds localhost, 127.0.0.1 and IPv6 loopback. Process values override .env; lowercase variants win within each source. Never synchronized remotely.";
};
};
"deploymentDetails": "Source and update instructions";
"sections": {
"label": "Configuration sections";
"switches": "Operational switches";
"integrations": "External services";
"infrastructure": "Infrastructure / site";
"setup": "Setup inputs";
};
"sectionHelp": {
"switches": "Apply global switch overrides with an audit reason. Deployment defaults remain available below.";
"integrations": "Inspect each service’s required settings and update instructions. Presence does not verify provider operation.";
"infrastructure": "Inspect site and deployment inputs. Resource bindings are managed in deployment configuration.";
"setup": "These inputs belong to local setup tooling. An unset server status does not mean local preparation failed; run setup --check locally.";
};
"summary": {
"missing": "{count, number} missing";
"invalid": "{count, number} invalid";
"total": "{count, number} settings";
};
"bindings": {
"title": "Resource bindings are deployment capabilities";
"description": "D1, KV, R2, Images, queues and email bindings are configured in wrangler.jsonc and deployment setup. These input statuses do not verify a binding, resource health, access rights or provider delivery.";
};
"switches": {
"default": "Deployment default";
"source": "Effective source";
"override": "Saved override";
"requested": "Requested state";
"deploymentSource": "Deployment configuration";
"databaseSource": "Database override";
"revision": "Revision";
"edit": "Change operational switch";
"choice": "Override choice";
"inherit": "Inherit deployment default";
"on": "On";
"off": "Off";
"reason": "Reason for change";
"save": "Save override";
"saving": "Saving…";
"refresh": "Refresh current state";
"timingTitle": "When changes take effect";
"timing": "Saved changes apply to new server requests. Navigate or refresh to load current page controls; existing pages receive no pushed update. The server checks admission independently of the displayed state.";
"notReadyHelp": "Choosing On cannot supply missing or invalid provider settings. Review External services; Turnstile also respects test mode.";
"saved": "Override saved. Refreshing current state and history.";
"conflict": "Another administrator changed this switch. Your draft was not saved. Refresh current state before choosing again.";
"invalid": "The switch change is invalid. Refresh current state and check the choice and reason.";
"unknownResult": "The save result could not be confirmed. The change may already be saved. Refresh current state and history before submitting again.";
"unavailableTitle": "Operational state is unavailable";
"unavailable": "Current switches and history could not be loaded. No deployment fallback is shown as live state. Refresh to read durable state before making a change.";
"updated": "Updated by {actor} · {date}";
"historyTitle": "Recent switch changes";
"historyDescription": "Most recent {count, number} changes across all switches, newest first. Reasons and actor IDs are recorded as submitted.";
"noHistory": "No switch changes have been recorded.";
"changed": "{previous} → {next}";
"features": {
"apiKeys": {
"title": "API keys";
"effect": "Pause API key authentication, creation and scope changes across REST and MCP. Browser inspection and revocation remain available. Re-enabling resumes keys that remain live; revocation is permanent.";
};
"googleLogin": {
"title": "Google login";
"effect": "Allow new Google sign-ins when OAuth credentials are ready. Turning this off keeps existing sessions and password sign-in available.";
};
"turnstile": {
"title": "Turnstile verification";
"effect": "Require captcha verification when configured. Test mode still bypasses verification even when On is requested.";
};
"billingCheckout": {
"title": "New billing checkout";
"effect": "Control admission to new checkout. Turning this off keeps webhooks, settlement, renewals, subscription management, cancellations and recovery running.";
};
"githubLogin": {
"title": "GitHub login";
"effect": "Allow new GitHub sign-ins and account linking when OAuth credentials are ready. Turning this off keeps existing account associations and sessions.";
};
"oidcLogin": {
"title": "OIDC login";
"effect": "Allow sign-in and account linking through the single configured OIDC provider when its configuration is ready. Turning this off keeps existing account associations and sessions.";
};
};
"historyFeature": "Switch";
"historyChange": "Change";
"historyActor": "Administrator ID";
"historyTime": "Changed at";
};
"groups": {
"auth": "Authentication";
"github-auth": "GitHub sign-in";
"oidc": "OpenID Connect sign-in";
"setup": "Setup inputs";
"cloudflare": "Cloudflare account and deployment";
"storage": "External storage clients";
"turnstile": "Turnstile verification";
"site": "Site identity";
"cms": "CMS services";
"google": "Google sign-in";
"billing": "Stripe billing";
"email": "Email delivery";
"testing": "Testing";
"features": "Deployment switch defaults";
"other": "Other settings";
"resources": "External resource locations";
"analytics": "Google Analytics";
"proxy": "Local proxy";
};
};
"CustomerApiKeys": {
"revocationNotice": "Revocation blocks subsequent authentication. Already authorized requests may finish.";
"title": "Customer API keys";
"description": "Locate customer credentials, inspect changes and revoke access.";
"query": "Name, hint, ID or owner";
"userId": "Owner ID";
"teamId": "Workspace ID";
"status": "Status";
"filter": "Filter";
"reset": "Reset";
"refresh": "Refresh";
"configuration": "Feature configuration";
"internalKeys": "My internal credentials";
"currentKeys": "Current keys";
"history": "Revoked and expired history";
"name": "Name";
"hint": "Key hint";
"owner": "Owner";
"team": "Audience";
"account": "Account scope";
"scopes": "Scopes";
"createdAt": "Created";
"lastUsedAt": "Last used";
"expiresAt": "Expires";
"revokedAt": "Revoked";
"actions": "Actions";
"revoke": "Revoke";
"cancel": "Cancel";
"neverUsed": "Never used";
"noExpiry": "No expiry";
"notRevoked": "Not revoked";
"unknown": "Not recorded";
"total": "{count, plural, one {# record} other {# records}}";
"disabled": "API key use is paused. Browser inspection and revocation remain available. Re-enabling can resume keys that remain live.";
"featureUnavailable": "Feature state could not be read. Browser inspection and revocation remain available.";
"unavailable": "Customer key data could not be loaded. Refresh to retry.";
"invalidQuery": "These filters or pagination values are invalid. Reset the query.";
"empty": "No customer keys.";
"filteredEmpty": "No keys match these filters.";
"historyEmpty": "No revoked or expired key events.";
"auditTitle": "Credential changes";
"noAudit": "No recorded changes for this key.";
"eventTime": "Event time";
"actor": "Actor";
"reason": "Revocation reason";
"beforeScopes": "Scopes before";
"afterScopes": "Scopes after";
"noScopes": "None";
"noReason": "No reason recorded";
"revokeTitle": "Revoke customer key";
"revokeDescription": "Revoke {name}? This stops access for clients using this key and cannot be undone.";
"revokedSuccess": "Key revoked. Current data has been refreshed.";
"revokeError": "The revocation result could not be confirmed. Keep this reason and refresh the key and history before retrying.";
"notFound": "This customer key no longer exists or does not belong to the selected owner.";
"statuses": {
"all": "All";
"active": "Active";
"expired": "Expired";
"revoked": "Revoked";
};
"feature": {
"enabled": "API keys enabled";
"disabled": "API keys paused";
"unavailable": "API key state unavailable";
};
"events": {
"created": "Created";
"scopes-updated": "Scopes changed";
"revoked": "Revoked";
"expired": "Expired";
};
"actors": {
"user": "User";
"api-key": "API key";
"admin": "Platform administrator";
"system": "System";
};
};
"DatabaseDictionary": {
"tables": {
"accountTable": {
"label": "Login accounts";
"description": "Provider identities and password credentials owned by a user.";
"lifecycle": "Authentication links or unlinks these records; passwords and provider tokens stay private.";
};
"authSessionTable": {
"label": "Authentication sessions";
"description": "Canonical browser sessions with expiry and selected workspace.";
"lifecycle": "Sign-in creates sessions; expiry or revocation ends access.";
};
"authVerificationTable": {
"label": "Authentication verifications";
"description": "Temporary verification records used by authentication flows.";
"lifecycle": "Authentication creates, consumes and expires these secret records.";
};
"userTable": {
"label": "User accounts";
"description": "Authentication identity, platform role and authoritative ban state.";
"lifecycle": "Created on registration; profile and security state evolve independently of team memberships.";
};
"passKeyCredentialTable": {
"label": "Passkey credentials";
"description": "WebAuthn public credentials owned by an account.";
"lifecycle": "Registered by the user, signature counters advance on authentication, and revocation removes the credential.";
};
"userBanEventTable": {
"label": "Account ban events";
"description": "Append-only ban and unban facts; current enforcement reads user.bannedAt.";
"lifecycle": "One record per staff action, retaining reasons, actor and notice facts across repeated ban cycles.";
};
"bannedEmailTable": {
"label": "Registration email blocklist";
"description": "Email and domain patterns preventing new registrations.";
"lifecycle": "Staff add or remove rules; existing accounts are governed by account bans instead.";
};
"teamTable": {
"label": "Workspaces";
"description": "Shared or personal tenants with legacy Stripe subscription mirrors.";
"lifecycle": "Created as personal or shared workspaces; membership and billing services maintain related state.";
};
"teamMembershipTable": {
"label": "Workspace memberships";
"description": "One membership per workspace and user, with role and activation facts.";
"lifecycle": "Added directly or through invitation acceptance; role, activation and optional expiry control access.";
};
"teamRoleTable": {
"label": "Custom workspace roles";
"description": "Workspace-owned permission sets distinct from built-in roles.";
"lifecycle": "Created and edited within one workspace; memberships and invitations select these IDs when isSystemRole is false.";
};
"teamInvitationTable": {
"label": "Workspace invitations";
"description": "Email-addressed invitations with acceptance and expiry facts.";
"lifecycle": "Pending rows are unique per team and email; accepted history may coexist with later invitations, while revocation deletes pending rows.";
};
"teamTrialReservationTable": {
"label": "Trial reservations";
"description": "Durable once-per-user and once-per-team gate recorded before Stripe trial creation.";
"lifecycle": "Immutable checkout inputs support safe retry; confirmation and orphan cancellation recovery update bookkeeping.";
};
"apiKeyTable": {
"label": "API keys";
"description": "Authoritative machine credentials for REST and MCP; only secret hashes are stored.";
"lifecycle": "Created with explicit scopes and account or single-workspace audience; D1 decides current authentication. Legacy KV snapshots cannot authorize requests.";
};
"apiKeyEventTable": {
"label": "API key history";
"description": "Immutable credential events with owner, audience, actor and non-sensitive key snapshots.";
"lifecycle": "Appended atomically with creation, scope changes or revocation; retained after key, user or workspace deletion. Expiry events are recorded during cleanup.";
};
"oauthAppTable": {
"label": "OAuth applications";
"description": "Administrative registration and verification mirror for distinct OAuth clients.";
"lifecycle": "Portal, DCR or CIMD registration maintains this row; provider KV retains separate authentication and grant records.";
};
"cmsMediaTable": {
"label": "CMS media";
"description": "Media metadata pointing to content bytes in R2.";
"lifecycle": "Upload creates metadata; content and featured-image associations track use before media removal.";
};
"cmsEntryTable": {
"label": "CMS entries";
"description": "Localized content for configured collections, including publication and SEO fields.";
"lifecycle": "Editors change the working entry; publication changes visibility, and version snapshots preserve prior content.";
};
"cmsEntryVersionTable": {
"label": "CMS entry versions";
"description": "Historical snapshots of one CMS entry, numbered within that entry.";
"lifecycle": "Version creation copies content fields; history management retains or removes snapshots without becoming the live entry.";
};
"cmsEntryMediaTable": {
"label": "CMS entry media links";
"description": "Entry-to-media associations with ordering and captions.";
"lifecycle": "Content tracking updates associations; deleting an entry cascades its links, not the shared media itself.";
};
"cmsTagTable": {
"label": "CMS tags";
"description": "Localized tags with names and slugs unique per locale.";
"lifecycle": "Staff create and edit tags; entry associations maintain their usage.";
};
"cmsEntryTagTable": {
"label": "CMS entry tag links";
"description": "Unique many-to-many links between entries and tags.";
"lifecycle": "Tagging creates or removes links; deleting either parent cascades the association.";
};
"cmsNavigationItemTable": {
"label": "CMS navigation items";
"description": "Persisted navigation trees with content targets, path segments and icons.";
"lifecycle": "Tree edits recompute paths; parent relationships are enforced in application code and moves may create redirects.";
};
"cmsNavigationRedirectTable": {
"label": "CMS navigation redirects";
"description": "Historical navigation paths mapped to current destinations.";
"lifecycle": "Navigation changes register redirects; the reader resolves old paths using the stored status code.";
};
"scheduledJobTable": {
"label": "Pending scheduled jobs";
"description": "D1 jobs waiting for dispatch to Queue; not execution history or complete Queue contents.";
"lifecycle": "Schedule or reschedule by type and dedupe key; successful Queue dispatch deletes the D1 row before execution.";
};
"featureOverrideTable": {
"label": "Runtime feature overrides";
"description": "Current override for each declared feature; NULL inherits the deployment default.";
"lifecycle": "Optimistic revision checks protect edits; each change also appends an audit record in the same batch.";
};
"featureOverrideChangeTable": {
"label": "Feature override changes";
"description": "Append-only operator audit of previous and resulting override values.";
"lifecycle": "Recorded atomically with the current override; stores reason and opaque actor identity for historical inspection.";
};
"billingReceiptTable": {
"label": "Ledger command receipts";
"description": "Idempotent command inputs and durable replay results per billing account.";
"lifecycle": "The atomic ledger batch commits the receipt with effects; matching retries replay it and conflicting inputs are refused.";
};
"billingSourceTable": {
"label": "Grant sources";
"description": "Canonical business source admission preventing duplicate grants.";
"lifecycle": "The first admitted source fixes its parameters; subsequent use must match the same source facts.";
};
"billingGrantTable": {
"label": "Ledger grants";
"description": "Pinned package effects granting features, capacity, period quota or credit to an account.";
"lifecycle": "A source creates grants; validity, expiry and revocation determine effectiveness without erasing historical grant facts.";
};
"billingBalanceTable": {
"label": "Balance dimensions";
"description": "Account balance identities by definition, unit and optional period.";
"lifecycle": "Created as grants introduce dimensions; authoritative balances are computed from buckets and effective quota rules.";
};
"billingBucketTable": {
"label": "Balance buckets";
"description": "Stored quantities for each grant contribution to a balance.";
"lifecycle": "Grant, reserve, settle, release, expire and revoke operations update counters with ledger deltas; raw available is not always effective balance.";
};
"billingOperationTable": {
"label": "Metered operations";
"description": "Durable reservations and final usage settlement for metered business work.";
"lifecycle": "Reserve pins meter and upper bound; settlement consumes actual usage, while release returns unconsumed holds.";
};
"billingAllocationTable": {
"label": "Operation allocations";
"description": "Per-bucket funds selected for one metered operation.";
"lifecycle": "Reservation fixes allocated amounts; settlement records consumed portions and releases the remainder.";
};
"billingEventTable": {
"label": "Billing events";
"description": "Ordered immutable business events explaining committed ledger changes.";
"lifecycle": "Appended with each atomic ledger mutation; related IDs and JSON change details support audit.";
};
"billingLedgerTable": {
"label": "Ledger entries";
"description": "Signed bucket deltas associated with immutable billing events.";
"lifecycle": "Each committed bucket change appends entries; historical entries explain balance movement.";
};
"billingPurchaseTable": {
"label": "Purchases";
"description": "Idempotent commercial intent with product and payment binding snapshots.";
"lifecycle": "Checkout creation and provider reconciliation update purchase status and external IDs; fulfillment is tracked separately.";
};
"billingPaymentFactTable": {
"label": "Payment facts";
"description": "Deduplicated normalized provider facts and paid coverage.";
"lifecycle": "Provider events create facts; processing schedules fulfillment and records completion or next retry without treating payment as delivery.";
};
"billingFulfillmentTable": {
"label": "Fulfillments";
"description": "One planned package effect from a purchase or manual grant.";
"lifecycle": "Due effects attempt ledger grants; raw status, failure code and next-attempt time support recovery and inspection.";
};
"billingFulfillmentAttemptTable": {
"label": "Fulfillment attempts";
"description": "Audit of each attempted fulfillment, including actor and outcome.";
"lifecycle": "An attempt records start, end and result; retries add attempts rather than overwriting prior evidence.";
};
"billingCommerceRequestTable": {
"label": "Manual grant requests";
"description": "Idempotency admission for manual commercial grants.";
"lifecycle": "The first request fixes canonical parameters; replay reuses the same grant request and conflicting inputs are refused.";
};
"emailConversationTable": {
"label": "Email conversations";
"description": "Support message threads and their external contact summaries.";
"lifecycle": "Inbound parse or outbound contact creates threads; activity advances with messages and retention removes empty conversations.";
};
"emailMessageTable": {
"label": "Email messages";
"description": "Inbound or outbound content references, work ownership and independent submission and delivery states.";
"lifecycle": "Content moves through parse or send work, then retained bytes are purged with a durable manifest; expired metadata is removed later.";
};
"emailRequestTable": {
"label": "Email request receipts";
"description": "Durable source-scoped idempotency and original message identity.";
"lifecycle": "Accepted with the message; content purge retires the request into a tombstone, retained until metadata cleanup.";
};
"emailAttachmentTable": {
"label": "Email attachments";
"description": "Private R2 attachment metadata for one committed parse generation.";
"lifecycle": "Parsing stages a generation; reads use the committed generation and content purge removes rows and bytes.";
};
"emailAttemptTable": {
"label": "Email send attempts";
"description": "Claimed transport attempts with explicit ambiguous outcomes.";
"lifecycle": "Send claiming fixes a token and number; completion records acceptance or rejection, while stale sends become unknown and are not blindly resent.";
};
"emailDeliveryEventTable": {
"label": "Email delivery events";
"description": "Trusted deduplicated provider observations used for delivery projection.";
"lifecycle": "Events can precede send completion; exact provider IDs reconcile attempts, and retention removes old observations.";
};
"feedbackSubmissionTable": {
"label": "Feedback submissions";
"description": "Immutable plain-text submissions with independent optional account and contact email.";
"lifecycle": "Submission deduplicates by UUID; administrators only change new or handled state with optimistic revisions, without editing original content.";
};
"feedbackContactTable": {
"label": "Feedback contacts";
"description": "Durable orchestration linking one feedback contact request to email or notification admission.";
"lifecycle": "The contact row precedes channel admission; unconfirmed results can be looked up using the original key without changing feedback handling.";
};
"notificationTable": {
"label": "Notification publications";
"description": "Immutable publications with original command facts and a fixed recipient audience.";
"lifecycle": "A D1 batch creates the publication and receipts atomically; expiry hides content and retainUntil governs later cleanup.";
};
"notificationReceiptTable": {
"label": "Notification read receipts";
"description": "One independently owned recipient receipt per publication, with first-read state.";
"lifecycle": "Created only at publication, never reconstructed; first read is preserved and parent or account deletion cascades.";
};
"billingReviewTable": {
"label": "Billing review decisions";
"description": "Append-only staff decisions linked to payment facts, fulfillments or operations; underlying facts retain authority.";
"lifecycle": "The first administrator request fixes canonical parameters; replay returns the same record and review never changes the original exception.";
};
"analyticsContextTable": {
"label": "Analytics attribution contexts";
"description": "Revocable browser consent and tag identifiers, with an optional trusted account binding. No GA user_id is derived from this account.";
"lifecycle": "The capability cannot renew or restore consent. Revocation clears identifiers; maintenance scrubs expired context and later removes the tombstone.";
};
"analyticsOutboxTable": {
"label": "Analytics delivery outbox";
"description": "Allowed projections of committed facts, locally unique by event name and source key. This is not a financial ledger or proof that GA reports contain an event.";
"lifecycle": "Bounded claims and retries track pending, retry, accepted, unknown, skipped or expired delivery. Terminal payloads are cleared; diagnostics expire before deduplication receipts are removed.";
};
"analyticsSourceContextTable": {
"label": "Analytics source attribution";
"description": "Immutable association between a committed source and its original eligible browser context. Later consent cannot replace the association.";
"lifecycle": "The association expires with the original context and is removed by maintenance. Revocation or expiry of that context prevents delivery.";
};
"promotionCampaignTable": {
"label": "Promotion campaigns";
"description": "Campaign lifecycle and editable draft, separate from published participation terms.";
"lifecycle": "Draft edits advance draftVersion; publication pins a revision, and state controls new participation while historical commitments retain their terms.";
};
"promotionCampaignRevisionTable": {
"label": "Published campaign revisions";
"description": "Immutable campaign terms identified by campaign and revision number.";
"lifecycle": "Publication inserts a new revision; existing enrollments, claims and rewards retain their pinned revision when later terms change.";
};
"promotionClaimTable": {
"label": "Promotion claims";
"description": "Durable admitted participation with actor, beneficiary, fixed rule and reserved budget.";
"lifecycle": "Conditional D1 admission writes the claim and reward plan in one batch; retries reuse the claim, and fulfillment failure retains the original admission.";
};
"promotionRewardTable": {
"label": "Promotion reward occurrences";
"description": "Recoverable package reward occurrences with original validity times and stable Billing source identities.";
"lifecycle": "Admission fixes each occurrence; processing records fulfillment progress and retries without moving the original start or expiry. Cancellation preserves the reward record.";
};
"promotionReferralCodeTable": {
"label": "Referral attribution codes";
"description": "User-owned referral codes tied to a personal workspace, separate from entitlement redemption codes.";
"lifecycle": "A user receives one unique code; registration accepts only a currently eligible code and freezes attribution. Revocation prevents new use.";
};
"promotionRegistrationTable": {
"label": "Trusted promotion registrations";
"description": "New-account registration, fixed optional referral attribution and first-verification offer snapshots.";
"lifecycle": "Created with the new account; first verification freezes offers, and onboarding records workspace readiness and processing progress. Existing-account login creates no registration fact.";
};
"promotionEnrollmentTable": {
"label": "Fixed promotion enrollments";
"description": "Participation binding the registered user, beneficiary and rule to a fixed campaign revision and eligibility window.";
"lifecycle": "One enrollment per user, campaign and rule preserves original terms for recovery; linking claims and recording rejection do not switch to the latest revision.";
};
"promotionCodeBatchTable": {
"label": "Entitlement redemption batches";
"description": "Generated entitlement code batches with shared campaign, rule and claim limit.";
"lifecycle": "Code generation creates the batch and its codes; disabling a batch blocks new claims while admitted claims and rewards remain recorded.";
};
"promotionCodeTable": {
"label": "Entitlement redemption codes";
"description": "Unique entitlement codes with per-code and per-user claim limits and a validity window.";
"lifecycle": "Server resolution precedes preview; real admission checks code, batch, limits and reward creation in the conditional D1 boundary. Disabling prevents new claims.";
};
"promotionDiscountResourceTable": {
"label": "Stripe discount resource operations";
"description": "Durable Coupon and Promotion Code creation or import commands with exact verified provider bindings.";
"lifecycle": "Preparation persists fixed terms and provider idempotency before writes; leases and versions fence attempts. Unknown outcomes require reconciliation, and disabling restricts new use.";
};
"promotionCheckoutAdmissionTable": {
"label": "Checkout discount admissions";
"description": "Durable checkout decision receipts with trusted context, selected discount snapshot and provider link.";
"lifecycle": "Admission fixes the decision per billing account and request, including no-discount outcomes; matching retries replay it. Provider linkage is confirmed separately and does not prove payment.";
};
"commercePaymentSnapshotTable": {
"label": "Trusted payment snapshots";
"description": "Provider-scoped payment evidence with actual discounts, amounts, refunds and completeness, separate from reward fulfillment.";
"lifecycle": "Verified payment observations are deduplicated by provider, account, mode, payment and event; normalized invoice or PaymentIntent identity prevents counting webhook retries or invoice lines as new payments.";
};
"commercePaymentHistoryTable": {
"label": "Payment history scan progress";
"description": "Buyer and provider history coverage with a fixed scan boundary, customer list and pagination progress.";
"lifecycle": "Pages persist trusted snapshots before advancing the cursor; scanId fences stale generations after restart. Only complete establishes coverage through completeThrough; review preserves uncertainty.";
};
"promotionReferralPaymentTable": {
"label": "Referral payment rebate receipts";
"description": "Fixed-enrollment rebate decisions and original reward baselines for canonical trusted payments.";
"lifecycle": "Reconciliation records waiting, eligible, ineligible or review outcomes with version checks; fulfillment and cumulative refund reversals keep the original reward identity, with pending work scheduled by recoverAt.";
};
"promotionReferralPaymentScopeTable": {
"label": "Referral rebate provider scope pins";
"description": "One provider, account and test/live mode fixed for each rebate enrollment.";
"lifecycle": "The first rebate receipt pins its scope in the same D1 batch; later receipts and updates must match the original pin instead of following changed provider configuration.";
};
"promotionReferralPaymentRecoveryTable": {
"label": "Referral rebate recovery fairness";
"description": "Latest recovery attempt per buyer, used to fairly select buyers with pending payment rebate work.";
"lifecycle": "Recovery records lastAttemptAt when selecting a buyer; later sweeps prioritize older attempts so repeated work for one buyer does not starve others. This record does not prove successful fulfillment.";
};
};
"fields": {
"accountName": "Optional account display name.";
"emailVerifiedAt": "Email verification time; NULL when no verification time is recorded.";
"passkeyName": "Optional user-assigned passkey name.";
"passkeyDeviceType": "Authenticator device type reported by WebAuthn.";
"passkeyBackedUp": "Whether the authenticator reports this passkey as backed up.";
"authAccountId": "Provider account identifier; credential accounts use the user ID.";
"authProviderId": "Login provider identifier, such as credential or google.";
"authAccessToken": "Optional provider access token; secret authentication data.";
"authRefreshToken": "Optional provider refresh token; secret authentication data.";
"authIdToken": "Optional provider identity token; secret authentication data.";
"authAccessExpires": "Provider access token expiry; NULL when not supplied.";
"authRefreshExpires": "Provider refresh token expiry; NULL when not supplied.";
"authScope": "Optional space-separated provider authorization scopes.";
"authSessionToken": "Secret token identifying the browser authentication session.";
"authExpires": "Time this authentication record expires.";
"authSessionIp": "Optional IP address associated with the authentication session.";
"authSelectedTeam": "Selected workspace ID; NULL when no workspace is selected.";
"authVerificationIdentifier": "Identifier used to locate a temporary authentication verification record.";
"authVerificationValue": "Secret temporary authentication verification value.";
"id": "Stable identifier generated by the application.";
"createdAt": "Time the record was created.";
"updatedAt": "Time of the latest persisted update.";
"updateCounter": "Incrementing row update counter; legacy rows may be NULL.";
"firstName": "Optional account first name.";
"lastName": "Optional account last name.";
"email": "Unique login email; NULL for accounts without an email address.";
"passwordHash": "Password hash; NULL when no password login is configured.";
"userRole": "Platform role governing administrator access, separate from team roles.";
"emailVerified": "Whether the email is verified; false or NULL means unverified.";
"signUpIp": "IP address observed during account registration; may be absent.";
"avatar": "Account avatar URL or relative image path; optional.";
"preferredLocale": "Explicit supported UI locale; NULL delegates language negotiation.";
"userTrial": "First trial start on any team; NULL means no trial has been recorded.";
"lastActive": "Throttled session activity hint; NULL means never observed, not a full audit log.";
"bannedAt": "Authoritative account ban time; NULL means the account is not banned.";
"userId": "User account that owns or participates in this record.";
"credentialId": "Unique WebAuthn credential identifier encoded for storage.";
"credentialPublicKey": "Encoded WebAuthn credential public key; contains no private key.";
"credentialCounter": "Last authenticator signature counter used to detect replay.";
"transports": "Optional JSON string of authenticator transport names.";
"aaguid": "Optional authenticator attestation GUID identifying the authenticator model.";
"userAgent": "Optional browser user agent associated with the authentication session.";
"banAction": "Recorded account action: ban or unban.";
"internalReason": "Required staff-only reason; never copied to the user notice.";
"externalReason": "Exact reason shown to the user; NULL when no reason or notice was supplied.";
"optionalActor": "Optional opaque administrator ID retained without a foreign key.";
"noticeQueuedAt": "Time the notice was queued; NULL means no queued notice is recorded.";
"cancelledSubscriptions": "Number of owned-team subscriptions cancelled by a ban; may be NULL on unban.";
"blockKind": "Registration match kind: email, domain or domain-suffix.";
"blockValue": "Normalized email or bare domain used by the indexed matcher.";
"blockPattern": "Original staff-entered pattern retained for display.";
"blockReason": "Optional internal reason for the registration block.";
"teamId": "Team tenant associated with this record.";
"teamName": "Display name of the workspace.";
"teamSlug": "Unique URL slug used to address the workspace.";
"personalOwner": "User owning a personal workspace; NULL denotes a shared tenant.";
"teamDescription": "Optional workspace description.";
"teamAvatar": "Optional workspace avatar URL.";
"teamSettings": "Optional serialized workspace settings text.";
"billingEmail": "Stripe customer email override; NULL falls back to the acting user's email.";
"subscriptionPlan": "Mirrored plan identifier; NULL is resolved to the free plan.";
"planExpires": "Current Stripe subscription period end; NULL when no period is known.";
"stripeCustomer": "Unique Stripe customer identifier; NULL before customer creation.";
"stripeSubscription": "Stripe subscription ID and atomic checkout slot; NULL leaves the slot free.";
"subscriptionStatus": "Mirrored Stripe subscription status; NULL means no known subscription status.";
"subscriptionInterval": "Mirrored subscription interval: month or year; NULL when absent.";
"subscriptionAddons": "JSON map of add-on IDs to quantities; NULL means no mirrored add-ons.";
"cancelAtPeriodEnd": "Stripe cancellation-at-period-end mirror: 1 scheduled, 0 otherwise.";
"teamTrial": "First time this team entered trialing; NULL means no recorded trial.";
"roleId": "System role name or custom team_role ID, selected by isSystemRole.";
"systemRole": "1 selects a built-in role; 0 selects a custom team role.";
"invitedBy": "User account that issued the invitation.";
"invitedAt": "Invitation time; NULL when no invitation time is recorded.";
"joinedAt": "Membership join time; NULL before a recorded join.";
"membershipExpires": "Optional membership expiry; NULL means no scheduled expiry.";
"membershipActive": "Stored membership activation flag; expiry is checked separately.";
"roleName": "Custom role name unique within its team.";
"roleDescription": "Optional description of a custom role.";
"permissions": "JSON array of granted team permission identifiers.";
"roleMetadata": "Optional serialized custom-role metadata.";
"roleEditable": "1 permits editing the role; 0 protects it.";
"invitationEmail": "Normalized recipient email; only one pending invitation per team and email.";
"invitationToken": "Unique secret used by the invitation acceptance link.";
"invitationExpires": "Invitation validity deadline.";
"acceptedAt": "Invitation acceptance time; NULL means not yet accepted.";
"acceptedBy": "Account that accepted the invitation; NULL before acceptance.";
"setupIntent": "Immutable Stripe SetupIntent used to reserve a trial.";
"trialPlan": "Immutable plan ID of the reserved trial request.";
"trialInterval": "Immutable month or year interval of the reserved trial.";
"trialCustomer": "Immutable Stripe customer ID of the reserved trial.";
"paymentMethod": "Immutable Stripe payment method used for trial creation.";
"trialPrice": "Immutable Stripe price ID used for trial creation.";
"trialDays": "Requested trial duration in whole days.";
"confirmedTrialSubscription": "Confirmed Stripe trial subscription; NULL until confirmed.";
"orphanSubscription": "Race-loser Stripe subscription awaiting cancellation recovery; optional.";
"trialError": "Last trial creation or recovery error marker; optional.";
"lastRecovery": "Most recent recovery attempt, used to throttle retries; optional.";
"apiAudience": "Workspace audience; NULL means account-wide. A workspace key cannot act on another workspace.";
"apiName": "User-assigned label identifying the API key.";
"keyHash": "SHA-256 hash of the secret; the secret itself is never persisted.";
"keyPrefix": "Display-only API key prefix.";
"last4": "Display-only last characters of the API key.";
"scopes": "JSON snapshot of granted scopes; live owner permissions still apply.";
"apiExpires": "Key expiry; NULL means no explicit expiry.";
"apiRevoked": "Revocation time; NULL means not revoked.";
"apiLastUsed": "Throttled usage hint, not a complete API request audit; optional.";
"apiAuditKey": "Original key ID retained without a foreign key after credential deletion.";
"apiAuditKeyCreated": "Original key creation time retained in the event snapshot.";
"apiAuditActorKind": "Actor kind: user, API key, administrator or system.";
"apiAuditActor": "Opaque actor ID retained without a foreign key; NULL for an anonymous system actor.";
"apiAuditEvent": "Credential transition: created, scopes-updated, revoked or expired.";
"apiAuditBeforeScopes": "JSON grant snapshot before the change; NULL when the key is created.";
"apiAuditAfterScopes": "JSON grant snapshot after the change; NULL when the key is revoked or expires.";
"apiAuditReason": "Optional retained reason; required for a platform administrator revoking a customer key.";
"oauthClient": "Distinct unique OAuth client ID, never inferred from a similar registration.";
"oauthOwnerUser": "Optional owning user of a portal-managed OAuth app.";
"oauthOwnerTeam": "Optional owning team of a portal-managed OAuth app.";
"oauthName": "OAuth application display name.";
"oauthLogo": "Optional client logo URI.";
"redirectUris": "JSON array of registered redirect URIs.";
"oauthAuthMethod": "Registered token endpoint client authentication method.";
"oauthSecret": "Optional client-secret hash mirror; provider KV owns authentication.";
"registrationSource": "Client registration origin: cimd, dcr or portal.";
"oauthVerified": "Staff verification time for this exact client ID; optional.";
"oauthRenewed": "Most recent registration renewal time; optional.";
"fileName": "Original uploaded media filename.";
"mimeType": "Declared media MIME type.";
"sizeBytes": "Uploaded media size in bytes.";
"bucketKey": "R2 object key containing the media bytes.";
"width": "Optional image width in pixels.";
"height": "Optional image height in pixels.";
"mediaAlt": "Optional accessible alternative text for the media.";
"uploadedBy": "User that uploaded the media.";
"entryTitle": "Stored CMS content title.";
"entryContent": "Required JSON rich-text document, including an empty document when no text is present.";
"entryFields": "JSON object of collection-specific content fields.";
"entrySlug": "Content URL slug within its collection and locale.";
"seoDescription": "Optional search-engine description.";
"entryStatus": "CMS publication state, such as draft, published or archived.";
"publishedAt": "Recorded publication time; NULL for content not yet published.";
"featuredImage": "Optional featured media reference.";
"contentCreator": "User that created the content.";
"collection": "CMS collection identifier declared by the content configuration.";
"contentLocale": "Locale of this independently stored content or tag.";
"sourceContentHashes": "JSON hashes tracking translation source changes; NULL on source and legacy rows means no stale-translation signal.";
"entryId": "Referenced CMS entry.";
"entryVersion": "Monotonic version number within one entry.";
"mediaId": "Referenced CMS media asset.";
"mediaPosition": "Ordering position of a media asset within an entry.";
"caption": "Optional media caption for this entry association.";
"tagName": "Tag display name, unique within its locale.";
"tagSlug": "Tag URL slug, unique within its locale.";
"tagDescription": "Optional tag description.";
"tagColor": "Optional tag display color.";
"tagId": "Referenced CMS tag.";
"navigationKey": "Declared navigation tree identifier.";
"navigationParent": "Parent item in the same tree; NULL means root. Enforced in application code.";
"nodeType": "Navigation node kind declared by the CMS navigation model.";
"navigationTitle": "Default display title for the navigation item.";
"titleTranslations": "Optional JSON map of localized navigation titles.";
"navigationIcon": "Optional icon identifier selected for navigation.";
"iconBody": "Optional sanitized SVG body for the selected icon.";
"iconColor": "Optional color override for the navigation icon.";
"navigationEntry": "Optional content entry targeted by this navigation item.";
"slugSegment": "Path segment contributed by this node.";
"resolvedPath": "Persisted full path resolved from the navigation tree.";
"sortOrder": "Sibling ordering value within the navigation tree.";
"fromPath": "Previous navigation path to redirect from.";
"toPath": "Current destination path of the redirect.";
"redirectStatus": "HTTP redirect status code.";
"jobType": "Declared scheduler handler type.";
"dedupeKey": "Business deduplication key unique within the job type.";
"jobPayload": "JSON payload interpreted by the selected scheduler handler.";
"runAt": "Earliest time the pending D1 job should be dispatched to Queue.";
"featureKey": "Declared runtime feature key.";
"overrideValue": "Explicit boolean override; NULL means inherit the deployment default, not off.";
"featureRevision": "Monotonic revision used to reject stale feature edits.";
"featureUpdated": "ISO timestamp of the latest override change.";
"featureActor": "Opaque administrator ID responsible for the change.";
"previousOverride": "Previous override value; NULL meant inherited deployment default.";
"featureReason": "Required operator reason recorded with the change.";
"featureChanged": "ISO timestamp of this audit change.";
"scopeKey": "Canonical serialized account target used to partition ledger records.";
"workspaceId": "Workspace owning this billing account; logically references team.id.";
"resourceKind": "Resource account kind; NULL for the workspace account.";
"resourceId": "Resource account identifier; NULL for the workspace account.";
"receiptId": "Stable idempotent ledger receipt identifier.";
"requestKey": "Idempotency key scoped to this billing account.";
"receiptCommand": "Canonical JSON command used to detect idempotency conflicts.";
"receiptResult": "Durable JSON command result replayed for the same request.";
"receiptGuard": "Commit guard for an atomic ledger command.";
"sourceRecordId": "Unique durable grant-source record identifier.";
"sourceKey": "Canonical business-source identity used to deduplicate grants.";
"sourceKind": "Business-source kind supplied by the grant caller.";
"sourceId": "Business-source identifier supplied by the grant caller.";
"sourceParameters": "Canonical JSON grant parameters fixed on first source admission.";
"grantId": "Stable ledger grant identifier.";
"effectId": "Effect identifier within the pinned package revision.";
"packageId": "Pinned catalog package identifier.";
"packageRevision": "Pinned catalog package revision.";
"grantKind": "Grant dimension kind: feature, capacity, period_quota or credit.";
"definitionId": "Wallet or entitlement definition ID for this balance dimension.";
"definitionRevision": "Pinned revision of the wallet or entitlement definition.";
"billingUnit": "Integer accounting unit declared by the definition, not a display currency conversion.";
"grantAmount": "Granted amount in the definition's integer units.";
"grantMode": "Grant composition mode: base or add.";
"startsAt": "Inclusive validity start of the grant or bucket.";
"grantExpires": "Exclusive validity end; NULL means no expiry.";
"grantRevokedAt": "Grant revocation time; NULL means not revoked.";
"optimisticVersion": "Monotonic version used for concurrent write checks.";
"periodStart": "Inclusive period boundary; NULL for a non-period balance.";
"periodEnd": "Exclusive period boundary; NULL for a non-period balance.";
"balanceId": "Stable identity of an account balance dimension and period.";
"bucketId": "Stable bucket identifier for one grant's balance contribution.";
"available": "Stored spendable quantity before effective validity and quota selection.";
"held": "Quantity reserved by open operations awaiting settlement or release.";
"consumed": "Quantity already consumed by settled operations.";
"expired": "Quantity removed from availability by expiry.";
"reversed": "Quantity reversed out of the bucket.";
"bucketRevoked": "Whether the grant bucket has been revoked.";
"operationId": "Stable reservation, settlement or release operation identifier.";
"businessOperation": "Caller-provided operation name explaining the metered business action.";
"actorKind": "Kind of trusted actor responsible for the billing command.";
"billingActor": "Trusted actor identifier recorded for billing audit.";
"correlationId": "Caller correlation identifier connecting related billing actions.";
"meterId": "Pinned meter definition used to price usage.";
"meterRevision": "Pinned revision of the usage meter.";
"upperBound": "Maximum usage reserved in meter units.";
"actualUsage": "Settled actual usage; NULL before settlement.";
"charges": "JSON balance charges calculated for the reserved upper bound.";
"settledCharges": "JSON balance charges fixed by final settlement.";
"operationState": "Operation state: reserved, started, reconciliation_required, committed or released.";
"operationEvidence": "Optional stored evidence associated with the operation.";
"allocationId": "Unique identity of an operation's allocation to a bucket.";
"allocationAmount": "Quantity reserved from this bucket for the operation.";
"allocationConsumed": "Quantity of this allocation consumed at settlement.";
"eventSequence": "Database-assigned ledger event ordering sequence.";
"eventId": "Stable ledger event identifier.";
"eventSchemaVersion": "Version of the stored billing event payload schema.";
"eventType": "Ledger event type describing the committed business transition.";
"eventOperation": "Related operation identifier; NULL for events without an operation.";
"eventGrant": "Related grant identifier; NULL when the event does not concern a grant.";
"billingReason": "Recorded business reason for the billing action.";
"eventSourceKey": "Optional source identity of the event's grant.";
"eventSourceId": "Optional business-source ID attached to the event.";
"eventPackage": "Optional pinned package ID attached to the event.";
"eventPackageRevision": "Optional pinned package revision attached to the event.";
"eventMeter": "Optional meter ID attached to the event.";
"eventMeterRevision": "Optional meter revision attached to the event.";
"eventFulfillment": "Optional fulfillment record that caused this event.";
"eventChange": "JSON description of the ledger changes committed by this event.";
"occurredAt": "Business event occurrence time, distinct from persistence time.";
"ledgerEntryId": "Stable identifier of one bucket delta entry.";
"availableDelta": "Signed change to the bucket's available quantity.";
"heldDelta": "Signed change to the bucket's held quantity.";
"consumedDelta": "Signed change to the bucket's consumed quantity.";
"expiredDelta": "Signed change to the bucket's expired quantity.";
"reversedDelta": "Signed change to the bucket's reversed quantity.";
"purchaseRequest": "Canonical JSON purchase input retained for idempotency comparison.";
"productId": "Pinned catalog product identifier.";
"productRevision": "Pinned revision of the purchased product.";
"bindingSnapshot": "JSON payment binding fixed at purchase time.";
"purchaseQuantity": "Number of product units purchased.";
"provider": "Payment provider identifier.";
"providerAccount": "Payment provider account owning the external objects.";
"providerMode": "Provider environment mode, separating test and live objects.";
"purchaseStatus": "Purchase lifecycle state recorded by commerce processing.";
"checkoutSession": "External checkout session ID; NULL before creation.";
"checkoutUrl": "External checkout URL; NULL when unavailable.";
"purchaseCustomer": "External payment customer ID; NULL until associated.";
"purchaseSubscription": "External subscription ID; NULL for non-subscription or unlinked purchases.";
"subscriptionItem": "External subscription item ID; NULL until associated.";
"purchaseCancelAt": "Known external subscription cancellation time; optional.";
"purchaseId": "Purchase associated with this payment fact.";
"providerEvent": "External provider event ID used for deduplication.";
"providerObject": "External payment or invoice object ID.";
"coverageKey": "Stable payment coverage identity used to avoid duplicate fulfillment.";
"paymentStatus": "Normalized payment fact status, independent of fulfillment completion.";
"coverageStart": "Inclusive paid coverage start; NULL when not applicable.";
"coverageEnd": "Exclusive paid coverage end; NULL when not applicable.";
"paymentAnchor": "Billing calendar anchor used for recurring effects.";
"paymentFact": "Immutable normalized provider payment fact stored as JSON.";
"paymentProcessed": "Processing completion time; NULL while pending.";
"paymentNextAttempt": "Next payment-fact processing attempt; NULL when none is scheduled.";
"effectKey": "Unique identity of one planned fulfillment effect.";
"fulfillmentSource": "Source purchase or manual grant identifier.";
"fulfillmentSourceKind": "Kind of fulfillment source, such as purchase or manual grant.";
"effectSnapshot": "Pinned grant-effect JSON used by fulfillment retries.";
"fulfillmentDue": "Scheduled time this effect becomes due.";
"fulfillmentStatus": "Raw fulfillment state; inspect with its code instead of assuming payment delivery.";
"fulfilledGrant": "Resulting ledger grant ID; NULL before a successful grant.";
"fulfillmentCode": "Stored failure or refusal code; NULL when no code was recorded.";
"fulfillmentNextAttempt": "Next scheduled fulfillment retry; NULL when not scheduled.";
"fulfillmentId": "Parent fulfillment record of this attempt.";
"attemptStarted": "Start time of this fulfillment attempt.";
"attemptEnded": "End time of this attempt; NULL while unfinished.";
"attemptOutcome": "Recorded outcome of the fulfillment attempt.";
"commerceParameters": "Canonical JSON manual-grant command retained to detect request conflicts.";
"mailboxKey": "Logical mailbox partition; current support mailbox is code-defined.";
"replyToken": "Unique opaque token used in support reply routing addresses.";
"externalAddress": "Conversation's external contact address; NULL until identified.";
"emailSubject": "Message or conversation subject; NULL when absent or content is purged.";
"emailLastActivity": "Latest message activity time used to order the conversation inbox.";
"emailDirection": "Transport direction: inbound or outbound.";
"emailPurpose": "Support conversation or transactional message purpose.";
"emailActivityType": "Transactional or support activity category; NULL for uncategorized inbound mail.";
"conversationId": "Support conversation owning the message; NULL for standalone transactional mail.";
"ingestToken": "Unique token naming one inbound raw-content upload; NULL for outbound mail.";
"ingestDedupeKey": "Hash of mailbox, normalized envelope and raw fingerprint for inbound deduplication.";
"rawFingerprint": "Fingerprint of inbound raw bytes; NULL for outbound messages.";
"envelopeFrom": "SMTP envelope sender; untrusted and nullable, cleared on content purge.";
"envelopeTo": "SMTP envelope recipient accepted by the support inbox; optional.";
"headerFrom": "Parsed From address; not proof of account ownership.";
"replyAddress": "Safely selected inbound reply address; NULL if absent or ambiguous.";
"recipientAddress": "Resolved outbound recipient snapshot; NULL for inbound or purged content.";
"maskedRecipient": "Masked recipient retained for outbound activity display; optional.";
"matchedUserId": "Uniquely matched verified account; matching grants no account authorization.";
"emailSourceKind": "Caller-defined source kind; NULL for inbound mail without an outbound command.";
"emailSourceId": "Caller-defined source ID paired with sourceKind; optional on inbound mail.";
"emailRequestKey": "Idempotency key unique within source kind and source ID.";
"rfcMessageId": "RFC Message-ID used for threading or provider submission; may be absent.";
"inReplyTo": "Optional RFC In-Reply-To message identifier.";
"emailReferences": "Ordered JSON array of RFC message IDs used for conversation threading.";
"emailRawKey": "Private R2 key of original inbound RFC email bytes; NULL after purge.";
"emailPreparedKey": "Private R2 key of immutable prepared outbound content; NULL after retirement.";
"emailBodyKey": "Private R2 key of parsed plain-text body; NULL before parsing or after purge.";
"emailBodyState": "Content lifecycle: pending, ready, parse-failed, purging or expired.";
"emailBodyGeneration": "Committed parse generation; only matching attachment generations are visible.";
"parseLeaseUntil": "Parse ownership lease deadline; NULL means no active lease.";
"parseAttempts": "Number of claimed parse attempts, including failed attempts.";
"parseFailureCode": "Latest parse failure code; NULL if no parse failure is recorded.";
"emailSubmission": "Transport submission: pending, sending, accepted, not-accepted, unknown or simulated. Acceptance is not delivery.";
"emailDelivery": "Observed delivery projection: unobserved, deferred, delivered, bounced, failed, rejected or conflicting.";
"emailProviderMessageId": "Exact provider-assigned message ID; NULL before a confirmed provider response.";
"emailFailureCode": "Latest submission failure code; NULL when none was recorded.";
"sendGeneration": "Monotonic claimed transport attempt number, also used as a retry bound.";
"activeAttemptToken": "Claim token fencing the current send attempt; NULL before claiming.";
"emailWorkKind": "Durable pending work: parse or send; NULL when no work is scheduled.";
"emailNextWorkAt": "Earliest time a pending worker may run; NULL without pending work.";
"emailDispatchAfter": "Earliest next Queue wakeup time; NULL when not paced.";
"emailDispatchCount": "Number of recorded Queue wakeups, not provider send attempts.";
"emailReceivedAt": "Trusted inbound receipt time; NULL for outbound messages.";
"emailAcceptedAt": "Time the application durably admitted the command; not provider delivery time.";
"emailContentExpiresAt": "Content retention deadline; transactional validity may shorten it.";
"emailPurgingAt": "Time content was frozen for deletion; NULL before purge starts.";
"emailComplainedAt": "Earliest observed provider complaint time; NULL if none was observed.";
"emailPurgeKeys": "Durable JSON R2 deletion manifest surviving partial cleanup failures.";
"emailRequestedAt": "Original caller-supplied ISO command time retained for request-window checks.";
"emailCommandKind": "Accepted command kind: contact, reply or transactional.";
"emailRequestMessage": "Live message link; set NULL when the message metadata is deleted.";
"originalMessageId": "Original message ID preserved in the idempotency tombstone after deletion.";
"originalConversationId": "Original conversation ID retained after message retirement; optional.";
"emailRetiredAt": "Content retirement time; NULL while request content is retained.";
"emailMessageId": "Email message that owns this child record.";
"attachmentGeneration": "Parse generation owning the attachment; must match the message's committed generation.";
"partOrdinal": "MIME part ordinal unique within a message and parse generation.";
"attachmentFilename": "Untrusted attachment filename; NULL if omitted by the sender.";
"attachmentContentType": "Parsed attachment MIME type.";
"attachmentBytes": "Stored attachment size in bytes.";
"attachmentDisposition": "MIME disposition: attachment or inline.";
"attachmentContentId": "Optional MIME Content-ID for an inline part.";
"attachmentBucketKey": "Private R2 object key containing attachment bytes.";
"emailAttemptNo": "Send attempt number unique within a message.";
"emailClaimToken": "Unique send ownership token fencing late or duplicate completions.";
"emailAttemptStarted": "Time the transport attempt was claimed.";
"emailAttemptFinished": "Transport completion time; NULL while unfinished or unresolved.";
"emailAttemptOutcome": "Attempt outcome: sending, accepted, not-accepted or unknown.";
"emailAttemptError": "Transport error code or local simulation marker; optional.";
"emailRetryAfter": "Scheduled retry deadline after a safely rejected send; NULL when no retry is scheduled.";
"emailEventAccount": "Trusted Cloudflare account ID partitioning provider event identity.";
"emailEventId": "Provider event ID unique within its account.";
"emailEventRecipient": "Normalized exact recipient used with the provider message ID for projection.";
"emailEventType": "Observed event: delivered, deferred, bounced, failed, rejected or complained.";
"emailProviderTimestamp": "Provider-reported event occurrence time, independent of arrival order.";
"emailEventTerminal": "Whether the provider event is terminal; complaints are tracked separately from delivery projection.";
"emailEventReason": "Optional normalized provider failure or rejection reason code.";
"emailEventAttempt": "Matched send attempt; NULL for events arriving before reconciliation or after deletion.";
"emailEventObserved": "Time the application first persisted this event.";
"feedbackSubmissionKey": "Client UUID deduplicating one immutable feedback submission.";
"feedbackMessage": "Original plain-text feedback, immutable after submission.";
"feedbackEmail": "Optional unverified contact email, independent of login account identity.";
"feedbackUser": "Trusted account at submission; NULL for anonymous or deleted accounts.";
"feedbackSourcePath": "Optional untrusted internal pathname hint without query or fragment.";
"feedbackSource": "Submission adapter: web_form or public_api; fixed on first acceptance.";
"feedbackLocale": "Supported locale recorded at submission for language context.";
"feedbackState": "Administrative triage state: new or handled; contact does not change it.";
"feedbackRevision": "Optimistic revision checked when changing handling state.";
"feedbackHandledAt": "Most recent handled transition time; NULL when reset to new.";
"feedbackHandledBy": "Opaque administrator ID retained without a foreign key; NULL when new.";
"feedbackContactRequest": "UUID identifying one cross-channel contact request for safe lookup and retry.";
"feedbackId": "Original feedback submission being contacted.";
"feedbackContactActor": "Opaque trusted administrator ID that initiated contact; preserved without an FK.";
"feedbackContactChannel": "Selected contact channel: email or notification.";
"feedbackRecipientEmail": "Original feedback contact email snapshot for the email channel; otherwise NULL.";
"feedbackRecipientUser": "Trusted feedback-linked account selected for notification; optional.";
"feedbackAcceptanceState": "Channel admission state: unconfirmed, accepted or rejected; not delivery or read status.";
"feedbackContactTarget": "Accepted email_message or notification ID selected by channel; NULL before confirmation.";
"feedbackContactError": "Latest contact admission error code; NULL when absent.";
"notificationNamespace": "Trusted producer namespace scoping the publication's idempotency key.";
"notificationRequestKey": "Immutable publication request identity within its source namespace.";
"notificationRequestedAt": "Original command time used for request-window and replay validation.";
"notificationRecipients": "Original JSON selector: one user, current team members or all users. Receipts freeze the actual audience.";
"notificationCategory": "Notification category: system, account or team.";
"notificationContent": "Immutable JSON plain-text locale variants, source locale and optional internal target.";
"notificationExplicitExpiry": "Caller-specified expiry; NULL means the service chose its default lifetime.";
"notificationExpiry": "Exclusive visibility deadline; expired notifications no longer appear in personal inboxes.";
"notificationPublishedAt": "Atomic publication completion time; NULL is only an uncommitted batch intermediate.";
"notificationRecipientCount": "Recipient count fixed during atomic publication, including zero when no candidates match.";
"notificationActor": "Publishing administrator; NULL for system publications or after account deletion.";
"notificationFeedback": "Optional logical link to the original feedback; no database foreign key.";
"notificationContact": "Optional logical link to the contact request; no database foreign key.";
"notificationRetention": "Earliest retention cleanup time, covering visibility and request replay windows.";
"notificationId": "Immutable publication referenced by this personal receipt.";
"notificationUser": "User owning the receipt, fixed at publication; account deletion cascades.";
"notificationReadAt": "First read time; NULL means unread. Repeated reads preserve the first value.";
"balanceKind": "Balance dimension kind: credit or period_quota.";
"reviewSubjectKind": "Reviewed object type: payment, fulfillment or operation.";
"reviewSubjectId": "Original durable object ID selected by subjectKind; a logical link without an FK.";
"reviewRequestKey": "Review idempotency key unique per administrator.";
"reviewParameters": "Canonical JSON review command fixed on first acceptance.";
"reviewDecision": "Recorded staff decision: follow_up, escalated or checked; does not resolve the original exception.";
"reviewResult": "Staff-written review result retained as audit text.";
"reviewActionKind": "Optional evidence kind: fulfillment_attempt or billing_event.";
"reviewActionId": "Optional evidence ID validated against the reviewed object and scope.";
"analyticsToken": "SHA-256 digest of the browser capability token; never the raw token.";
"analyticsClientId": "Consented GA browser client identifier; cleared on revocation or expiry.";
"analyticsSessionId": "Optional original GA session identifier; only fresh Web facts qualify for session association.";
"analyticsConsentRevision": "Consent revision captured with attribution; delivery must still match eligible consent.";
"analyticsCapturedAt": "Original context capture time; repeated synchronization does not extend it.";
"analyticsContextExpires": "Original attribution eligibility deadline; replacement or later consent cannot extend it.";
"analyticsRevoked": "Capability revocation time; NULL while not revoked. Revocation clears tag identifiers.";
"analyticsPurge": "Deadline after which maintenance may remove the retained context or deduplication receipt.";
"analyticsSourceKey": "Stable internal fact identifier used for local deduplication or source association; never sent as a GA user identifier.";
"analyticsEventName": "Native event name used together with the source key for local uniqueness.";
"analyticsEvent": "Allowlisted GA event JSON; cleared when delivery terminates or diagnostic retention ends.";
"analyticsSurface": "Original source surface used to decide eligibility and session association.";
"analyticsContext": "Logical reference to the original attribution context, which must still be eligible immediately before sending.";
"analyticsOccurred": "Original committed fact occurrence time; retries preserve this time.";
"analyticsMapping": "Version of the native event mapping; unsupported persisted mappings are not sent.";
"analyticsState": "Local delivery state. Accepted means transport acceptance; unknown preserves a potentially received outcome. Neither proves report visibility.";
"analyticsReason": "Stable local reason code without provider error text or credential-bearing request URLs.";
"analyticsAttempts": "Number of acquired send claims, bounded by the delivery policy.";
"analyticsNext": "Earliest eligible send time; NULL means no further attempt is scheduled.";
"analyticsDispatch": "Earliest next Queue wakeup time; NULL when not paced.";
"analyticsClaim": "Unique send ownership token fencing duplicate or late completions.";
"analyticsClaimUntil": "Send lease deadline. An abandoned lease has an uncertain outcome rather than definite non-delivery.";
"analyticsDiagnostic": "Diagnostic visibility and payload retention deadline, independent of the longer deduplication receipt lifetime.";
"promotionCampaignId": "Stable campaign identity shared across its published revisions.";
"promotionCampaignState": "Campaign lifecycle state controlling new participation; historical commitments retain their fixed terms.";
"promotionDraft": "Editable JSON campaign terms, separate from published immutable revisions.";
"promotionDraftVersion": "Monotonic draft version used to reject stale campaign edits.";
"promotionActiveRevision": "Published revision selected for new participation; NULL before publication.";
"promotionRevisionId": "Stable identity of one immutable published campaign revision.";
"promotionCampaignRevision": "Published revision number within the campaign, pinned by participation and rewards.";
"promotionTerms": "Immutable JSON campaign rules, eligibility, limits and reward terms fixed at publication.";
"promotionPublishedAt": "Time this immutable campaign revision was published.";
"promotionRuleKey": "Stable rule identity within the campaign; revision changes do not create a new eligibility identity.";
"promotionSourceKind": "Trusted promotion source kind identifying why this participation or reward exists.";
"promotionSourceId": "Stable business identity of the trusted promotion source, preserved during recovery.";
"promotionTargetUser": "User receiving the reward, which may differ from the actor who triggered it.";
"promotionWorkspace": "Workspace receiving the reward or owning the recorded participation or payment; logically references team.id.";
"promotionActorUser": "Trusted user whose action triggered admission, distinct from the reward beneficiary.";
"promotionClaimId": "Stable admitted claim identity retained for reward fulfillment and replay.";
"promotionPeriodKey": "Eligibility period identity computed by the rule, including its configured calendar or rolling policy.";
"promotionAdmissionKey": "Unique business eligibility key preventing duplicate claims across retries and campaign revisions.";
"promotionClaimRequest": "Claim idempotency key unique per triggering user.";
"promotionClaimParameters": "Canonical JSON claim command retained to detect conflicting reuse of an idempotency key.";
"promotionCodeId": "Stable entitlement redemption code identity; NULL on claims without a code.";
"promotionBudgetUnits": "Reward budget units reserved at admission, summed across the claim occurrences or recorded for one reward.";
"promotionRewardId": "Stable reward identity used as the original Billing source during fulfillment and reversal.";
"promotionRewardQuantity": "Number of pinned package units planned for this reward occurrence.";
"promotionStartsAt": "Original inclusive reward validity start; delayed fulfillment does not move this time.";
"promotionOccurrence": "Stable occurrence number within the claim, used with claimId to deduplicate a finite reward schedule.";
"promotionRewardStatus": "Reward processing state: pending, processing, succeeded, blocked or canceled.";
"promotionFulfillmentIds": "JSON array of Billing fulfillment identities associated with this reward.";
"promotionRewardError": "Latest reward processing error; NULL when no error is recorded.";
"promotionRewardAttempts": "Number of recorded processing attempts for this reward.";
"promotionNextAttemptAt": "Earliest scheduled time to attempt processing this reward.";
"promotionCanceledAt": "Time this reward was canceled; NULL while no cancellation is recorded.";
"promotionReferralCodeId": "Stable identity of the user-owned referral code record.";
"promotionReferralCode": "Unique referral attribution code owned by the user; not an entitlement redemption code.";
"promotionReferralRevokedAt": "Time this referral code was revoked; NULL while it has not been revoked.";
"promotionRegistrationId": "Stable trusted new-account registration fact identity.";
"promotionRegistrationMethod": "Account creation method: password, passkey or google; existing-account login does not create this fact.";
"promotionRegisteredAt": "Original trusted account registration time, fixed independently of later verification.";
"promotionRegistrationVerifiedAt": "First trusted email verification time; NULL before verification.";
"promotionPersonalWorkspace": "Personal workspace prepared for the new user; NULL until it is available.";
"promotionReferrerUser": "Referring user fixed by trusted registration attribution; NULL without an accepted referral.";
"promotionReferrerWorkspace": "Referrer personal workspace fixed at registration; NULL without accepted attribution.";
"promotionRegistrationCode": "Accepted referral code snapshot fixed at registration; NULL does not prevent default onboarding eligibility.";
"promotionRegistrationOffers": "JSON offer and campaign revision terms frozen at first verification; NULL before capture, and an empty array means no offers were captured.";
"promotionRegistrationProcessedAt": "Time registration offer processing completed; NULL while pending recovery.";
"promotionLastAttemptAt": "Latest recorded processing or recovery attempt time; optional where the schema allows NULL.";
"promotionEnrollmentId": "Stable participation identity binding a user and rule to fixed campaign terms.";
"promotionEnrollmentStartsAt": "Original participation anchor retained for claim recovery and payment eligibility.";
"promotionPaymentsUntil": "Exclusive payment eligibility deadline fixed by the enrolled terms; NULL for participation without a payment window.";
"promotionEnrollmentClaim": "Linked admitted claim; NULL before admission or when payment participation produces claims per payment.";
"promotionEnrollmentRejection": "Recorded participation rejection code; NULL when no rejection is recorded.";
"promotionBatchId": "Stable entitlement redemption code batch identity.";
"promotionBatchLabel": "Operator-provided label identifying this redemption code batch.";
"promotionIssuanceActor": "Trusted user ID that issued the batch; NULL for legacy batches without a recorded command identity.";
"promotionIssuanceRequest": "Original case-sensitive issuance request key, unique together with the issuing user; NULL for legacy batches.";
"promotionBatchCount": "Number of entitlement redemption codes generated in this batch.";
"promotionMaximumClaims": "Maximum admitted claims allowed for this redemption code or batch.";
"promotionMaximumUserClaims": "Maximum admitted claims allowed per user for this entitlement redemption code.";
"promotionDisabledAt": "Time this redemption code or batch was disabled for new claims; NULL while not disabled.";
"promotionRedemptionCode": "Unique entitlement redemption code resolved server-side before atomic claim admission.";
"promotionCodeStartsAt": "Inclusive beginning of the entitlement redemption code validity window.";
"promotionCodeEndsAt": "Exclusive end of the entitlement redemption code validity window.";
"promotionDiscountOperationId": "Stable local identity of the durable Coupon or Promotion Code resource operation.";
"promotionDiscountRequest": "Discount preparation idempotency key unique within the provider account and mode.";
"promotionDiscountRevision": "Caller-fixed campaign or rule revision identity attached to this discount resource.";
"promotionDiscountKind": "Stripe resource kind: coupon for the recipe or promotion_code for a restricted input code.";
"promotionDiscountSpecification": "Immutable JSON creation or import command with exact terms and fixed provider references.";
"promotionProviderIdempotencyKey": "Persisted provider write idempotency identity reused during recovery; it is never rotated for an uncertain outcome.";
"promotionDiscountProviderObject": "Verified external Coupon or Promotion Code identity; NULL until linked.";
"promotionCouponResource": "Local Coupon resource operation referenced by a Promotion Code; NULL for a Coupon resource.";
"promotionDiscountDesiredState": "Operator-requested availability: enabled or disabled, independent of the observed provider status.";
"promotionDiscountStatus": "Resource state: prepared, writing, unknown, ready, disabled or needs_attention; unknown does not prove provider failure.";
"promotionProviderSnapshot": "Latest verified JSON provider identity, scope and exact terms; NULL before verification.";
"promotionDiscountError": "Stable discount resource failure code; NULL when no failure is recorded.";
"promotionLeaseToken": "Ownership token fencing concurrent or late discount resource writes; NULL without a claimed lease.";
"promotionLeaseUntil": "Discount resource ownership lease deadline; NULL without a lease.";
"promotionFirstAttemptAt": "Original provider write attempt time retained to bound safe idempotent recovery; NULL before the first attempt.";
"promotionDiscountVerifiedAt": "Time provider identity and exact discount terms were last verified; NULL before verification.";
"promotionCheckoutAdmissionId": "Stable local checkout admission receipt identity, independent of whether the provider created an object.";
"promotionCheckoutContext": "Trusted JSON buyer, target, price and selection context fixed at admission; NULL when not retained.";
"purchaseDiscountSnapshot": "JSON checkout discount terms pinned at admission, including expected base amounts and provider references; NULL means no selected discount. Actual tax and cash come from payment facts.";
"promotionCheckoutProviderObject": "Linked provider Checkout Session or subscription identity; NULL before a confirmed link.";
"commercePaymentIdentity": "Canonical payment identity scoped by provider account and mode, based on an invoice or PaymentIntent rather than a webhook or invoice line.";
"commerceBuyerId": "Trusted purchasing user identity; nullable snapshots retain unknown buyers without guessing attribution.";
"commerceEventCreatedAt": "Original provider event time normalized to UTC milliseconds.";
"commerceObservedAt": "Time the application observed this trusted payment snapshot, independent of event creation order.";
"commercePaymentSnapshot": "Trusted JSON payment evidence including actual discounts, cash, refunds and completeness; unknown monetary values remain NULL.";
"commerceCustomerIds": "JSON array of trusted provider customer identities fixed for this buyer history scan.";
"commerceCustomerIndex": "Zero-based index of the provider customer currently scanned within customerIds.";
"commerceHistoryStage": "History scan stage: invoices, sessions, complete or review; only a completed scan proves coverage.";
"commerceHistoryCursor": "Provider pagination cursor within the current customer and scan stage; NULL at a page sequence boundary.";
"commerceHistoryStartedAt": "Fixed provider creation-time cutoff for this history scan; later pages retain the same boundary.";
"commerceCompleteThrough": "Time through which the completed provider scan proves payment history coverage; NULL while incomplete or under review.";
"commerceHistoryReviewReason": "Stable reason history coverage needs review; NULL when no review reason is recorded.";
"promotionRebateIdentity": "Unique rebate identity binding a fixed enrollment to one canonical payment, preserved through refunds and retries.";
"promotionRebateReceipt": "JSON rebate decision with original award, fixed enrollment terms, cumulative reversal progress and linked reward identity.";
"promotionRecoverAt": "Earliest time to resume waiting or unfinished rebate work; NULL when no recovery is scheduled.";
"promotionRebateProviderScope": "JSON provider, account and test/live mode fixed on the first rebate receipt for this enrollment.";
"commerceScanId": "Unique history scan generation identity fencing stale pages after a restart.";
};
"formats": {
"boolean": "Boolean stored as integer 0 or 1";
"bytes": "Bytes";
"pixels": "Pixels";
"days": "Whole days";
"iso": "ISO 8601 timestamp text with timezone";
"json": "JSON encoded as SQLite text";
"unixSeconds": "UTC Unix timestamp in seconds";
"unixMilliseconds": "UTC Unix timestamp in milliseconds";
};
"logicalReference": "Logical reference to {target} (no database foreign key)";
};
"DatabaseExplorer": {
"planNodes": "Plan nodes";
"durationMs": "{value} ms";
"workspacePanels": "Workspace panels";
"previousSelection": "Previous selection";
"showInGraph": "Show in graph";
"editParameters": "Edit parameters";
"compactRowsRead": "Rows read";
"observedSubtotalLabel": "Observed subtotal";
"copyRunId": "Copy full run ID";
"copiedRunId": "Run ID copied";
"outputField": "Query output";
"roles": {
"team": "Team";
"membership": "Membership";
"member": "Member";
"inviter": "Inviter";
"pending-job": "Pending job";
"service-source": "Service source";
};
"databaseContext": "Database context";
"closePanel": "Close panel";
"queryContext": "Query info";
"legend": "Legend";
"queryRelated": "Query related";
"contextEntity": "Added context";
"workspace": "Relationship explorer";
"entities": "Entities";
"details": "Details";
"results": "Records";
"scenario": "Scenario";
"parameters": "Query parameters";
"previousRun": "Previous execution";
"previousRunHint": "Displayed results use the previous parameter snapshot.";
"run": "Run query";
"runWithPlan": "Run and analyze";
"running": "Running query…";
"stopWaiting": "Stop waiting";
"pendingHint": "Parameters remain editable. The pending run uses the submitted snapshot.";
"waitingStopped": "Stopped waiting; database work may still finish.";
"queryFailed": "This query attempt failed.";
"previousSuccessfulRun": "Previous successful execution: {id}. Its records are separate from the failed attempt above.";
"noScenarios": "No scenarios available";
"searchEntities": "Search entities";
"queryOnly": "Query entities";
"oneHop": "Expand one hop";
"scopeHint": "Scope changes show structure and do not read records.";
"toggleEntity": "Show entity {entity}";
"resultTable": "Loaded result records";
"filterLoaded": "Filter loaded records";
"localFilterHint": "Filters only the loaded result.";
"notRun": "Run a scenario to inspect records.";
"executionSummary": "Current execution measurements";
"statements": "Observed statements";
"rowsRead": "D1 rows read";
"rowsWritten": "D1 rows written";
"sqlTime": "SQL time";
"scenarioTime": "Scenario time";
"sqlRows": "SQL rows returned";
"unavailable": "Unavailable";
"observedSubtotal": "Observed SQL subtotal; unobserved work is not counted as zero.";
"diagnostics": "Analysis";
"statement": "Statement";
"purpose": "Purpose";
"interval": "Worker interval (ms)";
"bindingTime": "Binding time";
"diagnosticOverhead": "Diagnostics: {rows} rows read · {ms} ms";
"statementScopeHint": "Counts belong to SQL statements, including joins. Operator and field costs are not measured. D1 counters cover the last engine attempt.";
"coverageReasons": "Observation limits";
"selectDetail": "Select an entity, field, relationship, record or plan step.";
"field": "Field";
"rawValue": "Raw value";
"formattedValue": "Formatted value";
"notSelected": "Not selected in this record";
"participatesIn": "Participates in {id}";
"noFieldCost": "Field costs are unavailable; inspect the source statement for measured work.";
"conditional": "Conditional";
"identityUnknown": "Entity identity unavailable";
"loadedRows": "Linked to {count, number} loaded rows";
"relationship": "Relationship";
"perSource": "Targets per source (min..max)";
"perTarget": "Sources per target (min..max)";
"evidence": "Evidence";
"logicalRelationship": "Query or result relationship; no schema constraint is claimed.";
"index": "Index in plan";
"covering": "Covering index";
"mapping": "Alias mapping";
"collectedAt": "Plan collected at";
"planEvidenceHint": "A separately collected plan shows access paths, not actual operator timings or row counts.";
"sourceEntity": "Source entity";
"source": "Code source";
"sqlTimeSource": "SQL time source";
"attempts": "Engine attempts";
"counterScope": "Counter scope";
"occurrences": "Query occurrences";
"sql": "Executed SQL";
"bindings": "Bound values";
"canvas": "Relationship canvas";
"graphMode": "Graph mode";
"autoLayout": "Auto layout";
"expandLoaded": "Expand {count, number} loaded nodes";
"primaryKey": "Primary key";
"foreignKey": "Reference";
"cardinalityLegend": "min..max · N = many · ? = unknown";
"queryGraphHint": "Aliases show query roles, not physical execution order.";
"graphCoverage": "{coverage} · {shown, number} shown · {hidden, number} collapsed";
"graphBudget": "View budget: {nodes, number} nodes / {edges, number} edges";
"planNotCollected": "This execution has no collected plan.";
"noPlan": "No plan nodes are available. Review statement analysis for collection status.";
"noGraphData": "No loaded records for this graph.";
"noEntities": "No entities in this scope";
"rerunWithPlan": "Run again and collect a plan";
"nodeA11y": "Press Enter to inspect this node; arrow keys move an unpinned node.";
"edgeA11y": "Press Enter to inspect this relationship.";
"zoomIn": "Zoom in";
"zoomOut": "Zoom out";
"fitView": "Fit graph";
"toggleInteraction": "Toggle graph interaction";
"pin": "Pin node";
"unpin": "Unpin node";
"expandNode": "Expand node fields";
"collapseNode": "Collapse node fields";
"inspectField": "Inspect field {field}";
"moreFields": "{count, number} more fields in details";
"modes": {
"structure": "Structure";
"query": "Query";
"data": "Records";
"plan": "Execution plan";
};
"coverage": {
"complete": "Complete coverage";
"partial": "Partial coverage";
"unavailable": "Coverage unavailable";
};
"runStatus": {
"completed": "Completed";
"failed": "Failed attempt";
};
"purposeValue": {
"scenario": "Scenario query";
"diagnostic": "Diagnostic query";
};
"planCoverage": {
"not_requested": "Plan not collected";
"complete": "Plan collected";
"partial": "Partial plan coverage";
"unavailable": "Plan unavailable";
};
"planState": {
"complete": "Plan complete";
"partial": "Plan partially parsed";
"failed": "Plan collection failed";
"unavailable": "Plan unavailable";
};
"nodeKind": {
"entity": "Entity";
"computed": "Computed output";
"result": "Result record";
"occurrence": "Query role";
"plan": "Plan step";
};
"keyKind": {
"primary": "Primary key";
"unique": "Unique key";
};
"evidenceValue": {
"foreign-key": "Declared foreign key";
"orm": "ORM relationship";
"dictionary": "Data dictionary";
};
"mappingValue": {
"matched": "Matched alias";
"ambiguous": "Ambiguous alias";
"unmapped": "Unmapped alias";
};
"counterScopeValue": {
"last_engine_attempt": "Last engine attempt only";
"unavailable": "Unavailable";
};
"queryConditions": "Query conditions";
"queryOrdering": "Query ordering";
};
"DatabaseScenarios": {
"team-members": {
"title": "Team memberships and users";
"description": "Inspect team membership records, member users and optional inviters in one read.";
"whenToUse": "Use to understand team membership and distinguish member and inviter roles.";
"resultDescription": "Each row is a membership, including inactive records, ordered by membership ID. Member users are required; inviters may be null. At most {maxRows, number} rows are returned.";
"emptyDescription": "No memberships match this team.";
};
"scheduled-jobs": {
"title": "Pending scheduled jobs";
"description": "Inspect D1 jobs awaiting delivery to the scheduler queue.";
"whenToUse": "Use when a scheduled action appears delayed or has not reached the queue.";
"resultDescription": "Each row is a pending D1 job, ordered by runAt. Delivery deletes the row; this is neither queue contents nor execution history. Payloads are omitted.";
"emptyDescription": "No pending D1 jobs match these filters; delivered jobs and execution outcomes are not included.";
};
"billing-balances": {
"title": "Workspace effective balances";
"description": "Read authoritative effective balances for the workspace account.";
"whenToUse": "Use to inspect available credit, held funds and consumption without running recovery.";
"resultDescription": "Each row is one workspace balance dimension. The ledger applies validity, expiry, revocation, holds and quota caps. Resource accounts are separate. At most {maxRows, number} dimensions are returned.";
"emptyDescription": "No balance dimensions exist for this workspace account; separate resource accounts are not included.";
};
"billing-fulfillments": {
"title": "Fulfillment diagnostics";
"description": "Read original fulfillment states and failure codes without retrying grants.";
"whenToUse": "Use when a paid purchase or manual grant has not delivered its expected effect.";
"resultDescription": "Each row is an original fulfillment across this workspace and its resources. Time filters use createdAt in UTC milliseconds. code is the recorded failure code; reason is the original grant reason.";
"emptyDescription": "No fulfillments match this workspace, status and creation-time range.";
};
"feature-changes": {
"title": "Feature override changes";
"description": "Inspect recent operator changes to declared runtime feature overrides.";
"whenToUse": "Use to identify who changed an override and why, including returns to deployment defaults.";
"resultDescription": "Reads at most the {historyLimit, number} newest changes globally, then applies the optional key filter. A null value means inherit the deployment default; it does not mean disabled. At the window limit, older changes may exist.";
"emptyDescription": "No matching changes exist in the latest {historyLimit, number} global records; older matching changes may exist.";
};
"parameters": {
"teamId": {
"label": "Team ID";
"description": "Required exact team identifier.";
};
"workspaceId": {
"label": "Workspace ID";
"description": "Required exact workspace identifier. Balances cover only its workspace account; fulfillments include its resources.";
};
"type": {
"label": "Job type";
"description": "Optional declared scheduler job type. Blank includes all types.";
};
"from": {
"label": "From (inclusive)";
"description": "ISO timestamp with timezone. Filters runAt for jobs, createdAt for fulfillments.";
};
"until": {
"label": "Until (exclusive)";
"description": "ISO timestamp with timezone, later than from. Uses an exclusive upper bound.";
};
"limit": {
"label": "Row limit";
"description": "Integer from 1 to {maxRows, number}; default {defaultRows, number}. A further matching row marks truncation.";
};
"status": {
"label": "Fulfillment status";
"description": "Optional original fulfillment status; blank includes every status.";
};
"key": {
"label": "Feature key";
"description": "Optional declared feature key, filtered within the latest {historyLimit, number} global changes.";
};
"userId": {
"label": "User ID";
"description": "Required exact owner of the personal receipts.";
};
"unreadOnly": {
"label": "Unread only";
"description": "True restricts the query to receipts with no read time.";
};
"beforeAt": {
"label": "Before publication time";
"description": "Optional ISO cursor timestamp. Supply together with the publication ID.";
};
"beforeId": {
"label": "Before publication ID";
"description": "Optional publication ID paired with the cursor timestamp.";
};
};
"columns": {
"inviterEmail": {
"label": "Inviter email";
"description": "Email of the optional inviter; null when absent.";
};
"inviterUserId": {
"label": "Inviter user ID";
"description": "Primary key of the optional inviter user; null when absent.";
};
"memberEmail": {
"label": "Member email";
"description": "Email of the user in the member role.";
};
"memberUserId": {
"label": "Member user ID";
"description": "Primary key of the member user role.";
};
"roleId": {
"label": "Role ID";
"description": "Nullable team role reference.";
};
"isActive": {
"label": "Active membership";
"description": "Whether this membership is active; inactive records are included.";
};
"membershipInvitedBy": {
"label": "Inviter reference";
"description": "Nullable inviter user reference stored on the membership.";
};
"membershipUserId": {
"label": "Membership user ID";
"description": "Member user reference stored on the membership.";
};
"membershipTeamId": {
"label": "Membership team ID";
"description": "Team reference stored on the membership.";
};
"membershipId": {
"label": "Membership ID";
"description": "Primary key of the membership record.";
};
"teamName": {
"label": "Team name";
"description": "Name of the joined team.";
};
"teamId": {
"label": "Team ID";
"description": "Primary key of the joined team.";
};
"id": {
"label": "Record ID";
"description": "Original record identifier.";
};
"type": {
"label": "Job type";
"description": "Declared scheduler job type.";
};
"dedupeKey": {
"label": "Deduplication key";
"description": "Deduplication identity within this job type.";
};
"runAt": {
"label": "Run at";
"description": "UTC ISO; scheduled_job stores Unix seconds.";
};
"createdAt": {
"label": "Created at";
"description": "UTC ISO; scheduled_job stores Unix seconds.";
};
"updatedAt": {
"label": "Updated at";
"description": "UTC ISO; scheduled_job stores Unix seconds.";
};
"kind": {
"label": "Balance kind";
"description": "Credit or period quota balance dimension.";
};
"definitionId": {
"label": "Definition ID";
"description": "Original wallet or entitlement definition identifier.";
};
"revision": {
"label": "Revision";
"description": "Balance definition revision, or feature override change revision.";
};
"unit": {
"label": "Unit";
"description": "Integer accounting unit from the definition.";
};
"available": {
"label": "Available";
"description": "Spendable amount after validity and quota caps.";
};
"held": {
"label": "Held";
"description": "Durable reserved amount awaiting settlement.";
};
"consumed": {
"label": "Consumed";
"description": "Committed consumption in this balance dimension.";
};
"periodStart": {
"label": "Period start";
"description": "UTC ISO from milliseconds; null for a non-period balance.";
};
"periodEnd": {
"label": "Period end";
"description": "Exclusive period end as UTC ISO; null without a period.";
};
"nextExpiry": {
"label": "Next expiry";
"description": "Next spendable credit expiry as UTC ISO; null if absent.";
};
"workspaceId": {
"label": "Workspace ID";
"description": "Workspace that owns the original fulfillment.";
};
"resourceKind": {
"label": "Resource kind";
"description": "Resource account kind; null for the workspace account.";
};
"resourceId": {
"label": "Resource ID";
"description": "Resource account identifier; null for the workspace account.";
};
"sourceId": {
"label": "Source ID";
"description": "Original purchase or administrator grant source.";
};
"status": {
"label": "Status";
"description": "Original fulfillment state; reading does not advance it.";
};
"code": {
"label": "Failure code";
"description": "Recorded fulfillment failure code; null when no code is recorded.";
};
"packageId": {
"label": "Package ID";
"description": "Original package definition identifier.";
};
"packageRevision": {
"label": "Package revision";
"description": "Original retained package definition revision.";
};
"effectId": {
"label": "Effect ID";
"description": "Original effect identifier within the package.";
};
"startsAt": {
"label": "Starts at";
"description": "Effect validity start as UTC ISO, converted from milliseconds.";
};
"expiresAt": {
"label": "Expires at";
"description": "Effect validity end as UTC ISO; null means no fixed end.";
};
"grantId": {
"label": "Grant ID";
"description": "Issued grant identifier; null when no grant was issued.";
};
"reason": {
"label": "Reason";
"description": "Original grant reason or staff-authored override change reason; not a failure code.";
};
"key": {
"label": "Feature key";
"description": "Declared runtime feature identifier.";
};
"previousValue": {
"label": "Previous override";
"description": "Previous boolean override; null means inherit deployment default.";
};
"value": {
"label": "New override";
"description": "New boolean override; null means inherit deployment default.";
};
"actorId": {
"label": "Actor ID";
"description": "Recorded administrator identity, retained after account deletion.";
};
"changedAt": {
"label": "Changed at";
"description": "UTC ISO timestamp stored as text.";
};
"notificationId": {
"label": "Notification ID";
"description": "Identity of the immutable published notification.";
};
"category": {
"label": "Category";
"description": "Original notification category.";
};
"recipientCount": {
"label": "Recipient count";
"description": "Number of recipients fixed by the original atomic publication.";
};
"readAt": {
"label": "Read time";
"description": "First read instant; null means unread.";
};
"receiptNotificationId": {
"label": "Receipt notification";
"description": "Publication key of the personal receipt.";
};
"receiptUserId": {
"label": "Receipt owner";
"description": "User key of the personal receipt.";
};
"publishedAt": {
"label": "Publication time";
"description": "UTC publication time of the completed notification.";
};
};
"errors": {
"forbidden": "An administrator browser session is required.";
"origin": "Cross-origin database requests are forbidden.";
"contentType": "Expected application/json.";
"tooLarge": "Scenario request is too large.";
"invalid": "Invalid scenario or parameters. Check required values, ISO dates and limits.";
"failed": "The scenario could not be read. Try again.";
};
"notification-inbox": {
"title": "Notification inbox";
"description": "Inspect one user’s visible notification receipts using the personal inbox query.";
"whenToUse": "Use to diagnose notification visibility, unread state and cursor boundaries.";
"resultDescription": "Each row is a published, unexpired notification and its user-owned receipt. Results use descending publication time and ID. Content is omitted. At most {maxRows, number} rows are returned.";
"emptyDescription": "No visible notifications match this user, unread filter and cursor boundary.";
};
};
"Database": {
"explore": "Relationship explorer";
"title": "Database";
"description": "Understand D1 data, run read-only diagnostic queries, or open the database workbench.";
"noticeTitle": "Direct database access";
"notice": "Changes take effect immediately and bypass business workflows and cache invalidation. Use project migrations for schema changes. The embedded Prisma Studio controls are currently in English.";
"views": "Database tools";
"studio": "Workbench";
"dictionary": "Data dictionary";
"scenarios": "Scenario queries";
"dictionaryDescription": "Find a table or field and inspect its meaning, storage format, relationships and lifecycle.";
"search": "Search tables, fields and descriptions";
"tableCount": "{count, number} of {total, number} tables";
"noTables": "No matching tables";
"noTablesDescription": "Try a different table name, field name or description.";
"lifecycle": "Lifecycle";
"source": "Code source";
"columnsFor": "Fields in {table}";
"column": "Field";
"meaning": "Meaning";
"storage": "Storage and format";
"constraints": "Constraints and relationships";
"nullable": "NULL allowed";
"notNullable": "NULL not allowed";
"primaryKey": "Primary key";
"references": "References";
"scenariosDescription": "Choose a diagnostic scenario, review its scope and run a read-only query.";
"chooseScenario": "Diagnostic scenario";
"noScenarios": "No diagnostic scenarios are available.";
"whenToUse": "When to use";
"rowMeaning": "What each row means";
"parameters": "Query parameters";
"noParameters": "This scenario has no parameters.";
"requiredParameter": "required";
"optionalParameter": "optional";
"allValues": "All values";
"localTime": "Dates use your browser’s local time.";
"run": "Run read-only query";
"running": "Running query…";
"invalidParameters": "Review the query parameters and try again.";
"queryFailed": "The query could not be completed. Try again.";
"queryError": "Query failed";
"results": "Last query result";
"rowCount": "{count, plural, one {# row returned} other {# rows returned}}";
"executedAt": "Executed at";
"truncated": "Result or inspection window limit reached";
"truncatedDescription": "This result may be incomplete. Review the scenario’s scope and limits before interpreting it.";
"emptyResults": "No matching records";
"resultTable": "Query result rows";
"executionSource": "Execution source";
"executedParameters": "Parameters used for this result";
"executedSql": "Executed SQL";
"bindings": "Bound values";
"trueValue": "True";
"falseValue": "False";
};
"Editor": {
"heading": "Heading";
"headingLevel": "Heading {level, number}";
"formatHeading": "Format text as heading";
"list": "List";
"listOptions": "List options";
"bulletList": "Bullet List";
"orderedList": "Ordered List";
"taskList": "Task List";
"bold": "Bold";
"italic": "Italic";
"underline": "Underline";
"strike": "Strike";
"code": "Code";
"superscript": "Superscript";
"subscript": "Subscript";
"blockquote": "Blockquote";
"codeBlock": "Code Block";
"horizontalRule": "Horizontal Rule";
"insertHorizontalRule": "Insert Horizontal Rule";
"alert": "Alert";
"insertAlert": "Insert Alert";
"alertVariant": "Alert variant";
"selectVariant": "Select variant";
"variantDefault": "Default";
"variantInfo": "Info";
"variantSuccess": "Success";
"variantWarning": "Warning";
"variantDestructive": "Destructive";
"alertTitle": "Alert title";
"alertBody": "Alert body";
"defaultAlertTitle": "Docs Note";
"defaultAlertBody": "Use this block to call out important information directly in the article.";
"plainText": "Plain Text";
"selectLanguage": "Select language";
"addImage": "Add image";
"add": "Add";
"insertTable": "Insert Table";
"alignLeft": "Align left";
"alignCenter": "Align center";
"alignRight": "Align right";
"alignJustify": "Align justify";
"undo": "Undo";
"redo": "Redo";
"link": "Link";
"pasteLink": "Paste a link...";
"applyLink": "Apply link";
"openLink": "Open in new window";
"removeLink": "Remove link";
"highlight": "Highlight";
"highlightText": "Highlight text";
"highlightColors": "Highlight colors";
"highlightColor": "{color} highlight color";
"toggleHighlight": "Toggle highlight ({color})";
"removeHighlight": "Remove highlight";
"colorDefault": "Default background";
"colorGray": "Gray background";
"colorBrown": "Brown background";
"colorOrange": "Orange background";
"colorYellow": "Yellow background";
"colorGreen": "Green background";
"colorBlue": "Blue background";
"colorPurple": "Purple background";
"colorPink": "Pink background";
"colorRed": "Red background";
"copyMarkdown": "Copy as Markdown";
"contentArea": "Main content area, start typing to enter text.";
"back": "Back";
"columns": "Columns";
"rows": "Rows";
"tableOptions": "Table options";
"selectTableCell": "Select a table cell first";
"insertColumnBefore": "Insert column before";
"insertColumnAfter": "Insert column after";
"deleteColumn": "Delete column";
"insertRowAbove": "Insert row above";
"insertRowBelow": "Insert row below";
"deleteRow": "Delete row";
"deleteTable": "Delete table";
"clickToUpload": "Click to upload";
"dropToUpload": "<em>Click to upload</em> or drag and drop";
"uploadLimits": "Maximum {count, plural, one {# file} other {# files}}, {size, number}MB each.";
"uploadNew": "Upload New";
"chooseLibrary": "Choose from Library";
"uploadingFiles": "Uploading {count, number} files";
"clearAll": "Clear All";
"removeFile": "Remove file";
"bytes": "{count, number} Bytes";
"selectedImage": "Selected image";
"mediaLibrary": "Choose from Media Library";
"searchMedia": "Search by filename or alt text...";
"noMatchingMedia": "No media found matching your search";
"noMedia": "No media files available";
"previous": "Previous";
"next": "Next";
"page": "Page {page, number}";
"cancel": "Cancel";
"errorMark": "Could not change the text format";
"errorHeading": "Could not change the heading";
"errorList": "Could not change the list";
"errorBlockquote": "Could not change the blockquote";
"errorCodeBlock": "Could not change the code block";
"errorHorizontalRule": "Could not insert the horizontal rule";
"errorAlert": "Could not insert the alert block";
"errorTable": "Could not insert the table";
"errorImageBlock": "Could not insert the image block";
"errorTextAlign": "Could not change the text alignment";
"errorUndo": "Could not undo the change";
"errorRedo": "Could not redo the change";
"errorRemoveHighlight": "Could not remove the highlight";
"errorHighlight": "Could not change the highlight";
"errorLink": "Could not set the link";
"errorRemoveLink": "Could not remove the link";
"errorInvalidLink": "The link URL is invalid";
"errorAddColumn": "Could not add the column";
"errorDeleteColumn": "Could not delete the column";
"errorAddRow": "Could not add the row";
"errorDeleteRow": "Could not delete the row";
"errorDeleteTable": "Could not delete the table";
"errorAlertVariant": "Could not change the alert style";
"errorAlertUpdate": "Could not update the alert";
"errorCodeLanguage": "Could not change the code language";
"errorCopyMarkdown": "Could not copy Markdown";
"errorContent": "Could not load the editor content";
"errorImage": "Could not insert the image";
"errorUpload": "Image upload failed";
"errorLoadMedia": "Failed to load media";
"errorFileSize": "File size exceeds maximum allowed ({size, number}MB)";
"errorFileLimit": "Maximum {count, plural, one {# file} other {# files}} allowed";
"errorNoFiles": "No files to upload";
"errorNoFileSelected": "No file selected";
"errorPasteMarkdown": "Could not paste Markdown";
"toolbar": "toolbar";
"errorFileType": "Choose an image file.";
"retryUpload": "Retry failed uploads";
"insertUploaded": "Insert uploaded images";
"retryLoadMedia": "Retry loading media";
};
"FeedbackInbox": {
"filters": "Feedback filters";
"applyFilters": "Apply filters";
"detail": "Feedback details";
"title": "Feedback";
"description": "Read original submissions and explicitly mark them handled or reopen them.";
"all": "All";
"new": "New";
"handled": "Handled";
"web_form": "Web form";
"public_api": "Public API";
"state": "Status";
"source": "Source";
"createdAt": "Submitted";
"message": "Feedback";
"submitter": "Account at submission";
"anonymous": "Anonymous / account removed";
"contactEmail": "Contact email (unverified)";
"noEmail": "Not provided";
"sourcePath": "Reported path";
"locale": "Language";
"handledBy": "Handled by";
"handledAt": "Handled at";
"markHandled": "Mark handled";
"reopen": "Reopen";
"saved": "Handling updated";
"empty": "No feedback found.";
"previous": "Previous";
"next": "Next";
"page": "Page {page, number} · {count, number} submissions";
"back": "Back to feedback";
"open": "Open submission";
"errorNotFound": "This feedback no longer exists.";
"errorConflict": "Another administrator changed this feedback. Refresh and review it before trying again.";
"contactTitle": "Contact the submitter";
"contactDescription": "Choose one channel. Contacting does not change feedback handling. The content is stored by the chosen channel.";
"emailChannel": "Email";
"notificationChannel": "In-app notification";
"subject": "Subject / title";
"contactText": "Message";
"contactSend": "Contact submitter";
"contactRecover": "Query original result";
"contactNew": "Start a new contact";
"contactNewWarning": "An earlier contact may already have been accepted. Start another only if you intend to contact this person again.";
"feedback_email_missing": "No email was provided with this feedback.";
"feedback_user_missing": "No original account is available for this feedback.";
"contactNotFound": "This contact record does not exist.";
"contactConflict": "This contact key belongs to another feedback, channel or administrator.";
"contactAccepted": "Accepted by the selected channel. This is not proof of delivery or reading.";
"contactUnconfirmed": "Acceptance is unconfirmed. Keep this key and query the original result.";
"contactRejected": "The selected channel refused this attempt.";
"contactReplayed": "Recovered the original acceptance. The content in this attempt was not submitted or compared.";
"contactHistory": "Contact records";
"contactEmpty": "No contact has been attempted.";
"contactTarget": "Open original channel record";
"contactRetired": "The original email content has expired. The original acceptance is preserved.";
"contactTargetMissing": "The target is no longer available. The saved acceptance remains; no new message was published.";
"contactTargetUnavailable": "The channel result is temporarily unreadable.";
"contactExpired": "This original request has expired. It may have been accepted before; do not retry with a fresh time.";
"contactNoChannels": "No contact target is available. You can still handle this feedback.";
"contactOutcome": "Channel status";
"contactRead": "Check channel result";
};
"Feedback": {
"blockedPatternExists": "This pattern is already blocked: {pattern}";
"blockedEntryCreateFailed": "The blocklist entry could not be created.";
"blockedEntryNotFound": "No blocklist entry exists with that id.";
"userNotFound": "User not found";
"cannotBanAdmin": "This account is an admin. Change its role to `user` before banning it.";
"invalidInternalScopes": "Not an internal scope: {scopes}";
"mediaStorageNotConfigured": "R2 bucket not configured";
"mediaInUse": "Cannot delete media: it is used in {count, plural, one {# entry} other {# entries}}";
};
"IconErrors": {
"serviceUnreachable": "The icon service could not be reached.";
"serviceError": "The icon service returned an error.";
"iconsUnavailable": "We cannot use these icons: {icons}.";
"markupTooLong": "Icon markup rejected: longer than {max, number} characters";
"unsupportedContent": "Icon markup rejected: contains a comment, a processing instruction, or CDATA";
"unreadableMarkup": "Icon markup rejected: contains markup this parser could not read";
"elementNotAllowed": "Icon markup rejected: <{element}> is not an allowed element";
"eventHandler": "Icon markup rejected: \"{attribute}\" is an event handler";
"unsafeAttributeValue": "Icon markup rejected: \"{attribute}\" carries a value we do not inline";
"referenceNotDefined": "Icon markup rejected: \"{attribute}\" references \"{reference}\", which is not defined inside the icon";
"unreadableReference": "Icon markup rejected: \"{attribute}\" carries a reference we could not read";
"uploadTooLarge": "That SVG is larger than {max, number} characters.";
"notSvgDocument": "That file is not an SVG document.";
"invalidIconKey": "\"{key}\" is not an icon we can use.";
"uploadDetached": "The uploaded icon \"{key}\" is no longer attached. Upload it again on that row.";
};
"MailInbox": {
"inbox": "Inbox";
"collections": "Mail collections";
"filters": "Conversation filters";
"title": "Mailbox";
"description": "Support conversations, original messages and attachments.";
"all": "All conversations";
"attention": "Needs attention";
"empty": "No conversations yet.";
"subject": "Subject";
"contact": "Contact";
"activity": "Last activity";
"noSubject": "No subject";
"unknownContact": "Unknown sender";
"next": "Next page";
"back": "Back to mailbox";
"conversation": "Conversation";
"inbound": "Incoming";
"outbound": "Outgoing";
"received": "Received";
"envelopeFrom": "Envelope sender";
"envelopeTo": "Envelope recipient";
"headerFrom": "From header";
"replyAddress": "Reply address";
"recipient": "Recipient";
"unavailable": "Unavailable";
"matchedUser": "Matched account: {userId}. Email match is an association only; it does not authenticate the sender.";
"differentReply": "The reply address differs from the From header. Check it before replying.";
"raw": "Download original (.eml)";
"attachment": "Download attachment";
"attachments": "Attachments";
"noText": "This message has no plain-text body. Download the original to inspect its content.";
"pending": "The original is saved. Body and attachments are still being parsed.";
"parseFailed": "Parsing failed or exceeded its limits. Download the original; the attachment list is incomplete.";
"purging": "Message content is being removed.";
"expired": "Message content has expired.";
"submission": "Submission: {state}";
"delivery": "Delivery: {state}";
"providerId": "Provider ID: {id}";
"emptyConversation": "This conversation no longer contains messages.";
};
"MailOperations": {
"maintenance": "Stored message actions";
"title": "Mail operations";
"description": "Inspect readiness and recover stored email work.";
"messageId": "Message ID";
"retryParse": "Retry parsing";
"retrySend": "Retry known failed send";
"remove": "Remove message content";
"deletion": "Removes retained bytes while preserving acceptance facts. Unresolved support sends are protected.";
"scheduled": "Recovery scheduled";
"refused": "This operation is unsafe or no longer available. No send was started.";
"expired": "Content removed; the original request cannot create another email.";
"error": "Unable to complete the operation";
"present": "Present";
"missing": "Missing";
"invalid": "Invalid";
"unverified": "Not verified remotely";
"verified": "Verified";
"failed": "Failed";
"local-simulation": "Local simulation";
"remote-capable": "Remote sending possible";
"from": "Sending address";
"support-reply-address": "Support reply address";
"email-binding": "Email binding";
"r2-binding": "Private content storage";
"queue-binding": "Work queue";
"sending-domain": "Sending domain";
"routing-rule": "Inbound routing";
"subaddressing": "Reply token routing";
"event-subscription": "Delivery event subscription";
"parse": "Parsing failures";
"notAccepted": "Not accepted";
"unknown": "Unknown send results";
"provider": "Open Cloudflare email";
"remoteNotice": "These local checks do not verify remote DNS, routing or delivery. The support reply address must route to this Worker and accept plus-addressed replies.";
"confirm": "Remove retained content?";
"cancel": "Cancel";
};
"MailOutbound": {
"retired": "The original email content has expired. Its acceptance is preserved.";
"acceptanceNotice": "Acceptance records the request. Check submission and delivery separately; it does not prove delivery or reading.";
"notConfirmed": "The original result is not confirmed. Keep this draft and its request key; absence of a record does not prove that no email was sent.";
"back": "Back to previous view";
"operations": "Mail operations";
"all": "All";
"values": {
"email-verification": "Email verification";
"password-reset": "Password reset";
"team-invitation": "Team invitation";
"ban-notice": "Suspension notice";
"unban-notice": "Restoration notice";
"support-contact": "Support contact";
"support-reply": "Support reply";
"pending": "Pending";
"sending": "Sending";
"accepted": "Accepted";
"not-accepted": "Not accepted";
"unknown": "Result unknown";
"simulated": "Local simulation";
"unobserved": "Unobserved";
"deferred": "Deferred";
"delivered": "Delivered";
"bounced": "Bounced";
"failed": "Failed";
"rejected": "Rejected";
"conflicting": "Conflicting events";
"dispatched": "Dispatched";
};
"title": "Mail";
"compose": "Compose";
"sent": "Sent mail";
"recipient": "Recipient email";
"userId": "User ID";
"subject": "Subject";
"text": "Message";
"send": "Send";
"sending": "Sending…";
"recover": "Recover request";
"accepted": "Accepted";
"pending": "Pending";
"unknown": "Result unknown";
"simulated": "Local simulation";
"empty": "No messages";
"type": "Type";
"submission": "Submission";
"delivery": "Delivery";
"createdAt": "Created";
"queue": "Queue";
"providerMessageId": "Provider message ID";
"failureCode": "Failure code";
"next": "Next";
"previous": "Previous";
"attempts": "Attempts";
"error": "Unable to complete the request";
"newMessage": "New message";
};
"OAuthApps": {
"metaTitle": "OAuth apps | Admin";
"breadcrumbAdmin": "Admin";
"breadcrumbOAuthApps": "OAuth apps";
"metaDescription": "Review, verify, and delete registered OAuth clients";
"title": "OAuth apps";
"description": "Review each client ID independently; matching names or redirects are never merged or trusted automatically. Metadata-document and operator-issued identities are preferred for stable integrations. Verified dynamic registrations are renewed while they remain approved.";
"columnName": "Name";
"columnClientId": "Client ID";
"columnSource": "Source";
"columnVerified": "Status";
"columnCreated": "Created";
"columnLastRenewed": "Last renewed";
"sourceCimd": "Metadata document (preferred)";
"sourceDcr": "Dynamic registration (fallback)";
"sourcePortal": "Operator-issued (preferred)";
"sourceUnknown": "Legacy / unknown";
"verified": "Verified";
"unverified": "Unverified";
"unnamed": "Unnamed app";
"never": "Never";
"notApplicable": "Not applicable";
"actions": "Actions";
"openMenu": "Open menu";
"copyClientId": "Copy client ID";
"verifyAction": "Mark as verified";
"unverifyAction": "Remove verification";
"deleteAction": "Delete app and revoke grants";
"loading": "Loading...";
"loadError": "Failed to load OAuth apps";
"empty": "No OAuth apps found";
"itemSingular": "app";
"itemPlural": "apps";
"toastVerifySuccess": "Verification updated";
"toastVerifyError": "Failed to update verification";
"toastDeleteSuccess": "App deleted and grants revoked";
"toastDeleteError": "Failed to delete the app";
"cancel": "Cancel";
"retry": "Retry";
"verificationMeaning": "Verification controls the scope tier shown during consent. Verified dynamic registrations can renew; names and redirect addresses do not establish trust.";
"verifyConsequence": "This client will be offered the verified scope tier at consent. A verified dynamic registration can renew while approval remains active. Existing tokens are not expanded.";
"unverifyConsequence": "Future consent uses the unverified scope tier. Dynamic registration renewal is no longer approved. Existing tokens are not revoked by this change.";
"deleteConsequence": "Deletes this client and revokes every grant and token belonging to it, across all users. This cannot be undone.";
};
"Operations": {
"admin": "Admin";
"Api": {
"metaTitle": "Internal API";
"metaDescription": "The internal admin REST API and MCP server, and the keys that reach them.";
"siteTitle": "{siteName} internal admin API";
"description": "The internal REST API and MCP server. Both authenticate with an internal API key or an OAuth access token that carries an <scope>admin:*</scope> scope, and both re-check the admin role on every request.";
"discovery": "Neither endpoint is advertised anywhere a client can discover it. Point an agent at the MCP URL with an internal key as its bearer token.";
"documentTitle": "OpenAPI document for AI agents";
"documentDescription": "The operations of this surface are described once, in the machine-readable document. Hand that document to an agent instead of reading it here.";
"documentAccess": "The URL returns the internal OpenAPI 3.1 document. It works while you are logged in as an admin, so you can open it in the browser and save it.";
"documentUsage": "For an agent, create an internal API key above. Then either point an MCP client at the MCP URL with the key as its bearer token — the tools come from this same document — or give the agent the document and the REST base URL, and have it send <authorization>Authorization: Bearer</authorization> on every call. For example:";
"keyWarning": "The endpoint is not advertised anywhere. Do not paste the key into a shared prompt.";
"scopeRead": "Read internal administrative data across every account on this deployment.";
"scopeWrite": "Perform internal administrative operations across every account on this deployment.";
"keysTitle": "Internal keys";
"keysDescription": "Keys on your own account that carry an internal scope. They are deliberately absent from your account settings and from the public API's key listing, so this is the only place you can see or revoke them. Demoting a user revokes theirs automatically. An agent signed in through OAuth is a grant, not a key — those are in the card below.";
"noKeys": "No internal keys yet.";
"revokeError": "Could not revoke the key.";
"revoked": "Key revoked.";
"created": "Created {date}";
"lastUsed": "Last used {date}";
"neverUsed": "Never used";
"expires": "Expires {date}";
"noExpiry": "No expiry";
"revoke": "Revoke";
"revoking": "Revoking…";
"revokeTitle": "Revoke this internal key?";
"revokeDescription": "Any agent using it stops working immediately. This cannot be undone.";
"grantsTitle": "Agent apps with internal access";
"grantsDescription": "Apps you signed in through the consent screen that hold an <scope>admin:*</scope> scope. They also appear under Settings → API & MCP with your ordinary connections; this card is the one that shows only the administrative ones. To see another user's, open them from the Users page.";
"noGrants": "No agent app holds an internal scope. Signing one in through the consent screen puts it here.";
"grantRevokeError": "Could not revoke this app.";
"grantRevoked": "Access revoked.";
"verified": "Verified";
"unverified": "Unverified";
"approved": "Approved {date}";
"approvalUnknown": "Approval date unknown";
"grantRevokeTitle": "Revoke this app's access?";
"grantRevokeDescription": "Its tokens stop working immediately and it will have to sign in again. This cannot be undone.";
"createTrigger": "Create internal key";
"createError": "Could not create the key.";
"createdToast": "Internal key created.";
"createTitle": "Create an internal key";
"createDescription": "The only way to put an <scope>admin:*</scope> scope on an API key. Account settings never offer these scopes, and this key will not appear there either. The OAuth consent screen offers them only to a live admin approving a verified client — that path makes a grant, not a key. Every request also re-checks that you still hold the admin role.";
"name": "Name";
"namePlaceholder": "Ops runbook agent";
"internalScopes": "Internal scopes";
"expiry": "Expiry";
"neverExpires": "Never expires";
"days": "{days, number} days";
"cancel": "Cancel";
"createKey": "Create key";
"secretTitle": "Copy this key now";
"secretDescription": "It is shown once and is never recoverable. It reaches the internal endpoints below and nothing else.";
"secretUsage": "Send it as <authorization>Authorization: Bearer</authorization>. Neither endpoint is advertised in the OpenAPI document, the API catalog, or llms.txt.";
"endpointsTitle": "Internal endpoints";
"createdAt": "Created";
"lastUsedAt": "Last used";
"expiresAt": "Expires";
"approvedAt": "Approved";
"clientId": "Client ID";
"copyKey": "Copy key";
"done": "Done";
};
"Debug": {
"metaTitle": "Environment Debug | Admin";
"metaDescription": "Dump runtime environment variables";
"title": "Environment Debug";
"breadcrumb": "Debug";
"description": "Runtime Worker env bindings and process environment variables. Cache purge tools live under System.";
"hideValue": "Hide value for {label}";
"revealValue": "Reveal value for {label}";
};
"Jobs": {
"metaTitle": "Scheduled Jobs | Admin";
"metaDescription": "Inspect scheduled jobs stored in D1 and Cloudflare Queues";
"title": "Scheduled Jobs";
"description": "Inspect deferred scheduler payloads in D1 and messages waiting in the Cloudflare scheduler queue.";
"type": "Type";
"dedupeKey": "Dedupe Key";
"runAt": "Run At";
"status": "Status";
"due": "Due";
"scheduled": "Scheduled";
"payload": "Payload";
"message": "Message";
"published": "Published";
"attempts": "Attempts";
"metadata": "Metadata";
"previewNotConfigured": "Cloudflare Queue preview is not configured";
"configHelp": "Add <names></names> to the Worker environment. The API token needs Queues read access.";
"previewUnavailable": "Cloudflare Queue preview unavailable";
"queueNotFound": "No Cloudflare Queue named \"{queueName}\" was found for this account.";
"previewError": "Unable to preview Cloudflare Queue messages.";
"metricsUnavailable": "Cloudflare Queue metrics unavailable";
"missingBinding": "SCHEDULER_QUEUE is not available in the Worker environment.";
"metricsError": "Unable to load scheduler queue metrics.";
"backlogMessages": "Backlog messages";
"backlogSize": "Backlog size";
"oldestMessage": "Oldest message";
"none": "None";
"d1Title": "D1 pending delivery records";
"d1Description": "Jobs persisted because they are outside the Cloudflare Queue delay window.";
"jobSingular": "job";
"jobPlural": "jobs";
"queueTitle": "Cloudflare Queue";
"queueDescription": "Previewed messages from {queueName}. Preview does not lease or acknowledge messages.";
"messageSingular": "message";
"messagePlural": "messages";
"d1Scope": "Read {count, number} records, ordered by scheduled time, up to {limit, number}. This is a bounded pending-delivery view, not execution history or the full Queue backlog.";
"previewScope": "Sample contains {count, number} messages, up to {limit, number} per preview. Pagination covers only this sample; backlog metrics are a separate source.";
"noPendingJobs": "No pending D1 records in this read.";
"noPreviewMessages": "No messages returned in this Queue preview.";
};
"System": {
"metaTitle": "System | Admin";
"metaDescription": "Run system maintenance tasks for search indexes and caches";
"title": "System";
"description": "Maintenance tasks for CMS search indexes, data cache, and the CDN caches.";
"apiHelp": "The same tasks are available on the internal admin API and MCP server under the \"System\" tag. The operations are listed in the OpenAPI document linked on the <api>Internal API</api> page.";
"actionsTitle": "System Actions";
"actionsDescription": "Maintenance tasks for CMS search indexes, data cache, stored edge HTML, and the Workers and Cloudflare CDN caches.";
"completed": "System maintenance task completed";
"failed": "System maintenance task failed";
"running": "Running…";
"run": "Run";
"cancel": "Cancel";
"confirm": "Confirm";
"Actions": {
"rebuildAll": {
"title": "Rebuild All Search Indexes";
"description": "Rebuilds search indexes for all searchable collections. Run this after bulk content changes.";
"confirmTitle": "Rebuild all search indexes?";
"confirmDescription": "This rebuilds search indexes for every searchable collection. It can take a moment after large content updates.";
};
"clearSearch": {
"title": "Clear Search Cache";
"description": "Removes cached search results for all collections. New queries will re-run against the index.";
"confirmTitle": "Clear search cache for all collections?";
"confirmDescription": "Cached search results will be removed. The next searches will read fresh data from the indexes.";
};
"clearCms": {
"title": "Clear CMS Cache";
"description": "Revalidates cached CMS content. Pages will re-fetch from the database on the next request.";
"confirmTitle": "Clear all CMS cache?";
"confirmDescription": "Cached CMS content will be revalidated. Traffic may briefly hit the database until caches warm again.";
};
"purgeVinext": {
"title": "Purge Vinext KV Cache";
"description": "Deletes every Vinext data-cache and Markdown page-cache key in KV. Cache entries rebuild on demand.";
"confirmTitle": "Purge the Vinext and Markdown KV caches?";
"confirmDescription": "This permanently deletes every KV key matching {vinextPrefix}* or {markdownPrefix}*. Cached pages and data will be rebuilt as they are requested.";
};
"purgeWorkers": {
"title": "Purge Workers CDN Cache";
"description": "Purges Workers Caching only: sitemap, robots, llms.txt, OpenGraph cards, /markdown/*, docs search, and the OpenAPI document. Never the stored HTML pages, never KV.";
"confirmTitle": "Purge the entire Workers CDN cache?";
"confirmDescription": "This invalidates every machine response Workers Caching holds for this zone — the sitemap, robots.txt, llms.txt, the OpenGraph cards, /markdown/* and the .md twins, the docs search responses, and the OpenAPI document. Those responses miss until they warm again. It does not clear the stored anonymous HTML pages, and it deletes no KV key.";
};
"purgeHtml": {
"title": "Purge Edge HTML Cache";
"description": "Deletes the stored anonymous HTML pages from the Cache API. With the zone purge, every data center; without it, this one, and copies elsewhere expire within {minutes, number} minutes. Never KV, never Workers Caching.";
"confirmTitle": "Purge the stored edge HTML pages?";
"confirmDescription": "This deletes every stored anonymous page from the Cache API in the data center that runs the purge — with Smart Placement, the one that holds them. With the zone purge configured, it also deletes every stored page in every other location. Without it, a copy in any other location expires within {minutes, number} minutes. Use it after you change a var or a secret. It does not touch KV and it does not touch Workers Caching.";
};
"purgeCloudflare": {
"title": "Purge Cloudflare CDN Cache";
"description": "Purges the whole zone cache at Cloudflare: every URL the Worker serves, and the Cache API page copies in every data center. Workers Static Assets (/_next/static/*) keep their own cache and stay cached. Global, the same purge the deploy step runs.";
"confirmTitle": "Purge the whole Cloudflare zone cache?";
"confirmDescription": "This purges the zone cache at every location: every URL the Worker serves, and the stored HTML page copies in every data center. It does not reach the files that Workers Static Assets serves, such as /_next/static/*: those keep their own cache. It is the same purge the deploy workflow runs after a release. Every location refetches from the Worker afterwards, so expect a traffic spike and slower first responses. This action is unavailable until CLOUDFLARE_API_TOKEN with the Cache Purge permission, and the account id, are configured.";
};
};
"lastResult": "Latest maintenance result";
"Groups": {
"search": {
"title": "Search indexes and results";
"description": "Rebuild searchable collection indexes or invalidate cached search results.";
};
"data": {
"title": "CMS and application data caches";
"description": "Refresh cached content or remove application and Markdown cache entries from KV.";
};
"edge": {
"title": "Edge HTML and CDN caches";
"description": "Check each cache layer and geographic scope before purging. These actions can cause fresh reads and slower first responses.";
};
};
};
"KeyLedger": {
"created": "Created <date></date>";
"lastUsed": "Last used <date></date>";
"expires": "Expires <date></date>";
"never": "never";
"neverExpires": "never";
"revoke": "Revoke";
"revokeTitle": "Revoke API key";
"description": "{name} stops working and cannot be restored. Anything using it has to be issued a new key.";
"revoking": "Revoking…";
"name": "Name / key hint";
"subject": "Subject";
"createdAt": "Created";
"lastUsedAt": "Last used";
"expiresAt": "Expires";
"scopes": "Scopes";
"cancel": "Cancel";
"revokeError": "Could not revoke the key.";
};
};
"Resources": {
"title": "External resources";
"admin": "Administration";
"description": "Find the services used by this deployment and open their management consoles.";
"sourceTitle": "Current deployment";
"sourceDescription": "Resource locations come from deployment configuration and build metadata. Stripe also uses a bounded, read-only account lookup with the current credentials; if it fails, configured or platform links remain available. Account lookup does not verify billing readiness or dashboard access. External links open in a new tab.";
"directory": "Deployment resources";
"unidentified": "Instance not identified";
"account": "Account";
"missingKeys": "Missing location details";
"technicalDetails": "Identifiers and configuration";
"resourceId": "Resource identifier";
"bindings": "Bindings";
"configurationKeys": "Configuration keys";
"none": "None";
"openConfiguration": "View deployment configuration";
"empty": "No resources match these filters.";
"resultCount": "{count, plural, one {# matching resource} other {# matching resources}}";
"openAction": "{resource}: {action} (opens in a new tab)";
"filters": {
"label": "Filter resources";
"search": "Search resources";
"placeholder": "Name, purpose, binding or configuration key";
"provider": "Platform";
"category": "Purpose";
"allProviders": "All platforms";
"allCategories": "All purposes";
"reset": "Clear filters";
};
"providers": {
"cloudflare": "Cloudflare";
"stripe": "Stripe";
"google": "Google";
"github": "GitHub";
};
"categories": {
"infrastructure": "Infrastructure";
"billing": "Billing";
"analytics": "Analytics";
"identity": "Identity";
"deployment": "Deployment";
};
"scopes": {
"resource": "Resource entry";
"service": "Platform entry";
};
"modes": {
"test": "Test mode";
"live": "Live mode";
};
"actions": {
"overview": "Overview";
"logs": "Logs";
"settings": "Settings";
"prices": "Prices";
"webhooks": "Webhooks";
"reports": "Reports";
"performance": "Performance";
"credentials": "Credentials";
"actions": "Workflows";
};
"kinds": {
"worker": {
"name": "Worker";
"purpose": "Runs the application and handles requests at the edge.";
};
"dns": {
"name": "DNS";
"purpose": "Manages the deployment domain and its DNS records.";
};
"d1": {
"name": "D1 database";
"purpose": "Stores application records in the configured relational database.";
};
"kv": {
"name": "KV namespace";
"purpose": "Stores cached data and other application key spaces. Multiple bindings may share one namespace.";
};
"r2": {
"name": "R2 bucket";
"purpose": "Stores files and media referenced by the application.";
};
"queue": {
"name": "Queue";
"purpose": "Carries background work for asynchronous processing.";
};
"images": {
"name": "Images";
"purpose": "Transforms and serves application images.";
};
"emailSending": {
"name": "Email sending";
"purpose": "Sends application email through Cloudflare Email Sending.";
};
"emailRouting": {
"name": "Email routing";
"purpose": "Routes incoming domain email to the configured destinations.";
};
"turnstile": {
"name": "Turnstile";
"purpose": "Protects public forms with bot challenges.";
};
"stripe": {
"name": "Stripe account";
"purpose": "Manages payments, prices, subscriptions and billing events in the indicated account and mode.";
};
"analytics": {
"name": "Google Analytics";
"purpose": "Opens reports for an explicitly configured GA property. A report location does not establish that collection is enabled.";
};
"searchConsole": {
"name": "Search Console";
"purpose": "Reviews search performance and indexing for the explicitly configured domain or URL-prefix property.";
};
"googleOAuth": {
"name": "Google OAuth project";
"purpose": "Manages Google sign-in credentials in the configured Google Cloud project.";
};
"github": {
"name": "GitHub repository";
"purpose": "Opens this deployment’s configured source repository and automation workflows.";
};
};
"objects": {
"product": "Open Stripe product";
"price": "Open Stripe price";
"customer": "Open Stripe customer";
"subscription": "Open Stripe subscription";
"checkoutSession": "Find Stripe checkout session";
"invoice": "Open Stripe invoice";
"paymentIntent": "Open Stripe payment";
};
"identity": {
"credentials": "Account identified by the current Stripe credentials. Mode comes from the server key.";
"configuration": "The credential account is unverified. Links use a configured account when available, otherwise the platform entry.";
"conflict": "Configuration mismatch";
"conflictDescription": "Links use the credential account when identified and the mode derived from the server key. The expected configuration differs; billing operations retain their existing admission checks.";
"configuredAccount": "Expected account (STRIPE_ACCOUNT_ID)";
"expectedMode": "Expected mode (STRIPE_MODE)";
};
};
"Seo": {
"title": "SEO";
"navigation": "SEO workspace";
"overview": "Overview";
"pages": "Page directory";
"sitemap": "Sitemap";
"checks": "Checks";
"knownCount": "{count, number}";
"unknownCount": "At least {count, number}; total unknown";
"basisHelp": "Counts describe candidates collected in this read. Source failures and collection limits can leave the total unknown.";
"collectedAt": "Read at";
"configurationRevision": "Configuration revision";
"contentRelease": "Content release";
"diagnostics": "Directory diagnostics";
"invalidQuery": "Invalid directory query";
"invalidQueryHelp": "Check filter values and page size. Repeated parameters, unsafe offsets and invalid candidate references are rejected.";
"reset": "Reset filters";
"previous": "Previous";
"next": "Next";
"first": "First page";
"currentPage": "Page {page, number}";
"observedEnd": "End of observed results";
"overviewHelp": "Find a candidate, understand its SEO decisions and return to its owning source to make changes. Counts describe candidates, not unique public URLs.";
"candidates": "Candidates";
"indexable": "Indexing allowed";
"inSitemap": "Expected in sitemap";
"investigate": "Investigate";
"excludedIndexing": "Excluded from indexing";
"excludedSitemap": "Excluded from sitemap";
"conflicts": "Source conflicts";
"unmapped": "No public path";
"metadataIssues": "Missing titles";
"officialUnavailable": "Official indexing data is not connected.";
"observationHelp": "Opening this workspace reads directory facts only. HTTP and XML observations require an explicit check and stay in the current page session.";
"search": "Title, path or source record";
"contentLocale": "Content language";
"urlLocale": "URL language";
"source": "Source";
"collection": "Collection";
"publication": "Publication";
"allowed": "Allowed";
"included": "Included";
"excluded": "Excluded";
"reason": "Policy reason";
"issue": "Diagnostic code";
"pageSize": "Per page";
"apply": "Apply filters";
"moreFilters": "More filters ({count, number} active)";
"directoryBasis": "Directory basis";
"page": "Page / candidate";
"untitled": "Untitled candidate";
"liveBasisHelp": "This is a live read. Configuration or content can change between requests; selection is cleared when the query or directory basis changes.";
"unavailableFilter": "The selected source or collection is absent from this read. Review source availability or reset the filter.";
"list": "List";
"tree": "Path tree";
"pathPrefix": "Path scope";
"pathGroups": "Child path groups";
"matchingCandidates": "Matching candidates";
"outOfRange": "This page is outside the current known result range.";
"selectionHelp": "Select up to {max, number} loaded public pages. Selection applies to this window only; changing filters, paging or rereading clears it. Unserved or unpublished candidates cannot be checked over HTTP.";
"emptyDirectory": "No candidates were collected from the configured sources.";
"noResults": "No observed candidates match these filters.";
"sortHelp": "Order is supplied by the core directory: path and stable candidate identity.";
"selfCandidates": "Candidates at this exact path";
"pagesUnderPath": "View candidates under this path";
"viewUnmapped": "View unmapped candidates";
"noPathGroups": "No observed child path groups.";
"directCandidates": "Direct candidates";
"descendantCandidates": "Descendant candidates";
"treeHelp": "Each group is aggregated before pagination from this directory read. Open a path to browse its immediate children; a virtual directory is not a page.";
"back": "Back to directory";
"returnLost": "The previous directory context could not be preserved. The back link opens the default directory.";
"detail": "Candidate detail";
"sourceKind": "Source kind";
"recordId": "Source record";
"sourceAvailability": "Source availability";
"notProvided": "Not provided";
"sourceUnavailable": "This source is currently unavailable.";
"candidateMissing": "The current source did not find this candidate.";
"candidateMissingHelp": "The requested source reference is retained above. No replacement candidate has been selected. Review source configuration or return to the directory.";
"openConfiguration": "Open deployment configuration";
"expected": "Rule expectation";
"actualXml": "Actual XML";
"notObserved": "No actual XML observation is attached to this page.";
"openSitemap": "Open sitemap checks";
"responseCheck": "Response check";
"notChecked": "Response evidence appears in the check report below after an explicit check.";
"officialIndexing": "Official indexing";
"issues": "Current rule diagnostics";
"metadata": "Resolved metadata";
"documentTitle": "Document title";
"description": "Description";
"canonical": "Canonical URL";
"languages": "Language alternates";
"robots": "Robots directive";
"social": "Social metadata";
"openGraphType": "Open Graph type";
"lastModified": "Trusted last modification";
"markdownAlternate": "Markdown alternate";
"sourceLocation": "Source and editing boundary";
"editCms": "Edit CMS entry in a new tab";
"locatorMissing": "The source did not supply a repository or editor locator.";
"cmsEditHelp": "Edit and publish in the owning CMS. Return here and explicitly check the public result.";
"repositoryEditHelp": "Change the referenced source file and rebuild/deploy for it to take effect. This workspace does not edit repository content.";
"openPublic": "Open public page";
"locateInTree": "Locate in path tree";
"publicationReceiptUnavailable": "CMS commit and post-publication effects are not recorded in this direct detail view.";
"notCheckable": "HTTP checks require a published, publicly served page. Current rule decisions remain available above.";
"readFailed": "The SEO directory could not be read.";
"readFailedHelp": "A source may be unavailable. Retry the read; this does not publish content or run HTTP checks.";
"retry": "Retry read";
"Reasons": {
"environment": {
"noindex": "Indexing is disabled in this environment";
};
"source": {
"disabled": "Source is disabled";
"conflict": "Source ownership conflict";
};
"locale": {
"disabled": "URL language is not served";
};
"publication": {
"draft": "Draft content";
"scheduled": "Scheduled content";
"archived": "Archived content";
};
"access": {
"restricted": "Access is restricted";
};
"route": {
"unmapped": "No public route is mapped";
"redirect": "The route redirects";
"not_found": "The route is not found";
};
"translation": {
"fallback": "Translation uses fallback content";
};
"canonical": {
"invalid": "Canonical URL is invalid";
"other": "Canonical points to another URL";
};
"collection": {
"noindex": "Collection excludes indexing";
"sitemap_exclude": "Collection excludes sitemap discovery";
};
"policy": {
"noindex": "Page policy excludes indexing";
"sitemap_exclude": "Page policy excludes sitemap discovery";
};
"content": {
"empty": "Content is empty";
};
"query": {
"variant": "Distinct query result variant";
};
"kind": {
"sitemap_exclude": "Page kind is excluded from sitemap";
};
"pagination": {
"not_first": "Only the first pagination page is eligible";
};
"eligible": "Eligible for indexing";
"sitemap": {
"included": "Included by sitemap policy";
};
};
"completeness": {
"complete": "Complete directory";
"incomplete": "Incomplete directory; totals may be unknown";
"conflicted": "Directory contains source conflicts";
};
"sourceState": {
"complete": "Available";
"disabled": "Disabled by deployment configuration";
"failed": "Read failed";
"configuration-error": "Configuration error";
};
"publicationState": {
"published": "Published";
"draft": "Draft";
"scheduled": "Scheduled";
"archived": "Archived";
};
"Checks": {
"title": "Page response checks";
"xmlTitle": "Actual sitemap XML";
"scope": "Selected pages: {count, number}. A response check accepts at most {max, number} pages. XML observations use their own bounded scope.";
"callerOwned": "Results stay on this page. Download them before leaving; refresh cannot restore a previous result.";
"explicitOnly": "Checks run only when requested. They observe the public site without publishing content or clearing caches.";
"selectPages": "Choose between 1 and {max, number} public pages from the directory.";
"waiting": "Waiting for check response";
"waitingDescription": "Preparing the current directory basis and checking the selected responses. Leaving this page does not confirm cancellation.";
"checkPages": "Check selected pages";
"checkXml": "Observe actual sitemap";
"recheck": "Run a new check";
"received": "Check evidence received. Review coverage and issues below.";
"resultMissing": "No result was received for this request.";
"retryDescription": "Review the selection and run a new check. The previous request cannot be queried or resumed.";
"previousResult": "The previous report remains visible while a new check is pending.";
"reportTitle": "Current report";
"download": "Download JSON evidence";
"reportId": "Report ID";
"execution": "Execution";
"executions": {
"completed": "Selected scope completed";
"partial": "Partial result";
"failed": "Execution failed";
"cancelled": "Execution cancelled";
};
"observedAt": "Observed at (UTC)";
"basisAt": "Directory basis (UTC)";
"coverage": "Coverage";
"coverageValue": "{checked, number} checked / {selected, number} selected; {unverified, number} unverified";
"requests": "Requests used";
"knownTargets": "Directory candidates";
"atLeast": "At least {count, number}; full total unknown";
"completionMeaning": "Completion describes this selected check. Errors, gaps and unselected pages remain separate.";
"officialUnknown": "Official search engine indexing data is not connected.";
"levels": {
"fatal": "Fatal";
"error": "Error";
"warning": "Warning";
"unverified": "Unverified";
};
"partialCoverage": "Coverage is limited. Omitted items have not passed validation.";
"levelFilter": "Issue level";
"ruleFilter": "Rule identifier";
"target": "Target";
"expected": "Expected evidence";
"actual": "Actual evidence";
"notProvided": "Not provided";
"noIssues": "No issues reported in this scope. This does not verify unobserved pages or official indexing.";
"noMatchingIssues": "No issues match these report filters.";
"issuesTruncated": "Only a bounded issue sample is shown. The counts above include omitted issue details.";
"httpEvidence": "HTTP response evidence";
"noHttpEvidence": "No HTTP responses were observed in this report.";
"profile": "User agent profile";
"status": "HTTP status";
"failure": "Failure code";
"requestedUrl": "Requested URL";
"finalUrl": "Final URL";
"contentType": "Content type";
"xmlValid": "Valid XML";
"yes": "Yes";
"no": "No";
"unverified": "Unverified";
"parsedEntries": "Parsed XML entries";
"comparison": "Comparison scope";
"comparisons": {
"comparable": "Complete basis is comparable";
"partial": "Only part of the scope is comparable";
"unverified": "Not verified";
};
"xmlFailure": "The XML observation is incomplete or failed.";
"xmlTruncated": "The response or retained entry details are incomplete. An omitted URL does not prove absence from XML.";
"comparisonLimited": "A complete site-wide XML comparison is unavailable for this evidence.";
"differences": {
"missing": "Expected but not observed";
"unexpected": "Observed without an expected match";
"duplicates": "Duplicate URLs";
"mismatched": "Different entry fields";
};
"noReportedDifference": "No difference of this kind was reported within the comparable scope.";
"noXmlEvidence": "No XML entries were retained in this observation.";
"xmlUrl": "XML URL";
"lastmod": "Content modification time";
"cacheEvidence": "Observed cache headers";
"openTarget": "Open {target} in a new tab; this keeps the report on this page";
"stale": "This observation is old. Run a new check for recent evidence.";
"versionUnverified": "This is an observation at the stated time. The current source version has not been rechecked.";
"expectedXml": "Current rule expectations";
"expectedCount": "Candidates expected in XML";
"expectedUnavailable": "The directory is incomplete or conflicted. A complete expected XML artifact is unavailable.";
"expectedTruncated": "Showing {shown, number} of {count, number} observed expected candidates.";
"openXml": "Open public sitemap XML";
"noExpectedEntries": "No included candidates were observed in this directory basis.";
"expectedOnly": "These rows describe the core rules. They do not prove what the deployed XML currently contains.";
"rulesTitle": "Directory rule issues";
"rulesDescription": "These checks use one current directory basis and perform no HTTP crawling. Response checks start from an explicit page selection.";
"choosePages": "Choose pages to check";
};
};
"Shell": {
"entryLoadError": "This administration view is unavailable.";
"entryNotFound": "This administration view was not found.";
"retry": "Retry";
"cancel": "Return";
"analytics": "Analytics";
"config": "Configuration";
"admin": "Admin";
"panel": "Admin Panel";
"navigation": "Admin navigation";
"users": "Users";
"teams": "Teams";
"blockedEmails": "Blocked emails";
"debug": "Debug";
"jobs": "Scheduled Jobs";
"system": "System";
"oauthApps": "OAuth apps";
"internalApi": "Internal API";
"cms": "CMS";
"overview": "Overview";
"media": "Media Library";
"tags": "Tags";
"openMenu": "Open menu";
"actions": "Actions";
"zonePurgeTitle": "The Cloudflare zone purge is not configured";
"zonePurgeSetup": "Set CLOUDFLARE_API_TOKEN with the Zone Cache Purge permission. The Worker also needs the zone: set CLOUDFLARE_ZONE_ID, or set CLOUDFLARE_ACCOUNT_ID and give the token Workers Scripts Read so that the Worker can look up the zone.";
"zonePurgeEffect": "Until then, a CMS edit and the Purge Edge HTML Cache action clear the stored HTML pages only in the data center that runs them. Other data centers keep serving the old pages until their copies expire, within {minutes, number} minutes. The other purge actions still work.";
"cannotBanSelf": "You cannot ban your own account.";
"billing": "Billing";
"database": "Database";
"mail": "Mail";
"feedback": "Feedback";
"notifications": "Notifications";
"seo": "SEO";
"customersAndAccess": "Customers & access";
"commercialOperations": "Commercial operations";
"contentAndDiscovery": "Content & discovery";
"communicationsAndSupport": "Communications & support";
"platformAndDevelopment": "Platform & development";
"workspaces": "Workspaces";
"externalResources": "External resources";
"expandMenu": "Expand navigation";
"collapseMenu": "Collapse navigation";
};
"SystemFeedback": {
"searchRebuiltAll": "Rebuilt search indexes for all searchable collections";
"searchRebuiltCollection": "Rebuilt search index for {collection}";
"searchClearedAll": "Cleared search cache for all collections";
"searchClearedCollection": "Cleared search cache for {collection}";
"cmsCleared": "Cleared CMS cache";
"kvPurged": "Deleted {count, plural, one {# Vinext and Markdown cache key} other {# Vinext and Markdown cache keys}}";
"edgePurged": "Deleted {count, plural, one {# stored page} other {# stored pages}} from this data center's edge HTML cache";
"edgeZoneOk": "{message}, and purged the stored pages in every other data center";
"edgeZoneFailed": "{message}, but the zone purge failed: other data centers keep their old copies until they expire, within {minutes, number} minutes";
"edgeZoneUnconfigured": "{message}. The zone purge is not configured, so other data centers keep their copies until they expire, within {minutes, number} minutes";
"workersPurged": "Purged Workers CDN cache";
"cloudflarePurged": "Purged the whole Cloudflare zone cache";
"cloudflarePurgedWithId": "Purged the whole Cloudflare zone cache (purge {purgeId})";
"cmsPartial": "{message}. {notes} {retry}";
"cmsZoneFailed": "The zone purge failed: other data centers keep their old pages until they expire, within {minutes, number} minutes.";
"cmsWorkersFailed": "The Workers Caching purge failed: edge copies of the Markdown pages, the sitemap, and the other machine responses stay until they expire.";
"retry": "Run the action again to retry.";
"Errors": {
"kvUnavailable": "Vinext cache KV binding is unavailable";
"workersUnavailable": "The Workers CDN purge is not available: the runtime offers no cache.purge here";
"workersFailed": "Failed to purge Workers CDN cache: {details}";
"cloudflareUnconfigured": "The Cloudflare CDN purge is not configured. Give the Worker a CLOUDFLARE_API_TOKEN with the Cache Purge permission and a CLOUDFLARE_ACCOUNT_ID, or set CLOUDFLARE_ZONE_ID to name the zone directly.";
"cloudflareFailed": "Failed to purge the Cloudflare CDN cache: {details}";
"unknownPurge": "Unknown purge error";
"noSearchableCollections": "No searchable collections are enabled";
"searchDisabled": "Search is not enabled for this collection";
};
};
"Teams": {
"metaTitle": "Workspace Management";
"metaDescription": "Manage all workspaces";
"breadcrumbAdmin": "Admin";
"breadcrumbTeams": "Workspaces";
"notFoundTitle": "Workspace Not Found";
"notFoundDescription": "The requested workspace could not be found";
"detailMetaTitle": "{name} - Workspace Details";
"detailMetaDescription": "Workspace details for {slug}";
"teamId": "Workspace ID: {id}";
"noSubscriptionBadge": "no subscription";
"title": "Workspaces";
"description": "Every workspace on this deployment, newest first.";
"searchPlaceholder": "Search name, slug, or member email...";
"loading": "Loading...";
"error": "Error: {message}";
"empty": "No workspaces found";
"itemSingular": "workspace";
"itemPlural": "workspaces";
"toastFetchError": "Failed to fetch workspaces";
"selectPage": "Select every workspace on this page";
"selectTeam": "Select {name}";
"columnTeam": "Workspace";
"columnMembers": "Members";
"noMembers": "No members";
"moreMembers": "+{count, number} more";
"columnSize": "Size";
"columnPlan": "Plan";
"columnSubscription": "Subscription";
"none": "None";
"columnCreated": "Created";
"copyTeamId": "Copy workspace ID";
"copySlug": "Copy slug";
"selectedOnPage": "{count, number} selected on this page";
"toastIdsCopied": "Workspace IDs copied";
"toastSlugsCopied": "Slugs copied";
"toastCsvCopied": "Selected workspaces copied as CSV";
"copyIds": "Copy IDs";
"copySlugs": "Copy slugs";
"copyCsv": "Copy as CSV";
"clear": "Clear";
"detailsTitle": "Workspace Details";
"fieldSlug": "Slug";
"fieldDescription": "Description";
"notProvided": "Not provided";
"billingTitle": "Billing";
"columnStatus": "Status";
"noSubscription": "No subscription";
"fieldBillingEmail": "Billing email";
"notSet": "Not set";
"fieldStripeCustomer": "Stripe customer";
"fieldStripeSubscription": "Stripe subscription";
"billingDescription": "Staff cancellation, through the same code path the ban uses. Immediate, never at period end, and it bills anything already owed rather than discarding it.";
"notJoined": "Not joined";
"statusActive": "Active";
"statusInactive": "Inactive";
"removeMember": "Remove";
"removingMember": "Removing...";
"removeMemberTitle": "Remove from workspace";
"removeMemberDescription": "{user} loses access to {team} immediately. They have to be invited again to rejoin.";
"toastRemoveMemberError": "Failed to remove the member";
"toastRemoveMemberSuccess": "Member removed from the workspace";
"membersTruncated": "The first {count, number} of {total, number} members. Open a member to see their account.";
"membersDescription": "Everyone in this workspace. Open a member to see their account.";
"membersTitle": "Members ({count, number})";
"membersEmpty": "This workspace has no members";
"columnUser": "User";
"columnRole": "Role";
"columnJoined": "Joined";
"columnAction": "Action";
"invitationsTruncated": "The first {count, number} invitations that are neither accepted nor expired. This workspace has more.";
"invitationsDescription": "Invitations that are neither accepted nor expired.";
"invitationsTitle": "Pending invitations ({count, number}{suffix})";
"invitationsEmpty": "This workspace has no pending invitations";
"columnEmail": "Email";
"columnSent": "Sent";
"columnExpires": "Expires";
"toastRevokeKeyError": "Failed to revoke the API key";
"toastRevokeKeySuccess": "API key revoked";
"apiKeysTruncated": "The first {count, number} live keys scoped to this workspace. This workspace has more. {notice}";
"apiKeysDescription": "Live keys scoped to this workspace. {notice}";
"apiKeysTitle": "Workspace API keys ({count, number}{suffix})";
"apiKeysEmpty": "This workspace has no active API keys";
"toastRenameSuccess": "Workspace renamed";
"toastRenameError": "Failed to rename the workspace";
"rename": "Rename";
"teamName": "Workspace name";
"saveName": "Save the new name";
"cancel": "Cancel";
"toastCancelError": "Could not cancel the subscription.";
"toastCancelSuccess": "Subscription cancelled.";
"cancelSubscription": "Cancel subscription";
"cancelSubscriptionTitle": "Cancel this workspace's subscription";
"cancelSubscriptionDescription": "Immediately, not at the end of the period. Cancelling is not refunding: issue a refund by hand in Stripe if one is owed.";
"currentStatus": "Current status: <status>{value}</status>.";
"unknown": "unknown";
"cancelMembersWarning": "All {count, number} {count, plural, one {member} other {members}} drop to the free plan today, even though the period is paid for.";
"cancelInvoicesWarning": "{amount} across {count, number} unpaid {count, plural, one {invoice} other {invoices}} stops being collected automatically. Stripe does this on every cancel; the debt is not written off.";
"cancelHistoryNotice": "The Stripe customer, its invoice history, and saved cards all stay.";
"reason": "Reason";
"reasonPlaceholder": "Refund agreed with the customer";
"reasonDescription": "Recorded on Stripe as the cancellation comment, so finance can reconstruct why.";
"keepSubscription": "Keep it";
"cancelling": "Cancelling...";
"columnKind": "Workspace type";
"columnOwner": "Owners";
"kindPersonal": "Personal workspace";
"kindShared": "Shared workspace";
"backToList": "Back to workspaces";
"personalConstraints": "This personal workspace has a permanent owner. Its owner cannot be removed or transferred; invitations and independent deletion are unavailable.";
"personalInvitationsUnavailable": "Personal workspaces do not accept invitations.";
"workspaceBilling": "Workspace billing";
"openBilling": "Open billing";
};
"UserDetail": {
"columnAction": "Action";
"revoke": "Revoke";
"revoking": "Revoking...";
"connectedAppsTitle": "Connected apps ({count, number})";
"connectedAppsDescription": "OAuth grants this user has approved. Revoking one deletes the grant and every token minted from it.";
"connectedAppsEmpty": "This user has not connected any apps";
"unknownApp": "Unknown app";
"unknownDate": "Unknown";
"verified": "Verified";
"unverified": "Unverified";
"revokeAppTitle": "Revoke app access";
"revokeAppDescription": "{name} loses access to this account immediately. The user has to approve it again to reconnect.";
"toastRevokeAppSuccess": "App access revoked";
"toastRevokeAppError": "Failed to revoke app access";
"apiKeysTitle": "API keys ({count, number})";
"apiKeysDescription": "Live customer keys owned by this user, for account and workspace access. {notice}";
"apiKeysEmpty": "This user has no active API keys";
"columnTeam": "Team";
"personalKey": "Personal";
"toastRevokeKeySuccess": "API key revoked";
"toastRevokeKeyError": "Failed to revoke the API key";
"teamsTitle": "Teams ({count, number})";
"teamsDescription": "Every team this user belongs to. Removing a membership revokes their access to that team.";
"teamsEmpty": "This user does not belong to any team";
"columnRole": "Role";
"columnJoined": "Joined";
"columnStatus": "Status";
"notJoined": "Not joined";
"statusActive": "Active";
"statusInactive": "Inactive";
"removeFromTeam": "Remove";
"removing": "Removing...";
"removeFromTeamTitle": "Remove from team";
"removeFromTeamDescription": "This user loses access to {team} immediately. They have to be invited again to rejoin.";
"toastRemoveTeamSuccess": "User removed from the team";
"toastRemoveTeamError": "Failed to remove the user from the team";
"authMethodsTitle": "Sign-in methods";
"authRegisteredCount": "Registered: {count}";
"authNotRegistered": "Not registered";
"authChannelUnavailable": "Channel unavailable";
"authMethodsNote": "Registered methods do not override verification or suspension. Incoming login accounts are separate from connected applications and API keys.";
"authSessionsTitle": "Browser sessions";
"authSessionsDescription": "Unexpired sessions read directly from D1. Dates describe creation, refresh and expiry, not a complete activity history.";
"authSessionsEmpty": "No unexpired browser sessions";
"authSessionDevice": "Browser / device";
"authSessionIp": "IP address";
"authSessionExpires": "Expires";
"authSessionUpdated": "Last session refresh: {time}";
"authSessionRevokeTitle": "Revoke this browser session?";
"authSessionRevokeDescription": "This session will stop authenticating requests. Revoking your current session signs you out. Other sessions, API keys and connected applications are unchanged.";
"authSessionRevoked": "Browser session revoked";
"authSessionAbsent": "This session was already absent";
"authSessionFailed": "Could not revoke the browser session";
"authReadFailed": "Could not load current identity evidence. Retry or reload this page.";
"authRefresh": "Refresh";
"authPrevious": "Previous";
"authNext": "Next";
"authPage": "Page {page}";
"authSnapshotAt": "Read at {time}";
"authUnknown": "Unknown";
"authDiagnosticsTitle": "Authentication evidence";
"authEvidenceLimits": "Successful authentication facts from retained, consent-linked analytics. This is not a complete audit log and does not record all failed attempts. Missing records do not prove an attempt failed or never happened.";
"authNoEvents": "No retained authentication facts";
"authRecentLimit": "Showing the {count} most recent retained records";
"authEventTitle": "Event";
"authEventName": "{name, select, sign_up {Account created} login {Signed in} email_verified {Email verified} other {Authentication fact}}";
"authEventMethod": "Method";
"authMethodName": "{method, select, password {Password} google {Google} github {GitHub} oidc {OIDC} passkey {Passkey} other {Unknown / not recorded}}";
"authEmailLimits": "Verification and recovery mail metadata matching the current email address. Acceptance is not proof of inbox delivery; local simulation does not send mail. No message content or verification proofs are shown.";
"authNoEmails": "No matching retained authentication mail";
"authEmailTitle": "Email";
"authEmailType": "{type, select, email_verification {Email verification} password_reset {Password recovery} other {Authentication mail}}";
"authSubmissionTitle": "Submission";
"authEmailSubmission": "{state, select, pending {Pending} sending {Sending} accepted {Accepted by transport} not_accepted {Not accepted} simulated {Local simulation} other {Unknown}}";
"authDeliveryTitle": "Delivery observation";
"authEmailDelivery": "{state, select, deferred {Deferred} delivered {Delivered} bounced {Bounced} failed {Failed} rejected {Rejected} conflicting {Conflicting observations} other {Not observed}}";
"authEmailAcceptedAt": "Accepted by application at";
"authFailureCode": "Failure code";
};
"Users": {
"accountCredential": "Account-wide";
"listActions": "Actions";
"backToUsers": "Back to users";
"clientId": "Client ID";
"authorizedAt": "Authorized";
"admin": "Admin";
"title": "Users";
"metadataTitle": "User Management";
"metadataDescription": "Manage all users";
"notFoundTitle": "User Not Found";
"notFoundDescription": "The requested user could not be found";
"detailTitle": "User Details";
"noEmail": "No email";
"notProvided": "Not provided";
"never": "Never";
"passwordSet": "Set";
"passwordNotSet": "Not set";
"verified": "Verified";
"unverified": "Unverified";
"detailMetadataTitle": "{name} - User Details";
"detailMetadataDescription": "User details for {email}";
"userId": "User ID: {id}";
"role": "{role, select, admin {admin} user {user} other {{role}}}";
"banned": "Banned";
"contactInformation": "Contact Information";
"sendEmail": "Send email";
"sendNotification": "Send notification";
"email": "Email";
"firstName": "First Name";
"lastName": "Last Name";
"signUpIpAddress": "Sign-up IP Address";
"accountDetails": "Account Details";
"created": "Created";
"lastActive": "Last Active";
"lastUpdated": "Last Updated";
"password": "Password";
"googleAccount": "Google Account";
"emailVerified": "Email Verified";
"noPasskeys": "No passkeys configured";
"passkey": "Passkey";
"counter": "Counter:";
"aaguid": "AAGUID:";
"device": "Device:";
"passkeys": "Passkeys ({count, number})";
"name": "Name";
"columnRole": "Role";
"status": "Status";
"accountStatus": "{status, select, active {active} inactive {inactive} other {{status}}}";
"copyId": "Copy user ID";
"copyEmail": "Copy email";
"fetchError": "Failed to fetch users";
"loading": "Loading...";
"empty": "No users found";
"filterEmails": "Filter emails...";
"itemSingular": "user";
"itemPlural": "users";
"bannedOnly": "Banned only";
"error": "Error: {message}";
"internalReason": "Internal reason";
"internalReasonDescription": "Staff only, never sent to the user.";
"externalReason": "Reason to send the user (optional)";
"noNoticeAddress": "No email address on file, so no notice can be sent.";
"externalReasonDescription": "This exact text appears in the email. Leave it blank to send the notice without a reason.";
"banError": "Could not ban the account.";
"banQueueFailed": "Account banned. The notice could not be queued; send it by hand.";
"banQueued": "Account banned. A notice was queued.";
"banSilent": "Account banned. No notice was sent.";
"banning": "Banning...";
"banConfirm": "Ban and revoke access";
"banTitle": "Ban this account";
"cancel": "Cancel";
"alsoBlockEmail": "Also block this address from registering again";
"banDescription": "This signs the user out of every browser and revokes their API keys and OAuth grants. Cached credentials may remain usable for up to {minutes, number} minutes.";
"banInternalPlaceholder": "Card testing from 40+ accounts";
"banExternalPlaceholder": "Repeated chargebacks on this account.";
"banSendEmail": "Email the user about this ban";
"banSendEmailDescription": "Unchecking this bans the account silently. Emailing a confirmed fraudster invites bounces and spam complaints, which cost sender reputation.";
"alsoBlockEmailDescription": "Adds an ordinary blocklist entry. It stops new sign-ups at this address and bans nobody else.";
"confirmEmail": "Type <address>{email}</address> to confirm";
"unbanError": "Could not lift the ban.";
"unbanQueueFailed": "Ban lifted. The notice could not be queued; send it by hand.";
"unbanQueued": "Ban lifted. A notice was queued.";
"unbanSilent": "Ban lifted. No notice was sent.";
"unbanning": "Lifting...";
"unbanTitle": "Lift this ban";
"unbanRestoresSignIn": "Unban restores sign-in, and nothing else.";
"unbanApiKeys": "API keys stay revoked. The account has to create new ones.";
"unbanOAuth": "OAuth grants stay revoked. Each client has to be re-authorized.";
"unbanInvitations": "Sent invitations stay revoked. They have to be re-sent.";
"unbanMemberships": "Team memberships were never touched, so they are intact.";
"unbanTrial": "The free trial is not available again; the trial stamp is still set.";
"unbanSubscriptions": "{count, plural, one {The cancelled subscription is gone} other {The # cancelled subscriptions are gone}}. The owner has to subscribe again, and the unused part of the paid period is not refunded — issue a refund by hand in Stripe if one is owed.";
"unbanDescription": "The account can sign in again as soon as this lands.";
"unbanInternalPlaceholder": "Appeal upheld; the chargebacks were fraud on their card";
"unbanExternalPlaceholder": "Thanks for your patience while we reviewed this.";
"unbanSendEmail": "Email the user that their account is restored";
"unbanSendEmailDescription": "The notice lists what did not come back, not just that access is back.";
"billingInterval": "{interval, select, month {month} year {year} day {day} week {week} other {{interval}}}";
"subscriptionStatus": "{status, select, active {active} canceled {canceled} incomplete {incomplete} incomplete_expired {incomplete_expired} past_due {past_due} paused {paused} trialing {trialing} unpaid {unpaid} other {{status}}}";
"cancelImmediately": "Its subscription is cancelled immediately. There is no refund and no credit.";
"noSubscription": "No active subscription; nothing to cancel.";
"ownedTeams": "Teams they own";
"noOwnedTeams": "They own no team, so no subscription is cancelled.";
"memberTeams": "Teams they only belong to — not affected";
"historyEmpty": "This account has never been banned.";
"historyInternalReason": "Internal reason:";
"historyExternalReason": "Sent to the user:";
"historyTitle": "Ban history";
"otherMembersLosePlan": "{count, plural, one {# other person loses} other {# other people lose}} their paid plan today.";
"unpaidInvoices": "{amount} across {count, plural, one {# unpaid invoice stops} other {# unpaid invoices stops}} being collected automatically. The debt is not written off; re-enable it per invoice in Stripe.";
"impactWarning": "This cannot be undone. Lifting the ban does not restore the subscription — the team has to subscribe again, and the unused part of the period is not refunded.";
"impactCredentials": "{keys, number} API {keys, plural, one {key} other {keys, number}} and {apps, number} connected {apps, plural, one {application} other {applications}} will be revoked.";
"impactInvitations": "{count, number} pending {count, plural, one {invitation} other {invitations, number}} they sent will be revoked too.";
"impactNoInvitations": "They have no pending invitations.";
"unbanned": "Unbanned";
"historyActor": "by <person>{actor}</person>";
"historyNoticeSent": "A notice was queued; delivery is not confirmed.";
"historyNoticeNotSent": "No notice was queued.";
"historySubscriptionsCancelled": "{count, number} {count, plural, one {subscription} other {subscriptions, number}} cancelled.";
"suspensionTitle": "Account suspension";
"suspensionDescription": "A ban keeps the account and takes away every way to authenticate. It never deletes anything, never removes a team member, and never transfers ownership.";
"adminBanGuard": "This account is an admin. Change its role to <role>user</role> before banning it, so a banned account is never an admin account.";
"bannedOn": "Banned on {date}.";
"bannedWithoutDate": "Banned.";
"cancellationPending": "Subscription cancellation pending on {teams}. A retry job is queued; check back, and cancel by hand in Stripe if it stays stuck.";
"accessAllowed": "Access allowed";
"accessAlreadyBanned": "This account was already banned. Access cleanup was run again; no new notice was queued.";
"accessAlreadyUnbanned": "This account already had access. No new notice was queued.";
"accessBanNoAddress": "Account banned. No notice was queued because no email address is on file.";
"accessUnbanNoAddress": "Ban lifted. No notice was queued because no email address is on file.";
"accessBanCounts": "Revoked {keys, number} API keys, {apps, number} OAuth grants and {invitations, number} invitations. {subscriptions, number} subscription cancellations completed or accepted for retry.";
"accessCancellationFailed": "{count, number} subscription cancellations failed and no retry could be queued. Check these workspaces and cancel manually in Stripe.";
"accessCancellationPending": "Cancellation is not confirmed for {teams}. Check the workspace billing state and queued retries; cancel manually in Stripe if needed.";
"accessCustomerRetained": "The Stripe customer, invoice history and saved cards remain. A ban does not refund payments, remove memberships or transfer ownership.";
"accessUnbanCustomer": "The Stripe customer, invoice history and saved cards are retained for a new subscription.";
"accessHistorySubscriptions": "{count, number} subscription cancellations completed or accepted for retry.";
};
};
"AnalyticsConsent": {
"preferences": "Analytics preferences";
"title": "Usage analytics";
"description": "Allow this browser to send site usage and related activity to Google Analytics. You can change your choice here at any time.";
"status": {
"unknown": "No choice saved. Analytics stays off.";
"denied": "Analytics declined.";
"granted": "Analytics allowed.";
};
"allow": "Allow analytics";
"reject": "Decline analytics";
"withdraw": "Withdraw consent";
"unavailable": "Analytics is currently unavailable for this deployment.";
};
"ApiScopeSummary": {
"fullAccess": "Full access";
"readOnlyAccess": "Read-only access to {resources}";
"partialAccess": "Access to {resources}";
"noAccess": "No access";
"scopeCount": "{count, plural, one {# scope} other {# scopes}}";
"resources": {
"profile": "your profile";
"teams": "teams";
"members": "members";
"invites": "invitations";
"billing": "billing";
"promotion": "promotions";
"api-keys": "API keys";
};
};
"ApiScopes": {
"profile:read": "Read your account profile, sessions, and preferences.";
"profile:write": "Update your account profile and revoke your sessions.";
"teams:read": "List the teams you belong to and read their details.";
"teams:write": "Create teams and change team details.";
"members:read": "List the members of your teams.";
"members:write": "Change and remove members of your teams.";
"invites:write": "Send and revoke invitations to your teams.";
"billing:read": "Read workspace subscriptions, entitlements, balances, and usage history.";
"billing:write": "Start purchases for your workspaces.";
"promotion:read": "Read your personal referrals, promotion enrollments, and rewards.";
"promotion:write": "Claim your personal check-in rewards and redeem entitlement codes.";
"api-keys:read": "List the API keys on your account and when they were last used.";
"api-keys:write": "Create and revoke API keys on your account.";
};
"Auth": {
"Common": {
"emailLabel": "Email";
"emailDescription": "Enter the email address for your account.";
"emailPlaceholder": "Email address";
"passwordPlaceholder": "Password";
"passwordDescription": "Enter the password you use to sign in.";
"or": "Or";
"signIn": "Sign In";
"signInWithProvider": "Sign in with {provider}";
"signUpWithProvider": "Sign up with {provider}";
"linkProvider": "Link {provider}";
"connectingProvider": "Connecting to {provider}…";
"socialStartError": "Could not connect to {provider}. Check your connection and try again.";
"socialCallbackError": "Sign-in was cancelled or could not be completed. Try again or use another sign-in method.";
"socialLinkConflict": "This provider account cannot be linked to your account. Use a different provider account or sign in with your existing method.";
"socialAccountNotLinked": "An account with this email already exists. Sign in with your existing method, then link this provider in Security settings.";
"backToSignIn": "Back to sign in";
"backToLogin": "Back to login";
"genericError": "Something went wrong";
"errorCaptcha": "Please complete the captcha";
"errorEmailAlreadyVerified": "Email is already verified";
};
"EmailVerificationDialog": {
"title": "Verify your email";
"description": "Please verify your email address to access all features. We sent a verification link to {email}. The verification link will expire in {hours, plural, =1 {1 hour} other {# hours}}.";
"devModeTitle": "Development mode";
"devModeDescription": "You can find the verification link in the console.";
"toastSending": "Sending verification email...";
"toastSent": "Verification email sent";
"toastCloseWarning": "Please verify your email before you continue";
"sending": "Sending...";
"cooldown": "Please wait 1 minute before sending again";
"resend": "Send verification email again";
};
"ForgotPassword": {
"meta": {
"title": "Forgot Password";
"description": "Reset your password";
};
"changePasswordTitle": "Change Password";
"forgotPasswordTitle": "Forgot Password";
"description": "Enter your email address and we'll send you instructions to reset your password.";
"sendInstructions": "Send Reset Instructions";
"backToSettings": "Back to settings";
"checkEmailTitle": "Check your email";
"checkEmailDescription": "If an account exists with that email, we've sent you instructions to reset your password.";
"toastSending": "Sending reset instructions...";
"toastSent": "Reset instructions sent";
};
"ResetPassword": {
"meta": {
"title": "Reset Password";
"description": "Set a new password for your account";
};
"title": "Reset Password";
"description": "Enter your new password below.";
"newPasswordLabel": "New Password";
"confirmPasswordLabel": "Confirm Password";
"submit": "Reset Password";
"successTitle": "Password Reset Successfully";
"successDescription": "Your password has been reset. You can now log in with your new password.";
"goToLogin": "Go to Login";
"toastResetting": "Resetting password...";
"toastResetSuccess": "Password reset successfully";
"invalidLinkTitle": "Invalid Reset Link";
"invalidLinkDescription": "This password reset link is invalid or has expired. Please request a new one.";
"requestNewLink": "Request New Reset Link";
"errorInvalidToken": "Invalid or expired reset token";
"errorTokenExpired": "Reset token has expired";
};
"SignIn": {
"meta": {
"title": "Sign In";
"description": "Sign in to your account";
};
"heading": "Sign in to your account";
"noAccountPrompt": "Or";
"createAccountLink": "create a new account";
"signInWithPasskey": "Sign in with a Passkey";
"authenticatingPasskey": "Authenticating...";
"signInWithPassword": "Sign In with Password";
"signingIn": "Signing in...";
"forgotPassword": "Forgot your password?";
"toastPasskeyAuthError": "Authentication failed";
"toastAuthSuccess": "Authentication successful";
"toastSigningIn": "Signing you in...";
"toastSignInSuccess": "Signed in successfully";
"errorInvalidCredentials": "Invalid email or password";
"errorAccountSuspended": "This account is suspended. Contact support for help.";
"errorEmailNotVerified": "Verify your email before signing in.";
};
"SignUp": {
"meta": {
"title": "Sign Up";
"description": "Create a new account";
};
"heading": "Create your account";
"hasAccountPrompt": "Already have an account?";
"signInLink": "Sign in";
"createAccountWithPassword": "Create Account with Password";
"firstNamePlaceholder": "First Name";
"lastNamePlaceholder": "Last Name";
"agreementPrefix": "By signing up, you agree to our";
"termsOfService": "Terms of Service";
"and": "and";
"privacyPolicy": "Privacy Policy";
"toastCreatingAccount": "Creating your account...";
"toastAccountCreated": "Account created successfully";
"errorEmailTaken": "Email already taken";
"errorEmailNotAllowed": "This email address cannot be used to register.";
};
"TeamInvite": {
"meta": {
"title": "Accept Team Invitation";
"description": "Accept an invitation to join a team";
};
"acceptingTitle": "Accepting Invitation";
"acceptingDescription": "Please wait while we process your team invitation...";
"errorTitle": "Invitation Error";
"errorDescriptionFallback": "Failed to process the invitation";
"errorAlreadyMember": "You are already a member of this team.";
"errorTeamLimitReached": "You've reached the maximum number of teams you can join.";
"errorExpiredOrRevoked": "The invitation may have expired or been revoked.";
"invalidLinkTitle": "Invalid Invitation Link";
"invalidLinkDescription": "The invitation link is invalid or has expired.";
"goToDashboard": "Go to Dashboard";
"notFoundTitle": "Invitation Not Found";
"notFoundDescription": "The team invitation you're looking for doesn't exist or has expired.";
"notFoundReasonsIntro": "This could be because:";
"notFoundReasonIncorrectUrl": "The invitation URL is incorrect";
"notFoundReasonRevoked": "The invitation has been revoked by the team admin";
"notFoundReasonExpired": "The invitation has expired";
"toastProcessing": "Processing your invitation...";
"toastAcceptError": "Failed to accept team invitation";
"toastAcceptSuccess": "You've successfully joined the team!";
"toastInvalidToken": "Invalid invitation token";
"errorUnexpected": "An unexpected error occurred while accepting the invitation";
};
"VerifyEmail": {
"meta": {
"title": "Verify Email";
"description": "Verify your email address";
};
"verifyingTitle": "Verifying Email";
"verifyingDescription": "Please wait while we verify your email address...";
"failedTitle": "Verification failed";
"failedDescription": "Failed to verify email";
"notFoundTitle": "Invalid Verification Link";
"notFoundDescription": "The verification link you clicked is invalid or has expired. This can happen if:";
"notFoundReasonExpired": "The link has expired (verification links are valid for 24 hours)";
"notFoundReasonAlreadyVerified": "You've already verified your email";
"notFoundReasonModified": "The link was modified or is incomplete";
"goToHome": "Go to Home";
"toastVerifying": "Verifying your email...";
"toastVerifySuccess": "Email verified successfully";
"toastVerifyFailed": "Failed to verify email";
"toastInvalidToken": "Invalid verification token";
"errorTokenNotFound": "Verification token not found or expired";
"requestDescription": "Enter your email address to request a verification link.";
};
};
"BillingPlatform": {
"title": "Usage and entitlements";
"description": "View this workspace’s abilities, balances, purchases, and usage history.";
"openHistory": "Usage and entitlements";
"backToBilling": "Back to billing";
"entitlements": "Effective abilities";
"balances": "Credits and quotas";
"grants": "Grants and expiry";
"usage": "Usage history";
"purchases": "Purchases";
"timeline": "Operation timeline";
"empty": "No records match these filters.";
"noEntitlements": "No additional abilities have been granted.";
"next": "Next page";
"reset": "Clear filters";
"apply": "Apply filters";
"stateFilter": "Status";
"allStates": "All statuses";
"resourceKind": "Resource type";
"resourceId": "Resource ID";
"from": "From (UTC)";
"until": "Before (UTC)";
"operation": "Operation";
"created": "Created";
"updated": "Updated";
"amount": "Amount";
"reserved": "Reserved";
"consumed": "Consumed";
"available": "Available";
"expires": "Expires";
"never": "No expiry";
"revision": "Revision {revision, number}";
"purchase": "Buy {name}";
"pendingNotice": "Payment or grants may still be pending. Returning from checkout does not confirm payment.";
"grantStatus": "{status, select, scheduled {Scheduled} pending {Pending grant} processing {Processing} retry_wait {Retry pending} blocked {Blocked} succeeded {Granted} canceled {Canceled} other {Unknown}}";
"reviewRequired": "This purchase needs a billing review.";
"grantPending": "Grant status";
"noPermission": "Your current role does not allow access to billing history.";
"disabled": "Billing is not configured for this deployment.";
"errorTargetInvalid": "Choose a valid workspace and resource.";
"errorResourceNotFound": "This resource is unavailable in this workspace.";
"errorTrustedUsageOnly": "Usage settlement is available only to trusted server code.";
"errorBillingDisabled": "Billing is not configured.";
"errorRequestConflict": "This request key was already used with different purchase details. Retry the original request.";
"errorPurchaseUnavailable": "This product is not currently available for purchase.";
"errorProviderUnavailable": "Checkout is temporarily unavailable. Retry with the same request key.";
"errorInvalidFilters": "The history filters or cursor are invalid.";
"errorCollectorMissing": "This operation has no registered server usage collector.";
"errorUsageInvalid": "The collected usage is invalid.";
"errorMeterUnavailable": "This meter is not available for the selected target.";
"status": "{status, select, reserved {Reserved} started {Running} reconciliation_required {Needs reconciliation} committed {Settled} released {Released} pending {Pending payment} paid {Paid} canceled {Canceled} refunded {Refunded} disputed {Disputed} scheduled {Scheduled} processing {Processing} retry_wait {Retry pending} blocked {Blocked} succeeded {Granted} active {Active} expired {Expired} revoked {Revoked} other {Unknown}}";
"kind": "{kind, select, feature {Feature} capacity {Capacity} period_quota {Periodic quota} credit {Credits} credit_grant {Credits} other {Entitlement}}";
"event": "{type, select, reserved {Reserved} started {Started} reconciliation_required {Reconciliation required} committed {Settled} released {Released} extended {Reservation extended} other {Billing update}}";
};
"Blog": {
"PostNotFound": {
"title": "Blog Post Not Found";
"description": "The blog post you're looking for doesn't exist or has been removed.";
"backToBlog": "Back to Blog";
};
};
"Common": {
"close": "Close";
"breadcrumb": "Breadcrumb";
"navigationLoading": "Loading page";
"cancel": "Cancel";
"copied": "Copied";
"copyFailed": "Could not copy to the clipboard";
"moreTags": "{count, plural, one {# more tag} other {# more tags}}";
};
"Dashboard": {
"Billing": {
"breadcrumbDashboard": "Dashboard";
"breadcrumbBilling": "Billing";
"title": "Billing";
"subtitle": "Manage your team's subscription and plan.";
"currentPlanTitle": "Current plan";
"planLabel": "Plan";
"statusLabel": "Status";
"renewsOn": "Renews on {date}";
"endsOn": "Access ends on {date}";
"trialEndsOn": "Free trial ends on {date}";
"statusActive": "Active";
"statusTrialing": "Trial";
"statusPastDue": "Past due";
"statusCanceled": "Canceled";
"statusIncomplete": "Incomplete";
"statusUnpaid": "Unpaid";
"statusPaused": "Paused";
"statusUnknown": "Unknown";
"cancelScheduled": "Your subscription will end at the end of the current billing period.";
"plansTitle": "Plans";
"plansSubtitle": "Choose the plan that fits your team.";
"seatsFeature": "{seats, plural, one {# seat} other {# seats}}";
"projectsFeature": "{projects, plural, one {# project} other {# projects}}";
"planContent": {
"free": {
"description": "The basics to try things out";
"features": string[];
};
"pro": {
"description": "For growing teams that need more";
"features": string[];
};
"enterprise": {
"description": "For organizations running at scale";
"features": string[];
};
};
"recurringPrice": "{interval, select, year {{price}<period>/yr</period>} other {{price}<period>/mo</period>}}";
"addonUnitPrice": "{interval, select, year {{price}<period>/yr each</period>} other {{price}<period>/mo each</period>}}";
"billingIntervalMonthly": "Monthly";
"billingIntervalYearly": "Yearly";
"yearlySaveBadge": "Save {percent, number}%";
"yearlyEquivalentNote": "{price}/mo, billed yearly";
"switchToYearly": "Switch to yearly billing";
"switchToMonthly": "Switch to monthly billing";
"billedYearly": "Billed yearly";
"billedMonthly": "Billed monthly";
"freePrice": "Free";
"currentPlanBadge": "Current plan";
"trialBadge": "{days, number}-day free trial";
"subscribe": "Subscribe";
"startFreeTrial": "Start {days, number}-day free trial";
"changeToPlan": "Switch to {plan}";
"cancelSubscription": "Cancel subscription";
"resumeSubscription": "Resume subscription";
"readOnlyNotice": "Only team admins can manage billing.";
"billingDisabledNotice": "Billing is not configured for this deployment.";
"checkoutDisabledNotice": "New purchases are temporarily unavailable. Existing subscriptions and payments continue to be processed.";
"paymentDialogTitle": "Subscribe to {plan}";
"completePaymentDialogTitle": "Pay for {plan}";
"securePaymentInfo": "Your payment is secure and encrypted. We use Stripe, a trusted global payment provider, to process your payment.";
"paymentDetailsInfo": "For your security, your payment details are handled directly by Stripe and never touch our servers.";
"processing": "Processing...";
"payNow": "Pay Now";
"startTrialAction": "Start free trial";
"trialPaymentNote": "You won't be charged today — your card is only verified. Your {days, number}-day free trial starts once it's confirmed, and the first payment is taken when the trial ends. Cancel anytime before then.";
"paymentFailed": "Payment failed";
"activating": "Activating your subscription…";
"subscriptionActive": "Your subscription is active.";
"completePaymentTitle": "Complete your payment";
"completePaymentDescription": "Your last payment needs confirmation to keep your subscription active.";
"pastDuePaymentDescription": "Your last payment failed. Pay the open invoice to get access again, or cancel the subscription.";
"completePayment": "Complete payment";
"confirmCancelTitle": "Cancel subscription?";
"confirmCancelDescription": "Your workspace keeps access until the end of the current billing period, then reverts to the Free plan.";
"confirmCancelNowDescription": "Your workspace loses paid access now and moves to the Free plan. You can subscribe again at any time.";
"subscriptionCanceled": "Your subscription is canceled.";
"confirmCancelAction": "Yes, cancel";
"errorStartCheckout": "Failed to start checkout";
"errorTrialUnavailable": "A free trial is not available for this workspace.";
"errorTrialPaymentMethodUnsupported": "This payment method can't be used for this plan. Choose a different payment method.";
"trialSetupPending": "Your bank is still verifying your payment method. Reload this page later to finish starting your free trial.";
"bankVerificationPending": "Your bank account needs verification before the payment can complete. Select \"Verify bank account\" and follow the steps. Your subscription starts when the payment completes.";
"verifyBankAccount": "Verify bank account";
"errorNoOpenPayment": "There is no payment to complete.";
"errorPaymentProvider": "Something went wrong with our payment provider. Please try again later.";
"errorNoClientSecret": "Could not start the subscription. Please try again.";
"errorPlanChangeRequiresPaidAccess": "Complete the pending payment before changing plans.";
"manageBilling": "Manage billing";
"manageBillingDescription": "Update your payment method, view invoices, and edit billing details in the Stripe customer portal.";
"errorBillingPortal": "Could not open the billing portal. Please try again.";
"addonsTitle": "Add-ons";
"addonsSubtitle": "Extend your plan with optional extras.";
"addonsRequirePaidPlan": "Add-ons require an active paid subscription.";
"addonContent": {
"extra-seats": {
"description": "Extra seats for your team beyond your plan's included limit.";
};
};
"addonActiveBadge": "{quantity, number} active";
"addonSeatsGrant": "{seats, plural, one {+# seat} other {+# seats}}";
"addonProjectsGrant": "{projects, plural, one {+# project} other {+# projects}}";
"addonDecrease": "Decrease quantity";
"addonIncrease": "Increase quantity";
"addonAdd": "Add to subscription";
"addonUpdate": "Update quantity";
"addonRemove": "Remove from subscription";
"addonUpdated": "Add-ons updated.";
"errorAddonUnavailable": "This add-on is not available.";
"errorAddonMaxQuantity": "You can have at most {max, number} of this add-on.";
};
"Teams": {
"logoAlt": "{name} logo";
"avatarAlt": "{name} avatar";
"metaTitle": "My Teams";
"metaDescription": "Manage your teams and collaborations";
"breadcrumb": "Teams";
"title": "My Teams";
"subtitle": "Manage your teams and collaborations";
"createTeam": "Create Team";
"emptyTitle": "You don't have any teams yet";
"emptyDescription": "Teams let you collaborate with others on projects and share resources.";
"createFirstTeam": "Create your first team";
"yourRole": "Your role:";
"noDescription": "No description provided";
"createNewTeam": "Create a new team";
"createMetaTitle": "Create Team";
"createMetaDescription": "Create a new team for your organization";
"createPageSubtitle": "Create a team to collaborate with others on projects and share resources.";
"teamNotFound": "Team Not Found";
"teamMetaTitle": "{name} - Dashboard";
"teamMetaDescription": "Team dashboard for {name}";
"accessDenied": "Access Denied";
"accessDeniedDescription": "You don't have permission to access team \"{name}\". Please contact the team owner to request access.";
"returnToTeams": "Return to Teams";
"inviteMembers": "Invite Members";
"seatLimitReached": "This team has reached its plan limit of {seats} seats. Upgrade the plan to add more members.";
"yourRoleLabel": "Your Role";
"memberRole": "Member";
"created": "Created";
"teamMembers": "Team Members";
"apiKeysTitle": "Team API keys";
"columnMember": "Member";
"columnEmail": "Email";
"columnRole": "Role";
"columnJoined": "Joined";
"columnInvited": "Invited";
"columnExpires": "Expires";
"columnStatus": "Status";
"columnAction": "Action";
"noMembersFound": "No members found";
"notJoined": "Not joined";
"statusActive": "Active";
"statusInactive": "Inactive";
"statusPending": "Pending";
"ownerCannotBeRemoved": "Team owners cannot be removed";
"fetchInvitationsError": "Failed to fetch pending invitations";
"joinedTeamSuccess": "You have successfully joined the team";
"acceptInvitationError": "Failed to accept invitation";
"pendingInvitationsTitle": "Pending Team Invitations";
"pendingInvitationsDescription": "You have been invited to join the following teams";
"invitedBy": "Invited by {name}";
"accepting": "Accepting...";
"accept": "Accept";
"formNameLabel": "Team Name";
"formNamePlaceholder": "Enter team name";
"formNameDescription": "A unique name for your team";
"formDescriptionLabel": "Description";
"formDescriptionPlaceholder": "Enter a brief description of your team";
"formDescriptionHelp": "Optional description of your team's purpose";
"toastCreating": "Creating team...";
"toastCreateSuccess": "Team created successfully";
"toastCreateError": "Failed to create team";
"inviteModalTitle": "Invite Team Member";
"inviteEmailLabel": "Email Address";
"inviteEmailPlaceholder": "colleague@example.com";
"sendInvitation": "Send Invitation";
"toastSendingInvite": "Sending invitation...";
"toastInviteSuccess": "Invitation sent successfully";
"toastInviteError": "Failed to invite user";
"removeMemberTitle": "Remove team member";
"removeMemberDescription": "Are you sure you want to remove {name} from this team? This action cannot be undone.";
"removeMember": "Remove member";
"removing": "Removing...";
"cannotRemoveMember": "Cannot remove member";
"cannotRemoveTooltip": "You cannot remove this member";
"toastRemoveSuccess": "Team member removed successfully";
"toastRemoveError": "Failed to remove team member";
"revokeInvitationTitle": "Revoke invitation";
"revokeInvitationDescription": "Are you sure you want to revoke the invitation for {email}? The invitation link will stop working immediately.";
"revokeInvitationFor": "Revoke invitation for {email}";
"revokeInvitation": "Revoke invitation";
"revokingInvitation": "Revoking...";
"toastRevokeInvitationSuccess": "Invitation revoked successfully";
"toastRevokeInvitationError": "Failed to revoke invitation";
"switcherNoTeam": "No Team";
"switcherTeamsLabel": "Teams";
"switcherNoTeams": "No teams available";
"switcherAddTeam": "Add team";
"toastUpdateSelectedTeamError": "Failed to update selected team";
"errorCreateLimit": "You have reached the limit of {max, number} teams you can create.";
"errorSlugGeneration": "Could not generate a unique slug for the team";
"errorCouldNotCreate": "Could not create team";
"errorGetTeams": "Failed to get user teams";
"errorInvalidRole": "Invalid team role";
"errorOwnerViaInvite": "Team owners cannot be assigned through invitations";
"errorRoleNotFound": "Team role not found";
"errorNoPermissionAssignRole": "You don't have permission to assign this role";
"errorTeamPermissionRequired": "You don't have the required permission in this team";
"errorCannotAssignPermissions": "You cannot assign a role with permissions you do not have";
"errorMembershipNotFound": "Team membership not found";
"errorCannotRemoveOwner": "Cannot remove the team owner";
"errorTeamNotFound": "Team not found";
"errorAlreadyMember": "User is already a member of this team";
"errorUserJoinLimit": "This user has reached the limit of {max, number} teams they can join.";
"errorCouldNotCreateInvitation": "Could not create invitation";
"errorInvitationNotFound": "Invitation not found";
"errorOwnerRequiredToRevokeInvitation": "Only the team owner can revoke invitations";
"errorInvitationExpired": "Invitation has expired";
"errorInvitationAlreadyAccepted": "Invitation has already been accepted";
"errorInvitationWrongEmail": "This invitation is for a different email address";
"errorNoAccountEmail": "Your account needs a verified email address to accept invitations";
"errorAlreadyOnTeam": "You are already a member of this team";
"errorJoinLimit": "You have reached the limit of {max, number} teams you can join.";
"errorMustBeLoggedIn": "You must be logged in to update your selected team";
"errorTeamNotFoundOrNotMember": "Team not found or you are not a member";
"errorUpdateSelectedTeam": "Failed to update selected team";
"errorGetPendingInvitations": "Failed to get pending team invitations";
"errorAcceptInvitation": "Failed to accept invitation";
"teamFallbackName": "Team";
"teamOwnerFallback": "Team Owner";
"roleOwner": "Owner";
"roleMember": "Member";
"roleGuest": "Guest";
"roleCustom": "Custom Role";
"renameTeam": "Rename Team";
"renameModalTitle": "Rename team";
"renameModalUrlNote": "The team's web address stays the same.";
"renameNameLabel": "Team Name";
"toastRenaming": "Renaming team...";
"toastRenameSuccess": "Team renamed successfully";
"toastRenameError": "Failed to rename team";
"errorInvitationEmailNotAllowed": "This email address cannot be used to register.";
};
"Workspace": {
"personalName": "Personal workspace";
"personalRole": "Just you";
"personalDescription": "Your projects and resources, with a subscription of your own.";
"sharedDescription": "Work with your team in this shared workspace. Its subscription and resources stay separate from your personal workspace.";
"billingDescription": "Manage your personal subscription and plan. Shared workspace subscriptions are billed separately.";
"historicalDescription": "Open and manage your existing shared workspaces. New collaboration is disabled.";
"switchWorkspace": "Switch workspace";
"switcherLabel": "Workspaces";
};
};
"DataTable": {
"columns": "Columns";
};
"Docs": {
"ApiErrors": {
"title": "API error codes";
"description": "Every failure from the public API is an RFC 9457 problem document. Its code member is stable and untranslated, so branch on the code rather than on the human-readable detail.";
"apiReferenceLink": "Back to the API reference";
"shapeTitle": "The problem document";
"shapeBody": "Responses use the application/problem+json content type and carry type, title, status, code, and detail. The type member links back to this page, anchored at the code. The detail member names the specific reason a call was refused — a full seat plan, an unknown role id — so it is what to read when deciding what to do next, while code stays the thing to branch on. When the edge supplies a ray id it is echoed as requestId, which is the value to quote in a support request, and validation failures add an errors array with one entry per rejected value.";
"codesTitle": "Codes";
"codesBody": "The HTTP status is derived from the code, so a client can rely on either. Treat an unrecognized code as a server error.";
"columnCode": "Code";
"columnStatus": "HTTP status";
"columnMeaning": "Meaning";
"codes": {
"INPUT_PARSE_ERROR": "The body, query, or path parameters failed schema validation. The errors array locates each rejected value and names the constraint it violated.";
"BAD_REQUEST": "The request was understood but is not valid in this context.";
"NOT_AUTHORIZED": "No credential was presented, or it is malformed, expired, revoked, or an API Key used while the API Key feature is disabled. The WWW-Authenticate header points at the resource metadata an OAuth client needs to start the connect flow.";
"FORBIDDEN": "The credential is valid but lacks the required scope, is a team-scoped key used outside its own team or on an account-level operation, its owner lacks the team permission this operation needs, or a plan limit such as the team's seat count blocks it. The detail says which.";
"NOT_FOUND": "The addressed resource does not exist, or is not visible to this credential.";
"CONFLICT": "The request conflicts with the current state of the resource.";
"PRECONDITION_FAILED": "An operation rule was not met, such as a live API Key limit or authenticated creation or scope changes while the API Key feature is disabled. The detail identifies the reason. Existing keys are preserved; authorized OAuth callers can still list or revoke them. Disabled API Key authentication returns 401 instead.";
"RATE_LIMITED": "Too many requests for this credential or IP address. Authenticated credentials allow {limit, number} requests per {windowInSeconds, number} seconds; failed authentication attempts use a separate per-IP limit. Wait the number of seconds given in retry-after.";
"INTERNAL_SERVER_ERROR": "Something failed on the server. Details are deliberately omitted; retry, and quote requestId if it keeps happening.";
"SERVICE_UNAVAILABLE": "A required service or authoritative API Key state is temporarily unavailable. API Key feature-state read failures block authentication, creation and scope changes. Retry with the same request key and parameters when the service is available.";
"PAYLOAD_TOO_LARGE": "The request body exceeds the allowed size. Reduce it before retrying.";
"UNSUPPORTED_MEDIA_TYPE": "Send the content type accepted by this endpoint.";
"notification_invalid_input": "Check the notification content, recipient and timestamps.";
"notification_target_not_allowed": "Choose an allowed business destination or leave the link empty.";
"notification_recipient_unavailable": "This user cannot receive the notification. Choose an eligible user.";
"notification_team_unavailable": "This team is unavailable. Choose an existing team.";
"notification_not_found": "The notification was not found or is unavailable to you.";
"notification_idempotency_conflict": "This request key belongs to different content or recipients. Recover the original request.";
"notification_request_expired": "This request has expired. Look up its original key to recover an earlier publication.";
"notification_snapshot_capacity_exceeded": "This recipient set exceeds the publication limit. Choose a smaller set.";
"notification_temporarily_unavailable": "Notifications are temporarily unavailable. Retry with the same request key and content.";
"EMAIL_INVALID_INPUT": "Check the mailbox input and pagination parameters.";
"EMAIL_INPUT_INVALID": "Check the email recipient, content and timestamps.";
"EMAIL_CURSOR_INVALID": "Keep the original filters with the next cursor, or restart without a cursor.";
"EMAIL_REPLY_ADDRESS_INVALID": "The stored reply address is invalid. Choose another contact method.";
"EMAIL_NOT_FOUND": "No email record exists with this id.";
"EMAIL_RECIPIENT_NOT_FOUND": "The selected user has no eligible verified email address.";
"EMAIL_REQUEST_CONFLICT": "This key belongs to a different email. Recover the original request.";
"EMAIL_RETRY_UNSAFE": "Inspect the original attempt and receipt before sending a separate message.";
"EMAIL_REPLY_UNAVAILABLE": "This message cannot be replied to in its current state.";
"EMAIL_CONTENT_EXPIRED": "Private email content has expired; metadata can remain available.";
"EMAIL_REQUEST_EXPIRED": "The first-submission window expired. Look up the original request key.";
"EMAIL_CONTENT_TOO_LARGE": "The email exceeds the content size limit. Reduce it before retrying.";
"EMAIL_PARSE_LIMIT": "The email exceeds the supported MIME or attachment limits.";
"EMAIL_FORBIDDEN": "This caller cannot access the requested email content or event.";
"EMAIL_CONTENT_UNAVAILABLE": "Private content is temporarily unavailable. Preserve the original request key.";
"EMAIL_STORAGE_UNAVAILABLE": "Private storage is temporarily unavailable. Preserve the original request key.";
"EMAIL_FROM_MISSING": "The sender address is not configured. Check email diagnostics.";
"EMAIL_SUPPORT_NOT_READY": "The support mailbox is not ready. Check email diagnostics.";
};
"fieldsTitle": "Field errors";
"fieldsBody": "An INPUT_PARSE_ERROR carries an errors array with one entry per rejected value. Each entry locates the value and names what was wrong with it: in says which part of the request it came from, using the same vocabulary as an OpenAPI parameter (body, query, path, header, cookie); pointer is an RFC 6901 JSON Pointer, so /scopes/1 addresses the second element and an empty string addresses the whole payload; code is a stable, untranslated identifier from the table below; and params carries the constraint that was violated, such as '{\"min\": 2}', when the code has one. Codes describe the shape of the failure rather than any user-facing copy, so they are safe to branch on.";
"fieldCodes": {
"required": "The value is absent. Send the member, or omit the request until you can.";
"invalid_type": "The value is of the wrong type. params.expected names the JSON Schema type the operation documents.";
"invalid_value": "The value is the right type but not one the operation accepts — a value outside an enumeration, or one rejected by a rule specific to this operation. The OpenAPI document lists the permitted values.";
"invalid_format": "The value does not match the format the member requires. params.format names it, such as email.";
"min_length": "The string or array is shorter than allowed. params.min is the minimum.";
"max_length": "The string or array is longer than allowed. params.max is the maximum.";
"min_value": "The number is below the allowed range. params.min is the minimum.";
"max_value": "The number is above the allowed range. params.max is the maximum.";
};
"retryTitle": "Retrying safely";
"retryBody": "429 and 5xx responses are worth retrying with backoff, honoring retry-after when it is present. Better still, pace off RateLimit-Remaining and RateLimit-Reset, which every response carries, and slow down before the limit is reached. Other 4xx codes will fail again unchanged and need a different request, a different credential, or a scope the credential does not yet hold.";
"meta": {
"title": "API error codes";
"description": "The stable error codes returned by the public REST API and the MCP server, with their HTTP statuses and what each one means.";
};
};
"ApiReference": {
"title": "API reference";
"description": "Browse public REST endpoints. Open an endpoint for its parameters, request examples and responses.";
"agentGuidance": "AI agents: use the Markdown directory at the same path with a .md suffix, then follow an endpoint link for its full reference. Every endpoint page also has a Markdown version. Use OpenAPI for client and tool generation or exact schema validation, and MCP at {mcpPath} for compatible clients.";
"oauthFlow": "OAuth 2.1 uses the authorization code flow with PKCE. Send users to {authorizationPath}. Exchange the code at {tokenPath}.";
"wireFormat": "Send an API key or OAuth access token as Authorization: Bearer TOKEN. Request bodies use {jsonContentType}. Errors use {problemJsonContentType}. Branch on code and read detail before the next action.";
"rateLimit": "Authenticated API requests are limited to {limit, number} requests per {windowInSeconds, number} seconds per credential. Every response carries RateLimit-Limit, RateLimit-Remaining, and RateLimit-Reset (seconds until the window resets); a 429 also includes retry-after.";
"markdownLink": "Open the Markdown API reference";
"specLink": "Open the OpenAPI document";
"authLink": "How authentication works";
"errorsLink": "Error codes";
"mcpLink": "Connect an AI agent over MCP";
"baseUrlLabel": "Base URL";
"copyBaseUrl": "Copy the base URL";
"endpointsLabel": "Endpoints";
"searchPlaceholder": "Filter endpoints, fields, and scopes...";
"clearFilters": "Clear the filter";
"allMethods": "All";
"resultCount": "{visible, number} of {total, number} endpoints";
"noResults": "No endpoint matches that filter.";
"scopeLabel": "Scope";
"anyScopeLabel": "Any credential";
"anyScopeDescription": "This endpoint needs a credential, but no particular scope.";
"mcpToolLabel": "MCP tool";
"operationIdLabel": "Operation";
"parametersLabel": "Parameters";
"requestBodyLabel": "Request body";
"requestLabel": "Request";
"responseLabel": "Response";
"errorResponsesLabel": "Error responses";
"errorResponsesHint": "Every failure is an RFC 9457 problem document whose <errors>code</errors> is stable and untranslated.";
"expandLabel": "Expand";
"exampleLabel": "Example";
"copyExample": "Copy the example payload";
"copyRequest": "Copy the request";
"anchorLabel": "Link to {operation}";
"required": "Required";
"optional": "Optional";
"nullable": "nullable";
"meta": {
"title": "API reference";
"description": "Browse the public REST API: endpoints, scopes, request and response schemas, and error codes.";
};
"playgroundLink": "Open Swagger";
"protocolDetails": "Authentication, formats and limits";
"backToDirectory": "Back to API directory";
};
"Auth": {
"title": "Authentication (API keys and OAuth)";
"description": "The REST API and the MCP server accept two kinds of bearer credential: an API key you create in settings, or an OAuth 2.1 access token an app receives after you approve it. Both resolve to an account, carry a set of scopes, and are re-checked against team permissions on every request.";
"apiReferenceLink": "Browse the API reference";
"mcpLink": "Connect an AI agent over MCP";
"keysTitle": "API keys";
"keysBody": "Create a key under Settings, choose its explicit scopes, and optionally give it an expiry date. Read and write are independent; neither grants another resource. A child key cannot outlive an expiring parent key. The secret is shown once and cannot be recovered; only its hash and display hints are retained. Send it as an Authorization bearer header. Keys have a recognizable prefix and checksum. When the API Key feature is disabled, key authentication returns 401; authenticated creation and scope changes return PRECONDITION_FAILED (409). Authorized OAuth callers can still list or revoke keys. A feature-state read failure returns 503 rather than enabling access.";
"teamKeysTitle": "Team keys";
"teamKeysBody": "A key can belong to a team instead of to you personally, created from the team's settings by a member allowed to manage API keys. A team key is confined to that one team: it can read and change that team, its members, its invitations, and its billing, and every other team is refused with a 403. It also cannot reach account-level operations — the account profile, sign-in sessions, creating a team, or managing API keys — which need a personal key. A key never grants more than its owner already has either: team permissions are evaluated on every request, so the key loses access the moment its owner does.";
"oauthTitle": "OAuth for apps and agents";
"oauthBody": "Third-party apps and agent clients use the OAuth 2.1 authorization code flow with PKCE. The client discovers the endpoints, sends you to a consent screen that lists exactly what it asks for, and receives an access token plus a refresh token once you approve. Trusted integrations should use a stable Client ID Metadata Document or an operator-issued client ID. Open dynamic registration remains available as a compatibility fallback; every generated client ID is reviewed separately and starts unverified.";
"scopesTitle": "Scopes";
"scopesBody": "Scopes are coarse, resource-level grants. They only ever narrow what the credential's owner can already do — they never add permission — and one catalog drives API keys, the consent screen, and the OpenAPI security schemes.";
"revocationTitle": "Revoking access";
"revocationBody": "Revoke a key, or an app's access, under Settings → API & MCP; revoking an OAuth grant also destroys the tokens issued under it. API Key authentication checks current database state, so requests authenticated after revocation or a scope update commits use that state. Requests already in flight may finish. OAuth grant cache invalidation can take time to propagate between locations. Disabling API Keys preserves their rows and can be reversed; revoke a compromised key permanently.";
"limitsTitle": "Rate limits and errors";
"limitsBody": "Authenticated REST requests and MCP tool calls share a limit of {limit, number} requests per {windowInSeconds, number} seconds per credential. Failed authentication attempts are limited separately per IP address; going over either limit returns 429 with a retry-after header. Every REST response states the bucket it was charged against in RateLimit-Limit, RateLimit-Remaining, and RateLimit-Reset, so a client can pace itself before being refused. Every failure is an RFC 9457 problem document whose code member is a stable identifier rather than translated prose, so scripts and models can branch on it.";
"meta": {
"title": "Authentication (API keys and OAuth)";
"description": "How to authenticate against the public REST API and the MCP server with an API key or an OAuth 2.1 access token, and what scopes mean.";
};
};
"MarkdownButton": {
"copyMarkdown": "Copy Markdown";
"moreOptions": "More options";
"openAsMarkdown": "Open as Markdown";
"llmsTxt": "llms.txt";
"download": "Download";
};
"Mcp": {
"title": "Connecting AI agents (MCP)";
"description": "The public API is also a remote MCP server, so any compatible agent client can use it as a set of tools. Every REST operation becomes one tool, derived from the same OpenAPI document this site publishes.";
"apiReferenceLink": "Browse the REST API reference";
"oauthTitle": "Option 1: sign in with OAuth";
"oauthBody": "Paste the endpoint URL into the client and it discovers the authorization server and opens a consent screen in your browser. Clients with a stable metadata-document identity use it directly; other compatible clients dynamically register as a fallback. You approve the requested scopes once, and the grant can be revoked under Settings → API & MCP. OAuth is the only option for hosted assistants with no bearer-token field.";
"apiKeyTitle": "Option 2: send an API key";
"apiKeyBody": "Create a key in your account settings, grant it only the scopes the agent needs, and have the client send it as an Authorization bearer header. The secret is shown once at creation. Command-line and editor clients support this; it needs no browser round trip, which makes it convenient for scripts and CI.";
"clientsTitle": "Per-client setup";
"toolsTitle": "Which tools an agent sees";
"toolsBody": "Tool listings are filtered by the credential: an operation whose scope the key or grant does not hold is never advertised, so an agent cannot even attempt it. Team permissions are checked again on every call, so revoking someone's membership removes their agent's access too. Failed calls come back with the API's stable error code rather than translated prose, which is what lets a model react to a missing scope or a rate limit.";
"authLink": "How authentication works";
"meta": {
"title": "Connecting AI agents (MCP)";
"description": "Connect Claude, ChatGPT, Cursor, and other agent clients to your account over MCP, with OAuth or an API key.";
};
};
"meta": {
"title": "Docs";
"description": "Guides and reference for setting up, building, and deploying the app.";
"groupDescriptionWithPreview": "{group} docs: {previews}.";
"groupDescription": "Browse documentation in {group}.";
"pageDescription": "Documentation for {title}";
"andMore": ", and more";
};
"Navigation": {
"heading": "Documentation";
"navAriaLabel": "Docs navigation";
"searchButton": "Search docs";
"browseDocs": "Browse docs";
"apiSection": "API and agents";
"machineSection": "For machines";
"llmsTxt": "llms.txt";
"openApiDocument": "OpenAPI document";
"apiReference": "API reference";
"apiErrors": "Error codes";
"mcpGuide": "MCP for AI agents";
"authGuide": "API authentication";
};
"Page": {
"docs": "Docs";
"sectionFallbackDescription": "Browse pages in this section.";
"section": "Section";
"noChildPages": "No public child pages are available in this section yet.";
"groupListName": "{group} documentation";
"onThisPage": "On This Page";
};
"Search": {
"placeholder": "Search docs...";
"searching": "Searching docs...";
"minChars": "Type at least {count, number} characters to search.";
"noResults": "No matching docs found.";
};
};
"Errors": {
"cmsDisabled": "CMS is disabled in this deployment. Change FEATURE_CMS_ENABLED and rebuild to enable it.";
"unexpected": "An unexpected error occurred";
"notAuthenticated": "Not authenticated";
"notAuthorized": "Not authorized";
"requiresBrowserSession": "This action is only available while signed in to the app in a browser";
"emailVerificationRequired": "Please verify your email first";
"userNotFound": "User not found";
"invalidInput": "Invalid input";
"tooManyRequests": "Too many requests. Please try again later.";
"rateLimitExceeded": "Rate limit exceeded. Try again in {minutes, plural, =1 {1 minute} other {# minutes}}.";
"pageErrorTitle": "This section could not be loaded";
"retry": "Try again";
"retrying": "Retrying…";
};
"Feedback": {
"title": "Send feedback";
"description": "Share a problem or suggestion. Your submission is complete once it is saved.";
"message": "Feedback";
"email": "Contact email (optional)";
"emailHint": "You can leave this blank. This address is unverified and independent of your account.";
"submit": "Submit feedback";
"submitting": "Submitting…";
"successTitle": "Feedback submitted";
"successDescription": "Your feedback has been saved. Thank you for sharing it.";
"another": "Send another feedback";
"unknown": "The result is uncertain. Keep this page open and retry with the same content.";
"identityChanged": "Your sign-in status changed. The previous result is uncertain; do not submit again as a different account.";
"retry": "Retry this submission";
"errorConflict": "This submission conflicts with an earlier attempt. Keep this page open; do not start another attempt automatically.";
"errorUnavailable": "Feedback is temporarily unavailable. Keep this page open and retry.";
"errorOrigin": "Feedback must be submitted from the same site.";
"errorPayload": "The feedback request is too large.";
"errorMedia": "Use a JSON request body.";
};
"GithubStars": {
"starTheRepo": "star the repo";
"stars": "stars";
"github": "GitHub";
"starAria": "Star the repo on GitHub";
"starAriaWithCount": "Star the repo on GitHub — {count, number} stars";
};
"Landing": {
"Cta": {
"titleLine1": "One command to clone.";
"titleLine2": "Yours to ship.";
"description": "Free and open source. No license fees, no attribution required. Fork it, rename it, and make it your own.";
"copy": "Copy";
"copyAriaLabel": "Copy clone command";
"starOnGithub": "Star on GitHub";
"exploreDemo": "Explore the demo";
};
"DeployTerminal": {
"windowTitle": "Build & release workflow (illustration)";
};
};
"LocaleSwitcher": {
"change": "Change language";
};
"Mcp": {
"title": "Connect an AI agent";
"description": "This account is reachable over the Model Context Protocol, so an agent can call the same operations you can — limited to the scopes you grant it.";
"docsCrossLink": "New to this? Read the <link>connecting AI agents guide</link>.";
"endpointLabel": "MCP endpoint";
"endpointHint": "Streamable HTTP. Most clients only need this URL.";
"oauthTab": "Sign in (OAuth)";
"apiKeyTab": "API key";
"oauthHint": "The client opens a browser window and you approve the requested scopes once. Nothing to copy, and you can revoke it later from the connected apps list under Settings → API & MCP.";
"apiKeyHint": "The client sends a key as a bearer token. Best for command-line and scripted clients.";
"placeholderNote": "Replace {placeholder} with a key created above.";
"freshKeyNote": "These snippets already contain your new key. They are shown only while this dialog is open.";
"copySnippet": "Copy";
"clientDocs": "Client docs";
"pasteUrl": "Paste this URL into the client's connector settings.";
"runCommand": "Run this command.";
"addToFile": "Add this to <code>{file}</code>.";
};
"Nav": {
"home": "Home";
"blog": "Blog";
"docs": "Docs";
"settings": "Settings";
"dashboard": "Dashboard";
"adminPanel": "Admin Panel";
"signIn": "Sign In";
"openMenu": "Open menu";
"loadingMenu": "Loading menu";
"pricing": "Pricing";
};
"Notifications": {
"title": "Notifications";
"unreadCount": "{count, plural, =0 {No unread notifications} one {# unread notification} other {# unread notifications}}";
"filters": "Notification filters";
"all": "All";
"unread": "Unread";
"read": "Read";
"emptyTitle": "You are all caught up";
"emptyDescription": "Your notifications will appear here.";
"emptyUnread": "You have no unread notifications.";
"markRead": "Mark as read";
"openTarget": "View related page";
"saving": "Saving…";
"next": "Next page";
"reload": "Reload";
"failure": "Unable to complete this request.";
"system": "System";
"account": "Account";
"team": "Team";
"adminTitle": "Manage notifications";
"adminDescription": "Publish a plain text notification and inspect completed publications.";
"compose": "Publish notification";
"composeHelp": "Write in the current page language. Recipients without a translation see this original text.";
"recipients": "Recipients";
"user": "Single user";
"all-users": "All users";
"userId": "User ID";
"teamId": "Team ID";
"fixedUser": "This publication is addressed only to user {userId}.";
"category": "Category";
"notificationTitle": "Title";
"body": "Message";
"preview": "Preview recipients";
"previewHelp": "This estimate does not reserve recipients. Eligibility is checked again during publication.";
"previewCount": "{count, number} eligible recipients at {observedAt}.";
"capacityExceeded": "This audience exceeds the publication limit. No partial publication is allowed.";
"publish": "Publish";
"working": "Working…";
"published": "Published to {count, number} recipients.";
"inspect": "View publication";
"recover": "Check original result";
"recoveryHelp": "If a response is lost, keep this draft and check the original result before starting another publication.";
"notConfirmed": "No committed publication was found for this key. This does not prove that an earlier publication never happened. Keep the original command for confirmation.";
"locked": "The submitted content is locked to preserve the original request.";
"newDraft": "New publication";
"newDraftTitle": "Start a new publication?";
"newDraftWarning": "The previous request may already have published. A new publication can send another notification to the same recipients.";
"cancel": "Keep current draft";
"records": "Publication records";
"noRecords": "No publications yet";
"noRecordsHelp": "Completed publications appear here after the atomic write succeeds.";
"publishedAt": "Published at";
"recipientCount": "Recipient count";
"details": "Details";
"back": "Back to notifications";
"requestKey": "Request key";
"requestedAt": "Requested at";
"expiresAt": "Expires at";
"source": "Source";
"actor": "Published by user";
"notificationId": "Notification ID";
"sourceLocale": "Original language";
"sendToUser": "Send notification";
"storageUnavailable": "This browser could not retain the draft. Keep this page open until the publication result is confirmed.";
"Errors": {
"notification_invalid_input": "Check the notification content, recipient and timestamps.";
"notification_target_not_allowed": "Choose an allowed business destination or leave the link empty.";
"notification_recipient_unavailable": "This user cannot receive the notification. Choose an eligible user.";
"notification_team_unavailable": "This team is unavailable. Choose an existing team.";
"notification_not_found": "The notification was not found or is unavailable to you.";
"notification_idempotency_conflict": "This request key belongs to different content or recipients. Recover the original request.";
"notification_request_expired": "This request has expired. Look up its original key to recover an earlier publication.";
"notification_snapshot_capacity_exceeded": "This recipient set exceeds the publication limit. Choose a smaller set.";
"notification_temporarily_unavailable": "Notifications are temporarily unavailable. Retry with the same request key and content.";
};
};
"OAuth": {
"metaTitle": "Authorize application";
"metaDescription": "Review and approve the access an application is requesting";
"title": "{app} wants access to your account";
"unknownApp": "An application";
"verifiedBadge": "Verified app";
"unverifiedBadge": "Unverified app";
"signedInAs": "Signed in as {email}.";
"switchAccount": "Switch account";
"unverifiedWarningTitle": "{app} has not been verified";
"unverifiedWarningBody": "Anyone can register an app under this name, and this one is asking to change your data, not just read it. Continue only if you started this yourself and trust the app.";
"permissionsTitle": "It will be able to:";
"permissionCount": "{granted, number} / {requested, number}";
"readGroup": "Read access";
"writeGroup": "Write access";
"noScopes": "No permissions were requested.";
"clampedScopes": "These requested permissions are not available to unverified apps and will not be granted: {scopes}";
"clientIdHostLabel": "Client ID hostname";
"clientIdLabel": "Client ID";
"redirectHostLabel": "Redirect URI hostname";
"localRedirectWarning": "Local redirect: this app receives the authorization code on this device. Continue only if you trust the application that opened this page.";
"grantCapWarning": "{count, plural, one {You have reached the limit of connected apps. Approving disconnects {apps}, the app you connected first.} other {You have reached the limit of connected apps. Approving disconnects {apps}, the apps you connected first.}}";
"approve": "Approve";
"deny": "Deny";
"toastDecisionError": "Could not complete the authorization";
"errorMissingRedirect": "The app did not provide a redirect address, so the request cannot be completed";
"invalidRequestTitle": "This authorization request is not valid";
"invalidRequestDescription": "The application sent an unknown client or a redirect address it has not registered. Go back to the app and start again.";
"adminVerifyTitle": "{app} is asking for administrative access";
"adminVerifyBody": "These permissions reach every account on this deployment, so they are only granted to an app someone has vouched for. Verifying marks {app} as verified for everyone here, not just for you.";
"adminVerifyButton": "Verify this app and allow administrative access";
"adminVerifyToastSuccess": "App verified. The administrative permissions below are now grantable.";
"adminVerifyToastError": "Could not verify this app";
"adminHintTitle": "This app was asking for administrative access";
"adminHintUnknownClient": "This deployment does not recognise the client, so the request was refused before any permission was considered. An agent client identified by a URL is only known once this server can fetch its metadata document, which fails on a host that blocks the request.";
"adminHintVerifyNext": "Administrative permissions additionally require the app to be verified. Once the client registers, verify it on the consent screen or at <code>{path}</code>, then start the connection again.";
};
"Pagination": {
"navAria": "Pagination";
"previous": "Previous";
"next": "Next";
"previousAria": "Go to previous page";
"nextAria": "Go to next page";
"morePages": "More pages";
};
"Promotion": {
"Admin": {
"loadingContext": "Loading verified Stripe account and available choices…";
"contextUnavailable": "Stripe account context is unavailable. Check billing configuration and retry.";
"contextIncomplete": "Some product choices could not be verified. Only verified products are listed.";
"eligibleProducts": "Eligible products (empty = all products)";
"parentCoupon": "Ready Coupon";
"advancedResource": "Advanced restrictions / import existing resource";
"contextWarnings": {
"product_limit": "The configured product list exceeds the supported limit.";
"product_unmapped": "A configured product has no current provider mapping.";
"product_unavailable": "A configured product could not be read.";
"product_mismatch": "A configured product does not match its verified price.";
};
"intendedRevision": "Intended published revision";
"saveBeforeResource": "Save this campaign draft first, then prepare its discount resource and bind it before publishing.";
"title": "Promotions";
"intro": "Campaigns, redemption codes, Stripe discounts and reward recovery.";
"campaigns": "Campaigns";
"codes": "Redemption codes";
"stripe": "Stripe resources";
"rewards": "Rewards";
"name": "Name";
"campaignId": "Campaign ID";
"rule": "Rule";
"ruleKey": "Stable rule key";
"kind": "Kind";
"startsUtc": "Starts at (UTC)";
"endsUtc": "Ends at (UTC, exclusive)";
"expiresUtc": "Reward window ends (UTC)";
"assetExpiresUtc": "Asset expires at (UTC)";
"campaignClaims": "Campaign claim cap (claims)";
"userClaims": "Per-user claim cap (claims)";
"userPeriodClaims": "Per-user period cap (claims)";
"budgetUnits": "Campaign budget (cost units)";
"rewardBudgetUnits": "Cost per reward (budget units)";
"verifiedOnly": "Verified accounts only";
"personalOnly": "Personal workspaces only";
"registeredAfter": "Account registered on or after (UTC, inclusive)";
"registeredBefore": "Account registered before (UTC, exclusive)";
"productConditionsUnavailable": "General product conditions require a checkout purchase. Remove any existing general product conditions before publishing this rule.";
"combinesWithReferral": "Combine with referral rewards";
"packageId": "Package ID";
"packageRevision": "Package revision";
"quantity": "Package quantity (units)";
"reward": "Reward";
"delaySeconds": "Delivery delay (seconds)";
"validitySeconds": "Reward window (seconds, optional)";
"productId": "Product ID";
"productRevision": "Product revision";
"addProduct": "Add eligible product";
"remove": "Remove";
"addRule": "Add rule";
"finiteSchedule": "Finite recurring rewards";
"interval": "Interval unit";
"every": "Every (interval units)";
"occurrences": "Occurrences (count)";
"endsAfterSeconds": "Stop after enrollment (seconds, optional)";
"checkInKind": "Check-in timing";
"calendarDay": "Calendar day";
"rolling": "Rolling interval";
"timeZone": "IANA time zone";
"intervalSeconds": "Rolling interval (seconds)";
"paymentWindowSeconds": "Payment attribution window (seconds)";
"firstPayments": "First eligible payments (count)";
"waitingSeconds": "Payment waiting period (seconds)";
"combinesWithDiscount": "Allow discounted payments";
"fixedPackage": "Fixed package";
"amountRatio": "Cash-to-package ratio";
"quantityNumerator": "Package quantity numerator";
"minorDenominator": "Cash denominator (minor currency units)";
"maximumQuantity": "Maximum package quantity per payment";
"budgetUnitsPerQuantity": "Budget units per package quantity";
"resourceOperationId": "Ready Stripe operation";
"sessionGraceSeconds": "Checkout grace (seconds, 1800–86400)";
"loadReadyResources": "Load ready resources";
"newCampaign": "New campaign";
"edit": "Edit draft";
"preview": "Validate preview";
"previewValid": "Draft rules and package references are valid. Nothing has been published.";
"saveDraft": "Save draft";
"publish": "Publish revision";
"publishConfirm": "Publish this draft as an immutable revision?";
"activateSchedule": "Activate / schedule";
"activateConfirm": "Enable the published revision within its UTC start and end window? A future start schedules admission.";
"pause": "Pause";
"end": "End";
"endConfirm": "End this campaign permanently? Existing committed rewards remain recoverable.";
"draftVersion": "Draft version";
"activeRevision": "Published revision";
"actions": "Actions";
"state": "State";
"refresh": "Refresh";
"loadMore": "Load more";
"saved": "Saved";
"failure": "The operation could not be completed.";
"refused": "Operation refused: {code}";
"invalid": "Check the highlighted fields, required references and rule limits.";
"notFound": "Record not found.";
"search": "Search";
"get": "Read record";
"newBatch": "Generate code batch";
"label": "Batch label";
"count": "Codes to generate (1–100)";
"batchMaximumClaims": "Batch aggregate claim cap";
"maximumClaims": "Claims per code (cap)";
"maximumUserClaims": "Claims per user per code (cap)";
"generateCodes": "Generate codes";
"issuanceHelp": "Save the original request before issuing codes. After an uncertain response, read by its exact key or explicitly replay. An exact refusal can be explicitly corrected using the same key. Reopening never issues codes.";
"issuanceStorageBlocked": "The saved request is corrupt or storage is unavailable. New issuance is blocked. Use a retained request key to read the original batch, or inspect batch history. Do not start a replacement for an unknown result.";
"issuanceOriginal": "Original request retained. Recovery preserves its key and body; explicit corrections keep this same key.";
"issuanceRequestKey": "Issuance request key";
"issuanceRead": "Read original batch";
"issuanceReplay": "Replay original request";
"issuanceNew": "Start another batch after reconciliation";
"issuanceCorrect": "Correct refused parameters";
"issuanceCorrectSubmit": "Submit correction with original key";
"issuanceRefusedAttempt": "This exact attempt was refused before issuance. You may explicitly correct its parameters using the same key. This does not cancel the key or prove that another caller has not issued it.";
"issuanceCorrectionLost": "The committed batch differs from the proposed correction. The correction did not take effect; inspect the actual original batch and differences below.";
"issuanceParameter": "Parameter";
"issuanceOriginalTerms": "Original submitted terms";
"issuanceCorrectedTerms": "Proposed correction";
"issuanceCommittedTerms": "Actual committed terms";
"issuanceNotRecorded": "Not recorded";
"issuanceAbsent": "No batch was found for this staff account and exact key. The original request may still be pending. Keep the original key and body; this does not authorize a replacement.";
"issuanceUnknown": "The original result is unresolved. Keep its key and body. Read again or explicitly replay the same request; do not issue a replacement.";
"batches": "Batches";
"batchId": "Batch ID";
"codeId": "Code ID";
"code": "Code";
"viewCodes": "View codes";
"searchBatches": "Find batches";
"searchCodes": "Find codes";
"getBatch": "Read batch";
"getCode": "Read code";
"disableBatchConfirm": "Disable every code in this batch for future redemption?";
"disableCodeConfirm": "Disable future redemption of this code?";
"newResource": "Prepare Stripe resource";
"accountId": "Stripe account ID";
"mode": "Account mode";
"testMode": "Test";
"liveMode": "Live";
"revisionId": "Fixed campaign/rule revision ID";
"requestKey": "Stable operation request key";
"coupon": "Coupon";
"promotion_code": "Promotion Code";
"discount": "Discount";
"basisPoints": "Basis points (10000 = 100%)";
"amountMinor": "Discount amount (minor currency units)";
"currency": "Currency (3-letter code)";
"duration": "Coupon duration";
"once": "Once";
"forever": "Forever";
"repeating": "Repeating";
"months": "Duration (months)";
"productIds": "Stripe product IDs (optional)";
"redeemByUtc": "Redeem by (UTC, optional)";
"couponResourceId": "Local ready Coupon operation ID";
"customerId": "Stripe customer ID (optional)";
"firstTimeTransaction": "First transaction only";
"minimumAmountMinor": "Minimum purchase (minor currency units, optional)";
"maxRedemptions": "Maximum redemptions (optional)";
"resourceLimitsHelp": "Blank optional limits are unrestricted. A minimum purchase requires its currency. 100 basis points = 1%; monetary values use minor currency units.";
"providerObjectId": "Stripe object ID (for import)";
"prepare": "Prepare locally";
"create": "Create in Stripe";
"createPrepared": "Create prepared resource";
"import": "Verify and import";
"providerWriteConfirm": "Run this provider operation for {account} in {mode} mode?";
"operationId": "Operation ID";
"sync": "Verify / sync";
"recover": "Recover original operation";
"disable": "Disable";
"disableConfirm": "Disable this resource for new discounts?";
"unknownHelp": "An unknown write must be reconciled using its original operation. Keep its request key; use Verify / sync or Recover original operation.";
"resourceResult": "Operation state: {status}";
"resourceDetails": "Resource details";
"desiredState": "Requested state";
"lastError": "Last error code";
"verifiedUtc": "Last verified (UTC)";
"minorUnits": "minor units";
"enabled": "Enabled";
"disabled": "Disabled";
"yes": "Yes";
"no": "No";
"targetUserId": "Beneficiary user ID (optional)";
"rewardId": "Reward ID";
"fulfillmentIds": "Original fulfillment IDs";
"retryOriginal": "Retry original reward";
"retryConfirm": "Retry the original persisted reward and fulfillment without changing its target, package or dates?";
"retryHelp": "Recovery reuses the original reward and fulfillment. Pending, expired or blocked outcomes remain visible; recovery does not create a new gift.";
"rewardResult": "Reward delivery state: {status}";
"assetState": "Asset state";
"kinds": {
"onboarding": "Welcome gift";
"referral_registration": "Referral registration";
"referral_payment": "Referral payment";
"check_in": "Check-in";
"redeem_package": "Package redemption";
"checkout_discount": "Checkout discount";
};
"intervals": {
"day": "Day";
"week": "Week";
"month": "Month";
"year": "Year";
};
"states": {
"draft": "Draft";
"active": "Active / scheduled";
"paused": "Paused";
"ended": "Ended";
};
"resourceStates": {
"prepared": "Prepared locally";
"writing": "Writing";
"unknown": "Unknown — reconcile";
"ready": "Ready";
"disabled": "Disabled";
"needs_attention": "Needs review";
};
"rewardStates": {
"pending": "Pending";
"processing": "Processing";
"succeeded": "Delivered";
"blocked": "Blocked";
"canceled": "Canceled";
};
"displayStates": {
"pending": "Pending";
"credited": "Credited";
"partially_reversed": "Partially reversed";
"reversed": "Reversed";
"expired": "Expired";
"blocked": "Blocked";
"canceled": "Canceled";
};
};
"Customer": {
"checkoutAutomaticDiscount": "Optional. Leave blank to let the server select eligible automatic offers.";
"checkoutDraftSaved": "The original code and request are saved for this tab. Retries keep the same purchase.";
"checkoutUnconfirmed": "The outcome is not confirmed. Retry the saved checkout; returning from payment does not grant benefits.";
"checkoutRecoveryOnly": "New checkout is unavailable. Only the saved original request can be retried; the server decides whether recovery is possible.";
"checkoutRetry": "Retry saved checkout";
"checkoutPriceCadence": "{interval, select, month {Monthly subscription} year {Yearly subscription} other {One-time purchase}}";
"checkoutTrial": "{days, plural, one {# trial day} other {# trial days}}";
"checkoutRecoveryTitle": "Saved checkout recovery";
"checkoutStorageUnavailable": "This tab cannot save or read checkout recovery. No new request was sent. Restore browser storage and retry.";
"checkoutDraftInvalid": "The saved checkout cannot be read safely. No new request was sent. Reconcile the original purchase before starting another.";
"viewCreditsAndBenefits": "View credits and benefits";
"orders": {
"title": "Order amounts";
"description": "Frozen checkout expectations and actual amounts for each separate payment.";
"expected": "Expected initial checkout";
"actual": "Actual payments";
"unrecorded": "Not recorded";
"noPayments": "No payment facts recorded.";
"gross": "Gross amount";
"discount": "Discount";
"beforeTax": "Total before tax";
"tax": "Tax";
"total": "Invoice total";
"credit": "Credit applied";
"cash": "Cash paid";
"refund": "Refunded";
"paidAt": "Paid at";
"disputed": "Disputed";
"minorUnits": "{amount} minor units (currency not recorded)";
"completeness": {
"unrecorded": "No monetary facts recorded";
"complete": "Recorded facts complete";
"review": "Needs reconciliation";
};
"paymentState": {
"pending": "Pending";
"paid": "Paid";
"free": "No payment due";
"failed": "Failed";
};
"discountState": {
"unrecorded": "Discount not recorded";
"none": "No discount";
"applied": "Discount applied";
"review": "Discount needs reconciliation";
};
"comparison": {
"unrecorded": "Expected comparison not recorded";
"match": "Matches expected checkout";
"mismatch": "Differs from expected checkout";
"not_comparable": "Separate payment; not comparable to initial checkout";
};
};
"discountCode": "Discount code";
"discountInitialPayment": "Initial payment: {amount}";
"title": "Promotions";
"description": "Your invitations, welcome gifts and personal rewards.";
"personalOnly": "Rewards belong to your personal workspace.";
"personalUnavailable": "Your personal workspace is not ready. Verify your account or try again later.";
"referralsTitle": "Invite friends";
"referralsDescription": "Only masked registration details are shown.";
"codeLabel": "Invitation code";
"shareLabel": "Invitation link";
"copy": "Copy link";
"copied": "Link copied";
"registered": "Registered";
"verified": "Verified";
"referralEmpty": "No invitations yet.";
"onboardingTitle": "Welcome gifts";
"onboardingDescription": "Welcome gifts do not require an invitation code.";
"noGift": "No welcome gift enrollment is recorded.";
"progress": "{succeeded, number} of {planned, number} deliveries completed";
"pendingCount": "{count, number} pending";
"blockedCount": "{count, number} need attention";
"canceledCount": "{count, number} canceled";
"nextDelivery": "Next delivery";
"endsAt": "Final reward window ends";
"startsAt": "Starts";
"checkInsTitle": "Check in";
"noCheckIns": "No check-in offers are currently available.";
"claim": "Check in";
"ready": "Available";
"lastClaim": "Last accepted";
"nextClaim": "Next check-in";
"redeemTitle": "Redeem a reward code";
"redeemDescription": "Discount codes are applied during checkout.";
"redemptionCode": "Reward code";
"redeem": "Redeem";
"accepted": "Accepted. Your reward delivery is tracked below.";
"failed": "Unable to complete this request. Try again.";
"rewardsTitle": "Reward history";
"rewardsDescription": "Delivery and expiry follow the original reward terms.";
"noRewards": "No rewards recorded.";
"package": "Reward package";
"quantity": "Quantity";
"state": "Status";
"window": "Dates";
"assetExpiry": "Asset expiry";
"rewardExpiry": "Reward window ends";
"noExpiry": "No expiry recorded";
"fulfillments": "Delivery records";
"more": "Next page";
"first": "First page";
"back": "Dashboard";
"admissionPending": "Awaiting welcome gift confirmation";
"admissionRejected": "Welcome gift was not admitted";
"admissionAccepted": "Gift enrolled";
"verify": "Verify account";
"unavailable": "Promotions are currently unavailable.";
"states": {
"pending": "Pending confirmation";
"credited": "Credited";
"partially_reversed": "Partially reversed";
"reversed": "Reversed";
"expired": "Expired";
"blocked": "Needs attention";
"canceled": "Canceled";
};
"failures": {
"disabled": "New participation is disabled.";
"unverified": "Verify your account first.";
"suspended": "This account is suspended.";
"target_mismatch": "This reward belongs to another personal workspace.";
"not_found": "This offer or code was not found.";
"not_active": "This offer is not active.";
"not_started": "This offer has not started.";
"ended": "This offer has ended.";
"not_eligible": "You are not eligible for this offer.";
"already_claimed": "Already accepted for this period.";
"request_conflict": "Retry with the original code and request key.";
"limit_reached": "The claim limit has been reached.";
"budget_exhausted": "This offer has no remaining reward budget.";
"not_ready": "This offer is not ready. Try again later.";
"invalid_input": "Check the code or selected offer.";
"revision_conflict": "This offer changed. Refresh and try again.";
};
};
};
"PublicSite": {
"Discovery": {
"notFoundLabel": "404 · Page not found";
"notFoundTitle": "We couldn't find that page";
"notFoundDescription": "The link may be out of date, or the page may have moved. Check the address or return to the homepage.";
"errorLabel": "Page unavailable";
"errorTitle": "Something went wrong";
"errorDescription": "We couldn't load this page. Try again, or return to the homepage to continue.";
"retry": "Try again";
"retrying": "Trying again…";
"home": "Go to homepage";
"helpDescription": "If this keeps happening, tell us what you were trying to do.";
"feedback": "Report a problem";
};
"Pricing": {
"billingPeriod": "Billing period";
"month": "Monthly";
"year": "Yearly";
};
};
"RestApi": {
"title": "Call the REST API";
"description": "The key is a bearer token for the HTTP API too. Every operation an agent can call is a plain REST endpoint, limited to the same scopes.";
"baseUrlLabel": "API base URL";
"snippetHint": "Try it. This identifies the credential and its granted scopes, and already contains your new key.";
"placeholderNote": "Replace {placeholder} with a key created above.";
"copySnippet": "Copy";
"referenceLink": "Browse the API reference";
"specLink": "OpenAPI document";
};
"Settings": {
"ApiKeys": {
"title": "API keys";
"description": "Keys let apps, scripts, and AI agents act on your behalf, limited to the scopes you grant. See the <link>API reference</link> for every endpoint they can call.";
"teamDescription": "Keys let apps, scripts, and AI agents act on this team, limited to the scopes you grant. A team key works only with this team, never with your account or your other teams. See the <link>API reference</link> for every endpoint they can call.";
"createButton": "Create key";
"createDialogTitle": "Create an API key";
"createDialogDescription": "The secret is shown once, right after it is created.";
"nameLabel": "Name";
"namePlaceholder": "e.g. Deployment script";
"scopesLabel": "Scopes";
"scopesSelectedCount": "{selected, number} of {total, number} selected";
"selectAllScopes": "Select all";
"clearAllScopes": "Clear all";
"expiryLabel": "Expires";
"expiryNever": "Never";
"expiryDays": "In {days, number} days";
"secretTitle": "Copy your API key";
"secretDescription": "This is the only time the secret is shown. Store it somewhere safe.";
"copySecret": "Copy key";
"secretDone": "I saved this key";
"emptyTitle": "No API keys yet";
"emptyDescription": "Create a key to connect an app, a script, or an AI agent.";
"createdLabel": "Created {date}";
"lastUsedLabel": "Last used {date}";
"lastUsedNever": "Never used";
"expiresLabel": "Expires {date}";
"expiresNever": "No expiry";
"editScopes": "Edit scopes";
"editScopesDialogTitle": "Edit this key's scopes";
"editScopesDialogDescription": "The key keeps its secret and its name. The scopes you leave selected replace the ones it has now, and the change applies immediately.";
"saveScopes": "Save scopes";
"savingScopes": "Saving…";
"revoke": "Revoke";
"revoking": "Revoking…";
"revokeConfirmTitle": "Revoke this key?";
"revokeConfirmDescription": "Anything using this key stops working. This action cannot be undone.";
"revocationDelayNote": "Saved grant changes and revocations apply to authentication that starts after the change. Requests already running may finish.";
"toastCreateSuccess": "API key created";
"toastCreateError": "Failed to create the API key";
"toastRevokeSuccess": "API key revoked";
"toastRevokeError": "Failed to revoke the API key";
"toastUpdateScopesSuccess": "API key scopes updated";
"toastUpdateScopesError": "Failed to update the API key scopes";
"errorScopesRequired": "Select at least one scope";
"errorInvalidScope": "Unknown scope";
"errorUserLimitReached": "You can have at most {max, number} active API keys";
"errorTeamLimitReached": "This team can have at most {max, number} active API keys";
"errorKeyNotFound": "API key not found";
"errorKeyNotEditable": "This key's scopes are managed where it was created, not here.";
"errorTeamKeyOtherTeam": "This key only works with team {teamId}.";
"errorTeamKeyAccountOnly": "This key only works with team {teamId}, not with account-level settings.";
"errorTeamKeyAccountScope": "A team key cannot hold account-level scopes: {scopes}";
"resourceLabel": "Resource";
"readLabel": "Read";
"writeLabel": "Write";
"readResource": "Read {resource}";
"writeResource": "Write {resource}";
"unsupportedAction": "N/A";
"independentGrants": "Read and write are independent. A key can only use permissions you currently have.";
"sensitiveGrant": "Sensitive: manage credentials. Select each grant explicitly.";
"selectBusinessScopes": "Select business scopes";
"clearBusinessScopes": "Clear business scopes";
"accountContext": "Account scope · Access is limited by your selected grants and current permissions across your workspaces.";
"teamContext": "Workspace: {team} · This key can only access this workspace.";
"creating": "Creating…";
"lostSecretRecovery": "If a key appears in the list but you did not receive its secret, revoke it and create a new one.";
"scopeChanges": "{added, number} grants added · {removed, number} grants removed";
"addedScopes": "Add: {scopes}";
"removedScopes": "Remove: {scopes}";
"noScopeChanges": "None";
"featureDisabled": "The platform has paused API keys. Existing keys may work again when enabled. You can still review and revoke them.";
"errorFeatureDisabled": "API keys are paused by the platform. Creating keys and changing grants are unavailable.";
"errorFeatureUnavailable": "API key availability could not be checked. Try again before creating a key or changing grants. You can still review and revoke existing keys.";
"capacityReached": "The limit of {max, number} active keys has been reached. Revoke an unused key before creating another.";
"rotationGuidance": "To rotate a key: create a replacement, update your tool, confirm it works, then revoke the old key.";
"activeListNote": "Only active keys appear here. Expired and revoked keys cannot be recovered.";
"revokeNamedDescription": "Revoke “{name}”? Tools using this key will lose access. This cannot be undone.";
};
"ConnectedApps": {
"title": "Connected apps";
"description": "Apps, AI agents, and MCP clients you have granted access to your account.";
"emptyTitle": "No connected apps";
"emptyDescription": "When you approve an app or connect an AI agent, it appears here.";
"unknownApp": "Unknown app";
"verifiedBadge": "Verified";
"unverifiedBadge": "Unverified";
"grantedLabel": "Connected {date}";
"revoke": "Revoke access";
"revoking": "Revoking…";
"revokeConfirmTitle": "Revoke this app's access?";
"revokeConfirmDescription": "The app loses access immediately and has to ask for your approval again.";
"toastRevokeSuccess": "Access revoked";
"toastRevokeError": "Failed to revoke access";
};
"Device": {
"deviceDescription": "{browserName} {browserVersion} on {deviceVendor} {deviceModel} {deviceType} ({osName} {osVersion})";
"unknownBrowser": "Unknown browser";
"unknownVersion": "Unknown version";
"unknownDevice": "Unknown device";
"unknownModel": "Unknown model";
"unknownType": "Unknown type";
"unknownOs": "Unknown OS";
};
"Language": {
"cardTitle": "Language";
"cardDescription": "Choose the language for your dashboard and account pages.";
};
"Nav": {
"settings": "Settings";
"overview": "Overview";
"profile": "Profile";
"security": "Security";
"sessions": "Sessions";
"apiMcp": "API & MCP";
"changePassword": "Change Password";
"toastSigningOut": "Signing out...";
"toastSignOutError": "Failed to sign out";
};
"Profile": {
"cardTitle": "Profile Settings";
"cardDescription": "Update your personal information and contact details.";
"firstNameLabel": "First Name";
"lastNameLabel": "Last Name";
"emailLabel": "Email";
"emailDescription": "This is the email you use to sign in.";
"saveButton": "Save changes";
"toastUpdating": "Updating profile...";
"toastUpdateSuccess": "Profile updated successfully";
"toastUpdateError": "Failed to update profile";
"errorUpdateFailed": "Failed to update profile";
};
"Security": {
"passkeysHeading": "Passkeys";
"passkeysSubheading": "Manage your passkeys for passwordless authentication.";
"registerButton": "Register Passkey";
"registering": "Registering...";
"unknownAuthenticator": "Passkey";
"deletePasskey": "Delete passkey";
"deletingPasskey": "Deleting…";
"deletePasskeyConfirmTitle": "Delete passkey?";
"deletePasskeyConfirmDescription": "This will remove this passkey from your account. This action cannot be undone.";
"emptyState": "No passkeys found. Add a passkey to enable passwordless authentication.";
"toastRegisterSuccess": "Passkey registered successfully";
"toastRegisterError": "Failed to register passkey";
"toastDeleteSuccess": "Passkey deleted";
"toastDeleteError": "Failed to delete passkey";
"errorPasskeyLimit": "You have reached the passkey limit for your account.";
"errorDeleteLastPasskey": "Add a password or link another sign-in method before deleting your last passkey.";
"loadingPasskeys": "Loading passkeys…";
"errorLoadPasskeys": "Could not load your passkeys. Try again.";
"retry": "Try again";
"errorFreshSessionRequired": "Sign in again before adding a passkey.";
"errorEmailNotVerified": "Verify your email before adding a passkey.";
"errorAlreadyRegistered": "This passkey is already registered. Choose another authenticator.";
"errorRegistrationCancelled": "Passkey registration was cancelled. Try again when you are ready.";
"connectedAccountsHeading": "Connected accounts";
"connectedAccountsDescription": "Link another account to use it when signing in.";
};
"Sessions": {
"metaTitle": "Sessions";
"metaDescription": "Manage your active sessions";
"unknownLocation": "Unknown location";
"currentSessionBadge": "Current Session";
"authenticatedWith": "Authenticated with {method}";
"authMethodPassword": "Password";
"authMethodPasskey": "Passkey";
"authMethodGoogleOauth": "Google";
"deleteSession": "Delete session";
"deletingSession": "Deleting…";
"deleteSessionConfirmTitle": "Delete session?";
"deleteSessionConfirmDescription": "This will sign out this device. This action cannot be undone.";
"toastDeleteSuccess": "Session deleted";
"toastDeleteError": "Failed to delete session";
"errorUnauthorized": "Unauthorized";
};
};
"Sidebar": {
"toggle": "Toggle Sidebar";
"groups": {
"platform": "Platform";
};
"nav": {
"dashboard": "Dashboard";
"teams": "Teams";
"billing": "Billing";
"promotions": "Promotions";
"settings": "Settings";
"profile": "Profile";
"security": "Security";
"sessions": "Sessions";
"apiMcp": "API & MCP";
"changePassword": "Change Password";
"adminPanel": "Admin Panel";
};
"user": {
"account": "Account";
"billing": "Billing";
"notifications": "Notifications";
"changeTheme": "Change theme";
"changeLanguage": "Change language";
"logOut": "Log out";
};
};
"ThemeSwitch": {
"toggle": "Toggle theme";
"system": "System default";
"light": "Light";
"dark": "Dark";
};
"Validation": {
"required": "This field is required";
"invalidString": "Please enter text";
"invalidNumber": "Please enter a number";
"invalidBoolean": "Please choose an option";
"invalidDate": "Please enter a valid date";
"invalidEmail": "Please enter a valid email address";
"invalidUrl": "Please enter a valid URL";
"invalidIconKey": "Please choose a valid icon";
"invalidObject": "Please provide a valid value";
"minLength": "Must be at least {min, number} characters";
"maxLength": "Must be {max, number} characters or less";
"passwordMinLength": "Password must be at least {min, number} characters";
"passwordMaxLength": "Password must be {max, number} characters or less";
"passwordsDoNotMatch": "Passwords do not match";
"emailRequired": "Email is required";
"emailMaxLength": "Email must be {max, number} characters or less";
"nameRequired": "Name is required";
"nameMaxLength": "Name must be {max, number} characters or less";
"teamNameRequired": "Team name is required";
"teamNameMaxLength": "Team name must be {max, number} characters or less";
"descriptionMaxLength": "Description must be {max, number} characters or less";
"urlMaxLength": "URL must be {max, number} characters or less";
"titleRequired": "Title is required";
"slugRequired": "Slug is required";
"sessionIdRequired": "Session ID is required";
"teamIdRequired": "Team ID is required";
"userIdRequired": "User ID is required";
"roleRequired": "Role is required";
"invitationTokenRequired": "Invitation token is required";
"invitationIdRequired": "Invitation is required";
"verificationTokenRequired": "Verification token is required";
"authorizationCodeRequired": "Authorization code is required";
"stateParameterRequired": "State parameter is required";
"invalidPage": "Invalid page";
"invalidLimit": "Invalid limit";
"limitMaxValue": "Limit cannot be greater than {max, number}";
"packageRequired": "Package is required";
"paymentIntentRequired": "Payment intent is required";
"invalidRegistrationResponse": "Invalid registration response";
"invalidAuthenticationResponse": "Invalid authentication response";
"scheduledStatusRequiresFutureDate": "Status must be 'scheduled' when publishedAt is set to a future date";
"scheduledRequiresFuturePublishDate": "A future publish date is required for scheduled entries";
"apiKeyNameRequired": "API key name is required";
"apiKeyNameMaxLength": "API key name must be {max, number} characters or less";
"apiKeyScopesRequired": "Select at least one scope";
"apiKeyInvalidScope": "Unknown scope";
"apiKeyInvalidExpiry": "Choose a valid expiry";
"apiKeyExpiryMaxDays": "Expiry cannot be more than {max, number} days";
"apiKeyIdRequired": "API key is required";
"invalidEmailPattern": "Enter an address, *@example.com, or *@*.example.com";
};
};
"Emails": {
"Common": {
"greeting": "Hi {username},";
"fallbackText": "If you're having trouble with the button above, copy and paste this URL into your browser:";
"footerText": "This is an automated message from {siteDomain}. Please do not reply to this email.";
};
"EmailVerification": {
"subject": "Verify your email for {siteDomain}";
"title": "Verify your {siteDomain} email";
"intro": "Thanks for signing up for {siteDomain}! We need to verify your email address to complete your registration. Please click the button below to verify your email address.";
"buttonLabel": "Verify Email Address";
"secondaryText": "This verification link will expire in {expirationHours, plural, =1 {1 hour} other {# hours}}. After that, you'll need to request a new verification email.";
"fallbackText": "If you didn't create an account on {siteDomain}, you can safely ignore this email.";
};
"PasswordReset": {
"subject": "Reset your password for {siteDomain}";
"title": "Reset your {siteDomain} password";
"intro": "We received a request to reset your password for your {siteDomain} account. Click the button below to choose a new password. For security reasons, this link will expire in 1 hour.";
"buttonLabel": "Reset Password";
"secondaryText": "If you didn't request this password reset, you can safely ignore this email. Your {siteDomain} account password will remain unchanged.";
"footerText": "This is an automated message from {siteDomain}. If you did not request this email, please ignore it or contact support if you have concerns.";
};
"TeamInvitation": {
"subject": "You've been invited to join a team on {siteDomain}";
"title": "You've been invited to join a team on {siteDomain}";
"greeting": "Hello,";
"intro": "{inviterName} has invited you to join the \"{teamName}\" team on {siteDomain}.";
"buttonLabel": "Accept Invitation";
"secondaryText": "This invitation was sent to {recipientEmail}. If you don't have an account yet, you'll be able to create one when you accept the invitation.";
"fallbackText": "If you didn't expect to receive an invitation to this team, you can safely ignore this email.";
};
};
"Footer": {
"legal": "Legal";
"company": "Company";
"social": "Social";
"termsOfService": "Terms of Service";
"privacyPolicy": "Privacy Policy";
"home": "Home";
"allRightsReserved": "All rights reserved.";
};
"Landing": {
"meta": {
"title": "xsaas";
"description": "xsaas brings your team, account, and subscriptions together on Cloudflare Workers.";
};
"Hero": {
"titleLine1": "Ship your SaaS";
"titleLine2": "to the";
"titleEdge": "edge";
"description": "A complete, production-ready starter for building SaaS apps on Cloudflare Workers. Auth, database, billing, email, and admin tooling are already wired up — clone it and deploy globally in minutes.";
"starOnGithub": "Star on GitHub";
"tryLiveDemo": "Try the live demo";
};
"Stack": {
"heading": "// the whole stack, already assembled";
"cloudflarePlatform": "Cloudflare platform";
"appFramework": "App framework";
};
"Features": {
"eyebrow": "// what's in the box";
"heading": "Skip the boilerplate. Build the product.";
"description": "Every undifferentiated part of a SaaS is already here and tested. Open the repo and start writing the code that only your product needs.";
"auth": {
"name": "Authentication, solved";
"description": "Email and password sign-in, sign-up, password reset, and sessions with Better Auth, plus passkeys, Google and GitHub OAuth, and optional OpenID Connect.";
};
"data": {
"name": "Database & email";
"description": "Drizzle ORM over Cloudflare D1, KV-backed sessions, and transactional email sent straight from the Worker.";
};
"edge": {
"name": "Deployed to the edge";
"description": "Ship to Cloudflare Workers and serve from 330+ cities with zero cold starts. One command pushes to production.";
};
"runtime": {
"name": "Modern runtime";
"description": "Next.js App Router and React Server Components running on Vinext and Vite for an instant dev loop.";
};
"billing": {
"name": "Billing built in";
"description": "Per-team Stripe subscriptions with an embedded Payment Element are wired up, so you can charge customers without starting from scratch.";
};
"ui": {
"name": "A real design system";
"description": "Tailwind CSS with Shadcn and Base UI components, dark mode, and responsive layouts ready to extend.";
};
"teams": {
"name": "Teams & admin";
"description": "Multi-tenant teams, role-based access, and an admin panel for managing users and content out of the box.";
};
"dx": {
"name": "Developer experience";
"description": "TypeScript end to end, Oxlint, a CMS for blog and docs, and GitHub Actions deployment you don't have to write.";
};
};
"Faq": {
"eyebrow": "// faq";
"heading": "Questions, answered";
"description": "Still curious? The README covers everything else, and issues are always open.";
"isFree": {
"question": "Is this template really free?";
"answer": "Yes, this template is completely free and <link>open source</link>! You can use it for both personal and commercial projects without any licensing fees. You can fork, copy, modify, and distribute it as you see fit without any restrictions and attribution.";
};
"featuresIncluded": {
"question": "What features are included?";
"intro": "The template includes a comprehensive set of features:";
"item1": "Authentication with email/password and forgot password flow";
"item2": "Database integration with Drizzle ORM and Cloudflare D1";
"item3": "Email service powered by Cloudflare Email Service";
"item4": "Modern UI components from Shadcn UI and Tailwind CSS";
"item5": "Form validations and error handling";
"item6": "Dark mode support";
"item7": "Responsive design";
"item8": "TypeScript throughout the codebase";
"item9": "Automated deployments with GitHub Actions";
"item10": "Captcha integration with Turnstile";
"item11": "SEO optimization with Next.js";
"item12": "And countless other features...";
};
"techStack": {
"question": "What's the tech stack?";
"intro": "The template uses modern and reliable technologies:";
"item1": "Next.js App Router with React Server Components through Vinext and Vite";
"item2": "TypeScript for type safety";
"item3": "Tailwind CSS and Shadcn UI for styling";
"item4": "DrizzleORM with Cloudflare D1 for database";
"item5": "Better Auth for email/password, passkeys, Google and GitHub OAuth, and optional OpenID Connect";
"item6": "Cloudflare Workers for serverless deployment";
"item7": "Cloudflare KV for session storage";
"item8": "Cloudflare Email Service for transactional email";
};
"deploy": {
"question": "How do I deploy my application?";
"intro": "Deployment is automated with GitHub Actions. You'll need to:";
"item1": "Create Cloudflare D1 and KV namespaces";
"item2": "Onboard your sending domain in Cloudflare Email Service";
"item3": "Enable Cloudflare Images for image optimization";
"item4": "Configure Turnstile for captcha";
"item5": "Add your Cloudflare API token to GitHub secrets";
"item6": "Push to the main branch";
"outro": "The deployment process is fully documented in the <link>GitHub repository</link>.";
};
"gettingStarted": {
"question": "What do I need to get started?";
"paragraph1": "You'll need a Cloudflare account (free tier is fine), Node.js installed locally, and basic knowledge of React and TypeScript. The template includes detailed documentation to guide you through the setup.";
"paragraph2": "You can also check out the <link>documentation</link> for more information.";
};
"roadmap": {
"question": "What are the upcoming features?";
"intro": "We have an exciting roadmap ahead! Planned features include:";
"item1": "Multi-language support (i18n)";
"item2": "Billing and payment processing";
"item3": "Admin dashboard";
"item4": "Email verification on sign up";
"item5": "Notifications system";
"item6": "Webhooks support";
"item7": "Team collaboration features";
"item8": "Real-time updates";
"item9": "Analytics dashboard";
};
"emailTemplates": {
"question": "How are email templates handled?";
"answer": "Transactional email templates are rendered by the app and sent through Cloudflare Email Service from the Worker.";
};
"customize": {
"question": "How do I customize the template?";
"intro": "Before deploying to production, you should:";
"item1": "Update project details in <code>src/constants.ts</code>";
"item2": "Modify the footer in <code>src/app/[locale]/_components/site-navigation/footer.tsx</code>";
"item3": "Optionally update the color palette in <code>src/design-system/themes/default.theme.css</code>";
};
"contribute": {
"question": "How can I contribute?";
"answer": "Contributions are welcome! Feel free to open issues, submit pull requests, or help improve the documentation on <link>GitHub</link>. The project follows standard open source contribution guidelines.";
};
};
};
"Legal": {
"Privacy": {
"meta": {
"title": "Privacy Policy";
"description": "Learn how we collect, use, and protect your data";
};
"title": "Privacy Policy";
"lastUpdated": "Last updated: {date}";
"informationWeCollect": {
"heading": "1. Information We Collect";
"body": "We collect information you provide directly to us, including but not limited to your name, email address, and any other information you choose to provide.";
};
"howWeUseInformation": {
"heading": "2. How We Use Your Information";
"intro": "We use the information we collect to:";
"item1": "Provide, maintain, and improve our services";
"item2": "Send you technical notices and support messages";
"item3": "Respond to your comments and questions";
"item4": "Protect against fraud and abuse";
};
"dataSecurity": {
"heading": "3. Data Security";
"body": "We take reasonable measures to help protect information about you from loss, theft, misuse and unauthorized access, disclosure, alteration, and destruction.";
};
"contactUs": {
"heading": "4. Contact Us";
"body": "If you have any questions about this Privacy Policy, please contact us at:";
"email": "Email: {email}";
};
"returnToHome": "Return to Home";
};
"Terms": {
"meta": {
"title": "Terms of Service";
"description": "Read our terms of service and usage agreement";
};
"title": "Terms of Service";
"lastUpdated": "Last updated: {date}";
"acceptanceOfTerms": {
"heading": "1. Acceptance of Terms";
"body": "By accessing and using this website, you accept and agree to be bound by the terms and provision of this agreement.";
};
"useLicense": {
"heading": "2. Use License";
"body": "Permission is granted to temporarily download one copy of the materials (information or software) on our website for personal, non-commercial transitory viewing only.";
};
"disclaimer": {
"heading": "3. Disclaimer";
"body": "The materials on our website are provided on an 'as is' basis. We make no warranties, expressed or implied, and hereby disclaim and negate all other warranties including, without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.";
};
"subscriptions": {
"heading": "4. Subscriptions and Payments";
"body1": "Paid plans are billed as recurring subscriptions per team. All payments are processed securely through Stripe, our payment processing partner, and renew automatically each billing period until canceled.";
"body2": "You can change or cancel your plan at any time from your team's billing settings. When you cancel, your team retains access until the end of the current billing period and is then moved to the Free plan. Prices and plan availability may change with prior notice.";
"body3": "Optional trial periods, where offered, are subject to the terms communicated at sign-up. Applicable taxes may be added at checkout depending on your location.";
};
"limitations": {
"heading": "5. Limitations";
"body": "In no event shall we or our suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on our website.";
};
"returnToHome": "Return to Home";
};
};
"OgImage": {
"blog": "Blog";
"docs": "Documentation";
"apiReference": "API Reference";
"legal": "Legal";
"account": "Account";
"tags": "Topics";
"authors": "Authors";
};
"PublicSite": {
"About": {
"meta": {
"title": "About";
"description": "A source-backed SaaS foundation on Cloudflare Workers, with accounts, workspaces, billing and an API you can adapt.";
};
"eyebrow": "About {siteName}";
"title": "A foundation for your next SaaS product.";
"description": "Start with working accounts, team workspaces, billing and developer access. Adapt the template to your product, your brand and the way you operate.";
"sourceAction": "Explore the source";
"docsAction": "Read the documentation";
"foundationTitle": "The groundwork is already connected.";
"foundationDescription": "These capabilities share application services, so the website and developer tools use the same rules. Available integrations depend on each deployment’s configuration.";
"features": {
"runtime": {
"title": "Built for Cloudflare Workers";
"description": "Next.js App Router patterns run through Vinext and Vite, with D1, KV and object storage for application data.";
};
"identity": {
"title": "Accounts and sessions";
"description": "Better Auth handles email and password access, passkeys and sessions, with Google and GitHub OAuth and optional OpenID Connect available when configured.";
};
"workspaces": {
"title": "Teams with boundaries";
"description": "Team workspaces, invitations, roles and permissions keep shared work separate from individual account settings.";
};
"billing": {
"title": "Billing with shared rules";
"description": "The billing catalog connects plans, entitlements and usage with Stripe-backed purchasing when payment integrations are configured.";
};
"api": {
"title": "Access for developers and agents";
"description": "A versioned REST API, OpenAPI reference, scoped credentials and MCP expose application services beyond the browser.";
};
"content": {
"title": "A localized public site";
"description": "English, Spanish and Chinese pages share the design system, with documentation and publishing capabilities for public content.";
};
};
"adaptTitle": "Make the template your own.";
"adaptDescription": "This is a starting point for a product you own and operate. A fork’s service promises, policies and support come from its operator.";
"steps": {
"define": {
"title": "Define the product and brand";
"description": "Choose the audience and core workflow. Replace the name, visual identity, public copy and policy details with your own.";
};
"configure": {
"title": "Connect only what you need";
"description": "Configure your Cloudflare resources and the login, email or payment providers your product uses. Review which capabilities are enabled.";
};
"operate": {
"title": "Review, deploy and maintain";
"description": "Review permissions and data handling, verify your user journeys, and establish real contact channels, monitoring and maintenance practices.";
};
};
"resourcesTitle": "Take a closer look.";
"resources": {
"security": {
"title": "Security and reporting";
"description": "Review implemented safeguards and the steps for reporting a vulnerability.";
};
"contact": {
"title": "Questions or feedback?";
"description": "Find the contact path and what to include in a useful report.";
};
};
};
"Changelog": {
"meta": {
"title": "Changelog";
"description": "Explore the template's existing capabilities and follow published blog posts through RSS.";
};
"eyebrow": "Product updates";
"title": "A clear starting point. Room to build.";
"description": "See what the template already provides, then follow the public blog for articles and updates published by this site's maintainers.";
"docsLink": "Explore the docs";
"timelineTitle": "The template baseline";
"timelineDescription": "This is a record of capabilities included in the codebase, not a history of dated product releases. Feature availability depends on the configuration of each deployment.";
"baseline": {
"badge": "Included in the template";
"title": "The foundation for a working SaaS";
"description": "Authentication, workspaces, billing, content and developer access share one application. Start with these capabilities and publish your own release notes as your product evolves.";
"identity": {
"title": "Accounts and authentication";
"description": "Better Auth provides email and password flows, passkeys and sessions, with Google and GitHub OAuth and optional OpenID Connect available when configured. API keys and OAuth support delegated access.";
"link": "Read the authentication guide";
};
"workspaces": {
"title": "Workspaces and billing";
"description": "Personal and shared workspaces connect permissions with billing. A common catalog describes products and entitlements, with checkout controlled by the site's configuration.";
"link": "Explore pricing and capabilities";
};
"developers": {
"title": "A public API and MCP";
"description": "REST operations, their reference documentation and MCP tools share operation declarations and authorization scopes. Use the guides to connect a client with the permissions it needs.";
"link": "Read the MCP guide";
};
"content": {
"title": "Content and administration";
"description": "Blog and documentation pages use a shared public content provider with CMS and repository MDX sources. Localized pages and administration tools support ongoing maintenance.";
"link": "Browse the documentation";
};
};
"subscribe": {
"title": "Follow the public blog";
"description": "The RSS feed contains up to {limit, number} of the latest published blog posts in this page's language. It is separate from the template baseline above.";
"feedLink": "Open RSS feed";
"instructions": "Copy the feed URL into your RSS reader. No email address or account is required.";
"blogLink": "Read the blog";
"disabledTitle": "Blog subscription unavailable";
"disabledDescription": "The blog collection is disabled for this deployment, so its RSS feed is unavailable. You can still explore the template's capabilities in the documentation.";
};
"feed": {
"title": "Public blog";
"description": "The latest published articles from the public blog.";
};
};
"Contact": {
"meta": {
"title": "Contact";
"description": "Send feedback, ask a question or find security reporting and troubleshooting guidance.";
};
"eyebrow": "Contact";
"title": "Start with a useful conversation.";
"description": "Share a question, a problem or an idea through the existing feedback form. You can submit without creating an account.";
"feedbackAction": "Open the feedback form";
"emailAction": "Send an email";
"optionsTitle": "Choose the right starting point.";
"optionsDescription": "A clear description helps the operator understand your request. The links below also cover questions you may be able to resolve yourself.";
"topics": {
"feedback": {
"title": "Ideas and product feedback";
"description": "Explain the task you were trying to complete and how the experience could work better for you.";
};
"help": {
"title": "Questions and problems";
"description": "Include the page, the visible error and the steps that led to it, with sensitive details removed.";
};
"security": {
"title": "Security concerns";
"description": "Use the security reporting guidance for suspected vulnerabilities. Keep exploit details out of public issues.";
};
};
"emailTitle": "Public contact email";
"fallbackTitle": "The feedback form is the contact channel.";
"fallbackDescription": "No public contact email is listed for this deployment. Use the form and include an email address if you would like a reply. No response time is guaranteed.";
"reportTitle": "Help make your message actionable.";
"reportDescription": "A short, specific report is often enough. Never include passwords, session cookies, API keys or payment details.";
"steps": {
"context": {
"title": "Describe the goal";
"description": "Tell us what you wanted to do, which page you used and what you expected to happen.";
};
"reproduce": {
"title": "Share what happened";
"description": "For a problem, add the steps, approximate time and exact visible error. Redact personal data and credentials.";
};
"reply": {
"title": "Leave a way to reply";
"description": "The form accepts an optional contact email. Without one, the operator may not be able to ask follow-up questions or reply.";
};
};
"resourcesTitle": "You may find the answer here.";
"resources": {
"docs": {
"title": "Documentation";
"description": "Read the available guides and developer reference.";
};
"security": {
"title": "Report a vulnerability";
"description": "Prepare a private security report with the right context.";
};
"status": {
"title": "Status and troubleshooting";
"description": "Understand the monitoring information available and how to investigate an issue.";
};
"privacy": {
"title": "Privacy information";
"description": "Review the published privacy policy before sending personal information.";
};
};
};
"Integrations": {
"meta": {
"title": "Integrations";
"description": "Connect agent clients through MCP, use the public REST API, or install a versioned workspace skill.";
};
"eyebrow": "Build and automate";
"title": "Connect the tools you already use";
"description": "Use the public MCP server for an agent, the REST API for your application, and a workspace skill for a repeatable workflow. All use the same live permissions.";
"mcpTitle": "Agent clients";
"mcpDescription": "Connect a Streamable HTTP client through OAuth, or use a scoped API key in a client that supports authorization headers.";
"mcpEndpoint": "MCP server";
"mcpLink": "MCP connection guide";
"restTitle": "REST API";
"restDescription": "Call the documented JSON operations from your application. Use the published OpenAPI document for request schemas and required scopes.";
"restEndpoint": "Public API base";
"restLink": "API reference";
"skillsTitle": "Product skills";
"skillsDescription": "Install a versioned workspace playbook. It guides an agent through real operations and leaves access with your configured credential.";
"skillDownload": "Workspace skill download";
"skillsLink": "Explore agent skills";
"copyEndpoint": "Copy connection or download URL";
"stepsTitle": "From connection to your first request";
"grantTitle": "Choose the access";
"grantBody": "Use OAuth consent, or create a scoped key in Settings → API & MCP. Start with teams:read. Choose a workspace-scoped key when the agent should operate on only one workspace.";
"connectTitle": "Register the connection";
"connectBody": "Choose your client below. For OAuth, register the server and complete browser consent. For an API key, replace the placeholder only in the client’s private configuration.";
"inspectTitle": "Check and read";
"inspectBody": "Ask the agent to call getCredential, then listTeams. The first reports effective access; the second returns only workspaces the credential can reach. Select a returned id before further calls.";
"permissionNote": "Scopes narrow the user’s existing access. Live membership and role checks still apply, and installing a skill does not grant permissions.";
"authLink": "Read the authentication guide";
"clientsTitle": "Set up your agent client";
"clientsBody": "Choose OAuth or an API key to see the setup instructions your client supports. The examples contain a placeholder, never a working credential. Keep API keys out of chat and shared files.";
"contractTitle": "One public contract";
"contractBody": "The API reference and MCP tools come from the same OpenAPI operations. Discover the connected server’s current tools and schemas before calling; deployments can curate their tool names.";
"openApiLink": "Open the OpenAPI JSON";
};
"Navigation": {
"product": "Product";
"pricing": "Pricing";
"integrations": "Integrations";
"skills": "Agent skills";
"changelog": "Changelog";
"api": "API reference";
"swagger": "Swagger UI";
"about": "About";
"contact": "Contact";
"status": "Service status";
"security": "Security";
"description": "A connected foundation for accounts, teams, billing and agent workflows. Explore the product, understand the boundaries and build your next service.";
};
"Pricing": {
"meta": {
"title": "Pricing";
"description": "Compare current plans, billing periods and workspace benefits. Review available purchases or contact us about an offer.";
};
"eyebrow": "Plans & pricing";
"title": "Choose the capacity you need.";
"description": "Compare the current offers, see what each includes, and continue to your workspace to review billing.";
"signIn": "Sign in to billing";
"contactAction": "Contact us";
"plans": "Subscription plans";
"categories": {
"free": "Free plan";
"subscription": "Subscription";
"addon": "Add-on";
"one_time": "One-time purchase";
};
"included": "Included";
"capacity": "{amount, number} included";
"additional": "+{amount, number} per unit";
"quota": "{amount, number} per {interval, select, day {day} month {month} year {year} other {period}}";
"credits": "{amount, number} credits {interval, select, once {once} month {per month} year {per year} other {per grant}}";
"creditExpiry": "{expiry, select, never {These credits do not expire.} grant_period_end {Unused credits expire at the end of their grant period.} after_days {Unused credits expire after {days, plural, one {# day} other {# days}}.} other {Check the grant terms before purchase.}}";
"addonsEyebrow": "Room to grow";
"addonsTitle": "Add capacity when you need it.";
"addonsDescription": "Add-ons increase specific benefits. They are listed separately from base plans; review eligibility and quantity in workspace billing.";
"offerDescription": "Review the included benefits and billing terms below.";
"freePeriod": "no subscription charge";
"once": "one-time";
"pricePeriod": "/ {interval, select, month {month} year {year} other {period}}";
"perUnit": "Price for one add-on unit.";
"billedYearly": "The displayed amount is billed annually, in one payment.";
"quantityLimit": "Up to {maximum, number} units per purchase.";
"reviewBilling": "Review billing options";
"startFree": "Create a free account";
"freeNote": "Start with the included baseline benefits.";
"checkoutNote": "Sign in and review the workspace and terms before paying.";
"unavailableNote": "Online purchase is unavailable for this offer. Contact us to ask about availability.";
"comparisonTitle": "Compare the included benefits.";
"comparisonDescription": "The same plan benefits are shown here side by side. Add-ons and one-time purchases are listed separately.";
"benefit": "Benefit";
"notIncluded": "Not included";
"scopeNote": "These are the benefits of one product unit. Your workspace may also have active add-ons or separately granted benefits. Capacity limits describe entitlements; available application features depend on this deployment.";
"oneTimeTitle": "One-time purchases";
"oneTimeDescription": "These purchases do not create a recurring subscription. Check each offer for credit expiry and included benefits.";
"billingDisabledTitle": "Online billing is not available here.";
"billingDisabledDescription": "You can compare the published offers, but this site is not accepting online purchases.";
"checkoutPausedTitle": "New purchases are currently paused.";
"checkoutPausedDescription": "You can still compare offers. Existing customers can sign in to review billing and manage their subscription.";
"emptyTitle": "No public offers are listed.";
"emptyDescription": "Contact us to ask about available plans and purchasing options.";
"faqEyebrow": "Before you choose";
"faqTitle": "Billing, explained.";
"faqDescription": "A few details to help you choose the right offer and understand the next step.";
"faq": {
"billing": {
"question": "How do I purchase a plan?";
"answer": "When online purchase is available, continue to billing and sign in. Review the workspace, offer and payment terms before confirming. If a purchase is unavailable, use the contact link to ask about availability.";
};
"workspace": {
"question": "Does a plan cover every workspace?";
"answer": "Billing belongs to a workspace. Your personal workspace and any shared workspaces have separate subscriptions and benefits. The billing page opens your selected workspace; confirm it before making a purchase.";
};
"addons": {
"question": "How do add-ons and one-time purchases differ?";
"answer": "Add-ons provide extra benefits alongside a base plan. Their recurring charges and quantity are shown separately. One-time purchases have no recurring subscription charge; their benefits may have expiry rules. Only currently offered products appear on this page.";
};
"trial": {
"question": "Is a free trial guaranteed?";
"answer": "No. A displayed trial length belongs to that offer. Trial availability is confirmed in the signed-in billing flow and depends on account eligibility. Review the terms there before starting.";
};
"access": {
"question": "When do paid benefits become available?";
"answer": "Paid access follows the payment and subscription state recorded by the billing service. Returning from payment alone does not activate benefits. Review the status in workspace billing and contact us if access needs attention.";
};
};
"trial": "{days, plural, one {#-day trial for eligible accounts} other {#-day trial for eligible accounts}}";
"additionalQuota": "+{amount, number} per {interval, select, day {day} month {month} year {year} other {period}} per unit";
};
"Security": {
"meta": {
"title": "Security";
"description": "Review implemented account, session and API safeguards and learn how to report a suspected vulnerability.";
};
"eyebrow": "Security";
"title": "Understand the safeguards. Know how to report.";
"description": "Security starts with controls you can inspect in the source. This page explains the template’s implemented protections and how to send a suspected vulnerability to the operator.";
"reportAction": "Report a security issue";
"authAction": "Read the authentication guide";
"controlsTitle": "Protections in the application.";
"controlsDescription": "These describe implemented mechanisms, not a certification or a guarantee about every deployment. Optional providers and protections depend on configuration.";
"controls": {
"passwords": {
"title": "Password hashing";
"description": "Passwords are stored as salted PBKDF2-SHA-256 hashes with 100,000 iterations.";
};
"passkeys": {
"title": "Passkey authentication";
"description": "WebAuthn provides passkey registration and sign-in, offering an alternative to a password for supported devices.";
};
"sessions": {
"title": "Managed sessions";
"description": "The authentication cookie is HttpOnly and SameSite=Lax, with Secure on HTTPS. Account settings provide session visibility and revocation.";
};
"authorization": {
"title": "Server-side permissions";
"description": "Team membership and permissions gate workspace operations. Administrative functions have separate authorization checks.";
};
"credentials": {
"title": "Scoped developer credentials";
"description": "API keys are hashed and their secrets are shown once. Scopes, revocation and OAuth consent constrain developer and agent access.";
};
"validation": {
"title": "Validation and abuse controls";
"description": "Bounded request schemas and rate limits protect application entry points. Turnstile adds bot checks when configured and enabled.";
};
};
"reportTitle": "Report a suspected vulnerability privately.";
"reportDescription": "Use accounts and data you control to demonstrate an issue. Stop if testing would expose another person’s information or disrupt the service.";
"steps": {
"prepare": {
"title": "Prepare a minimal report";
"description": "Include the affected page or endpoint, reproduction steps, expected and actual behavior, and likely impact. Remove secrets and unrelated personal data.";
};
"send": {
"title": "Use the reporting channel";
"description": "Use the report button above. If it opens the feedback form, identify the message as a security report and include a contact email for follow-up.";
};
"coordinate": {
"title": "Coordinate before publishing";
"description": "Keep exploit details private while the operator reviews the report. There is no published response-time or bounty commitment on this page.";
};
};
"channelTitle": "Security reporting email";
"fallbackTitle": "Use the feedback form for an initial report.";
"fallbackDescription": "No dedicated security email is configured. The feedback form sends your message to the operator rather than publishing it. It is not an encrypted disclosure channel; begin with a minimal summary and contact details.";
"scopeTitle": "What these statements cover.";
"scopeDescription": "The source describes the template’s mechanisms. A derived product’s configuration, hosting practices, data retention and security obligations remain the operator’s responsibility. This page makes no audit, certification, uptime or compliance claim.";
"resources": {
"source": {
"title": "Inspect the source";
"description": "Review the implementation and the configuration that controls optional integrations.";
};
"auth": {
"title": "API authentication";
"description": "Understand credentials, scopes, expiry and revocation.";
};
"mcp": {
"title": "Agent access";
"description": "Connect an MCP client with the permissions your workflow needs.";
};
"privacy": {
"title": "Privacy policy";
"description": "Review the operator’s published information about handling personal data.";
};
};
};
"Skills": {
"meta": {
"title": "Agent skills";
"description": "Inspect and download a versioned workspace operations skill with real API permissions and installation instructions.";
};
"eyebrow": "For agents";
"title": "Give your agent a workspace playbook";
"description": "Download focused instructions for the public API and MCP server. Each skill explains what it can do, which permissions it needs, and how to handle a request safely.";
"integrationsLink": "Connect an agent";
"formatNote": "These are public product skills in the Agent Skills directory format: a named folder containing SKILL.md. The download URL is a distribution link, not a universal HTTP skill discovery standard.";
"version": "Version {version}";
"formatLabel": "SKILL.md";
"workspaceTitle": "Workspace operations";
"workspaceDescription": "Inspect the current credential, find a workspace, read its details and members, and rename its display name when the user authorizes that change.";
"permissionsTitle": "Read permissions";
"readPermissions": "Workspace details need teams:read. Reading members also needs members:read; skip that call when it is not needed.";
"optionalPermissionTitle": "Optional rename permission";
"writePermission": "Renaming needs teams:write and the live edit_team_settings permission. It preserves the workspace slug and existing links. An exact rename already authorized by the user does not need another confirmation.";
"accessNote": "A skill grants no access. OAuth consent or an API key must provide the scopes, and workspace membership and role checks still apply. A workspace-scoped key stays within that workspace.";
"download": "Download SKILL.md";
"authLink": "Authentication and scopes";
"installTitle": "Install and use";
"installConnect": "Connect your agent to MCP or configure a public API credential using the connection guide.";
"connectionGuide": "Open the guide";
"installSave": "Save the file into a folder named workspace-operations, keeping the filename SKILL.md. The command below creates that folder under .agents/skills in your current project.";
"installReview": "Read the file before enabling it. Start with read access and add write access only when you need a rename.";
"installActivate": "Follow your client’s skill activation instructions, then ask it to use {skill} to list your workspaces or inspect a selected one.";
"commandLabel": "Save the local skill folder";
"copyCommand": "Copy skill installation command";
"directoryNote": "Skill directories differ by client. If your client uses another directory, move this folder to its documented location. Clients without local skill support can read the file as instructions, but do not install skills by receiving its URL.";
"urlLabel": "Public download URL · pinned version";
"copyUrl": "Copy public skill download URL";
"previewTitle": "Read the full skill before downloading";
"previewNote": "The machine instruction document is in English. This preview and the download contain the same version and instructions.";
};
"Status": {
"meta": {
"title": "Status and troubleshooting";
"description": "Understand available status information, the limits of the Worker liveness probe and practical troubleshooting steps.";
};
"eyebrow": "Service information";
"title": "A clear view of what is known.";
"description": "Find the status information available for this deployment and the next steps when something does not work. A responding page alone does not establish service health.";
"externalAction": "Open the status service";
"reportAction": "Report a problem";
"externalTitle": "Status updates are published separately.";
"externalDescription": "Use the linked status service for its published monitoring and incident information. This page does not fetch or independently verify that information.";
"unmonitoredTitle": "Live service status is not available here.";
"unmonitoredDescription": "No external status service is configured. This page cannot confirm availability, dependency health or uptime, and it does not maintain an incident history.";
"probeTitle": "What the Worker probe tells you.";
"probeDescription": "The application exposes a small liveness endpoint. You can open its raw response as one clue when investigating a connection problem.";
"probeScopeTitle": "A response from the Worker, with a limited scope";
"probeScopeDescription": "A successful response means the Worker can answer that request. It does not check the database, KV, storage, sign-in, email, payments or external providers. It is not an end-to-end health check.";
"probeAction": "Open the liveness response";
"helpTitle": "When something goes wrong.";
"helpDescription": "Use the information already visible in the app. Avoid repeating actions that may create a payment or another durable change.";
"steps": {
"retry": {
"title": "Check the current result";
"description": "For a page that did not load, check your connection and reload once. After an uncertain payment or submission, check its recorded result before trying again.";
};
"access": {
"title": "Check access and credentials";
"description": "For access errors, confirm you are signed into the intended account and workspace. For API calls, check credential expiry and required scopes in the authentication guide.";
};
"report": {
"title": "Send a specific report";
"description": "Include the time and time zone, affected page, visible error and reproduction steps. Add a request identifier if one is shown, and remove credentials and personal data.";
};
};
"resourcesTitle": "Continue investigating.";
"resources": {
"auth": {
"title": "Authentication guide";
"description": "Check how credentials, permissions and revocation affect access.";
};
"api": {
"title": "API reference";
"description": "Compare the request you sent with the documented operation.";
};
"contact": {
"title": "Contact and feedback";
"description": "Find the existing form and guidance for a useful support request.";
};
"security": {
"title": "Security reporting";
"description": "Use the reporting steps if the problem may be a vulnerability.";
};
};
};
"Swagger": {
"meta": {
"title": "API playground";
"description": "Explore the public API in Swagger UI and explicitly try GET and HEAD requests using the same OpenAPI document as the API reference.";
};
"title": "Explore the API, then try a request";
"description": "Browse endpoints, parameters and response schemas in Swagger UI. This playground uses the same public OpenAPI document as the API reference.";
"reference": "Read the API reference";
"download": "Download OpenAPI JSON";
"requestTitle": "Before you send a request";
"requestBody": "Only GET and HEAD operations can be tried here. Open an operation, select Try it out, review its parameters, then select Execute. Requests go to this site and use the API's normal permissions and rate limits.";
"credentialsBody": "For protected endpoints, enter a scoped API key or an existing access token in the bearer field under Authorize. Nothing is prefilled or saved. Cookies are not sent; closing the browser panel clears its credentials.";
"authentication": "Read the authentication guide";
"browserTitle": "Public API browser";
"browserBody": "Open Swagger when you are ready. Its interface and API descriptions use upstream English; this page's guidance follows your language.";
"fallback": "The API reference and OpenAPI download remain available if the interactive browser cannot load.";
"frame": {
"open": "Open Swagger";
"close": "Close browser and clear credentials";
"idle": "The interactive browser has not been loaded.";
"loading": "Loading the browser and public API document…";
"ready": "Ready. Requests run only when you select Execute.";
"failed": "The interactive browser could not load";
"failureBody": "A browser asset or the API document may be unavailable. Retry, read the API reference, or download the OpenAPI JSON using the links above.";
"retry": "Retry loading Swagger";
"title": "Swagger UI public API browser";
};
};
};
"Server": {
"mailOutbound": {
"invalid": "Invalid email request";
"conflict": "This request key was already used for different content";
"retired": "The original request has expired";
"unavailable": "Email service is unavailable";
"notFound": "Email not found";
"expired": "This request has expired";
};
};
}

export type StaticMetadataNamespace = "Blog.ListPage.meta"
  | "Blog.ListPage"
  | "Blog.Authors.meta"
  | "Blog.Authors"
  | "Blog.Tags.meta"
  | "Blog.Tags"
  | "Client.Admin.Analytics"
  | "Client.Admin.Billing.WorkbenchConsole"
  | "Client.Admin.BlockedEmails"
  | "Client.Admin.CmsTools.Media"
  | "Client.Admin.CmsTools.IconPicker"
  | "Client.Admin.Cms"
  | "Client.Admin.Config.features.googleLogin"
  | "Client.Admin.Config.features.turnstile"
  | "Client.Admin.Config.features.billing"
  | "Client.Admin.Config.bindings"
  | "Client.Admin.Config"
  | "Client.Admin.CustomerApiKeys"
  | "Client.Admin.DatabaseScenarios.team-members"
  | "Client.Admin.DatabaseScenarios.scheduled-jobs"
  | "Client.Admin.DatabaseScenarios.billing-balances"
  | "Client.Admin.DatabaseScenarios.billing-fulfillments"
  | "Client.Admin.DatabaseScenarios.feature-changes"
  | "Client.Admin.DatabaseScenarios.notification-inbox"
  | "Client.Admin.Database"
  | "Client.Admin.FeedbackInbox"
  | "Client.Admin.MailInbox"
  | "Client.Admin.MailOperations"
  | "Client.Admin.OAuthApps"
  | "Client.Admin.Operations.Debug"
  | "Client.Admin.Operations.Jobs"
  | "Client.Admin.Operations.System.Actions.rebuildAll"
  | "Client.Admin.Operations.System.Actions.clearSearch"
  | "Client.Admin.Operations.System.Actions.clearCms"
  | "Client.Admin.Operations.System.Actions.purgeVinext"
  | "Client.Admin.Operations.System.Actions.purgeWorkers"
  | "Client.Admin.Operations.System.Actions.purgeCloudflare"
  | "Client.Admin.Operations.System.Groups.search"
  | "Client.Admin.Operations.System.Groups.data"
  | "Client.Admin.Operations.System.Groups.edge"
  | "Client.Admin.Operations.System"
  | "Client.Admin.Resources"
  | "Client.Admin.Seo"
  | "Client.Admin.Teams"
  | "Client.AnalyticsConsent"
  | "Client.Auth.ForgotPassword.meta"
  | "Client.Auth.ResetPassword.meta"
  | "Client.Auth.ResetPassword"
  | "Client.Auth.SignIn.meta"
  | "Client.Auth.SignUp.meta"
  | "Client.Auth.TeamInvite.meta"
  | "Client.Auth.VerifyEmail.meta"
  | "Client.BillingPlatform"
  | "Client.Blog.PostNotFound"
  | "Client.Docs.ApiErrors.meta"
  | "Client.Docs.ApiErrors"
  | "Client.Docs.ApiReference.meta"
  | "Client.Docs.ApiReference"
  | "Client.Docs.Auth.meta"
  | "Client.Docs.Auth"
  | "Client.Docs.Mcp.meta"
  | "Client.Docs.Mcp"
  | "Client.Docs.meta"
  | "Client.Feedback"
  | "Client.Mcp"
  | "Client.Promotion.Customer.orders"
  | "Client.Promotion.Customer"
  | "Client.RestApi"
  | "Client.Settings.ConnectedApps"
  | "Landing.meta"
  | "Legal.Privacy.meta"
  | "Legal.Terms.meta"
  | "PublicSite.About.meta"
  | "PublicSite.About.features.runtime"
  | "PublicSite.About.features.identity"
  | "PublicSite.About.features.workspaces"
  | "PublicSite.About.features.billing"
  | "PublicSite.About.features.api"
  | "PublicSite.About.features.content"
  | "PublicSite.About.steps.define"
  | "PublicSite.About.steps.configure"
  | "PublicSite.About.steps.operate"
  | "PublicSite.About.resources.security"
  | "PublicSite.About.resources.contact"
  | "PublicSite.About"
  | "PublicSite.Changelog.meta"
  | "PublicSite.Changelog.baseline.identity"
  | "PublicSite.Changelog.baseline.workspaces"
  | "PublicSite.Changelog.baseline.developers"
  | "PublicSite.Changelog.baseline.content"
  | "PublicSite.Changelog.baseline"
  | "PublicSite.Changelog.feed"
  | "PublicSite.Changelog"
  | "PublicSite.Contact.meta"
  | "PublicSite.Contact.topics.feedback"
  | "PublicSite.Contact.topics.help"
  | "PublicSite.Contact.topics.security"
  | "PublicSite.Contact.steps.context"
  | "PublicSite.Contact.steps.reproduce"
  | "PublicSite.Contact.steps.reply"
  | "PublicSite.Contact.resources.docs"
  | "PublicSite.Contact.resources.security"
  | "PublicSite.Contact.resources.status"
  | "PublicSite.Contact.resources.privacy"
  | "PublicSite.Contact"
  | "PublicSite.Integrations.meta"
  | "PublicSite.Integrations"
  | "PublicSite.Pricing.meta"
  | "PublicSite.Pricing"
  | "PublicSite.Security.meta"
  | "PublicSite.Security.controls.passwords"
  | "PublicSite.Security.controls.passkeys"
  | "PublicSite.Security.controls.sessions"
  | "PublicSite.Security.controls.authorization"
  | "PublicSite.Security.controls.credentials"
  | "PublicSite.Security.controls.validation"
  | "PublicSite.Security.steps.prepare"
  | "PublicSite.Security.steps.send"
  | "PublicSite.Security.steps.coordinate"
  | "PublicSite.Security.resources.source"
  | "PublicSite.Security.resources.auth"
  | "PublicSite.Security.resources.mcp"
  | "PublicSite.Security.resources.privacy"
  | "PublicSite.Security"
  | "PublicSite.Skills.meta"
  | "PublicSite.Skills"
  | "PublicSite.Status.meta"
  | "PublicSite.Status.steps.retry"
  | "PublicSite.Status.steps.access"
  | "PublicSite.Status.steps.report"
  | "PublicSite.Status.resources.auth"
  | "PublicSite.Status.resources.api"
  | "PublicSite.Status.resources.contact"
  | "PublicSite.Status.resources.security"
  | "PublicSite.Status"
  | "PublicSite.Swagger.meta"
  | "PublicSite.Swagger";

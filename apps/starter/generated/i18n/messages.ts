/** @aiPurpose Generated message contracts; regenerate with node scripts/i18n/generate.mjs. */
import type { MessageCall, MessageModule, MessageObject, MessageRaw } from "@xsaas/i18n/message-functions.ts";
import type { MessageCatalog } from "./catalog.d.ts";

export interface BlogCommonMessages extends MessageObject<MessageCatalog["Blog"]["Common"]> {
  readonly "postCount": MessageCall<"{count, plural, =1 {1 post} other {# posts}}">;
}

export interface BlogListPagemetaMessages extends MessageObject<MessageCatalog["Blog"]["ListPage"]["meta"]> {
  readonly "title": MessageCall<"Blog">;
  readonly "titleWithPage": MessageCall<"Blog - Page {page, number}">;
  readonly "description": MessageCall<"Read our latest articles and updates">;
}

export interface BlogListPageMessages extends MessageObject<MessageCatalog["Blog"]["ListPage"]> {
  readonly "meta": BlogListPagemetaMessages;
  readonly "title": MessageCall<"Blog">;
  readonly "description": MessageCall<"Read our latest articles and updates">;
  readonly "browseByTags": MessageCall<"Browse by Tags">;
  readonly "browseByAuthors": MessageCall<"Browse by Authors">;
  readonly "empty": MessageCall<"No blog posts published yet.">;
}

export interface BlogPostMessages extends MessageObject<MessageCatalog["Blog"]["Post"]> {
  readonly "backToBlog": MessageCall<"← Back to Blog">;
  readonly "updated": MessageCall<"Updated: {date}">;
  readonly "onThisPage": MessageCall<"On This Page">;
}

export interface BlogAuthorsmetaMessages extends MessageObject<MessageCatalog["Blog"]["Authors"]["meta"]> {
  readonly "title": MessageCall<"Blog Authors">;
  readonly "description": MessageCall<"Browse blog posts by author">;
}

export interface BlogAuthorsMessages extends MessageObject<MessageCatalog["Blog"]["Authors"]> {
  readonly "meta": BlogAuthorsmetaMessages;
  readonly "title": MessageCall<"Blog Authors">;
  readonly "description": MessageCall<"Meet the people behind our content">;
  readonly "backToBlog": MessageCall<"← Back to Blog">;
  readonly "empty": MessageCall<"No authors found.">;
}

export interface BlogAuthorDetailmetaMessages extends MessageObject<MessageCatalog["Blog"]["AuthorDetail"]["meta"]> {
  readonly "title": MessageCall<"{name} - Blog Authors">;
  readonly "description": MessageCall<"Browse blog posts by {name}">;
  readonly "notFound": MessageCall<"Author Not Found">;
}

export interface BlogAuthorDetailMessages extends MessageObject<MessageCatalog["Blog"]["AuthorDetail"]> {
  readonly "meta": BlogAuthorDetailmetaMessages;
  readonly "unknownAuthor": MessageCall<"Unknown Author">;
  readonly "backToAuthors": MessageCall<"← Back to all authors">;
}

export interface BlogTagsmetaMessages extends MessageObject<MessageCatalog["Blog"]["Tags"]["meta"]> {
  readonly "title": MessageCall<"Blog Tags">;
  readonly "description": MessageCall<"Browse blog posts by tag">;
}

export interface BlogTagsMessages extends MessageObject<MessageCatalog["Blog"]["Tags"]> {
  readonly "meta": BlogTagsmetaMessages;
  readonly "title": MessageCall<"Blog Tags">;
  readonly "description": MessageCall<"Browse articles by topic">;
  readonly "backToBlog": MessageCall<"← Back to Blog">;
  readonly "empty": MessageCall<"No tags found.">;
}

export interface BlogTagDetailmetaMessages extends MessageObject<MessageCatalog["Blog"]["TagDetail"]["meta"]> {
  readonly "title": MessageCall<"{name} - Blog Tags">;
  readonly "description": MessageCall<"Browse blog posts tagged with {name}">;
  readonly "notFound": MessageCall<"Tag Not Found">;
}

export interface BlogTagDetailMessages extends MessageObject<MessageCatalog["Blog"]["TagDetail"]> {
  readonly "meta": BlogTagDetailmetaMessages;
  readonly "backToTags": MessageCall<"← Back to all tags">;
  readonly "empty": MessageCall<"No blog posts found with this tag.">;
}

export interface BlogMessages extends MessageObject<MessageCatalog["Blog"]> {
  readonly "Common": BlogCommonMessages;
  readonly "ListPage": BlogListPageMessages;
  readonly "Post": BlogPostMessages;
  readonly "Authors": BlogAuthorsMessages;
  readonly "AuthorDetail": BlogAuthorDetailMessages;
  readonly "Tags": BlogTagsMessages;
  readonly "TagDetail": BlogTagDetailMessages;
}

export interface BreadcrumbMessages extends MessageObject<MessageCatalog["Breadcrumb"]> {
  readonly "home": MessageCall<"Home">;
  readonly "blog": MessageCall<"Blog">;
}

export interface ClientAdminAnalyticsstatesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["states"]> {
  readonly "off": MessageCall<"Feature off">;
  readonly "incomplete": MessageCall<"Configuration incomplete">;
  readonly "configured-to-attempt": MessageCall<"Ready to attempt collection">;
}

export interface ClientAdminAnalyticsdeliveryStatesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["deliveryStates"]> {
  readonly "pending": MessageCall<"Pending">;
  readonly "retry": MessageCall<"Retry scheduled">;
  readonly "accepted": MessageCall<"HTTP accepted (ingestion unverified)">;
  readonly "unknown": MessageCall<"Transport outcome unknown">;
  readonly "skipped": MessageCall<"Skipped">;
  readonly "expired": MessageCall<"Expired">;
}

export interface ClientAdminAnalyticsviewsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["views"]> {
  readonly "analysis": MessageCall<"Scenario analysis">;
  readonly "queries": MessageCall<"Data API queries">;
  readonly "events": MessageCall<"Event contracts">;
}

export interface ClientAdminAnalyticscategoriesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["categories"]> {
  readonly "acquisition": MessageCall<"Acquisition">;
  readonly "account": MessageCall<"Accounts and identity">;
  readonly "collaboration": MessageCall<"Workspace collaboration">;
  readonly "commerce": MessageCall<"Catalog and commerce">;
  readonly "content": MessageCall<"Pages, actions and search">;
  readonly "operations": MessageCall<"Machine operations">;
}

export interface ClientAdminAnalyticsunitsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["units"]> {
  readonly "users": MessageCall<"Observed users">;
  readonly "events": MessageCall<"Events">;
  readonly "transactions": MessageCall<"Transactions">;
  readonly "items": MessageCall<"Item units">;
}

export interface ClientAdminAnalyticstechniquesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["techniques"]> {
  readonly "funnel": MessageCall<"Closed funnel exploration">;
  readonly "free_form": MessageCall<"Free form exploration">;
  readonly "none": MessageCall<"Operational source only">;
}

export interface ClientAdminAnalyticscapabilitiesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["capabilities"]> {
  readonly "accounts": MessageCall<"Accounts">;
  readonly "email_verification": MessageCall<"Email verification">;
  readonly "workspaces": MessageCall<"Workspaces">;
  readonly "invitations": MessageCall<"Invitations">;
  readonly "catalog": MessageCall<"Published catalog">;
  readonly "checkout": MessageCall<"Checkout">;
  readonly "payments": MessageCall<"Confirmed payments">;
  readonly "refunds": MessageCall<"Confirmed refunds">;
  readonly "search": MessageCall<"Submitted search">;
}

export interface ClientAdminAnalyticssourcesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["sources"]> {
  readonly "browser": MessageCall<"Browser">;
  readonly "auth": MessageCall<"Authentication">;
  readonly "workspace": MessageCall<"Workspace">;
  readonly "commerce": MessageCall<"Commerce">;
}

export interface ClientAdminAnalyticsscenariosacquisitionMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["acquisition"]> {
  readonly "title": MessageCall<"Acquisition to explicit workspace adoption">;
  readonly "question": MessageCall<"Which session channels bring signups, verification and explicit workspace adoption?">;
  readonly "denominator": MessageCall<"Consented browser users entering session_start in the same closed funnel and observation window; not all account rows.">;
  readonly "steps": MessageCall<"Explore → Funnel exploration; closed user funnel, selected report dates are the last 30 complete days.\nAdd session_start → sign_up → email_verified → workspace_created; allow intervening events and set Within 30 days after the previous step on each transition.\nWithin is per step, not a total 30-day activation deadline from entry. Selected dates truncate visible follow-up; use D1 for an exact entry-cohort deadline.\nBreak down by session channel or sessionSourceMedium, not first-user acquisition scope.\nAppend a product-owned first-value event only after its durable success contract exists.">;
  readonly "limits": MessageCall<"The query is a signup breakdown, not ordered activation conversion. Workspace creation is adoption, not a generic first-value event. Automatic personal-workspace bootstrap is excluded; personal-only products must replace that step with their own durable first-value event.\nExplore Within applies after the previous step; report dates truncate follow-up rather than give an entry cohort equal observation time. Exact 30-day activation cohorts and P50/P95 timing require D1.">;
  readonly "fallback": MessageCall<"Full signup cohort joined to verification, explicit workspace creation and the product's first-value fact within the same 30-day window.">;
  readonly "queryQuestions": MessageCall<"Which session channels produced observed signup events and users?">;
}

export interface ClientAdminAnalyticsscenariosauthenticationMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["authentication"]> {
  readonly "title": MessageCall<"Registration and login methods">;
  readonly "question": MessageCall<"Which enabled authentication methods do users choose?">;
  readonly "denominator": MessageCall<"Each event's observed users separately; repeated login events are not new accounts.">;
  readonly "steps": MessageCall<"Explore → Free form; use method rows and separate exact sign_up and login filters.\nCompare event counts with users; use the acquisition funnel for subsequent activation.">;
  readonly "limits": MessageCall<"A user's repeated logins can exceed user counts. Existing OAuth accounts and linking do not count as sign_up.">;
  readonly "fallback": MessageCall<"Authoritative new accounts and durable authentication facts, where retained; never infer login from session hydration.">;
  readonly "queryQuestions": MessageCall<"Which methods create new accounts?\nWhich methods authenticate returning users?">;
}

export interface ClientAdminAnalyticsscenarioscollaborationMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["collaboration"]> {
  readonly "title": MessageCall<"Workspace and invitation adoption">;
  readonly "question": MessageCall<"Are people explicitly creating workspaces, inviting collaborators and accepting invitations?">;
  readonly "denominator": MessageCall<"Observed event counts and distinct browser users per event; invite_accepted / invite_sent is not a linked invitation acceptance rate.">;
  readonly "steps": MessageCall<"Explore → Free form; rows eventName with exact workspace_created, invite_sent and invite_accepted filters.\nBreak down by workspace_type; member_role exists only on invitation events.\nDo not build a same-user sent → accepted funnel: sender and recipient are different people.">;
  readonly "limits": MessageCall<"No workspace/invitation IDs enter GA. It cannot join sender and recipient or calculate tenant adoption or exact acceptance.">;
  readonly "fallback": MessageCall<"Invitations created in a fixed cohort window joined by invitation identity to memberships accepted within 7 days; denominator includes pending/expired invitations.">;
  readonly "queryQuestions": MessageCall<"How much observed collaboration activity occurred?">;
}

export interface ClientAdminAnalyticsscenarioscatalog_browsingMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["catalog_browsing"]> {
  readonly "title": MessageCall<"Plan and item browsing">;
  readonly "question": MessageCall<"Which purchasable plans and add-ons are seen, selected and inspected?">;
  readonly "denominator": MessageCall<"Item-list exposures for list selection; detail item views are a separate population. Repeated exposure is not a unique shopper.">;
  readonly "steps": MessageCall<"Explore → Free form; compare list views and list selections using the same list/item and date filters.\nUse a separate itemId report for detail views; do not call a price-grid exposure view_item.\nIf detail follows selection, configure a funnel in that actual order; some products have no detail or selection step.">;
  readonly "limits": MessageCall<"Divide selections by list exposures only after matching window/list/item filters; this is an exposure ratio, not user conversion.\nCatalog must use stable public IDs and names; no Stripe Price IDs or private product descriptions.">;
  readonly "fallback": MessageCall<"Released sale selections and verified provider prices define availability; neither system records browsing unless a separate consented source exists.">;
  readonly "queryQuestions": MessageCall<"Which lists and items were actually shown?\nWhich listed items were actively selected?\nWhich item details were viewed?">;
}

export interface ClientAdminAnalyticsscenarioscheckout_funnelMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["checkout_funnel"]> {
  readonly "title": MessageCall<"Item detail to confirmed payment">;
  readonly "question": MessageCall<"Where do observed shoppers drop between detail, usable checkout and confirmed payment?">;
  readonly "denominator": MessageCall<"Consented browser users entering view_item in a closed ordered funnel; purchase users divided by entrants, not purchases divided by checkout events.">;
  readonly "steps": MessageCall<"Explore → Funnel exploration; closed view_item → begin_checkout → purchase, selected dates last 28 complete days, intervening events allowed.\nSet Within 7 days after the previous step on each transition. This permits up to 14 days across two transitions; it is not a total 7-day conversion deadline.\nAdd select_item only where real product navigation places it; each added transition has its own Within interval.\nUse supported event/user breakdowns. Item-scoped metrics belong in the separate item report; check compatibility before item conditions.\nbegin_checkout means provider session created; purchase requires confirmed positive payment with the same consented attribution context.">;
  readonly "limits": MessageCall<"runReport cannot enforce order, elapsed time, closed-funnel membership or same-item joins. Event-count ratios are not funnel conversion.\nExplore Within limits each transition. Selected dates truncate follow-up; an exact total 7-day entry-to-purchase cohort requires D1 or a separately verified API query.\nMissing consent/client identity, expired attribution or payment after the window creates gaps. runFunnelReport uses a separate v1alpha contract and is not generated here.">;
  readonly "fallback": MessageCall<"Durable checkout attempts joined to canonical confirmed economic transactions within 7 days; reconcile all provider payments, including those unobservable in GA.">;
  readonly "queryQuestions": MessageCall<"Which funnel steps have observed activity? (not conversion)">;
}

export interface ClientAdminAnalyticsscenariospurchase_trendMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["purchase_trend"]> {
  readonly "title": MessageCall<"Confirmed purchase trend">;
  readonly "question": MessageCall<"How do observed transaction counts and gross merchandise revenue change over time?">;
  readonly "denominator": MessageCall<"Confirmed positive economic transactions, once per canonical transaction_id; one invoice with several items is one purchase.">;
  readonly "steps": MessageCall<"Explore → Free form; rows date (or yearWeek/yearMonth), exact eventName = purchase.\nUse ecommercePurchases for transactions and grossPurchaseRevenue for gross observed revenue; avoid item dimensions in this transaction report.\nCompare equal complete periods in Property timezone, request an explicit reporting currency when operating across currencies.">;
  readonly "limits": MessageCall<"Missing reliable value is omitted, never replaced by list price. Report currency conversion is GA's reporting policy, not provider settlement.\nDo not sum transaction counts across item rows or treat gross revenue as MRR/net revenue. Renewals outside consent context remain only in billing.">;
  readonly "fallback": MessageCall<"All canonical confirmed payments grouped by original occurrence date and currency; aggregate invoice lines once and reconcile provider settlement.">;
  readonly "queryQuestions": MessageCall<"What is the daily observed confirmed purchase trend?">;
}

export interface ClientAdminAnalyticsscenariositem_purchase_mixMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["item_purchase_mix"]> {
  readonly "title": MessageCall<"Purchased item mix">;
  readonly "question": MessageCall<"Which catalog items and quantities contribute observed sales?">;
  readonly "denominator": MessageCall<"Purchased item units in the same window, not invoice count or distinct customers.">;
  readonly "steps": MessageCall<"Reports → Monetization → Ecommerce purchases, or Explore → Free form.\nRows itemId/itemName; exact purchase filter; metrics itemsPurchased and itemRevenue.\nCompute mix as an item's units divided by all observed item units with the same filters; do not use user metrics as an item denominator.">;
  readonly "limits": MessageCall<"Item revenue requires reliable discounted unit prices. Fractional minor-unit allocation may omit item price while transaction value remains reliable.\nNo arbitrary item ID filter is copied from tenant data; use only the published safe catalog.">;
  readonly "fallback": MessageCall<"Canonical paid invoice lines joined to pinned catalog revisions, discounted net line amounts and actual quantities.">;
  readonly "queryQuestions": MessageCall<"Which items make up observed purchases?">;
}

export interface ClientAdminAnalyticsscenariosrefund_trendMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["refund_trend"]> {
  readonly "title": MessageCall<"Confirmed refunds">;
  readonly "question": MessageCall<"How do actual observed refund amounts and affected items change?">;
  readonly "denominator": MessageCall<"Confirmed refund facts during the report window; several partial refunds may reference one original purchase.">;
  readonly "steps": MessageCall<"Explore → Free form; exact eventName = refund, date rows and eventCount/refundAmount metrics.\nUse a separate itemId/itemRefundAmount report only when refund item allocation is reliable.\nA refund in this window may refer to a purchase in an earlier window; do not divide by this window's purchases to claim a cohort refund rate.">;
  readonly "limits": MessageCall<"Refund transaction_id equals original purchase identity; deduplication uses each refund fact, not transaction_id alone.\nCancellation, chargeback/dispute and entitlement reversal are not refund. GA provides no general exactly-once refund guarantee.">;
  readonly "fallback": MessageCall<"Confirmed refund facts joined to original canonical payments and purchase cohorts; calculate partial/full refund rates, currency-specific net revenue and reconciliation.">;
  readonly "queryQuestions": MessageCall<"When were actual refunds observed?\nWhich reliably allocated items were refunded?">;
}

export interface ClientAdminAnalyticsscenariossubscription_lifecycleMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["subscription_lifecycle"]> {
  readonly "title": MessageCall<"Subscription lifecycle signals">;
  readonly "question": MessageCall<"Which actual subscription state transitions were observed?">;
  readonly "denominator": MessageCall<"Observed effective state transitions, not active subscriptions or recurring revenue.">;
  readonly "steps": MessageCall<"Explore → Free form; exact subscription_status_changed filter, rows subscription_status.\nInterpret canceled/ended only at their effective domain transition; a scheduled cancellation is not ended.">;
  readonly "limits": MessageCall<"Snapshot reads are not transitions. Status does not imply payment, churn denominator or MRR; no subscription identity enters GA.">;
  readonly "fallback": MessageCall<"Subscription lifecycle histories with effective timestamps and active-at-window-start population for actual churn/MRR.">;
  readonly "queryQuestions": MessageCall<"What actual subscription transitions were observed?">;
}

export interface ClientAdminAnalyticsscenarioscontent_actionsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["content_actions"]> {
  readonly "title": MessageCall<"Content and product actions">;
  readonly "question": MessageCall<"Which public content types and registered actions do observed visitors use?">;
  readonly "denominator": MessageCall<"Observed page visits and CTA activations separately; without a CTA impression event, clicks/page views is not a button CTR.">;
  readonly "steps": MessageCall<"Explore → Free form; separate page_view and cta_click exact-filter reports.\nUse page_type/app_locale for views, cta_id/placement for actions.\nFor content-to-signup sequence, create a closed page_view → cta_click → sign_up user funnel with an exact registered cta_id condition and fixed observation window.">;
  readonly "limits": MessageCall<"Private pages use safe templates and fixed titles; no raw query, object identifier, DOM text or tenant title.\nCTA activation expresses intent, not successful signup/payment. Views and clicks have different exposure populations.">;
  readonly "fallback": MessageCall<"Persisted signup or contact outcomes for all users; historical browsing and impressions cannot be reconstructed from business rows.">;
  readonly "queryQuestions": MessageCall<"Which safe page types were visited?\nWhich registered actions and placements were activated?">;
}

export interface ClientAdminAnalyticsscenariossite_searchMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["site_search"]> {
  readonly "title": MessageCall<"Search use and result coverage">;
  readonly "question": MessageCall<"How often does a submitted search produce no results?">;
  readonly "denominator": MessageCall<"Completed submitted searches in the same search_scope and window; zero-result events divided by all such events.">;
  readonly "steps": MessageCall<"Explore → Free form; exact site_search filter, search_scope and result_count_bucket rows.\nCompute bucket 0 eventCount / all bucket eventCount within the same scope/window; never sum distinct users across buckets.">;
  readonly "limits": MessageCall<"No search_term, autocomplete, keystrokes or raw query. This custom event deliberately avoids GA's recommended search and automatic site-search collection.">;
  readonly "fallback": MessageCall<"Approved aggregate search-service counts if retained; raw queries are not required and cannot be recovered from GA.">;
  readonly "queryQuestions": MessageCall<"How many completed searches return results in each scope?">;
}

export interface ClientAdminAnalyticsscenariosmachine_operationsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]["machine_operations"]> {
  readonly "title": MessageCall<"API, MCP and mail operations">;
  readonly "question": MessageCall<"Which machine operations or mail delivery outcomes changed?">;
  readonly "denominator": MessageCall<"API calls, tool operations and mail delivery facts in their own systems; never browser sessions.">;
  readonly "steps": MessageCall<"Use API usage, audit/tracing and mail task/delivery state; this is not a GA report.">;
  readonly "limits": MessageCall<"Machine clients and recipients do not share the GA consent/browser population. Mail opens do not prove deliberate interaction.">;
  readonly "fallback": MessageCall<"Calls, operation outcomes, costs and confirmed mail delivery from the owning domain; account for tracing sampling.">;
  readonly "queryQuestions": MessageCall<"No GA query applies. Use API usage, audit/tracing and mail delivery records from their owning systems.">;
}

export interface ClientAdminAnalyticsscenariosMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["scenarios"]> {
  readonly "acquisition": ClientAdminAnalyticsscenariosacquisitionMessages;
  readonly "authentication": ClientAdminAnalyticsscenariosauthenticationMessages;
  readonly "collaboration": ClientAdminAnalyticsscenarioscollaborationMessages;
  readonly "catalog_browsing": ClientAdminAnalyticsscenarioscatalog_browsingMessages;
  readonly "checkout_funnel": ClientAdminAnalyticsscenarioscheckout_funnelMessages;
  readonly "purchase_trend": ClientAdminAnalyticsscenariospurchase_trendMessages;
  readonly "item_purchase_mix": ClientAdminAnalyticsscenariositem_purchase_mixMessages;
  readonly "refund_trend": ClientAdminAnalyticsscenariosrefund_trendMessages;
  readonly "subscription_lifecycle": ClientAdminAnalyticsscenariossubscription_lifecycleMessages;
  readonly "content_actions": ClientAdminAnalyticsscenarioscontent_actionsMessages;
  readonly "site_search": ClientAdminAnalyticsscenariossite_searchMessages;
  readonly "machine_operations": ClientAdminAnalyticsscenariosmachine_operationsMessages;
}

export interface ClientAdminAnalyticseventFactsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["eventFacts"]> {
  readonly "page_view": MessageCall<"Consented current page or committed pathname navigation; exclude query/hash-only changes.">;
  readonly "cta_click": MessageCall<"Activation of a registered enabled CTA; not the subsequent business result.">;
  readonly "site_search": MessageCall<"A submitted search completed; no autocomplete, raw query or search_term.">;
  readonly "sign_up": MessageCall<"First durable account insert through native signup or OAuth; subsequent mail/session failure does not undo it. Existing accounts, OAuth linking and Passkey enrollment excluded.">;
  readonly "login": MessageCall<"Existing account's explicit authentication established a session; signup, session refresh and hydration excluded.">;
  readonly "email_verified": MessageCall<"Valid token or trusted provider verified-email claim caused the first durable verified state.">;
  readonly "workspace_created": MessageCall<"Explicit user-requested workspace creation committed; automatic bootstrap excluded.">;
  readonly "invite_sent": MessageCall<"New invitation insert committed; pending resend, unique collision and blocklist refusal excluded. Mail delivery is separate.">;
  readonly "invite_accepted": MessageCall<"Verified invitation caused new membership or inactive membership reactivation; existing active membership/replay excluded.">;
  readonly "view_item_list": MessageCall<"A published purchasable list was actually displayed; prefetch excluded.">;
  readonly "view_item": MessageCall<"Published purchasable item details were actually viewed; list-only exposure excluded.">;
  readonly "select_item": MessageCall<"User actively selected an item from a registered list.">;
  readonly "begin_checkout": MessageCall<"Provider created a usable checkout session; failed creation and replay excluded.">;
  readonly "purchase": MessageCall<"Complete economic transaction has confirmed positive payment; aggregate invoice lines once.">;
  readonly "refund": MessageCall<"Actual confirmed refund references original purchase transaction; cancellation and dispute excluded.">;
  readonly "subscription_status_changed": MessageCall<"Actual subscription lifecycle transition; scheduled cancellation is not ended.">;
}

export interface ClientAdminAnalyticswiringMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["wiring"]> {
  readonly "wired": MessageCall<"Wired in source">;
  readonly "product_extension": MessageCall<"Product extension">;
}

export interface ClientAdminAnalyticscoverageMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["coverage"]> {
  readonly "wired": MessageCall<"Declared producers wired">;
  readonly "partial": MessageCall<"Some producers missing">;
  readonly "product_extension": MessageCall<"Product implementation required">;
  readonly "operational": MessageCall<"Operational source only">;
}

export interface ClientAdminAnalyticswiringNotesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]["wiringNotes"]> {
  readonly "approved_routes": MessageCall<"Only approved routes and safe page templates are covered. Dynamic content and unknown routes are excluded; source attribution is limited to approved referrer origins, without campaign or UTM text.">;
  readonly "declared_ctas": MessageCall<"Only explicitly registered enabled CTAs are covered; arbitrary clicks and business outcomes are excluded.">;
  readonly "search_completion_required": MessageCall<"The current docs search only provides debounced autocomplete and navigation. A product-owned submitted-and-completed search callback is required; no search terms are collected.">;
  readonly "pricing_only": MessageCall<"Only published, purchasable native catalog entries on pricing and currencies accepted by the shared commerce policy are covered. Free or unavailable offers are excluded; collection requires current consent, a ready tag and a visible document on the matching pricing route and locale.">;
  readonly "explicit_workspace_only": MessageCall<"Only explicit workspace creation is covered. Automatic personal-workspace bootstrap is excluded and is not account activation or first product value.">;
  readonly "browser_attribution": MessageCall<"Requires a valid consented browser context. Missing or expired attribution is skipped; source wiring does not make business facts fully observable or recoverable in GA.">;
  readonly "native_commerce_only": MessageCall<"Only supported native commerce facts with safe catalog and attribution context are covered. Legacy subscriptions and unrelated provider events are not inferred.">;
  readonly "product_detail_required": MessageCall<"The template has no independent item-detail screen. A real product detail view must be implemented before this event can be produced.">;
  readonly "viewport_per_card": MessageCall<"An item-list event is queued locally when a card is actually visible in the viewport, once while that mounted card's event payload stays unchanged. A payload change or remount can count again; compare item-scoped exposures, not whole-grid visits or unique shoppers.">;
  readonly "billing_link_only": MessageCall<"Only trusted primary or keyboard activation of the card billing-review link counts as selection. It does not preselect an item in billing, create checkout or imply payment.">;
}

export interface ClientAdminAnalyticsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Analytics"]> {
  readonly "inspectEvent": MessageCall<"Inspect {event} contract">;
  readonly "deliverySnapshot": MessageCall<"Local rows available">;
  readonly "deliveryNotAvailable": MessageCall<"Local status unavailable">;
  readonly "deliverySummary": MessageCall<"Pending {pending, number} · retry {retry, number} · unknown {unknown, number}">;
  readonly "title": MessageCall<"Analytics">;
  readonly "description": MessageCall<"Choose a business question, inspect its measurement rules and copy a GA query.">;
  readonly "configuration": MessageCall<"Collection configuration">;
  readonly "openConfiguration": MessageCall<"Open configuration">;
  readonly "missingConfiguration": MessageCall<"Missing or invalid configuration">;
  readonly "observationLimit": MessageCall<"GA observes consented browser identities only; blocking, processing delay, thresholds and missing attribution affect results. A valid consent context does not prove a fresh GA session; delayed server facts may lack session-channel attribution.">;
  readonly "localDelivery": MessageCall<"Local delivery snapshot">;
  readonly "browserConfigured": MessageCall<"Browser ready to attempt">;
  readonly "serverConfigured": MessageCall<"Server ready to attempt">;
  readonly "yes": MessageCall<"Yes">;
  readonly "no": MessageCall<"No">;
  readonly "deliveryUnavailable": MessageCall<"Local delivery data is unavailable. No zero counts or delivery outcome can be inferred.">;
  readonly "deliveryLimit": MessageCall<"Counts describe retained local outbox rows at page load, not a selected GA date range. HTTP accepted does not prove ingestion or appearance in GA reports. Refresh the page for a new snapshot.">;
  readonly "openJobs": MessageCall<"Open scheduled jobs">;
  readonly "category": MessageCall<"Business area">;
  readonly "allCategories": MessageCall<"All business areas">;
  readonly "filters": MessageCall<"Filters">;
  readonly "search": MessageCall<"Search questions, events or fields">;
  readonly "reset": MessageCall<"Reset filters">;
  readonly "scenarioDirectory": MessageCall<"Analysis scenarios">;
  readonly "scenarioCount": MessageCall<"{count, number} scenarios">;
  readonly "chooseScenario": MessageCall<"Choose a scenario">;
  readonly "emptyScenarios": MessageCall<"No scenarios match these filters.">;
  readonly "unknownScenario": MessageCall<"The requested scenario is unavailable in this selection.">;
  readonly "denominator": MessageCall<"Population and denominator">;
  readonly "dateWindow": MessageCall<"Report window">;
  readonly "windowValue": MessageCall<"Previous {days, number} complete days through yesterday, in Property timezone">;
  readonly "conversionWindow": MessageCall<"Per-step Within interval">;
  readonly "conversionValue": MessageCall<"Within {days, number} days after the previous step (not a total entry deadline)">;
  readonly "notSpecified": MessageCall<"No ordered conversion window">;
  readonly "unit": MessageCall<"Counting unit">;
  readonly "technique": MessageCall<"GA technique">;
  readonly "dimensions": MessageCall<"Dimensions">;
  readonly "metrics": MessageCall<"Metrics">;
  readonly "exploreSteps": MessageCall<"GA UI steps">;
  readonly "limitations": MessageCall<"Limits and interpretation">;
  readonly "fallback": MessageCall<"Authoritative business source">;
  readonly "copySteps": MessageCall<"Copy GA steps">;
  readonly "copyJson": MessageCall<"Copy request JSON">;
  readonly "copyEndpoint": MessageCall<"Copy endpoint">;
  readonly "events": MessageCall<"Events / funnel steps">;
  readonly "optionalEvents": MessageCall<"Optional product steps">;
  readonly "noGaEvents": MessageCall<"No GA events; use the owning operational source.">;
  readonly "prerequisites": MessageCall<"Required product capabilities">;
  readonly "noCapabilities": MessageCall<"No additional capability required">;
  readonly "wiringUnverified": MessageCall<"Wiring describes the producers present in source, within their documented scope. Deployment switches, consent, configuration and observed GA data remain separate checks.">;
  readonly "querySetup": MessageCall<"Data API setup">;
  readonly "queryRequirements": MessageCall<"Replace the Property ID placeholder in the endpoint with a numeric Property ID. Supply your own OAuth credentials with Property read access in your API client. Register the listed event-scoped custom dimensions in GA Admin → Custom definitions; changes are not retroactive. The JSON is a request body; it contains no credentials.">;
  readonly "queryLimits": MessageCall<"GA observes consented browser identities only; blocking, processing delay, thresholds and missing attribution affect results. A valid consent context does not prove a fresh GA session; delayed server facts may lack session-channel attribution.\nCheck dimensions/metrics with Data API checkCompatibility and metadata; inspect thresholding, sampling and rowCount, then paginate if needed. runReport counts do not prove event order.\nProperty ID is not Measurement ID. Requires OAuth and Property read access; no token or API secret belongs in this recipe. Custom definitions are event-scoped and not retroactive.">;
  readonly "requestBody": MessageCall<"Data API request body">;
  readonly "customDefinitions": MessageCall<"Required custom dimensions">;
  readonly "none": MessageCall<"None">;
  readonly "eventName": MessageCall<"Event name / source">;
  readonly "meaning": MessageCall<"Durable fact / meaning">;
  readonly "requiredFields": MessageCall<"Required parameters">;
  readonly "optionalFields": MessageCall<"Optional parameters">;
  readonly "keyEvent": MessageCall<"Suggested key event">;
  readonly "eventDeclarations": MessageCall<"Event contract directory">;
  readonly "emptyEvents": MessageCall<"No events match these filters.">;
  readonly "fieldValues": MessageCall<"Allowed field values and GA setup">;
  readonly "customDefinitionSetup": MessageCall<"Register these event-scoped parameters in GA Admin → Custom definitions before using their customEvent: dimensions. Suggested key events require a separate GA Admin setting.">;
  readonly "privacyFields": MessageCall<"Only registered safe values are allowed. Item identifiers and names come from the published catalog; no personal IDs, raw search queries, tenant text or queue payloads are displayed.">;
  readonly "states": ClientAdminAnalyticsstatesMessages;
  readonly "deliveryStates": ClientAdminAnalyticsdeliveryStatesMessages;
  readonly "views": ClientAdminAnalyticsviewsMessages;
  readonly "categories": ClientAdminAnalyticscategoriesMessages;
  readonly "units": ClientAdminAnalyticsunitsMessages;
  readonly "techniques": ClientAdminAnalyticstechniquesMessages;
  readonly "capabilities": ClientAdminAnalyticscapabilitiesMessages;
  readonly "sources": ClientAdminAnalyticssourcesMessages;
  readonly "scenarios": ClientAdminAnalyticsscenariosMessages;
  readonly "eventFacts": ClientAdminAnalyticseventFactsMessages;
  readonly "sourceCoverage": MessageCall<"Source coverage">;
  readonly "catalogSummary": MessageCall<"{visible, number} / {total, number} event types">;
  readonly "coverageSummary": MessageCall<"{wired, number} / {total, number} declared event types wired">;
  readonly "automaticEventDependency": MessageCall<"Automatic Google tag event; depends on a working consented tag and must be verified in the Property.">;
  readonly "eventSource": MessageCall<"Event source">;
  readonly "allSources": MessageCall<"All event sources">;
  readonly "allWiring": MessageCall<"All wiring states">;
  readonly "sourceLocations": MessageCall<"Producer source paths">;
  readonly "noProducer": MessageCall<"No producer in the template; requires a product implementation.">;
  readonly "gaRecommended": MessageCall<"GA recommended event">;
  readonly "wiring": ClientAdminAnalyticswiringMessages;
  readonly "coverage": ClientAdminAnalyticscoverageMessages;
  readonly "wiringNotes": ClientAdminAnalyticswiringNotesMessages;
  readonly "setupGuide": MessageCall<"Collection setup and GA tasks">;
  readonly "openResources": MessageCall<"Open resource directory">;
  readonly "setupProperty": MessageCall<"Use a dedicated GA4 Property for each product and environment. Create or select one Web stream; its Measurement ID and Measurement Protocol secret must belong to the same stream. These tasks are manual; Admin does not create Google resources.">;
  readonly "setupSwitch": MessageCall<"Deployment switch, false by default. Enable only after the target and consent flow are prepared; it does not replace explicit consent or prove collection.">;
  readonly "setupMeasurement": MessageCall<"Public G- identifier from GA Admin → Data streams → Web. Required for browser collection; allowed in the safe browser configuration.">;
  readonly "setupPropertyId": MessageCall<"Numeric Property ID from GA Admin → Property details. Used only for resource/report links; it does not enable collection and cannot be derived from the Measurement ID.">;
  readonly "setupSecret": MessageCall<"Measurement Protocol secret from the same Web stream. Set it only as a Worker secret for server delivery; browser collection does not require it. Never put its value in this page, public configuration, logs or the repository.">;
  readonly "setupEnhancedMeasurement": MessageCall<"In the Web stream Enhanced measurement settings, disable automatic history page changes, forms, site search, outbound clicks, downloads, scroll and video collection. Remove duplicate GA/GTM installations; this template owns manual page views.">;
  readonly "setupKeyEvents": MessageCall<"Review and mark only appropriate suggested key events in GA Admin → Events:">;
  readonly "setupProductScope": MessageCall<"Choose scenarios that match the actual product. Personal-only products need their own durable first-value step instead of explicit workspace creation. Missing producer extensions:">;
  readonly "setupObservation": MessageCall<"In a dedicated test Property, verify consent and withdrawal, committed navigation, browser-to-business attribution and actual report appearance. Check Data API metadata and dimension/metric compatibility; save useful reports in GA. Local readiness, script load and HTTP acceptance do not prove collection. No GA queries are executed here.">;
  readonly "producerScope": MessageCall<"Producer scope and limits">;
}

export interface ClientAdminBillingAssetsConsoleMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["AssetsConsole"]> {
  readonly "assetsTitle": MessageCall<"Customer assets">;
  readonly "operationsTitle": MessageCall<"Consumption records">;
  readonly "customerSearchHelp": MessageCall<"Find personal or shared workspaces by name, slug, ID, billing email, owner email or member email.">;
  readonly "search": MessageCall<"Search">;
  readonly "reset": MessageCall<"Reset">;
  readonly "name": MessageCall<"Name">;
  readonly "slug": MessageCall<"Slug">;
  readonly "kind": MessageCall<"Kind">;
  readonly "all": MessageCall<"All">;
  readonly "personal": MessageCall<"Personal">;
  readonly "shared": MessageCall<"Shared">;
  readonly "actions": MessageCall<"Actions">;
  readonly "open": MessageCall<"Open">;
  readonly "empty": MessageCall<"No records in this scope.">;
  readonly "first": MessageCall<"First page">;
  readonly "next": MessageCall<"Next page">;
  readonly "scope": MessageCall<"Scope">;
  readonly "platform": MessageCall<"Platform">;
  readonly "workspace": MessageCall<"Workspace only">;
  readonly "resources": MessageCall<"Workspace and resources">;
  readonly "target": MessageCall<"Exact target">;
  readonly "workspaceId": MessageCall<"Workspace ID">;
  readonly "resourceKind": MessageCall<"Resource kind">;
  readonly "resourceId": MessageCall<"Resource ID">;
  readonly "operationId": MessageCall<"Operation ID">;
  readonly "correlationId": MessageCall<"Correlation ID">;
  readonly "businessOperation": MessageCall<"Business action">;
  readonly "meter": MessageCall<"Fixed meter">;
  readonly "revision": MessageCall<"Revision">;
  readonly "state": MessageCall<"State">;
  readonly "upperBound": MessageCall<"Usage upper bound">;
  readonly "actualUsage": MessageCall<"Actual usage">;
  readonly "unknown": MessageCall<"Unknown / not recorded">;
  readonly "createdAt": MessageCall<"Created at (UTC)">;
  readonly "updatedAt": MessageCall<"Updated at (UTC)">;
  readonly "timeField": MessageCall<"Date field">;
  readonly "from": MessageCall<"From (UTC, inclusive)">;
  readonly "until": MessageCall<"Until (UTC, exclusive)">;
  readonly "filter": MessageCall<"Apply filters">;
  readonly "evaluatedAt": MessageCall<"Evaluated at (UTC)">;
  readonly "operationHelp": MessageCall<"Usage upper bounds, actual usage and each debit are separate facts. A missing actual value is unknown. Staff cannot arbitrarily settle or release an operation.">;
  readonly "timeHelp": MessageCall<"Broad searches default to the last 30 days and allow at most 90 days per interval. Exact operation IDs can be found across history. Dates use UTC.">;
  readonly "back": MessageCall<"Back to results">;
  readonly "operationDetail": MessageCall<"Consumption detail">;
  readonly "evidence": MessageCall<"Execution evidence">;
  readonly "adapterHelp": MessageCall<"Business resource names, detail links and execution-status presentation are not connected. Resource IDs are retained evidence; registered adapters only verify ownership.">;
  readonly "bucket": MessageCall<"Bucket">;
  readonly "definition": MessageCall<"Definition / revision">;
  readonly "unit": MessageCall<"Unit">;
  readonly "reservedDebit": MessageCall<"Reserved debit">;
  readonly "actualDebit": MessageCall<"Actual debit">;
  readonly "grantId": MessageCall<"Grant ID">;
  readonly "source": MessageCall<"Source">;
  readonly "purchase": MessageCall<"Purchase">;
  readonly "sequence": MessageCall<"Sequence">;
  readonly "eventType": MessageCall<"Event type">;
  readonly "actor": MessageCall<"Actor">;
  readonly "reason": MessageCall<"Reason">;
  readonly "occurredAt": MessageCall<"Occurred at (UTC)">;
  readonly "recordedAt": MessageCall<"Recorded at (UTC)">;
  readonly "availableDelta": MessageCall<"Available change">;
  readonly "heldDelta": MessageCall<"Held change">;
  readonly "consumedDelta": MessageCall<"Consumed change">;
  readonly "expiredDelta": MessageCall<"Expired change">;
  readonly "reversedDelta": MessageCall<"Reversed change">;
  readonly "pricing": MessageCall<"Fixed pricing rule">;
  readonly "noDebits": MessageCall<"This meter has no debits.">;
  readonly "flatFormula": MessageCall<"If usage > 0: {amount, number}; otherwise 0">;
  readonly "perUnitFormula": MessageCall<"{amount, number} × usage">;
  readonly "blockFormula": MessageCall<"{amount, number} × ceil(usage / {size, number})">;
  readonly "simultaneousHelp": MessageCall<"Every listed debit applies together. Quota and credits are not an automatic fallback sequence.">;
  readonly "requiredFeatures": MessageCall<"Required features">;
  readonly "allocations": MessageCall<"Allocation → bucket → grant → source">;
  readonly "allocationHelp": MessageCall<"Reserved debit is the cumulative amount allocated to this operation, not its current hold. Actual debit is this allocation’s consumed amount. Bucket totals may include other operations.">;
  readonly "nextAllocations": MessageCall<"Next allocation page">;
  readonly "events": MessageCall<"Process events">;
  readonly "nextEvents": MessageCall<"Next event page">;
  readonly "ledger": MessageCall<"Ledger entries">;
  readonly "nextLedger": MessageCall<"Next ledger page">;
  readonly "rawEvidence": MessageCall<"Technical evidence (JSON)">;
  readonly "currentTitle": MessageCall<"Current effective assets">;
  readonly "currentHelp": MessageCall<"Current rights are evaluated at this exact workspace or resource. Feature grants combine by union; capacity and quota use maximum base plus additions.">;
  readonly "recoveryHelp": MessageCall<"Opening an exact customer detail runs the existing payment and due-grant recovery before reading the result. Platform and including-resource lists are read-only.">;
  readonly "entitlements": MessageCall<"Effective features, capacity and quota">;
  readonly "amount": MessageCall<"Amount">;
  readonly "sources": MessageCall<"Grant sources">;
  readonly "persisted": MessageCall<"Durable grant">;
  readonly "legacy": MessageCall<"Legacy / free-plan projection">;
  readonly "legacyContext": MessageCall<"View existing plan and subscription context">;
  readonly "package": MessageCall<"Fixed package">;
  readonly "startsAt": MessageCall<"Starts at (UTC)">;
  readonly "expiresAt": MessageCall<"Expires at (UTC)">;
  readonly "balances": MessageCall<"Current spendable balances">;
  readonly "period": MessageCall<"Quota window (UTC)">;
  readonly "noPeriod": MessageCall<"No quota window">;
  readonly "available": MessageCall<"Available to spend">;
  readonly "held": MessageCall<"Held">;
  readonly "consumed": MessageCall<"Consumed">;
  readonly "nextExpiry": MessageCall<"Next expiry (UTC)">;
  readonly "noExpiry": MessageCall<"No expiry">;
  readonly "balanceHelp": MessageCall<"Spendable balances follow the ledger’s expiry, revocation and quota rules. Stored bucket remainder is not current availability. Units and quota windows remain separate.">;
  readonly "revoke": MessageCall<"Revoke this durable grant">;
  readonly "scheduled": MessageCall<"Scheduled">;
  readonly "active": MessageCall<"Active">;
  readonly "expired": MessageCall<"Expired">;
  readonly "revoked": MessageCall<"Revoked">;
  readonly "feature": MessageCall<"Feature">;
  readonly "capacity": MessageCall<"Capacity">;
  readonly "period_quota": MessageCall<"Periodic quota">;
  readonly "credit_grant": MessageCall<"Credit grant">;
  readonly "resourcesHelp": MessageCall<"These are durable source records across this workspace and its resources, not combined current rights or spendable balances. Open an exact target to inspect its current state.">;
  readonly "manualActions": MessageCall<"Manual package grant or credit adjustment">;
}

export interface ClientAdminBillingCatalogConsoleMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CatalogConsole"]> {
  readonly "title": MessageCall<"Products and benefits">;
  readonly "intro": MessageCall<"Understand fixed catalog versions, their benefits and charging rules before preparing a new release.">;
  readonly "name": MessageCall<"Name">;
  readonly "id": MessageCall<"ID">;
  readonly "identity": MessageCall<"Fixed version">;
  readonly "summary": MessageCall<"Purpose">;
  readonly "collection": MessageCall<"Subject type">;
  readonly "products": MessageCall<"Products">;
  readonly "packages": MessageCall<"Benefit packages">;
  readonly "entitlements": MessageCall<"Entitlement definitions">;
  readonly "wallets": MessageCall<"Wallet definitions">;
  readonly "meters": MessageCall<"Metering and pricing rules">;
  readonly "search": MessageCall<"Name, ID or explanation">;
  readonly "searchAction": MessageCall<"Search">;
  readonly "reset": MessageCall<"Reset filters">;
  readonly "revision": MessageCall<"Exact revision">;
  readonly "revisions": MessageCall<"Retained revisions">;
  readonly "sales": MessageCall<"Sales selection">;
  readonly "all": MessageCall<"All">;
  readonly "offered": MessageCall<"Selected for new sales">;
  readonly "not_offered": MessageCall<"Not selected for new sales">;
  readonly "missingContent": MessageCall<"No explanation in this language">;
  readonly "contentFallback": MessageCall<"The exact released rules remain visible below. No explanation from another language or revision has been substituted.">;
  readonly "searchScope": MessageCall<"Search covers the complete selected catalog type, including retained revisions, in the current language.">;
  readonly "noResults": MessageCall<"No definitions match these filters.">;
  readonly "unavailable": MessageCall<"Unavailable">;
  readonly "draftEditor": MessageCall<"Prepare catalog release">;
  readonly "bindings": MessageCall<"Payment bindings">;
  readonly "readiness": MessageCall<"Configuration readiness">;
  readonly "ready": MessageCall<"Configured">;
  readonly "unbound": MessageCall<"Binding missing">;
  readonly "blocked": MessageCall<"Blocked">;
  readonly "binding_missing": MessageCall<"Add a verified mapping for this fixed product in the configured account and mode.">;
  readonly "binding_conflict": MessageCall<"Account, mode or retained binding configuration conflicts. Review the environment and mappings.">;
  readonly "price_mismatch": MessageCall<"The verified Price terms differ from this fixed product. Prepare a correct mapping without editing history.">;
  readonly "product_not_for_sale": MessageCall<"New checkout is unavailable. Review the checkout feature configuration and explicit sales selection.">;
  readonly "invalid_quantity": MessageCall<"Quantity is outside the product limit.">;
  readonly "request_conflict": MessageCall<"The request conflicts with an existing operation.">;
  readonly "purchase_not_found": MessageCall<"Purchase not found.">;
  readonly "provider_object_mismatch": MessageCall<"Provider object does not match.">;
  readonly "invalid_coverage": MessageCall<"Invalid payment coverage.">;
  readonly "rule_missing": MessageCall<"A pinned rule is missing.">;
  readonly "invalid_grant": MessageCall<"Invalid grant target or effects.">;
  readonly "fulfillment_not_found": MessageCall<"Fulfillment not found.">;
  readonly "grant_not_found": MessageCall<"Grant not found.">;
  readonly "provider_unavailable": MessageCall<"Provider is unavailable.">;
  readonly "readinessHelp": MessageCall<"Configuration readiness is local evidence. It does not confirm a live provider check, completed payment or granted benefits.">;
  readonly "bindingInstructions": MessageCall<"Verify account, mode and Price terms through the existing setup workflow, review the retained mapping, then publish through source review and deployment.">;
  readonly "bindingDetails": MessageCall<"Configured mapping">;
  readonly "provider": MessageCall<"Provider">;
  readonly "account": MessageCall<"Stripe account">;
  readonly "mode": MessageCall<"Test / live mode">;
  readonly "stripeProduct": MessageCall<"Stripe Product">;
  readonly "stripePrice": MessageCall<"Stripe Price">;
  readonly "verifiedPrice": MessageCall<"Verified price snapshot">;
  readonly "minorUnits": MessageCall<"currency minor units">;
  readonly "environment": MessageCall<"Current environment">;
  readonly "accountUnspecified": MessageCall<"No explicit account configured; readiness resolves the available binding scope.">;
  readonly "retainedBindings": MessageCall<"Retained mappings by account and mode">;
  readonly "noBindings": MessageCall<"No retained payment mappings are configured.">;
  readonly "backToResults": MessageCall<"Back to results">;
  readonly "prepareRevision": MessageCall<"Prepare a new revision">;
  readonly "rawJson": MessageCall<"Technical source JSON">;
  readonly "purchaseTerms": MessageCall<"Purchase terms">;
  readonly "kind": MessageCall<"Kind">;
  readonly "price": MessageCall<"Price">;
  readonly "maximumQuantity": MessageCall<"Maximum purchase quantity">;
  readonly "trialDays": MessageCall<"Trial days">;
  readonly "none": MessageCall<"None declared">;
  readonly "subscription": MessageCall<"Subscription">;
  readonly "one_time": MessageCall<"One-time purchase">;
  readonly "feature": MessageCall<"Feature">;
  readonly "capacity": MessageCall<"Capacity">;
  readonly "period_quota": MessageCall<"Periodic quota">;
  readonly "credit_wallet": MessageCall<"Credit wallet">;
  readonly "package": MessageCall<"Benefit package">;
  readonly "meter": MessageCall<"Meter">;
  readonly "credit_grant": MessageCall<"Credit grant">;
  readonly "credit": MessageCall<"Credits">;
  readonly "day": MessageCall<"Day">;
  readonly "month": MessageCall<"Month">;
  readonly "year": MessageCall<"Year">;
  readonly "effects": MessageCall<"Declared effects">;
  readonly "effect": MessageCall<"Effect ID">;
  readonly "amount": MessageCall<"Amount per package unit">;
  readonly "combination": MessageCall<"Combination rule">;
  readonly "validity": MessageCall<"Validity and schedule">;
  readonly "enabled": MessageCall<"Enabled when active">;
  readonly "base": MessageCall<"Base capacity">;
  readonly "add": MessageCall<"Additional capacity">;
  readonly "paid_coverage": MessageCall<"Requires confirmed paid coverage">;
  readonly "explicit_grant": MessageCall<"Requires explicit grant">;
  readonly "payment_once": MessageCall<"Once per qualifying payment">;
  readonly "recurringGrant": MessageCall<"Recurring: {interval}">;
  readonly "after_days": MessageCall<"Expires after {days, number} days">;
  readonly "never": MessageCall<"No scheduled expiry">;
  readonly "grant_period_end": MessageCall<"Expires at grant-period end">;
  readonly "subscription_access": MessageCall<"Valid during subscription access">;
  readonly "grant_window": MessageCall<"Valid during the explicit grant window">;
  readonly "packageHelp": MessageCall<"These are recipes, not current customer rights. Product quantity multiplies effects; active compatible capacity combines max(base) + sum(add).">;
  readonly "meterRules": MessageCall<"Metering and debit rules">;
  readonly "scope": MessageCall<"Scope">;
  readonly "resourceScope": MessageCall<"Resource type: {type}">;
  readonly "workspaceScope": MessageCall<"Exact workspace scope">;
  readonly "usageUnit": MessageCall<"Measured usage unit">;
  readonly "maximumUsage": MessageCall<"Maximum measured usage">;
  readonly "requiredFeatures": MessageCall<"Required features">;
  readonly "noDebits": MessageCall<"No debit declared; feature requirements still apply.">;
  readonly "simultaneousDebits": MessageCall<"All declared debits apply together. This is not quota-first fallback to credits.">;
  readonly "zeroUsage": MessageCall<"u is measured usage. Zero usage costs zero for every strategy.">;
  readonly "formula": MessageCall<"Debit formula">;
  readonly "flat": MessageCall<"For u > 0: {amount, number}">;
  readonly "per_unit": MessageCall<"u × {amount, number}">;
  readonly "block": MessageCall<"ceil(u / {size, number}) × {amount, number}">;
  readonly "definitionRules": MessageCall<"Definition rules">;
  readonly "unit": MessageCall<"Unit">;
  readonly "unitMaximum": MessageCall<"Maximum: {maximum, number}">;
  readonly "consumption": MessageCall<"Consumption order">;
  readonly "earliest_expiry_first": MessageCall<"Earliest expiry first">;
  readonly "union": MessageCall<"Union of active feature grants">;
  readonly "max_base_plus_sum": MessageCall<"max(base) + sum(add)">;
  readonly "period": MessageCall<"Quota period">;
  readonly "calendar_utc": MessageCall<"UTC calendar anchor">;
  readonly "subscription_start": MessageCall<"Subscription-start anchor">;
  readonly "walletHelp": MessageCall<"A wallet definition is not a customer balance. Credits are not cash; inspect customer assets for usable and held balances.">;
  readonly "relations": MessageCall<"Version-pinned relationships">;
  readonly "relationshipMap": MessageCall<"One-hop relationship map">;
  readonly "relationshipTable": MessageCall<"Equivalent relationship table">;
  readonly "noRelations": MessageCall<"No direct references in either direction.">;
  readonly "from": MessageCall<"Source">;
  readonly "to": MessageCall<"Target">;
  readonly "relationship": MessageCall<"Relationship">;
  readonly "contains": MessageCall<"Contains">;
  readonly "grants": MessageCall<"Grants">;
  readonly "debits": MessageCall<"Debits">;
  readonly "requires": MessageCall<"Requires">;
  readonly "draftHelp": MessageCall<"Released rules are read-only. Create or clone a new revision, review the JSON, validate and download; publication requires source review and deployment.">;
  readonly "failure": MessageCall<"The operation could not be completed.">;
  readonly "released": MessageCall<"Released source version">;
  readonly "definition": MessageCall<"Select a source definition">;
  readonly "viewRules": MessageCall<"Inspect readable rules">;
  readonly "clone": MessageCall<"Clone to a new revision">;
  readonly "draft": MessageCall<"New release draft">;
  readonly "createDraft": MessageCall<"Create draft">;
  readonly "json": MessageCall<"Draft JSON">;
  readonly "validateExport": MessageCall<"Validate and prepare export">;
  readonly "invalidMetadata": MessageCall<"Enter a valid kind, ID and name within the field limits.">;
  readonly "invalidDraft": MessageCall<"Draft validation failed">;
  readonly "valid": MessageCall<"Draft validated">;
  readonly "exportHelp": MessageCall<"These files are ready for source review. They are not published or active.">;
  readonly "download": MessageCall<"Download JSON">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoverylinksMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["links"]> {
  readonly "unlinked": MessageCall<"No original links recorded">;
  readonly "purchase_only": MessageCall<"Purchase linked; admission unresolved">;
  readonly "admission_only": MessageCall<"Admission linked; purchase unresolved">;
  readonly "linked": MessageCall<"Original links recorded">;
  readonly "conflict": MessageCall<"Original links conflict">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoveryfactsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["facts"]> {
  readonly "no_facts": MessageCall<"No retained payment facts">;
  readonly "pending": MessageCall<"Retained facts await processing">;
  readonly "recorded": MessageCall<"Retained facts processed">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoveryresolutionsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["resolutions"]> {
  readonly "verified_original": MessageCall<"Original Session verified">;
  readonly "no_match_in_population": MessageCall<"No match in queried population">;
  readonly "incomplete": MessageCall<"Inspection incomplete">;
  readonly "ambiguous": MessageCall<"Multiple possible originals">;
  readonly "conflict": MessageCall<"Identity or links conflict">;
  readonly "unavailable": MessageCall<"Provider unavailable">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoverycoverageMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["coverage"]> {
  readonly "complete": MessageCall<"Queried population complete">;
  readonly "incomplete": MessageCall<"Queried population incomplete">;
  readonly "not_performed": MessageCall<"Not queried">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoverydiscoveryMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["discovery"]> {
  readonly "saved_identity": MessageCall<"Saved original identity">;
  readonly "owned_customer": MessageCall<"Original owned customer">;
  readonly "stored_payment": MessageCall<"Stored payment anchor">;
  readonly "not_performed": MessageCall<"No discovery performed">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoverymodesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["modes"]> {
  readonly "test": MessageCall<"Test mode">;
  readonly "live": MessageCall<"Live mode">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoverysessionStatesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["sessionStates"]> {
  readonly "open": MessageCall<"Open">;
  readonly "complete": MessageCall<"Complete">;
  readonly "expired": MessageCall<"Expired">;
  readonly "unknown": MessageCall<"Unknown">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoverypaymentStatesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["paymentStates"]> {
  readonly "paid": MessageCall<"Paid">;
  readonly "unpaid": MessageCall<"Unpaid">;
  readonly "no_payment_required": MessageCall<"No payment required">;
  readonly "unknown": MessageCall<"Unknown">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoveryidentityMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["identity"]> {
  readonly "verified": MessageCall<"Verified">;
  readonly "mismatch": MessageCall<"Mismatch">;
  readonly "incomplete": MessageCall<"Incomplete">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoveryreasonsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]["reasons"]> {
  readonly "no_owned_provider_anchor": MessageCall<"No owned provider anchor">;
  readonly "local_link_conflict": MessageCall<"Local original links conflict">;
  readonly "provider_unavailable": MessageCall<"Provider unavailable">;
  readonly "provider_scope_changed": MessageCall<"Provider account or mode changed">;
  readonly "session_hint_conflict": MessageCall<"Session hint conflicts with saved identity">;
  readonly "population_incomplete": MessageCall<"Queried population incomplete">;
  readonly "multiple_original_sessions": MessageCall<"Multiple original Sessions">;
  readonly "no_match_in_population": MessageCall<"No match in queried population">;
  readonly "session_identity_mismatch": MessageCall<"Session identity mismatch">;
  readonly "session_links_mismatch": MessageCall<"Session links mismatch">;
  readonly "session_state_unknown": MessageCall<"Session state unknown">;
  readonly "session_lines_incomplete": MessageCall<"Session lines incomplete">;
  readonly "session_lines_mismatch": MessageCall<"Session lines mismatch">;
  readonly "session_discount_mismatch": MessageCall<"Original discount mismatch">;
  readonly "session_invoice_incomplete": MessageCall<"Invoice proof incomplete">;
  readonly "session_invoice_mismatch": MessageCall<"Invoice identity mismatch">;
  readonly "session_identity_incomplete": MessageCall<"Session identity incomplete">;
}

export interface ClientAdminBillingCommerceConsolecheckoutRecoveryMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]["checkoutRecovery"]> {
  readonly "title": MessageCall<"Recover original Checkout link">;
  readonly "inspectionTitle": MessageCall<"Original-account inspection">;
  readonly "resolutionLabel": MessageCall<"Original identity">;
  readonly "coverageLabel": MessageCall<"Inspected population">;
  readonly "discoveryLabel": MessageCall<"Discovery anchor">;
  readonly "observedAt": MessageCall<"Observed at">;
  readonly "providerScope": MessageCall<"Stripe account and mode">;
  readonly "originalSession": MessageCall<"Verified original Session">;
  readonly "notRecorded": MessageCall<"Not recorded">;
  readonly "emptyPopulation": MessageCall<"No matching Session in this queried population. This does not prove that no original Session exists.">;
  readonly "sessionId": MessageCall<"Checkout Session">;
  readonly "sessionState": MessageCall<"Session state">;
  readonly "sessionPayment": MessageCall<"Session payment status">;
  readonly "identityLabel": MessageCall<"Identity proof">;
  readonly "expiresAt": MessageCall<"Expires at">;
  readonly "reasonLabel": MessageCall<"Recovery reason">;
  readonly "refreshLocal": MessageCall<"Refresh local links">;
  readonly "sessionHint": MessageCall<"Original Session hint (optional)">;
  readonly "inspect": MessageCall<"Inspect original account">;
  readonly "readFailure": MessageCall<"The current recovery state could not be read. Refresh local links or inspect again explicitly.">;
  readonly "localConfirmed": MessageCall<"Local purchase and admission links match the recorded recovery Session.">;
  readonly "localUnconfirmed": MessageCall<"The recovery receipt is recorded; local links have not yet been confirmed. Refresh local links.">;
  readonly "paymentIndependent": MessageCall<"Link recovery does not record payment, advance coverage, issue referral credit or grant assets. Retained money observations can exist independently.">;
  readonly "linkLabel": MessageCall<"Local links">;
  readonly "paymentLabel": MessageCall<"Retained payment processing">;
  readonly "factCount": MessageCall<"{count, number} facts; {pending, number} unprocessed">;
  readonly "admissionId": MessageCall<"Original admission">;
  readonly "admissionSession": MessageCall<"Admission Session">;
  readonly "recover": MessageCall<"Recover original link">;
  readonly "reasonRequired": MessageCall<"Enter a recovery reason.">;
  readonly "storageBlocked": MessageCall<"The original command cannot be safely saved or read. Recovery is blocked; do not replace its key or terms.">;
  readonly "replay": MessageCall<"Replay saved original command">;
  readonly "unknown": MessageCall<"The result is unconfirmed. Keep the saved Session, reason, target and request key; replay the original command.">;
  readonly "failureCode": MessageCall<"Result code: {code}">;
  readonly "recorded": MessageCall<"Original link recovery receipt recorded">;
  readonly "replayed": MessageCall<"The original successful receipt was replayed.">;
  readonly "firstResult": MessageCall<"The original association command succeeded.">;
  readonly "savedCommand": MessageCall<"Saved original command — reuse its exact terms">;
  readonly "requestKey": MessageCall<"Original request key">;
  readonly "verifiedOnly": MessageCall<"Inspect the original account explicitly. Fresh recovery requires one verified original Session.">;
  readonly "links": ClientAdminBillingCommerceConsolecheckoutRecoverylinksMessages;
  readonly "facts": ClientAdminBillingCommerceConsolecheckoutRecoveryfactsMessages;
  readonly "resolutions": ClientAdminBillingCommerceConsolecheckoutRecoveryresolutionsMessages;
  readonly "coverage": ClientAdminBillingCommerceConsolecheckoutRecoverycoverageMessages;
  readonly "discovery": ClientAdminBillingCommerceConsolecheckoutRecoverydiscoveryMessages;
  readonly "modes": ClientAdminBillingCommerceConsolecheckoutRecoverymodesMessages;
  readonly "sessionStates": ClientAdminBillingCommerceConsolecheckoutRecoverysessionStatesMessages;
  readonly "paymentStates": ClientAdminBillingCommerceConsolecheckoutRecoverypaymentStatesMessages;
  readonly "identity": ClientAdminBillingCommerceConsolecheckoutRecoveryidentityMessages;
  readonly "reasons": ClientAdminBillingCommerceConsolecheckoutRecoveryreasonsMessages;
}

export interface ClientAdminBillingCommerceConsoleMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["CommerceConsole"]> {
  readonly "purchases": MessageCall<"Purchases">;
  readonly "subscriptions": MessageCall<"Subscriptions">;
  readonly "fulfillments": MessageCall<"Fulfillments">;
  readonly "purchasesHelp": MessageCall<"Search stored purchases by checkout actor or workspace member email. Dates filter purchase creation; provider IDs require account, mode and object type.">;
  readonly "subscriptionsHelp": MessageCall<"Native purchase projections and legacy team mirrors keep their source and relationship limits. Dates filter record creation.">;
  readonly "fulfillmentsHelp": MessageCall<"Search original effects across an explicit scope. Select whether dates mean creation, due time or last update. Future plans are not delivered benefits.">;
  readonly "search": MessageCall<"Apply filters">;
  readonly "reset": MessageCall<"Reset">;
  readonly "actorEmail": MessageCall<"Checkout actor email">;
  readonly "memberEmail": MessageCall<"Workspace member email">;
  readonly "purchaseId": MessageCall<"Purchase ID">;
  readonly "fulfillmentId": MessageCall<"Fulfillment ID">;
  readonly "subscriptionId": MessageCall<"Subscription ID">;
  readonly "subscriptionItemId": MessageCall<"Subscription item ID">;
  readonly "customerId": MessageCall<"Provider customer ID">;
  readonly "sourceId": MessageCall<"Original source ID">;
  readonly "source": MessageCall<"Source">;
  readonly "allSources": MessageCall<"All sources">;
  readonly "native": MessageCall<"Native purchase">;
  readonly "legacy": MessageCall<"Legacy team mirror">;
  readonly "purchase": MessageCall<"Purchase">;
  readonly "manual": MessageCall<"Manual grant">;
  readonly "status": MessageCall<"Recorded status">;
  readonly "code": MessageCall<"Native reason code">;
  readonly "from": MessageCall<"From (UTC, inclusive)">;
  readonly "until": MessageCall<"Until (UTC, exclusive)">;
  readonly "createdAt": MessageCall<"Created at (UTC)">;
  readonly "updatedAt": MessageCall<"Updated at (UTC)">;
  readonly "dueAt": MessageCall<"Due at (UTC)">;
  readonly "timeField": MessageCall<"Date filter field">;
  readonly "scopeAndReferences": MessageCall<"Scope and exact references">;
  readonly "scope": MessageCall<"Search scope">;
  readonly "platform": MessageCall<"Platform">;
  readonly "workspace": MessageCall<"Workspace">;
  readonly "exactTarget": MessageCall<"Exact workspace/resource target">;
  readonly "workspaceId": MessageCall<"Workspace ID">;
  readonly "includeResources": MessageCall<"Include resource branches">;
  readonly "resourceKind": MessageCall<"Resource type">;
  readonly "resourceId": MessageCall<"Resource ID">;
  readonly "yes": MessageCall<"Yes">;
  readonly "no": MessageCall<"No">;
  readonly "unknown": MessageCall<"Unknown">;
  readonly "productId": MessageCall<"Product ID">;
  readonly "revision": MessageCall<"Fixed revision">;
  readonly "packageId": MessageCall<"Package ID">;
  readonly "effectId": MessageCall<"Effect ID">;
  readonly "accountId": MessageCall<"Provider account ID">;
  readonly "mode": MessageCall<"Provider mode">;
  readonly "live": MessageCall<"Live">;
  readonly "test": MessageCall<"Test">;
  readonly "providerKind": MessageCall<"Provider object type">;
  readonly "providerId": MessageCall<"Provider object ID">;
  readonly "observed": MessageCall<"Stored facts observed at {at}">;
  readonly "incomplete": MessageCall<"Coverage is limited">;
  readonly "limitation": MessageCall<"{code, select, only_persisted_provider_links {Only persisted local provider links are searchable.} legacy_provider_scope_unverified {Legacy provider account and mode are unverified.} provider_history_not_mirrored {This is not a complete provider payment history.} cash_amount_not_available {Cash received is not recorded in these facts.} native_status_is_payment_projection {Native status is a purchase payment projection, not a full provider subscription status.} subscription_history_not_mirrored {Provider subscription history is not mirrored.} legacy_historical_product_unknown {Legacy fixed product revisions are unknown.} sources_not_deduplicated {Native and legacy records are not deduplicated without verified identity.} historical_rule_unavailable {The historical rule is unavailable; effect relationships cannot be proved.} confirmed_payment_not_available {No confirmed paid coverage is available for this relationship.} payment_fact_not_found_in_scope {The selected payment fact was not found in scope.} payment_relation_limit_exceeded {This relationship exceeds the supported bound.} other {Coverage limitation: {code}}}">;
  readonly "queryDetails": MessageCall<"Query details">;
  readonly "recordDetails": MessageCall<"Record details">;
  readonly "openInvestigation": MessageCall<"Open full investigation">;
  readonly "close": MessageCall<"Close">;
  readonly "json": MessageCall<"Technical data">;
  readonly "paging": MessageCall<"Commerce result navigation">;
  readonly "pageCount": MessageCall<"{count, number} records on this page">;
  readonly "firstPage": MessageCall<"First page">;
  readonly "nextPage": MessageCall<"Next page">;
  readonly "invalidFilters": MessageCall<"These filters are invalid. Check paired resource fields, fixed revisions, provider scope, dates (maximum 90 days), and cursor.">;
  readonly "readFailed": MessageCall<"Records could not be loaded. Retry this URL; the failure does not mean there are no records.">;
  readonly "empty": MessageCall<"No stored records match these filters.">;
  readonly "beneficiary": MessageCall<"Beneficiary workspace / resource">;
  readonly "actor": MessageCall<"Actor">;
  readonly "fixedProduct": MessageCall<"Fixed product revision">;
  readonly "paymentState": MessageCall<"Purchase / payment state">;
  readonly "fulfillmentCounts": MessageCall<"Effect counts by execution state">;
  readonly "review": MessageCall<"Investigation / review">;
  readonly "reviewRequired": MessageCall<"Manual review required">;
  readonly "paymentPending": MessageCall<"A confirmed payment fact awaits processing. This does not prove delivery.">;
  readonly "nextAttemptAt": MessageCall<"Next attempt (UTC)">;
  readonly "attemptCount": MessageCall<"Recorded attempt count">;
  readonly "effect": MessageCall<"Effect">;
  readonly "executionState": MessageCall<"Execution state">;
  readonly "actualGrant": MessageCall<"Actual grant reference">;
  readonly "purchaseRelation": MessageCall<"Purchase relationship">;
  readonly "relationUnknown": MessageCall<"No verified native purchase link">;
  readonly "providerScope": MessageCall<"Provider account / mode">;
  readonly "scopeUnknown": MessageCall<"Account / mode unverified">;
  readonly "accessExpiresAt": MessageCall<"Recorded access expiry (UTC)">;
  readonly "cancelAtPeriodEnd": MessageCall<"Recorded period-end cancellation">;
  readonly "subscriptionsLimit": MessageCall<"Native status reflects purchase payment state. Legacy records may lack fixed product, account or mode. Matching subscription IDs alone do not prove duplicate identity.">;
  readonly "purchaseMeaning": MessageCall<"Payment, delivery and current access are separate facts. Fixed prices are terms, not cash received.">;
  readonly "reviewHelp": MessageCall<"Processing a payment fact does not resolve refund or dispute review. Use the original review record.">;
  readonly "purchaseFacts": MessageCall<"Purchase facts">;
  readonly "quantity": MessageCall<"Quantity">;
  readonly "fixedPrice": MessageCall<"Fixed price per unit">;
  readonly "cancelAt": MessageCall<"Recorded cancellation time (UTC)">;
  readonly "binding": MessageCall<"Original provider binding">;
  readonly "providerProduct": MessageCall<"Provider product ID">;
  readonly "providerPrice": MessageCall<"Provider price ID">;
  readonly "sessionId": MessageCall<"Checkout session ID">;
  readonly "dateWindow": MessageCall<"Detail date window">;
  readonly "detailTimeHelp": MessageCall<"Empty dates show the original object’s retained history with bounded pages. An explicit range is limited to 90 days. Payment dates mean occurrence; effect dates mean creation; attempt dates mean start.">;
  readonly "paymentFacts": MessageCall<"Payment facts and coverage periods">;
  readonly "paymentFactId": MessageCall<"Payment fact ID">;
  readonly "paymentFactsHelp": MessageCall<"Facts retain their original coverage and event identity. Processed time is not delivery proof. Cash totals are unavailable unless an explicit reversal records them.">;
  readonly "coverage": MessageCall<"Coverage key / UTC period">;
  readonly "occurredAt": MessageCall<"Occurred at (UTC)">;
  readonly "recordedAt": MessageCall<"Recorded at (UTC)">;
  readonly "processedAt": MessageCall<"Processed at (UTC)">;
  readonly "reversal": MessageCall<"Recorded reversal">;
  readonly "reversalAmount": MessageCall<"Reversed {amount} of recorded {total}">;
  readonly "relatedEffects": MessageCall<"Related effects">;
  readonly "inspectEffects": MessageCall<"Inspect this coverage’s effects">;
  readonly "allEffects": MessageCall<"All purchase effects">;
  readonly "effectsHelp": MessageCall<"Scheduled effects are plans. Success references an actual grant, whose present validity and usable balance require the customer assets view. Missing relationships remain unknown.">;
  readonly "fulfillmentFacts": MessageCall<"Original fulfillment facts">;
  readonly "noGrant": MessageCall<"No actual grant is referenced">;
  readonly "grantReferenceHelp": MessageCall<"A grant reference proves a persisted result, not its current usable balance.">;
  readonly "fixedEffect": MessageCall<"Fixed effect terms">;
  readonly "definition": MessageCall<"Fixed definition">;
  readonly "ruleAmount": MessageCall<"Rule amount per quantity">;
  readonly "enabled": MessageCall<"Feature enabled">;
  readonly "startsAt": MessageCall<"Starts at (UTC)">;
  readonly "expiresAt": MessageCall<"Expires at (UTC)">;
  readonly "periodEnd": MessageCall<"Coverage end (UTC)">;
  readonly "attempts": MessageCall<"Original fulfillment attempts">;
  readonly "attemptId": MessageCall<"Attempt ID">;
  readonly "startedAt": MessageCall<"Started at (UTC)">;
  readonly "endedAt": MessageCall<"Ended at (UTC)">;
  readonly "attemptsHelp": MessageCall<"This is an independently paged attempt history. An empty page does not mean no attempts exist outside its date filter.">;
  readonly "failureReason": MessageCall<"Original failure reason">;
  readonly "purchaseDetail": MessageCall<"Purchase investigation">;
  readonly "fulfillmentDetail": MessageCall<"Fulfillment investigation">;
  readonly "backToResults": MessageCall<"Back to query results">;
  readonly "retry": MessageCall<"Retry original fulfillment">;
  readonly "retryHelp": MessageCall<"Confirm a reason before retrying this original effect. Applied effects stay deduplicated; this action creates no replacement grant.">;
  readonly "reason": MessageCall<"Recovery reason">;
  readonly "reasonRequired": MessageCall<"Enter a valid bounded reason.">;
  readonly "requestKey": MessageCall<"Original request key">;
  readonly "recoveryRecorded": MessageCall<"Original fulfillment result recorded.">;
  readonly "recoveryUnknown": MessageCall<"Keep this request key and reason. If the reply is lost or fails, replay this exact request to confirm its result.">;
  readonly "storageUnavailable": MessageCall<"Browser session storage is unavailable. Keep the visible request key before leaving this page.">;
  readonly "originalResult": MessageCall<"Original fulfillment result: {id}">;
  readonly "grantResult": MessageCall<"Actual grant reference: {id}">;
  readonly "replayRequest": MessageCall<"Replay original request">;
  readonly "newAttempt": MessageCall<"Start another confirmed attempt">;
  readonly "phase": MessageCall<"Execution timing">;
  readonly "state": MessageCall<"{value, select, pending {Pending} paid {Paid} refunded {Refunded} disputed {Disputed} canceled {Canceled} scheduled {Scheduled, not delivered} processing {Processing} retry_wait {Waiting to retry} blocked {Blocked} succeeded {Execution succeeded} active {Active} trialing {Trialing} past_due {Past due} unpaid {Unpaid} incomplete {Incomplete} incomplete_expired {Incomplete, expired} paused {Paused} unknown {Unknown} other {Recorded: {value}}}">;
  readonly "phaseValue": MessageCall<"{value, select, future {Future plan} due {Due for execution} processing {Processing} waiting_retry {Waiting for automatic retry} retry_due {Retry due} blocked {Blocked} succeeded {Execution succeeded} canceled {Canceled} other {{value}}}">;
  readonly "interval": MessageCall<"{value, select, month {month} year {year} once {one-time purchase} other {{value}}}">;
  readonly "effectKind": MessageCall<"{value, select, feature {Feature access} capacity {Capacity} period_quota {Period quota} credit_grant {Credit grant} other {{value}}}">;
  readonly "providerObject": MessageCall<"{value, select, session {Checkout session} customer {Customer} subscription {Subscription} item {Subscription item} invoice {Invoice} payment_intent {Payment intent} charge {Charge} event {Event} price {Price} product {Product} other {{value}}}">;
  readonly "checkoutRecovery": ClientAdminBillingCommerceConsolecheckoutRecoveryMessages;
  readonly "checkoutRecoveryFailure": MessageCall<"Original Checkout link recovery could not be confirmed. Keep the saved command unchanged.">;
}

export interface ClientAdminBillingConsoleCommonMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["ConsoleCommon"]> {
  readonly "navigation": MessageCall<"Billing management">;
  readonly "workbench": MessageCall<"Workbench">;
  readonly "catalog": MessageCall<"Products & entitlements">;
  readonly "purchases": MessageCall<"Purchases & subscriptions">;
  readonly "workspaces": MessageCall<"Customer assets">;
  readonly "operations": MessageCall<"Usage records">;
  readonly "audit": MessageCall<"Audit records">;
}

export interface ClientAdminBillingWorkbenchConsoleMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]["WorkbenchConsole"]> {
  readonly "eventId": MessageCall<"Event ID">;
  readonly "title": MessageCall<"Billing workbench">;
  readonly "description": MessageCall<"Investigate persisted billing exceptions and record staff decisions.">;
  readonly "auditTitle": MessageCall<"Process event audit">;
  readonly "reviewAuditTitle": MessageCall<"Review decisions">;
  readonly "reviewTitle": MessageCall<"Review original record">;
  readonly "auditDescription": MessageCall<"One row per immutable process event, ordered by sequence. Recorded and occurred times can differ.">;
  readonly "reviewDescription": MessageCall<"Reviews record staff decisions. They do not change payment facts, grant rights, issue cash refunds or release holds.">;
  readonly "reviewFailure": MessageCall<"The review could not be recorded. Keep the same request identity and retry.">;
  readonly "loadFailure": MessageCall<"The records could not be read. Check the filters and retry.">;
  readonly "empty": MessageCall<"No records match this scope and time window.">;
  readonly "observedAt": MessageCall<"Observed at (UTC)">;
  readonly "recordedAt": MessageCall<"Recorded at (UTC)">;
  readonly "occurredAt": MessageCall<"Occurred at (UTC)">;
  readonly "updatedAt": MessageCall<"Updated at (UTC)">;
  readonly "createdAt": MessageCall<"Created at (UTC)">;
  readonly "dueAt": MessageCall<"Due at (UTC)">;
  readonly "nextAttemptAt": MessageCall<"Automatic retry at (UTC)">;
  readonly "processedAt": MessageCall<"Payment processing recorded at (UTC)">;
  readonly "unknown": MessageCall<"Unknown / not recorded">;
  readonly "never": MessageCall<"Not recorded">;
  readonly "category": MessageCall<"Queue">;
  readonly "object": MessageCall<"Original object">;
  readonly "scope": MessageCall<"Scope">;
  readonly "workspaceId": MessageCall<"Workspace ID">;
  readonly "resourceKind": MessageCall<"Resource kind">;
  readonly "resourceId": MessageCall<"Resource ID">;
  readonly "includeResources": MessageCall<"Include resource branches">;
  readonly "platform": MessageCall<"Entire platform">;
  readonly "workspace": MessageCall<"Workspace">;
  readonly "target": MessageCall<"Exact target">;
  readonly "yes": MessageCall<"Yes">;
  readonly "no": MessageCall<"No">;
  readonly "from": MessageCall<"From (UTC, inclusive)">;
  readonly "until": MessageCall<"Until (UTC, exclusive)">;
  readonly "apply": MessageCall<"Apply filters">;
  readonly "reset": MessageCall<"Reset">;
  readonly "next": MessageCall<"Next page">;
  readonly "first": MessageCall<"First page">;
  readonly "open": MessageCall<"Investigate / review">;
  readonly "original": MessageCall<"Open original details and supported actions">;
  readonly "back": MessageCall<"Return to query results">;
  readonly "audit": MessageCall<"Process events">;
  readonly "reviews": MessageCall<"Recorded reviews">;
  readonly "status": MessageCall<"State">;
  readonly "sourceId": MessageCall<"Source / correlation ID">;
  readonly "code": MessageCall<"Reason code">;
  readonly "definition": MessageCall<"Fixed definition">;
  readonly "age": MessageCall<"Age at observation (minutes)">;
  readonly "sequence": MessageCall<"Sequence">;
  readonly "actorId": MessageCall<"Actor ID">;
  readonly "actorKind": MessageCall<"Actor kind">;
  readonly "action": MessageCall<"Event type">;
  readonly "outcome": MessageCall<"Event payload kind">;
  readonly "reason": MessageCall<"Reason">;
  readonly "decision": MessageCall<"Decision">;
  readonly "result": MessageCall<"Evidence and result">;
  readonly "follow_up": MessageCall<"Follow up required">;
  readonly "escalated": MessageCall<"Escalated">;
  readonly "checked": MessageCall<"Checked and recorded">;
  readonly "linkedActionKind": MessageCall<"Related action type (optional)">;
  readonly "linkedActionId": MessageCall<"Related action ID (optional)">;
  readonly "fulfillment_attempt": MessageCall<"Fulfillment attempt">;
  readonly "billing_event": MessageCall<"Billing event">;
  readonly "requestKey": MessageCall<"Request identity">;
  readonly "recordReview": MessageCall<"Record review">;
  readonly "reviewSaved": MessageCall<"Review recorded">;
  readonly "newReview": MessageCall<"Start another review">;
  readonly "reviewReceipt": MessageCall<"Durable review receipt">;
  readonly "reviewHistory": MessageCall<"Recorded decisions for this object">;
  readonly "subjectKind": MessageCall<"Object kind">;
  readonly "subjectId": MessageCall<"Object ID">;
  readonly "fulfillment": MessageCall<"Fulfillment">;
  readonly "payment": MessageCall<"Payment fact">;
  readonly "operation": MessageCall<"Usage operation">;
  readonly "grant": MessageCall<"Grant">;
  readonly "user": MessageCall<"User">;
  readonly "system": MessageCall<"System">;
  readonly "provider": MessageCall<"Provider">;
  readonly "timeField": MessageCall<"Time filter basis">;
  readonly "recorded": MessageCall<"Local recorded time">;
  readonly "occurred": MessageCall<"External occurred time">;
  readonly "evidence": MessageCall<"Execution evidence">;
  readonly "providerObjectId": MessageCall<"Provider object ID">;
  readonly "requiresReview": MessageCall<"Provider reversal requires review">;
  readonly "salesTitle": MessageCall<"New sales blocked by configuration">;
  readonly "salesDescription": MessageCall<"Current exact sale versions only. Readiness is configuration evidence, not a live payment test.">;
  readonly "salesEmpty": MessageCall<"No current sales are blocked by configuration.">;
  readonly "bindings": MessageCall<"Inspect bindings and setup requirements">;
  readonly "sales": MessageCall<"Sale">;
  readonly "coverageTitle": MessageCall<"Query coverage and exception thresholds">;
  readonly "paging": MessageCall<"Result pagination">;
  readonly "pageOnly": MessageCall<"This page only; use the next-page link for more records.">;
  readonly "coverage": MessageCall<"Only persisted facts in the selected recorded-time window are covered; unrecorded webhook failures are unknown.">;
  readonly "policy": MessageCall<"Investigation thresholds: overdue fulfillment {fulfillment, number} minutes; delayed paid fact {payment, number} minutes; stale usage {usage, number} minutes. Future scheduled effects are excluded.">;
  readonly "settlementHelp": MessageCall<"Only the trusted execution or recovery service can certify actual usage or release a hold. This review records findings.">;
  readonly "paymentHelp": MessageCall<"Processed means the receipt was handled; it does not prove fulfillment or clear a reversal review.">;
  readonly "retryHelp": MessageCall<"Open the original fulfillment to inspect attempts and retry the same logical effect through the existing service.">;
  readonly "fulfillment_blocked": MessageCall<"Blocked fulfillment">;
  readonly "fulfillment_retry_wait": MessageCall<"Waiting for automatic retry">;
  readonly "fulfillment_overdue": MessageCall<"Overdue fulfillment execution">;
  readonly "payment_delayed": MessageCall<"Delayed paid receipt processing">;
  readonly "payment_review": MessageCall<"Refund / dispute review">;
  readonly "usage_reconciliation": MessageCall<"Usage outcome requires reconciliation">;
  readonly "usage_stale": MessageCall<"Long-running hold or execution">;
  readonly "usage": MessageCall<"Usage">;
  readonly "balance": MessageCall<"Balance">;
  readonly "declined": MessageCall<"Declined">;
  readonly "details": MessageCall<"Original stored facts">;
  readonly "rawEvent": MessageCall<"Event payload">;
  readonly "invalidLink": MessageCall<"This action must belong to the reviewed object.">;
  readonly "lockedReview": MessageCall<"A submitted request retains its original values. Retry it unchanged if its result is unknown; use a new identity only for another decision.">;
  readonly "windowHelp": MessageCall<"Each query covers at most 90 days. Change the date window to investigate older records.">;
}

export interface ClientAdminBillingMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Billing"]> {
  readonly "AssetsConsole": ClientAdminBillingAssetsConsoleMessages;
  readonly "CatalogConsole": ClientAdminBillingCatalogConsoleMessages;
  readonly "CommerceConsole": ClientAdminBillingCommerceConsoleMessages;
  readonly "ConsoleCommon": ClientAdminBillingConsoleCommonMessages;
  readonly "WorkbenchConsole": ClientAdminBillingWorkbenchConsoleMessages;
  readonly "buckets": MessageCall<"Credit and quota batches">;
  readonly "recordedAvailable": MessageCall<"Recorded remainder">;
  readonly "currentBalancesHelp": MessageCall<"Current usable balances apply expiry, revocation and shared quota limits. Inspect batches for the underlying facts.">;
  readonly "title": MessageCall<"Billing administration">;
  readonly "catalog": MessageCall<"Catalog">;
  readonly "workspaces": MessageCall<"Workspaces">;
  readonly "catalogDescription": MessageCall<"Inspect fixed revisions, prepare a new release and review sales readiness.">;
  readonly "released": MessageCall<"Released">;
  readonly "immutable": MessageCall<"Released JSON is immutable. Clone a revision to prepare changes.">;
  readonly "draft": MessageCall<"New release draft">;
  readonly "draftHelp": MessageCall<"Choose a type, edit its JSON, then validate and download for repository review. Downloading does not publish.">;
  readonly "kind": MessageCall<"Type">;
  readonly "id": MessageCall<"Identifier">;
  readonly "name": MessageCall<"Name">;
  readonly "revision": MessageCall<"Revision">;
  readonly "definition": MessageCall<"Definition">;
  readonly "feature": MessageCall<"Feature">;
  readonly "capacity": MessageCall<"Capacity">;
  readonly "period_quota": MessageCall<"Period quota">;
  readonly "credit_wallet": MessageCall<"Credit wallet">;
  readonly "package": MessageCall<"Package">;
  readonly "product": MessageCall<"Product">;
  readonly "meter": MessageCall<"Meter">;
  readonly "createDraft": MessageCall<"Create draft">;
  readonly "clone": MessageCall<"Clone revision">;
  readonly "json": MessageCall<"Release JSON">;
  readonly "validateExport": MessageCall<"Validate and export">;
  readonly "download": MessageCall<"Download JSON">;
  readonly "valid": MessageCall<"Validated against the released catalog.">;
  readonly "sales": MessageCall<"Sales and Stripe bindings">;
  readonly "readinessHelp": MessageCall<"Readiness reflects configured account, mode and price terms.">;
  readonly "status": MessageCall<"Status">;
  readonly "source": MessageCall<"Source">;
  readonly "scope": MessageCall<"Scope">;
  readonly "workspaceScope": MessageCall<"Workspace">;
  readonly "resourceKind": MessageCall<"Resource type">;
  readonly "resourceId": MessageCall<"Resource identifier">;
  readonly "search": MessageCall<"Search workspaces">;
  readonly "searchHelp": MessageCall<"Search by workspace name, slug or member email.">;
  readonly "open": MessageCall<"Open billing">;
  readonly "back": MessageCall<"Back to workspace">;
  readonly "previous": MessageCall<"Previous">;
  readonly "next": MessageCall<"Next">;
  readonly "empty": MessageCall<"No records match this scope.">;
  readonly "grants": MessageCall<"Grants">;
  readonly "balances": MessageCall<"Balances">;
  readonly "operations": MessageCall<"Usage operations">;
  readonly "fulfillments": MessageCall<"Fulfillment">;
  readonly "ledger": MessageCall<"Ledger">;
  readonly "events": MessageCall<"Events">;
  readonly "available": MessageCall<"Available">;
  readonly "held": MessageCall<"Held">;
  readonly "consumed": MessageCall<"Consumed">;
  readonly "startsAt": MessageCall<"Starts at (UTC)">;
  readonly "expiresAt": MessageCall<"Expires at (UTC, optional)">;
  readonly "never": MessageCall<"No expiry">;
  readonly "reason": MessageCall<"Reason">;
  readonly "grant": MessageCall<"Grant package">;
  readonly "preview": MessageCall<"Preview grant">;
  readonly "previewHelp": MessageCall<"Review the exact effects before executing. Dates and scope are fixed by this preview.">;
  readonly "executeGrant": MessageCall<"Execute this grant">;
  readonly "requestKey": MessageCall<"Request key">;
  readonly "requestHelp": MessageCall<"Keep this key when retrying an uncertain response. Use a new key only for a new intended action.">;
  readonly "newOperation": MessageCall<"New operation">;
  readonly "adjust": MessageCall<"Adjust credits">;
  readonly "wallet": MessageCall<"Wallet">;
  readonly "amount": MessageCall<"Signed integer amount">;
  readonly "adjustHelp": MessageCall<"Append a ledger adjustment. Negative amounts cannot remove held or consumed credits.">;
  readonly "revoke": MessageCall<"Revoke grant">;
  readonly "revokeHelp": MessageCall<"Reverse the unused remainder and retain held and consumed facts.">;
  readonly "retry": MessageCall<"Retry original fulfillment">;
  readonly "retryHelp": MessageCall<"Retry the original effect identity. Applied effects remain deduplicated.">;
  readonly "success": MessageCall<"Operation recorded.">;
  readonly "failure": MessageCall<"The operation could not be completed.">;
  readonly "details": MessageCall<"Details">;
  readonly "attempts": MessageCall<"Attempts">;
  readonly "filter": MessageCall<"Apply filters">;
  readonly "all": MessageCall<"All">;
  readonly "from": MessageCall<"From (UTC)">;
  readonly "until": MessageCall<"Until (UTC)">;
  readonly "eventType": MessageCall<"Event type">;
  readonly "operationId": MessageCall<"Operation identifier">;
  readonly "ready": MessageCall<"Ready">;
  readonly "unbound": MessageCall<"Unbound">;
  readonly "blocked": MessageCall<"Blocked">;
  readonly "scheduled": MessageCall<"Scheduled">;
  readonly "pending": MessageCall<"Pending">;
  readonly "processing": MessageCall<"Processing">;
  readonly "retry_wait": MessageCall<"Waiting to retry">;
  readonly "succeeded": MessageCall<"Succeeded">;
  readonly "canceled": MessageCall<"Canceled">;
  readonly "active": MessageCall<"Active">;
  readonly "expired": MessageCall<"Expired">;
  readonly "revoked": MessageCall<"Revoked">;
  readonly "reserved": MessageCall<"Reserved">;
  readonly "started": MessageCall<"Started">;
  readonly "reconciliation_required": MessageCall<"Reconciliation required">;
  readonly "committed": MessageCall<"Committed">;
  readonly "actor": MessageCall<"Actor">;
  readonly "time": MessageCall<"Time">;
  readonly "reference": MessageCall<"Reference">;
  readonly "raw": MessageCall<"Record JSON">;
  readonly "noPackages": MessageCall<"Publish a package in the catalog before granting.">;
  readonly "result": MessageCall<"Durable result">;
  readonly "notFound": MessageCall<"Record not found in this workspace.">;
}

export interface ClientAdminBlockedEmailsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["BlockedEmails"]> {
  readonly "metaTitle": MessageCall<"Blocked Emails">;
  readonly "metaDescription": MessageCall<"Email patterns that cannot register an account">;
  readonly "title": MessageCall<"Blocked emails">;
  readonly "description": MessageCall<"Patterns that cannot create an account, newest first. An existing account is stopped by a ban instead.">;
  readonly "loadError": MessageCall<"Failed to fetch the blocklist">;
  readonly "removeError": MessageCall<"Could not remove the entry.">;
  readonly "removed": MessageCall<"Blocklist entry removed.">;
  readonly "loading": MessageCall<"Loading...">;
  readonly "error": MessageCall<"Error: {message}">;
  readonly "empty": MessageCall<"No blocked emails">;
  readonly "itemSingular": MessageCall<"pattern">;
  readonly "itemPlural": MessageCall<"patterns">;
  readonly "pattern": MessageCall<"Pattern">;
  readonly "matches": MessageCall<"Matches">;
  readonly "reason": MessageCall<"Reason">;
  readonly "addedBy": MessageCall<"Added by">;
  readonly "added": MessageCall<"Added">;
  readonly "oneAddress": MessageCall<"One address">;
  readonly "wholeDomain": MessageCall<"Whole domain">;
  readonly "domainAndSubdomains": MessageCall<"Domain and subdomains">;
  readonly "remove": MessageCall<"Remove">;
  readonly "removing": MessageCall<"Removing...">;
  readonly "removeTitle": MessageCall<"Remove this blocklist entry?">;
  readonly "removeDescription": MessageCall<"<pattern>{value}</pattern> will be able to register again. Accounts that already exist are unaffected either way — a blocklist entry never banned them.">;
  readonly "addError": MessageCall<"Could not add the entry.">;
  readonly "addedToast": MessageCall<"Pattern added to the blocklist.">;
  readonly "blockAddress": MessageCall<"Block an address">;
  readonly "addTitle": MessageCall<"Block an email address">;
  readonly "addDescription": MessageCall<"A blocked pattern stops new account creation. It does not ban the accounts that already exist — ban those one at a time from the users list.">;
  readonly "patternHelp": MessageCall<"<email>spam@example.com</email> blocks one address, <domain>*@example.com</domain> a whole domain, and <suffix>*@*.example.com</suffix> that domain and every subdomain.">;
  readonly "noMatches": MessageCall<"No existing account matches this pattern.">;
  readonly "matchPreview": MessageCall<"{count, plural, one {# existing account matches} other {# existing accounts match}} this pattern. They keep their access. <review>Review them</review>.">;
  readonly "optionalReason": MessageCall<"Reason (optional)">;
  readonly "reasonPlaceholder": MessageCall<"Disposable address provider">;
  readonly "reasonHelp": MessageCall<"Staff-only. Nobody outside the panel sees it.">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "adding": MessageCall<"Adding...">;
  readonly "add": MessageCall<"Add to blocklist">;
  readonly "actions": MessageCall<"Actions">;
  readonly "scopeNotice": MessageCall<"Registration restrictions prevent new accounts. Existing accounts keep their access until individually banned.">;
  readonly "previewLoading": MessageCall<"Checking existing accounts…">;
  readonly "previewError": MessageCall<"Could not preview matching accounts. You can retry by leaving the pattern field again.">;
}

export interface ClientAdminCmsLabelsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CmsLabels"]> {
  readonly "blogSingular": MessageCall<"Blog">;
  readonly "blogPlural": MessageCall<"Blogs">;
  readonly "docSingular": MessageCall<"Doc">;
  readonly "docPlural": MessageCall<"Docs">;
  readonly "docsNavigation": MessageCall<"Docs Navigation">;
  readonly "blogDescription": MessageCall<"Articles and updates from the team: product news, engineering notes, and guides published on the marketing site.">;
  readonly "docsDescription": MessageCall<"Product documentation for this application: how it works, how to run and deploy it, and how to use its features.">;
  readonly "docsNavigationDescription": MessageCall<"Manage the docs sidebar structure and canonical public URLs">;
  readonly "excerpt": MessageCall<"Excerpt">;
}

export interface ClientAdminCmsToolsMediaMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CmsTools"]["Media"]> {
  readonly "metaTitle": MessageCall<"Media Library | Admin">;
  readonly "metaDescription": MessageCall<"Manage uploaded media files">;
  readonly "title": MessageCall<"Media Library">;
  readonly "description": MessageCall<"View and manage all uploaded media files">;
  readonly "uploadedMedia": MessageCall<"Uploaded Media">;
  readonly "uploadedDescription": MessageCall<"All images and files uploaded through the CMS">;
  readonly "loadError": MessageCall<"Error loading media: {message}">;
  readonly "emptyTitle": MessageCall<"No media files">;
  readonly "emptyDescription": MessageCall<"Upload images through the CMS editor to see them here.">;
  readonly "preview": MessageCall<"Preview">;
  readonly "fileName": MessageCall<"File Name">;
  readonly "altText": MessageCall<"Alt Text">;
  readonly "type": MessageCall<"Type">;
  readonly "size": MessageCall<"Size">;
  readonly "usage": MessageCall<"Usage">;
  readonly "uploaded": MessageCall<"Uploaded">;
  readonly "actions": MessageCall<"Actions">;
  readonly "noAltText": MessageCall<"No alt text">;
  readonly "entryCount": MessageCall<"{count, plural, one {# entry} other {# entries}}">;
  readonly "unused": MessageCall<"Unused">;
  readonly "pagination": MessageCall<"Page {page, number} of {pages, number} ({total, number} total)">;
  readonly "previous": MessageCall<"Previous">;
  readonly "next": MessageCall<"Next">;
  readonly "viewDetails": MessageCall<"View media details">;
  readonly "deleteError": MessageCall<"Failed to delete media">;
  readonly "deleteSuccess": MessageCall<"Media deleted successfully">;
  readonly "edgePurgeFailedTitle": MessageCall<"Media deleted, but the edge cache purge failed">;
  readonly "edgePurgeFailedDescription": MessageCall<"Cloudflare can keep serving the image for up to {days, number} days.">;
  readonly "deleteUsedTooltip": MessageCall<"Cannot delete: Used in {count, plural, one {# entry} other {# entries}}">;
  readonly "deleteTooltip": MessageCall<"Delete this media file">;
  readonly "deleteTitle": MessageCall<"Delete Media File">;
  readonly "deleteUsedDescription": MessageCall<"This media file is currently used in {count, plural, one {# entry} other {# entries}}. Remove it from all entries before deleting.">;
  readonly "deleteDescription": MessageCall<"Are you sure you want to delete this media file? This action cannot be undone and the file will be permanently removed from storage.">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "deleting": MessageCall<"Deleting...">;
  readonly "delete": MessageCall<"Delete">;
  readonly "detailMetaTitle": MessageCall<"Media Details | Admin">;
  readonly "detailMetaDescription": MessageCall<"View media file details and usage">;
  readonly "detailTitle": MessageCall<"Media Details">;
  readonly "backToLibrary": MessageCall<"Back to media library">;
  readonly "noPreview": MessageCall<"No preview available">;
  readonly "openNewTab": MessageCall<"Open in New Tab">;
  readonly "fileInformation": MessageCall<"File Information">;
  readonly "dimensions": MessageCall<"Dimensions">;
  readonly "pixelDimensions": MessageCall<"{width, number} × {height, number} px">;
  readonly "r2Key": MessageCall<"R2 Key">;
  readonly "usedInEntries": MessageCall<"Used In Entries">;
  readonly "usageDescription": MessageCall<"This media file is used in {entries, plural, one {# entry} other {# entries}} across {collections, plural, one {# collection} other {# collections}}">;
  readonly "noUsage": MessageCall<"This media file is not used in any entries yet.">;
  readonly "altUpdateSuccess": MessageCall<"Alt text updated successfully">;
  readonly "altUpdateError": MessageCall<"Failed to update alt text">;
  readonly "edit": MessageCall<"Edit">;
  readonly "noAltTextSet": MessageCall<"No alt text set">;
  readonly "altPlaceholder": MessageCall<"Enter descriptive alt text...">;
  readonly "saveAltText": MessageCall<"Save alt text">;
}

export interface ClientAdminCmsToolsNavigationMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CmsTools"]["Navigation"]> {
  readonly "metaFallbackTitle": MessageCall<"Navigation | Admin">;
  readonly "metaTitle": MessageCall<"{label} | Admin">;
  readonly "manageLabel": MessageCall<"Manage {label}">;
  readonly "description": MessageCall<"Manage the {label}">;
  readonly "saveError": MessageCall<"Failed to save {label}">;
  readonly "saving": MessageCall<"Saving {label}...">;
  readonly "saved": MessageCall<"{label} saved">;
  readonly "newGroup": MessageCall<"New Group">;
  readonly "translateError": MessageCall<"Failed to translate title">;
  readonly "translateSuccess": MessageCall<"Titles translated with AI">;
  readonly "translateUnavailable": MessageCall<"AI translation unavailable — filled with the source title. Edit manually.">;
  readonly "addPageTitle": MessageCall<"Add Navigation Page">;
  readonly "addPageDescription": MessageCall<"Choose which {collection} entry to add to the {navigation} tree.">;
  readonly "searchEntries": MessageCall<"Search {collection} entries...">;
  readonly "noMatchingEntries": MessageCall<"No matching {collection} entries found.">;
  readonly "createEntryFirst": MessageCall<"Create another {collection} entry before adding a new navigation page.">;
  readonly "addPageInline": MessageCall<"Add page">;
  readonly "rootDropHint": MessageCall<"Drop here to move to root level">;
  readonly "treeTitle": MessageCall<"{label} Tree">;
  readonly "dragInstructions": MessageCall<"Drag rows to reorder or nest them. Drop near the top or bottom for sibling placement, or in the middle to nest under the target.">;
  readonly "addGroup": MessageCall<"Add Group">;
  readonly "addPage": MessageCall<"Add Page">;
  readonly "save": MessageCall<"Save">;
  readonly "emptyTree": MessageCall<"Add a group or a page to start your navigation tree.">;
  readonly "hiddenStatusHint": MessageCall<"{status} — not shown in the public navigation until published">;
  readonly "pathAfterSave": MessageCall<"Page path will be generated after save">;
  readonly "groupWithoutSegment": MessageCall<"Group without URL segment">;
  readonly "unsaved": MessageCall<"Unsaved changes">;
  readonly "noChanges": MessageCall<"All changes saved">;
  readonly "locateNode": MessageCall<"Locate a navigation item">;
  readonly "entryNotInTree": MessageCall<"This entry is not in this navigation yet.">;
}

export interface ClientAdminCmsToolsPanelMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CmsTools"]["Panel"]> {
  readonly "emptyTitle": MessageCall<"No item selected">;
  readonly "emptyDescription": MessageCall<"Pick a row in the tree to edit its title, icon, link, and translations.">;
  readonly "untitled": MessageCall<"Untitled">;
  readonly "changeIcon": MessageCall<"Change icon">;
  readonly "page": MessageCall<"Page">;
  readonly "group": MessageCall<"Group">;
  readonly "deleteNode": MessageCall<"Delete node">;
  readonly "deleteTitle": MessageCall<"Delete \"{title}\"?">;
  readonly "deleteNestedDescription": MessageCall<"This also removes {count, plural, one {# nested item} other {# nested items}}. Nothing changes on the site until you save the tree.">;
  readonly "deleteDescription": MessageCall<"Nothing changes on the site until you save the tree.">;
  readonly "delete": MessageCall<"Delete">;
  readonly "deleting": MessageCall<"Deleting...">;
  readonly "copyPublicUrl": MessageCall<"Copy public URL">;
  readonly "openPublicUrl": MessageCall<"Open public URL">;
  readonly "saveForCanonicalPath": MessageCall<"Save to generate the canonical path.">;
  readonly "noGroupUrl": MessageCall<"No URL segment — this group only organizes pages.">;
  readonly "selectEntry": MessageCall<"Select {collection} entry">;
  readonly "title": MessageCall<"Title">;
  readonly "linkedCollection": MessageCall<"Linked {collection}">;
  readonly "slugSegment": MessageCall<"Slug segment">;
  readonly "groupUrlSegment": MessageCall<"Group URL segment">;
  readonly "pageSegmentPlaceholder": MessageCall<"getting-started">;
  readonly "groupSegmentPlaceholder": MessageCall<"guides">;
  readonly "pageSegmentHelp": MessageCall<"The local URL segment the full path is built from.">;
  readonly "groupSegmentHelp": MessageCall<"Leave blank to organize pages without adding a URL segment.">;
  readonly "icon": MessageCall<"Icon">;
  readonly "defaultIcon": MessageCall<"Default type icon">;
  readonly "iconShownPublicly": MessageCall<"Shown in the public navigation.">;
  readonly "pickIconHelp": MessageCall<"Pick one to replace the type icon.">;
  readonly "change": MessageCall<"Change">;
  readonly "choose": MessageCall<"Choose">;
  readonly "removeIcon": MessageCall<"Remove icon">;
  readonly "iconColor": MessageCall<"Icon color">;
  readonly "defaultNodeColorTitle": MessageCall<"Use the node type color (default)">;
  readonly "defaultNodeColor": MessageCall<"Use the node type color">;
  readonly "customIconColor": MessageCall<"Custom icon color">;
  readonly "iconColorPlaceholder": MessageCall<"{color} (node type color)">;
  readonly "pageLocaleHelp": MessageCall<"Pages show the linked entry's translated title first; these apply when it has none.">;
  readonly "groupLocaleHelp": MessageCall<"Overrides this group's label per language. Blank falls back to the title.">;
  readonly "translate": MessageCall<"Translate">;
  readonly "fallsBack": MessageCall<"falls back">;
  readonly "content": MessageCall<"Content">;
  readonly "style": MessageCall<"Style">;
  readonly "locales": MessageCall<"Locales">;
  readonly "parent": MessageCall<"Parent item">;
  readonly "root": MessageCall<"Root level">;
  readonly "moveUp": MessageCall<"Move up">;
  readonly "moveDown": MessageCall<"Move down">;
  readonly "rootFirst": MessageCall<"First at root">;
  readonly "rootLast": MessageCall<"Last at root">;
}

export interface ClientAdminCmsToolsColorsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CmsTools"]["Colors"]> {
  readonly "slate": MessageCall<"Slate">;
  readonly "red": MessageCall<"Red">;
  readonly "orange": MessageCall<"Orange">;
  readonly "amber": MessageCall<"Amber">;
  readonly "emerald": MessageCall<"Emerald">;
  readonly "sky": MessageCall<"Sky">;
  readonly "violet": MessageCall<"Violet">;
  readonly "pink": MessageCall<"Pink">;
}

export interface ClientAdminCmsToolsiconColorHelpMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CmsTools"]["iconColorHelp"]> {
  readonly "recolorable": MessageCall<"Blank keeps the node type color, the same one the public navigation draws. A color here replaces it, in both themes.">;
  readonly "selfPainted": MessageCall<"This icon paints its own colors, so a color here would change nothing. Pick an icon that follows the text color to recolor it.">;
}

export interface ClientAdminCmsToolsIconPickerMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CmsTools"]["IconPicker"]> {
  readonly "searchError": MessageCall<"Failed to search icons">;
  readonly "uploadError": MessageCall<"That SVG could not be used as an icon">;
  readonly "uploadTooLarge": MessageCall<"That SVG is larger than {limit, number} KB.">;
  readonly "title": MessageCall<"Choose Icon">;
  readonly "description": MessageCall<"One search covers every icon set, or upload your own SVG. The chosen icon is pinned to the row when you save, so the public site renders it without calling the icon service. An upload is stored as you drew it — gradients, filters and clip paths included, and its own colours kept. It is refused only if it embeds an image, carries script or a stylesheet, or points at anything outside itself.">;
  readonly "searchPlaceholder": MessageCall<"Search all icon sets, for example house, book, or rocket...">;
  readonly "uploadSvg": MessageCall<"Upload SVG">;
  readonly "usedIcons": MessageCall<"Used in this navigation">;
  readonly "searchHint": MessageCall<"Type a word to search every icon set.">;
  readonly "noMatches": MessageCall<"No icons match “{query}” in any set.">;
  readonly "chooseIcon": MessageCall<"Choose icon {key}">;
}

export interface ClientAdminCmsToolsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CmsTools"]> {
  readonly "Media": ClientAdminCmsToolsMediaMessages;
  readonly "Navigation": ClientAdminCmsToolsNavigationMessages;
  readonly "Panel": ClientAdminCmsToolsPanelMessages;
  readonly "Colors": ClientAdminCmsToolsColorsMessages;
  readonly "iconColorHelp": ClientAdminCmsToolsiconColorHelpMessages;
  readonly "IconPicker": ClientAdminCmsToolsIconPickerMessages;
}

export interface ClientAdminCmsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Cms"]> {
  readonly "leaveEditor": MessageCall<"Leave editor">;
  readonly "retranslateConfirm": MessageCall<"Replace this translation with the latest source? Unsaved editor changes will be lost.">;
  readonly "saveDraft": MessageCall<"Save draft">;
  readonly "publishEntry": MessageCall<"Publish entry">;
  readonly "saveSchedule": MessageCall<"Save schedule">;
  readonly "retry": MessageCall<"Retry">;
  readonly "adminTitle": MessageCall<"{title} | Admin">;
  readonly "homeTitle": MessageCall<"Content Management">;
  readonly "homeDescription": MessageCall<"Manage your content collections">;
  readonly "collectionDescription": MessageCall<"{name} collection">;
  readonly "manageCollection": MessageCall<"Manage your {name}">;
  readonly "manageNavigation": MessageCall<"Manage {name}">;
  readonly "viewEntries": MessageCall<"View Entries">;
  readonly "createNew": MessageCall<"Create New">;
  readonly "noCollections": MessageCall<"No collections defined">;
  readonly "defineCollections": MessageCall<"Define collections in your src/config/cms-collections.ts file">;
  readonly "openBuilder": MessageCall<"Open Builder">;
  readonly "mediaLibrary": MessageCall<"Media Library">;
  readonly "mediaDescription": MessageCall<"Manage uploaded images and files">;
  readonly "viewMedia": MessageCall<"View Media">;
  readonly "tags": MessageCall<"Tags">;
  readonly "manageContentTags": MessageCall<"Manage content tags">;
  readonly "manageTags": MessageCall<"Manage Tags">;
  readonly "collection": MessageCall<"Collection">;
  readonly "createItem": MessageCall<"Create {name}">;
  readonly "editItem": MessageCall<"Edit {name}">;
  readonly "editItemDescription": MessageCall<"Edit {name}">;
  readonly "newItemDescription": MessageCall<"Add a new {name} to your collection">;
  readonly "createEntry": MessageCall<"Create Entry">;
  readonly "editEntry": MessageCall<"Edit Entry">;
  readonly "navigation": MessageCall<"Navigation">;
  readonly "tagsDescription": MessageCall<"Manage content tags and categories">;
  readonly "createTag": MessageCall<"Create Tag">;
  readonly "createTagDescription": MessageCall<"Add a new tag to categorize your content">;
  readonly "editTag": MessageCall<"Edit Tag">;
  readonly "editTagDescription": MessageCall<"Update tag details and view entries using this tag">;
  readonly "name": MessageCall<"Name">;
  readonly "slug": MessageCall<"Slug">;
  readonly "color": MessageCall<"Color">;
  readonly "description": MessageCall<"Description">;
  readonly "usedIn": MessageCall<"Used in">;
  readonly "translations": MessageCall<"Translations">;
  readonly "actions": MessageCall<"Actions">;
  readonly "noTags": MessageCall<"No tags found. Create one to get started.">;
  readonly "edit": MessageCall<"Edit">;
  readonly "tagUsage": MessageCall<"Tag Usage">;
  readonly "tagUsageDescription": MessageCall<"This tag is used in {entries, plural, one {# entry} other {# entries}} across {collections, plural, one {# collection} other {# collections}}">;
  readonly "tagUsageEmpty": MessageCall<"No entries using this tag yet.">;
  readonly "entryCount": MessageCall<"{count, plural, one {# entry} other {# entries}}">;
  readonly "entrySingular": MessageCall<"entry">;
  readonly "entryPlural": MessageCall<"entries">;
  readonly "tagDetails": MessageCall<"Tag Details">;
  readonly "nameRequiredLabel": MessageCall<"Name *">;
  readonly "slugRequiredLabel": MessageCall<"Slug *">;
  readonly "namePlaceholder": MessageCall<"e.g. Technology">;
  readonly "slugPlaceholder": MessageCall<"e.g. technology">;
  readonly "tagSlugHelp": MessageCall<"Auto-generated from name, but you can customize it">;
  readonly "tagDescriptionPlaceholder": MessageCall<"Optional description for this tag">;
  readonly "creating": MessageCall<"Creating...">;
  readonly "updating": MessageCall<"Updating...">;
  readonly "updateTag": MessageCall<"Update Tag">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "delete": MessageCall<"Delete">;
  readonly "confirmTitle": MessageCall<"Are you sure?">;
  readonly "deleteTagDescription": MessageCall<"This action cannot be undone. This will permanently delete the tag and remove it from all associated entries.">;
  readonly "tagCreated": MessageCall<"Tag created successfully">;
  readonly "tagUpdated": MessageCall<"Tag updated successfully">;
  readonly "tagDeleted": MessageCall<"Tag deleted successfully">;
  readonly "tagCreateError": MessageCall<"Failed to create tag">;
  readonly "tagUpdateError": MessageCall<"Failed to update tag">;
  readonly "tagDeleteError": MessageCall<"Failed to delete tag">;
  readonly "tagRequired": MessageCall<"Name and slug are required">;
  readonly "translationCreateError": MessageCall<"Failed to create translation">;
  readonly "translationCopyWarning": MessageCall<"Created as a copy — AI translation was unavailable. Translate it manually.">;
  readonly "translationCreatedAi": MessageCall<"Translation created with AI">;
  readonly "translationCreated": MessageCall<"Translation created">;
  readonly "translating": MessageCall<"Translating to {language}…">;
  readonly "translationCreating": MessageCall<"Creating translation…">;
  readonly "editing": MessageCall<"editing">;
  readonly "translationStaleTitle": MessageCall<"{language} translation is out of date">;
  readonly "translationEditTitle": MessageCall<"Edit {language} translation">;
  readonly "translationCreateTitle": MessageCall<"Create {language} translation">;
  readonly "autoTranslate": MessageCall<"Auto-translate with AI">;
  readonly "coverageTitle": MessageCall<"{language}: {status}">;
  readonly "currentTranslation": MessageCall<"current translation">;
  readonly "translated": MessageCall<"translated">;
  readonly "missingTranslation": MessageCall<"missing translation">;
  readonly "current": MessageCall<"current">;
  readonly "missing": MessageCall<"missing">;
  readonly "statusDraft": MessageCall<"Draft">;
  readonly "statusPublished": MessageCall<"Published">;
  readonly "statusScheduled": MessageCall<"Scheduled">;
  readonly "statusArchived": MessageCall<"Archived">;
  readonly "entryLoadError": MessageCall<"Failed to load entries">;
  readonly "entryDeleteError": MessageCall<"Failed to delete entry">;
  readonly "title": MessageCall<"Title">;
  readonly "notInNavigation": MessageCall<"Not in navigation">;
  readonly "status": MessageCall<"Status">;
  readonly "author": MessageCall<"Author">;
  readonly "unknown": MessageCall<"Unknown">;
  readonly "updated": MessageCall<"Updated">;
  readonly "loadingEntries": MessageCall<"Loading entries...">;
  readonly "filterStatus": MessageCall<"Filter by status:">;
  readonly "all": MessageCall<"All">;
  readonly "cannotUndo": MessageCall<"This action cannot be undone.">;
  readonly "deleteEntryDescription": MessageCall<"{count, plural, =0 {This will permanently delete this entry.} one {This will permanently delete this entry and its translation.} other {This will permanently delete this entry and all # of its translations.}}">;
  readonly "deleting": MessageCall<"Deleting...">;
  readonly "entryCreateError": MessageCall<"Failed to create entry">;
  readonly "entryUpdateError": MessageCall<"Failed to update entry">;
  readonly "entryCreating": MessageCall<"Creating entry...">;
  readonly "entryUpdating": MessageCall<"Updating entry...">;
  readonly "entryCreated": MessageCall<"Entry created successfully">;
  readonly "entryUpdated": MessageCall<"Entry updated successfully">;
  readonly "tagsLoadError": MessageCall<"Failed to load tags">;
  readonly "namedTagCreated": MessageCall<"Tag \"{name}\" created successfully">;
  readonly "seoGenerateError": MessageCall<"Failed to generate SEO description">;
  readonly "seoGenerated": MessageCall<"SEO description generated successfully">;
  readonly "versionCountError": MessageCall<"Failed to load version count">;
  readonly "unsavedChanges": MessageCall<"You have unsaved changes. Are you sure you want to leave?">;
  readonly "saveBeforeSeo": MessageCall<"Please save the entry first before generating SEO description">;
  readonly "noMatchingTag": MessageCall<"No tag found for \"{query}\"">;
  readonly "createNamedTag": MessageCall<"Create \"{name}\"">;
  readonly "noTagsFound": MessageCall<"No tags found.">;
  readonly "noPublicUrl": MessageCall<"No public URL">;
  readonly "noPublicUrlHelp": MessageCall<"This entry is not added to navigation yet, so it does not have a public URL. <navigation>Add it in Navigation</navigation>.">;
  readonly "versionHistoryButton": MessageCall<"Version history">;
  readonly "saving": MessageCall<"Saving...">;
  readonly "saveChanges": MessageCall<"Save Changes">;
  readonly "basicInformation": MessageCall<"Basic Information">;
  readonly "titleRequiredLabel": MessageCall<"Title *">;
  readonly "titlePlaceholder": MessageCall<"Enter a compelling title...">;
  readonly "entrySlugRequired": MessageCall<"Entry Slug *">;
  readonly "urlSlugRequired": MessageCall<"URL Slug *">;
  readonly "urlSlugPlaceholder": MessageCall<"url-friendly-slug">;
  readonly "entrySlugHelp": MessageCall<"Internal identifier for this entry. The public URL is controlled from <navigation>Navigation</navigation>.">;
  readonly "urlSlugHelp": MessageCall<"This will be used in the URL. Auto-generated from title, but you can customize it.">;
  readonly "seoDescription": MessageCall<"SEO Description">;
  readonly "seoPlaceholder": MessageCall<"Enter SEO meta description (max {max, number} characters)...">;
  readonly "seoAiTooltip": MessageCall<"Auto-generate SEO description using AI">;
  readonly "seoHelp": MessageCall<"Meta description for search engines (max {max, number} characters). Leave empty to auto-generate on save.">;
  readonly "customFields": MessageCall<"Custom Fields">;
  readonly "content": MessageCall<"Content">;
  readonly "featuredImage": MessageCall<"Featured Image">;
  readonly "featuredImageHelp": MessageCall<"Upload a featured image for this entry (recommended: 1200x630px)">;
  readonly "publishing": MessageCall<"Publishing">;
  readonly "publishDateRequired": MessageCall<"Publish Date & Time *">;
  readonly "publishDateHelp": MessageCall<"Entry will be automatically published at this date and time">;
  readonly "selectTags": MessageCall<"Select Tags">;
  readonly "selectTagsPlaceholder": MessageCall<"Select tags...">;
  readonly "tagsSearchHelp": MessageCall<"Type to search or create new tags. <tags>Manage tags</tags>">;
  readonly "entryInformation": MessageCall<"Entry Information">;
  readonly "createdLabel": MessageCall<"Created:">;
  readonly "updatedLabel": MessageCall<"Last Updated:">;
  readonly "scheduledLabel": MessageCall<"Scheduled for:">;
  readonly "publishedLabel": MessageCall<"Published:">;
  readonly "previewLabel": MessageCall<"Preview:">;
  readonly "imageUploadError": MessageCall<"Failed to upload image">;
  readonly "imageUploaded": MessageCall<"Image uploaded successfully">;
  readonly "mediaLoadError": MessageCall<"Failed to load media">;
  readonly "mediaNotFound": MessageCall<"Media not found">;
  readonly "featuredImageSelected": MessageCall<"Featured image selected">;
  readonly "selectImageFile": MessageCall<"Please select an image file">;
  readonly "imageSizeError": MessageCall<"Image must be smaller than 10MB">;
  readonly "featuredImageAlt": MessageCall<"Featured image">;
  readonly "uploadNewImage": MessageCall<"Upload new image">;
  readonly "chooseLibrary": MessageCall<"Choose from library">;
  readonly "removeImage": MessageCall<"Remove image">;
  readonly "uploading": MessageCall<"Uploading...">;
  readonly "uploadFeaturedImage": MessageCall<"Upload Featured Image">;
  readonly "imageUploadHelp": MessageCall<"Click to select an image (max 10MB)">;
  readonly "or": MessageCall<"or">;
  readonly "chooseMediaLibrary": MessageCall<"Choose from Media Library">;
  readonly "selectFeaturedImage": MessageCall<"Select Featured Image">;
  readonly "selectFeaturedImageHelp": MessageCall<"Choose an image from your media library">;
  readonly "enterField": MessageCall<"Enter {name}...">;
  readonly "enableField": MessageCall<"Enable {name}">;
  readonly "selectField": MessageCall<"Select {name}...">;
  readonly "staleTitle": MessageCall<"This translation is out of date">;
  readonly "staleHelp": MessageCall<"The source content changed since this was translated{fields}. Re-translate to pull the latest, or mark it up to date if you've already handled it.">;
  readonly "staleFieldTitle": MessageCall<"title">;
  readonly "staleFieldSeo": MessageCall<"SEO description">;
  readonly "staleFieldContent": MessageCall<"content">;
  readonly "retranslating": MessageCall<"Re-translating…">;
  readonly "translationUpdated": MessageCall<"Translation updated">;
  readonly "retranslateError": MessageCall<"Failed to re-translate">;
  readonly "updatingEllipsis": MessageCall<"Updating…">;
  readonly "markedCurrent": MessageCall<"Marked as up to date">;
  readonly "updateError": MessageCall<"Failed to update">;
  readonly "retranslate": MessageCall<"Re-translate">;
  readonly "markCurrent": MessageCall<"Mark up to date">;
  readonly "scheduleCleared": MessageCall<"Entry restored as a draft. That version has no publish date, so set the schedule again.">;
  readonly "none": MessageCall<"None">;
  readonly "emptyContent": MessageCall<"(empty)">;
  readonly "versionsLoadError": MessageCall<"Failed to load versions">;
  readonly "entryReverted": MessageCall<"Entry reverted successfully">;
  readonly "entryRevertError": MessageCall<"Failed to revert entry">;
  readonly "versionDeleted": MessageCall<"Version deleted successfully">;
  readonly "versionDeleteError": MessageCall<"Failed to delete version">;
  readonly "versionHistory": MessageCall<"Version History">;
  readonly "versionHistoryHelp": MessageCall<"View and restore previous versions of this entry.">;
  readonly "versionsLoading": MessageCall<"Loading versions...">;
  readonly "versionsEmpty": MessageCall<"No version history available.">;
  readonly "versionNumber": MessageCall<"Version {number, number}">;
  readonly "latest": MessageCall<"Latest">;
  readonly "deleteVersion": MessageCall<"Delete version">;
  readonly "comparingVersion": MessageCall<"Comparing Version {number, number} ({time})">;
  readonly "restoreChanges": MessageCall<"Changes needed to restore this version from the current entry{time}">;
  readonly "restoreVersion": MessageCall<"Restore This Version">;
  readonly "currentVersion": MessageCall<"Current Version">;
  readonly "noContentChanges": MessageCall<"No content changes between this version and the current entry.">;
  readonly "currentUnavailable": MessageCall<"Current entry unavailable.">;
  readonly "metadata": MessageCall<"Metadata">;
  readonly "selectVersion": MessageCall<"Select a version">;
  readonly "selectVersionHelp": MessageCall<"Choose a version from the list on the left to compare it with the current entry.">;
  readonly "deleteVersionDescription": MessageCall<"This action cannot be undone. This will permanently delete this version.">;
  readonly "restoreVersionTitle": MessageCall<"Restore this version?">;
  readonly "restoreVersionDescription": MessageCall<"Are you sure you want to revert to this version? Current changes will be saved as a new version before reverting.">;
  readonly "restoring": MessageCall<"Restoring...">;
  readonly "restore": MessageCall<"Restore">;
  readonly "entryNotFound": MessageCall<"Entry not found">;
  readonly "tagNotFound": MessageCall<"Tag not found">;
  readonly "postCommitFailedTitle": MessageCall<"Content saved; follow-up work failed">;
  readonly "postCommitFailedDescription": MessageCall<"The content was saved. Some search, history, scheduling, or cache work failed. Check the current entry and its publication plan, then retry the relevant maintenance operation. Saving again may create another content change.">;
  readonly "zoneFailedTitle": MessageCall<"The Cloudflare zone purge failed">;
  readonly "zoneFailedDescription": MessageCall<"The change is saved. Other data centers can show the old page for up to {minutes, number} minutes. To clear them now, run Purge Edge HTML Cache in Admin > System.">;
  readonly "workersFailedTitle": MessageCall<"The Workers Caching purge failed">;
  readonly "workersFailedDescription": MessageCall<"The change is saved. Edge copies of the Markdown pages, the sitemap, and the other machine responses can stay until they expire. To clear them now, run Purge Workers CDN Cache in Admin > System.">;
  readonly "zoneUnconfiguredTitle": MessageCall<"The Cloudflare zone purge is not configured">;
  readonly "zoneUnconfiguredDescription": MessageCall<"Other data centers can show old pages for up to {minutes, number} minutes. See Admin > System.">;
}

export interface ClientAdminConfigfeaturesgoogleLoginMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["features"]["googleLogin"]> {
  readonly "title": MessageCall<"Google login">;
  readonly "description": MessageCall<"Google OAuth credentials and the login switch.">;
}

export interface ClientAdminConfigfeaturesturnstileMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["features"]["turnstile"]> {
  readonly "title": MessageCall<"Turnstile">;
  readonly "description": MessageCall<"Widget credentials, the verification switch, and test mode.">;
}

export interface ClientAdminConfigfeaturesbillingMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["features"]["billing"]> {
  readonly "title": MessageCall<"Billing checkout">;
  readonly "description": MessageCall<"Billing configuration readiness and activation of new checkout.">;
}

export interface ClientAdminConfigfeaturesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["features"]> {
  readonly "googleLogin": ClientAdminConfigfeaturesgoogleLoginMessages;
  readonly "turnstile": ClientAdminConfigfeaturesturnstileMessages;
  readonly "billing": ClientAdminConfigfeaturesbillingMessages;
}

export interface ClientAdminConfigstatusesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["statuses"]> {
  readonly "configured": MessageCall<"Configured">;
  readonly "missing": MessageCall<"Missing">;
  readonly "invalid": MessageCall<"Invalid">;
  readonly "unset": MessageCall<"Not set">;
}

export interface ClientAdminConfigissuesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["issues"]> {
  readonly "missing": MessageCall<"Required for this feature.">;
  readonly "invalid": MessageCall<"Invalid format or conflicting configuration.">;
}

export interface ClientAdminConfigdestinationsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["destinations"]> {
  readonly "local": MessageCall<"Local .env or setup input">;
  readonly "worker-var": MessageCall<"wrangler.jsonc → vars">;
  readonly "worker-secret": MessageCall<"Worker secrets">;
  readonly "github-variable": MessageCall<"GitHub Actions → Variables">;
  readonly "github-secret": MessageCall<"GitHub Actions → Secrets">;
}

export interface ClientAdminConfigactivationMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["activation"]> {
  readonly "local": MessageCall<"Used on the next local tooling run; generated deployment changes still need deployment.">;
  readonly "deploy": MessageCall<"Deploy to apply changes.">;
  readonly "build": MessageCall<"Rebuild and deploy to apply changes.">;
}

export interface ClientAdminConfigvariablesSETUP_PROJECTMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["SETUP_PROJECT"]> {
  readonly "purpose": MessageCall<"Project name and resource prefix.">;
  readonly "source": MessageCall<"CLI, environment, or package.json name.">;
  readonly "requirement": MessageCall<"Optional; defaults to the current project name.">;
}

export interface ClientAdminConfigvariablesSETUP_DOMAINMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["SETUP_DOMAIN"]> {
  readonly "purpose": MessageCall<"Production domain.">;
  readonly "source": MessageCall<"CLI, environment, or the Wrangler custom domain.">;
  readonly "requirement": MessageCall<"Required for a new project; specify a new domain when renaming.">;
}

export interface ClientAdminConfigvariablesSETUP_REPOMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["SETUP_REPO"]> {
  readonly "purpose": MessageCall<"GitHub repository in OWNER/REPO format.">;
  readonly "source": MessageCall<"CLI, environment, existing repository, or gh account.">;
  readonly "requirement": MessageCall<"Optional; newly created repositories are private.">;
}

export interface ClientAdminConfigvariablesSETUP_EMAILMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["SETUP_EMAIL"]> {
  readonly "purpose": MessageCall<"Reply address for notification emails; grants no admin access.">;
  readonly "source": MessageCall<"CLI, environment, or Wrangler EMAIL_REPLY_TO.">;
  readonly "requirement": MessageCall<"Optional.">;
}

export interface ClientAdminConfigvariablesSETUP_ADMIN_EMAILMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["SETUP_ADMIN_EMAIL"]> {
  readonly "purpose": MessageCall<"Email for the first platform administrator.">;
  readonly "source": MessageCall<"CLI, environment, or interactive setup.">;
  readonly "requirement": MessageCall<"Required for the first administrator; existing accounts are preserved.">;
}

export interface ClientAdminConfigvariablesSETUP_ADMIN_PASSWORDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["SETUP_ADMIN_PASSWORD"]> {
  readonly "purpose": MessageCall<"Password for a newly created administrator.">;
  readonly "source": MessageCall<"Environment, local .env, or hidden interactive input.">;
  readonly "requirement": MessageCall<"Required when creating an administrator; never automatically saved or uploaded.">;
}

export interface ClientAdminConfigvariablesSETUP_STRIPEMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["SETUP_STRIPE"]> {
  readonly "purpose": MessageCall<"Choose whether setup prepares Stripe test resources.">;
  readonly "source": MessageCall<"CLI or environment.">;
  readonly "requirement": MessageCall<"Optional; an unset value follows existing Stripe configuration. False preserves deployed billing.">;
}

export interface ClientAdminConfigvariablesSETUP_GOOGLE_CLIENTMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["SETUP_GOOGLE_CLIENT"]> {
  readonly "purpose": MessageCall<"Path to a Google Web OAuth client JSON file.">;
  readonly "source": MessageCall<"Client JSON exported from Google Cloud Console.">;
  readonly "requirement": MessageCall<"Used for client import; select explicitly when multiple files exist.">;
}

export interface ClientAdminConfigvariablesCLOUDFLARE_ACCOUNT_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["CLOUDFLARE_ACCOUNT_ID"]> {
  readonly "purpose": MessageCall<"Cloudflare account ID; explicit input limits the target account.">;
  readonly "source": MessageCall<"Discovered by setup from the production domain.">;
  readonly "requirement": MessageCall<"Needed for Cloudflare management operations.">;
}

export interface ClientAdminConfigvariablesCLOUDFLARE_API_TOKENMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["CLOUDFLARE_API_TOKEN"]> {
  readonly "purpose": MessageCall<"Long-lived token for deployment, migrations, and cache purges.">;
  readonly "source": MessageCall<"Cloudflare dashboard → API Tokens.">;
  readonly "requirement": MessageCall<"Required for CI deployment; permissions and scopes are described in docs/setup.md.">;
}

export interface ClientAdminConfigvariablesCLOUDFLARE_ZONE_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["CLOUDFLARE_ZONE_ID"]> {
  readonly "purpose": MessageCall<"Zone ID for the production domain; avoids runtime zone discovery.">;
  readonly "source": MessageCall<"Discovered by setup from the domain.">;
  readonly "requirement": MessageCall<"Optional; an explicit value must match the domain.">;
}

export interface ClientAdminConfigvariablesCLOUDFLARE_S3_ACCESS_KEYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["CLOUDFLARE_S3_ACCESS_KEY"]> {
  readonly "purpose": MessageCall<"R2 S3 access key ID for separately configured external clients.">;
  readonly "source": MessageCall<"Cloudflare R2 S3 API credentials.">;
  readonly "requirement": MessageCall<"Not needed by this app, which uses the R2_BUCKET binding.">;
}

export interface ClientAdminConfigvariablesCLOUDFLARE_S3_SECRET_KEYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["CLOUDFLARE_S3_SECRET_KEY"]> {
  readonly "purpose": MessageCall<"R2 S3 signing secret paired with the access key ID.">;
  readonly "source": MessageCall<"Cloudflare R2 S3 API credentials.">;
  readonly "requirement": MessageCall<"Optional for external S3 clients; setup does not upload it.">;
}

export interface ClientAdminConfigvariablesCLOUDFLARE_S3_ENDPOINTMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["CLOUDFLARE_S3_ENDPOINT"]> {
  readonly "purpose": MessageCall<"R2 S3 endpoint for an external client.">;
  readonly "source": MessageCall<"Endpoint shown in the Cloudflare R2 dashboard.">;
  readonly "requirement": MessageCall<"Optional for external S3 clients; jurisdiction can change the endpoint.">;
}

export interface ClientAdminConfigvariablesNEXT_PUBLIC_TURNSTILE_SITE_KEYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["NEXT_PUBLIC_TURNSTILE_SITE_KEY"]> {
  readonly "purpose": MessageCall<"Public Turnstile widget site key.">;
  readonly "source": MessageCall<"Cloudflare Turnstile; setup creates or reuses the widget.">;
  readonly "requirement": MessageCall<"Pair with the secret key when verification is enabled.">;
}

export interface ClientAdminConfigvariablesTURNSTILE_SECRET_KEYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["TURNSTILE_SECRET_KEY"]> {
  readonly "purpose": MessageCall<"Server verification secret for the same Turnstile widget.">;
  readonly "source": MessageCall<"Cloudflare Turnstile widget.">;
  readonly "requirement": MessageCall<"Required for verification; retain the secret for an existing widget.">;
}

export interface ClientAdminConfigvariablesNEXT_PUBLIC_SITE_URLMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["NEXT_PUBLIC_SITE_URL"]> {
  readonly "purpose": MessageCall<"Full public site origin.">;
  readonly "source": MessageCall<"Generated by setup from --domain.">;
  readonly "requirement": MessageCall<"Required for production; use the development origin locally.">;
}

export interface ClientAdminConfigvariablesGITHUB_TOKENMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GITHUB_TOKEN"]> {
  readonly "purpose": MessageCall<"Increase the GitHub API limit for the site star count.">;
  readonly "source": MessageCall<"GitHub settings → Tokens.">;
  readonly "requirement": MessageCall<"Optional; setup does not upload it. Distinct from gh authentication and the Actions token.">;
}

export interface ClientAdminConfigvariablesAUTH_SECRETMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["AUTH_SECRET"]> {
  readonly "purpose": MessageCall<"Private Better Auth signing secret for sessions and OAuth state.">;
  readonly "source": MessageCall<"Generate a random value with openssl rand -base64 32.">;
  readonly "requirement": MessageCall<"Required for authentication; at least 32 characters. Keep separate local and production values stable.">;
}

export interface ClientAdminConfigvariablesGITHUB_CLIENT_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GITHUB_CLIENT_ID"]> {
  readonly "purpose": MessageCall<"GitHub OAuth App client ID for user sign-in.">;
  readonly "source": MessageCall<"GitHub settings → Developer settings → OAuth Apps.">;
  readonly "requirement": MessageCall<"Requires the matching client secret. Separate from the repository statistics token GITHUB_TOKEN.">;
}

export interface ClientAdminConfigvariablesGITHUB_CLIENT_SECRETMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GITHUB_CLIENT_SECRET"]> {
  readonly "purpose": MessageCall<"Private secret for the matching GitHub OAuth App.">;
  readonly "source": MessageCall<"GitHub OAuth App → Generate a new client secret.">;
  readonly "requirement": MessageCall<"Required for GitHub sign-in; register /api/auth/callback/github with the provider.">;
}

export interface ClientAdminConfigvariablesOIDC_ISSUER_URLMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["OIDC_ISSUER_URL"]> {
  readonly "purpose": MessageCall<"HTTPS issuer of the optional OpenID Connect provider, including any tenant path.">;
  readonly "source": MessageCall<"Your identity provider’s application or tenant configuration.">;
  readonly "requirement": MessageCall<"All five OIDC settings are required. Discovery uses issuer/.well-known/openid-configuration.">;
}

export interface ClientAdminConfigvariablesOIDC_CLIENT_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["OIDC_CLIENT_ID"]> {
  readonly "purpose": MessageCall<"Client ID for the optional OpenID Connect application.">;
  readonly "source": MessageCall<"Application registration at your OIDC provider.">;
  readonly "requirement": MessageCall<"Required with the matching client secret, issuer, provider ID and display name.">;
}

export interface ClientAdminConfigvariablesOIDC_CLIENT_SECRETMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["OIDC_CLIENT_SECRET"]> {
  readonly "purpose": MessageCall<"Private client secret for the optional OpenID Connect application.">;
  readonly "source": MessageCall<"The same OIDC application as the client ID.">;
  readonly "requirement": MessageCall<"Required for OIDC sign-in; store as a Worker secret.">;
}

export interface ClientAdminConfigvariablesOIDC_PROVIDER_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["OIDC_PROVIDER_ID"]> {
  readonly "purpose": MessageCall<"Stable identifier for the optional OpenID Connect provider.">;
  readonly "source": MessageCall<"A project-selected identifier, such as company.">;
  readonly "requirement": MessageCall<"Up to 64 lowercase letters, digits or hyphens, starting with a letter; google, github and credential are reserved. Callback: /api/auth/callback/'{providerId}'.">;
}

export interface ClientAdminConfigvariablesOIDC_PROVIDER_NAMEMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["OIDC_PROVIDER_NAME"]> {
  readonly "purpose": MessageCall<"Public display name on the optional OpenID Connect sign-in button.">;
  readonly "source": MessageCall<"A project-selected provider display name.">;
  readonly "requirement": MessageCall<"Required for OIDC sign-in; up to 100 characters. No credentials in this label.">;
}

export interface ClientAdminConfigvariablesGOOGLE_CLIENT_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GOOGLE_CLIENT_ID"]> {
  readonly "purpose": MessageCall<"Google Web OAuth client ID.">;
  readonly "source": MessageCall<"Google Cloud Console → Auth → Clients, or client JSON.">;
  readonly "requirement": MessageCall<"Required for Google login; use the same client as the secret.">;
}

export interface ClientAdminConfigvariablesGOOGLE_CLIENT_SECRETMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GOOGLE_CLIENT_SECRET"]> {
  readonly "purpose": MessageCall<"Secret for the matching Google Web OAuth client.">;
  readonly "source": MessageCall<"Google Cloud Console or client JSON.">;
  readonly "requirement": MessageCall<"Required for Google login; configure the production origin and /api/auth/callback/google in Google.">;
}

export interface ClientAdminConfigvariablesSTRIPE_SECRET_KEYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["STRIPE_SECRET_KEY"]> {
  readonly "purpose": MessageCall<"Server-side Stripe secret or restricted key.">;
  readonly "source": MessageCall<"Stripe Dashboard → API keys.">;
  readonly "requirement": MessageCall<"Required for billing; setup prepares test resources only.">;
}

export interface ClientAdminConfigvariablesNEXT_PUBLIC_STRIPE_PUBLISHABLE_KEYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"]> {
  readonly "purpose": MessageCall<"Public key used by Stripe.js to display and confirm payments.">;
  readonly "source": MessageCall<"API keys for the same Stripe account and mode.">;
  readonly "requirement": MessageCall<"Required for billing; cannot replace the server secret.">;
}

export interface ClientAdminConfigvariablesSTRIPE_ACCOUNT_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["STRIPE_ACCOUNT_ID"]> {
  readonly "purpose": MessageCall<"Expected Stripe account ID for billing account checks.">;
  readonly "source": MessageCall<"Stripe account identifier.">;
  readonly "requirement": MessageCall<"Optional; configure Wrangler vars manually if needed; does not replace the secret key.">;
}

export interface ClientAdminConfigvariablesSTRIPE_MODEMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["STRIPE_MODE"]> {
  readonly "purpose": MessageCall<"Expected Stripe mode: test or live.">;
  readonly "source": MessageCall<"Deployment configuration; otherwise inferred from the secret.">;
  readonly "requirement": MessageCall<"Optional; mismatches are rejected. Does not enable live setup provisioning.">;
}

export interface ClientAdminConfigvariablesSTRIPE_WEBHOOK_SECRETMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["STRIPE_WEBHOOK_SECRET"]> {
  readonly "purpose": MessageCall<"Signing secret for the production /api/stripe/webhook endpoint.">;
  readonly "source": MessageCall<"Stripe webhook endpoint; setup receives the secret on creation.">;
  readonly "requirement": MessageCall<"Required for billing; a local stripe listen secret is not the production endpoint secret.">;
}

export interface ClientAdminConfigvariablesSTRIPE_PORTAL_CONFIG_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["STRIPE_PORTAL_CONFIG_ID"]> {
  readonly "purpose": MessageCall<"Stripe customer portal configuration ID.">;
  readonly "source": MessageCall<"Created or reused by setup.">;
  readonly "requirement": MessageCall<"Optional; defaults to the account portal configuration.">;
}

export interface ClientAdminConfigvariablesICONIFY_API_ORIGINMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["ICONIFY_API_ORIGIN"]> {
  readonly "purpose": MessageCall<"Service origin for CMS icon search and icon content requests.">;
  readonly "source": MessageCall<"Wrangler vars; the existing Iconify service by default.">;
  readonly "requirement": MessageCall<"Needed for CMS icons; change Wrangler vars manually and redeploy if using another service.">;
}

export interface ClientAdminConfigvariablesEMAIL_FROMMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["EMAIL_FROM"]> {
  readonly "purpose": MessageCall<"Sender address for notification emails.">;
  readonly "source": MessageCall<"Wrangler vars.">;
  readonly "requirement": MessageCall<"Needed for sending email; presence does not confirm domain verification or delivery.">;
}

export interface ClientAdminConfigvariablesEMAIL_FROM_NAMEMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["EMAIL_FROM_NAME"]> {
  readonly "purpose": MessageCall<"Sender display name for notification emails.">;
  readonly "source": MessageCall<"Wrangler vars.">;
  readonly "requirement": MessageCall<"Optional.">;
}

export interface ClientAdminConfigvariablesEMAIL_REPLY_TOMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["EMAIL_REPLY_TO"]> {
  readonly "purpose": MessageCall<"Reply address for notification emails; unrelated to admin identity.">;
  readonly "source": MessageCall<"Wrangler vars or setup --email.">;
  readonly "requirement": MessageCall<"Optional.">;
}

export interface ClientAdminConfigvariablesINSPECTION_PLUGIN_ENTRYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["INSPECTION_PLUGIN_ENTRY"]> {
  readonly "purpose": MessageCall<"Absolute ESM entry of the external development Inspection plugin.">;
  readonly "source": MessageCall<"A locally installed or unpacked Inspection toolchain.">;
  readonly "requirement": MessageCall<"Optional; loaded only for explicitly enabled development observation.">;
}

export interface ClientAdminConfigvariablesINSPECTION_APP_CONFIGMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["INSPECTION_APP_CONFIG"]> {
  readonly "purpose": MessageCall<"Private Inspection configuration path for the SaaS development page.">;
  readonly "source": MessageCall<"Project credentials issued by the central Inspection service.">;
  readonly "requirement": MessageCall<"Optional; keep the owner-only file outside the repository and match the actual development origin.">;
}

export interface ClientAdminConfigvariablesINSPECTION_WORKBENCH_CONFIGMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["INSPECTION_WORKBENCH_CONFIG"]> {
  readonly "purpose": MessageCall<"Private Inspection configuration path for the design system workbench.">;
  readonly "source": MessageCall<"Project credentials issued for the workbench origin.">;
  readonly "requirement": MessageCall<"Optional; used by development preview only, with no effect on the offline HTML.">;
}

export interface ClientAdminConfigvariablesAPP_TEST_MODEMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["APP_TEST_MODE"]> {
  readonly "purpose": MessageCall<"Application test mode; true bypasses Turnstile verification.">;
  readonly "source": MessageCall<"Wrangler vars.">;
  readonly "requirement": MessageCall<"Optional; defaults to false.">;
}

export interface ClientAdminConfigvariablesFEATURE_API_KEYS_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_API_KEYS_ENABLED"]> {
  readonly "purpose": MessageCall<"Deployment default for API key authentication, creation and scope changes.">;
  readonly "source": MessageCall<"Deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to true. Browser inspection, revocation and feature recovery remain available.">;
}

export interface ClientAdminConfigvariablesFEATURE_GOOGLE_LOGIN_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_GOOGLE_LOGIN_ENABLED"]> {
  readonly "purpose": MessageCall<"Deployment switch for Google login.">;
  readonly "source": MessageCall<"Deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to true. Credentials must also be configured.">;
}

export interface ClientAdminConfigvariablesFEATURE_TURNSTILE_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_TURNSTILE_ENABLED"]> {
  readonly "purpose": MessageCall<"Deployment switch for Turnstile verification.">;
  readonly "source": MessageCall<"Deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to true. Test mode still bypasses verification.">;
}

export interface ClientAdminConfigvariablesFEATURE_CMS_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_CMS_ENABLED"]> {
  readonly "purpose": MessageCall<"Deployment capability for CMS management, APIs, media, and public CMS sources; data is retained when disabled.">;
  readonly "source": MessageCall<"Build and deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to true. Changes require a rebuild and deployment.">;
}

export interface ClientAdminConfigvariablesFEATURE_SEO_INDEXING_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_SEO_INDEXING_ENABLED"]> {
  readonly "purpose": MessageCall<"Allow indexing in this deployment. Preview and new forks default to no indexing.">;
  readonly "source": MessageCall<"Build and deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to false. Production must explicitly enable it and rebuild.">;
}

export interface ClientAdminConfigvariablesFEATURE_BILLING_CHECKOUT_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_BILLING_CHECKOUT_ENABLED"]> {
  readonly "purpose": MessageCall<"Deployment switch for initiating new checkout.">;
  readonly "source": MessageCall<"Deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to true. Webhooks, settlement, renewals, cancellations, and recovery continue.">;
}

export interface ClientAdminConfigvariablesFEATURE_PROMOTION_ADMISSIONS_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_PROMOTION_ADMISSIONS_ENABLED"]> {
  readonly "purpose": MessageCall<"Deployment switch for accepting new promotion participants and claims.">;
  readonly "source": MessageCall<"Deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to false. Historical records, accepted rewards and recovery remain available. Local rewards do not require Stripe.">;
}

export interface ClientAdminConfigvariablesSTRIPE_PRICEMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["STRIPE_PRICE"]> {
  readonly "purpose": MessageCall<"Stripe product or add-on price ID from this project catalog.">;
  readonly "source": MessageCall<"Setup or Stripe Dashboard.">;
  readonly "requirement": MessageCall<"Needed by the matching catalog item; yearly prices are needed only when yearly billing is enabled.">;
}

export interface ClientAdminConfigvariablesunknownMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["unknown"]> {
  readonly "purpose": MessageCall<"Setting defined by the project configuration.">;
  readonly "source": MessageCall<"src/config/definitions.ts">;
  readonly "requirement": MessageCall<"Consult the configuration definition for its requirements.">;
}

export interface ClientAdminConfigvariablesCLOUDFLARE_QUEUE_IDSMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["CLOUDFLARE_QUEUE_IDS"]> {
  readonly "purpose": MessageCall<"Nonsecret account, name and ID records used to locate this project’s Queues.">;
  readonly "source": MessageCall<"Authenticated Queue lookup or creation responses, saved by setup in Wrangler vars.">;
  readonly "requirement": MessageCall<"Optional; setup generates it automatically. Rebuild after changes. Missing or mismatched records use the Queues platform entrance.">;
}

export interface ClientAdminConfigvariablesGITHUB_REPOSITORYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GITHUB_REPOSITORY"]> {
  readonly "purpose": MessageCall<"GitHub OWNER/REPO for this project’s source and deployment links.">;
  readonly "source": MessageCall<"The current project repository, rather than the template upstream.">;
  readonly "requirement": MessageCall<"Optional; without it, links open GitHub at platform level.">;
}

export interface ClientAdminConfigvariablesGOOGLE_CLOUD_PROJECT_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GOOGLE_CLOUD_PROJECT_ID"]> {
  readonly "purpose": MessageCall<"Google Cloud project containing the Google sign-in client.">;
  readonly "source": MessageCall<"Google Cloud Console project selector.">;
  readonly "requirement": MessageCall<"Optional; locates OAuth configuration without changing sign-in.">;
}

export interface ClientAdminConfigvariablesGOOGLE_ANALYTICS_PROPERTY_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GOOGLE_ANALYTICS_PROPERTY_ID"]> {
  readonly "purpose": MessageCall<"Numeric GA4 Property ID used to open reports.">;
  readonly "source": MessageCall<"Google Analytics → Admin → Property details.">;
  readonly "requirement": MessageCall<"Optional; does not enable collection. This is not the G- Measurement ID.">;
}

export interface ClientAdminConfigvariablesGOOGLE_SEARCH_CONSOLE_PROPERTYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GOOGLE_SEARCH_CONSOLE_PROPERTY"]> {
  readonly "purpose": MessageCall<"Exact Search Console domain or URL-prefix property.">;
  readonly "source": MessageCall<"The Search Console property selector.">;
  readonly "requirement": MessageCall<"Optional; use sc-domain:example.com or a full https://example.com/ prefix.">;
}

export interface ClientAdminConfigvariablesFEATURE_ANALYTICS_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_ANALYTICS_ENABLED"]> {
  readonly "purpose": MessageCall<"Allow this deployment to attempt Analytics collection after browser consent.">;
  readonly "source": MessageCall<"Deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to false. Configuration and consent are checked separately.">;
}

export interface ClientAdminConfigvariablesGOOGLE_ANALYTICS_MEASUREMENT_IDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GOOGLE_ANALYTICS_MEASUREMENT_ID"]> {
  readonly "purpose": MessageCall<"G- Measurement ID for the GA4 Web stream used by the browser tag and Measurement Protocol.">;
  readonly "source": MessageCall<"Google Analytics → Admin → Data streams → Web stream.">;
  readonly "requirement": MessageCall<"Required for browser and server collection. This is not the numeric Property ID.">;
}

export interface ClientAdminConfigvariablesGOOGLE_ANALYTICS_API_SECRETMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["GOOGLE_ANALYTICS_API_SECRET"]> {
  readonly "purpose": MessageCall<"Private Measurement Protocol credential for the same GA4 Web stream.">;
  readonly "source": MessageCall<"Google Analytics → Admin → Data streams → Web stream → Measurement Protocol API secrets.">;
  readonly "requirement": MessageCall<"Required only for server delivery. Store as a Worker secret; never expose it to the browser or reports.">;
}

export interface ClientAdminConfigvariablesFEATURE_GITHUB_LOGIN_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_GITHUB_LOGIN_ENABLED"]> {
  readonly "purpose": MessageCall<"Deployment switch for GitHub login.">;
  readonly "source": MessageCall<"Deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to true. Both GitHub OAuth credentials must also be configured.">;
}

export interface ClientAdminConfigvariablesFEATURE_OIDC_LOGIN_ENABLEDMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["FEATURE_OIDC_LOGIN_ENABLED"]> {
  readonly "purpose": MessageCall<"Deployment switch for the single configured OIDC login provider.">;
  readonly "source": MessageCall<"Deployment configuration.">;
  readonly "requirement": MessageCall<"Optional; defaults to true. All five OIDC inputs must also be valid and complete.">;
}

export interface ClientAdminConfigvariablesHTTP_PROXYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["HTTP_PROXY"]> {
  readonly "purpose": MessageCall<"Local HTTP proxy for setup and supported child commands. Its URL may contain private credentials.">;
  readonly "source": MessageCall<"The HTTP or mixed listener address and actual port in your proxy client.">;
  readonly "requirement": MessageCall<"Optional. Use HTTP(S), not a SOCKS port. Process values override .env; lowercase variants win within each source. Never synchronized to Worker or GitHub.">;
}

export interface ClientAdminConfigvariableshttp_proxyMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["http_proxy"]> {
  readonly "purpose": MessageCall<"Local HTTP proxy for setup and supported child commands. Its URL may contain private credentials.">;
  readonly "source": MessageCall<"The HTTP or mixed listener address and actual port in your proxy client.">;
  readonly "requirement": MessageCall<"Optional. Use HTTP(S), not a SOCKS port. Process values override .env; lowercase variants win within each source. Never synchronized to Worker or GitHub.">;
}

export interface ClientAdminConfigvariablesHTTPS_PROXYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["HTTPS_PROXY"]> {
  readonly "purpose": MessageCall<"Local proxy for HTTPS requests, usually an HTTP listener that supports CONNECT.">;
  readonly "source": MessageCall<"The HTTP or mixed listener address and actual port in your proxy client.">;
  readonly "requirement": MessageCall<"Optional. Node 24.5+ fetch and supported commands read it on their next start. Credentials remain local and are never synchronized to Worker or GitHub.">;
}

export interface ClientAdminConfigvariableshttps_proxyMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["https_proxy"]> {
  readonly "purpose": MessageCall<"Local proxy for HTTPS requests, usually an HTTP listener that supports CONNECT.">;
  readonly "source": MessageCall<"The HTTP or mixed listener address and actual port in your proxy client.">;
  readonly "requirement": MessageCall<"Optional. Node 24.5+ fetch and supported commands read it on their next start. Credentials remain local and are never synchronized to Worker or GitHub.">;
}

export interface ClientAdminConfigvariablesNO_PROXYMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["NO_PROXY"]> {
  readonly "purpose": MessageCall<"Comma-separated hosts that bypass the local proxy.">;
  readonly "source": MessageCall<"Your local network and proxy bypass requirements.">;
  readonly "requirement": MessageCall<"Optional. Setup always adds localhost, 127.0.0.1 and IPv6 loopback. Process values override .env; lowercase variants win within each source. Never synchronized remotely.">;
}

export interface ClientAdminConfigvariablesno_proxyMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]["no_proxy"]> {
  readonly "purpose": MessageCall<"Comma-separated hosts that bypass the local proxy.">;
  readonly "source": MessageCall<"Your local network and proxy bypass requirements.">;
  readonly "requirement": MessageCall<"Optional. Setup always adds localhost, 127.0.0.1 and IPv6 loopback. Process values override .env; lowercase variants win within each source. Never synchronized remotely.">;
}

export interface ClientAdminConfigvariablesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["variables"]> {
  readonly "SETUP_PROJECT": ClientAdminConfigvariablesSETUP_PROJECTMessages;
  readonly "SETUP_DOMAIN": ClientAdminConfigvariablesSETUP_DOMAINMessages;
  readonly "SETUP_REPO": ClientAdminConfigvariablesSETUP_REPOMessages;
  readonly "SETUP_EMAIL": ClientAdminConfigvariablesSETUP_EMAILMessages;
  readonly "SETUP_ADMIN_EMAIL": ClientAdminConfigvariablesSETUP_ADMIN_EMAILMessages;
  readonly "SETUP_ADMIN_PASSWORD": ClientAdminConfigvariablesSETUP_ADMIN_PASSWORDMessages;
  readonly "SETUP_STRIPE": ClientAdminConfigvariablesSETUP_STRIPEMessages;
  readonly "SETUP_GOOGLE_CLIENT": ClientAdminConfigvariablesSETUP_GOOGLE_CLIENTMessages;
  readonly "CLOUDFLARE_ACCOUNT_ID": ClientAdminConfigvariablesCLOUDFLARE_ACCOUNT_IDMessages;
  readonly "CLOUDFLARE_API_TOKEN": ClientAdminConfigvariablesCLOUDFLARE_API_TOKENMessages;
  readonly "CLOUDFLARE_ZONE_ID": ClientAdminConfigvariablesCLOUDFLARE_ZONE_IDMessages;
  readonly "CLOUDFLARE_S3_ACCESS_KEY": ClientAdminConfigvariablesCLOUDFLARE_S3_ACCESS_KEYMessages;
  readonly "CLOUDFLARE_S3_SECRET_KEY": ClientAdminConfigvariablesCLOUDFLARE_S3_SECRET_KEYMessages;
  readonly "CLOUDFLARE_S3_ENDPOINT": ClientAdminConfigvariablesCLOUDFLARE_S3_ENDPOINTMessages;
  readonly "NEXT_PUBLIC_TURNSTILE_SITE_KEY": ClientAdminConfigvariablesNEXT_PUBLIC_TURNSTILE_SITE_KEYMessages;
  readonly "TURNSTILE_SECRET_KEY": ClientAdminConfigvariablesTURNSTILE_SECRET_KEYMessages;
  readonly "NEXT_PUBLIC_SITE_URL": ClientAdminConfigvariablesNEXT_PUBLIC_SITE_URLMessages;
  readonly "GITHUB_TOKEN": ClientAdminConfigvariablesGITHUB_TOKENMessages;
  readonly "AUTH_SECRET": ClientAdminConfigvariablesAUTH_SECRETMessages;
  readonly "GITHUB_CLIENT_ID": ClientAdminConfigvariablesGITHUB_CLIENT_IDMessages;
  readonly "GITHUB_CLIENT_SECRET": ClientAdminConfigvariablesGITHUB_CLIENT_SECRETMessages;
  readonly "OIDC_ISSUER_URL": ClientAdminConfigvariablesOIDC_ISSUER_URLMessages;
  readonly "OIDC_CLIENT_ID": ClientAdminConfigvariablesOIDC_CLIENT_IDMessages;
  readonly "OIDC_CLIENT_SECRET": ClientAdminConfigvariablesOIDC_CLIENT_SECRETMessages;
  readonly "OIDC_PROVIDER_ID": ClientAdminConfigvariablesOIDC_PROVIDER_IDMessages;
  readonly "OIDC_PROVIDER_NAME": ClientAdminConfigvariablesOIDC_PROVIDER_NAMEMessages;
  readonly "GOOGLE_CLIENT_ID": ClientAdminConfigvariablesGOOGLE_CLIENT_IDMessages;
  readonly "GOOGLE_CLIENT_SECRET": ClientAdminConfigvariablesGOOGLE_CLIENT_SECRETMessages;
  readonly "STRIPE_SECRET_KEY": ClientAdminConfigvariablesSTRIPE_SECRET_KEYMessages;
  readonly "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY": ClientAdminConfigvariablesNEXT_PUBLIC_STRIPE_PUBLISHABLE_KEYMessages;
  readonly "STRIPE_ACCOUNT_ID": ClientAdminConfigvariablesSTRIPE_ACCOUNT_IDMessages;
  readonly "STRIPE_MODE": ClientAdminConfigvariablesSTRIPE_MODEMessages;
  readonly "STRIPE_WEBHOOK_SECRET": ClientAdminConfigvariablesSTRIPE_WEBHOOK_SECRETMessages;
  readonly "STRIPE_PORTAL_CONFIG_ID": ClientAdminConfigvariablesSTRIPE_PORTAL_CONFIG_IDMessages;
  readonly "ICONIFY_API_ORIGIN": ClientAdminConfigvariablesICONIFY_API_ORIGINMessages;
  readonly "EMAIL_FROM": ClientAdminConfigvariablesEMAIL_FROMMessages;
  readonly "EMAIL_FROM_NAME": ClientAdminConfigvariablesEMAIL_FROM_NAMEMessages;
  readonly "EMAIL_REPLY_TO": ClientAdminConfigvariablesEMAIL_REPLY_TOMessages;
  readonly "INSPECTION_PLUGIN_ENTRY": ClientAdminConfigvariablesINSPECTION_PLUGIN_ENTRYMessages;
  readonly "INSPECTION_APP_CONFIG": ClientAdminConfigvariablesINSPECTION_APP_CONFIGMessages;
  readonly "INSPECTION_WORKBENCH_CONFIG": ClientAdminConfigvariablesINSPECTION_WORKBENCH_CONFIGMessages;
  readonly "APP_TEST_MODE": ClientAdminConfigvariablesAPP_TEST_MODEMessages;
  readonly "FEATURE_API_KEYS_ENABLED": ClientAdminConfigvariablesFEATURE_API_KEYS_ENABLEDMessages;
  readonly "FEATURE_GOOGLE_LOGIN_ENABLED": ClientAdminConfigvariablesFEATURE_GOOGLE_LOGIN_ENABLEDMessages;
  readonly "FEATURE_TURNSTILE_ENABLED": ClientAdminConfigvariablesFEATURE_TURNSTILE_ENABLEDMessages;
  readonly "FEATURE_CMS_ENABLED": ClientAdminConfigvariablesFEATURE_CMS_ENABLEDMessages;
  readonly "FEATURE_SEO_INDEXING_ENABLED": ClientAdminConfigvariablesFEATURE_SEO_INDEXING_ENABLEDMessages;
  readonly "FEATURE_BILLING_CHECKOUT_ENABLED": ClientAdminConfigvariablesFEATURE_BILLING_CHECKOUT_ENABLEDMessages;
  readonly "FEATURE_PROMOTION_ADMISSIONS_ENABLED": ClientAdminConfigvariablesFEATURE_PROMOTION_ADMISSIONS_ENABLEDMessages;
  readonly "STRIPE_PRICE": ClientAdminConfigvariablesSTRIPE_PRICEMessages;
  readonly "unknown": ClientAdminConfigvariablesunknownMessages;
  readonly "CLOUDFLARE_QUEUE_IDS": ClientAdminConfigvariablesCLOUDFLARE_QUEUE_IDSMessages;
  readonly "GITHUB_REPOSITORY": ClientAdminConfigvariablesGITHUB_REPOSITORYMessages;
  readonly "GOOGLE_CLOUD_PROJECT_ID": ClientAdminConfigvariablesGOOGLE_CLOUD_PROJECT_IDMessages;
  readonly "GOOGLE_ANALYTICS_PROPERTY_ID": ClientAdminConfigvariablesGOOGLE_ANALYTICS_PROPERTY_IDMessages;
  readonly "GOOGLE_SEARCH_CONSOLE_PROPERTY": ClientAdminConfigvariablesGOOGLE_SEARCH_CONSOLE_PROPERTYMessages;
  readonly "FEATURE_ANALYTICS_ENABLED": ClientAdminConfigvariablesFEATURE_ANALYTICS_ENABLEDMessages;
  readonly "GOOGLE_ANALYTICS_MEASUREMENT_ID": ClientAdminConfigvariablesGOOGLE_ANALYTICS_MEASUREMENT_IDMessages;
  readonly "GOOGLE_ANALYTICS_API_SECRET": ClientAdminConfigvariablesGOOGLE_ANALYTICS_API_SECRETMessages;
  readonly "FEATURE_GITHUB_LOGIN_ENABLED": ClientAdminConfigvariablesFEATURE_GITHUB_LOGIN_ENABLEDMessages;
  readonly "FEATURE_OIDC_LOGIN_ENABLED": ClientAdminConfigvariablesFEATURE_OIDC_LOGIN_ENABLEDMessages;
  readonly "HTTP_PROXY": ClientAdminConfigvariablesHTTP_PROXYMessages;
  readonly "http_proxy": ClientAdminConfigvariableshttp_proxyMessages;
  readonly "HTTPS_PROXY": ClientAdminConfigvariablesHTTPS_PROXYMessages;
  readonly "https_proxy": ClientAdminConfigvariableshttps_proxyMessages;
  readonly "NO_PROXY": ClientAdminConfigvariablesNO_PROXYMessages;
  readonly "no_proxy": ClientAdminConfigvariablesno_proxyMessages;
}

export interface ClientAdminConfigsectionsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["sections"]> {
  readonly "label": MessageCall<"Configuration sections">;
  readonly "switches": MessageCall<"Operational switches">;
  readonly "integrations": MessageCall<"External services">;
  readonly "infrastructure": MessageCall<"Infrastructure / site">;
  readonly "setup": MessageCall<"Setup inputs">;
}

export interface ClientAdminConfigsectionHelpMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["sectionHelp"]> {
  readonly "switches": MessageCall<"Apply global switch overrides with an audit reason. Deployment defaults remain available below.">;
  readonly "integrations": MessageCall<"Inspect each service’s required settings and update instructions. Presence does not verify provider operation.">;
  readonly "infrastructure": MessageCall<"Inspect site and deployment inputs. Resource bindings are managed in deployment configuration.">;
  readonly "setup": MessageCall<"These inputs belong to local setup tooling. An unset server status does not mean local preparation failed; run setup --check locally.">;
}

export interface ClientAdminConfigsummaryMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["summary"]> {
  readonly "missing": MessageCall<"{count, number} missing">;
  readonly "invalid": MessageCall<"{count, number} invalid">;
  readonly "total": MessageCall<"{count, number} settings">;
}

export interface ClientAdminConfigbindingsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["bindings"]> {
  readonly "title": MessageCall<"Resource bindings are deployment capabilities">;
  readonly "description": MessageCall<"D1, KV, R2, Images, queues and email bindings are configured in wrangler.jsonc and deployment setup. These input statuses do not verify a binding, resource health, access rights or provider delivery.">;
}

export interface ClientAdminConfigswitchesfeaturesapiKeysMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["switches"]["features"]["apiKeys"]> {
  readonly "title": MessageCall<"API keys">;
  readonly "effect": MessageCall<"Pause API key authentication, creation and scope changes across REST and MCP. Browser inspection and revocation remain available. Re-enabling resumes keys that remain live; revocation is permanent.">;
}

export interface ClientAdminConfigswitchesfeaturesgoogleLoginMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["switches"]["features"]["googleLogin"]> {
  readonly "title": MessageCall<"Google login">;
  readonly "effect": MessageCall<"Allow new Google sign-ins when OAuth credentials are ready. Turning this off keeps existing sessions and password sign-in available.">;
}

export interface ClientAdminConfigswitchesfeaturesturnstileMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["switches"]["features"]["turnstile"]> {
  readonly "title": MessageCall<"Turnstile verification">;
  readonly "effect": MessageCall<"Require captcha verification when configured. Test mode still bypasses verification even when On is requested.">;
}

export interface ClientAdminConfigswitchesfeaturesbillingCheckoutMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["switches"]["features"]["billingCheckout"]> {
  readonly "title": MessageCall<"New billing checkout">;
  readonly "effect": MessageCall<"Control admission to new checkout. Turning this off keeps webhooks, settlement, renewals, subscription management, cancellations and recovery running.">;
}

export interface ClientAdminConfigswitchesfeaturesgithubLoginMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["switches"]["features"]["githubLogin"]> {
  readonly "title": MessageCall<"GitHub login">;
  readonly "effect": MessageCall<"Allow new GitHub sign-ins and account linking when OAuth credentials are ready. Turning this off keeps existing account associations and sessions.">;
}

export interface ClientAdminConfigswitchesfeaturesoidcLoginMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["switches"]["features"]["oidcLogin"]> {
  readonly "title": MessageCall<"OIDC login">;
  readonly "effect": MessageCall<"Allow sign-in and account linking through the single configured OIDC provider when its configuration is ready. Turning this off keeps existing account associations and sessions.">;
}

export interface ClientAdminConfigswitchesfeaturesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["switches"]["features"]> {
  readonly "apiKeys": ClientAdminConfigswitchesfeaturesapiKeysMessages;
  readonly "googleLogin": ClientAdminConfigswitchesfeaturesgoogleLoginMessages;
  readonly "turnstile": ClientAdminConfigswitchesfeaturesturnstileMessages;
  readonly "billingCheckout": ClientAdminConfigswitchesfeaturesbillingCheckoutMessages;
  readonly "githubLogin": ClientAdminConfigswitchesfeaturesgithubLoginMessages;
  readonly "oidcLogin": ClientAdminConfigswitchesfeaturesoidcLoginMessages;
}

export interface ClientAdminConfigswitchesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["switches"]> {
  readonly "default": MessageCall<"Deployment default">;
  readonly "source": MessageCall<"Effective source">;
  readonly "override": MessageCall<"Saved override">;
  readonly "requested": MessageCall<"Requested state">;
  readonly "deploymentSource": MessageCall<"Deployment configuration">;
  readonly "databaseSource": MessageCall<"Database override">;
  readonly "revision": MessageCall<"Revision">;
  readonly "edit": MessageCall<"Change operational switch">;
  readonly "choice": MessageCall<"Override choice">;
  readonly "inherit": MessageCall<"Inherit deployment default">;
  readonly "on": MessageCall<"On">;
  readonly "off": MessageCall<"Off">;
  readonly "reason": MessageCall<"Reason for change">;
  readonly "save": MessageCall<"Save override">;
  readonly "saving": MessageCall<"Saving…">;
  readonly "refresh": MessageCall<"Refresh current state">;
  readonly "timingTitle": MessageCall<"When changes take effect">;
  readonly "timing": MessageCall<"Saved changes apply to new server requests. Navigate or refresh to load current page controls; existing pages receive no pushed update. The server checks admission independently of the displayed state.">;
  readonly "notReadyHelp": MessageCall<"Choosing On cannot supply missing or invalid provider settings. Review External services; Turnstile also respects test mode.">;
  readonly "saved": MessageCall<"Override saved. Refreshing current state and history.">;
  readonly "conflict": MessageCall<"Another administrator changed this switch. Your draft was not saved. Refresh current state before choosing again.">;
  readonly "invalid": MessageCall<"The switch change is invalid. Refresh current state and check the choice and reason.">;
  readonly "unknownResult": MessageCall<"The save result could not be confirmed. The change may already be saved. Refresh current state and history before submitting again.">;
  readonly "unavailableTitle": MessageCall<"Operational state is unavailable">;
  readonly "unavailable": MessageCall<"Current switches and history could not be loaded. No deployment fallback is shown as live state. Refresh to read durable state before making a change.">;
  readonly "updated": MessageCall<"Updated by {actor} · {date}">;
  readonly "historyTitle": MessageCall<"Recent switch changes">;
  readonly "historyDescription": MessageCall<"Most recent {count, number} changes across all switches, newest first. Reasons and actor IDs are recorded as submitted.">;
  readonly "noHistory": MessageCall<"No switch changes have been recorded.">;
  readonly "changed": MessageCall<"{previous} → {next}">;
  readonly "features": ClientAdminConfigswitchesfeaturesMessages;
  readonly "historyFeature": MessageCall<"Switch">;
  readonly "historyChange": MessageCall<"Change">;
  readonly "historyActor": MessageCall<"Administrator ID">;
  readonly "historyTime": MessageCall<"Changed at">;
}

export interface ClientAdminConfiggroupsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]["groups"]> {
  readonly "auth": MessageCall<"Authentication">;
  readonly "github-auth": MessageCall<"GitHub sign-in">;
  readonly "oidc": MessageCall<"OpenID Connect sign-in">;
  readonly "setup": MessageCall<"Setup inputs">;
  readonly "cloudflare": MessageCall<"Cloudflare account and deployment">;
  readonly "storage": MessageCall<"External storage clients">;
  readonly "turnstile": MessageCall<"Turnstile verification">;
  readonly "site": MessageCall<"Site identity">;
  readonly "cms": MessageCall<"CMS services">;
  readonly "google": MessageCall<"Google sign-in">;
  readonly "billing": MessageCall<"Stripe billing">;
  readonly "email": MessageCall<"Email delivery">;
  readonly "testing": MessageCall<"Testing">;
  readonly "features": MessageCall<"Deployment switch defaults">;
  readonly "other": MessageCall<"Other settings">;
  readonly "resources": MessageCall<"External resource locations">;
  readonly "analytics": MessageCall<"Google Analytics">;
  readonly "proxy": MessageCall<"Local proxy">;
}

export interface ClientAdminConfigMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Config"]> {
  readonly "metaTitle": MessageCall<"Configuration workspace">;
  readonly "title": MessageCall<"Configuration">;
  readonly "description": MessageCall<"Manage operational switches and inspect deployment configuration by service.">;
  readonly "noticeTitle": MessageCall<"Deployment settings">;
  readonly "noticeDescription": MessageCall<"Deployment values are read-only here. Credentials and arbitrary configuration cannot be edited in this workspace.">;
  readonly "updateHelp": MessageCall<"This page is read-only. Editing .env does not update deployed services. Update the listed destination, then use the existing setup and GitHub Actions workflow to build or deploy when indicated.">;
  readonly "featuresTitle": MessageCall<"Operational switches">;
  readonly "featuresDescription": MessageCall<"Requested state comes from the database override or deployment default. Actual enablement also requires valid provider configuration; Turnstile remains bypassed in test mode.">;
  readonly "readiness": MessageCall<"Configuration">;
  readonly "activationState": MessageCall<"Activation">;
  readonly "configured": MessageCall<"Configured">;
  readonly "notReady": MessageCall<"Not ready">;
  readonly "enabled": MessageCall<"Enabled">;
  readonly "disabled": MessageCall<"Disabled">;
  readonly "missingKeys": MessageCall<"Missing settings">;
  readonly "variablesTitle": MessageCall<"Configuration variables">;
  readonly "variablesDescription": MessageCall<"Status reflects the current server environment. Local setup inputs may be unset here; use setup --check to inspect local preparation. No values are shown.">;
  readonly "variable": MessageCall<"Variable">;
  readonly "status": MessageCall<"Status">;
  readonly "purpose": MessageCall<"Purpose and requirement">;
  readonly "source": MessageCall<"Source">;
  readonly "updateLocation": MessageCall<"Update location and activation">;
  readonly "sensitive": MessageCall<"Sensitive">;
  readonly "features": ClientAdminConfigfeaturesMessages;
  readonly "statuses": ClientAdminConfigstatusesMessages;
  readonly "issues": ClientAdminConfigissuesMessages;
  readonly "destinations": ClientAdminConfigdestinationsMessages;
  readonly "activation": ClientAdminConfigactivationMessages;
  readonly "variables": ClientAdminConfigvariablesMessages;
  readonly "deploymentDetails": MessageCall<"Source and update instructions">;
  readonly "sections": ClientAdminConfigsectionsMessages;
  readonly "sectionHelp": ClientAdminConfigsectionHelpMessages;
  readonly "summary": ClientAdminConfigsummaryMessages;
  readonly "bindings": ClientAdminConfigbindingsMessages;
  readonly "switches": ClientAdminConfigswitchesMessages;
  readonly "groups": ClientAdminConfiggroupsMessages;
}

export interface ClientAdminCustomerApiKeysstatusesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CustomerApiKeys"]["statuses"]> {
  readonly "all": MessageCall<"All">;
  readonly "active": MessageCall<"Active">;
  readonly "expired": MessageCall<"Expired">;
  readonly "revoked": MessageCall<"Revoked">;
}

export interface ClientAdminCustomerApiKeysfeatureMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CustomerApiKeys"]["feature"]> {
  readonly "enabled": MessageCall<"API keys enabled">;
  readonly "disabled": MessageCall<"API keys paused">;
  readonly "unavailable": MessageCall<"API key state unavailable">;
}

export interface ClientAdminCustomerApiKeyseventsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CustomerApiKeys"]["events"]> {
  readonly "created": MessageCall<"Created">;
  readonly "scopes-updated": MessageCall<"Scopes changed">;
  readonly "revoked": MessageCall<"Revoked">;
  readonly "expired": MessageCall<"Expired">;
}

export interface ClientAdminCustomerApiKeysactorsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CustomerApiKeys"]["actors"]> {
  readonly "user": MessageCall<"User">;
  readonly "api-key": MessageCall<"API key">;
  readonly "admin": MessageCall<"Platform administrator">;
  readonly "system": MessageCall<"System">;
}

export interface ClientAdminCustomerApiKeysMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["CustomerApiKeys"]> {
  readonly "revocationNotice": MessageCall<"Revocation blocks subsequent authentication. Already authorized requests may finish.">;
  readonly "title": MessageCall<"Customer API keys">;
  readonly "description": MessageCall<"Locate customer credentials, inspect changes and revoke access.">;
  readonly "query": MessageCall<"Name, hint, ID or owner">;
  readonly "userId": MessageCall<"Owner ID">;
  readonly "teamId": MessageCall<"Workspace ID">;
  readonly "status": MessageCall<"Status">;
  readonly "filter": MessageCall<"Filter">;
  readonly "reset": MessageCall<"Reset">;
  readonly "refresh": MessageCall<"Refresh">;
  readonly "configuration": MessageCall<"Feature configuration">;
  readonly "internalKeys": MessageCall<"My internal credentials">;
  readonly "currentKeys": MessageCall<"Current keys">;
  readonly "history": MessageCall<"Revoked and expired history">;
  readonly "name": MessageCall<"Name">;
  readonly "hint": MessageCall<"Key hint">;
  readonly "owner": MessageCall<"Owner">;
  readonly "team": MessageCall<"Audience">;
  readonly "account": MessageCall<"Account scope">;
  readonly "scopes": MessageCall<"Scopes">;
  readonly "createdAt": MessageCall<"Created">;
  readonly "lastUsedAt": MessageCall<"Last used">;
  readonly "expiresAt": MessageCall<"Expires">;
  readonly "revokedAt": MessageCall<"Revoked">;
  readonly "actions": MessageCall<"Actions">;
  readonly "revoke": MessageCall<"Revoke">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "neverUsed": MessageCall<"Never used">;
  readonly "noExpiry": MessageCall<"No expiry">;
  readonly "notRevoked": MessageCall<"Not revoked">;
  readonly "unknown": MessageCall<"Not recorded">;
  readonly "total": MessageCall<"{count, plural, one {# record} other {# records}}">;
  readonly "disabled": MessageCall<"API key use is paused. Browser inspection and revocation remain available. Re-enabling can resume keys that remain live.">;
  readonly "featureUnavailable": MessageCall<"Feature state could not be read. Browser inspection and revocation remain available.">;
  readonly "unavailable": MessageCall<"Customer key data could not be loaded. Refresh to retry.">;
  readonly "invalidQuery": MessageCall<"These filters or pagination values are invalid. Reset the query.">;
  readonly "empty": MessageCall<"No customer keys.">;
  readonly "filteredEmpty": MessageCall<"No keys match these filters.">;
  readonly "historyEmpty": MessageCall<"No revoked or expired key events.">;
  readonly "auditTitle": MessageCall<"Credential changes">;
  readonly "noAudit": MessageCall<"No recorded changes for this key.">;
  readonly "eventTime": MessageCall<"Event time">;
  readonly "actor": MessageCall<"Actor">;
  readonly "reason": MessageCall<"Revocation reason">;
  readonly "beforeScopes": MessageCall<"Scopes before">;
  readonly "afterScopes": MessageCall<"Scopes after">;
  readonly "noScopes": MessageCall<"None">;
  readonly "noReason": MessageCall<"No reason recorded">;
  readonly "revokeTitle": MessageCall<"Revoke customer key">;
  readonly "revokeDescription": MessageCall<"Revoke {name}? This stops access for clients using this key and cannot be undone.">;
  readonly "revokedSuccess": MessageCall<"Key revoked. Current data has been refreshed.">;
  readonly "revokeError": MessageCall<"The revocation result could not be confirmed. Keep this reason and refresh the key and history before retrying.">;
  readonly "notFound": MessageCall<"This customer key no longer exists or does not belong to the selected owner.">;
  readonly "statuses": ClientAdminCustomerApiKeysstatusesMessages;
  readonly "feature": ClientAdminCustomerApiKeysfeatureMessages;
  readonly "events": ClientAdminCustomerApiKeyseventsMessages;
  readonly "actors": ClientAdminCustomerApiKeysactorsMessages;
}

export interface ClientAdminDatabaseDictionarytablesaccountTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["accountTable"]> {
  readonly "label": MessageCall<"Login accounts">;
  readonly "description": MessageCall<"Provider identities and password credentials owned by a user.">;
  readonly "lifecycle": MessageCall<"Authentication links or unlinks these records; passwords and provider tokens stay private.">;
}

export interface ClientAdminDatabaseDictionarytablesauthSessionTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["authSessionTable"]> {
  readonly "label": MessageCall<"Authentication sessions">;
  readonly "description": MessageCall<"Canonical browser sessions with expiry and selected workspace.">;
  readonly "lifecycle": MessageCall<"Sign-in creates sessions; expiry or revocation ends access.">;
}

export interface ClientAdminDatabaseDictionarytablesauthVerificationTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["authVerificationTable"]> {
  readonly "label": MessageCall<"Authentication verifications">;
  readonly "description": MessageCall<"Temporary verification records used by authentication flows.">;
  readonly "lifecycle": MessageCall<"Authentication creates, consumes and expires these secret records.">;
}

export interface ClientAdminDatabaseDictionarytablesuserTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["userTable"]> {
  readonly "label": MessageCall<"User accounts">;
  readonly "description": MessageCall<"Authentication identity, platform role and authoritative ban state.">;
  readonly "lifecycle": MessageCall<"Created on registration; profile and security state evolve independently of team memberships.">;
}

export interface ClientAdminDatabaseDictionarytablespassKeyCredentialTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["passKeyCredentialTable"]> {
  readonly "label": MessageCall<"Passkey credentials">;
  readonly "description": MessageCall<"WebAuthn public credentials owned by an account.">;
  readonly "lifecycle": MessageCall<"Registered by the user, signature counters advance on authentication, and revocation removes the credential.">;
}

export interface ClientAdminDatabaseDictionarytablesuserBanEventTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["userBanEventTable"]> {
  readonly "label": MessageCall<"Account ban events">;
  readonly "description": MessageCall<"Append-only ban and unban facts; current enforcement reads user.bannedAt.">;
  readonly "lifecycle": MessageCall<"One record per staff action, retaining reasons, actor and notice facts across repeated ban cycles.">;
}

export interface ClientAdminDatabaseDictionarytablesbannedEmailTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["bannedEmailTable"]> {
  readonly "label": MessageCall<"Registration email blocklist">;
  readonly "description": MessageCall<"Email and domain patterns preventing new registrations.">;
  readonly "lifecycle": MessageCall<"Staff add or remove rules; existing accounts are governed by account bans instead.">;
}

export interface ClientAdminDatabaseDictionarytablesteamTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["teamTable"]> {
  readonly "label": MessageCall<"Workspaces">;
  readonly "description": MessageCall<"Shared or personal tenants with legacy Stripe subscription mirrors.">;
  readonly "lifecycle": MessageCall<"Created as personal or shared workspaces; membership and billing services maintain related state.">;
}

export interface ClientAdminDatabaseDictionarytablesteamMembershipTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["teamMembershipTable"]> {
  readonly "label": MessageCall<"Workspace memberships">;
  readonly "description": MessageCall<"One membership per workspace and user, with role and activation facts.">;
  readonly "lifecycle": MessageCall<"Added directly or through invitation acceptance; role, activation and optional expiry control access.">;
}

export interface ClientAdminDatabaseDictionarytablesteamRoleTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["teamRoleTable"]> {
  readonly "label": MessageCall<"Custom workspace roles">;
  readonly "description": MessageCall<"Workspace-owned permission sets distinct from built-in roles.">;
  readonly "lifecycle": MessageCall<"Created and edited within one workspace; memberships and invitations select these IDs when isSystemRole is false.">;
}

export interface ClientAdminDatabaseDictionarytablesteamInvitationTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["teamInvitationTable"]> {
  readonly "label": MessageCall<"Workspace invitations">;
  readonly "description": MessageCall<"Email-addressed invitations with acceptance and expiry facts.">;
  readonly "lifecycle": MessageCall<"Pending rows are unique per team and email; accepted history may coexist with later invitations, while revocation deletes pending rows.">;
}

export interface ClientAdminDatabaseDictionarytablesteamTrialReservationTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["teamTrialReservationTable"]> {
  readonly "label": MessageCall<"Trial reservations">;
  readonly "description": MessageCall<"Durable once-per-user and once-per-team gate recorded before Stripe trial creation.">;
  readonly "lifecycle": MessageCall<"Immutable checkout inputs support safe retry; confirmation and orphan cancellation recovery update bookkeeping.">;
}

export interface ClientAdminDatabaseDictionarytablesapiKeyTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["apiKeyTable"]> {
  readonly "label": MessageCall<"API keys">;
  readonly "description": MessageCall<"Authoritative machine credentials for REST and MCP; only secret hashes are stored.">;
  readonly "lifecycle": MessageCall<"Created with explicit scopes and account or single-workspace audience; D1 decides current authentication. Legacy KV snapshots cannot authorize requests.">;
}

export interface ClientAdminDatabaseDictionarytablesapiKeyEventTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["apiKeyEventTable"]> {
  readonly "label": MessageCall<"API key history">;
  readonly "description": MessageCall<"Immutable credential events with owner, audience, actor and non-sensitive key snapshots.">;
  readonly "lifecycle": MessageCall<"Appended atomically with creation, scope changes or revocation; retained after key, user or workspace deletion. Expiry events are recorded during cleanup.">;
}

export interface ClientAdminDatabaseDictionarytablesoauthAppTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["oauthAppTable"]> {
  readonly "label": MessageCall<"OAuth applications">;
  readonly "description": MessageCall<"Administrative registration and verification mirror for distinct OAuth clients.">;
  readonly "lifecycle": MessageCall<"Portal, DCR or CIMD registration maintains this row; provider KV retains separate authentication and grant records.">;
}

export interface ClientAdminDatabaseDictionarytablescmsMediaTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["cmsMediaTable"]> {
  readonly "label": MessageCall<"CMS media">;
  readonly "description": MessageCall<"Media metadata pointing to content bytes in R2.">;
  readonly "lifecycle": MessageCall<"Upload creates metadata; content and featured-image associations track use before media removal.">;
}

export interface ClientAdminDatabaseDictionarytablescmsEntryTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["cmsEntryTable"]> {
  readonly "label": MessageCall<"CMS entries">;
  readonly "description": MessageCall<"Localized content for configured collections, including publication and SEO fields.">;
  readonly "lifecycle": MessageCall<"Editors change the working entry; publication changes visibility, and version snapshots preserve prior content.">;
}

export interface ClientAdminDatabaseDictionarytablescmsEntryVersionTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["cmsEntryVersionTable"]> {
  readonly "label": MessageCall<"CMS entry versions">;
  readonly "description": MessageCall<"Historical snapshots of one CMS entry, numbered within that entry.">;
  readonly "lifecycle": MessageCall<"Version creation copies content fields; history management retains or removes snapshots without becoming the live entry.">;
}

export interface ClientAdminDatabaseDictionarytablescmsEntryMediaTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["cmsEntryMediaTable"]> {
  readonly "label": MessageCall<"CMS entry media links">;
  readonly "description": MessageCall<"Entry-to-media associations with ordering and captions.">;
  readonly "lifecycle": MessageCall<"Content tracking updates associations; deleting an entry cascades its links, not the shared media itself.">;
}

export interface ClientAdminDatabaseDictionarytablescmsTagTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["cmsTagTable"]> {
  readonly "label": MessageCall<"CMS tags">;
  readonly "description": MessageCall<"Localized tags with names and slugs unique per locale.">;
  readonly "lifecycle": MessageCall<"Staff create and edit tags; entry associations maintain their usage.">;
}

export interface ClientAdminDatabaseDictionarytablescmsEntryTagTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["cmsEntryTagTable"]> {
  readonly "label": MessageCall<"CMS entry tag links">;
  readonly "description": MessageCall<"Unique many-to-many links between entries and tags.">;
  readonly "lifecycle": MessageCall<"Tagging creates or removes links; deleting either parent cascades the association.">;
}

export interface ClientAdminDatabaseDictionarytablescmsNavigationItemTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["cmsNavigationItemTable"]> {
  readonly "label": MessageCall<"CMS navigation items">;
  readonly "description": MessageCall<"Persisted navigation trees with content targets, path segments and icons.">;
  readonly "lifecycle": MessageCall<"Tree edits recompute paths; parent relationships are enforced in application code and moves may create redirects.">;
}

export interface ClientAdminDatabaseDictionarytablescmsNavigationRedirectTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["cmsNavigationRedirectTable"]> {
  readonly "label": MessageCall<"CMS navigation redirects">;
  readonly "description": MessageCall<"Historical navigation paths mapped to current destinations.">;
  readonly "lifecycle": MessageCall<"Navigation changes register redirects; the reader resolves old paths using the stored status code.">;
}

export interface ClientAdminDatabaseDictionarytablesscheduledJobTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["scheduledJobTable"]> {
  readonly "label": MessageCall<"Pending scheduled jobs">;
  readonly "description": MessageCall<"D1 jobs waiting for dispatch to Queue; not execution history or complete Queue contents.">;
  readonly "lifecycle": MessageCall<"Schedule or reschedule by type and dedupe key; successful Queue dispatch deletes the D1 row before execution.">;
}

export interface ClientAdminDatabaseDictionarytablesfeatureOverrideTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["featureOverrideTable"]> {
  readonly "label": MessageCall<"Runtime feature overrides">;
  readonly "description": MessageCall<"Current override for each declared feature; NULL inherits the deployment default.">;
  readonly "lifecycle": MessageCall<"Optimistic revision checks protect edits; each change also appends an audit record in the same batch.">;
}

export interface ClientAdminDatabaseDictionarytablesfeatureOverrideChangeTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["featureOverrideChangeTable"]> {
  readonly "label": MessageCall<"Feature override changes">;
  readonly "description": MessageCall<"Append-only operator audit of previous and resulting override values.">;
  readonly "lifecycle": MessageCall<"Recorded atomically with the current override; stores reason and opaque actor identity for historical inspection.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingReceiptTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingReceiptTable"]> {
  readonly "label": MessageCall<"Ledger command receipts">;
  readonly "description": MessageCall<"Idempotent command inputs and durable replay results per billing account.">;
  readonly "lifecycle": MessageCall<"The atomic ledger batch commits the receipt with effects; matching retries replay it and conflicting inputs are refused.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingSourceTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingSourceTable"]> {
  readonly "label": MessageCall<"Grant sources">;
  readonly "description": MessageCall<"Canonical business source admission preventing duplicate grants.">;
  readonly "lifecycle": MessageCall<"The first admitted source fixes its parameters; subsequent use must match the same source facts.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingGrantTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingGrantTable"]> {
  readonly "label": MessageCall<"Ledger grants">;
  readonly "description": MessageCall<"Pinned package effects granting features, capacity, period quota or credit to an account.">;
  readonly "lifecycle": MessageCall<"A source creates grants; validity, expiry and revocation determine effectiveness without erasing historical grant facts.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingBalanceTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingBalanceTable"]> {
  readonly "label": MessageCall<"Balance dimensions">;
  readonly "description": MessageCall<"Account balance identities by definition, unit and optional period.">;
  readonly "lifecycle": MessageCall<"Created as grants introduce dimensions; authoritative balances are computed from buckets and effective quota rules.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingBucketTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingBucketTable"]> {
  readonly "label": MessageCall<"Balance buckets">;
  readonly "description": MessageCall<"Stored quantities for each grant contribution to a balance.">;
  readonly "lifecycle": MessageCall<"Grant, reserve, settle, release, expire and revoke operations update counters with ledger deltas; raw available is not always effective balance.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingOperationTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingOperationTable"]> {
  readonly "label": MessageCall<"Metered operations">;
  readonly "description": MessageCall<"Durable reservations and final usage settlement for metered business work.">;
  readonly "lifecycle": MessageCall<"Reserve pins meter and upper bound; settlement consumes actual usage, while release returns unconsumed holds.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingAllocationTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingAllocationTable"]> {
  readonly "label": MessageCall<"Operation allocations">;
  readonly "description": MessageCall<"Per-bucket funds selected for one metered operation.">;
  readonly "lifecycle": MessageCall<"Reservation fixes allocated amounts; settlement records consumed portions and releases the remainder.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingEventTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingEventTable"]> {
  readonly "label": MessageCall<"Billing events">;
  readonly "description": MessageCall<"Ordered immutable business events explaining committed ledger changes.">;
  readonly "lifecycle": MessageCall<"Appended with each atomic ledger mutation; related IDs and JSON change details support audit.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingLedgerTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingLedgerTable"]> {
  readonly "label": MessageCall<"Ledger entries">;
  readonly "description": MessageCall<"Signed bucket deltas associated with immutable billing events.">;
  readonly "lifecycle": MessageCall<"Each committed bucket change appends entries; historical entries explain balance movement.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingPurchaseTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingPurchaseTable"]> {
  readonly "label": MessageCall<"Purchases">;
  readonly "description": MessageCall<"Idempotent commercial intent with product and payment binding snapshots.">;
  readonly "lifecycle": MessageCall<"Checkout creation and provider reconciliation update purchase status and external IDs; fulfillment is tracked separately.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingPaymentFactTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingPaymentFactTable"]> {
  readonly "label": MessageCall<"Payment facts">;
  readonly "description": MessageCall<"Deduplicated normalized provider facts and paid coverage.">;
  readonly "lifecycle": MessageCall<"Provider events create facts; processing schedules fulfillment and records completion or next retry without treating payment as delivery.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingFulfillmentTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingFulfillmentTable"]> {
  readonly "label": MessageCall<"Fulfillments">;
  readonly "description": MessageCall<"One planned package effect from a purchase or manual grant.">;
  readonly "lifecycle": MessageCall<"Due effects attempt ledger grants; raw status, failure code and next-attempt time support recovery and inspection.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingFulfillmentAttemptTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingFulfillmentAttemptTable"]> {
  readonly "label": MessageCall<"Fulfillment attempts">;
  readonly "description": MessageCall<"Audit of each attempted fulfillment, including actor and outcome.">;
  readonly "lifecycle": MessageCall<"An attempt records start, end and result; retries add attempts rather than overwriting prior evidence.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingCommerceRequestTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingCommerceRequestTable"]> {
  readonly "label": MessageCall<"Manual grant requests">;
  readonly "description": MessageCall<"Idempotency admission for manual commercial grants.">;
  readonly "lifecycle": MessageCall<"The first request fixes canonical parameters; replay reuses the same grant request and conflicting inputs are refused.">;
}

export interface ClientAdminDatabaseDictionarytablesemailConversationTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["emailConversationTable"]> {
  readonly "label": MessageCall<"Email conversations">;
  readonly "description": MessageCall<"Support message threads and their external contact summaries.">;
  readonly "lifecycle": MessageCall<"Inbound parse or outbound contact creates threads; activity advances with messages and retention removes empty conversations.">;
}

export interface ClientAdminDatabaseDictionarytablesemailMessageTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["emailMessageTable"]> {
  readonly "label": MessageCall<"Email messages">;
  readonly "description": MessageCall<"Inbound or outbound content references, work ownership and independent submission and delivery states.">;
  readonly "lifecycle": MessageCall<"Content moves through parse or send work, then retained bytes are purged with a durable manifest; expired metadata is removed later.">;
}

export interface ClientAdminDatabaseDictionarytablesemailRequestTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["emailRequestTable"]> {
  readonly "label": MessageCall<"Email request receipts">;
  readonly "description": MessageCall<"Durable source-scoped idempotency and original message identity.">;
  readonly "lifecycle": MessageCall<"Accepted with the message; content purge retires the request into a tombstone, retained until metadata cleanup.">;
}

export interface ClientAdminDatabaseDictionarytablesemailAttachmentTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["emailAttachmentTable"]> {
  readonly "label": MessageCall<"Email attachments">;
  readonly "description": MessageCall<"Private R2 attachment metadata for one committed parse generation.">;
  readonly "lifecycle": MessageCall<"Parsing stages a generation; reads use the committed generation and content purge removes rows and bytes.">;
}

export interface ClientAdminDatabaseDictionarytablesemailAttemptTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["emailAttemptTable"]> {
  readonly "label": MessageCall<"Email send attempts">;
  readonly "description": MessageCall<"Claimed transport attempts with explicit ambiguous outcomes.">;
  readonly "lifecycle": MessageCall<"Send claiming fixes a token and number; completion records acceptance or rejection, while stale sends become unknown and are not blindly resent.">;
}

export interface ClientAdminDatabaseDictionarytablesemailDeliveryEventTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["emailDeliveryEventTable"]> {
  readonly "label": MessageCall<"Email delivery events">;
  readonly "description": MessageCall<"Trusted deduplicated provider observations used for delivery projection.">;
  readonly "lifecycle": MessageCall<"Events can precede send completion; exact provider IDs reconcile attempts, and retention removes old observations.">;
}

export interface ClientAdminDatabaseDictionarytablesfeedbackSubmissionTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["feedbackSubmissionTable"]> {
  readonly "label": MessageCall<"Feedback submissions">;
  readonly "description": MessageCall<"Immutable plain-text submissions with independent optional account and contact email.">;
  readonly "lifecycle": MessageCall<"Submission deduplicates by UUID; administrators only change new or handled state with optimistic revisions, without editing original content.">;
}

export interface ClientAdminDatabaseDictionarytablesfeedbackContactTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["feedbackContactTable"]> {
  readonly "label": MessageCall<"Feedback contacts">;
  readonly "description": MessageCall<"Durable orchestration linking one feedback contact request to email or notification admission.">;
  readonly "lifecycle": MessageCall<"The contact row precedes channel admission; unconfirmed results can be looked up using the original key without changing feedback handling.">;
}

export interface ClientAdminDatabaseDictionarytablesnotificationTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["notificationTable"]> {
  readonly "label": MessageCall<"Notification publications">;
  readonly "description": MessageCall<"Immutable publications with original command facts and a fixed recipient audience.">;
  readonly "lifecycle": MessageCall<"A D1 batch creates the publication and receipts atomically; expiry hides content and retainUntil governs later cleanup.">;
}

export interface ClientAdminDatabaseDictionarytablesnotificationReceiptTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["notificationReceiptTable"]> {
  readonly "label": MessageCall<"Notification read receipts">;
  readonly "description": MessageCall<"One independently owned recipient receipt per publication, with first-read state.">;
  readonly "lifecycle": MessageCall<"Created only at publication, never reconstructed; first read is preserved and parent or account deletion cascades.">;
}

export interface ClientAdminDatabaseDictionarytablesbillingReviewTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["billingReviewTable"]> {
  readonly "label": MessageCall<"Billing review decisions">;
  readonly "description": MessageCall<"Append-only staff decisions linked to payment facts, fulfillments or operations; underlying facts retain authority.">;
  readonly "lifecycle": MessageCall<"The first administrator request fixes canonical parameters; replay returns the same record and review never changes the original exception.">;
}

export interface ClientAdminDatabaseDictionarytablesanalyticsContextTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["analyticsContextTable"]> {
  readonly "label": MessageCall<"Analytics attribution contexts">;
  readonly "description": MessageCall<"Revocable browser consent and tag identifiers, with an optional trusted account binding. No GA user_id is derived from this account.">;
  readonly "lifecycle": MessageCall<"The capability cannot renew or restore consent. Revocation clears identifiers; maintenance scrubs expired context and later removes the tombstone.">;
}

export interface ClientAdminDatabaseDictionarytablesanalyticsOutboxTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["analyticsOutboxTable"]> {
  readonly "label": MessageCall<"Analytics delivery outbox">;
  readonly "description": MessageCall<"Allowed projections of committed facts, locally unique by event name and source key. This is not a financial ledger or proof that GA reports contain an event.">;
  readonly "lifecycle": MessageCall<"Bounded claims and retries track pending, retry, accepted, unknown, skipped or expired delivery. Terminal payloads are cleared; diagnostics expire before deduplication receipts are removed.">;
}

export interface ClientAdminDatabaseDictionarytablesanalyticsSourceContextTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["analyticsSourceContextTable"]> {
  readonly "label": MessageCall<"Analytics source attribution">;
  readonly "description": MessageCall<"Immutable association between a committed source and its original eligible browser context. Later consent cannot replace the association.">;
  readonly "lifecycle": MessageCall<"The association expires with the original context and is removed by maintenance. Revocation or expiry of that context prevents delivery.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionCampaignTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionCampaignTable"]> {
  readonly "label": MessageCall<"Promotion campaigns">;
  readonly "description": MessageCall<"Campaign lifecycle and editable draft, separate from published participation terms.">;
  readonly "lifecycle": MessageCall<"Draft edits advance draftVersion; publication pins a revision, and state controls new participation while historical commitments retain their terms.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionCampaignRevisionTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionCampaignRevisionTable"]> {
  readonly "label": MessageCall<"Published campaign revisions">;
  readonly "description": MessageCall<"Immutable campaign terms identified by campaign and revision number.">;
  readonly "lifecycle": MessageCall<"Publication inserts a new revision; existing enrollments, claims and rewards retain their pinned revision when later terms change.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionClaimTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionClaimTable"]> {
  readonly "label": MessageCall<"Promotion claims">;
  readonly "description": MessageCall<"Durable admitted participation with actor, beneficiary, fixed rule and reserved budget.">;
  readonly "lifecycle": MessageCall<"Conditional D1 admission writes the claim and reward plan in one batch; retries reuse the claim, and fulfillment failure retains the original admission.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionRewardTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionRewardTable"]> {
  readonly "label": MessageCall<"Promotion reward occurrences">;
  readonly "description": MessageCall<"Recoverable package reward occurrences with original validity times and stable Billing source identities.">;
  readonly "lifecycle": MessageCall<"Admission fixes each occurrence; processing records fulfillment progress and retries without moving the original start or expiry. Cancellation preserves the reward record.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionReferralCodeTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionReferralCodeTable"]> {
  readonly "label": MessageCall<"Referral attribution codes">;
  readonly "description": MessageCall<"User-owned referral codes tied to a personal workspace, separate from entitlement redemption codes.">;
  readonly "lifecycle": MessageCall<"A user receives one unique code; registration accepts only a currently eligible code and freezes attribution. Revocation prevents new use.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionRegistrationTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionRegistrationTable"]> {
  readonly "label": MessageCall<"Trusted promotion registrations">;
  readonly "description": MessageCall<"New-account registration, fixed optional referral attribution and first-verification offer snapshots.">;
  readonly "lifecycle": MessageCall<"Created with the new account; first verification freezes offers, and onboarding records workspace readiness and processing progress. Existing-account login creates no registration fact.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionEnrollmentTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionEnrollmentTable"]> {
  readonly "label": MessageCall<"Fixed promotion enrollments">;
  readonly "description": MessageCall<"Participation binding the registered user, beneficiary and rule to a fixed campaign revision and eligibility window.">;
  readonly "lifecycle": MessageCall<"One enrollment per user, campaign and rule preserves original terms for recovery; linking claims and recording rejection do not switch to the latest revision.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionCodeBatchTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionCodeBatchTable"]> {
  readonly "label": MessageCall<"Entitlement redemption batches">;
  readonly "description": MessageCall<"Generated entitlement code batches with shared campaign, rule and claim limit.">;
  readonly "lifecycle": MessageCall<"Code generation creates the batch and its codes; disabling a batch blocks new claims while admitted claims and rewards remain recorded.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionCodeTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionCodeTable"]> {
  readonly "label": MessageCall<"Entitlement redemption codes">;
  readonly "description": MessageCall<"Unique entitlement codes with per-code and per-user claim limits and a validity window.">;
  readonly "lifecycle": MessageCall<"Server resolution precedes preview; real admission checks code, batch, limits and reward creation in the conditional D1 boundary. Disabling prevents new claims.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionDiscountResourceTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionDiscountResourceTable"]> {
  readonly "label": MessageCall<"Stripe discount resource operations">;
  readonly "description": MessageCall<"Durable Coupon and Promotion Code creation or import commands with exact verified provider bindings.">;
  readonly "lifecycle": MessageCall<"Preparation persists fixed terms and provider idempotency before writes; leases and versions fence attempts. Unknown outcomes require reconciliation, and disabling restricts new use.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionCheckoutAdmissionTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionCheckoutAdmissionTable"]> {
  readonly "label": MessageCall<"Checkout discount admissions">;
  readonly "description": MessageCall<"Durable checkout decision receipts with trusted context, selected discount snapshot and provider link.">;
  readonly "lifecycle": MessageCall<"Admission fixes the decision per billing account and request, including no-discount outcomes; matching retries replay it. Provider linkage is confirmed separately and does not prove payment.">;
}

export interface ClientAdminDatabaseDictionarytablescommercePaymentSnapshotTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["commercePaymentSnapshotTable"]> {
  readonly "label": MessageCall<"Trusted payment snapshots">;
  readonly "description": MessageCall<"Provider-scoped payment evidence with actual discounts, amounts, refunds and completeness, separate from reward fulfillment.">;
  readonly "lifecycle": MessageCall<"Verified payment observations are deduplicated by provider, account, mode, payment and event; normalized invoice or PaymentIntent identity prevents counting webhook retries or invoice lines as new payments.">;
}

export interface ClientAdminDatabaseDictionarytablescommercePaymentHistoryTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["commercePaymentHistoryTable"]> {
  readonly "label": MessageCall<"Payment history scan progress">;
  readonly "description": MessageCall<"Buyer and provider history coverage with a fixed scan boundary, customer list and pagination progress.">;
  readonly "lifecycle": MessageCall<"Pages persist trusted snapshots before advancing the cursor; scanId fences stale generations after restart. Only complete establishes coverage through completeThrough; review preserves uncertainty.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionReferralPaymentTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionReferralPaymentTable"]> {
  readonly "label": MessageCall<"Referral payment rebate receipts">;
  readonly "description": MessageCall<"Fixed-enrollment rebate decisions and original reward baselines for canonical trusted payments.">;
  readonly "lifecycle": MessageCall<"Reconciliation records waiting, eligible, ineligible or review outcomes with version checks; fulfillment and cumulative refund reversals keep the original reward identity, with pending work scheduled by recoverAt.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionReferralPaymentScopeTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionReferralPaymentScopeTable"]> {
  readonly "label": MessageCall<"Referral rebate provider scope pins">;
  readonly "description": MessageCall<"One provider, account and test/live mode fixed for each rebate enrollment.">;
  readonly "lifecycle": MessageCall<"The first rebate receipt pins its scope in the same D1 batch; later receipts and updates must match the original pin instead of following changed provider configuration.">;
}

export interface ClientAdminDatabaseDictionarytablespromotionReferralPaymentRecoveryTableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]["promotionReferralPaymentRecoveryTable"]> {
  readonly "label": MessageCall<"Referral rebate recovery fairness">;
  readonly "description": MessageCall<"Latest recovery attempt per buyer, used to fairly select buyers with pending payment rebate work.">;
  readonly "lifecycle": MessageCall<"Recovery records lastAttemptAt when selecting a buyer; later sweeps prioritize older attempts so repeated work for one buyer does not starve others. This record does not prove successful fulfillment.">;
}

export interface ClientAdminDatabaseDictionarytablesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["tables"]> {
  readonly "accountTable": ClientAdminDatabaseDictionarytablesaccountTableMessages;
  readonly "authSessionTable": ClientAdminDatabaseDictionarytablesauthSessionTableMessages;
  readonly "authVerificationTable": ClientAdminDatabaseDictionarytablesauthVerificationTableMessages;
  readonly "userTable": ClientAdminDatabaseDictionarytablesuserTableMessages;
  readonly "passKeyCredentialTable": ClientAdminDatabaseDictionarytablespassKeyCredentialTableMessages;
  readonly "userBanEventTable": ClientAdminDatabaseDictionarytablesuserBanEventTableMessages;
  readonly "bannedEmailTable": ClientAdminDatabaseDictionarytablesbannedEmailTableMessages;
  readonly "teamTable": ClientAdminDatabaseDictionarytablesteamTableMessages;
  readonly "teamMembershipTable": ClientAdminDatabaseDictionarytablesteamMembershipTableMessages;
  readonly "teamRoleTable": ClientAdminDatabaseDictionarytablesteamRoleTableMessages;
  readonly "teamInvitationTable": ClientAdminDatabaseDictionarytablesteamInvitationTableMessages;
  readonly "teamTrialReservationTable": ClientAdminDatabaseDictionarytablesteamTrialReservationTableMessages;
  readonly "apiKeyTable": ClientAdminDatabaseDictionarytablesapiKeyTableMessages;
  readonly "apiKeyEventTable": ClientAdminDatabaseDictionarytablesapiKeyEventTableMessages;
  readonly "oauthAppTable": ClientAdminDatabaseDictionarytablesoauthAppTableMessages;
  readonly "cmsMediaTable": ClientAdminDatabaseDictionarytablescmsMediaTableMessages;
  readonly "cmsEntryTable": ClientAdminDatabaseDictionarytablescmsEntryTableMessages;
  readonly "cmsEntryVersionTable": ClientAdminDatabaseDictionarytablescmsEntryVersionTableMessages;
  readonly "cmsEntryMediaTable": ClientAdminDatabaseDictionarytablescmsEntryMediaTableMessages;
  readonly "cmsTagTable": ClientAdminDatabaseDictionarytablescmsTagTableMessages;
  readonly "cmsEntryTagTable": ClientAdminDatabaseDictionarytablescmsEntryTagTableMessages;
  readonly "cmsNavigationItemTable": ClientAdminDatabaseDictionarytablescmsNavigationItemTableMessages;
  readonly "cmsNavigationRedirectTable": ClientAdminDatabaseDictionarytablescmsNavigationRedirectTableMessages;
  readonly "scheduledJobTable": ClientAdminDatabaseDictionarytablesscheduledJobTableMessages;
  readonly "featureOverrideTable": ClientAdminDatabaseDictionarytablesfeatureOverrideTableMessages;
  readonly "featureOverrideChangeTable": ClientAdminDatabaseDictionarytablesfeatureOverrideChangeTableMessages;
  readonly "billingReceiptTable": ClientAdminDatabaseDictionarytablesbillingReceiptTableMessages;
  readonly "billingSourceTable": ClientAdminDatabaseDictionarytablesbillingSourceTableMessages;
  readonly "billingGrantTable": ClientAdminDatabaseDictionarytablesbillingGrantTableMessages;
  readonly "billingBalanceTable": ClientAdminDatabaseDictionarytablesbillingBalanceTableMessages;
  readonly "billingBucketTable": ClientAdminDatabaseDictionarytablesbillingBucketTableMessages;
  readonly "billingOperationTable": ClientAdminDatabaseDictionarytablesbillingOperationTableMessages;
  readonly "billingAllocationTable": ClientAdminDatabaseDictionarytablesbillingAllocationTableMessages;
  readonly "billingEventTable": ClientAdminDatabaseDictionarytablesbillingEventTableMessages;
  readonly "billingLedgerTable": ClientAdminDatabaseDictionarytablesbillingLedgerTableMessages;
  readonly "billingPurchaseTable": ClientAdminDatabaseDictionarytablesbillingPurchaseTableMessages;
  readonly "billingPaymentFactTable": ClientAdminDatabaseDictionarytablesbillingPaymentFactTableMessages;
  readonly "billingFulfillmentTable": ClientAdminDatabaseDictionarytablesbillingFulfillmentTableMessages;
  readonly "billingFulfillmentAttemptTable": ClientAdminDatabaseDictionarytablesbillingFulfillmentAttemptTableMessages;
  readonly "billingCommerceRequestTable": ClientAdminDatabaseDictionarytablesbillingCommerceRequestTableMessages;
  readonly "emailConversationTable": ClientAdminDatabaseDictionarytablesemailConversationTableMessages;
  readonly "emailMessageTable": ClientAdminDatabaseDictionarytablesemailMessageTableMessages;
  readonly "emailRequestTable": ClientAdminDatabaseDictionarytablesemailRequestTableMessages;
  readonly "emailAttachmentTable": ClientAdminDatabaseDictionarytablesemailAttachmentTableMessages;
  readonly "emailAttemptTable": ClientAdminDatabaseDictionarytablesemailAttemptTableMessages;
  readonly "emailDeliveryEventTable": ClientAdminDatabaseDictionarytablesemailDeliveryEventTableMessages;
  readonly "feedbackSubmissionTable": ClientAdminDatabaseDictionarytablesfeedbackSubmissionTableMessages;
  readonly "feedbackContactTable": ClientAdminDatabaseDictionarytablesfeedbackContactTableMessages;
  readonly "notificationTable": ClientAdminDatabaseDictionarytablesnotificationTableMessages;
  readonly "notificationReceiptTable": ClientAdminDatabaseDictionarytablesnotificationReceiptTableMessages;
  readonly "billingReviewTable": ClientAdminDatabaseDictionarytablesbillingReviewTableMessages;
  readonly "analyticsContextTable": ClientAdminDatabaseDictionarytablesanalyticsContextTableMessages;
  readonly "analyticsOutboxTable": ClientAdminDatabaseDictionarytablesanalyticsOutboxTableMessages;
  readonly "analyticsSourceContextTable": ClientAdminDatabaseDictionarytablesanalyticsSourceContextTableMessages;
  readonly "promotionCampaignTable": ClientAdminDatabaseDictionarytablespromotionCampaignTableMessages;
  readonly "promotionCampaignRevisionTable": ClientAdminDatabaseDictionarytablespromotionCampaignRevisionTableMessages;
  readonly "promotionClaimTable": ClientAdminDatabaseDictionarytablespromotionClaimTableMessages;
  readonly "promotionRewardTable": ClientAdminDatabaseDictionarytablespromotionRewardTableMessages;
  readonly "promotionReferralCodeTable": ClientAdminDatabaseDictionarytablespromotionReferralCodeTableMessages;
  readonly "promotionRegistrationTable": ClientAdminDatabaseDictionarytablespromotionRegistrationTableMessages;
  readonly "promotionEnrollmentTable": ClientAdminDatabaseDictionarytablespromotionEnrollmentTableMessages;
  readonly "promotionCodeBatchTable": ClientAdminDatabaseDictionarytablespromotionCodeBatchTableMessages;
  readonly "promotionCodeTable": ClientAdminDatabaseDictionarytablespromotionCodeTableMessages;
  readonly "promotionDiscountResourceTable": ClientAdminDatabaseDictionarytablespromotionDiscountResourceTableMessages;
  readonly "promotionCheckoutAdmissionTable": ClientAdminDatabaseDictionarytablespromotionCheckoutAdmissionTableMessages;
  readonly "commercePaymentSnapshotTable": ClientAdminDatabaseDictionarytablescommercePaymentSnapshotTableMessages;
  readonly "commercePaymentHistoryTable": ClientAdminDatabaseDictionarytablescommercePaymentHistoryTableMessages;
  readonly "promotionReferralPaymentTable": ClientAdminDatabaseDictionarytablespromotionReferralPaymentTableMessages;
  readonly "promotionReferralPaymentScopeTable": ClientAdminDatabaseDictionarytablespromotionReferralPaymentScopeTableMessages;
  readonly "promotionReferralPaymentRecoveryTable": ClientAdminDatabaseDictionarytablespromotionReferralPaymentRecoveryTableMessages;
}

export interface ClientAdminDatabaseDictionaryfieldsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["fields"]> {
  readonly "accountName": MessageCall<"Optional account display name.">;
  readonly "emailVerifiedAt": MessageCall<"Email verification time; NULL when no verification time is recorded.">;
  readonly "passkeyName": MessageCall<"Optional user-assigned passkey name.">;
  readonly "passkeyDeviceType": MessageCall<"Authenticator device type reported by WebAuthn.">;
  readonly "passkeyBackedUp": MessageCall<"Whether the authenticator reports this passkey as backed up.">;
  readonly "authAccountId": MessageCall<"Provider account identifier; credential accounts use the user ID.">;
  readonly "authProviderId": MessageCall<"Login provider identifier, such as credential or google.">;
  readonly "authAccessToken": MessageCall<"Optional provider access token; secret authentication data.">;
  readonly "authRefreshToken": MessageCall<"Optional provider refresh token; secret authentication data.">;
  readonly "authIdToken": MessageCall<"Optional provider identity token; secret authentication data.">;
  readonly "authAccessExpires": MessageCall<"Provider access token expiry; NULL when not supplied.">;
  readonly "authRefreshExpires": MessageCall<"Provider refresh token expiry; NULL when not supplied.">;
  readonly "authScope": MessageCall<"Optional space-separated provider authorization scopes.">;
  readonly "authSessionToken": MessageCall<"Secret token identifying the browser authentication session.">;
  readonly "authExpires": MessageCall<"Time this authentication record expires.">;
  readonly "authSessionIp": MessageCall<"Optional IP address associated with the authentication session.">;
  readonly "authSelectedTeam": MessageCall<"Selected workspace ID; NULL when no workspace is selected.">;
  readonly "authVerificationIdentifier": MessageCall<"Identifier used to locate a temporary authentication verification record.">;
  readonly "authVerificationValue": MessageCall<"Secret temporary authentication verification value.">;
  readonly "id": MessageCall<"Stable identifier generated by the application.">;
  readonly "createdAt": MessageCall<"Time the record was created.">;
  readonly "updatedAt": MessageCall<"Time of the latest persisted update.">;
  readonly "updateCounter": MessageCall<"Incrementing row update counter; legacy rows may be NULL.">;
  readonly "firstName": MessageCall<"Optional account first name.">;
  readonly "lastName": MessageCall<"Optional account last name.">;
  readonly "email": MessageCall<"Unique login email; NULL for accounts without an email address.">;
  readonly "passwordHash": MessageCall<"Password hash; NULL when no password login is configured.">;
  readonly "userRole": MessageCall<"Platform role governing administrator access, separate from team roles.">;
  readonly "emailVerified": MessageCall<"Whether the email is verified; false or NULL means unverified.">;
  readonly "signUpIp": MessageCall<"IP address observed during account registration; may be absent.">;
  readonly "avatar": MessageCall<"Account avatar URL or relative image path; optional.">;
  readonly "preferredLocale": MessageCall<"Explicit supported UI locale; NULL delegates language negotiation.">;
  readonly "userTrial": MessageCall<"First trial start on any team; NULL means no trial has been recorded.">;
  readonly "lastActive": MessageCall<"Throttled session activity hint; NULL means never observed, not a full audit log.">;
  readonly "bannedAt": MessageCall<"Authoritative account ban time; NULL means the account is not banned.">;
  readonly "userId": MessageCall<"User account that owns or participates in this record.">;
  readonly "credentialId": MessageCall<"Unique WebAuthn credential identifier encoded for storage.">;
  readonly "credentialPublicKey": MessageCall<"Encoded WebAuthn credential public key; contains no private key.">;
  readonly "credentialCounter": MessageCall<"Last authenticator signature counter used to detect replay.">;
  readonly "transports": MessageCall<"Optional JSON string of authenticator transport names.">;
  readonly "aaguid": MessageCall<"Optional authenticator attestation GUID identifying the authenticator model.">;
  readonly "userAgent": MessageCall<"Optional browser user agent associated with the authentication session.">;
  readonly "banAction": MessageCall<"Recorded account action: ban or unban.">;
  readonly "internalReason": MessageCall<"Required staff-only reason; never copied to the user notice.">;
  readonly "externalReason": MessageCall<"Exact reason shown to the user; NULL when no reason or notice was supplied.">;
  readonly "optionalActor": MessageCall<"Optional opaque administrator ID retained without a foreign key.">;
  readonly "noticeQueuedAt": MessageCall<"Time the notice was queued; NULL means no queued notice is recorded.">;
  readonly "cancelledSubscriptions": MessageCall<"Number of owned-team subscriptions cancelled by a ban; may be NULL on unban.">;
  readonly "blockKind": MessageCall<"Registration match kind: email, domain or domain-suffix.">;
  readonly "blockValue": MessageCall<"Normalized email or bare domain used by the indexed matcher.">;
  readonly "blockPattern": MessageCall<"Original staff-entered pattern retained for display.">;
  readonly "blockReason": MessageCall<"Optional internal reason for the registration block.">;
  readonly "teamId": MessageCall<"Team tenant associated with this record.">;
  readonly "teamName": MessageCall<"Display name of the workspace.">;
  readonly "teamSlug": MessageCall<"Unique URL slug used to address the workspace.">;
  readonly "personalOwner": MessageCall<"User owning a personal workspace; NULL denotes a shared tenant.">;
  readonly "teamDescription": MessageCall<"Optional workspace description.">;
  readonly "teamAvatar": MessageCall<"Optional workspace avatar URL.">;
  readonly "teamSettings": MessageCall<"Optional serialized workspace settings text.">;
  readonly "billingEmail": MessageCall<"Stripe customer email override; NULL falls back to the acting user's email.">;
  readonly "subscriptionPlan": MessageCall<"Mirrored plan identifier; NULL is resolved to the free plan.">;
  readonly "planExpires": MessageCall<"Current Stripe subscription period end; NULL when no period is known.">;
  readonly "stripeCustomer": MessageCall<"Unique Stripe customer identifier; NULL before customer creation.">;
  readonly "stripeSubscription": MessageCall<"Stripe subscription ID and atomic checkout slot; NULL leaves the slot free.">;
  readonly "subscriptionStatus": MessageCall<"Mirrored Stripe subscription status; NULL means no known subscription status.">;
  readonly "subscriptionInterval": MessageCall<"Mirrored subscription interval: month or year; NULL when absent.">;
  readonly "subscriptionAddons": MessageCall<"JSON map of add-on IDs to quantities; NULL means no mirrored add-ons.">;
  readonly "cancelAtPeriodEnd": MessageCall<"Stripe cancellation-at-period-end mirror: 1 scheduled, 0 otherwise.">;
  readonly "teamTrial": MessageCall<"First time this team entered trialing; NULL means no recorded trial.">;
  readonly "roleId": MessageCall<"System role name or custom team_role ID, selected by isSystemRole.">;
  readonly "systemRole": MessageCall<"1 selects a built-in role; 0 selects a custom team role.">;
  readonly "invitedBy": MessageCall<"User account that issued the invitation.">;
  readonly "invitedAt": MessageCall<"Invitation time; NULL when no invitation time is recorded.">;
  readonly "joinedAt": MessageCall<"Membership join time; NULL before a recorded join.">;
  readonly "membershipExpires": MessageCall<"Optional membership expiry; NULL means no scheduled expiry.">;
  readonly "membershipActive": MessageCall<"Stored membership activation flag; expiry is checked separately.">;
  readonly "roleName": MessageCall<"Custom role name unique within its team.">;
  readonly "roleDescription": MessageCall<"Optional description of a custom role.">;
  readonly "permissions": MessageCall<"JSON array of granted team permission identifiers.">;
  readonly "roleMetadata": MessageCall<"Optional serialized custom-role metadata.">;
  readonly "roleEditable": MessageCall<"1 permits editing the role; 0 protects it.">;
  readonly "invitationEmail": MessageCall<"Normalized recipient email; only one pending invitation per team and email.">;
  readonly "invitationToken": MessageCall<"Unique secret used by the invitation acceptance link.">;
  readonly "invitationExpires": MessageCall<"Invitation validity deadline.">;
  readonly "acceptedAt": MessageCall<"Invitation acceptance time; NULL means not yet accepted.">;
  readonly "acceptedBy": MessageCall<"Account that accepted the invitation; NULL before acceptance.">;
  readonly "setupIntent": MessageCall<"Immutable Stripe SetupIntent used to reserve a trial.">;
  readonly "trialPlan": MessageCall<"Immutable plan ID of the reserved trial request.">;
  readonly "trialInterval": MessageCall<"Immutable month or year interval of the reserved trial.">;
  readonly "trialCustomer": MessageCall<"Immutable Stripe customer ID of the reserved trial.">;
  readonly "paymentMethod": MessageCall<"Immutable Stripe payment method used for trial creation.">;
  readonly "trialPrice": MessageCall<"Immutable Stripe price ID used for trial creation.">;
  readonly "trialDays": MessageCall<"Requested trial duration in whole days.">;
  readonly "confirmedTrialSubscription": MessageCall<"Confirmed Stripe trial subscription; NULL until confirmed.">;
  readonly "orphanSubscription": MessageCall<"Race-loser Stripe subscription awaiting cancellation recovery; optional.">;
  readonly "trialError": MessageCall<"Last trial creation or recovery error marker; optional.">;
  readonly "lastRecovery": MessageCall<"Most recent recovery attempt, used to throttle retries; optional.">;
  readonly "apiAudience": MessageCall<"Workspace audience; NULL means account-wide. A workspace key cannot act on another workspace.">;
  readonly "apiName": MessageCall<"User-assigned label identifying the API key.">;
  readonly "keyHash": MessageCall<"SHA-256 hash of the secret; the secret itself is never persisted.">;
  readonly "keyPrefix": MessageCall<"Display-only API key prefix.">;
  readonly "last4": MessageCall<"Display-only last characters of the API key.">;
  readonly "scopes": MessageCall<"JSON snapshot of granted scopes; live owner permissions still apply.">;
  readonly "apiExpires": MessageCall<"Key expiry; NULL means no explicit expiry.">;
  readonly "apiRevoked": MessageCall<"Revocation time; NULL means not revoked.">;
  readonly "apiLastUsed": MessageCall<"Throttled usage hint, not a complete API request audit; optional.">;
  readonly "apiAuditKey": MessageCall<"Original key ID retained without a foreign key after credential deletion.">;
  readonly "apiAuditKeyCreated": MessageCall<"Original key creation time retained in the event snapshot.">;
  readonly "apiAuditActorKind": MessageCall<"Actor kind: user, API key, administrator or system.">;
  readonly "apiAuditActor": MessageCall<"Opaque actor ID retained without a foreign key; NULL for an anonymous system actor.">;
  readonly "apiAuditEvent": MessageCall<"Credential transition: created, scopes-updated, revoked or expired.">;
  readonly "apiAuditBeforeScopes": MessageCall<"JSON grant snapshot before the change; NULL when the key is created.">;
  readonly "apiAuditAfterScopes": MessageCall<"JSON grant snapshot after the change; NULL when the key is revoked or expires.">;
  readonly "apiAuditReason": MessageCall<"Optional retained reason; required for a platform administrator revoking a customer key.">;
  readonly "oauthClient": MessageCall<"Distinct unique OAuth client ID, never inferred from a similar registration.">;
  readonly "oauthOwnerUser": MessageCall<"Optional owning user of a portal-managed OAuth app.">;
  readonly "oauthOwnerTeam": MessageCall<"Optional owning team of a portal-managed OAuth app.">;
  readonly "oauthName": MessageCall<"OAuth application display name.">;
  readonly "oauthLogo": MessageCall<"Optional client logo URI.">;
  readonly "redirectUris": MessageCall<"JSON array of registered redirect URIs.">;
  readonly "oauthAuthMethod": MessageCall<"Registered token endpoint client authentication method.">;
  readonly "oauthSecret": MessageCall<"Optional client-secret hash mirror; provider KV owns authentication.">;
  readonly "registrationSource": MessageCall<"Client registration origin: cimd, dcr or portal.">;
  readonly "oauthVerified": MessageCall<"Staff verification time for this exact client ID; optional.">;
  readonly "oauthRenewed": MessageCall<"Most recent registration renewal time; optional.">;
  readonly "fileName": MessageCall<"Original uploaded media filename.">;
  readonly "mimeType": MessageCall<"Declared media MIME type.">;
  readonly "sizeBytes": MessageCall<"Uploaded media size in bytes.">;
  readonly "bucketKey": MessageCall<"R2 object key containing the media bytes.">;
  readonly "width": MessageCall<"Optional image width in pixels.">;
  readonly "height": MessageCall<"Optional image height in pixels.">;
  readonly "mediaAlt": MessageCall<"Optional accessible alternative text for the media.">;
  readonly "uploadedBy": MessageCall<"User that uploaded the media.">;
  readonly "entryTitle": MessageCall<"Stored CMS content title.">;
  readonly "entryContent": MessageCall<"Required JSON rich-text document, including an empty document when no text is present.">;
  readonly "entryFields": MessageCall<"JSON object of collection-specific content fields.">;
  readonly "entrySlug": MessageCall<"Content URL slug within its collection and locale.">;
  readonly "seoDescription": MessageCall<"Optional search-engine description.">;
  readonly "entryStatus": MessageCall<"CMS publication state, such as draft, published or archived.">;
  readonly "publishedAt": MessageCall<"Recorded publication time; NULL for content not yet published.">;
  readonly "featuredImage": MessageCall<"Optional featured media reference.">;
  readonly "contentCreator": MessageCall<"User that created the content.">;
  readonly "collection": MessageCall<"CMS collection identifier declared by the content configuration.">;
  readonly "contentLocale": MessageCall<"Locale of this independently stored content or tag.">;
  readonly "sourceContentHashes": MessageCall<"JSON hashes tracking translation source changes; NULL on source and legacy rows means no stale-translation signal.">;
  readonly "entryId": MessageCall<"Referenced CMS entry.">;
  readonly "entryVersion": MessageCall<"Monotonic version number within one entry.">;
  readonly "mediaId": MessageCall<"Referenced CMS media asset.">;
  readonly "mediaPosition": MessageCall<"Ordering position of a media asset within an entry.">;
  readonly "caption": MessageCall<"Optional media caption for this entry association.">;
  readonly "tagName": MessageCall<"Tag display name, unique within its locale.">;
  readonly "tagSlug": MessageCall<"Tag URL slug, unique within its locale.">;
  readonly "tagDescription": MessageCall<"Optional tag description.">;
  readonly "tagColor": MessageCall<"Optional tag display color.">;
  readonly "tagId": MessageCall<"Referenced CMS tag.">;
  readonly "navigationKey": MessageCall<"Declared navigation tree identifier.">;
  readonly "navigationParent": MessageCall<"Parent item in the same tree; NULL means root. Enforced in application code.">;
  readonly "nodeType": MessageCall<"Navigation node kind declared by the CMS navigation model.">;
  readonly "navigationTitle": MessageCall<"Default display title for the navigation item.">;
  readonly "titleTranslations": MessageCall<"Optional JSON map of localized navigation titles.">;
  readonly "navigationIcon": MessageCall<"Optional icon identifier selected for navigation.">;
  readonly "iconBody": MessageCall<"Optional sanitized SVG body for the selected icon.">;
  readonly "iconColor": MessageCall<"Optional color override for the navigation icon.">;
  readonly "navigationEntry": MessageCall<"Optional content entry targeted by this navigation item.">;
  readonly "slugSegment": MessageCall<"Path segment contributed by this node.">;
  readonly "resolvedPath": MessageCall<"Persisted full path resolved from the navigation tree.">;
  readonly "sortOrder": MessageCall<"Sibling ordering value within the navigation tree.">;
  readonly "fromPath": MessageCall<"Previous navigation path to redirect from.">;
  readonly "toPath": MessageCall<"Current destination path of the redirect.">;
  readonly "redirectStatus": MessageCall<"HTTP redirect status code.">;
  readonly "jobType": MessageCall<"Declared scheduler handler type.">;
  readonly "dedupeKey": MessageCall<"Business deduplication key unique within the job type.">;
  readonly "jobPayload": MessageCall<"JSON payload interpreted by the selected scheduler handler.">;
  readonly "runAt": MessageCall<"Earliest time the pending D1 job should be dispatched to Queue.">;
  readonly "featureKey": MessageCall<"Declared runtime feature key.">;
  readonly "overrideValue": MessageCall<"Explicit boolean override; NULL means inherit the deployment default, not off.">;
  readonly "featureRevision": MessageCall<"Monotonic revision used to reject stale feature edits.">;
  readonly "featureUpdated": MessageCall<"ISO timestamp of the latest override change.">;
  readonly "featureActor": MessageCall<"Opaque administrator ID responsible for the change.">;
  readonly "previousOverride": MessageCall<"Previous override value; NULL meant inherited deployment default.">;
  readonly "featureReason": MessageCall<"Required operator reason recorded with the change.">;
  readonly "featureChanged": MessageCall<"ISO timestamp of this audit change.">;
  readonly "scopeKey": MessageCall<"Canonical serialized account target used to partition ledger records.">;
  readonly "workspaceId": MessageCall<"Workspace owning this billing account; logically references team.id.">;
  readonly "resourceKind": MessageCall<"Resource account kind; NULL for the workspace account.">;
  readonly "resourceId": MessageCall<"Resource account identifier; NULL for the workspace account.">;
  readonly "receiptId": MessageCall<"Stable idempotent ledger receipt identifier.">;
  readonly "requestKey": MessageCall<"Idempotency key scoped to this billing account.">;
  readonly "receiptCommand": MessageCall<"Canonical JSON command used to detect idempotency conflicts.">;
  readonly "receiptResult": MessageCall<"Durable JSON command result replayed for the same request.">;
  readonly "receiptGuard": MessageCall<"Commit guard for an atomic ledger command.">;
  readonly "sourceRecordId": MessageCall<"Unique durable grant-source record identifier.">;
  readonly "sourceKey": MessageCall<"Canonical business-source identity used to deduplicate grants.">;
  readonly "sourceKind": MessageCall<"Business-source kind supplied by the grant caller.">;
  readonly "sourceId": MessageCall<"Business-source identifier supplied by the grant caller.">;
  readonly "sourceParameters": MessageCall<"Canonical JSON grant parameters fixed on first source admission.">;
  readonly "grantId": MessageCall<"Stable ledger grant identifier.">;
  readonly "effectId": MessageCall<"Effect identifier within the pinned package revision.">;
  readonly "packageId": MessageCall<"Pinned catalog package identifier.">;
  readonly "packageRevision": MessageCall<"Pinned catalog package revision.">;
  readonly "grantKind": MessageCall<"Grant dimension kind: feature, capacity, period_quota or credit.">;
  readonly "definitionId": MessageCall<"Wallet or entitlement definition ID for this balance dimension.">;
  readonly "definitionRevision": MessageCall<"Pinned revision of the wallet or entitlement definition.">;
  readonly "billingUnit": MessageCall<"Integer accounting unit declared by the definition, not a display currency conversion.">;
  readonly "grantAmount": MessageCall<"Granted amount in the definition's integer units.">;
  readonly "grantMode": MessageCall<"Grant composition mode: base or add.">;
  readonly "startsAt": MessageCall<"Inclusive validity start of the grant or bucket.">;
  readonly "grantExpires": MessageCall<"Exclusive validity end; NULL means no expiry.">;
  readonly "grantRevokedAt": MessageCall<"Grant revocation time; NULL means not revoked.">;
  readonly "optimisticVersion": MessageCall<"Monotonic version used for concurrent write checks.">;
  readonly "periodStart": MessageCall<"Inclusive period boundary; NULL for a non-period balance.">;
  readonly "periodEnd": MessageCall<"Exclusive period boundary; NULL for a non-period balance.">;
  readonly "balanceId": MessageCall<"Stable identity of an account balance dimension and period.">;
  readonly "bucketId": MessageCall<"Stable bucket identifier for one grant's balance contribution.">;
  readonly "available": MessageCall<"Stored spendable quantity before effective validity and quota selection.">;
  readonly "held": MessageCall<"Quantity reserved by open operations awaiting settlement or release.">;
  readonly "consumed": MessageCall<"Quantity already consumed by settled operations.">;
  readonly "expired": MessageCall<"Quantity removed from availability by expiry.">;
  readonly "reversed": MessageCall<"Quantity reversed out of the bucket.">;
  readonly "bucketRevoked": MessageCall<"Whether the grant bucket has been revoked.">;
  readonly "operationId": MessageCall<"Stable reservation, settlement or release operation identifier.">;
  readonly "businessOperation": MessageCall<"Caller-provided operation name explaining the metered business action.">;
  readonly "actorKind": MessageCall<"Kind of trusted actor responsible for the billing command.">;
  readonly "billingActor": MessageCall<"Trusted actor identifier recorded for billing audit.">;
  readonly "correlationId": MessageCall<"Caller correlation identifier connecting related billing actions.">;
  readonly "meterId": MessageCall<"Pinned meter definition used to price usage.">;
  readonly "meterRevision": MessageCall<"Pinned revision of the usage meter.">;
  readonly "upperBound": MessageCall<"Maximum usage reserved in meter units.">;
  readonly "actualUsage": MessageCall<"Settled actual usage; NULL before settlement.">;
  readonly "charges": MessageCall<"JSON balance charges calculated for the reserved upper bound.">;
  readonly "settledCharges": MessageCall<"JSON balance charges fixed by final settlement.">;
  readonly "operationState": MessageCall<"Operation state: reserved, started, reconciliation_required, committed or released.">;
  readonly "operationEvidence": MessageCall<"Optional stored evidence associated with the operation.">;
  readonly "allocationId": MessageCall<"Unique identity of an operation's allocation to a bucket.">;
  readonly "allocationAmount": MessageCall<"Quantity reserved from this bucket for the operation.">;
  readonly "allocationConsumed": MessageCall<"Quantity of this allocation consumed at settlement.">;
  readonly "eventSequence": MessageCall<"Database-assigned ledger event ordering sequence.">;
  readonly "eventId": MessageCall<"Stable ledger event identifier.">;
  readonly "eventSchemaVersion": MessageCall<"Version of the stored billing event payload schema.">;
  readonly "eventType": MessageCall<"Ledger event type describing the committed business transition.">;
  readonly "eventOperation": MessageCall<"Related operation identifier; NULL for events without an operation.">;
  readonly "eventGrant": MessageCall<"Related grant identifier; NULL when the event does not concern a grant.">;
  readonly "billingReason": MessageCall<"Recorded business reason for the billing action.">;
  readonly "eventSourceKey": MessageCall<"Optional source identity of the event's grant.">;
  readonly "eventSourceId": MessageCall<"Optional business-source ID attached to the event.">;
  readonly "eventPackage": MessageCall<"Optional pinned package ID attached to the event.">;
  readonly "eventPackageRevision": MessageCall<"Optional pinned package revision attached to the event.">;
  readonly "eventMeter": MessageCall<"Optional meter ID attached to the event.">;
  readonly "eventMeterRevision": MessageCall<"Optional meter revision attached to the event.">;
  readonly "eventFulfillment": MessageCall<"Optional fulfillment record that caused this event.">;
  readonly "eventChange": MessageCall<"JSON description of the ledger changes committed by this event.">;
  readonly "occurredAt": MessageCall<"Business event occurrence time, distinct from persistence time.">;
  readonly "ledgerEntryId": MessageCall<"Stable identifier of one bucket delta entry.">;
  readonly "availableDelta": MessageCall<"Signed change to the bucket's available quantity.">;
  readonly "heldDelta": MessageCall<"Signed change to the bucket's held quantity.">;
  readonly "consumedDelta": MessageCall<"Signed change to the bucket's consumed quantity.">;
  readonly "expiredDelta": MessageCall<"Signed change to the bucket's expired quantity.">;
  readonly "reversedDelta": MessageCall<"Signed change to the bucket's reversed quantity.">;
  readonly "purchaseRequest": MessageCall<"Canonical JSON purchase input retained for idempotency comparison.">;
  readonly "productId": MessageCall<"Pinned catalog product identifier.">;
  readonly "productRevision": MessageCall<"Pinned revision of the purchased product.">;
  readonly "bindingSnapshot": MessageCall<"JSON payment binding fixed at purchase time.">;
  readonly "purchaseQuantity": MessageCall<"Number of product units purchased.">;
  readonly "provider": MessageCall<"Payment provider identifier.">;
  readonly "providerAccount": MessageCall<"Payment provider account owning the external objects.">;
  readonly "providerMode": MessageCall<"Provider environment mode, separating test and live objects.">;
  readonly "purchaseStatus": MessageCall<"Purchase lifecycle state recorded by commerce processing.">;
  readonly "checkoutSession": MessageCall<"External checkout session ID; NULL before creation.">;
  readonly "checkoutUrl": MessageCall<"External checkout URL; NULL when unavailable.">;
  readonly "purchaseCustomer": MessageCall<"External payment customer ID; NULL until associated.">;
  readonly "purchaseSubscription": MessageCall<"External subscription ID; NULL for non-subscription or unlinked purchases.">;
  readonly "subscriptionItem": MessageCall<"External subscription item ID; NULL until associated.">;
  readonly "purchaseCancelAt": MessageCall<"Known external subscription cancellation time; optional.">;
  readonly "purchaseId": MessageCall<"Purchase associated with this payment fact.">;
  readonly "providerEvent": MessageCall<"External provider event ID used for deduplication.">;
  readonly "providerObject": MessageCall<"External payment or invoice object ID.">;
  readonly "coverageKey": MessageCall<"Stable payment coverage identity used to avoid duplicate fulfillment.">;
  readonly "paymentStatus": MessageCall<"Normalized payment fact status, independent of fulfillment completion.">;
  readonly "coverageStart": MessageCall<"Inclusive paid coverage start; NULL when not applicable.">;
  readonly "coverageEnd": MessageCall<"Exclusive paid coverage end; NULL when not applicable.">;
  readonly "paymentAnchor": MessageCall<"Billing calendar anchor used for recurring effects.">;
  readonly "paymentFact": MessageCall<"Immutable normalized provider payment fact stored as JSON.">;
  readonly "paymentProcessed": MessageCall<"Processing completion time; NULL while pending.">;
  readonly "paymentNextAttempt": MessageCall<"Next payment-fact processing attempt; NULL when none is scheduled.">;
  readonly "effectKey": MessageCall<"Unique identity of one planned fulfillment effect.">;
  readonly "fulfillmentSource": MessageCall<"Source purchase or manual grant identifier.">;
  readonly "fulfillmentSourceKind": MessageCall<"Kind of fulfillment source, such as purchase or manual grant.">;
  readonly "effectSnapshot": MessageCall<"Pinned grant-effect JSON used by fulfillment retries.">;
  readonly "fulfillmentDue": MessageCall<"Scheduled time this effect becomes due.">;
  readonly "fulfillmentStatus": MessageCall<"Raw fulfillment state; inspect with its code instead of assuming payment delivery.">;
  readonly "fulfilledGrant": MessageCall<"Resulting ledger grant ID; NULL before a successful grant.">;
  readonly "fulfillmentCode": MessageCall<"Stored failure or refusal code; NULL when no code was recorded.">;
  readonly "fulfillmentNextAttempt": MessageCall<"Next scheduled fulfillment retry; NULL when not scheduled.">;
  readonly "fulfillmentId": MessageCall<"Parent fulfillment record of this attempt.">;
  readonly "attemptStarted": MessageCall<"Start time of this fulfillment attempt.">;
  readonly "attemptEnded": MessageCall<"End time of this attempt; NULL while unfinished.">;
  readonly "attemptOutcome": MessageCall<"Recorded outcome of the fulfillment attempt.">;
  readonly "commerceParameters": MessageCall<"Canonical JSON manual-grant command retained to detect request conflicts.">;
  readonly "mailboxKey": MessageCall<"Logical mailbox partition; current support mailbox is code-defined.">;
  readonly "replyToken": MessageCall<"Unique opaque token used in support reply routing addresses.">;
  readonly "externalAddress": MessageCall<"Conversation's external contact address; NULL until identified.">;
  readonly "emailSubject": MessageCall<"Message or conversation subject; NULL when absent or content is purged.">;
  readonly "emailLastActivity": MessageCall<"Latest message activity time used to order the conversation inbox.">;
  readonly "emailDirection": MessageCall<"Transport direction: inbound or outbound.">;
  readonly "emailPurpose": MessageCall<"Support conversation or transactional message purpose.">;
  readonly "emailActivityType": MessageCall<"Transactional or support activity category; NULL for uncategorized inbound mail.">;
  readonly "conversationId": MessageCall<"Support conversation owning the message; NULL for standalone transactional mail.">;
  readonly "ingestToken": MessageCall<"Unique token naming one inbound raw-content upload; NULL for outbound mail.">;
  readonly "ingestDedupeKey": MessageCall<"Hash of mailbox, normalized envelope and raw fingerprint for inbound deduplication.">;
  readonly "rawFingerprint": MessageCall<"Fingerprint of inbound raw bytes; NULL for outbound messages.">;
  readonly "envelopeFrom": MessageCall<"SMTP envelope sender; untrusted and nullable, cleared on content purge.">;
  readonly "envelopeTo": MessageCall<"SMTP envelope recipient accepted by the support inbox; optional.">;
  readonly "headerFrom": MessageCall<"Parsed From address; not proof of account ownership.">;
  readonly "replyAddress": MessageCall<"Safely selected inbound reply address; NULL if absent or ambiguous.">;
  readonly "recipientAddress": MessageCall<"Resolved outbound recipient snapshot; NULL for inbound or purged content.">;
  readonly "maskedRecipient": MessageCall<"Masked recipient retained for outbound activity display; optional.">;
  readonly "matchedUserId": MessageCall<"Uniquely matched verified account; matching grants no account authorization.">;
  readonly "emailSourceKind": MessageCall<"Caller-defined source kind; NULL for inbound mail without an outbound command.">;
  readonly "emailSourceId": MessageCall<"Caller-defined source ID paired with sourceKind; optional on inbound mail.">;
  readonly "emailRequestKey": MessageCall<"Idempotency key unique within source kind and source ID.">;
  readonly "rfcMessageId": MessageCall<"RFC Message-ID used for threading or provider submission; may be absent.">;
  readonly "inReplyTo": MessageCall<"Optional RFC In-Reply-To message identifier.">;
  readonly "emailReferences": MessageCall<"Ordered JSON array of RFC message IDs used for conversation threading.">;
  readonly "emailRawKey": MessageCall<"Private R2 key of original inbound RFC email bytes; NULL after purge.">;
  readonly "emailPreparedKey": MessageCall<"Private R2 key of immutable prepared outbound content; NULL after retirement.">;
  readonly "emailBodyKey": MessageCall<"Private R2 key of parsed plain-text body; NULL before parsing or after purge.">;
  readonly "emailBodyState": MessageCall<"Content lifecycle: pending, ready, parse-failed, purging or expired.">;
  readonly "emailBodyGeneration": MessageCall<"Committed parse generation; only matching attachment generations are visible.">;
  readonly "parseLeaseUntil": MessageCall<"Parse ownership lease deadline; NULL means no active lease.">;
  readonly "parseAttempts": MessageCall<"Number of claimed parse attempts, including failed attempts.">;
  readonly "parseFailureCode": MessageCall<"Latest parse failure code; NULL if no parse failure is recorded.">;
  readonly "emailSubmission": MessageCall<"Transport submission: pending, sending, accepted, not-accepted, unknown or simulated. Acceptance is not delivery.">;
  readonly "emailDelivery": MessageCall<"Observed delivery projection: unobserved, deferred, delivered, bounced, failed, rejected or conflicting.">;
  readonly "emailProviderMessageId": MessageCall<"Exact provider-assigned message ID; NULL before a confirmed provider response.">;
  readonly "emailFailureCode": MessageCall<"Latest submission failure code; NULL when none was recorded.">;
  readonly "sendGeneration": MessageCall<"Monotonic claimed transport attempt number, also used as a retry bound.">;
  readonly "activeAttemptToken": MessageCall<"Claim token fencing the current send attempt; NULL before claiming.">;
  readonly "emailWorkKind": MessageCall<"Durable pending work: parse or send; NULL when no work is scheduled.">;
  readonly "emailNextWorkAt": MessageCall<"Earliest time a pending worker may run; NULL without pending work.">;
  readonly "emailDispatchAfter": MessageCall<"Earliest next Queue wakeup time; NULL when not paced.">;
  readonly "emailDispatchCount": MessageCall<"Number of recorded Queue wakeups, not provider send attempts.">;
  readonly "emailReceivedAt": MessageCall<"Trusted inbound receipt time; NULL for outbound messages.">;
  readonly "emailAcceptedAt": MessageCall<"Time the application durably admitted the command; not provider delivery time.">;
  readonly "emailContentExpiresAt": MessageCall<"Content retention deadline; transactional validity may shorten it.">;
  readonly "emailPurgingAt": MessageCall<"Time content was frozen for deletion; NULL before purge starts.">;
  readonly "emailComplainedAt": MessageCall<"Earliest observed provider complaint time; NULL if none was observed.">;
  readonly "emailPurgeKeys": MessageCall<"Durable JSON R2 deletion manifest surviving partial cleanup failures.">;
  readonly "emailRequestedAt": MessageCall<"Original caller-supplied ISO command time retained for request-window checks.">;
  readonly "emailCommandKind": MessageCall<"Accepted command kind: contact, reply or transactional.">;
  readonly "emailRequestMessage": MessageCall<"Live message link; set NULL when the message metadata is deleted.">;
  readonly "originalMessageId": MessageCall<"Original message ID preserved in the idempotency tombstone after deletion.">;
  readonly "originalConversationId": MessageCall<"Original conversation ID retained after message retirement; optional.">;
  readonly "emailRetiredAt": MessageCall<"Content retirement time; NULL while request content is retained.">;
  readonly "emailMessageId": MessageCall<"Email message that owns this child record.">;
  readonly "attachmentGeneration": MessageCall<"Parse generation owning the attachment; must match the message's committed generation.">;
  readonly "partOrdinal": MessageCall<"MIME part ordinal unique within a message and parse generation.">;
  readonly "attachmentFilename": MessageCall<"Untrusted attachment filename; NULL if omitted by the sender.">;
  readonly "attachmentContentType": MessageCall<"Parsed attachment MIME type.">;
  readonly "attachmentBytes": MessageCall<"Stored attachment size in bytes.">;
  readonly "attachmentDisposition": MessageCall<"MIME disposition: attachment or inline.">;
  readonly "attachmentContentId": MessageCall<"Optional MIME Content-ID for an inline part.">;
  readonly "attachmentBucketKey": MessageCall<"Private R2 object key containing attachment bytes.">;
  readonly "emailAttemptNo": MessageCall<"Send attempt number unique within a message.">;
  readonly "emailClaimToken": MessageCall<"Unique send ownership token fencing late or duplicate completions.">;
  readonly "emailAttemptStarted": MessageCall<"Time the transport attempt was claimed.">;
  readonly "emailAttemptFinished": MessageCall<"Transport completion time; NULL while unfinished or unresolved.">;
  readonly "emailAttemptOutcome": MessageCall<"Attempt outcome: sending, accepted, not-accepted or unknown.">;
  readonly "emailAttemptError": MessageCall<"Transport error code or local simulation marker; optional.">;
  readonly "emailRetryAfter": MessageCall<"Scheduled retry deadline after a safely rejected send; NULL when no retry is scheduled.">;
  readonly "emailEventAccount": MessageCall<"Trusted Cloudflare account ID partitioning provider event identity.">;
  readonly "emailEventId": MessageCall<"Provider event ID unique within its account.">;
  readonly "emailEventRecipient": MessageCall<"Normalized exact recipient used with the provider message ID for projection.">;
  readonly "emailEventType": MessageCall<"Observed event: delivered, deferred, bounced, failed, rejected or complained.">;
  readonly "emailProviderTimestamp": MessageCall<"Provider-reported event occurrence time, independent of arrival order.">;
  readonly "emailEventTerminal": MessageCall<"Whether the provider event is terminal; complaints are tracked separately from delivery projection.">;
  readonly "emailEventReason": MessageCall<"Optional normalized provider failure or rejection reason code.">;
  readonly "emailEventAttempt": MessageCall<"Matched send attempt; NULL for events arriving before reconciliation or after deletion.">;
  readonly "emailEventObserved": MessageCall<"Time the application first persisted this event.">;
  readonly "feedbackSubmissionKey": MessageCall<"Client UUID deduplicating one immutable feedback submission.">;
  readonly "feedbackMessage": MessageCall<"Original plain-text feedback, immutable after submission.">;
  readonly "feedbackEmail": MessageCall<"Optional unverified contact email, independent of login account identity.">;
  readonly "feedbackUser": MessageCall<"Trusted account at submission; NULL for anonymous or deleted accounts.">;
  readonly "feedbackSourcePath": MessageCall<"Optional untrusted internal pathname hint without query or fragment.">;
  readonly "feedbackSource": MessageCall<"Submission adapter: web_form or public_api; fixed on first acceptance.">;
  readonly "feedbackLocale": MessageCall<"Supported locale recorded at submission for language context.">;
  readonly "feedbackState": MessageCall<"Administrative triage state: new or handled; contact does not change it.">;
  readonly "feedbackRevision": MessageCall<"Optimistic revision checked when changing handling state.">;
  readonly "feedbackHandledAt": MessageCall<"Most recent handled transition time; NULL when reset to new.">;
  readonly "feedbackHandledBy": MessageCall<"Opaque administrator ID retained without a foreign key; NULL when new.">;
  readonly "feedbackContactRequest": MessageCall<"UUID identifying one cross-channel contact request for safe lookup and retry.">;
  readonly "feedbackId": MessageCall<"Original feedback submission being contacted.">;
  readonly "feedbackContactActor": MessageCall<"Opaque trusted administrator ID that initiated contact; preserved without an FK.">;
  readonly "feedbackContactChannel": MessageCall<"Selected contact channel: email or notification.">;
  readonly "feedbackRecipientEmail": MessageCall<"Original feedback contact email snapshot for the email channel; otherwise NULL.">;
  readonly "feedbackRecipientUser": MessageCall<"Trusted feedback-linked account selected for notification; optional.">;
  readonly "feedbackAcceptanceState": MessageCall<"Channel admission state: unconfirmed, accepted or rejected; not delivery or read status.">;
  readonly "feedbackContactTarget": MessageCall<"Accepted email_message or notification ID selected by channel; NULL before confirmation.">;
  readonly "feedbackContactError": MessageCall<"Latest contact admission error code; NULL when absent.">;
  readonly "notificationNamespace": MessageCall<"Trusted producer namespace scoping the publication's idempotency key.">;
  readonly "notificationRequestKey": MessageCall<"Immutable publication request identity within its source namespace.">;
  readonly "notificationRequestedAt": MessageCall<"Original command time used for request-window and replay validation.">;
  readonly "notificationRecipients": MessageCall<"Original JSON selector: one user, current team members or all users. Receipts freeze the actual audience.">;
  readonly "notificationCategory": MessageCall<"Notification category: system, account or team.">;
  readonly "notificationContent": MessageCall<"Immutable JSON plain-text locale variants, source locale and optional internal target.">;
  readonly "notificationExplicitExpiry": MessageCall<"Caller-specified expiry; NULL means the service chose its default lifetime.">;
  readonly "notificationExpiry": MessageCall<"Exclusive visibility deadline; expired notifications no longer appear in personal inboxes.">;
  readonly "notificationPublishedAt": MessageCall<"Atomic publication completion time; NULL is only an uncommitted batch intermediate.">;
  readonly "notificationRecipientCount": MessageCall<"Recipient count fixed during atomic publication, including zero when no candidates match.">;
  readonly "notificationActor": MessageCall<"Publishing administrator; NULL for system publications or after account deletion.">;
  readonly "notificationFeedback": MessageCall<"Optional logical link to the original feedback; no database foreign key.">;
  readonly "notificationContact": MessageCall<"Optional logical link to the contact request; no database foreign key.">;
  readonly "notificationRetention": MessageCall<"Earliest retention cleanup time, covering visibility and request replay windows.">;
  readonly "notificationId": MessageCall<"Immutable publication referenced by this personal receipt.">;
  readonly "notificationUser": MessageCall<"User owning the receipt, fixed at publication; account deletion cascades.">;
  readonly "notificationReadAt": MessageCall<"First read time; NULL means unread. Repeated reads preserve the first value.">;
  readonly "balanceKind": MessageCall<"Balance dimension kind: credit or period_quota.">;
  readonly "reviewSubjectKind": MessageCall<"Reviewed object type: payment, fulfillment or operation.">;
  readonly "reviewSubjectId": MessageCall<"Original durable object ID selected by subjectKind; a logical link without an FK.">;
  readonly "reviewRequestKey": MessageCall<"Review idempotency key unique per administrator.">;
  readonly "reviewParameters": MessageCall<"Canonical JSON review command fixed on first acceptance.">;
  readonly "reviewDecision": MessageCall<"Recorded staff decision: follow_up, escalated or checked; does not resolve the original exception.">;
  readonly "reviewResult": MessageCall<"Staff-written review result retained as audit text.">;
  readonly "reviewActionKind": MessageCall<"Optional evidence kind: fulfillment_attempt or billing_event.">;
  readonly "reviewActionId": MessageCall<"Optional evidence ID validated against the reviewed object and scope.">;
  readonly "analyticsToken": MessageCall<"SHA-256 digest of the browser capability token; never the raw token.">;
  readonly "analyticsClientId": MessageCall<"Consented GA browser client identifier; cleared on revocation or expiry.">;
  readonly "analyticsSessionId": MessageCall<"Optional original GA session identifier; only fresh Web facts qualify for session association.">;
  readonly "analyticsConsentRevision": MessageCall<"Consent revision captured with attribution; delivery must still match eligible consent.">;
  readonly "analyticsCapturedAt": MessageCall<"Original context capture time; repeated synchronization does not extend it.">;
  readonly "analyticsContextExpires": MessageCall<"Original attribution eligibility deadline; replacement or later consent cannot extend it.">;
  readonly "analyticsRevoked": MessageCall<"Capability revocation time; NULL while not revoked. Revocation clears tag identifiers.">;
  readonly "analyticsPurge": MessageCall<"Deadline after which maintenance may remove the retained context or deduplication receipt.">;
  readonly "analyticsSourceKey": MessageCall<"Stable internal fact identifier used for local deduplication or source association; never sent as a GA user identifier.">;
  readonly "analyticsEventName": MessageCall<"Native event name used together with the source key for local uniqueness.">;
  readonly "analyticsEvent": MessageCall<"Allowlisted GA event JSON; cleared when delivery terminates or diagnostic retention ends.">;
  readonly "analyticsSurface": MessageCall<"Original source surface used to decide eligibility and session association.">;
  readonly "analyticsContext": MessageCall<"Logical reference to the original attribution context, which must still be eligible immediately before sending.">;
  readonly "analyticsOccurred": MessageCall<"Original committed fact occurrence time; retries preserve this time.">;
  readonly "analyticsMapping": MessageCall<"Version of the native event mapping; unsupported persisted mappings are not sent.">;
  readonly "analyticsState": MessageCall<"Local delivery state. Accepted means transport acceptance; unknown preserves a potentially received outcome. Neither proves report visibility.">;
  readonly "analyticsReason": MessageCall<"Stable local reason code without provider error text or credential-bearing request URLs.">;
  readonly "analyticsAttempts": MessageCall<"Number of acquired send claims, bounded by the delivery policy.">;
  readonly "analyticsNext": MessageCall<"Earliest eligible send time; NULL means no further attempt is scheduled.">;
  readonly "analyticsDispatch": MessageCall<"Earliest next Queue wakeup time; NULL when not paced.">;
  readonly "analyticsClaim": MessageCall<"Unique send ownership token fencing duplicate or late completions.">;
  readonly "analyticsClaimUntil": MessageCall<"Send lease deadline. An abandoned lease has an uncertain outcome rather than definite non-delivery.">;
  readonly "analyticsDiagnostic": MessageCall<"Diagnostic visibility and payload retention deadline, independent of the longer deduplication receipt lifetime.">;
  readonly "promotionCampaignId": MessageCall<"Stable campaign identity shared across its published revisions.">;
  readonly "promotionCampaignState": MessageCall<"Campaign lifecycle state controlling new participation; historical commitments retain their fixed terms.">;
  readonly "promotionDraft": MessageCall<"Editable JSON campaign terms, separate from published immutable revisions.">;
  readonly "promotionDraftVersion": MessageCall<"Monotonic draft version used to reject stale campaign edits.">;
  readonly "promotionActiveRevision": MessageCall<"Published revision selected for new participation; NULL before publication.">;
  readonly "promotionRevisionId": MessageCall<"Stable identity of one immutable published campaign revision.">;
  readonly "promotionCampaignRevision": MessageCall<"Published revision number within the campaign, pinned by participation and rewards.">;
  readonly "promotionTerms": MessageCall<"Immutable JSON campaign rules, eligibility, limits and reward terms fixed at publication.">;
  readonly "promotionPublishedAt": MessageCall<"Time this immutable campaign revision was published.">;
  readonly "promotionRuleKey": MessageCall<"Stable rule identity within the campaign; revision changes do not create a new eligibility identity.">;
  readonly "promotionSourceKind": MessageCall<"Trusted promotion source kind identifying why this participation or reward exists.">;
  readonly "promotionSourceId": MessageCall<"Stable business identity of the trusted promotion source, preserved during recovery.">;
  readonly "promotionTargetUser": MessageCall<"User receiving the reward, which may differ from the actor who triggered it.">;
  readonly "promotionWorkspace": MessageCall<"Workspace receiving the reward or owning the recorded participation or payment; logically references team.id.">;
  readonly "promotionActorUser": MessageCall<"Trusted user whose action triggered admission, distinct from the reward beneficiary.">;
  readonly "promotionClaimId": MessageCall<"Stable admitted claim identity retained for reward fulfillment and replay.">;
  readonly "promotionPeriodKey": MessageCall<"Eligibility period identity computed by the rule, including its configured calendar or rolling policy.">;
  readonly "promotionAdmissionKey": MessageCall<"Unique business eligibility key preventing duplicate claims across retries and campaign revisions.">;
  readonly "promotionClaimRequest": MessageCall<"Claim idempotency key unique per triggering user.">;
  readonly "promotionClaimParameters": MessageCall<"Canonical JSON claim command retained to detect conflicting reuse of an idempotency key.">;
  readonly "promotionCodeId": MessageCall<"Stable entitlement redemption code identity; NULL on claims without a code.">;
  readonly "promotionBudgetUnits": MessageCall<"Reward budget units reserved at admission, summed across the claim occurrences or recorded for one reward.">;
  readonly "promotionRewardId": MessageCall<"Stable reward identity used as the original Billing source during fulfillment and reversal.">;
  readonly "promotionRewardQuantity": MessageCall<"Number of pinned package units planned for this reward occurrence.">;
  readonly "promotionStartsAt": MessageCall<"Original inclusive reward validity start; delayed fulfillment does not move this time.">;
  readonly "promotionOccurrence": MessageCall<"Stable occurrence number within the claim, used with claimId to deduplicate a finite reward schedule.">;
  readonly "promotionRewardStatus": MessageCall<"Reward processing state: pending, processing, succeeded, blocked or canceled.">;
  readonly "promotionFulfillmentIds": MessageCall<"JSON array of Billing fulfillment identities associated with this reward.">;
  readonly "promotionRewardError": MessageCall<"Latest reward processing error; NULL when no error is recorded.">;
  readonly "promotionRewardAttempts": MessageCall<"Number of recorded processing attempts for this reward.">;
  readonly "promotionNextAttemptAt": MessageCall<"Earliest scheduled time to attempt processing this reward.">;
  readonly "promotionCanceledAt": MessageCall<"Time this reward was canceled; NULL while no cancellation is recorded.">;
  readonly "promotionReferralCodeId": MessageCall<"Stable identity of the user-owned referral code record.">;
  readonly "promotionReferralCode": MessageCall<"Unique referral attribution code owned by the user; not an entitlement redemption code.">;
  readonly "promotionReferralRevokedAt": MessageCall<"Time this referral code was revoked; NULL while it has not been revoked.">;
  readonly "promotionRegistrationId": MessageCall<"Stable trusted new-account registration fact identity.">;
  readonly "promotionRegistrationMethod": MessageCall<"Account creation method: password, passkey or google; existing-account login does not create this fact.">;
  readonly "promotionRegisteredAt": MessageCall<"Original trusted account registration time, fixed independently of later verification.">;
  readonly "promotionRegistrationVerifiedAt": MessageCall<"First trusted email verification time; NULL before verification.">;
  readonly "promotionPersonalWorkspace": MessageCall<"Personal workspace prepared for the new user; NULL until it is available.">;
  readonly "promotionReferrerUser": MessageCall<"Referring user fixed by trusted registration attribution; NULL without an accepted referral.">;
  readonly "promotionReferrerWorkspace": MessageCall<"Referrer personal workspace fixed at registration; NULL without accepted attribution.">;
  readonly "promotionRegistrationCode": MessageCall<"Accepted referral code snapshot fixed at registration; NULL does not prevent default onboarding eligibility.">;
  readonly "promotionRegistrationOffers": MessageCall<"JSON offer and campaign revision terms frozen at first verification; NULL before capture, and an empty array means no offers were captured.">;
  readonly "promotionRegistrationProcessedAt": MessageCall<"Time registration offer processing completed; NULL while pending recovery.">;
  readonly "promotionLastAttemptAt": MessageCall<"Latest recorded processing or recovery attempt time; optional where the schema allows NULL.">;
  readonly "promotionEnrollmentId": MessageCall<"Stable participation identity binding a user and rule to fixed campaign terms.">;
  readonly "promotionEnrollmentStartsAt": MessageCall<"Original participation anchor retained for claim recovery and payment eligibility.">;
  readonly "promotionPaymentsUntil": MessageCall<"Exclusive payment eligibility deadline fixed by the enrolled terms; NULL for participation without a payment window.">;
  readonly "promotionEnrollmentClaim": MessageCall<"Linked admitted claim; NULL before admission or when payment participation produces claims per payment.">;
  readonly "promotionEnrollmentRejection": MessageCall<"Recorded participation rejection code; NULL when no rejection is recorded.">;
  readonly "promotionBatchId": MessageCall<"Stable entitlement redemption code batch identity.">;
  readonly "promotionBatchLabel": MessageCall<"Operator-provided label identifying this redemption code batch.">;
  readonly "promotionIssuanceActor": MessageCall<"Trusted user ID that issued the batch; NULL for legacy batches without a recorded command identity.">;
  readonly "promotionIssuanceRequest": MessageCall<"Original case-sensitive issuance request key, unique together with the issuing user; NULL for legacy batches.">;
  readonly "promotionBatchCount": MessageCall<"Number of entitlement redemption codes generated in this batch.">;
  readonly "promotionMaximumClaims": MessageCall<"Maximum admitted claims allowed for this redemption code or batch.">;
  readonly "promotionMaximumUserClaims": MessageCall<"Maximum admitted claims allowed per user for this entitlement redemption code.">;
  readonly "promotionDisabledAt": MessageCall<"Time this redemption code or batch was disabled for new claims; NULL while not disabled.">;
  readonly "promotionRedemptionCode": MessageCall<"Unique entitlement redemption code resolved server-side before atomic claim admission.">;
  readonly "promotionCodeStartsAt": MessageCall<"Inclusive beginning of the entitlement redemption code validity window.">;
  readonly "promotionCodeEndsAt": MessageCall<"Exclusive end of the entitlement redemption code validity window.">;
  readonly "promotionDiscountOperationId": MessageCall<"Stable local identity of the durable Coupon or Promotion Code resource operation.">;
  readonly "promotionDiscountRequest": MessageCall<"Discount preparation idempotency key unique within the provider account and mode.">;
  readonly "promotionDiscountRevision": MessageCall<"Caller-fixed campaign or rule revision identity attached to this discount resource.">;
  readonly "promotionDiscountKind": MessageCall<"Stripe resource kind: coupon for the recipe or promotion_code for a restricted input code.">;
  readonly "promotionDiscountSpecification": MessageCall<"Immutable JSON creation or import command with exact terms and fixed provider references.">;
  readonly "promotionProviderIdempotencyKey": MessageCall<"Persisted provider write idempotency identity reused during recovery; it is never rotated for an uncertain outcome.">;
  readonly "promotionDiscountProviderObject": MessageCall<"Verified external Coupon or Promotion Code identity; NULL until linked.">;
  readonly "promotionCouponResource": MessageCall<"Local Coupon resource operation referenced by a Promotion Code; NULL for a Coupon resource.">;
  readonly "promotionDiscountDesiredState": MessageCall<"Operator-requested availability: enabled or disabled, independent of the observed provider status.">;
  readonly "promotionDiscountStatus": MessageCall<"Resource state: prepared, writing, unknown, ready, disabled or needs_attention; unknown does not prove provider failure.">;
  readonly "promotionProviderSnapshot": MessageCall<"Latest verified JSON provider identity, scope and exact terms; NULL before verification.">;
  readonly "promotionDiscountError": MessageCall<"Stable discount resource failure code; NULL when no failure is recorded.">;
  readonly "promotionLeaseToken": MessageCall<"Ownership token fencing concurrent or late discount resource writes; NULL without a claimed lease.">;
  readonly "promotionLeaseUntil": MessageCall<"Discount resource ownership lease deadline; NULL without a lease.">;
  readonly "promotionFirstAttemptAt": MessageCall<"Original provider write attempt time retained to bound safe idempotent recovery; NULL before the first attempt.">;
  readonly "promotionDiscountVerifiedAt": MessageCall<"Time provider identity and exact discount terms were last verified; NULL before verification.">;
  readonly "promotionCheckoutAdmissionId": MessageCall<"Stable local checkout admission receipt identity, independent of whether the provider created an object.">;
  readonly "promotionCheckoutContext": MessageCall<"Trusted JSON buyer, target, price and selection context fixed at admission; NULL when not retained.">;
  readonly "purchaseDiscountSnapshot": MessageCall<"JSON checkout discount terms pinned at admission, including expected base amounts and provider references; NULL means no selected discount. Actual tax and cash come from payment facts.">;
  readonly "promotionCheckoutProviderObject": MessageCall<"Linked provider Checkout Session or subscription identity; NULL before a confirmed link.">;
  readonly "commercePaymentIdentity": MessageCall<"Canonical payment identity scoped by provider account and mode, based on an invoice or PaymentIntent rather than a webhook or invoice line.">;
  readonly "commerceBuyerId": MessageCall<"Trusted purchasing user identity; nullable snapshots retain unknown buyers without guessing attribution.">;
  readonly "commerceEventCreatedAt": MessageCall<"Original provider event time normalized to UTC milliseconds.">;
  readonly "commerceObservedAt": MessageCall<"Time the application observed this trusted payment snapshot, independent of event creation order.">;
  readonly "commercePaymentSnapshot": MessageCall<"Trusted JSON payment evidence including actual discounts, cash, refunds and completeness; unknown monetary values remain NULL.">;
  readonly "commerceCustomerIds": MessageCall<"JSON array of trusted provider customer identities fixed for this buyer history scan.">;
  readonly "commerceCustomerIndex": MessageCall<"Zero-based index of the provider customer currently scanned within customerIds.">;
  readonly "commerceHistoryStage": MessageCall<"History scan stage: invoices, sessions, complete or review; only a completed scan proves coverage.">;
  readonly "commerceHistoryCursor": MessageCall<"Provider pagination cursor within the current customer and scan stage; NULL at a page sequence boundary.">;
  readonly "commerceHistoryStartedAt": MessageCall<"Fixed provider creation-time cutoff for this history scan; later pages retain the same boundary.">;
  readonly "commerceCompleteThrough": MessageCall<"Time through which the completed provider scan proves payment history coverage; NULL while incomplete or under review.">;
  readonly "commerceHistoryReviewReason": MessageCall<"Stable reason history coverage needs review; NULL when no review reason is recorded.">;
  readonly "promotionRebateIdentity": MessageCall<"Unique rebate identity binding a fixed enrollment to one canonical payment, preserved through refunds and retries.">;
  readonly "promotionRebateReceipt": MessageCall<"JSON rebate decision with original award, fixed enrollment terms, cumulative reversal progress and linked reward identity.">;
  readonly "promotionRecoverAt": MessageCall<"Earliest time to resume waiting or unfinished rebate work; NULL when no recovery is scheduled.">;
  readonly "promotionRebateProviderScope": MessageCall<"JSON provider, account and test/live mode fixed on the first rebate receipt for this enrollment.">;
  readonly "commerceScanId": MessageCall<"Unique history scan generation identity fencing stale pages after a restart.">;
}

export interface ClientAdminDatabaseDictionaryformatsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]["formats"]> {
  readonly "boolean": MessageCall<"Boolean stored as integer 0 or 1">;
  readonly "bytes": MessageCall<"Bytes">;
  readonly "pixels": MessageCall<"Pixels">;
  readonly "days": MessageCall<"Whole days">;
  readonly "iso": MessageCall<"ISO 8601 timestamp text with timezone">;
  readonly "json": MessageCall<"JSON encoded as SQLite text">;
  readonly "unixSeconds": MessageCall<"UTC Unix timestamp in seconds">;
  readonly "unixMilliseconds": MessageCall<"UTC Unix timestamp in milliseconds">;
}

export interface ClientAdminDatabaseDictionaryMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseDictionary"]> {
  readonly "tables": ClientAdminDatabaseDictionarytablesMessages;
  readonly "fields": ClientAdminDatabaseDictionaryfieldsMessages;
  readonly "formats": ClientAdminDatabaseDictionaryformatsMessages;
  readonly "logicalReference": MessageCall<"Logical reference to {target} (no database foreign key)">;
}

export interface ClientAdminDatabaseExplorerrolesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["roles"]> {
  readonly "team": MessageCall<"Team">;
  readonly "membership": MessageCall<"Membership">;
  readonly "member": MessageCall<"Member">;
  readonly "inviter": MessageCall<"Inviter">;
  readonly "pending-job": MessageCall<"Pending job">;
  readonly "service-source": MessageCall<"Service source">;
}

export interface ClientAdminDatabaseExplorermodesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["modes"]> {
  readonly "structure": MessageCall<"Structure">;
  readonly "query": MessageCall<"Query">;
  readonly "data": MessageCall<"Records">;
  readonly "plan": MessageCall<"Execution plan">;
}

export interface ClientAdminDatabaseExplorercoverageMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["coverage"]> {
  readonly "complete": MessageCall<"Complete coverage">;
  readonly "partial": MessageCall<"Partial coverage">;
  readonly "unavailable": MessageCall<"Coverage unavailable">;
}

export interface ClientAdminDatabaseExplorerrunStatusMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["runStatus"]> {
  readonly "completed": MessageCall<"Completed">;
  readonly "failed": MessageCall<"Failed attempt">;
}

export interface ClientAdminDatabaseExplorerpurposeValueMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["purposeValue"]> {
  readonly "scenario": MessageCall<"Scenario query">;
  readonly "diagnostic": MessageCall<"Diagnostic query">;
}

export interface ClientAdminDatabaseExplorerplanCoverageMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["planCoverage"]> {
  readonly "not_requested": MessageCall<"Plan not collected">;
  readonly "complete": MessageCall<"Plan collected">;
  readonly "partial": MessageCall<"Partial plan coverage">;
  readonly "unavailable": MessageCall<"Plan unavailable">;
}

export interface ClientAdminDatabaseExplorerplanStateMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["planState"]> {
  readonly "complete": MessageCall<"Plan complete">;
  readonly "partial": MessageCall<"Plan partially parsed">;
  readonly "failed": MessageCall<"Plan collection failed">;
  readonly "unavailable": MessageCall<"Plan unavailable">;
}

export interface ClientAdminDatabaseExplorernodeKindMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["nodeKind"]> {
  readonly "entity": MessageCall<"Entity">;
  readonly "computed": MessageCall<"Computed output">;
  readonly "result": MessageCall<"Result record">;
  readonly "occurrence": MessageCall<"Query role">;
  readonly "plan": MessageCall<"Plan step">;
}

export interface ClientAdminDatabaseExplorerkeyKindMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["keyKind"]> {
  readonly "primary": MessageCall<"Primary key">;
  readonly "unique": MessageCall<"Unique key">;
}

export interface ClientAdminDatabaseExplorerevidenceValueMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["evidenceValue"]> {
  readonly "foreign-key": MessageCall<"Declared foreign key">;
  readonly "orm": MessageCall<"ORM relationship">;
  readonly "dictionary": MessageCall<"Data dictionary">;
}

export interface ClientAdminDatabaseExplorermappingValueMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["mappingValue"]> {
  readonly "matched": MessageCall<"Matched alias">;
  readonly "ambiguous": MessageCall<"Ambiguous alias">;
  readonly "unmapped": MessageCall<"Unmapped alias">;
}

export interface ClientAdminDatabaseExplorercounterScopeValueMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]["counterScopeValue"]> {
  readonly "last_engine_attempt": MessageCall<"Last engine attempt only">;
  readonly "unavailable": MessageCall<"Unavailable">;
}

export interface ClientAdminDatabaseExplorerMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseExplorer"]> {
  readonly "planNodes": MessageCall<"Plan nodes">;
  readonly "durationMs": MessageCall<"{value} ms">;
  readonly "workspacePanels": MessageCall<"Workspace panels">;
  readonly "previousSelection": MessageCall<"Previous selection">;
  readonly "showInGraph": MessageCall<"Show in graph">;
  readonly "editParameters": MessageCall<"Edit parameters">;
  readonly "compactRowsRead": MessageCall<"Rows read">;
  readonly "observedSubtotalLabel": MessageCall<"Observed subtotal">;
  readonly "copyRunId": MessageCall<"Copy full run ID">;
  readonly "copiedRunId": MessageCall<"Run ID copied">;
  readonly "outputField": MessageCall<"Query output">;
  readonly "roles": ClientAdminDatabaseExplorerrolesMessages;
  readonly "databaseContext": MessageCall<"Database context">;
  readonly "closePanel": MessageCall<"Close panel">;
  readonly "queryContext": MessageCall<"Query info">;
  readonly "legend": MessageCall<"Legend">;
  readonly "queryRelated": MessageCall<"Query related">;
  readonly "contextEntity": MessageCall<"Added context">;
  readonly "workspace": MessageCall<"Relationship explorer">;
  readonly "entities": MessageCall<"Entities">;
  readonly "details": MessageCall<"Details">;
  readonly "results": MessageCall<"Records">;
  readonly "scenario": MessageCall<"Scenario">;
  readonly "parameters": MessageCall<"Query parameters">;
  readonly "previousRun": MessageCall<"Previous execution">;
  readonly "previousRunHint": MessageCall<"Displayed results use the previous parameter snapshot.">;
  readonly "run": MessageCall<"Run query">;
  readonly "runWithPlan": MessageCall<"Run and analyze">;
  readonly "running": MessageCall<"Running query…">;
  readonly "stopWaiting": MessageCall<"Stop waiting">;
  readonly "pendingHint": MessageCall<"Parameters remain editable. The pending run uses the submitted snapshot.">;
  readonly "waitingStopped": MessageCall<"Stopped waiting; database work may still finish.">;
  readonly "queryFailed": MessageCall<"This query attempt failed.">;
  readonly "previousSuccessfulRun": MessageCall<"Previous successful execution: {id}. Its records are separate from the failed attempt above.">;
  readonly "noScenarios": MessageCall<"No scenarios available">;
  readonly "searchEntities": MessageCall<"Search entities">;
  readonly "queryOnly": MessageCall<"Query entities">;
  readonly "oneHop": MessageCall<"Expand one hop">;
  readonly "scopeHint": MessageCall<"Scope changes show structure and do not read records.">;
  readonly "toggleEntity": MessageCall<"Show entity {entity}">;
  readonly "resultTable": MessageCall<"Loaded result records">;
  readonly "filterLoaded": MessageCall<"Filter loaded records">;
  readonly "localFilterHint": MessageCall<"Filters only the loaded result.">;
  readonly "notRun": MessageCall<"Run a scenario to inspect records.">;
  readonly "executionSummary": MessageCall<"Current execution measurements">;
  readonly "statements": MessageCall<"Observed statements">;
  readonly "rowsRead": MessageCall<"D1 rows read">;
  readonly "rowsWritten": MessageCall<"D1 rows written">;
  readonly "sqlTime": MessageCall<"SQL time">;
  readonly "scenarioTime": MessageCall<"Scenario time">;
  readonly "sqlRows": MessageCall<"SQL rows returned">;
  readonly "unavailable": MessageCall<"Unavailable">;
  readonly "observedSubtotal": MessageCall<"Observed SQL subtotal; unobserved work is not counted as zero.">;
  readonly "diagnostics": MessageCall<"Analysis">;
  readonly "statement": MessageCall<"Statement">;
  readonly "purpose": MessageCall<"Purpose">;
  readonly "interval": MessageCall<"Worker interval (ms)">;
  readonly "bindingTime": MessageCall<"Binding time">;
  readonly "diagnosticOverhead": MessageCall<"Diagnostics: {rows} rows read · {ms} ms">;
  readonly "statementScopeHint": MessageCall<"Counts belong to SQL statements, including joins. Operator and field costs are not measured. D1 counters cover the last engine attempt.">;
  readonly "coverageReasons": MessageCall<"Observation limits">;
  readonly "selectDetail": MessageCall<"Select an entity, field, relationship, record or plan step.">;
  readonly "field": MessageCall<"Field">;
  readonly "rawValue": MessageCall<"Raw value">;
  readonly "formattedValue": MessageCall<"Formatted value">;
  readonly "notSelected": MessageCall<"Not selected in this record">;
  readonly "participatesIn": MessageCall<"Participates in {id}">;
  readonly "noFieldCost": MessageCall<"Field costs are unavailable; inspect the source statement for measured work.">;
  readonly "conditional": MessageCall<"Conditional">;
  readonly "identityUnknown": MessageCall<"Entity identity unavailable">;
  readonly "loadedRows": MessageCall<"Linked to {count, number} loaded rows">;
  readonly "relationship": MessageCall<"Relationship">;
  readonly "perSource": MessageCall<"Targets per source (min..max)">;
  readonly "perTarget": MessageCall<"Sources per target (min..max)">;
  readonly "evidence": MessageCall<"Evidence">;
  readonly "logicalRelationship": MessageCall<"Query or result relationship; no schema constraint is claimed.">;
  readonly "index": MessageCall<"Index in plan">;
  readonly "covering": MessageCall<"Covering index">;
  readonly "mapping": MessageCall<"Alias mapping">;
  readonly "collectedAt": MessageCall<"Plan collected at">;
  readonly "planEvidenceHint": MessageCall<"A separately collected plan shows access paths, not actual operator timings or row counts.">;
  readonly "sourceEntity": MessageCall<"Source entity">;
  readonly "source": MessageCall<"Code source">;
  readonly "sqlTimeSource": MessageCall<"SQL time source">;
  readonly "attempts": MessageCall<"Engine attempts">;
  readonly "counterScope": MessageCall<"Counter scope">;
  readonly "occurrences": MessageCall<"Query occurrences">;
  readonly "sql": MessageCall<"Executed SQL">;
  readonly "bindings": MessageCall<"Bound values">;
  readonly "canvas": MessageCall<"Relationship canvas">;
  readonly "graphMode": MessageCall<"Graph mode">;
  readonly "autoLayout": MessageCall<"Auto layout">;
  readonly "expandLoaded": MessageCall<"Expand {count, number} loaded nodes">;
  readonly "primaryKey": MessageCall<"Primary key">;
  readonly "foreignKey": MessageCall<"Reference">;
  readonly "cardinalityLegend": MessageCall<"min..max · N = many · ? = unknown">;
  readonly "queryGraphHint": MessageCall<"Aliases show query roles, not physical execution order.">;
  readonly "graphCoverage": MessageCall<"{coverage} · {shown, number} shown · {hidden, number} collapsed">;
  readonly "graphBudget": MessageCall<"View budget: {nodes, number} nodes / {edges, number} edges">;
  readonly "planNotCollected": MessageCall<"This execution has no collected plan.">;
  readonly "noPlan": MessageCall<"No plan nodes are available. Review statement analysis for collection status.">;
  readonly "noGraphData": MessageCall<"No loaded records for this graph.">;
  readonly "noEntities": MessageCall<"No entities in this scope">;
  readonly "rerunWithPlan": MessageCall<"Run again and collect a plan">;
  readonly "nodeA11y": MessageCall<"Press Enter to inspect this node; arrow keys move an unpinned node.">;
  readonly "edgeA11y": MessageCall<"Press Enter to inspect this relationship.">;
  readonly "zoomIn": MessageCall<"Zoom in">;
  readonly "zoomOut": MessageCall<"Zoom out">;
  readonly "fitView": MessageCall<"Fit graph">;
  readonly "toggleInteraction": MessageCall<"Toggle graph interaction">;
  readonly "pin": MessageCall<"Pin node">;
  readonly "unpin": MessageCall<"Unpin node">;
  readonly "expandNode": MessageCall<"Expand node fields">;
  readonly "collapseNode": MessageCall<"Collapse node fields">;
  readonly "inspectField": MessageCall<"Inspect field {field}">;
  readonly "moreFields": MessageCall<"{count, number} more fields in details">;
  readonly "modes": ClientAdminDatabaseExplorermodesMessages;
  readonly "coverage": ClientAdminDatabaseExplorercoverageMessages;
  readonly "runStatus": ClientAdminDatabaseExplorerrunStatusMessages;
  readonly "purposeValue": ClientAdminDatabaseExplorerpurposeValueMessages;
  readonly "planCoverage": ClientAdminDatabaseExplorerplanCoverageMessages;
  readonly "planState": ClientAdminDatabaseExplorerplanStateMessages;
  readonly "nodeKind": ClientAdminDatabaseExplorernodeKindMessages;
  readonly "keyKind": ClientAdminDatabaseExplorerkeyKindMessages;
  readonly "evidenceValue": ClientAdminDatabaseExplorerevidenceValueMessages;
  readonly "mappingValue": ClientAdminDatabaseExplorermappingValueMessages;
  readonly "counterScopeValue": ClientAdminDatabaseExplorercounterScopeValueMessages;
  readonly "queryConditions": MessageCall<"Query conditions">;
  readonly "queryOrdering": MessageCall<"Query ordering">;
}

export interface ClientAdminDatabaseScenariosteam_2d_membersMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["team-members"]> {
  readonly "title": MessageCall<"Team memberships and users">;
  readonly "description": MessageCall<"Inspect team membership records, member users and optional inviters in one read.">;
  readonly "whenToUse": MessageCall<"Use to understand team membership and distinguish member and inviter roles.">;
  readonly "resultDescription": MessageCall<"Each row is a membership, including inactive records, ordered by membership ID. Member users are required; inviters may be null. At most {maxRows, number} rows are returned.">;
  readonly "emptyDescription": MessageCall<"No memberships match this team.">;
}

export interface ClientAdminDatabaseScenariosscheduled_2d_jobsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["scheduled-jobs"]> {
  readonly "title": MessageCall<"Pending scheduled jobs">;
  readonly "description": MessageCall<"Inspect D1 jobs awaiting delivery to the scheduler queue.">;
  readonly "whenToUse": MessageCall<"Use when a scheduled action appears delayed or has not reached the queue.">;
  readonly "resultDescription": MessageCall<"Each row is a pending D1 job, ordered by runAt. Delivery deletes the row; this is neither queue contents nor execution history. Payloads are omitted.">;
  readonly "emptyDescription": MessageCall<"No pending D1 jobs match these filters; delivered jobs and execution outcomes are not included.">;
}

export interface ClientAdminDatabaseScenariosbilling_2d_balancesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["billing-balances"]> {
  readonly "title": MessageCall<"Workspace effective balances">;
  readonly "description": MessageCall<"Read authoritative effective balances for the workspace account.">;
  readonly "whenToUse": MessageCall<"Use to inspect available credit, held funds and consumption without running recovery.">;
  readonly "resultDescription": MessageCall<"Each row is one workspace balance dimension. The ledger applies validity, expiry, revocation, holds and quota caps. Resource accounts are separate. At most {maxRows, number} dimensions are returned.">;
  readonly "emptyDescription": MessageCall<"No balance dimensions exist for this workspace account; separate resource accounts are not included.">;
}

export interface ClientAdminDatabaseScenariosbilling_2d_fulfillmentsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["billing-fulfillments"]> {
  readonly "title": MessageCall<"Fulfillment diagnostics">;
  readonly "description": MessageCall<"Read original fulfillment states and failure codes without retrying grants.">;
  readonly "whenToUse": MessageCall<"Use when a paid purchase or manual grant has not delivered its expected effect.">;
  readonly "resultDescription": MessageCall<"Each row is an original fulfillment across this workspace and its resources. Time filters use createdAt in UTC milliseconds. code is the recorded failure code; reason is the original grant reason.">;
  readonly "emptyDescription": MessageCall<"No fulfillments match this workspace, status and creation-time range.">;
}

export interface ClientAdminDatabaseScenariosfeature_2d_changesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["feature-changes"]> {
  readonly "title": MessageCall<"Feature override changes">;
  readonly "description": MessageCall<"Inspect recent operator changes to declared runtime feature overrides.">;
  readonly "whenToUse": MessageCall<"Use to identify who changed an override and why, including returns to deployment defaults.">;
  readonly "resultDescription": MessageCall<"Reads at most the {historyLimit, number} newest changes globally, then applies the optional key filter. A null value means inherit the deployment default; it does not mean disabled. At the window limit, older changes may exist.">;
  readonly "emptyDescription": MessageCall<"No matching changes exist in the latest {historyLimit, number} global records; older matching changes may exist.">;
}

export interface ClientAdminDatabaseScenariosparametersteamIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["teamId"]> {
  readonly "label": MessageCall<"Team ID">;
  readonly "description": MessageCall<"Required exact team identifier.">;
}

export interface ClientAdminDatabaseScenariosparametersworkspaceIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["workspaceId"]> {
  readonly "label": MessageCall<"Workspace ID">;
  readonly "description": MessageCall<"Required exact workspace identifier. Balances cover only its workspace account; fulfillments include its resources.">;
}

export interface ClientAdminDatabaseScenariosparameterstypeMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["type"]> {
  readonly "label": MessageCall<"Job type">;
  readonly "description": MessageCall<"Optional declared scheduler job type. Blank includes all types.">;
}

export interface ClientAdminDatabaseScenariosparametersfromMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["from"]> {
  readonly "label": MessageCall<"From (inclusive)">;
  readonly "description": MessageCall<"ISO timestamp with timezone. Filters runAt for jobs, createdAt for fulfillments.">;
}

export interface ClientAdminDatabaseScenariosparametersuntilMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["until"]> {
  readonly "label": MessageCall<"Until (exclusive)">;
  readonly "description": MessageCall<"ISO timestamp with timezone, later than from. Uses an exclusive upper bound.">;
}

export interface ClientAdminDatabaseScenariosparameterslimitMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["limit"]> {
  readonly "label": MessageCall<"Row limit">;
  readonly "description": MessageCall<"Integer from 1 to {maxRows, number}; default {defaultRows, number}. A further matching row marks truncation.">;
}

export interface ClientAdminDatabaseScenariosparametersstatusMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["status"]> {
  readonly "label": MessageCall<"Fulfillment status">;
  readonly "description": MessageCall<"Optional original fulfillment status; blank includes every status.">;
}

export interface ClientAdminDatabaseScenariosparameterskeyMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["key"]> {
  readonly "label": MessageCall<"Feature key">;
  readonly "description": MessageCall<"Optional declared feature key, filtered within the latest {historyLimit, number} global changes.">;
}

export interface ClientAdminDatabaseScenariosparametersuserIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["userId"]> {
  readonly "label": MessageCall<"User ID">;
  readonly "description": MessageCall<"Required exact owner of the personal receipts.">;
}

export interface ClientAdminDatabaseScenariosparametersunreadOnlyMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["unreadOnly"]> {
  readonly "label": MessageCall<"Unread only">;
  readonly "description": MessageCall<"True restricts the query to receipts with no read time.">;
}

export interface ClientAdminDatabaseScenariosparametersbeforeAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["beforeAt"]> {
  readonly "label": MessageCall<"Before publication time">;
  readonly "description": MessageCall<"Optional ISO cursor timestamp. Supply together with the publication ID.">;
}

export interface ClientAdminDatabaseScenariosparametersbeforeIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]["beforeId"]> {
  readonly "label": MessageCall<"Before publication ID">;
  readonly "description": MessageCall<"Optional publication ID paired with the cursor timestamp.">;
}

export interface ClientAdminDatabaseScenariosparametersMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["parameters"]> {
  readonly "teamId": ClientAdminDatabaseScenariosparametersteamIdMessages;
  readonly "workspaceId": ClientAdminDatabaseScenariosparametersworkspaceIdMessages;
  readonly "type": ClientAdminDatabaseScenariosparameterstypeMessages;
  readonly "from": ClientAdminDatabaseScenariosparametersfromMessages;
  readonly "until": ClientAdminDatabaseScenariosparametersuntilMessages;
  readonly "limit": ClientAdminDatabaseScenariosparameterslimitMessages;
  readonly "status": ClientAdminDatabaseScenariosparametersstatusMessages;
  readonly "key": ClientAdminDatabaseScenariosparameterskeyMessages;
  readonly "userId": ClientAdminDatabaseScenariosparametersuserIdMessages;
  readonly "unreadOnly": ClientAdminDatabaseScenariosparametersunreadOnlyMessages;
  readonly "beforeAt": ClientAdminDatabaseScenariosparametersbeforeAtMessages;
  readonly "beforeId": ClientAdminDatabaseScenariosparametersbeforeIdMessages;
}

export interface ClientAdminDatabaseScenarioscolumnsinviterEmailMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["inviterEmail"]> {
  readonly "label": MessageCall<"Inviter email">;
  readonly "description": MessageCall<"Email of the optional inviter; null when absent.">;
}

export interface ClientAdminDatabaseScenarioscolumnsinviterUserIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["inviterUserId"]> {
  readonly "label": MessageCall<"Inviter user ID">;
  readonly "description": MessageCall<"Primary key of the optional inviter user; null when absent.">;
}

export interface ClientAdminDatabaseScenarioscolumnsmemberEmailMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["memberEmail"]> {
  readonly "label": MessageCall<"Member email">;
  readonly "description": MessageCall<"Email of the user in the member role.">;
}

export interface ClientAdminDatabaseScenarioscolumnsmemberUserIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["memberUserId"]> {
  readonly "label": MessageCall<"Member user ID">;
  readonly "description": MessageCall<"Primary key of the member user role.">;
}

export interface ClientAdminDatabaseScenarioscolumnsroleIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["roleId"]> {
  readonly "label": MessageCall<"Role ID">;
  readonly "description": MessageCall<"Nullable team role reference.">;
}

export interface ClientAdminDatabaseScenarioscolumnsisActiveMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["isActive"]> {
  readonly "label": MessageCall<"Active membership">;
  readonly "description": MessageCall<"Whether this membership is active; inactive records are included.">;
}

export interface ClientAdminDatabaseScenarioscolumnsmembershipInvitedByMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["membershipInvitedBy"]> {
  readonly "label": MessageCall<"Inviter reference">;
  readonly "description": MessageCall<"Nullable inviter user reference stored on the membership.">;
}

export interface ClientAdminDatabaseScenarioscolumnsmembershipUserIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["membershipUserId"]> {
  readonly "label": MessageCall<"Membership user ID">;
  readonly "description": MessageCall<"Member user reference stored on the membership.">;
}

export interface ClientAdminDatabaseScenarioscolumnsmembershipTeamIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["membershipTeamId"]> {
  readonly "label": MessageCall<"Membership team ID">;
  readonly "description": MessageCall<"Team reference stored on the membership.">;
}

export interface ClientAdminDatabaseScenarioscolumnsmembershipIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["membershipId"]> {
  readonly "label": MessageCall<"Membership ID">;
  readonly "description": MessageCall<"Primary key of the membership record.">;
}

export interface ClientAdminDatabaseScenarioscolumnsteamNameMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["teamName"]> {
  readonly "label": MessageCall<"Team name">;
  readonly "description": MessageCall<"Name of the joined team.">;
}

export interface ClientAdminDatabaseScenarioscolumnsteamIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["teamId"]> {
  readonly "label": MessageCall<"Team ID">;
  readonly "description": MessageCall<"Primary key of the joined team.">;
}

export interface ClientAdminDatabaseScenarioscolumnsidMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["id"]> {
  readonly "label": MessageCall<"Record ID">;
  readonly "description": MessageCall<"Original record identifier.">;
}

export interface ClientAdminDatabaseScenarioscolumnstypeMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["type"]> {
  readonly "label": MessageCall<"Job type">;
  readonly "description": MessageCall<"Declared scheduler job type.">;
}

export interface ClientAdminDatabaseScenarioscolumnsdedupeKeyMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["dedupeKey"]> {
  readonly "label": MessageCall<"Deduplication key">;
  readonly "description": MessageCall<"Deduplication identity within this job type.">;
}

export interface ClientAdminDatabaseScenarioscolumnsrunAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["runAt"]> {
  readonly "label": MessageCall<"Run at">;
  readonly "description": MessageCall<"UTC ISO; scheduled_job stores Unix seconds.">;
}

export interface ClientAdminDatabaseScenarioscolumnscreatedAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["createdAt"]> {
  readonly "label": MessageCall<"Created at">;
  readonly "description": MessageCall<"UTC ISO; scheduled_job stores Unix seconds.">;
}

export interface ClientAdminDatabaseScenarioscolumnsupdatedAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["updatedAt"]> {
  readonly "label": MessageCall<"Updated at">;
  readonly "description": MessageCall<"UTC ISO; scheduled_job stores Unix seconds.">;
}

export interface ClientAdminDatabaseScenarioscolumnskindMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["kind"]> {
  readonly "label": MessageCall<"Balance kind">;
  readonly "description": MessageCall<"Credit or period quota balance dimension.">;
}

export interface ClientAdminDatabaseScenarioscolumnsdefinitionIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["definitionId"]> {
  readonly "label": MessageCall<"Definition ID">;
  readonly "description": MessageCall<"Original wallet or entitlement definition identifier.">;
}

export interface ClientAdminDatabaseScenarioscolumnsrevisionMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["revision"]> {
  readonly "label": MessageCall<"Revision">;
  readonly "description": MessageCall<"Balance definition revision, or feature override change revision.">;
}

export interface ClientAdminDatabaseScenarioscolumnsunitMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["unit"]> {
  readonly "label": MessageCall<"Unit">;
  readonly "description": MessageCall<"Integer accounting unit from the definition.">;
}

export interface ClientAdminDatabaseScenarioscolumnsavailableMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["available"]> {
  readonly "label": MessageCall<"Available">;
  readonly "description": MessageCall<"Spendable amount after validity and quota caps.">;
}

export interface ClientAdminDatabaseScenarioscolumnsheldMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["held"]> {
  readonly "label": MessageCall<"Held">;
  readonly "description": MessageCall<"Durable reserved amount awaiting settlement.">;
}

export interface ClientAdminDatabaseScenarioscolumnsconsumedMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["consumed"]> {
  readonly "label": MessageCall<"Consumed">;
  readonly "description": MessageCall<"Committed consumption in this balance dimension.">;
}

export interface ClientAdminDatabaseScenarioscolumnsperiodStartMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["periodStart"]> {
  readonly "label": MessageCall<"Period start">;
  readonly "description": MessageCall<"UTC ISO from milliseconds; null for a non-period balance.">;
}

export interface ClientAdminDatabaseScenarioscolumnsperiodEndMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["periodEnd"]> {
  readonly "label": MessageCall<"Period end">;
  readonly "description": MessageCall<"Exclusive period end as UTC ISO; null without a period.">;
}

export interface ClientAdminDatabaseScenarioscolumnsnextExpiryMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["nextExpiry"]> {
  readonly "label": MessageCall<"Next expiry">;
  readonly "description": MessageCall<"Next spendable credit expiry as UTC ISO; null if absent.">;
}

export interface ClientAdminDatabaseScenarioscolumnsworkspaceIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["workspaceId"]> {
  readonly "label": MessageCall<"Workspace ID">;
  readonly "description": MessageCall<"Workspace that owns the original fulfillment.">;
}

export interface ClientAdminDatabaseScenarioscolumnsresourceKindMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["resourceKind"]> {
  readonly "label": MessageCall<"Resource kind">;
  readonly "description": MessageCall<"Resource account kind; null for the workspace account.">;
}

export interface ClientAdminDatabaseScenarioscolumnsresourceIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["resourceId"]> {
  readonly "label": MessageCall<"Resource ID">;
  readonly "description": MessageCall<"Resource account identifier; null for the workspace account.">;
}

export interface ClientAdminDatabaseScenarioscolumnssourceIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["sourceId"]> {
  readonly "label": MessageCall<"Source ID">;
  readonly "description": MessageCall<"Original purchase or administrator grant source.">;
}

export interface ClientAdminDatabaseScenarioscolumnsstatusMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["status"]> {
  readonly "label": MessageCall<"Status">;
  readonly "description": MessageCall<"Original fulfillment state; reading does not advance it.">;
}

export interface ClientAdminDatabaseScenarioscolumnscodeMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["code"]> {
  readonly "label": MessageCall<"Failure code">;
  readonly "description": MessageCall<"Recorded fulfillment failure code; null when no code is recorded.">;
}

export interface ClientAdminDatabaseScenarioscolumnspackageIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["packageId"]> {
  readonly "label": MessageCall<"Package ID">;
  readonly "description": MessageCall<"Original package definition identifier.">;
}

export interface ClientAdminDatabaseScenarioscolumnspackageRevisionMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["packageRevision"]> {
  readonly "label": MessageCall<"Package revision">;
  readonly "description": MessageCall<"Original retained package definition revision.">;
}

export interface ClientAdminDatabaseScenarioscolumnseffectIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["effectId"]> {
  readonly "label": MessageCall<"Effect ID">;
  readonly "description": MessageCall<"Original effect identifier within the package.">;
}

export interface ClientAdminDatabaseScenarioscolumnsstartsAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["startsAt"]> {
  readonly "label": MessageCall<"Starts at">;
  readonly "description": MessageCall<"Effect validity start as UTC ISO, converted from milliseconds.">;
}

export interface ClientAdminDatabaseScenarioscolumnsexpiresAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["expiresAt"]> {
  readonly "label": MessageCall<"Expires at">;
  readonly "description": MessageCall<"Effect validity end as UTC ISO; null means no fixed end.">;
}

export interface ClientAdminDatabaseScenarioscolumnsgrantIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["grantId"]> {
  readonly "label": MessageCall<"Grant ID">;
  readonly "description": MessageCall<"Issued grant identifier; null when no grant was issued.">;
}

export interface ClientAdminDatabaseScenarioscolumnsreasonMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["reason"]> {
  readonly "label": MessageCall<"Reason">;
  readonly "description": MessageCall<"Original grant reason or staff-authored override change reason; not a failure code.">;
}

export interface ClientAdminDatabaseScenarioscolumnskeyMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["key"]> {
  readonly "label": MessageCall<"Feature key">;
  readonly "description": MessageCall<"Declared runtime feature identifier.">;
}

export interface ClientAdminDatabaseScenarioscolumnspreviousValueMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["previousValue"]> {
  readonly "label": MessageCall<"Previous override">;
  readonly "description": MessageCall<"Previous boolean override; null means inherit deployment default.">;
}

export interface ClientAdminDatabaseScenarioscolumnsvalueMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["value"]> {
  readonly "label": MessageCall<"New override">;
  readonly "description": MessageCall<"New boolean override; null means inherit deployment default.">;
}

export interface ClientAdminDatabaseScenarioscolumnsactorIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["actorId"]> {
  readonly "label": MessageCall<"Actor ID">;
  readonly "description": MessageCall<"Recorded administrator identity, retained after account deletion.">;
}

export interface ClientAdminDatabaseScenarioscolumnschangedAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["changedAt"]> {
  readonly "label": MessageCall<"Changed at">;
  readonly "description": MessageCall<"UTC ISO timestamp stored as text.">;
}

export interface ClientAdminDatabaseScenarioscolumnsnotificationIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["notificationId"]> {
  readonly "label": MessageCall<"Notification ID">;
  readonly "description": MessageCall<"Identity of the immutable published notification.">;
}

export interface ClientAdminDatabaseScenarioscolumnscategoryMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["category"]> {
  readonly "label": MessageCall<"Category">;
  readonly "description": MessageCall<"Original notification category.">;
}

export interface ClientAdminDatabaseScenarioscolumnsrecipientCountMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["recipientCount"]> {
  readonly "label": MessageCall<"Recipient count">;
  readonly "description": MessageCall<"Number of recipients fixed by the original atomic publication.">;
}

export interface ClientAdminDatabaseScenarioscolumnsreadAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["readAt"]> {
  readonly "label": MessageCall<"Read time">;
  readonly "description": MessageCall<"First read instant; null means unread.">;
}

export interface ClientAdminDatabaseScenarioscolumnsreceiptNotificationIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["receiptNotificationId"]> {
  readonly "label": MessageCall<"Receipt notification">;
  readonly "description": MessageCall<"Publication key of the personal receipt.">;
}

export interface ClientAdminDatabaseScenarioscolumnsreceiptUserIdMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["receiptUserId"]> {
  readonly "label": MessageCall<"Receipt owner">;
  readonly "description": MessageCall<"User key of the personal receipt.">;
}

export interface ClientAdminDatabaseScenarioscolumnspublishedAtMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]["publishedAt"]> {
  readonly "label": MessageCall<"Publication time">;
  readonly "description": MessageCall<"UTC publication time of the completed notification.">;
}

export interface ClientAdminDatabaseScenarioscolumnsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["columns"]> {
  readonly "inviterEmail": ClientAdminDatabaseScenarioscolumnsinviterEmailMessages;
  readonly "inviterUserId": ClientAdminDatabaseScenarioscolumnsinviterUserIdMessages;
  readonly "memberEmail": ClientAdminDatabaseScenarioscolumnsmemberEmailMessages;
  readonly "memberUserId": ClientAdminDatabaseScenarioscolumnsmemberUserIdMessages;
  readonly "roleId": ClientAdminDatabaseScenarioscolumnsroleIdMessages;
  readonly "isActive": ClientAdminDatabaseScenarioscolumnsisActiveMessages;
  readonly "membershipInvitedBy": ClientAdminDatabaseScenarioscolumnsmembershipInvitedByMessages;
  readonly "membershipUserId": ClientAdminDatabaseScenarioscolumnsmembershipUserIdMessages;
  readonly "membershipTeamId": ClientAdminDatabaseScenarioscolumnsmembershipTeamIdMessages;
  readonly "membershipId": ClientAdminDatabaseScenarioscolumnsmembershipIdMessages;
  readonly "teamName": ClientAdminDatabaseScenarioscolumnsteamNameMessages;
  readonly "teamId": ClientAdminDatabaseScenarioscolumnsteamIdMessages;
  readonly "id": ClientAdminDatabaseScenarioscolumnsidMessages;
  readonly "type": ClientAdminDatabaseScenarioscolumnstypeMessages;
  readonly "dedupeKey": ClientAdminDatabaseScenarioscolumnsdedupeKeyMessages;
  readonly "runAt": ClientAdminDatabaseScenarioscolumnsrunAtMessages;
  readonly "createdAt": ClientAdminDatabaseScenarioscolumnscreatedAtMessages;
  readonly "updatedAt": ClientAdminDatabaseScenarioscolumnsupdatedAtMessages;
  readonly "kind": ClientAdminDatabaseScenarioscolumnskindMessages;
  readonly "definitionId": ClientAdminDatabaseScenarioscolumnsdefinitionIdMessages;
  readonly "revision": ClientAdminDatabaseScenarioscolumnsrevisionMessages;
  readonly "unit": ClientAdminDatabaseScenarioscolumnsunitMessages;
  readonly "available": ClientAdminDatabaseScenarioscolumnsavailableMessages;
  readonly "held": ClientAdminDatabaseScenarioscolumnsheldMessages;
  readonly "consumed": ClientAdminDatabaseScenarioscolumnsconsumedMessages;
  readonly "periodStart": ClientAdminDatabaseScenarioscolumnsperiodStartMessages;
  readonly "periodEnd": ClientAdminDatabaseScenarioscolumnsperiodEndMessages;
  readonly "nextExpiry": ClientAdminDatabaseScenarioscolumnsnextExpiryMessages;
  readonly "workspaceId": ClientAdminDatabaseScenarioscolumnsworkspaceIdMessages;
  readonly "resourceKind": ClientAdminDatabaseScenarioscolumnsresourceKindMessages;
  readonly "resourceId": ClientAdminDatabaseScenarioscolumnsresourceIdMessages;
  readonly "sourceId": ClientAdminDatabaseScenarioscolumnssourceIdMessages;
  readonly "status": ClientAdminDatabaseScenarioscolumnsstatusMessages;
  readonly "code": ClientAdminDatabaseScenarioscolumnscodeMessages;
  readonly "packageId": ClientAdminDatabaseScenarioscolumnspackageIdMessages;
  readonly "packageRevision": ClientAdminDatabaseScenarioscolumnspackageRevisionMessages;
  readonly "effectId": ClientAdminDatabaseScenarioscolumnseffectIdMessages;
  readonly "startsAt": ClientAdminDatabaseScenarioscolumnsstartsAtMessages;
  readonly "expiresAt": ClientAdminDatabaseScenarioscolumnsexpiresAtMessages;
  readonly "grantId": ClientAdminDatabaseScenarioscolumnsgrantIdMessages;
  readonly "reason": ClientAdminDatabaseScenarioscolumnsreasonMessages;
  readonly "key": ClientAdminDatabaseScenarioscolumnskeyMessages;
  readonly "previousValue": ClientAdminDatabaseScenarioscolumnspreviousValueMessages;
  readonly "value": ClientAdminDatabaseScenarioscolumnsvalueMessages;
  readonly "actorId": ClientAdminDatabaseScenarioscolumnsactorIdMessages;
  readonly "changedAt": ClientAdminDatabaseScenarioscolumnschangedAtMessages;
  readonly "notificationId": ClientAdminDatabaseScenarioscolumnsnotificationIdMessages;
  readonly "category": ClientAdminDatabaseScenarioscolumnscategoryMessages;
  readonly "recipientCount": ClientAdminDatabaseScenarioscolumnsrecipientCountMessages;
  readonly "readAt": ClientAdminDatabaseScenarioscolumnsreadAtMessages;
  readonly "receiptNotificationId": ClientAdminDatabaseScenarioscolumnsreceiptNotificationIdMessages;
  readonly "receiptUserId": ClientAdminDatabaseScenarioscolumnsreceiptUserIdMessages;
  readonly "publishedAt": ClientAdminDatabaseScenarioscolumnspublishedAtMessages;
}

export interface ClientAdminDatabaseScenarioserrorsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["errors"]> {
  readonly "forbidden": MessageCall<"An administrator browser session is required.">;
  readonly "origin": MessageCall<"Cross-origin database requests are forbidden.">;
  readonly "contentType": MessageCall<"Expected application/json.">;
  readonly "tooLarge": MessageCall<"Scenario request is too large.">;
  readonly "invalid": MessageCall<"Invalid scenario or parameters. Check required values, ISO dates and limits.">;
  readonly "failed": MessageCall<"The scenario could not be read. Try again.">;
}

export interface ClientAdminDatabaseScenariosnotification_2d_inboxMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]["notification-inbox"]> {
  readonly "title": MessageCall<"Notification inbox">;
  readonly "description": MessageCall<"Inspect one user’s visible notification receipts using the personal inbox query.">;
  readonly "whenToUse": MessageCall<"Use to diagnose notification visibility, unread state and cursor boundaries.">;
  readonly "resultDescription": MessageCall<"Each row is a published, unexpired notification and its user-owned receipt. Results use descending publication time and ID. Content is omitted. At most {maxRows, number} rows are returned.">;
  readonly "emptyDescription": MessageCall<"No visible notifications match this user, unread filter and cursor boundary.">;
}

export interface ClientAdminDatabaseScenariosMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["DatabaseScenarios"]> {
  readonly "team-members": ClientAdminDatabaseScenariosteam_2d_membersMessages;
  readonly "scheduled-jobs": ClientAdminDatabaseScenariosscheduled_2d_jobsMessages;
  readonly "billing-balances": ClientAdminDatabaseScenariosbilling_2d_balancesMessages;
  readonly "billing-fulfillments": ClientAdminDatabaseScenariosbilling_2d_fulfillmentsMessages;
  readonly "feature-changes": ClientAdminDatabaseScenariosfeature_2d_changesMessages;
  readonly "parameters": ClientAdminDatabaseScenariosparametersMessages;
  readonly "columns": ClientAdminDatabaseScenarioscolumnsMessages;
  readonly "errors": ClientAdminDatabaseScenarioserrorsMessages;
  readonly "notification-inbox": ClientAdminDatabaseScenariosnotification_2d_inboxMessages;
}

export interface ClientAdminDatabaseMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Database"]> {
  readonly "explore": MessageCall<"Relationship explorer">;
  readonly "title": MessageCall<"Database">;
  readonly "description": MessageCall<"Understand D1 data, run read-only diagnostic queries, or open the database workbench.">;
  readonly "noticeTitle": MessageCall<"Direct database access">;
  readonly "notice": MessageCall<"Changes take effect immediately and bypass business workflows and cache invalidation. Use project migrations for schema changes. The embedded Prisma Studio controls are currently in English.">;
  readonly "views": MessageCall<"Database tools">;
  readonly "studio": MessageCall<"Workbench">;
  readonly "dictionary": MessageCall<"Data dictionary">;
  readonly "scenarios": MessageCall<"Scenario queries">;
  readonly "dictionaryDescription": MessageCall<"Find a table or field and inspect its meaning, storage format, relationships and lifecycle.">;
  readonly "search": MessageCall<"Search tables, fields and descriptions">;
  readonly "tableCount": MessageCall<"{count, number} of {total, number} tables">;
  readonly "noTables": MessageCall<"No matching tables">;
  readonly "noTablesDescription": MessageCall<"Try a different table name, field name or description.">;
  readonly "lifecycle": MessageCall<"Lifecycle">;
  readonly "source": MessageCall<"Code source">;
  readonly "columnsFor": MessageCall<"Fields in {table}">;
  readonly "column": MessageCall<"Field">;
  readonly "meaning": MessageCall<"Meaning">;
  readonly "storage": MessageCall<"Storage and format">;
  readonly "constraints": MessageCall<"Constraints and relationships">;
  readonly "nullable": MessageCall<"NULL allowed">;
  readonly "notNullable": MessageCall<"NULL not allowed">;
  readonly "primaryKey": MessageCall<"Primary key">;
  readonly "references": MessageCall<"References">;
  readonly "scenariosDescription": MessageCall<"Choose a diagnostic scenario, review its scope and run a read-only query.">;
  readonly "chooseScenario": MessageCall<"Diagnostic scenario">;
  readonly "noScenarios": MessageCall<"No diagnostic scenarios are available.">;
  readonly "whenToUse": MessageCall<"When to use">;
  readonly "rowMeaning": MessageCall<"What each row means">;
  readonly "parameters": MessageCall<"Query parameters">;
  readonly "noParameters": MessageCall<"This scenario has no parameters.">;
  readonly "requiredParameter": MessageCall<"required">;
  readonly "optionalParameter": MessageCall<"optional">;
  readonly "allValues": MessageCall<"All values">;
  readonly "localTime": MessageCall<"Dates use your browser’s local time.">;
  readonly "run": MessageCall<"Run read-only query">;
  readonly "running": MessageCall<"Running query…">;
  readonly "invalidParameters": MessageCall<"Review the query parameters and try again.">;
  readonly "queryFailed": MessageCall<"The query could not be completed. Try again.">;
  readonly "queryError": MessageCall<"Query failed">;
  readonly "results": MessageCall<"Last query result">;
  readonly "rowCount": MessageCall<"{count, plural, one {# row returned} other {# rows returned}}">;
  readonly "executedAt": MessageCall<"Executed at">;
  readonly "truncated": MessageCall<"Result or inspection window limit reached">;
  readonly "truncatedDescription": MessageCall<"This result may be incomplete. Review the scenario’s scope and limits before interpreting it.">;
  readonly "emptyResults": MessageCall<"No matching records">;
  readonly "resultTable": MessageCall<"Query result rows">;
  readonly "executionSource": MessageCall<"Execution source">;
  readonly "executedParameters": MessageCall<"Parameters used for this result">;
  readonly "executedSql": MessageCall<"Executed SQL">;
  readonly "bindings": MessageCall<"Bound values">;
  readonly "trueValue": MessageCall<"True">;
  readonly "falseValue": MessageCall<"False">;
}

export interface ClientAdminEditorMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Editor"]> {
  readonly "heading": MessageCall<"Heading">;
  readonly "headingLevel": MessageCall<"Heading {level, number}">;
  readonly "formatHeading": MessageCall<"Format text as heading">;
  readonly "list": MessageCall<"List">;
  readonly "listOptions": MessageCall<"List options">;
  readonly "bulletList": MessageCall<"Bullet List">;
  readonly "orderedList": MessageCall<"Ordered List">;
  readonly "taskList": MessageCall<"Task List">;
  readonly "bold": MessageCall<"Bold">;
  readonly "italic": MessageCall<"Italic">;
  readonly "underline": MessageCall<"Underline">;
  readonly "strike": MessageCall<"Strike">;
  readonly "code": MessageCall<"Code">;
  readonly "superscript": MessageCall<"Superscript">;
  readonly "subscript": MessageCall<"Subscript">;
  readonly "blockquote": MessageCall<"Blockquote">;
  readonly "codeBlock": MessageCall<"Code Block">;
  readonly "horizontalRule": MessageCall<"Horizontal Rule">;
  readonly "insertHorizontalRule": MessageCall<"Insert Horizontal Rule">;
  readonly "alert": MessageCall<"Alert">;
  readonly "insertAlert": MessageCall<"Insert Alert">;
  readonly "alertVariant": MessageCall<"Alert variant">;
  readonly "selectVariant": MessageCall<"Select variant">;
  readonly "variantDefault": MessageCall<"Default">;
  readonly "variantInfo": MessageCall<"Info">;
  readonly "variantSuccess": MessageCall<"Success">;
  readonly "variantWarning": MessageCall<"Warning">;
  readonly "variantDestructive": MessageCall<"Destructive">;
  readonly "alertTitle": MessageCall<"Alert title">;
  readonly "alertBody": MessageCall<"Alert body">;
  readonly "defaultAlertTitle": MessageCall<"Docs Note">;
  readonly "defaultAlertBody": MessageCall<"Use this block to call out important information directly in the article.">;
  readonly "plainText": MessageCall<"Plain Text">;
  readonly "selectLanguage": MessageCall<"Select language">;
  readonly "addImage": MessageCall<"Add image">;
  readonly "add": MessageCall<"Add">;
  readonly "insertTable": MessageCall<"Insert Table">;
  readonly "alignLeft": MessageCall<"Align left">;
  readonly "alignCenter": MessageCall<"Align center">;
  readonly "alignRight": MessageCall<"Align right">;
  readonly "alignJustify": MessageCall<"Align justify">;
  readonly "undo": MessageCall<"Undo">;
  readonly "redo": MessageCall<"Redo">;
  readonly "link": MessageCall<"Link">;
  readonly "pasteLink": MessageCall<"Paste a link...">;
  readonly "applyLink": MessageCall<"Apply link">;
  readonly "openLink": MessageCall<"Open in new window">;
  readonly "removeLink": MessageCall<"Remove link">;
  readonly "highlight": MessageCall<"Highlight">;
  readonly "highlightText": MessageCall<"Highlight text">;
  readonly "highlightColors": MessageCall<"Highlight colors">;
  readonly "highlightColor": MessageCall<"{color} highlight color">;
  readonly "toggleHighlight": MessageCall<"Toggle highlight ({color})">;
  readonly "removeHighlight": MessageCall<"Remove highlight">;
  readonly "colorDefault": MessageCall<"Default background">;
  readonly "colorGray": MessageCall<"Gray background">;
  readonly "colorBrown": MessageCall<"Brown background">;
  readonly "colorOrange": MessageCall<"Orange background">;
  readonly "colorYellow": MessageCall<"Yellow background">;
  readonly "colorGreen": MessageCall<"Green background">;
  readonly "colorBlue": MessageCall<"Blue background">;
  readonly "colorPurple": MessageCall<"Purple background">;
  readonly "colorPink": MessageCall<"Pink background">;
  readonly "colorRed": MessageCall<"Red background">;
  readonly "copyMarkdown": MessageCall<"Copy as Markdown">;
  readonly "contentArea": MessageCall<"Main content area, start typing to enter text.">;
  readonly "back": MessageCall<"Back">;
  readonly "columns": MessageCall<"Columns">;
  readonly "rows": MessageCall<"Rows">;
  readonly "tableOptions": MessageCall<"Table options">;
  readonly "selectTableCell": MessageCall<"Select a table cell first">;
  readonly "insertColumnBefore": MessageCall<"Insert column before">;
  readonly "insertColumnAfter": MessageCall<"Insert column after">;
  readonly "deleteColumn": MessageCall<"Delete column">;
  readonly "insertRowAbove": MessageCall<"Insert row above">;
  readonly "insertRowBelow": MessageCall<"Insert row below">;
  readonly "deleteRow": MessageCall<"Delete row">;
  readonly "deleteTable": MessageCall<"Delete table">;
  readonly "clickToUpload": MessageCall<"Click to upload">;
  readonly "dropToUpload": MessageCall<"<em>Click to upload</em> or drag and drop">;
  readonly "uploadLimits": MessageCall<"Maximum {count, plural, one {# file} other {# files}}, {size, number}MB each.">;
  readonly "uploadNew": MessageCall<"Upload New">;
  readonly "chooseLibrary": MessageCall<"Choose from Library">;
  readonly "uploadingFiles": MessageCall<"Uploading {count, number} files">;
  readonly "clearAll": MessageCall<"Clear All">;
  readonly "removeFile": MessageCall<"Remove file">;
  readonly "bytes": MessageCall<"{count, number} Bytes">;
  readonly "selectedImage": MessageCall<"Selected image">;
  readonly "mediaLibrary": MessageCall<"Choose from Media Library">;
  readonly "searchMedia": MessageCall<"Search by filename or alt text...">;
  readonly "noMatchingMedia": MessageCall<"No media found matching your search">;
  readonly "noMedia": MessageCall<"No media files available">;
  readonly "previous": MessageCall<"Previous">;
  readonly "next": MessageCall<"Next">;
  readonly "page": MessageCall<"Page {page, number}">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "errorMark": MessageCall<"Could not change the text format">;
  readonly "errorHeading": MessageCall<"Could not change the heading">;
  readonly "errorList": MessageCall<"Could not change the list">;
  readonly "errorBlockquote": MessageCall<"Could not change the blockquote">;
  readonly "errorCodeBlock": MessageCall<"Could not change the code block">;
  readonly "errorHorizontalRule": MessageCall<"Could not insert the horizontal rule">;
  readonly "errorAlert": MessageCall<"Could not insert the alert block">;
  readonly "errorTable": MessageCall<"Could not insert the table">;
  readonly "errorImageBlock": MessageCall<"Could not insert the image block">;
  readonly "errorTextAlign": MessageCall<"Could not change the text alignment">;
  readonly "errorUndo": MessageCall<"Could not undo the change">;
  readonly "errorRedo": MessageCall<"Could not redo the change">;
  readonly "errorRemoveHighlight": MessageCall<"Could not remove the highlight">;
  readonly "errorHighlight": MessageCall<"Could not change the highlight">;
  readonly "errorLink": MessageCall<"Could not set the link">;
  readonly "errorRemoveLink": MessageCall<"Could not remove the link">;
  readonly "errorInvalidLink": MessageCall<"The link URL is invalid">;
  readonly "errorAddColumn": MessageCall<"Could not add the column">;
  readonly "errorDeleteColumn": MessageCall<"Could not delete the column">;
  readonly "errorAddRow": MessageCall<"Could not add the row">;
  readonly "errorDeleteRow": MessageCall<"Could not delete the row">;
  readonly "errorDeleteTable": MessageCall<"Could not delete the table">;
  readonly "errorAlertVariant": MessageCall<"Could not change the alert style">;
  readonly "errorAlertUpdate": MessageCall<"Could not update the alert">;
  readonly "errorCodeLanguage": MessageCall<"Could not change the code language">;
  readonly "errorCopyMarkdown": MessageCall<"Could not copy Markdown">;
  readonly "errorContent": MessageCall<"Could not load the editor content">;
  readonly "errorImage": MessageCall<"Could not insert the image">;
  readonly "errorUpload": MessageCall<"Image upload failed">;
  readonly "errorLoadMedia": MessageCall<"Failed to load media">;
  readonly "errorFileSize": MessageCall<"File size exceeds maximum allowed ({size, number}MB)">;
  readonly "errorFileLimit": MessageCall<"Maximum {count, plural, one {# file} other {# files}} allowed">;
  readonly "errorNoFiles": MessageCall<"No files to upload">;
  readonly "errorNoFileSelected": MessageCall<"No file selected">;
  readonly "errorPasteMarkdown": MessageCall<"Could not paste Markdown">;
  readonly "toolbar": MessageCall<"toolbar">;
  readonly "errorFileType": MessageCall<"Choose an image file.">;
  readonly "retryUpload": MessageCall<"Retry failed uploads">;
  readonly "insertUploaded": MessageCall<"Insert uploaded images">;
  readonly "retryLoadMedia": MessageCall<"Retry loading media">;
}

export interface ClientAdminFeedbackInboxMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["FeedbackInbox"]> {
  readonly "filters": MessageCall<"Feedback filters">;
  readonly "applyFilters": MessageCall<"Apply filters">;
  readonly "detail": MessageCall<"Feedback details">;
  readonly "title": MessageCall<"Feedback">;
  readonly "description": MessageCall<"Read original submissions and explicitly mark them handled or reopen them.">;
  readonly "all": MessageCall<"All">;
  readonly "new": MessageCall<"New">;
  readonly "handled": MessageCall<"Handled">;
  readonly "web_form": MessageCall<"Web form">;
  readonly "public_api": MessageCall<"Public API">;
  readonly "state": MessageCall<"Status">;
  readonly "source": MessageCall<"Source">;
  readonly "createdAt": MessageCall<"Submitted">;
  readonly "message": MessageCall<"Feedback">;
  readonly "submitter": MessageCall<"Account at submission">;
  readonly "anonymous": MessageCall<"Anonymous / account removed">;
  readonly "contactEmail": MessageCall<"Contact email (unverified)">;
  readonly "noEmail": MessageCall<"Not provided">;
  readonly "sourcePath": MessageCall<"Reported path">;
  readonly "locale": MessageCall<"Language">;
  readonly "handledBy": MessageCall<"Handled by">;
  readonly "handledAt": MessageCall<"Handled at">;
  readonly "markHandled": MessageCall<"Mark handled">;
  readonly "reopen": MessageCall<"Reopen">;
  readonly "saved": MessageCall<"Handling updated">;
  readonly "empty": MessageCall<"No feedback found.">;
  readonly "previous": MessageCall<"Previous">;
  readonly "next": MessageCall<"Next">;
  readonly "page": MessageCall<"Page {page, number} · {count, number} submissions">;
  readonly "back": MessageCall<"Back to feedback">;
  readonly "open": MessageCall<"Open submission">;
  readonly "errorNotFound": MessageCall<"This feedback no longer exists.">;
  readonly "errorConflict": MessageCall<"Another administrator changed this feedback. Refresh and review it before trying again.">;
  readonly "contactTitle": MessageCall<"Contact the submitter">;
  readonly "contactDescription": MessageCall<"Choose one channel. Contacting does not change feedback handling. The content is stored by the chosen channel.">;
  readonly "emailChannel": MessageCall<"Email">;
  readonly "notificationChannel": MessageCall<"In-app notification">;
  readonly "subject": MessageCall<"Subject / title">;
  readonly "contactText": MessageCall<"Message">;
  readonly "contactSend": MessageCall<"Contact submitter">;
  readonly "contactRecover": MessageCall<"Query original result">;
  readonly "contactNew": MessageCall<"Start a new contact">;
  readonly "contactNewWarning": MessageCall<"An earlier contact may already have been accepted. Start another only if you intend to contact this person again.">;
  readonly "feedback_email_missing": MessageCall<"No email was provided with this feedback.">;
  readonly "feedback_user_missing": MessageCall<"No original account is available for this feedback.">;
  readonly "contactNotFound": MessageCall<"This contact record does not exist.">;
  readonly "contactConflict": MessageCall<"This contact key belongs to another feedback, channel or administrator.">;
  readonly "contactAccepted": MessageCall<"Accepted by the selected channel. This is not proof of delivery or reading.">;
  readonly "contactUnconfirmed": MessageCall<"Acceptance is unconfirmed. Keep this key and query the original result.">;
  readonly "contactRejected": MessageCall<"The selected channel refused this attempt.">;
  readonly "contactReplayed": MessageCall<"Recovered the original acceptance. The content in this attempt was not submitted or compared.">;
  readonly "contactHistory": MessageCall<"Contact records">;
  readonly "contactEmpty": MessageCall<"No contact has been attempted.">;
  readonly "contactTarget": MessageCall<"Open original channel record">;
  readonly "contactRetired": MessageCall<"The original email content has expired. The original acceptance is preserved.">;
  readonly "contactTargetMissing": MessageCall<"The target is no longer available. The saved acceptance remains; no new message was published.">;
  readonly "contactTargetUnavailable": MessageCall<"The channel result is temporarily unreadable.">;
  readonly "contactExpired": MessageCall<"This original request has expired. It may have been accepted before; do not retry with a fresh time.">;
  readonly "contactNoChannels": MessageCall<"No contact target is available. You can still handle this feedback.">;
  readonly "contactOutcome": MessageCall<"Channel status">;
  readonly "contactRead": MessageCall<"Check channel result">;
}

export interface ClientAdminFeedbackMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Feedback"]> {
  readonly "blockedPatternExists": MessageCall<"This pattern is already blocked: {pattern}">;
  readonly "blockedEntryCreateFailed": MessageCall<"The blocklist entry could not be created.">;
  readonly "blockedEntryNotFound": MessageCall<"No blocklist entry exists with that id.">;
  readonly "userNotFound": MessageCall<"User not found">;
  readonly "cannotBanAdmin": MessageCall<"This account is an admin. Change its role to `user` before banning it.">;
  readonly "invalidInternalScopes": MessageCall<"Not an internal scope: {scopes}">;
  readonly "mediaStorageNotConfigured": MessageCall<"R2 bucket not configured">;
  readonly "mediaInUse": MessageCall<"Cannot delete media: it is used in {count, plural, one {# entry} other {# entries}}">;
}

export interface ClientAdminIconErrorsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["IconErrors"]> {
  readonly "serviceUnreachable": MessageCall<"The icon service could not be reached.">;
  readonly "serviceError": MessageCall<"The icon service returned an error.">;
  readonly "iconsUnavailable": MessageCall<"We cannot use these icons: {icons}.">;
  readonly "markupTooLong": MessageCall<"Icon markup rejected: longer than {max, number} characters">;
  readonly "unsupportedContent": MessageCall<"Icon markup rejected: contains a comment, a processing instruction, or CDATA">;
  readonly "unreadableMarkup": MessageCall<"Icon markup rejected: contains markup this parser could not read">;
  readonly "elementNotAllowed": MessageCall<"Icon markup rejected: <{element}> is not an allowed element">;
  readonly "eventHandler": MessageCall<"Icon markup rejected: \"{attribute}\" is an event handler">;
  readonly "unsafeAttributeValue": MessageCall<"Icon markup rejected: \"{attribute}\" carries a value we do not inline">;
  readonly "referenceNotDefined": MessageCall<"Icon markup rejected: \"{attribute}\" references \"{reference}\", which is not defined inside the icon">;
  readonly "unreadableReference": MessageCall<"Icon markup rejected: \"{attribute}\" carries a reference we could not read">;
  readonly "uploadTooLarge": MessageCall<"That SVG is larger than {max, number} characters.">;
  readonly "notSvgDocument": MessageCall<"That file is not an SVG document.">;
  readonly "invalidIconKey": MessageCall<"\"{key}\" is not an icon we can use.">;
  readonly "uploadDetached": MessageCall<"The uploaded icon \"{key}\" is no longer attached. Upload it again on that row.">;
}

export interface ClientAdminMailInboxMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["MailInbox"]> {
  readonly "inbox": MessageCall<"Inbox">;
  readonly "collections": MessageCall<"Mail collections">;
  readonly "filters": MessageCall<"Conversation filters">;
  readonly "title": MessageCall<"Mailbox">;
  readonly "description": MessageCall<"Support conversations, original messages and attachments.">;
  readonly "all": MessageCall<"All conversations">;
  readonly "attention": MessageCall<"Needs attention">;
  readonly "empty": MessageCall<"No conversations yet.">;
  readonly "subject": MessageCall<"Subject">;
  readonly "contact": MessageCall<"Contact">;
  readonly "activity": MessageCall<"Last activity">;
  readonly "noSubject": MessageCall<"No subject">;
  readonly "unknownContact": MessageCall<"Unknown sender">;
  readonly "next": MessageCall<"Next page">;
  readonly "back": MessageCall<"Back to mailbox">;
  readonly "conversation": MessageCall<"Conversation">;
  readonly "inbound": MessageCall<"Incoming">;
  readonly "outbound": MessageCall<"Outgoing">;
  readonly "received": MessageCall<"Received">;
  readonly "envelopeFrom": MessageCall<"Envelope sender">;
  readonly "envelopeTo": MessageCall<"Envelope recipient">;
  readonly "headerFrom": MessageCall<"From header">;
  readonly "replyAddress": MessageCall<"Reply address">;
  readonly "recipient": MessageCall<"Recipient">;
  readonly "unavailable": MessageCall<"Unavailable">;
  readonly "matchedUser": MessageCall<"Matched account: {userId}. Email match is an association only; it does not authenticate the sender.">;
  readonly "differentReply": MessageCall<"The reply address differs from the From header. Check it before replying.">;
  readonly "raw": MessageCall<"Download original (.eml)">;
  readonly "attachment": MessageCall<"Download attachment">;
  readonly "attachments": MessageCall<"Attachments">;
  readonly "noText": MessageCall<"This message has no plain-text body. Download the original to inspect its content.">;
  readonly "pending": MessageCall<"The original is saved. Body and attachments are still being parsed.">;
  readonly "parseFailed": MessageCall<"Parsing failed or exceeded its limits. Download the original; the attachment list is incomplete.">;
  readonly "purging": MessageCall<"Message content is being removed.">;
  readonly "expired": MessageCall<"Message content has expired.">;
  readonly "submission": MessageCall<"Submission: {state}">;
  readonly "delivery": MessageCall<"Delivery: {state}">;
  readonly "providerId": MessageCall<"Provider ID: {id}">;
  readonly "emptyConversation": MessageCall<"This conversation no longer contains messages.">;
}

export interface ClientAdminMailOperationsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["MailOperations"]> {
  readonly "maintenance": MessageCall<"Stored message actions">;
  readonly "title": MessageCall<"Mail operations">;
  readonly "description": MessageCall<"Inspect readiness and recover stored email work.">;
  readonly "messageId": MessageCall<"Message ID">;
  readonly "retryParse": MessageCall<"Retry parsing">;
  readonly "retrySend": MessageCall<"Retry known failed send">;
  readonly "remove": MessageCall<"Remove message content">;
  readonly "deletion": MessageCall<"Removes retained bytes while preserving acceptance facts. Unresolved support sends are protected.">;
  readonly "scheduled": MessageCall<"Recovery scheduled">;
  readonly "refused": MessageCall<"This operation is unsafe or no longer available. No send was started.">;
  readonly "expired": MessageCall<"Content removed; the original request cannot create another email.">;
  readonly "error": MessageCall<"Unable to complete the operation">;
  readonly "present": MessageCall<"Present">;
  readonly "missing": MessageCall<"Missing">;
  readonly "invalid": MessageCall<"Invalid">;
  readonly "unverified": MessageCall<"Not verified remotely">;
  readonly "verified": MessageCall<"Verified">;
  readonly "failed": MessageCall<"Failed">;
  readonly "local-simulation": MessageCall<"Local simulation">;
  readonly "remote-capable": MessageCall<"Remote sending possible">;
  readonly "from": MessageCall<"Sending address">;
  readonly "support-reply-address": MessageCall<"Support reply address">;
  readonly "email-binding": MessageCall<"Email binding">;
  readonly "r2-binding": MessageCall<"Private content storage">;
  readonly "queue-binding": MessageCall<"Work queue">;
  readonly "sending-domain": MessageCall<"Sending domain">;
  readonly "routing-rule": MessageCall<"Inbound routing">;
  readonly "subaddressing": MessageCall<"Reply token routing">;
  readonly "event-subscription": MessageCall<"Delivery event subscription">;
  readonly "parse": MessageCall<"Parsing failures">;
  readonly "notAccepted": MessageCall<"Not accepted">;
  readonly "unknown": MessageCall<"Unknown send results">;
  readonly "provider": MessageCall<"Open Cloudflare email">;
  readonly "remoteNotice": MessageCall<"These local checks do not verify remote DNS, routing or delivery. The support reply address must route to this Worker and accept plus-addressed replies.">;
  readonly "confirm": MessageCall<"Remove retained content?">;
  readonly "cancel": MessageCall<"Cancel">;
}

export interface ClientAdminMailOutboundvaluesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["MailOutbound"]["values"]> {
  readonly "email-verification": MessageCall<"Email verification">;
  readonly "password-reset": MessageCall<"Password reset">;
  readonly "team-invitation": MessageCall<"Team invitation">;
  readonly "ban-notice": MessageCall<"Suspension notice">;
  readonly "unban-notice": MessageCall<"Restoration notice">;
  readonly "support-contact": MessageCall<"Support contact">;
  readonly "support-reply": MessageCall<"Support reply">;
  readonly "pending": MessageCall<"Pending">;
  readonly "sending": MessageCall<"Sending">;
  readonly "accepted": MessageCall<"Accepted">;
  readonly "not-accepted": MessageCall<"Not accepted">;
  readonly "unknown": MessageCall<"Result unknown">;
  readonly "simulated": MessageCall<"Local simulation">;
  readonly "unobserved": MessageCall<"Unobserved">;
  readonly "deferred": MessageCall<"Deferred">;
  readonly "delivered": MessageCall<"Delivered">;
  readonly "bounced": MessageCall<"Bounced">;
  readonly "failed": MessageCall<"Failed">;
  readonly "rejected": MessageCall<"Rejected">;
  readonly "conflicting": MessageCall<"Conflicting events">;
  readonly "dispatched": MessageCall<"Dispatched">;
}

export interface ClientAdminMailOutboundMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["MailOutbound"]> {
  readonly "retired": MessageCall<"The original email content has expired. Its acceptance is preserved.">;
  readonly "acceptanceNotice": MessageCall<"Acceptance records the request. Check submission and delivery separately; it does not prove delivery or reading.">;
  readonly "notConfirmed": MessageCall<"The original result is not confirmed. Keep this draft and its request key; absence of a record does not prove that no email was sent.">;
  readonly "back": MessageCall<"Back to previous view">;
  readonly "operations": MessageCall<"Mail operations">;
  readonly "all": MessageCall<"All">;
  readonly "values": ClientAdminMailOutboundvaluesMessages;
  readonly "title": MessageCall<"Mail">;
  readonly "compose": MessageCall<"Compose">;
  readonly "sent": MessageCall<"Sent mail">;
  readonly "recipient": MessageCall<"Recipient email">;
  readonly "userId": MessageCall<"User ID">;
  readonly "subject": MessageCall<"Subject">;
  readonly "text": MessageCall<"Message">;
  readonly "send": MessageCall<"Send">;
  readonly "sending": MessageCall<"Sending…">;
  readonly "recover": MessageCall<"Recover request">;
  readonly "accepted": MessageCall<"Accepted">;
  readonly "pending": MessageCall<"Pending">;
  readonly "unknown": MessageCall<"Result unknown">;
  readonly "simulated": MessageCall<"Local simulation">;
  readonly "empty": MessageCall<"No messages">;
  readonly "type": MessageCall<"Type">;
  readonly "submission": MessageCall<"Submission">;
  readonly "delivery": MessageCall<"Delivery">;
  readonly "createdAt": MessageCall<"Created">;
  readonly "queue": MessageCall<"Queue">;
  readonly "providerMessageId": MessageCall<"Provider message ID">;
  readonly "failureCode": MessageCall<"Failure code">;
  readonly "next": MessageCall<"Next">;
  readonly "previous": MessageCall<"Previous">;
  readonly "attempts": MessageCall<"Attempts">;
  readonly "error": MessageCall<"Unable to complete the request">;
  readonly "newMessage": MessageCall<"New message">;
}

export interface ClientAdminOAuthAppsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["OAuthApps"]> {
  readonly "metaTitle": MessageCall<"OAuth apps | Admin">;
  readonly "breadcrumbAdmin": MessageCall<"Admin">;
  readonly "breadcrumbOAuthApps": MessageCall<"OAuth apps">;
  readonly "metaDescription": MessageCall<"Review, verify, and delete registered OAuth clients">;
  readonly "title": MessageCall<"OAuth apps">;
  readonly "description": MessageCall<"Review each client ID independently; matching names or redirects are never merged or trusted automatically. Metadata-document and operator-issued identities are preferred for stable integrations. Verified dynamic registrations are renewed while they remain approved.">;
  readonly "columnName": MessageCall<"Name">;
  readonly "columnClientId": MessageCall<"Client ID">;
  readonly "columnSource": MessageCall<"Source">;
  readonly "columnVerified": MessageCall<"Status">;
  readonly "columnCreated": MessageCall<"Created">;
  readonly "columnLastRenewed": MessageCall<"Last renewed">;
  readonly "sourceCimd": MessageCall<"Metadata document (preferred)">;
  readonly "sourceDcr": MessageCall<"Dynamic registration (fallback)">;
  readonly "sourcePortal": MessageCall<"Operator-issued (preferred)">;
  readonly "sourceUnknown": MessageCall<"Legacy / unknown">;
  readonly "verified": MessageCall<"Verified">;
  readonly "unverified": MessageCall<"Unverified">;
  readonly "unnamed": MessageCall<"Unnamed app">;
  readonly "never": MessageCall<"Never">;
  readonly "notApplicable": MessageCall<"Not applicable">;
  readonly "actions": MessageCall<"Actions">;
  readonly "openMenu": MessageCall<"Open menu">;
  readonly "copyClientId": MessageCall<"Copy client ID">;
  readonly "verifyAction": MessageCall<"Mark as verified">;
  readonly "unverifyAction": MessageCall<"Remove verification">;
  readonly "deleteAction": MessageCall<"Delete app and revoke grants">;
  readonly "loading": MessageCall<"Loading...">;
  readonly "loadError": MessageCall<"Failed to load OAuth apps">;
  readonly "empty": MessageCall<"No OAuth apps found">;
  readonly "itemSingular": MessageCall<"app">;
  readonly "itemPlural": MessageCall<"apps">;
  readonly "toastVerifySuccess": MessageCall<"Verification updated">;
  readonly "toastVerifyError": MessageCall<"Failed to update verification">;
  readonly "toastDeleteSuccess": MessageCall<"App deleted and grants revoked">;
  readonly "toastDeleteError": MessageCall<"Failed to delete the app">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "retry": MessageCall<"Retry">;
  readonly "verificationMeaning": MessageCall<"Verification controls the scope tier shown during consent. Verified dynamic registrations can renew; names and redirect addresses do not establish trust.">;
  readonly "verifyConsequence": MessageCall<"This client will be offered the verified scope tier at consent. A verified dynamic registration can renew while approval remains active. Existing tokens are not expanded.">;
  readonly "unverifyConsequence": MessageCall<"Future consent uses the unverified scope tier. Dynamic registration renewal is no longer approved. Existing tokens are not revoked by this change.">;
  readonly "deleteConsequence": MessageCall<"Deletes this client and revokes every grant and token belonging to it, across all users. This cannot be undone.">;
}

export interface ClientAdminOperationsApiMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["Api"]> {
  readonly "metaTitle": MessageCall<"Internal API">;
  readonly "metaDescription": MessageCall<"The internal admin REST API and MCP server, and the keys that reach them.">;
  readonly "siteTitle": MessageCall<"{siteName} internal admin API">;
  readonly "description": MessageCall<"The internal REST API and MCP server. Both authenticate with an internal API key or an OAuth access token that carries an <scope>admin:*</scope> scope, and both re-check the admin role on every request.">;
  readonly "discovery": MessageCall<"Neither endpoint is advertised anywhere a client can discover it. Point an agent at the MCP URL with an internal key as its bearer token.">;
  readonly "documentTitle": MessageCall<"OpenAPI document for AI agents">;
  readonly "documentDescription": MessageCall<"The operations of this surface are described once, in the machine-readable document. Hand that document to an agent instead of reading it here.">;
  readonly "documentAccess": MessageCall<"The URL returns the internal OpenAPI 3.1 document. It works while you are logged in as an admin, so you can open it in the browser and save it.">;
  readonly "documentUsage": MessageCall<"For an agent, create an internal API key above. Then either point an MCP client at the MCP URL with the key as its bearer token — the tools come from this same document — or give the agent the document and the REST base URL, and have it send <authorization>Authorization: Bearer</authorization> on every call. For example:">;
  readonly "keyWarning": MessageCall<"The endpoint is not advertised anywhere. Do not paste the key into a shared prompt.">;
  readonly "scopeRead": MessageCall<"Read internal administrative data across every account on this deployment.">;
  readonly "scopeWrite": MessageCall<"Perform internal administrative operations across every account on this deployment.">;
  readonly "keysTitle": MessageCall<"Internal keys">;
  readonly "keysDescription": MessageCall<"Keys on your own account that carry an internal scope. They are deliberately absent from your account settings and from the public API's key listing, so this is the only place you can see or revoke them. Demoting a user revokes theirs automatically. An agent signed in through OAuth is a grant, not a key — those are in the card below.">;
  readonly "noKeys": MessageCall<"No internal keys yet.">;
  readonly "revokeError": MessageCall<"Could not revoke the key.">;
  readonly "revoked": MessageCall<"Key revoked.">;
  readonly "created": MessageCall<"Created {date}">;
  readonly "lastUsed": MessageCall<"Last used {date}">;
  readonly "neverUsed": MessageCall<"Never used">;
  readonly "expires": MessageCall<"Expires {date}">;
  readonly "noExpiry": MessageCall<"No expiry">;
  readonly "revoke": MessageCall<"Revoke">;
  readonly "revoking": MessageCall<"Revoking…">;
  readonly "revokeTitle": MessageCall<"Revoke this internal key?">;
  readonly "revokeDescription": MessageCall<"Any agent using it stops working immediately. This cannot be undone.">;
  readonly "grantsTitle": MessageCall<"Agent apps with internal access">;
  readonly "grantsDescription": MessageCall<"Apps you signed in through the consent screen that hold an <scope>admin:*</scope> scope. They also appear under Settings → API & MCP with your ordinary connections; this card is the one that shows only the administrative ones. To see another user's, open them from the Users page.">;
  readonly "noGrants": MessageCall<"No agent app holds an internal scope. Signing one in through the consent screen puts it here.">;
  readonly "grantRevokeError": MessageCall<"Could not revoke this app.">;
  readonly "grantRevoked": MessageCall<"Access revoked.">;
  readonly "verified": MessageCall<"Verified">;
  readonly "unverified": MessageCall<"Unverified">;
  readonly "approved": MessageCall<"Approved {date}">;
  readonly "approvalUnknown": MessageCall<"Approval date unknown">;
  readonly "grantRevokeTitle": MessageCall<"Revoke this app's access?">;
  readonly "grantRevokeDescription": MessageCall<"Its tokens stop working immediately and it will have to sign in again. This cannot be undone.">;
  readonly "createTrigger": MessageCall<"Create internal key">;
  readonly "createError": MessageCall<"Could not create the key.">;
  readonly "createdToast": MessageCall<"Internal key created.">;
  readonly "createTitle": MessageCall<"Create an internal key">;
  readonly "createDescription": MessageCall<"The only way to put an <scope>admin:*</scope> scope on an API key. Account settings never offer these scopes, and this key will not appear there either. The OAuth consent screen offers them only to a live admin approving a verified client — that path makes a grant, not a key. Every request also re-checks that you still hold the admin role.">;
  readonly "name": MessageCall<"Name">;
  readonly "namePlaceholder": MessageCall<"Ops runbook agent">;
  readonly "internalScopes": MessageCall<"Internal scopes">;
  readonly "expiry": MessageCall<"Expiry">;
  readonly "neverExpires": MessageCall<"Never expires">;
  readonly "days": MessageCall<"{days, number} days">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "createKey": MessageCall<"Create key">;
  readonly "secretTitle": MessageCall<"Copy this key now">;
  readonly "secretDescription": MessageCall<"It is shown once and is never recoverable. It reaches the internal endpoints below and nothing else.">;
  readonly "secretUsage": MessageCall<"Send it as <authorization>Authorization: Bearer</authorization>. Neither endpoint is advertised in the OpenAPI document, the API catalog, or llms.txt.">;
  readonly "endpointsTitle": MessageCall<"Internal endpoints">;
  readonly "createdAt": MessageCall<"Created">;
  readonly "lastUsedAt": MessageCall<"Last used">;
  readonly "expiresAt": MessageCall<"Expires">;
  readonly "approvedAt": MessageCall<"Approved">;
  readonly "clientId": MessageCall<"Client ID">;
  readonly "copyKey": MessageCall<"Copy key">;
  readonly "done": MessageCall<"Done">;
}

export interface ClientAdminOperationsDebugMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["Debug"]> {
  readonly "metaTitle": MessageCall<"Environment Debug | Admin">;
  readonly "metaDescription": MessageCall<"Dump runtime environment variables">;
  readonly "title": MessageCall<"Environment Debug">;
  readonly "breadcrumb": MessageCall<"Debug">;
  readonly "description": MessageCall<"Runtime Worker env bindings and process environment variables. Cache purge tools live under System.">;
  readonly "hideValue": MessageCall<"Hide value for {label}">;
  readonly "revealValue": MessageCall<"Reveal value for {label}">;
}

export interface ClientAdminOperationsJobsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["Jobs"]> {
  readonly "metaTitle": MessageCall<"Scheduled Jobs | Admin">;
  readonly "metaDescription": MessageCall<"Inspect scheduled jobs stored in D1 and Cloudflare Queues">;
  readonly "title": MessageCall<"Scheduled Jobs">;
  readonly "description": MessageCall<"Inspect deferred scheduler payloads in D1 and messages waiting in the Cloudflare scheduler queue.">;
  readonly "type": MessageCall<"Type">;
  readonly "dedupeKey": MessageCall<"Dedupe Key">;
  readonly "runAt": MessageCall<"Run At">;
  readonly "status": MessageCall<"Status">;
  readonly "due": MessageCall<"Due">;
  readonly "scheduled": MessageCall<"Scheduled">;
  readonly "payload": MessageCall<"Payload">;
  readonly "message": MessageCall<"Message">;
  readonly "published": MessageCall<"Published">;
  readonly "attempts": MessageCall<"Attempts">;
  readonly "metadata": MessageCall<"Metadata">;
  readonly "previewNotConfigured": MessageCall<"Cloudflare Queue preview is not configured">;
  readonly "configHelp": MessageCall<"Add <names></names> to the Worker environment. The API token needs Queues read access.">;
  readonly "previewUnavailable": MessageCall<"Cloudflare Queue preview unavailable">;
  readonly "queueNotFound": MessageCall<"No Cloudflare Queue named \"{queueName}\" was found for this account.">;
  readonly "previewError": MessageCall<"Unable to preview Cloudflare Queue messages.">;
  readonly "metricsUnavailable": MessageCall<"Cloudflare Queue metrics unavailable">;
  readonly "missingBinding": MessageCall<"SCHEDULER_QUEUE is not available in the Worker environment.">;
  readonly "metricsError": MessageCall<"Unable to load scheduler queue metrics.">;
  readonly "backlogMessages": MessageCall<"Backlog messages">;
  readonly "backlogSize": MessageCall<"Backlog size">;
  readonly "oldestMessage": MessageCall<"Oldest message">;
  readonly "none": MessageCall<"None">;
  readonly "d1Title": MessageCall<"D1 pending delivery records">;
  readonly "d1Description": MessageCall<"Jobs persisted because they are outside the Cloudflare Queue delay window.">;
  readonly "jobSingular": MessageCall<"job">;
  readonly "jobPlural": MessageCall<"jobs">;
  readonly "queueTitle": MessageCall<"Cloudflare Queue">;
  readonly "queueDescription": MessageCall<"Previewed messages from {queueName}. Preview does not lease or acknowledge messages.">;
  readonly "messageSingular": MessageCall<"message">;
  readonly "messagePlural": MessageCall<"messages">;
  readonly "d1Scope": MessageCall<"Read {count, number} records, ordered by scheduled time, up to {limit, number}. This is a bounded pending-delivery view, not execution history or the full Queue backlog.">;
  readonly "previewScope": MessageCall<"Sample contains {count, number} messages, up to {limit, number} per preview. Pagination covers only this sample; backlog metrics are a separate source.">;
  readonly "noPendingJobs": MessageCall<"No pending D1 records in this read.">;
  readonly "noPreviewMessages": MessageCall<"No messages returned in this Queue preview.">;
}

export interface ClientAdminOperationsSystemActionsrebuildAllMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Actions"]["rebuildAll"]> {
  readonly "title": MessageCall<"Rebuild All Search Indexes">;
  readonly "description": MessageCall<"Rebuilds search indexes for all searchable collections. Run this after bulk content changes.">;
  readonly "confirmTitle": MessageCall<"Rebuild all search indexes?">;
  readonly "confirmDescription": MessageCall<"This rebuilds search indexes for every searchable collection. It can take a moment after large content updates.">;
}

export interface ClientAdminOperationsSystemActionsclearSearchMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Actions"]["clearSearch"]> {
  readonly "title": MessageCall<"Clear Search Cache">;
  readonly "description": MessageCall<"Removes cached search results for all collections. New queries will re-run against the index.">;
  readonly "confirmTitle": MessageCall<"Clear search cache for all collections?">;
  readonly "confirmDescription": MessageCall<"Cached search results will be removed. The next searches will read fresh data from the indexes.">;
}

export interface ClientAdminOperationsSystemActionsclearCmsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Actions"]["clearCms"]> {
  readonly "title": MessageCall<"Clear CMS Cache">;
  readonly "description": MessageCall<"Revalidates cached CMS content. Pages will re-fetch from the database on the next request.">;
  readonly "confirmTitle": MessageCall<"Clear all CMS cache?">;
  readonly "confirmDescription": MessageCall<"Cached CMS content will be revalidated. Traffic may briefly hit the database until caches warm again.">;
}

export interface ClientAdminOperationsSystemActionspurgeVinextMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Actions"]["purgeVinext"]> {
  readonly "title": MessageCall<"Purge Vinext KV Cache">;
  readonly "description": MessageCall<"Deletes every Vinext data-cache and Markdown page-cache key in KV. Cache entries rebuild on demand.">;
  readonly "confirmTitle": MessageCall<"Purge the Vinext and Markdown KV caches?">;
  readonly "confirmDescription": MessageCall<"This permanently deletes every KV key matching {vinextPrefix}* or {markdownPrefix}*. Cached pages and data will be rebuilt as they are requested.">;
}

export interface ClientAdminOperationsSystemActionspurgeWorkersMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Actions"]["purgeWorkers"]> {
  readonly "title": MessageCall<"Purge Workers CDN Cache">;
  readonly "description": MessageCall<"Purges Workers Caching only: sitemap, robots, llms.txt, OpenGraph cards, /markdown/*, docs search, and the OpenAPI document. Never the stored HTML pages, never KV.">;
  readonly "confirmTitle": MessageCall<"Purge the entire Workers CDN cache?">;
  readonly "confirmDescription": MessageCall<"This invalidates every machine response Workers Caching holds for this zone — the sitemap, robots.txt, llms.txt, the OpenGraph cards, /markdown/* and the .md twins, the docs search responses, and the OpenAPI document. Those responses miss until they warm again. It does not clear the stored anonymous HTML pages, and it deletes no KV key.">;
}

export interface ClientAdminOperationsSystemActionspurgeHtmlMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Actions"]["purgeHtml"]> {
  readonly "title": MessageCall<"Purge Edge HTML Cache">;
  readonly "description": MessageCall<"Deletes the stored anonymous HTML pages from the Cache API. With the zone purge, every data center; without it, this one, and copies elsewhere expire within {minutes, number} minutes. Never KV, never Workers Caching.">;
  readonly "confirmTitle": MessageCall<"Purge the stored edge HTML pages?">;
  readonly "confirmDescription": MessageCall<"This deletes every stored anonymous page from the Cache API in the data center that runs the purge — with Smart Placement, the one that holds them. With the zone purge configured, it also deletes every stored page in every other location. Without it, a copy in any other location expires within {minutes, number} minutes. Use it after you change a var or a secret. It does not touch KV and it does not touch Workers Caching.">;
}

export interface ClientAdminOperationsSystemActionspurgeCloudflareMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Actions"]["purgeCloudflare"]> {
  readonly "title": MessageCall<"Purge Cloudflare CDN Cache">;
  readonly "description": MessageCall<"Purges the whole zone cache at Cloudflare: every URL the Worker serves, and the Cache API page copies in every data center. Workers Static Assets (/_next/static/*) keep their own cache and stay cached. Global, the same purge the deploy step runs.">;
  readonly "confirmTitle": MessageCall<"Purge the whole Cloudflare zone cache?">;
  readonly "confirmDescription": MessageCall<"This purges the zone cache at every location: every URL the Worker serves, and the stored HTML page copies in every data center. It does not reach the files that Workers Static Assets serves, such as /_next/static/*: those keep their own cache. It is the same purge the deploy workflow runs after a release. Every location refetches from the Worker afterwards, so expect a traffic spike and slower first responses. This action is unavailable until CLOUDFLARE_API_TOKEN with the Cache Purge permission, and the account id, are configured.">;
}

export interface ClientAdminOperationsSystemActionsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Actions"]> {
  readonly "rebuildAll": ClientAdminOperationsSystemActionsrebuildAllMessages;
  readonly "clearSearch": ClientAdminOperationsSystemActionsclearSearchMessages;
  readonly "clearCms": ClientAdminOperationsSystemActionsclearCmsMessages;
  readonly "purgeVinext": ClientAdminOperationsSystemActionspurgeVinextMessages;
  readonly "purgeWorkers": ClientAdminOperationsSystemActionspurgeWorkersMessages;
  readonly "purgeHtml": ClientAdminOperationsSystemActionspurgeHtmlMessages;
  readonly "purgeCloudflare": ClientAdminOperationsSystemActionspurgeCloudflareMessages;
}

export interface ClientAdminOperationsSystemGroupssearchMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Groups"]["search"]> {
  readonly "title": MessageCall<"Search indexes and results">;
  readonly "description": MessageCall<"Rebuild searchable collection indexes or invalidate cached search results.">;
}

export interface ClientAdminOperationsSystemGroupsdataMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Groups"]["data"]> {
  readonly "title": MessageCall<"CMS and application data caches">;
  readonly "description": MessageCall<"Refresh cached content or remove application and Markdown cache entries from KV.">;
}

export interface ClientAdminOperationsSystemGroupsedgeMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Groups"]["edge"]> {
  readonly "title": MessageCall<"Edge HTML and CDN caches">;
  readonly "description": MessageCall<"Check each cache layer and geographic scope before purging. These actions can cause fresh reads and slower first responses.">;
}

export interface ClientAdminOperationsSystemGroupsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]["Groups"]> {
  readonly "search": ClientAdminOperationsSystemGroupssearchMessages;
  readonly "data": ClientAdminOperationsSystemGroupsdataMessages;
  readonly "edge": ClientAdminOperationsSystemGroupsedgeMessages;
}

export interface ClientAdminOperationsSystemMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["System"]> {
  readonly "metaTitle": MessageCall<"System | Admin">;
  readonly "metaDescription": MessageCall<"Run system maintenance tasks for search indexes and caches">;
  readonly "title": MessageCall<"System">;
  readonly "description": MessageCall<"Maintenance tasks for CMS search indexes, data cache, and the CDN caches.">;
  readonly "apiHelp": MessageCall<"The same tasks are available on the internal admin API and MCP server under the \"System\" tag. The operations are listed in the OpenAPI document linked on the <api>Internal API</api> page.">;
  readonly "actionsTitle": MessageCall<"System Actions">;
  readonly "actionsDescription": MessageCall<"Maintenance tasks for CMS search indexes, data cache, stored edge HTML, and the Workers and Cloudflare CDN caches.">;
  readonly "completed": MessageCall<"System maintenance task completed">;
  readonly "failed": MessageCall<"System maintenance task failed">;
  readonly "running": MessageCall<"Running…">;
  readonly "run": MessageCall<"Run">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "confirm": MessageCall<"Confirm">;
  readonly "Actions": ClientAdminOperationsSystemActionsMessages;
  readonly "lastResult": MessageCall<"Latest maintenance result">;
  readonly "Groups": ClientAdminOperationsSystemGroupsMessages;
}

export interface ClientAdminOperationsKeyLedgerMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]["KeyLedger"]> {
  readonly "created": MessageCall<"Created <date></date>">;
  readonly "lastUsed": MessageCall<"Last used <date></date>">;
  readonly "expires": MessageCall<"Expires <date></date>">;
  readonly "never": MessageCall<"never">;
  readonly "neverExpires": MessageCall<"never">;
  readonly "revoke": MessageCall<"Revoke">;
  readonly "revokeTitle": MessageCall<"Revoke API key">;
  readonly "description": MessageCall<"{name} stops working and cannot be restored. Anything using it has to be issued a new key.">;
  readonly "revoking": MessageCall<"Revoking…">;
  readonly "name": MessageCall<"Name / key hint">;
  readonly "subject": MessageCall<"Subject">;
  readonly "createdAt": MessageCall<"Created">;
  readonly "lastUsedAt": MessageCall<"Last used">;
  readonly "expiresAt": MessageCall<"Expires">;
  readonly "scopes": MessageCall<"Scopes">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "revokeError": MessageCall<"Could not revoke the key.">;
}

export interface ClientAdminOperationsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Operations"]> {
  readonly "admin": MessageCall<"Admin">;
  readonly "Api": ClientAdminOperationsApiMessages;
  readonly "Debug": ClientAdminOperationsDebugMessages;
  readonly "Jobs": ClientAdminOperationsJobsMessages;
  readonly "System": ClientAdminOperationsSystemMessages;
  readonly "KeyLedger": ClientAdminOperationsKeyLedgerMessages;
}

export interface ClientAdminResourcesfiltersMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["filters"]> {
  readonly "label": MessageCall<"Filter resources">;
  readonly "search": MessageCall<"Search resources">;
  readonly "placeholder": MessageCall<"Name, purpose, binding or configuration key">;
  readonly "provider": MessageCall<"Platform">;
  readonly "category": MessageCall<"Purpose">;
  readonly "allProviders": MessageCall<"All platforms">;
  readonly "allCategories": MessageCall<"All purposes">;
  readonly "reset": MessageCall<"Clear filters">;
}

export interface ClientAdminResourcesprovidersMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["providers"]> {
  readonly "cloudflare": MessageCall<"Cloudflare">;
  readonly "stripe": MessageCall<"Stripe">;
  readonly "google": MessageCall<"Google">;
  readonly "github": MessageCall<"GitHub">;
}

export interface ClientAdminResourcescategoriesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["categories"]> {
  readonly "infrastructure": MessageCall<"Infrastructure">;
  readonly "billing": MessageCall<"Billing">;
  readonly "analytics": MessageCall<"Analytics">;
  readonly "identity": MessageCall<"Identity">;
  readonly "deployment": MessageCall<"Deployment">;
}

export interface ClientAdminResourcesscopesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["scopes"]> {
  readonly "resource": MessageCall<"Resource entry">;
  readonly "service": MessageCall<"Platform entry">;
}

export interface ClientAdminResourcesmodesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["modes"]> {
  readonly "test": MessageCall<"Test mode">;
  readonly "live": MessageCall<"Live mode">;
}

export interface ClientAdminResourcesactionsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["actions"]> {
  readonly "overview": MessageCall<"Overview">;
  readonly "logs": MessageCall<"Logs">;
  readonly "settings": MessageCall<"Settings">;
  readonly "prices": MessageCall<"Prices">;
  readonly "webhooks": MessageCall<"Webhooks">;
  readonly "reports": MessageCall<"Reports">;
  readonly "performance": MessageCall<"Performance">;
  readonly "credentials": MessageCall<"Credentials">;
  readonly "actions": MessageCall<"Workflows">;
}

export interface ClientAdminResourceskindsworkerMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["worker"]> {
  readonly "name": MessageCall<"Worker">;
  readonly "purpose": MessageCall<"Runs the application and handles requests at the edge.">;
}

export interface ClientAdminResourceskindsdnsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["dns"]> {
  readonly "name": MessageCall<"DNS">;
  readonly "purpose": MessageCall<"Manages the deployment domain and its DNS records.">;
}

export interface ClientAdminResourceskindsd1Messages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["d1"]> {
  readonly "name": MessageCall<"D1 database">;
  readonly "purpose": MessageCall<"Stores application records in the configured relational database.">;
}

export interface ClientAdminResourceskindskvMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["kv"]> {
  readonly "name": MessageCall<"KV namespace">;
  readonly "purpose": MessageCall<"Stores cached data and other application key spaces. Multiple bindings may share one namespace.">;
}

export interface ClientAdminResourceskindsr2Messages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["r2"]> {
  readonly "name": MessageCall<"R2 bucket">;
  readonly "purpose": MessageCall<"Stores files and media referenced by the application.">;
}

export interface ClientAdminResourceskindsqueueMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["queue"]> {
  readonly "name": MessageCall<"Queue">;
  readonly "purpose": MessageCall<"Carries background work for asynchronous processing.">;
}

export interface ClientAdminResourceskindsimagesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["images"]> {
  readonly "name": MessageCall<"Images">;
  readonly "purpose": MessageCall<"Transforms and serves application images.">;
}

export interface ClientAdminResourceskindsemailSendingMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["emailSending"]> {
  readonly "name": MessageCall<"Email sending">;
  readonly "purpose": MessageCall<"Sends application email through Cloudflare Email Sending.">;
}

export interface ClientAdminResourceskindsemailRoutingMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["emailRouting"]> {
  readonly "name": MessageCall<"Email routing">;
  readonly "purpose": MessageCall<"Routes incoming domain email to the configured destinations.">;
}

export interface ClientAdminResourceskindsturnstileMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["turnstile"]> {
  readonly "name": MessageCall<"Turnstile">;
  readonly "purpose": MessageCall<"Protects public forms with bot challenges.">;
}

export interface ClientAdminResourceskindsstripeMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["stripe"]> {
  readonly "name": MessageCall<"Stripe account">;
  readonly "purpose": MessageCall<"Manages payments, prices, subscriptions and billing events in the indicated account and mode.">;
}

export interface ClientAdminResourceskindsanalyticsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["analytics"]> {
  readonly "name": MessageCall<"Google Analytics">;
  readonly "purpose": MessageCall<"Opens reports for an explicitly configured GA property. A report location does not establish that collection is enabled.">;
}

export interface ClientAdminResourceskindssearchConsoleMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["searchConsole"]> {
  readonly "name": MessageCall<"Search Console">;
  readonly "purpose": MessageCall<"Reviews search performance and indexing for the explicitly configured domain or URL-prefix property.">;
}

export interface ClientAdminResourceskindsgoogleOAuthMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["googleOAuth"]> {
  readonly "name": MessageCall<"Google OAuth project">;
  readonly "purpose": MessageCall<"Manages Google sign-in credentials in the configured Google Cloud project.">;
}

export interface ClientAdminResourceskindsgithubMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]["github"]> {
  readonly "name": MessageCall<"GitHub repository">;
  readonly "purpose": MessageCall<"Opens this deployment’s configured source repository and automation workflows.">;
}

export interface ClientAdminResourceskindsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["kinds"]> {
  readonly "worker": ClientAdminResourceskindsworkerMessages;
  readonly "dns": ClientAdminResourceskindsdnsMessages;
  readonly "d1": ClientAdminResourceskindsd1Messages;
  readonly "kv": ClientAdminResourceskindskvMessages;
  readonly "r2": ClientAdminResourceskindsr2Messages;
  readonly "queue": ClientAdminResourceskindsqueueMessages;
  readonly "images": ClientAdminResourceskindsimagesMessages;
  readonly "emailSending": ClientAdminResourceskindsemailSendingMessages;
  readonly "emailRouting": ClientAdminResourceskindsemailRoutingMessages;
  readonly "turnstile": ClientAdminResourceskindsturnstileMessages;
  readonly "stripe": ClientAdminResourceskindsstripeMessages;
  readonly "analytics": ClientAdminResourceskindsanalyticsMessages;
  readonly "searchConsole": ClientAdminResourceskindssearchConsoleMessages;
  readonly "googleOAuth": ClientAdminResourceskindsgoogleOAuthMessages;
  readonly "github": ClientAdminResourceskindsgithubMessages;
}

export interface ClientAdminResourcesobjectsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["objects"]> {
  readonly "product": MessageCall<"Open Stripe product">;
  readonly "price": MessageCall<"Open Stripe price">;
  readonly "customer": MessageCall<"Open Stripe customer">;
  readonly "subscription": MessageCall<"Open Stripe subscription">;
  readonly "checkoutSession": MessageCall<"Find Stripe checkout session">;
  readonly "invoice": MessageCall<"Open Stripe invoice">;
  readonly "paymentIntent": MessageCall<"Open Stripe payment">;
}

export interface ClientAdminResourcesidentityMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]["identity"]> {
  readonly "credentials": MessageCall<"Account identified by the current Stripe credentials. Mode comes from the server key.">;
  readonly "configuration": MessageCall<"The credential account is unverified. Links use a configured account when available, otherwise the platform entry.">;
  readonly "conflict": MessageCall<"Configuration mismatch">;
  readonly "conflictDescription": MessageCall<"Links use the credential account when identified and the mode derived from the server key. The expected configuration differs; billing operations retain their existing admission checks.">;
  readonly "configuredAccount": MessageCall<"Expected account (STRIPE_ACCOUNT_ID)">;
  readonly "expectedMode": MessageCall<"Expected mode (STRIPE_MODE)">;
}

export interface ClientAdminResourcesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Resources"]> {
  readonly "title": MessageCall<"External resources">;
  readonly "admin": MessageCall<"Administration">;
  readonly "description": MessageCall<"Find the services used by this deployment and open their management consoles.">;
  readonly "sourceTitle": MessageCall<"Current deployment">;
  readonly "sourceDescription": MessageCall<"Resource locations come from deployment configuration and build metadata. Stripe also uses a bounded, read-only account lookup with the current credentials; if it fails, configured or platform links remain available. Account lookup does not verify billing readiness or dashboard access. External links open in a new tab.">;
  readonly "directory": MessageCall<"Deployment resources">;
  readonly "unidentified": MessageCall<"Instance not identified">;
  readonly "account": MessageCall<"Account">;
  readonly "missingKeys": MessageCall<"Missing location details">;
  readonly "technicalDetails": MessageCall<"Identifiers and configuration">;
  readonly "resourceId": MessageCall<"Resource identifier">;
  readonly "bindings": MessageCall<"Bindings">;
  readonly "configurationKeys": MessageCall<"Configuration keys">;
  readonly "none": MessageCall<"None">;
  readonly "openConfiguration": MessageCall<"View deployment configuration">;
  readonly "empty": MessageCall<"No resources match these filters.">;
  readonly "resultCount": MessageCall<"{count, plural, one {# matching resource} other {# matching resources}}">;
  readonly "openAction": MessageCall<"{resource}: {action} (opens in a new tab)">;
  readonly "filters": ClientAdminResourcesfiltersMessages;
  readonly "providers": ClientAdminResourcesprovidersMessages;
  readonly "categories": ClientAdminResourcescategoriesMessages;
  readonly "scopes": ClientAdminResourcesscopesMessages;
  readonly "modes": ClientAdminResourcesmodesMessages;
  readonly "actions": ClientAdminResourcesactionsMessages;
  readonly "kinds": ClientAdminResourceskindsMessages;
  readonly "objects": ClientAdminResourcesobjectsMessages;
  readonly "identity": ClientAdminResourcesidentityMessages;
}

export interface ClientAdminSeoReasonsenvironmentMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["environment"]> {
  readonly "noindex": MessageCall<"Indexing is disabled in this environment">;
}

export interface ClientAdminSeoReasonssourceMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["source"]> {
  readonly "disabled": MessageCall<"Source is disabled">;
  readonly "conflict": MessageCall<"Source ownership conflict">;
}

export interface ClientAdminSeoReasonslocaleMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["locale"]> {
  readonly "disabled": MessageCall<"URL language is not served">;
}

export interface ClientAdminSeoReasonspublicationMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["publication"]> {
  readonly "draft": MessageCall<"Draft content">;
  readonly "scheduled": MessageCall<"Scheduled content">;
  readonly "archived": MessageCall<"Archived content">;
}

export interface ClientAdminSeoReasonsaccessMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["access"]> {
  readonly "restricted": MessageCall<"Access is restricted">;
}

export interface ClientAdminSeoReasonsrouteMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["route"]> {
  readonly "unmapped": MessageCall<"No public route is mapped">;
  readonly "redirect": MessageCall<"The route redirects">;
  readonly "not_found": MessageCall<"The route is not found">;
}

export interface ClientAdminSeoReasonstranslationMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["translation"]> {
  readonly "fallback": MessageCall<"Translation uses fallback content">;
}

export interface ClientAdminSeoReasonscanonicalMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["canonical"]> {
  readonly "invalid": MessageCall<"Canonical URL is invalid">;
  readonly "other": MessageCall<"Canonical points to another URL">;
}

export interface ClientAdminSeoReasonscollectionMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["collection"]> {
  readonly "noindex": MessageCall<"Collection excludes indexing">;
  readonly "sitemap_exclude": MessageCall<"Collection excludes sitemap discovery">;
}

export interface ClientAdminSeoReasonspolicyMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["policy"]> {
  readonly "noindex": MessageCall<"Page policy excludes indexing">;
  readonly "sitemap_exclude": MessageCall<"Page policy excludes sitemap discovery">;
}

export interface ClientAdminSeoReasonscontentMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["content"]> {
  readonly "empty": MessageCall<"Content is empty">;
}

export interface ClientAdminSeoReasonsqueryMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["query"]> {
  readonly "variant": MessageCall<"Distinct query result variant">;
}

export interface ClientAdminSeoReasonskindMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["kind"]> {
  readonly "sitemap_exclude": MessageCall<"Page kind is excluded from sitemap">;
}

export interface ClientAdminSeoReasonspaginationMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["pagination"]> {
  readonly "not_first": MessageCall<"Only the first pagination page is eligible">;
}

export interface ClientAdminSeoReasonssitemapMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]["sitemap"]> {
  readonly "included": MessageCall<"Included by sitemap policy">;
}

export interface ClientAdminSeoReasonsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Reasons"]> {
  readonly "environment": ClientAdminSeoReasonsenvironmentMessages;
  readonly "source": ClientAdminSeoReasonssourceMessages;
  readonly "locale": ClientAdminSeoReasonslocaleMessages;
  readonly "publication": ClientAdminSeoReasonspublicationMessages;
  readonly "access": ClientAdminSeoReasonsaccessMessages;
  readonly "route": ClientAdminSeoReasonsrouteMessages;
  readonly "translation": ClientAdminSeoReasonstranslationMessages;
  readonly "canonical": ClientAdminSeoReasonscanonicalMessages;
  readonly "collection": ClientAdminSeoReasonscollectionMessages;
  readonly "policy": ClientAdminSeoReasonspolicyMessages;
  readonly "content": ClientAdminSeoReasonscontentMessages;
  readonly "query": ClientAdminSeoReasonsqueryMessages;
  readonly "kind": ClientAdminSeoReasonskindMessages;
  readonly "pagination": ClientAdminSeoReasonspaginationMessages;
  readonly "eligible": MessageCall<"Eligible for indexing">;
  readonly "sitemap": ClientAdminSeoReasonssitemapMessages;
}

export interface ClientAdminSeocompletenessMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["completeness"]> {
  readonly "complete": MessageCall<"Complete directory">;
  readonly "incomplete": MessageCall<"Incomplete directory; totals may be unknown">;
  readonly "conflicted": MessageCall<"Directory contains source conflicts">;
}

export interface ClientAdminSeosourceStateMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["sourceState"]> {
  readonly "complete": MessageCall<"Available">;
  readonly "disabled": MessageCall<"Disabled by deployment configuration">;
  readonly "failed": MessageCall<"Read failed">;
  readonly "configuration-error": MessageCall<"Configuration error">;
}

export interface ClientAdminSeopublicationStateMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["publicationState"]> {
  readonly "published": MessageCall<"Published">;
  readonly "draft": MessageCall<"Draft">;
  readonly "scheduled": MessageCall<"Scheduled">;
  readonly "archived": MessageCall<"Archived">;
}

export interface ClientAdminSeoChecksexecutionsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Checks"]["executions"]> {
  readonly "completed": MessageCall<"Selected scope completed">;
  readonly "partial": MessageCall<"Partial result">;
  readonly "failed": MessageCall<"Execution failed">;
  readonly "cancelled": MessageCall<"Execution cancelled">;
}

export interface ClientAdminSeoCheckslevelsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Checks"]["levels"]> {
  readonly "fatal": MessageCall<"Fatal">;
  readonly "error": MessageCall<"Error">;
  readonly "warning": MessageCall<"Warning">;
  readonly "unverified": MessageCall<"Unverified">;
}

export interface ClientAdminSeoCheckscomparisonsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Checks"]["comparisons"]> {
  readonly "comparable": MessageCall<"Complete basis is comparable">;
  readonly "partial": MessageCall<"Only part of the scope is comparable">;
  readonly "unverified": MessageCall<"Not verified">;
}

export interface ClientAdminSeoChecksdifferencesMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Checks"]["differences"]> {
  readonly "missing": MessageCall<"Expected but not observed">;
  readonly "unexpected": MessageCall<"Observed without an expected match">;
  readonly "duplicates": MessageCall<"Duplicate URLs">;
  readonly "mismatched": MessageCall<"Different entry fields">;
}

export interface ClientAdminSeoChecksMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]["Checks"]> {
  readonly "title": MessageCall<"Page response checks">;
  readonly "xmlTitle": MessageCall<"Actual sitemap XML">;
  readonly "scope": MessageCall<"Selected pages: {count, number}. A response check accepts at most {max, number} pages. XML observations use their own bounded scope.">;
  readonly "callerOwned": MessageCall<"Results stay on this page. Download them before leaving; refresh cannot restore a previous result.">;
  readonly "explicitOnly": MessageCall<"Checks run only when requested. They observe the public site without publishing content or clearing caches.">;
  readonly "selectPages": MessageCall<"Choose between 1 and {max, number} public pages from the directory.">;
  readonly "waiting": MessageCall<"Waiting for check response">;
  readonly "waitingDescription": MessageCall<"Preparing the current directory basis and checking the selected responses. Leaving this page does not confirm cancellation.">;
  readonly "checkPages": MessageCall<"Check selected pages">;
  readonly "checkXml": MessageCall<"Observe actual sitemap">;
  readonly "recheck": MessageCall<"Run a new check">;
  readonly "received": MessageCall<"Check evidence received. Review coverage and issues below.">;
  readonly "resultMissing": MessageCall<"No result was received for this request.">;
  readonly "retryDescription": MessageCall<"Review the selection and run a new check. The previous request cannot be queried or resumed.">;
  readonly "previousResult": MessageCall<"The previous report remains visible while a new check is pending.">;
  readonly "reportTitle": MessageCall<"Current report">;
  readonly "download": MessageCall<"Download JSON evidence">;
  readonly "reportId": MessageCall<"Report ID">;
  readonly "execution": MessageCall<"Execution">;
  readonly "executions": ClientAdminSeoChecksexecutionsMessages;
  readonly "observedAt": MessageCall<"Observed at (UTC)">;
  readonly "basisAt": MessageCall<"Directory basis (UTC)">;
  readonly "coverage": MessageCall<"Coverage">;
  readonly "coverageValue": MessageCall<"{checked, number} checked / {selected, number} selected; {unverified, number} unverified">;
  readonly "requests": MessageCall<"Requests used">;
  readonly "knownTargets": MessageCall<"Directory candidates">;
  readonly "atLeast": MessageCall<"At least {count, number}; full total unknown">;
  readonly "completionMeaning": MessageCall<"Completion describes this selected check. Errors, gaps and unselected pages remain separate.">;
  readonly "officialUnknown": MessageCall<"Official search engine indexing data is not connected.">;
  readonly "levels": ClientAdminSeoCheckslevelsMessages;
  readonly "partialCoverage": MessageCall<"Coverage is limited. Omitted items have not passed validation.">;
  readonly "levelFilter": MessageCall<"Issue level">;
  readonly "ruleFilter": MessageCall<"Rule identifier">;
  readonly "target": MessageCall<"Target">;
  readonly "expected": MessageCall<"Expected evidence">;
  readonly "actual": MessageCall<"Actual evidence">;
  readonly "notProvided": MessageCall<"Not provided">;
  readonly "noIssues": MessageCall<"No issues reported in this scope. This does not verify unobserved pages or official indexing.">;
  readonly "noMatchingIssues": MessageCall<"No issues match these report filters.">;
  readonly "issuesTruncated": MessageCall<"Only a bounded issue sample is shown. The counts above include omitted issue details.">;
  readonly "httpEvidence": MessageCall<"HTTP response evidence">;
  readonly "noHttpEvidence": MessageCall<"No HTTP responses were observed in this report.">;
  readonly "profile": MessageCall<"User agent profile">;
  readonly "status": MessageCall<"HTTP status">;
  readonly "failure": MessageCall<"Failure code">;
  readonly "requestedUrl": MessageCall<"Requested URL">;
  readonly "finalUrl": MessageCall<"Final URL">;
  readonly "contentType": MessageCall<"Content type">;
  readonly "xmlValid": MessageCall<"Valid XML">;
  readonly "yes": MessageCall<"Yes">;
  readonly "no": MessageCall<"No">;
  readonly "unverified": MessageCall<"Unverified">;
  readonly "parsedEntries": MessageCall<"Parsed XML entries">;
  readonly "comparison": MessageCall<"Comparison scope">;
  readonly "comparisons": ClientAdminSeoCheckscomparisonsMessages;
  readonly "xmlFailure": MessageCall<"The XML observation is incomplete or failed.">;
  readonly "xmlTruncated": MessageCall<"The response or retained entry details are incomplete. An omitted URL does not prove absence from XML.">;
  readonly "comparisonLimited": MessageCall<"A complete site-wide XML comparison is unavailable for this evidence.">;
  readonly "differences": ClientAdminSeoChecksdifferencesMessages;
  readonly "noReportedDifference": MessageCall<"No difference of this kind was reported within the comparable scope.">;
  readonly "noXmlEvidence": MessageCall<"No XML entries were retained in this observation.">;
  readonly "xmlUrl": MessageCall<"XML URL">;
  readonly "lastmod": MessageCall<"Content modification time">;
  readonly "cacheEvidence": MessageCall<"Observed cache headers">;
  readonly "openTarget": MessageCall<"Open {target} in a new tab; this keeps the report on this page">;
  readonly "stale": MessageCall<"This observation is old. Run a new check for recent evidence.">;
  readonly "versionUnverified": MessageCall<"This is an observation at the stated time. The current source version has not been rechecked.">;
  readonly "expectedXml": MessageCall<"Current rule expectations">;
  readonly "expectedCount": MessageCall<"Candidates expected in XML">;
  readonly "expectedUnavailable": MessageCall<"The directory is incomplete or conflicted. A complete expected XML artifact is unavailable.">;
  readonly "expectedTruncated": MessageCall<"Showing {shown, number} of {count, number} observed expected candidates.">;
  readonly "openXml": MessageCall<"Open public sitemap XML">;
  readonly "noExpectedEntries": MessageCall<"No included candidates were observed in this directory basis.">;
  readonly "expectedOnly": MessageCall<"These rows describe the core rules. They do not prove what the deployed XML currently contains.">;
  readonly "rulesTitle": MessageCall<"Directory rule issues">;
  readonly "rulesDescription": MessageCall<"These checks use one current directory basis and perform no HTTP crawling. Response checks start from an explicit page selection.">;
  readonly "choosePages": MessageCall<"Choose pages to check">;
}

export interface ClientAdminSeoMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Seo"]> {
  readonly "title": MessageCall<"SEO">;
  readonly "navigation": MessageCall<"SEO workspace">;
  readonly "overview": MessageCall<"Overview">;
  readonly "pages": MessageCall<"Page directory">;
  readonly "sitemap": MessageCall<"Sitemap">;
  readonly "checks": MessageCall<"Checks">;
  readonly "knownCount": MessageCall<"{count, number}">;
  readonly "unknownCount": MessageCall<"At least {count, number}; total unknown">;
  readonly "basisHelp": MessageCall<"Counts describe candidates collected in this read. Source failures and collection limits can leave the total unknown.">;
  readonly "collectedAt": MessageCall<"Read at">;
  readonly "configurationRevision": MessageCall<"Configuration revision">;
  readonly "contentRelease": MessageCall<"Content release">;
  readonly "diagnostics": MessageCall<"Directory diagnostics">;
  readonly "invalidQuery": MessageCall<"Invalid directory query">;
  readonly "invalidQueryHelp": MessageCall<"Check filter values and page size. Repeated parameters, unsafe offsets and invalid candidate references are rejected.">;
  readonly "reset": MessageCall<"Reset filters">;
  readonly "previous": MessageCall<"Previous">;
  readonly "next": MessageCall<"Next">;
  readonly "first": MessageCall<"First page">;
  readonly "currentPage": MessageCall<"Page {page, number}">;
  readonly "observedEnd": MessageCall<"End of observed results">;
  readonly "overviewHelp": MessageCall<"Find a candidate, understand its SEO decisions and return to its owning source to make changes. Counts describe candidates, not unique public URLs.">;
  readonly "candidates": MessageCall<"Candidates">;
  readonly "indexable": MessageCall<"Indexing allowed">;
  readonly "inSitemap": MessageCall<"Expected in sitemap">;
  readonly "investigate": MessageCall<"Investigate">;
  readonly "excludedIndexing": MessageCall<"Excluded from indexing">;
  readonly "excludedSitemap": MessageCall<"Excluded from sitemap">;
  readonly "conflicts": MessageCall<"Source conflicts">;
  readonly "unmapped": MessageCall<"No public path">;
  readonly "metadataIssues": MessageCall<"Missing titles">;
  readonly "officialUnavailable": MessageCall<"Official indexing data is not connected.">;
  readonly "observationHelp": MessageCall<"Opening this workspace reads directory facts only. HTTP and XML observations require an explicit check and stay in the current page session.">;
  readonly "search": MessageCall<"Title, path or source record">;
  readonly "contentLocale": MessageCall<"Content language">;
  readonly "urlLocale": MessageCall<"URL language">;
  readonly "source": MessageCall<"Source">;
  readonly "collection": MessageCall<"Collection">;
  readonly "publication": MessageCall<"Publication">;
  readonly "allowed": MessageCall<"Allowed">;
  readonly "included": MessageCall<"Included">;
  readonly "excluded": MessageCall<"Excluded">;
  readonly "reason": MessageCall<"Policy reason">;
  readonly "issue": MessageCall<"Diagnostic code">;
  readonly "pageSize": MessageCall<"Per page">;
  readonly "apply": MessageCall<"Apply filters">;
  readonly "moreFilters": MessageCall<"More filters ({count, number} active)">;
  readonly "directoryBasis": MessageCall<"Directory basis">;
  readonly "page": MessageCall<"Page / candidate">;
  readonly "untitled": MessageCall<"Untitled candidate">;
  readonly "liveBasisHelp": MessageCall<"This is a live read. Configuration or content can change between requests; selection is cleared when the query or directory basis changes.">;
  readonly "unavailableFilter": MessageCall<"The selected source or collection is absent from this read. Review source availability or reset the filter.">;
  readonly "list": MessageCall<"List">;
  readonly "tree": MessageCall<"Path tree">;
  readonly "pathPrefix": MessageCall<"Path scope">;
  readonly "pathGroups": MessageCall<"Child path groups">;
  readonly "matchingCandidates": MessageCall<"Matching candidates">;
  readonly "outOfRange": MessageCall<"This page is outside the current known result range.">;
  readonly "selectionHelp": MessageCall<"Select up to {max, number} loaded public pages. Selection applies to this window only; changing filters, paging or rereading clears it. Unserved or unpublished candidates cannot be checked over HTTP.">;
  readonly "emptyDirectory": MessageCall<"No candidates were collected from the configured sources.">;
  readonly "noResults": MessageCall<"No observed candidates match these filters.">;
  readonly "sortHelp": MessageCall<"Order is supplied by the core directory: path and stable candidate identity.">;
  readonly "selfCandidates": MessageCall<"Candidates at this exact path">;
  readonly "pagesUnderPath": MessageCall<"View candidates under this path">;
  readonly "viewUnmapped": MessageCall<"View unmapped candidates">;
  readonly "noPathGroups": MessageCall<"No observed child path groups.">;
  readonly "directCandidates": MessageCall<"Direct candidates">;
  readonly "descendantCandidates": MessageCall<"Descendant candidates">;
  readonly "treeHelp": MessageCall<"Each group is aggregated before pagination from this directory read. Open a path to browse its immediate children; a virtual directory is not a page.">;
  readonly "back": MessageCall<"Back to directory">;
  readonly "returnLost": MessageCall<"The previous directory context could not be preserved. The back link opens the default directory.">;
  readonly "detail": MessageCall<"Candidate detail">;
  readonly "sourceKind": MessageCall<"Source kind">;
  readonly "recordId": MessageCall<"Source record">;
  readonly "sourceAvailability": MessageCall<"Source availability">;
  readonly "notProvided": MessageCall<"Not provided">;
  readonly "sourceUnavailable": MessageCall<"This source is currently unavailable.">;
  readonly "candidateMissing": MessageCall<"The current source did not find this candidate.">;
  readonly "candidateMissingHelp": MessageCall<"The requested source reference is retained above. No replacement candidate has been selected. Review source configuration or return to the directory.">;
  readonly "openConfiguration": MessageCall<"Open deployment configuration">;
  readonly "expected": MessageCall<"Rule expectation">;
  readonly "actualXml": MessageCall<"Actual XML">;
  readonly "notObserved": MessageCall<"No actual XML observation is attached to this page.">;
  readonly "openSitemap": MessageCall<"Open sitemap checks">;
  readonly "responseCheck": MessageCall<"Response check">;
  readonly "notChecked": MessageCall<"Response evidence appears in the check report below after an explicit check.">;
  readonly "officialIndexing": MessageCall<"Official indexing">;
  readonly "issues": MessageCall<"Current rule diagnostics">;
  readonly "metadata": MessageCall<"Resolved metadata">;
  readonly "documentTitle": MessageCall<"Document title">;
  readonly "description": MessageCall<"Description">;
  readonly "canonical": MessageCall<"Canonical URL">;
  readonly "languages": MessageCall<"Language alternates">;
  readonly "robots": MessageCall<"Robots directive">;
  readonly "social": MessageCall<"Social metadata">;
  readonly "openGraphType": MessageCall<"Open Graph type">;
  readonly "lastModified": MessageCall<"Trusted last modification">;
  readonly "markdownAlternate": MessageCall<"Markdown alternate">;
  readonly "sourceLocation": MessageCall<"Source and editing boundary">;
  readonly "editCms": MessageCall<"Edit CMS entry in a new tab">;
  readonly "locatorMissing": MessageCall<"The source did not supply a repository or editor locator.">;
  readonly "cmsEditHelp": MessageCall<"Edit and publish in the owning CMS. Return here and explicitly check the public result.">;
  readonly "repositoryEditHelp": MessageCall<"Change the referenced source file and rebuild/deploy for it to take effect. This workspace does not edit repository content.">;
  readonly "openPublic": MessageCall<"Open public page">;
  readonly "locateInTree": MessageCall<"Locate in path tree">;
  readonly "publicationReceiptUnavailable": MessageCall<"CMS commit and post-publication effects are not recorded in this direct detail view.">;
  readonly "notCheckable": MessageCall<"HTTP checks require a published, publicly served page. Current rule decisions remain available above.">;
  readonly "readFailed": MessageCall<"The SEO directory could not be read.">;
  readonly "readFailedHelp": MessageCall<"A source may be unavailable. Retry the read; this does not publish content or run HTTP checks.">;
  readonly "retry": MessageCall<"Retry read">;
  readonly "Reasons": ClientAdminSeoReasonsMessages;
  readonly "completeness": ClientAdminSeocompletenessMessages;
  readonly "sourceState": ClientAdminSeosourceStateMessages;
  readonly "publicationState": ClientAdminSeopublicationStateMessages;
  readonly "Checks": ClientAdminSeoChecksMessages;
}

export interface ClientAdminShellMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Shell"]> {
  readonly "entryLoadError": MessageCall<"This administration view is unavailable.">;
  readonly "entryNotFound": MessageCall<"This administration view was not found.">;
  readonly "retry": MessageCall<"Retry">;
  readonly "cancel": MessageCall<"Return">;
  readonly "analytics": MessageCall<"Analytics">;
  readonly "config": MessageCall<"Configuration">;
  readonly "admin": MessageCall<"Admin">;
  readonly "panel": MessageCall<"Admin Panel">;
  readonly "navigation": MessageCall<"Admin navigation">;
  readonly "users": MessageCall<"Users">;
  readonly "teams": MessageCall<"Teams">;
  readonly "blockedEmails": MessageCall<"Blocked emails">;
  readonly "debug": MessageCall<"Debug">;
  readonly "jobs": MessageCall<"Scheduled Jobs">;
  readonly "system": MessageCall<"System">;
  readonly "oauthApps": MessageCall<"OAuth apps">;
  readonly "internalApi": MessageCall<"Internal API">;
  readonly "cms": MessageCall<"CMS">;
  readonly "overview": MessageCall<"Overview">;
  readonly "media": MessageCall<"Media Library">;
  readonly "tags": MessageCall<"Tags">;
  readonly "openMenu": MessageCall<"Open menu">;
  readonly "actions": MessageCall<"Actions">;
  readonly "zonePurgeTitle": MessageCall<"The Cloudflare zone purge is not configured">;
  readonly "zonePurgeSetup": MessageCall<"Set CLOUDFLARE_API_TOKEN with the Zone Cache Purge permission. The Worker also needs the zone: set CLOUDFLARE_ZONE_ID, or set CLOUDFLARE_ACCOUNT_ID and give the token Workers Scripts Read so that the Worker can look up the zone.">;
  readonly "zonePurgeEffect": MessageCall<"Until then, a CMS edit and the Purge Edge HTML Cache action clear the stored HTML pages only in the data center that runs them. Other data centers keep serving the old pages until their copies expire, within {minutes, number} minutes. The other purge actions still work.">;
  readonly "cannotBanSelf": MessageCall<"You cannot ban your own account.">;
  readonly "billing": MessageCall<"Billing">;
  readonly "database": MessageCall<"Database">;
  readonly "mail": MessageCall<"Mail">;
  readonly "feedback": MessageCall<"Feedback">;
  readonly "notifications": MessageCall<"Notifications">;
  readonly "seo": MessageCall<"SEO">;
  readonly "customersAndAccess": MessageCall<"Customers & access">;
  readonly "commercialOperations": MessageCall<"Commercial operations">;
  readonly "contentAndDiscovery": MessageCall<"Content & discovery">;
  readonly "communicationsAndSupport": MessageCall<"Communications & support">;
  readonly "platformAndDevelopment": MessageCall<"Platform & development">;
  readonly "workspaces": MessageCall<"Workspaces">;
  readonly "externalResources": MessageCall<"External resources">;
  readonly "expandMenu": MessageCall<"Expand navigation">;
  readonly "collapseMenu": MessageCall<"Collapse navigation">;
}

export interface ClientAdminSystemFeedbackErrorsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["SystemFeedback"]["Errors"]> {
  readonly "kvUnavailable": MessageCall<"Vinext cache KV binding is unavailable">;
  readonly "workersUnavailable": MessageCall<"The Workers CDN purge is not available: the runtime offers no cache.purge here">;
  readonly "workersFailed": MessageCall<"Failed to purge Workers CDN cache: {details}">;
  readonly "cloudflareUnconfigured": MessageCall<"The Cloudflare CDN purge is not configured. Give the Worker a CLOUDFLARE_API_TOKEN with the Cache Purge permission and a CLOUDFLARE_ACCOUNT_ID, or set CLOUDFLARE_ZONE_ID to name the zone directly.">;
  readonly "cloudflareFailed": MessageCall<"Failed to purge the Cloudflare CDN cache: {details}">;
  readonly "unknownPurge": MessageCall<"Unknown purge error">;
  readonly "noSearchableCollections": MessageCall<"No searchable collections are enabled">;
  readonly "searchDisabled": MessageCall<"Search is not enabled for this collection">;
}

export interface ClientAdminSystemFeedbackMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["SystemFeedback"]> {
  readonly "searchRebuiltAll": MessageCall<"Rebuilt search indexes for all searchable collections">;
  readonly "searchRebuiltCollection": MessageCall<"Rebuilt search index for {collection}">;
  readonly "searchClearedAll": MessageCall<"Cleared search cache for all collections">;
  readonly "searchClearedCollection": MessageCall<"Cleared search cache for {collection}">;
  readonly "cmsCleared": MessageCall<"Cleared CMS cache">;
  readonly "kvPurged": MessageCall<"Deleted {count, plural, one {# Vinext and Markdown cache key} other {# Vinext and Markdown cache keys}}">;
  readonly "edgePurged": MessageCall<"Deleted {count, plural, one {# stored page} other {# stored pages}} from this data center's edge HTML cache">;
  readonly "edgeZoneOk": MessageCall<"{message}, and purged the stored pages in every other data center">;
  readonly "edgeZoneFailed": MessageCall<"{message}, but the zone purge failed: other data centers keep their old copies until they expire, within {minutes, number} minutes">;
  readonly "edgeZoneUnconfigured": MessageCall<"{message}. The zone purge is not configured, so other data centers keep their copies until they expire, within {minutes, number} minutes">;
  readonly "workersPurged": MessageCall<"Purged Workers CDN cache">;
  readonly "cloudflarePurged": MessageCall<"Purged the whole Cloudflare zone cache">;
  readonly "cloudflarePurgedWithId": MessageCall<"Purged the whole Cloudflare zone cache (purge {purgeId})">;
  readonly "cmsPartial": MessageCall<"{message}. {notes} {retry}">;
  readonly "cmsZoneFailed": MessageCall<"The zone purge failed: other data centers keep their old pages until they expire, within {minutes, number} minutes.">;
  readonly "cmsWorkersFailed": MessageCall<"The Workers Caching purge failed: edge copies of the Markdown pages, the sitemap, and the other machine responses stay until they expire.">;
  readonly "retry": MessageCall<"Run the action again to retry.">;
  readonly "Errors": ClientAdminSystemFeedbackErrorsMessages;
}

export interface ClientAdminTeamsMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Teams"]> {
  readonly "metaTitle": MessageCall<"Workspace Management">;
  readonly "metaDescription": MessageCall<"Manage all workspaces">;
  readonly "breadcrumbAdmin": MessageCall<"Admin">;
  readonly "breadcrumbTeams": MessageCall<"Workspaces">;
  readonly "notFoundTitle": MessageCall<"Workspace Not Found">;
  readonly "notFoundDescription": MessageCall<"The requested workspace could not be found">;
  readonly "detailMetaTitle": MessageCall<"{name} - Workspace Details">;
  readonly "detailMetaDescription": MessageCall<"Workspace details for {slug}">;
  readonly "teamId": MessageCall<"Workspace ID: {id}">;
  readonly "noSubscriptionBadge": MessageCall<"no subscription">;
  readonly "title": MessageCall<"Workspaces">;
  readonly "description": MessageCall<"Every workspace on this deployment, newest first.">;
  readonly "searchPlaceholder": MessageCall<"Search name, slug, or member email...">;
  readonly "loading": MessageCall<"Loading...">;
  readonly "error": MessageCall<"Error: {message}">;
  readonly "empty": MessageCall<"No workspaces found">;
  readonly "itemSingular": MessageCall<"workspace">;
  readonly "itemPlural": MessageCall<"workspaces">;
  readonly "toastFetchError": MessageCall<"Failed to fetch workspaces">;
  readonly "selectPage": MessageCall<"Select every workspace on this page">;
  readonly "selectTeam": MessageCall<"Select {name}">;
  readonly "columnTeam": MessageCall<"Workspace">;
  readonly "columnMembers": MessageCall<"Members">;
  readonly "noMembers": MessageCall<"No members">;
  readonly "moreMembers": MessageCall<"+{count, number} more">;
  readonly "columnSize": MessageCall<"Size">;
  readonly "columnPlan": MessageCall<"Plan">;
  readonly "columnSubscription": MessageCall<"Subscription">;
  readonly "none": MessageCall<"None">;
  readonly "columnCreated": MessageCall<"Created">;
  readonly "copyTeamId": MessageCall<"Copy workspace ID">;
  readonly "copySlug": MessageCall<"Copy slug">;
  readonly "selectedOnPage": MessageCall<"{count, number} selected on this page">;
  readonly "toastIdsCopied": MessageCall<"Workspace IDs copied">;
  readonly "toastSlugsCopied": MessageCall<"Slugs copied">;
  readonly "toastCsvCopied": MessageCall<"Selected workspaces copied as CSV">;
  readonly "copyIds": MessageCall<"Copy IDs">;
  readonly "copySlugs": MessageCall<"Copy slugs">;
  readonly "copyCsv": MessageCall<"Copy as CSV">;
  readonly "clear": MessageCall<"Clear">;
  readonly "detailsTitle": MessageCall<"Workspace Details">;
  readonly "fieldSlug": MessageCall<"Slug">;
  readonly "fieldDescription": MessageCall<"Description">;
  readonly "notProvided": MessageCall<"Not provided">;
  readonly "billingTitle": MessageCall<"Billing">;
  readonly "columnStatus": MessageCall<"Status">;
  readonly "noSubscription": MessageCall<"No subscription">;
  readonly "fieldBillingEmail": MessageCall<"Billing email">;
  readonly "notSet": MessageCall<"Not set">;
  readonly "fieldStripeCustomer": MessageCall<"Stripe customer">;
  readonly "fieldStripeSubscription": MessageCall<"Stripe subscription">;
  readonly "billingDescription": MessageCall<"Staff cancellation, through the same code path the ban uses. Immediate, never at period end, and it bills anything already owed rather than discarding it.">;
  readonly "notJoined": MessageCall<"Not joined">;
  readonly "statusActive": MessageCall<"Active">;
  readonly "statusInactive": MessageCall<"Inactive">;
  readonly "removeMember": MessageCall<"Remove">;
  readonly "removingMember": MessageCall<"Removing...">;
  readonly "removeMemberTitle": MessageCall<"Remove from workspace">;
  readonly "removeMemberDescription": MessageCall<"{user} loses access to {team} immediately. They have to be invited again to rejoin.">;
  readonly "toastRemoveMemberError": MessageCall<"Failed to remove the member">;
  readonly "toastRemoveMemberSuccess": MessageCall<"Member removed from the workspace">;
  readonly "membersTruncated": MessageCall<"The first {count, number} of {total, number} members. Open a member to see their account.">;
  readonly "membersDescription": MessageCall<"Everyone in this workspace. Open a member to see their account.">;
  readonly "membersTitle": MessageCall<"Members ({count, number})">;
  readonly "membersEmpty": MessageCall<"This workspace has no members">;
  readonly "columnUser": MessageCall<"User">;
  readonly "columnRole": MessageCall<"Role">;
  readonly "columnJoined": MessageCall<"Joined">;
  readonly "columnAction": MessageCall<"Action">;
  readonly "invitationsTruncated": MessageCall<"The first {count, number} invitations that are neither accepted nor expired. This workspace has more.">;
  readonly "invitationsDescription": MessageCall<"Invitations that are neither accepted nor expired.">;
  readonly "invitationsTitle": MessageCall<"Pending invitations ({count, number}{suffix})">;
  readonly "invitationsEmpty": MessageCall<"This workspace has no pending invitations">;
  readonly "columnEmail": MessageCall<"Email">;
  readonly "columnSent": MessageCall<"Sent">;
  readonly "columnExpires": MessageCall<"Expires">;
  readonly "toastRevokeKeyError": MessageCall<"Failed to revoke the API key">;
  readonly "toastRevokeKeySuccess": MessageCall<"API key revoked">;
  readonly "apiKeysTruncated": MessageCall<"The first {count, number} live keys scoped to this workspace. This workspace has more. {notice}">;
  readonly "apiKeysDescription": MessageCall<"Live keys scoped to this workspace. {notice}">;
  readonly "apiKeysTitle": MessageCall<"Workspace API keys ({count, number}{suffix})">;
  readonly "apiKeysEmpty": MessageCall<"This workspace has no active API keys">;
  readonly "toastRenameSuccess": MessageCall<"Workspace renamed">;
  readonly "toastRenameError": MessageCall<"Failed to rename the workspace">;
  readonly "rename": MessageCall<"Rename">;
  readonly "teamName": MessageCall<"Workspace name">;
  readonly "saveName": MessageCall<"Save the new name">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "toastCancelError": MessageCall<"Could not cancel the subscription.">;
  readonly "toastCancelSuccess": MessageCall<"Subscription cancelled.">;
  readonly "cancelSubscription": MessageCall<"Cancel subscription">;
  readonly "cancelSubscriptionTitle": MessageCall<"Cancel this workspace's subscription">;
  readonly "cancelSubscriptionDescription": MessageCall<"Immediately, not at the end of the period. Cancelling is not refunding: issue a refund by hand in Stripe if one is owed.">;
  readonly "currentStatus": MessageCall<"Current status: <status>{value}</status>.">;
  readonly "unknown": MessageCall<"unknown">;
  readonly "cancelMembersWarning": MessageCall<"All {count, number} {count, plural, one {member} other {members}} drop to the free plan today, even though the period is paid for.">;
  readonly "cancelInvoicesWarning": MessageCall<"{amount} across {count, number} unpaid {count, plural, one {invoice} other {invoices}} stops being collected automatically. Stripe does this on every cancel; the debt is not written off.">;
  readonly "cancelHistoryNotice": MessageCall<"The Stripe customer, its invoice history, and saved cards all stay.">;
  readonly "reason": MessageCall<"Reason">;
  readonly "reasonPlaceholder": MessageCall<"Refund agreed with the customer">;
  readonly "reasonDescription": MessageCall<"Recorded on Stripe as the cancellation comment, so finance can reconstruct why.">;
  readonly "keepSubscription": MessageCall<"Keep it">;
  readonly "cancelling": MessageCall<"Cancelling...">;
  readonly "columnKind": MessageCall<"Workspace type">;
  readonly "columnOwner": MessageCall<"Owners">;
  readonly "kindPersonal": MessageCall<"Personal workspace">;
  readonly "kindShared": MessageCall<"Shared workspace">;
  readonly "backToList": MessageCall<"Back to workspaces">;
  readonly "personalConstraints": MessageCall<"This personal workspace has a permanent owner. Its owner cannot be removed or transferred; invitations and independent deletion are unavailable.">;
  readonly "personalInvitationsUnavailable": MessageCall<"Personal workspaces do not accept invitations.">;
  readonly "workspaceBilling": MessageCall<"Workspace billing">;
  readonly "openBilling": MessageCall<"Open billing">;
}

export interface ClientAdminUserDetailMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["UserDetail"]> {
  readonly "columnAction": MessageCall<"Action">;
  readonly "revoke": MessageCall<"Revoke">;
  readonly "revoking": MessageCall<"Revoking...">;
  readonly "connectedAppsTitle": MessageCall<"Connected apps ({count, number})">;
  readonly "connectedAppsDescription": MessageCall<"OAuth grants this user has approved. Revoking one deletes the grant and every token minted from it.">;
  readonly "connectedAppsEmpty": MessageCall<"This user has not connected any apps">;
  readonly "unknownApp": MessageCall<"Unknown app">;
  readonly "unknownDate": MessageCall<"Unknown">;
  readonly "verified": MessageCall<"Verified">;
  readonly "unverified": MessageCall<"Unverified">;
  readonly "revokeAppTitle": MessageCall<"Revoke app access">;
  readonly "revokeAppDescription": MessageCall<"{name} loses access to this account immediately. The user has to approve it again to reconnect.">;
  readonly "toastRevokeAppSuccess": MessageCall<"App access revoked">;
  readonly "toastRevokeAppError": MessageCall<"Failed to revoke app access">;
  readonly "apiKeysTitle": MessageCall<"API keys ({count, number})">;
  readonly "apiKeysDescription": MessageCall<"Live customer keys owned by this user, for account and workspace access. {notice}">;
  readonly "apiKeysEmpty": MessageCall<"This user has no active API keys">;
  readonly "columnTeam": MessageCall<"Team">;
  readonly "personalKey": MessageCall<"Personal">;
  readonly "toastRevokeKeySuccess": MessageCall<"API key revoked">;
  readonly "toastRevokeKeyError": MessageCall<"Failed to revoke the API key">;
  readonly "teamsTitle": MessageCall<"Teams ({count, number})">;
  readonly "teamsDescription": MessageCall<"Every team this user belongs to. Removing a membership revokes their access to that team.">;
  readonly "teamsEmpty": MessageCall<"This user does not belong to any team">;
  readonly "columnRole": MessageCall<"Role">;
  readonly "columnJoined": MessageCall<"Joined">;
  readonly "columnStatus": MessageCall<"Status">;
  readonly "notJoined": MessageCall<"Not joined">;
  readonly "statusActive": MessageCall<"Active">;
  readonly "statusInactive": MessageCall<"Inactive">;
  readonly "removeFromTeam": MessageCall<"Remove">;
  readonly "removing": MessageCall<"Removing...">;
  readonly "removeFromTeamTitle": MessageCall<"Remove from team">;
  readonly "removeFromTeamDescription": MessageCall<"This user loses access to {team} immediately. They have to be invited again to rejoin.">;
  readonly "toastRemoveTeamSuccess": MessageCall<"User removed from the team">;
  readonly "toastRemoveTeamError": MessageCall<"Failed to remove the user from the team">;
  readonly "authMethodsTitle": MessageCall<"Sign-in methods">;
  readonly "authRegisteredCount": MessageCall<"Registered: {count}">;
  readonly "authNotRegistered": MessageCall<"Not registered">;
  readonly "authChannelUnavailable": MessageCall<"Channel unavailable">;
  readonly "authMethodsNote": MessageCall<"Registered methods do not override verification or suspension. Incoming login accounts are separate from connected applications and API keys.">;
  readonly "authSessionsTitle": MessageCall<"Browser sessions">;
  readonly "authSessionsDescription": MessageCall<"Unexpired sessions read directly from D1. Dates describe creation, refresh and expiry, not a complete activity history.">;
  readonly "authSessionsEmpty": MessageCall<"No unexpired browser sessions">;
  readonly "authSessionDevice": MessageCall<"Browser / device">;
  readonly "authSessionIp": MessageCall<"IP address">;
  readonly "authSessionExpires": MessageCall<"Expires">;
  readonly "authSessionUpdated": MessageCall<"Last session refresh: {time}">;
  readonly "authSessionRevokeTitle": MessageCall<"Revoke this browser session?">;
  readonly "authSessionRevokeDescription": MessageCall<"This session will stop authenticating requests. Revoking your current session signs you out. Other sessions, API keys and connected applications are unchanged.">;
  readonly "authSessionRevoked": MessageCall<"Browser session revoked">;
  readonly "authSessionAbsent": MessageCall<"This session was already absent">;
  readonly "authSessionFailed": MessageCall<"Could not revoke the browser session">;
  readonly "authReadFailed": MessageCall<"Could not load current identity evidence. Retry or reload this page.">;
  readonly "authRefresh": MessageCall<"Refresh">;
  readonly "authPrevious": MessageCall<"Previous">;
  readonly "authNext": MessageCall<"Next">;
  readonly "authPage": MessageCall<"Page {page}">;
  readonly "authSnapshotAt": MessageCall<"Read at {time}">;
  readonly "authUnknown": MessageCall<"Unknown">;
  readonly "authDiagnosticsTitle": MessageCall<"Authentication evidence">;
  readonly "authEvidenceLimits": MessageCall<"Successful authentication facts from retained, consent-linked analytics. This is not a complete audit log and does not record all failed attempts. Missing records do not prove an attempt failed or never happened.">;
  readonly "authNoEvents": MessageCall<"No retained authentication facts">;
  readonly "authRecentLimit": MessageCall<"Showing the {count} most recent retained records">;
  readonly "authEventTitle": MessageCall<"Event">;
  readonly "authEventName": MessageCall<"{name, select, sign_up {Account created} login {Signed in} email_verified {Email verified} other {Authentication fact}}">;
  readonly "authEventMethod": MessageCall<"Method">;
  readonly "authMethodName": MessageCall<"{method, select, password {Password} google {Google} github {GitHub} oidc {OIDC} passkey {Passkey} other {Unknown / not recorded}}">;
  readonly "authEmailLimits": MessageCall<"Verification and recovery mail metadata matching the current email address. Acceptance is not proof of inbox delivery; local simulation does not send mail. No message content or verification proofs are shown.">;
  readonly "authNoEmails": MessageCall<"No matching retained authentication mail">;
  readonly "authEmailTitle": MessageCall<"Email">;
  readonly "authEmailType": MessageCall<"{type, select, email_verification {Email verification} password_reset {Password recovery} other {Authentication mail}}">;
  readonly "authSubmissionTitle": MessageCall<"Submission">;
  readonly "authEmailSubmission": MessageCall<"{state, select, pending {Pending} sending {Sending} accepted {Accepted by transport} not_accepted {Not accepted} simulated {Local simulation} other {Unknown}}">;
  readonly "authDeliveryTitle": MessageCall<"Delivery observation">;
  readonly "authEmailDelivery": MessageCall<"{state, select, deferred {Deferred} delivered {Delivered} bounced {Bounced} failed {Failed} rejected {Rejected} conflicting {Conflicting observations} other {Not observed}}">;
  readonly "authEmailAcceptedAt": MessageCall<"Accepted by application at">;
  readonly "authFailureCode": MessageCall<"Failure code">;
}

export interface ClientAdminUsersMessages extends MessageObject<MessageCatalog["Client"]["Admin"]["Users"]> {
  readonly "accountCredential": MessageCall<"Account-wide">;
  readonly "listActions": MessageCall<"Actions">;
  readonly "backToUsers": MessageCall<"Back to users">;
  readonly "clientId": MessageCall<"Client ID">;
  readonly "authorizedAt": MessageCall<"Authorized">;
  readonly "admin": MessageCall<"Admin">;
  readonly "title": MessageCall<"Users">;
  readonly "metadataTitle": MessageCall<"User Management">;
  readonly "metadataDescription": MessageCall<"Manage all users">;
  readonly "notFoundTitle": MessageCall<"User Not Found">;
  readonly "notFoundDescription": MessageCall<"The requested user could not be found">;
  readonly "detailTitle": MessageCall<"User Details">;
  readonly "noEmail": MessageCall<"No email">;
  readonly "notProvided": MessageCall<"Not provided">;
  readonly "never": MessageCall<"Never">;
  readonly "passwordSet": MessageCall<"Set">;
  readonly "passwordNotSet": MessageCall<"Not set">;
  readonly "verified": MessageCall<"Verified">;
  readonly "unverified": MessageCall<"Unverified">;
  readonly "detailMetadataTitle": MessageCall<"{name} - User Details">;
  readonly "detailMetadataDescription": MessageCall<"User details for {email}">;
  readonly "userId": MessageCall<"User ID: {id}">;
  readonly "role": MessageCall<"{role, select, admin {admin} user {user} other {{role}}}">;
  readonly "banned": MessageCall<"Banned">;
  readonly "contactInformation": MessageCall<"Contact Information">;
  readonly "sendEmail": MessageCall<"Send email">;
  readonly "sendNotification": MessageCall<"Send notification">;
  readonly "email": MessageCall<"Email">;
  readonly "firstName": MessageCall<"First Name">;
  readonly "lastName": MessageCall<"Last Name">;
  readonly "signUpIpAddress": MessageCall<"Sign-up IP Address">;
  readonly "accountDetails": MessageCall<"Account Details">;
  readonly "created": MessageCall<"Created">;
  readonly "lastActive": MessageCall<"Last Active">;
  readonly "lastUpdated": MessageCall<"Last Updated">;
  readonly "password": MessageCall<"Password">;
  readonly "googleAccount": MessageCall<"Google Account">;
  readonly "emailVerified": MessageCall<"Email Verified">;
  readonly "noPasskeys": MessageCall<"No passkeys configured">;
  readonly "passkey": MessageCall<"Passkey">;
  readonly "counter": MessageCall<"Counter:">;
  readonly "aaguid": MessageCall<"AAGUID:">;
  readonly "device": MessageCall<"Device:">;
  readonly "passkeys": MessageCall<"Passkeys ({count, number})">;
  readonly "name": MessageCall<"Name">;
  readonly "columnRole": MessageCall<"Role">;
  readonly "status": MessageCall<"Status">;
  readonly "accountStatus": MessageCall<"{status, select, active {active} inactive {inactive} other {{status}}}">;
  readonly "copyId": MessageCall<"Copy user ID">;
  readonly "copyEmail": MessageCall<"Copy email">;
  readonly "fetchError": MessageCall<"Failed to fetch users">;
  readonly "loading": MessageCall<"Loading...">;
  readonly "empty": MessageCall<"No users found">;
  readonly "filterEmails": MessageCall<"Filter emails...">;
  readonly "itemSingular": MessageCall<"user">;
  readonly "itemPlural": MessageCall<"users">;
  readonly "bannedOnly": MessageCall<"Banned only">;
  readonly "error": MessageCall<"Error: {message}">;
  readonly "internalReason": MessageCall<"Internal reason">;
  readonly "internalReasonDescription": MessageCall<"Staff only, never sent to the user.">;
  readonly "externalReason": MessageCall<"Reason to send the user (optional)">;
  readonly "noNoticeAddress": MessageCall<"No email address on file, so no notice can be sent.">;
  readonly "externalReasonDescription": MessageCall<"This exact text appears in the email. Leave it blank to send the notice without a reason.">;
  readonly "banError": MessageCall<"Could not ban the account.">;
  readonly "banQueueFailed": MessageCall<"Account banned. The notice could not be queued; send it by hand.">;
  readonly "banQueued": MessageCall<"Account banned. A notice was queued.">;
  readonly "banSilent": MessageCall<"Account banned. No notice was sent.">;
  readonly "banning": MessageCall<"Banning...">;
  readonly "banConfirm": MessageCall<"Ban and revoke access">;
  readonly "banTitle": MessageCall<"Ban this account">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "alsoBlockEmail": MessageCall<"Also block this address from registering again">;
  readonly "banDescription": MessageCall<"This signs the user out of every browser and revokes their API keys and OAuth grants. Cached credentials may remain usable for up to {minutes, number} minutes.">;
  readonly "banInternalPlaceholder": MessageCall<"Card testing from 40+ accounts">;
  readonly "banExternalPlaceholder": MessageCall<"Repeated chargebacks on this account.">;
  readonly "banSendEmail": MessageCall<"Email the user about this ban">;
  readonly "banSendEmailDescription": MessageCall<"Unchecking this bans the account silently. Emailing a confirmed fraudster invites bounces and spam complaints, which cost sender reputation.">;
  readonly "alsoBlockEmailDescription": MessageCall<"Adds an ordinary blocklist entry. It stops new sign-ups at this address and bans nobody else.">;
  readonly "confirmEmail": MessageCall<"Type <address>{email}</address> to confirm">;
  readonly "unbanError": MessageCall<"Could not lift the ban.">;
  readonly "unbanQueueFailed": MessageCall<"Ban lifted. The notice could not be queued; send it by hand.">;
  readonly "unbanQueued": MessageCall<"Ban lifted. A notice was queued.">;
  readonly "unbanSilent": MessageCall<"Ban lifted. No notice was sent.">;
  readonly "unbanning": MessageCall<"Lifting...">;
  readonly "unbanTitle": MessageCall<"Lift this ban">;
  readonly "unbanRestoresSignIn": MessageCall<"Unban restores sign-in, and nothing else.">;
  readonly "unbanApiKeys": MessageCall<"API keys stay revoked. The account has to create new ones.">;
  readonly "unbanOAuth": MessageCall<"OAuth grants stay revoked. Each client has to be re-authorized.">;
  readonly "unbanInvitations": MessageCall<"Sent invitations stay revoked. They have to be re-sent.">;
  readonly "unbanMemberships": MessageCall<"Team memberships were never touched, so they are intact.">;
  readonly "unbanTrial": MessageCall<"The free trial is not available again; the trial stamp is still set.">;
  readonly "unbanSubscriptions": MessageCall<"{count, plural, one {The cancelled subscription is gone} other {The # cancelled subscriptions are gone}}. The owner has to subscribe again, and the unused part of the paid period is not refunded — issue a refund by hand in Stripe if one is owed.">;
  readonly "unbanDescription": MessageCall<"The account can sign in again as soon as this lands.">;
  readonly "unbanInternalPlaceholder": MessageCall<"Appeal upheld; the chargebacks were fraud on their card">;
  readonly "unbanExternalPlaceholder": MessageCall<"Thanks for your patience while we reviewed this.">;
  readonly "unbanSendEmail": MessageCall<"Email the user that their account is restored">;
  readonly "unbanSendEmailDescription": MessageCall<"The notice lists what did not come back, not just that access is back.">;
  readonly "billingInterval": MessageCall<"{interval, select, month {month} year {year} day {day} week {week} other {{interval}}}">;
  readonly "subscriptionStatus": MessageCall<"{status, select, active {active} canceled {canceled} incomplete {incomplete} incomplete_expired {incomplete_expired} past_due {past_due} paused {paused} trialing {trialing} unpaid {unpaid} other {{status}}}">;
  readonly "cancelImmediately": MessageCall<"Its subscription is cancelled immediately. There is no refund and no credit.">;
  readonly "noSubscription": MessageCall<"No active subscription; nothing to cancel.">;
  readonly "ownedTeams": MessageCall<"Teams they own">;
  readonly "noOwnedTeams": MessageCall<"They own no team, so no subscription is cancelled.">;
  readonly "memberTeams": MessageCall<"Teams they only belong to — not affected">;
  readonly "historyEmpty": MessageCall<"This account has never been banned.">;
  readonly "historyInternalReason": MessageCall<"Internal reason:">;
  readonly "historyExternalReason": MessageCall<"Sent to the user:">;
  readonly "historyTitle": MessageCall<"Ban history">;
  readonly "otherMembersLosePlan": MessageCall<"{count, plural, one {# other person loses} other {# other people lose}} their paid plan today.">;
  readonly "unpaidInvoices": MessageCall<"{amount} across {count, plural, one {# unpaid invoice stops} other {# unpaid invoices stops}} being collected automatically. The debt is not written off; re-enable it per invoice in Stripe.">;
  readonly "impactWarning": MessageCall<"This cannot be undone. Lifting the ban does not restore the subscription — the team has to subscribe again, and the unused part of the period is not refunded.">;
  readonly "impactCredentials": MessageCall<"{keys, number} API {keys, plural, one {key} other {keys, number}} and {apps, number} connected {apps, plural, one {application} other {applications}} will be revoked.">;
  readonly "impactInvitations": MessageCall<"{count, number} pending {count, plural, one {invitation} other {invitations, number}} they sent will be revoked too.">;
  readonly "impactNoInvitations": MessageCall<"They have no pending invitations.">;
  readonly "unbanned": MessageCall<"Unbanned">;
  readonly "historyActor": MessageCall<"by <person>{actor}</person>">;
  readonly "historyNoticeSent": MessageCall<"A notice was queued; delivery is not confirmed.">;
  readonly "historyNoticeNotSent": MessageCall<"No notice was queued.">;
  readonly "historySubscriptionsCancelled": MessageCall<"{count, number} {count, plural, one {subscription} other {subscriptions, number}} cancelled.">;
  readonly "suspensionTitle": MessageCall<"Account suspension">;
  readonly "suspensionDescription": MessageCall<"A ban keeps the account and takes away every way to authenticate. It never deletes anything, never removes a team member, and never transfers ownership.">;
  readonly "adminBanGuard": MessageCall<"This account is an admin. Change its role to <role>user</role> before banning it, so a banned account is never an admin account.">;
  readonly "bannedOn": MessageCall<"Banned on {date}.">;
  readonly "bannedWithoutDate": MessageCall<"Banned.">;
  readonly "cancellationPending": MessageCall<"Subscription cancellation pending on {teams}. A retry job is queued; check back, and cancel by hand in Stripe if it stays stuck.">;
  readonly "accessAllowed": MessageCall<"Access allowed">;
  readonly "accessAlreadyBanned": MessageCall<"This account was already banned. Access cleanup was run again; no new notice was queued.">;
  readonly "accessAlreadyUnbanned": MessageCall<"This account already had access. No new notice was queued.">;
  readonly "accessBanNoAddress": MessageCall<"Account banned. No notice was queued because no email address is on file.">;
  readonly "accessUnbanNoAddress": MessageCall<"Ban lifted. No notice was queued because no email address is on file.">;
  readonly "accessBanCounts": MessageCall<"Revoked {keys, number} API keys, {apps, number} OAuth grants and {invitations, number} invitations. {subscriptions, number} subscription cancellations completed or accepted for retry.">;
  readonly "accessCancellationFailed": MessageCall<"{count, number} subscription cancellations failed and no retry could be queued. Check these workspaces and cancel manually in Stripe.">;
  readonly "accessCancellationPending": MessageCall<"Cancellation is not confirmed for {teams}. Check the workspace billing state and queued retries; cancel manually in Stripe if needed.">;
  readonly "accessCustomerRetained": MessageCall<"The Stripe customer, invoice history and saved cards remain. A ban does not refund payments, remove memberships or transfer ownership.">;
  readonly "accessUnbanCustomer": MessageCall<"The Stripe customer, invoice history and saved cards are retained for a new subscription.">;
  readonly "accessHistorySubscriptions": MessageCall<"{count, number} subscription cancellations completed or accepted for retry.">;
}

export interface ClientAdminMessages extends MessageObject<MessageCatalog["Client"]["Admin"]> {
  readonly "Analytics": ClientAdminAnalyticsMessages;
  readonly "Billing": ClientAdminBillingMessages;
  readonly "BlockedEmails": ClientAdminBlockedEmailsMessages;
  readonly "CmsLabels": ClientAdminCmsLabelsMessages;
  readonly "CmsTools": ClientAdminCmsToolsMessages;
  readonly "Cms": ClientAdminCmsMessages;
  readonly "Config": ClientAdminConfigMessages;
  readonly "CustomerApiKeys": ClientAdminCustomerApiKeysMessages;
  readonly "DatabaseDictionary": ClientAdminDatabaseDictionaryMessages;
  readonly "DatabaseExplorer": ClientAdminDatabaseExplorerMessages;
  readonly "DatabaseScenarios": ClientAdminDatabaseScenariosMessages;
  readonly "Database": ClientAdminDatabaseMessages;
  readonly "Editor": ClientAdminEditorMessages;
  readonly "FeedbackInbox": ClientAdminFeedbackInboxMessages;
  readonly "Feedback": ClientAdminFeedbackMessages;
  readonly "IconErrors": ClientAdminIconErrorsMessages;
  readonly "MailInbox": ClientAdminMailInboxMessages;
  readonly "MailOperations": ClientAdminMailOperationsMessages;
  readonly "MailOutbound": ClientAdminMailOutboundMessages;
  readonly "OAuthApps": ClientAdminOAuthAppsMessages;
  readonly "Operations": ClientAdminOperationsMessages;
  readonly "Resources": ClientAdminResourcesMessages;
  readonly "Seo": ClientAdminSeoMessages;
  readonly "Shell": ClientAdminShellMessages;
  readonly "SystemFeedback": ClientAdminSystemFeedbackMessages;
  readonly "Teams": ClientAdminTeamsMessages;
  readonly "UserDetail": ClientAdminUserDetailMessages;
  readonly "Users": ClientAdminUsersMessages;
}

export interface ClientAnalyticsConsentstatusMessages extends MessageObject<MessageCatalog["Client"]["AnalyticsConsent"]["status"]> {
  readonly "unknown": MessageCall<"No choice saved. Analytics stays off.">;
  readonly "denied": MessageCall<"Analytics declined.">;
  readonly "granted": MessageCall<"Analytics allowed.">;
}

export interface ClientAnalyticsConsentMessages extends MessageObject<MessageCatalog["Client"]["AnalyticsConsent"]> {
  readonly "preferences": MessageCall<"Analytics preferences">;
  readonly "title": MessageCall<"Usage analytics">;
  readonly "description": MessageCall<"Allow this browser to send site usage and related activity to Google Analytics. You can change your choice here at any time.">;
  readonly "status": ClientAnalyticsConsentstatusMessages;
  readonly "allow": MessageCall<"Allow analytics">;
  readonly "reject": MessageCall<"Decline analytics">;
  readonly "withdraw": MessageCall<"Withdraw consent">;
  readonly "unavailable": MessageCall<"Analytics is currently unavailable for this deployment.">;
}

export interface ClientApiScopeSummaryresourcesMessages extends MessageObject<MessageCatalog["Client"]["ApiScopeSummary"]["resources"]> {
  readonly "profile": MessageCall<"your profile">;
  readonly "teams": MessageCall<"teams">;
  readonly "members": MessageCall<"members">;
  readonly "invites": MessageCall<"invitations">;
  readonly "billing": MessageCall<"billing">;
  readonly "promotion": MessageCall<"promotions">;
  readonly "api-keys": MessageCall<"API keys">;
}

export interface ClientApiScopeSummaryMessages extends MessageObject<MessageCatalog["Client"]["ApiScopeSummary"]> {
  readonly "fullAccess": MessageCall<"Full access">;
  readonly "readOnlyAccess": MessageCall<"Read-only access to {resources}">;
  readonly "partialAccess": MessageCall<"Access to {resources}">;
  readonly "noAccess": MessageCall<"No access">;
  readonly "scopeCount": MessageCall<"{count, plural, one {# scope} other {# scopes}}">;
  readonly "resources": ClientApiScopeSummaryresourcesMessages;
}

export interface ClientApiScopesMessages extends MessageObject<MessageCatalog["Client"]["ApiScopes"]> {
  readonly "profile:read": MessageCall<"Read your account profile, sessions, and preferences.">;
  readonly "profile:write": MessageCall<"Update your account profile and revoke your sessions.">;
  readonly "teams:read": MessageCall<"List the teams you belong to and read their details.">;
  readonly "teams:write": MessageCall<"Create teams and change team details.">;
  readonly "members:read": MessageCall<"List the members of your teams.">;
  readonly "members:write": MessageCall<"Change and remove members of your teams.">;
  readonly "invites:write": MessageCall<"Send and revoke invitations to your teams.">;
  readonly "billing:read": MessageCall<"Read workspace subscriptions, entitlements, balances, and usage history.">;
  readonly "billing:write": MessageCall<"Start purchases for your workspaces.">;
  readonly "promotion:read": MessageCall<"Read your personal referrals, promotion enrollments, and rewards.">;
  readonly "promotion:write": MessageCall<"Claim your personal check-in rewards and redeem entitlement codes.">;
  readonly "api-keys:read": MessageCall<"List the API keys on your account and when they were last used.">;
  readonly "api-keys:write": MessageCall<"Create and revoke API keys on your account.">;
}

export interface ClientAuthCommonMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["Common"]> {
  readonly "emailLabel": MessageCall<"Email">;
  readonly "emailDescription": MessageCall<"Enter the email address for your account.">;
  readonly "emailPlaceholder": MessageCall<"Email address">;
  readonly "passwordPlaceholder": MessageCall<"Password">;
  readonly "passwordDescription": MessageCall<"Enter the password you use to sign in.">;
  readonly "or": MessageCall<"Or">;
  readonly "signIn": MessageCall<"Sign In">;
  readonly "signInWithProvider": MessageCall<"Sign in with {provider}">;
  readonly "signUpWithProvider": MessageCall<"Sign up with {provider}">;
  readonly "linkProvider": MessageCall<"Link {provider}">;
  readonly "connectingProvider": MessageCall<"Connecting to {provider}…">;
  readonly "socialStartError": MessageCall<"Could not connect to {provider}. Check your connection and try again.">;
  readonly "socialCallbackError": MessageCall<"Sign-in was cancelled or could not be completed. Try again or use another sign-in method.">;
  readonly "socialLinkConflict": MessageCall<"This provider account cannot be linked to your account. Use a different provider account or sign in with your existing method.">;
  readonly "socialAccountNotLinked": MessageCall<"An account with this email already exists. Sign in with your existing method, then link this provider in Security settings.">;
  readonly "backToSignIn": MessageCall<"Back to sign in">;
  readonly "backToLogin": MessageCall<"Back to login">;
  readonly "genericError": MessageCall<"Something went wrong">;
  readonly "errorCaptcha": MessageCall<"Please complete the captcha">;
  readonly "errorEmailAlreadyVerified": MessageCall<"Email is already verified">;
}

export interface ClientAuthEmailVerificationDialogMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["EmailVerificationDialog"]> {
  readonly "title": MessageCall<"Verify your email">;
  readonly "description": MessageCall<"Please verify your email address to access all features. We sent a verification link to {email}. The verification link will expire in {hours, plural, =1 {1 hour} other {# hours}}.">;
  readonly "devModeTitle": MessageCall<"Development mode">;
  readonly "devModeDescription": MessageCall<"You can find the verification link in the console.">;
  readonly "toastSending": MessageCall<"Sending verification email...">;
  readonly "toastSent": MessageCall<"Verification email sent">;
  readonly "toastCloseWarning": MessageCall<"Please verify your email before you continue">;
  readonly "sending": MessageCall<"Sending...">;
  readonly "cooldown": MessageCall<"Please wait 1 minute before sending again">;
  readonly "resend": MessageCall<"Send verification email again">;
}

export interface ClientAuthForgotPasswordmetaMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["ForgotPassword"]["meta"]> {
  readonly "title": MessageCall<"Forgot Password">;
  readonly "description": MessageCall<"Reset your password">;
}

export interface ClientAuthForgotPasswordMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["ForgotPassword"]> {
  readonly "meta": ClientAuthForgotPasswordmetaMessages;
  readonly "changePasswordTitle": MessageCall<"Change Password">;
  readonly "forgotPasswordTitle": MessageCall<"Forgot Password">;
  readonly "description": MessageCall<"Enter your email address and we'll send you instructions to reset your password.">;
  readonly "sendInstructions": MessageCall<"Send Reset Instructions">;
  readonly "backToSettings": MessageCall<"Back to settings">;
  readonly "checkEmailTitle": MessageCall<"Check your email">;
  readonly "checkEmailDescription": MessageCall<"If an account exists with that email, we've sent you instructions to reset your password.">;
  readonly "toastSending": MessageCall<"Sending reset instructions...">;
  readonly "toastSent": MessageCall<"Reset instructions sent">;
}

export interface ClientAuthResetPasswordmetaMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["ResetPassword"]["meta"]> {
  readonly "title": MessageCall<"Reset Password">;
  readonly "description": MessageCall<"Set a new password for your account">;
}

export interface ClientAuthResetPasswordMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["ResetPassword"]> {
  readonly "meta": ClientAuthResetPasswordmetaMessages;
  readonly "title": MessageCall<"Reset Password">;
  readonly "description": MessageCall<"Enter your new password below.">;
  readonly "newPasswordLabel": MessageCall<"New Password">;
  readonly "confirmPasswordLabel": MessageCall<"Confirm Password">;
  readonly "submit": MessageCall<"Reset Password">;
  readonly "successTitle": MessageCall<"Password Reset Successfully">;
  readonly "successDescription": MessageCall<"Your password has been reset. You can now log in with your new password.">;
  readonly "goToLogin": MessageCall<"Go to Login">;
  readonly "toastResetting": MessageCall<"Resetting password...">;
  readonly "toastResetSuccess": MessageCall<"Password reset successfully">;
  readonly "invalidLinkTitle": MessageCall<"Invalid Reset Link">;
  readonly "invalidLinkDescription": MessageCall<"This password reset link is invalid or has expired. Please request a new one.">;
  readonly "requestNewLink": MessageCall<"Request New Reset Link">;
  readonly "errorInvalidToken": MessageCall<"Invalid or expired reset token">;
  readonly "errorTokenExpired": MessageCall<"Reset token has expired">;
}

export interface ClientAuthSignInmetaMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["SignIn"]["meta"]> {
  readonly "title": MessageCall<"Sign In">;
  readonly "description": MessageCall<"Sign in to your account">;
}

export interface ClientAuthSignInMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["SignIn"]> {
  readonly "meta": ClientAuthSignInmetaMessages;
  readonly "heading": MessageCall<"Sign in to your account">;
  readonly "noAccountPrompt": MessageCall<"Or">;
  readonly "createAccountLink": MessageCall<"create a new account">;
  readonly "signInWithPasskey": MessageCall<"Sign in with a Passkey">;
  readonly "authenticatingPasskey": MessageCall<"Authenticating...">;
  readonly "signInWithPassword": MessageCall<"Sign In with Password">;
  readonly "signingIn": MessageCall<"Signing in...">;
  readonly "forgotPassword": MessageCall<"Forgot your password?">;
  readonly "toastPasskeyAuthError": MessageCall<"Authentication failed">;
  readonly "toastAuthSuccess": MessageCall<"Authentication successful">;
  readonly "toastSigningIn": MessageCall<"Signing you in...">;
  readonly "toastSignInSuccess": MessageCall<"Signed in successfully">;
  readonly "errorInvalidCredentials": MessageCall<"Invalid email or password">;
  readonly "errorAccountSuspended": MessageCall<"This account is suspended. Contact support for help.">;
  readonly "errorEmailNotVerified": MessageCall<"Verify your email before signing in.">;
}

export interface ClientAuthSignUpmetaMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["SignUp"]["meta"]> {
  readonly "title": MessageCall<"Sign Up">;
  readonly "description": MessageCall<"Create a new account">;
}

export interface ClientAuthSignUpMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["SignUp"]> {
  readonly "meta": ClientAuthSignUpmetaMessages;
  readonly "heading": MessageCall<"Create your account">;
  readonly "hasAccountPrompt": MessageCall<"Already have an account?">;
  readonly "signInLink": MessageCall<"Sign in">;
  readonly "createAccountWithPassword": MessageCall<"Create Account with Password">;
  readonly "firstNamePlaceholder": MessageCall<"First Name">;
  readonly "lastNamePlaceholder": MessageCall<"Last Name">;
  readonly "agreementPrefix": MessageCall<"By signing up, you agree to our">;
  readonly "termsOfService": MessageCall<"Terms of Service">;
  readonly "and": MessageCall<"and">;
  readonly "privacyPolicy": MessageCall<"Privacy Policy">;
  readonly "toastCreatingAccount": MessageCall<"Creating your account...">;
  readonly "toastAccountCreated": MessageCall<"Account created successfully">;
  readonly "errorEmailTaken": MessageCall<"Email already taken">;
  readonly "errorEmailNotAllowed": MessageCall<"This email address cannot be used to register.">;
}

export interface ClientAuthTeamInvitemetaMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["TeamInvite"]["meta"]> {
  readonly "title": MessageCall<"Accept Team Invitation">;
  readonly "description": MessageCall<"Accept an invitation to join a team">;
}

export interface ClientAuthTeamInviteMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["TeamInvite"]> {
  readonly "meta": ClientAuthTeamInvitemetaMessages;
  readonly "acceptingTitle": MessageCall<"Accepting Invitation">;
  readonly "acceptingDescription": MessageCall<"Please wait while we process your team invitation...">;
  readonly "errorTitle": MessageCall<"Invitation Error">;
  readonly "errorDescriptionFallback": MessageCall<"Failed to process the invitation">;
  readonly "errorAlreadyMember": MessageCall<"You are already a member of this team.">;
  readonly "errorTeamLimitReached": MessageCall<"You've reached the maximum number of teams you can join.">;
  readonly "errorExpiredOrRevoked": MessageCall<"The invitation may have expired or been revoked.">;
  readonly "invalidLinkTitle": MessageCall<"Invalid Invitation Link">;
  readonly "invalidLinkDescription": MessageCall<"The invitation link is invalid or has expired.">;
  readonly "goToDashboard": MessageCall<"Go to Dashboard">;
  readonly "notFoundTitle": MessageCall<"Invitation Not Found">;
  readonly "notFoundDescription": MessageCall<"The team invitation you're looking for doesn't exist or has expired.">;
  readonly "notFoundReasonsIntro": MessageCall<"This could be because:">;
  readonly "notFoundReasonIncorrectUrl": MessageCall<"The invitation URL is incorrect">;
  readonly "notFoundReasonRevoked": MessageCall<"The invitation has been revoked by the team admin">;
  readonly "notFoundReasonExpired": MessageCall<"The invitation has expired">;
  readonly "toastProcessing": MessageCall<"Processing your invitation...">;
  readonly "toastAcceptError": MessageCall<"Failed to accept team invitation">;
  readonly "toastAcceptSuccess": MessageCall<"You've successfully joined the team!">;
  readonly "toastInvalidToken": MessageCall<"Invalid invitation token">;
  readonly "errorUnexpected": MessageCall<"An unexpected error occurred while accepting the invitation">;
}

export interface ClientAuthVerifyEmailmetaMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["VerifyEmail"]["meta"]> {
  readonly "title": MessageCall<"Verify Email">;
  readonly "description": MessageCall<"Verify your email address">;
}

export interface ClientAuthVerifyEmailMessages extends MessageObject<MessageCatalog["Client"]["Auth"]["VerifyEmail"]> {
  readonly "meta": ClientAuthVerifyEmailmetaMessages;
  readonly "verifyingTitle": MessageCall<"Verifying Email">;
  readonly "verifyingDescription": MessageCall<"Please wait while we verify your email address...">;
  readonly "failedTitle": MessageCall<"Verification failed">;
  readonly "failedDescription": MessageCall<"Failed to verify email">;
  readonly "notFoundTitle": MessageCall<"Invalid Verification Link">;
  readonly "notFoundDescription": MessageCall<"The verification link you clicked is invalid or has expired. This can happen if:">;
  readonly "notFoundReasonExpired": MessageCall<"The link has expired (verification links are valid for 24 hours)">;
  readonly "notFoundReasonAlreadyVerified": MessageCall<"You've already verified your email">;
  readonly "notFoundReasonModified": MessageCall<"The link was modified or is incomplete">;
  readonly "goToHome": MessageCall<"Go to Home">;
  readonly "toastVerifying": MessageCall<"Verifying your email...">;
  readonly "toastVerifySuccess": MessageCall<"Email verified successfully">;
  readonly "toastVerifyFailed": MessageCall<"Failed to verify email">;
  readonly "toastInvalidToken": MessageCall<"Invalid verification token">;
  readonly "errorTokenNotFound": MessageCall<"Verification token not found or expired">;
  readonly "requestDescription": MessageCall<"Enter your email address to request a verification link.">;
}

export interface ClientAuthMessages extends MessageObject<MessageCatalog["Client"]["Auth"]> {
  readonly "Common": ClientAuthCommonMessages;
  readonly "EmailVerificationDialog": ClientAuthEmailVerificationDialogMessages;
  readonly "ForgotPassword": ClientAuthForgotPasswordMessages;
  readonly "ResetPassword": ClientAuthResetPasswordMessages;
  readonly "SignIn": ClientAuthSignInMessages;
  readonly "SignUp": ClientAuthSignUpMessages;
  readonly "TeamInvite": ClientAuthTeamInviteMessages;
  readonly "VerifyEmail": ClientAuthVerifyEmailMessages;
}

export interface ClientBillingPlatformMessages extends MessageObject<MessageCatalog["Client"]["BillingPlatform"]> {
  readonly "title": MessageCall<"Usage and entitlements">;
  readonly "description": MessageCall<"View this workspace’s abilities, balances, purchases, and usage history.">;
  readonly "openHistory": MessageCall<"Usage and entitlements">;
  readonly "backToBilling": MessageCall<"Back to billing">;
  readonly "entitlements": MessageCall<"Effective abilities">;
  readonly "balances": MessageCall<"Credits and quotas">;
  readonly "grants": MessageCall<"Grants and expiry">;
  readonly "usage": MessageCall<"Usage history">;
  readonly "purchases": MessageCall<"Purchases">;
  readonly "timeline": MessageCall<"Operation timeline">;
  readonly "empty": MessageCall<"No records match these filters.">;
  readonly "noEntitlements": MessageCall<"No additional abilities have been granted.">;
  readonly "next": MessageCall<"Next page">;
  readonly "reset": MessageCall<"Clear filters">;
  readonly "apply": MessageCall<"Apply filters">;
  readonly "stateFilter": MessageCall<"Status">;
  readonly "allStates": MessageCall<"All statuses">;
  readonly "resourceKind": MessageCall<"Resource type">;
  readonly "resourceId": MessageCall<"Resource ID">;
  readonly "from": MessageCall<"From (UTC)">;
  readonly "until": MessageCall<"Before (UTC)">;
  readonly "operation": MessageCall<"Operation">;
  readonly "created": MessageCall<"Created">;
  readonly "updated": MessageCall<"Updated">;
  readonly "amount": MessageCall<"Amount">;
  readonly "reserved": MessageCall<"Reserved">;
  readonly "consumed": MessageCall<"Consumed">;
  readonly "available": MessageCall<"Available">;
  readonly "expires": MessageCall<"Expires">;
  readonly "never": MessageCall<"No expiry">;
  readonly "revision": MessageCall<"Revision {revision, number}">;
  readonly "purchase": MessageCall<"Buy {name}">;
  readonly "pendingNotice": MessageCall<"Payment or grants may still be pending. Returning from checkout does not confirm payment.">;
  readonly "grantStatus": MessageCall<"{status, select, scheduled {Scheduled} pending {Pending grant} processing {Processing} retry_wait {Retry pending} blocked {Blocked} succeeded {Granted} canceled {Canceled} other {Unknown}}">;
  readonly "reviewRequired": MessageCall<"This purchase needs a billing review.">;
  readonly "grantPending": MessageCall<"Grant status">;
  readonly "noPermission": MessageCall<"Your current role does not allow access to billing history.">;
  readonly "disabled": MessageCall<"Billing is not configured for this deployment.">;
  readonly "errorTargetInvalid": MessageCall<"Choose a valid workspace and resource.">;
  readonly "errorResourceNotFound": MessageCall<"This resource is unavailable in this workspace.">;
  readonly "errorTrustedUsageOnly": MessageCall<"Usage settlement is available only to trusted server code.">;
  readonly "errorBillingDisabled": MessageCall<"Billing is not configured.">;
  readonly "errorRequestConflict": MessageCall<"This request key was already used with different purchase details. Retry the original request.">;
  readonly "errorPurchaseUnavailable": MessageCall<"This product is not currently available for purchase.">;
  readonly "errorProviderUnavailable": MessageCall<"Checkout is temporarily unavailable. Retry with the same request key.">;
  readonly "errorInvalidFilters": MessageCall<"The history filters or cursor are invalid.">;
  readonly "errorCollectorMissing": MessageCall<"This operation has no registered server usage collector.">;
  readonly "errorUsageInvalid": MessageCall<"The collected usage is invalid.">;
  readonly "errorMeterUnavailable": MessageCall<"This meter is not available for the selected target.">;
  readonly "status": MessageCall<"{status, select, reserved {Reserved} started {Running} reconciliation_required {Needs reconciliation} committed {Settled} released {Released} pending {Pending payment} paid {Paid} canceled {Canceled} refunded {Refunded} disputed {Disputed} scheduled {Scheduled} processing {Processing} retry_wait {Retry pending} blocked {Blocked} succeeded {Granted} active {Active} expired {Expired} revoked {Revoked} other {Unknown}}">;
  readonly "kind": MessageCall<"{kind, select, feature {Feature} capacity {Capacity} period_quota {Periodic quota} credit {Credits} credit_grant {Credits} other {Entitlement}}">;
  readonly "event": MessageCall<"{type, select, reserved {Reserved} started {Started} reconciliation_required {Reconciliation required} committed {Settled} released {Released} extended {Reservation extended} other {Billing update}}">;
}

export interface ClientBlogPostNotFoundMessages extends MessageObject<MessageCatalog["Client"]["Blog"]["PostNotFound"]> {
  readonly "title": MessageCall<"Blog Post Not Found">;
  readonly "description": MessageCall<"The blog post you're looking for doesn't exist or has been removed.">;
  readonly "backToBlog": MessageCall<"Back to Blog">;
}

export interface ClientBlogMessages extends MessageObject<MessageCatalog["Client"]["Blog"]> {
  readonly "PostNotFound": ClientBlogPostNotFoundMessages;
}

export interface ClientCommonMessages extends MessageObject<MessageCatalog["Client"]["Common"]> {
  readonly "close": MessageCall<"Close">;
  readonly "breadcrumb": MessageCall<"Breadcrumb">;
  readonly "navigationLoading": MessageCall<"Loading page">;
  readonly "cancel": MessageCall<"Cancel">;
  readonly "copied": MessageCall<"Copied">;
  readonly "copyFailed": MessageCall<"Could not copy to the clipboard">;
  readonly "moreTags": MessageCall<"{count, plural, one {# more tag} other {# more tags}}">;
}

export interface ClientDashboardBillingplanContentfreeMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Billing"]["planContent"]["free"]> {
  readonly "description": MessageCall<"The basics to try things out">;
  readonly "features": MessageRaw<readonly string[]>;
}

export interface ClientDashboardBillingplanContentproMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Billing"]["planContent"]["pro"]> {
  readonly "description": MessageCall<"For growing teams that need more">;
  readonly "features": MessageRaw<readonly string[]>;
}

export interface ClientDashboardBillingplanContententerpriseMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Billing"]["planContent"]["enterprise"]> {
  readonly "description": MessageCall<"For organizations running at scale">;
  readonly "features": MessageRaw<readonly string[]>;
}

export interface ClientDashboardBillingplanContentMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Billing"]["planContent"]> {
  readonly "free": ClientDashboardBillingplanContentfreeMessages;
  readonly "pro": ClientDashboardBillingplanContentproMessages;
  readonly "enterprise": ClientDashboardBillingplanContententerpriseMessages;
}

export interface ClientDashboardBillingaddonContentextra_2d_seatsMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Billing"]["addonContent"]["extra-seats"]> {
  readonly "description": MessageCall<"Extra seats for your team beyond your plan's included limit.">;
}

export interface ClientDashboardBillingaddonContentMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Billing"]["addonContent"]> {
  readonly "extra-seats": ClientDashboardBillingaddonContentextra_2d_seatsMessages;
}

export interface ClientDashboardBillingMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Billing"]> {
  readonly "breadcrumbDashboard": MessageCall<"Dashboard">;
  readonly "breadcrumbBilling": MessageCall<"Billing">;
  readonly "title": MessageCall<"Billing">;
  readonly "subtitle": MessageCall<"Manage your team's subscription and plan.">;
  readonly "currentPlanTitle": MessageCall<"Current plan">;
  readonly "planLabel": MessageCall<"Plan">;
  readonly "statusLabel": MessageCall<"Status">;
  readonly "renewsOn": MessageCall<"Renews on {date}">;
  readonly "endsOn": MessageCall<"Access ends on {date}">;
  readonly "trialEndsOn": MessageCall<"Free trial ends on {date}">;
  readonly "statusActive": MessageCall<"Active">;
  readonly "statusTrialing": MessageCall<"Trial">;
  readonly "statusPastDue": MessageCall<"Past due">;
  readonly "statusCanceled": MessageCall<"Canceled">;
  readonly "statusIncomplete": MessageCall<"Incomplete">;
  readonly "statusUnpaid": MessageCall<"Unpaid">;
  readonly "statusPaused": MessageCall<"Paused">;
  readonly "statusUnknown": MessageCall<"Unknown">;
  readonly "cancelScheduled": MessageCall<"Your subscription will end at the end of the current billing period.">;
  readonly "plansTitle": MessageCall<"Plans">;
  readonly "plansSubtitle": MessageCall<"Choose the plan that fits your team.">;
  readonly "seatsFeature": MessageCall<"{seats, plural, one {# seat} other {# seats}}">;
  readonly "projectsFeature": MessageCall<"{projects, plural, one {# project} other {# projects}}">;
  readonly "planContent": ClientDashboardBillingplanContentMessages;
  readonly "recurringPrice": MessageCall<"{interval, select, year {{price}<period>/yr</period>} other {{price}<period>/mo</period>}}">;
  readonly "addonUnitPrice": MessageCall<"{interval, select, year {{price}<period>/yr each</period>} other {{price}<period>/mo each</period>}}">;
  readonly "billingIntervalMonthly": MessageCall<"Monthly">;
  readonly "billingIntervalYearly": MessageCall<"Yearly">;
  readonly "yearlySaveBadge": MessageCall<"Save {percent, number}%">;
  readonly "yearlyEquivalentNote": MessageCall<"{price}/mo, billed yearly">;
  readonly "switchToYearly": MessageCall<"Switch to yearly billing">;
  readonly "switchToMonthly": MessageCall<"Switch to monthly billing">;
  readonly "billedYearly": MessageCall<"Billed yearly">;
  readonly "billedMonthly": MessageCall<"Billed monthly">;
  readonly "freePrice": MessageCall<"Free">;
  readonly "currentPlanBadge": MessageCall<"Current plan">;
  readonly "trialBadge": MessageCall<"{days, number}-day free trial">;
  readonly "subscribe": MessageCall<"Subscribe">;
  readonly "startFreeTrial": MessageCall<"Start {days, number}-day free trial">;
  readonly "changeToPlan": MessageCall<"Switch to {plan}">;
  readonly "cancelSubscription": MessageCall<"Cancel subscription">;
  readonly "resumeSubscription": MessageCall<"Resume subscription">;
  readonly "readOnlyNotice": MessageCall<"Only team admins can manage billing.">;
  readonly "billingDisabledNotice": MessageCall<"Billing is not configured for this deployment.">;
  readonly "checkoutDisabledNotice": MessageCall<"New purchases are temporarily unavailable. Existing subscriptions and payments continue to be processed.">;
  readonly "paymentDialogTitle": MessageCall<"Subscribe to {plan}">;
  readonly "completePaymentDialogTitle": MessageCall<"Pay for {plan}">;
  readonly "securePaymentInfo": MessageCall<"Your payment is secure and encrypted. We use Stripe, a trusted global payment provider, to process your payment.">;
  readonly "paymentDetailsInfo": MessageCall<"For your security, your payment details are handled directly by Stripe and never touch our servers.">;
  readonly "processing": MessageCall<"Processing...">;
  readonly "payNow": MessageCall<"Pay Now">;
  readonly "startTrialAction": MessageCall<"Start free trial">;
  readonly "trialPaymentNote": MessageCall<"You won't be charged today — your card is only verified. Your {days, number}-day free trial starts once it's confirmed, and the first payment is taken when the trial ends. Cancel anytime before then.">;
  readonly "paymentFailed": MessageCall<"Payment failed">;
  readonly "activating": MessageCall<"Activating your subscription…">;
  readonly "subscriptionActive": MessageCall<"Your subscription is active.">;
  readonly "completePaymentTitle": MessageCall<"Complete your payment">;
  readonly "completePaymentDescription": MessageCall<"Your last payment needs confirmation to keep your subscription active.">;
  readonly "pastDuePaymentDescription": MessageCall<"Your last payment failed. Pay the open invoice to get access again, or cancel the subscription.">;
  readonly "completePayment": MessageCall<"Complete payment">;
  readonly "confirmCancelTitle": MessageCall<"Cancel subscription?">;
  readonly "confirmCancelDescription": MessageCall<"Your workspace keeps access until the end of the current billing period, then reverts to the Free plan.">;
  readonly "confirmCancelNowDescription": MessageCall<"Your workspace loses paid access now and moves to the Free plan. You can subscribe again at any time.">;
  readonly "subscriptionCanceled": MessageCall<"Your subscription is canceled.">;
  readonly "confirmCancelAction": MessageCall<"Yes, cancel">;
  readonly "errorStartCheckout": MessageCall<"Failed to start checkout">;
  readonly "errorTrialUnavailable": MessageCall<"A free trial is not available for this workspace.">;
  readonly "errorTrialPaymentMethodUnsupported": MessageCall<"This payment method can't be used for this plan. Choose a different payment method.">;
  readonly "trialSetupPending": MessageCall<"Your bank is still verifying your payment method. Reload this page later to finish starting your free trial.">;
  readonly "bankVerificationPending": MessageCall<"Your bank account needs verification before the payment can complete. Select \"Verify bank account\" and follow the steps. Your subscription starts when the payment completes.">;
  readonly "verifyBankAccount": MessageCall<"Verify bank account">;
  readonly "errorNoOpenPayment": MessageCall<"There is no payment to complete.">;
  readonly "errorPaymentProvider": MessageCall<"Something went wrong with our payment provider. Please try again later.">;
  readonly "errorNoClientSecret": MessageCall<"Could not start the subscription. Please try again.">;
  readonly "errorPlanChangeRequiresPaidAccess": MessageCall<"Complete the pending payment before changing plans.">;
  readonly "manageBilling": MessageCall<"Manage billing">;
  readonly "manageBillingDescription": MessageCall<"Update your payment method, view invoices, and edit billing details in the Stripe customer portal.">;
  readonly "errorBillingPortal": MessageCall<"Could not open the billing portal. Please try again.">;
  readonly "addonsTitle": MessageCall<"Add-ons">;
  readonly "addonsSubtitle": MessageCall<"Extend your plan with optional extras.">;
  readonly "addonsRequirePaidPlan": MessageCall<"Add-ons require an active paid subscription.">;
  readonly "addonContent": ClientDashboardBillingaddonContentMessages;
  readonly "addonActiveBadge": MessageCall<"{quantity, number} active">;
  readonly "addonSeatsGrant": MessageCall<"{seats, plural, one {+# seat} other {+# seats}}">;
  readonly "addonProjectsGrant": MessageCall<"{projects, plural, one {+# project} other {+# projects}}">;
  readonly "addonDecrease": MessageCall<"Decrease quantity">;
  readonly "addonIncrease": MessageCall<"Increase quantity">;
  readonly "addonAdd": MessageCall<"Add to subscription">;
  readonly "addonUpdate": MessageCall<"Update quantity">;
  readonly "addonRemove": MessageCall<"Remove from subscription">;
  readonly "addonUpdated": MessageCall<"Add-ons updated.">;
  readonly "errorAddonUnavailable": MessageCall<"This add-on is not available.">;
  readonly "errorAddonMaxQuantity": MessageCall<"You can have at most {max, number} of this add-on.">;
}

export interface ClientDashboardTeamsMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Teams"]> {
  readonly "logoAlt": MessageCall<"{name} logo">;
  readonly "avatarAlt": MessageCall<"{name} avatar">;
  readonly "metaTitle": MessageCall<"My Teams">;
  readonly "metaDescription": MessageCall<"Manage your teams and collaborations">;
  readonly "breadcrumb": MessageCall<"Teams">;
  readonly "title": MessageCall<"My Teams">;
  readonly "subtitle": MessageCall<"Manage your teams and collaborations">;
  readonly "createTeam": MessageCall<"Create Team">;
  readonly "emptyTitle": MessageCall<"You don't have any teams yet">;
  readonly "emptyDescription": MessageCall<"Teams let you collaborate with others on projects and share resources.">;
  readonly "createFirstTeam": MessageCall<"Create your first team">;
  readonly "yourRole": MessageCall<"Your role:">;
  readonly "noDescription": MessageCall<"No description provided">;
  readonly "createNewTeam": MessageCall<"Create a new team">;
  readonly "createMetaTitle": MessageCall<"Create Team">;
  readonly "createMetaDescription": MessageCall<"Create a new team for your organization">;
  readonly "createPageSubtitle": MessageCall<"Create a team to collaborate with others on projects and share resources.">;
  readonly "teamNotFound": MessageCall<"Team Not Found">;
  readonly "teamMetaTitle": MessageCall<"{name} - Dashboard">;
  readonly "teamMetaDescription": MessageCall<"Team dashboard for {name}">;
  readonly "accessDenied": MessageCall<"Access Denied">;
  readonly "accessDeniedDescription": MessageCall<"You don't have permission to access team \"{name}\". Please contact the team owner to request access.">;
  readonly "returnToTeams": MessageCall<"Return to Teams">;
  readonly "inviteMembers": MessageCall<"Invite Members">;
  readonly "seatLimitReached": MessageCall<"This team has reached its plan limit of {seats} seats. Upgrade the plan to add more members.">;
  readonly "yourRoleLabel": MessageCall<"Your Role">;
  readonly "memberRole": MessageCall<"Member">;
  readonly "created": MessageCall<"Created">;
  readonly "teamMembers": MessageCall<"Team Members">;
  readonly "apiKeysTitle": MessageCall<"Team API keys">;
  readonly "columnMember": MessageCall<"Member">;
  readonly "columnEmail": MessageCall<"Email">;
  readonly "columnRole": MessageCall<"Role">;
  readonly "columnJoined": MessageCall<"Joined">;
  readonly "columnInvited": MessageCall<"Invited">;
  readonly "columnExpires": MessageCall<"Expires">;
  readonly "columnStatus": MessageCall<"Status">;
  readonly "columnAction": MessageCall<"Action">;
  readonly "noMembersFound": MessageCall<"No members found">;
  readonly "notJoined": MessageCall<"Not joined">;
  readonly "statusActive": MessageCall<"Active">;
  readonly "statusInactive": MessageCall<"Inactive">;
  readonly "statusPending": MessageCall<"Pending">;
  readonly "ownerCannotBeRemoved": MessageCall<"Team owners cannot be removed">;
  readonly "fetchInvitationsError": MessageCall<"Failed to fetch pending invitations">;
  readonly "joinedTeamSuccess": MessageCall<"You have successfully joined the team">;
  readonly "acceptInvitationError": MessageCall<"Failed to accept invitation">;
  readonly "pendingInvitationsTitle": MessageCall<"Pending Team Invitations">;
  readonly "pendingInvitationsDescription": MessageCall<"You have been invited to join the following teams">;
  readonly "invitedBy": MessageCall<"Invited by {name}">;
  readonly "accepting": MessageCall<"Accepting...">;
  readonly "accept": MessageCall<"Accept">;
  readonly "formNameLabel": MessageCall<"Team Name">;
  readonly "formNamePlaceholder": MessageCall<"Enter team name">;
  readonly "formNameDescription": MessageCall<"A unique name for your team">;
  readonly "formDescriptionLabel": MessageCall<"Description">;
  readonly "formDescriptionPlaceholder": MessageCall<"Enter a brief description of your team">;
  readonly "formDescriptionHelp": MessageCall<"Optional description of your team's purpose">;
  readonly "toastCreating": MessageCall<"Creating team...">;
  readonly "toastCreateSuccess": MessageCall<"Team created successfully">;
  readonly "toastCreateError": MessageCall<"Failed to create team">;
  readonly "inviteModalTitle": MessageCall<"Invite Team Member">;
  readonly "inviteEmailLabel": MessageCall<"Email Address">;
  readonly "inviteEmailPlaceholder": MessageCall<"colleague@example.com">;
  readonly "sendInvitation": MessageCall<"Send Invitation">;
  readonly "toastSendingInvite": MessageCall<"Sending invitation...">;
  readonly "toastInviteSuccess": MessageCall<"Invitation sent successfully">;
  readonly "toastInviteError": MessageCall<"Failed to invite user">;
  readonly "removeMemberTitle": MessageCall<"Remove team member">;
  readonly "removeMemberDescription": MessageCall<"Are you sure you want to remove {name} from this team? This action cannot be undone.">;
  readonly "removeMember": MessageCall<"Remove member">;
  readonly "removing": MessageCall<"Removing...">;
  readonly "cannotRemoveMember": MessageCall<"Cannot remove member">;
  readonly "cannotRemoveTooltip": MessageCall<"You cannot remove this member">;
  readonly "toastRemoveSuccess": MessageCall<"Team member removed successfully">;
  readonly "toastRemoveError": MessageCall<"Failed to remove team member">;
  readonly "revokeInvitationTitle": MessageCall<"Revoke invitation">;
  readonly "revokeInvitationDescription": MessageCall<"Are you sure you want to revoke the invitation for {email}? The invitation link will stop working immediately.">;
  readonly "revokeInvitationFor": MessageCall<"Revoke invitation for {email}">;
  readonly "revokeInvitation": MessageCall<"Revoke invitation">;
  readonly "revokingInvitation": MessageCall<"Revoking...">;
  readonly "toastRevokeInvitationSuccess": MessageCall<"Invitation revoked successfully">;
  readonly "toastRevokeInvitationError": MessageCall<"Failed to revoke invitation">;
  readonly "switcherNoTeam": MessageCall<"No Team">;
  readonly "switcherTeamsLabel": MessageCall<"Teams">;
  readonly "switcherNoTeams": MessageCall<"No teams available">;
  readonly "switcherAddTeam": MessageCall<"Add team">;
  readonly "toastUpdateSelectedTeamError": MessageCall<"Failed to update selected team">;
  readonly "errorCreateLimit": MessageCall<"You have reached the limit of {max, number} teams you can create.">;
  readonly "errorSlugGeneration": MessageCall<"Could not generate a unique slug for the team">;
  readonly "errorCouldNotCreate": MessageCall<"Could not create team">;
  readonly "errorGetTeams": MessageCall<"Failed to get user teams">;
  readonly "errorInvalidRole": MessageCall<"Invalid team role">;
  readonly "errorOwnerViaInvite": MessageCall<"Team owners cannot be assigned through invitations">;
  readonly "errorRoleNotFound": MessageCall<"Team role not found">;
  readonly "errorNoPermissionAssignRole": MessageCall<"You don't have permission to assign this role">;
  readonly "errorTeamPermissionRequired": MessageCall<"You don't have the required permission in this team">;
  readonly "errorCannotAssignPermissions": MessageCall<"You cannot assign a role with permissions you do not have">;
  readonly "errorMembershipNotFound": MessageCall<"Team membership not found">;
  readonly "errorCannotRemoveOwner": MessageCall<"Cannot remove the team owner">;
  readonly "errorTeamNotFound": MessageCall<"Team not found">;
  readonly "errorAlreadyMember": MessageCall<"User is already a member of this team">;
  readonly "errorUserJoinLimit": MessageCall<"This user has reached the limit of {max, number} teams they can join.">;
  readonly "errorCouldNotCreateInvitation": MessageCall<"Could not create invitation">;
  readonly "errorInvitationNotFound": MessageCall<"Invitation not found">;
  readonly "errorOwnerRequiredToRevokeInvitation": MessageCall<"Only the team owner can revoke invitations">;
  readonly "errorInvitationExpired": MessageCall<"Invitation has expired">;
  readonly "errorInvitationAlreadyAccepted": MessageCall<"Invitation has already been accepted">;
  readonly "errorInvitationWrongEmail": MessageCall<"This invitation is for a different email address">;
  readonly "errorNoAccountEmail": MessageCall<"Your account needs a verified email address to accept invitations">;
  readonly "errorAlreadyOnTeam": MessageCall<"You are already a member of this team">;
  readonly "errorJoinLimit": MessageCall<"You have reached the limit of {max, number} teams you can join.">;
  readonly "errorMustBeLoggedIn": MessageCall<"You must be logged in to update your selected team">;
  readonly "errorTeamNotFoundOrNotMember": MessageCall<"Team not found or you are not a member">;
  readonly "errorUpdateSelectedTeam": MessageCall<"Failed to update selected team">;
  readonly "errorGetPendingInvitations": MessageCall<"Failed to get pending team invitations">;
  readonly "errorAcceptInvitation": MessageCall<"Failed to accept invitation">;
  readonly "teamFallbackName": MessageCall<"Team">;
  readonly "teamOwnerFallback": MessageCall<"Team Owner">;
  readonly "roleOwner": MessageCall<"Owner">;
  readonly "roleMember": MessageCall<"Member">;
  readonly "roleGuest": MessageCall<"Guest">;
  readonly "roleCustom": MessageCall<"Custom Role">;
  readonly "renameTeam": MessageCall<"Rename Team">;
  readonly "renameModalTitle": MessageCall<"Rename team">;
  readonly "renameModalUrlNote": MessageCall<"The team's web address stays the same.">;
  readonly "renameNameLabel": MessageCall<"Team Name">;
  readonly "toastRenaming": MessageCall<"Renaming team...">;
  readonly "toastRenameSuccess": MessageCall<"Team renamed successfully">;
  readonly "toastRenameError": MessageCall<"Failed to rename team">;
  readonly "errorInvitationEmailNotAllowed": MessageCall<"This email address cannot be used to register.">;
}

export interface ClientDashboardWorkspaceMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]["Workspace"]> {
  readonly "personalName": MessageCall<"Personal workspace">;
  readonly "personalRole": MessageCall<"Just you">;
  readonly "personalDescription": MessageCall<"Your projects and resources, with a subscription of your own.">;
  readonly "sharedDescription": MessageCall<"Work with your team in this shared workspace. Its subscription and resources stay separate from your personal workspace.">;
  readonly "billingDescription": MessageCall<"Manage your personal subscription and plan. Shared workspace subscriptions are billed separately.">;
  readonly "historicalDescription": MessageCall<"Open and manage your existing shared workspaces. New collaboration is disabled.">;
  readonly "switchWorkspace": MessageCall<"Switch workspace">;
  readonly "switcherLabel": MessageCall<"Workspaces">;
}

export interface ClientDashboardMessages extends MessageObject<MessageCatalog["Client"]["Dashboard"]> {
  readonly "Billing": ClientDashboardBillingMessages;
  readonly "Teams": ClientDashboardTeamsMessages;
  readonly "Workspace": ClientDashboardWorkspaceMessages;
}

export interface ClientDataTableMessages extends MessageObject<MessageCatalog["Client"]["DataTable"]> {
  readonly "columns": MessageCall<"Columns">;
}

export interface ClientDocsApiErrorscodesMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["ApiErrors"]["codes"]> {
  readonly "INPUT_PARSE_ERROR": MessageCall<"The body, query, or path parameters failed schema validation. The errors array locates each rejected value and names the constraint it violated.">;
  readonly "BAD_REQUEST": MessageCall<"The request was understood but is not valid in this context.">;
  readonly "NOT_AUTHORIZED": MessageCall<"No credential was presented, or it is malformed, expired, revoked, or an API Key used while the API Key feature is disabled. The WWW-Authenticate header points at the resource metadata an OAuth client needs to start the connect flow.">;
  readonly "FORBIDDEN": MessageCall<"The credential is valid but lacks the required scope, is a team-scoped key used outside its own team or on an account-level operation, its owner lacks the team permission this operation needs, or a plan limit such as the team's seat count blocks it. The detail says which.">;
  readonly "NOT_FOUND": MessageCall<"The addressed resource does not exist, or is not visible to this credential.">;
  readonly "CONFLICT": MessageCall<"The request conflicts with the current state of the resource.">;
  readonly "PRECONDITION_FAILED": MessageCall<"An operation rule was not met, such as a live API Key limit or authenticated creation or scope changes while the API Key feature is disabled. The detail identifies the reason. Existing keys are preserved; authorized OAuth callers can still list or revoke them. Disabled API Key authentication returns 401 instead.">;
  readonly "RATE_LIMITED": MessageCall<"Too many requests for this credential or IP address. Authenticated credentials allow {limit, number} requests per {windowInSeconds, number} seconds; failed authentication attempts use a separate per-IP limit. Wait the number of seconds given in retry-after.">;
  readonly "INTERNAL_SERVER_ERROR": MessageCall<"Something failed on the server. Details are deliberately omitted; retry, and quote requestId if it keeps happening.">;
  readonly "SERVICE_UNAVAILABLE": MessageCall<"A required service or authoritative API Key state is temporarily unavailable. API Key feature-state read failures block authentication, creation and scope changes. Retry with the same request key and parameters when the service is available.">;
  readonly "PAYLOAD_TOO_LARGE": MessageCall<"The request body exceeds the allowed size. Reduce it before retrying.">;
  readonly "UNSUPPORTED_MEDIA_TYPE": MessageCall<"Send the content type accepted by this endpoint.">;
  readonly "notification_invalid_input": MessageCall<"Check the notification content, recipient and timestamps.">;
  readonly "notification_target_not_allowed": MessageCall<"Choose an allowed business destination or leave the link empty.">;
  readonly "notification_recipient_unavailable": MessageCall<"This user cannot receive the notification. Choose an eligible user.">;
  readonly "notification_team_unavailable": MessageCall<"This team is unavailable. Choose an existing team.">;
  readonly "notification_not_found": MessageCall<"The notification was not found or is unavailable to you.">;
  readonly "notification_idempotency_conflict": MessageCall<"This request key belongs to different content or recipients. Recover the original request.">;
  readonly "notification_request_expired": MessageCall<"This request has expired. Look up its original key to recover an earlier publication.">;
  readonly "notification_snapshot_capacity_exceeded": MessageCall<"This recipient set exceeds the publication limit. Choose a smaller set.">;
  readonly "notification_temporarily_unavailable": MessageCall<"Notifications are temporarily unavailable. Retry with the same request key and content.">;
  readonly "EMAIL_INVALID_INPUT": MessageCall<"Check the mailbox input and pagination parameters.">;
  readonly "EMAIL_INPUT_INVALID": MessageCall<"Check the email recipient, content and timestamps.">;
  readonly "EMAIL_CURSOR_INVALID": MessageCall<"Keep the original filters with the next cursor, or restart without a cursor.">;
  readonly "EMAIL_REPLY_ADDRESS_INVALID": MessageCall<"The stored reply address is invalid. Choose another contact method.">;
  readonly "EMAIL_NOT_FOUND": MessageCall<"No email record exists with this id.">;
  readonly "EMAIL_RECIPIENT_NOT_FOUND": MessageCall<"The selected user has no eligible verified email address.">;
  readonly "EMAIL_REQUEST_CONFLICT": MessageCall<"This key belongs to a different email. Recover the original request.">;
  readonly "EMAIL_RETRY_UNSAFE": MessageCall<"Inspect the original attempt and receipt before sending a separate message.">;
  readonly "EMAIL_REPLY_UNAVAILABLE": MessageCall<"This message cannot be replied to in its current state.">;
  readonly "EMAIL_CONTENT_EXPIRED": MessageCall<"Private email content has expired; metadata can remain available.">;
  readonly "EMAIL_REQUEST_EXPIRED": MessageCall<"The first-submission window expired. Look up the original request key.">;
  readonly "EMAIL_CONTENT_TOO_LARGE": MessageCall<"The email exceeds the content size limit. Reduce it before retrying.">;
  readonly "EMAIL_PARSE_LIMIT": MessageCall<"The email exceeds the supported MIME or attachment limits.">;
  readonly "EMAIL_FORBIDDEN": MessageCall<"This caller cannot access the requested email content or event.">;
  readonly "EMAIL_CONTENT_UNAVAILABLE": MessageCall<"Private content is temporarily unavailable. Preserve the original request key.">;
  readonly "EMAIL_STORAGE_UNAVAILABLE": MessageCall<"Private storage is temporarily unavailable. Preserve the original request key.">;
  readonly "EMAIL_FROM_MISSING": MessageCall<"The sender address is not configured. Check email diagnostics.">;
  readonly "EMAIL_SUPPORT_NOT_READY": MessageCall<"The support mailbox is not ready. Check email diagnostics.">;
}

export interface ClientDocsApiErrorsfieldCodesMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["ApiErrors"]["fieldCodes"]> {
  readonly "required": MessageCall<"The value is absent. Send the member, or omit the request until you can.">;
  readonly "invalid_type": MessageCall<"The value is of the wrong type. params.expected names the JSON Schema type the operation documents.">;
  readonly "invalid_value": MessageCall<"The value is the right type but not one the operation accepts — a value outside an enumeration, or one rejected by a rule specific to this operation. The OpenAPI document lists the permitted values.">;
  readonly "invalid_format": MessageCall<"The value does not match the format the member requires. params.format names it, such as email.">;
  readonly "min_length": MessageCall<"The string or array is shorter than allowed. params.min is the minimum.">;
  readonly "max_length": MessageCall<"The string or array is longer than allowed. params.max is the maximum.">;
  readonly "min_value": MessageCall<"The number is below the allowed range. params.min is the minimum.">;
  readonly "max_value": MessageCall<"The number is above the allowed range. params.max is the maximum.">;
}

export interface ClientDocsApiErrorsmetaMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["ApiErrors"]["meta"]> {
  readonly "title": MessageCall<"API error codes">;
  readonly "description": MessageCall<"The stable error codes returned by the public REST API and the MCP server, with their HTTP statuses and what each one means.">;
}

export interface ClientDocsApiErrorsMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["ApiErrors"]> {
  readonly "title": MessageCall<"API error codes">;
  readonly "description": MessageCall<"Every failure from the public API is an RFC 9457 problem document. Its code member is stable and untranslated, so branch on the code rather than on the human-readable detail.">;
  readonly "apiReferenceLink": MessageCall<"Back to the API reference">;
  readonly "shapeTitle": MessageCall<"The problem document">;
  readonly "shapeBody": MessageCall<"Responses use the application/problem+json content type and carry type, title, status, code, and detail. The type member links back to this page, anchored at the code. The detail member names the specific reason a call was refused — a full seat plan, an unknown role id — so it is what to read when deciding what to do next, while code stays the thing to branch on. When the edge supplies a ray id it is echoed as requestId, which is the value to quote in a support request, and validation failures add an errors array with one entry per rejected value.">;
  readonly "codesTitle": MessageCall<"Codes">;
  readonly "codesBody": MessageCall<"The HTTP status is derived from the code, so a client can rely on either. Treat an unrecognized code as a server error.">;
  readonly "columnCode": MessageCall<"Code">;
  readonly "columnStatus": MessageCall<"HTTP status">;
  readonly "columnMeaning": MessageCall<"Meaning">;
  readonly "codes": ClientDocsApiErrorscodesMessages;
  readonly "fieldsTitle": MessageCall<"Field errors">;
  readonly "fieldsBody": MessageCall<"An INPUT_PARSE_ERROR carries an errors array with one entry per rejected value. Each entry locates the value and names what was wrong with it: in says which part of the request it came from, using the same vocabulary as an OpenAPI parameter (body, query, path, header, cookie); pointer is an RFC 6901 JSON Pointer, so /scopes/1 addresses the second element and an empty string addresses the whole payload; code is a stable, untranslated identifier from the table below; and params carries the constraint that was violated, such as '{\"min\": 2}', when the code has one. Codes describe the shape of the failure rather than any user-facing copy, so they are safe to branch on.">;
  readonly "fieldCodes": ClientDocsApiErrorsfieldCodesMessages;
  readonly "retryTitle": MessageCall<"Retrying safely">;
  readonly "retryBody": MessageCall<"429 and 5xx responses are worth retrying with backoff, honoring retry-after when it is present. Better still, pace off RateLimit-Remaining and RateLimit-Reset, which every response carries, and slow down before the limit is reached. Other 4xx codes will fail again unchanged and need a different request, a different credential, or a scope the credential does not yet hold.">;
  readonly "meta": ClientDocsApiErrorsmetaMessages;
}

export interface ClientDocsApiReferencemetaMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["ApiReference"]["meta"]> {
  readonly "title": MessageCall<"API reference">;
  readonly "description": MessageCall<"Browse the public REST API: endpoints, scopes, request and response schemas, and error codes.">;
}

export interface ClientDocsApiReferenceMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["ApiReference"]> {
  readonly "title": MessageCall<"API reference">;
  readonly "description": MessageCall<"Browse public REST endpoints. Open an endpoint for its parameters, request examples and responses.">;
  readonly "agentGuidance": MessageCall<"AI agents: use the Markdown directory at the same path with a .md suffix, then follow an endpoint link for its full reference. Every endpoint page also has a Markdown version. Use OpenAPI for client and tool generation or exact schema validation, and MCP at {mcpPath} for compatible clients.">;
  readonly "oauthFlow": MessageCall<"OAuth 2.1 uses the authorization code flow with PKCE. Send users to {authorizationPath}. Exchange the code at {tokenPath}.">;
  readonly "wireFormat": MessageCall<"Send an API key or OAuth access token as Authorization: Bearer TOKEN. Request bodies use {jsonContentType}. Errors use {problemJsonContentType}. Branch on code and read detail before the next action.">;
  readonly "rateLimit": MessageCall<"Authenticated API requests are limited to {limit, number} requests per {windowInSeconds, number} seconds per credential. Every response carries RateLimit-Limit, RateLimit-Remaining, and RateLimit-Reset (seconds until the window resets); a 429 also includes retry-after.">;
  readonly "markdownLink": MessageCall<"Open the Markdown API reference">;
  readonly "specLink": MessageCall<"Open the OpenAPI document">;
  readonly "authLink": MessageCall<"How authentication works">;
  readonly "errorsLink": MessageCall<"Error codes">;
  readonly "mcpLink": MessageCall<"Connect an AI agent over MCP">;
  readonly "baseUrlLabel": MessageCall<"Base URL">;
  readonly "copyBaseUrl": MessageCall<"Copy the base URL">;
  readonly "endpointsLabel": MessageCall<"Endpoints">;
  readonly "searchPlaceholder": MessageCall<"Filter endpoints, fields, and scopes...">;
  readonly "clearFilters": MessageCall<"Clear the filter">;
  readonly "allMethods": MessageCall<"All">;
  readonly "resultCount": MessageCall<"{visible, number} of {total, number} endpoints">;
  readonly "noResults": MessageCall<"No endpoint matches that filter.">;
  readonly "scopeLabel": MessageCall<"Scope">;
  readonly "anyScopeLabel": MessageCall<"Any credential">;
  readonly "anyScopeDescription": MessageCall<"This endpoint needs a credential, but no particular scope.">;
  readonly "mcpToolLabel": MessageCall<"MCP tool">;
  readonly "operationIdLabel": MessageCall<"Operation">;
  readonly "parametersLabel": MessageCall<"Parameters">;
  readonly "requestBodyLabel": MessageCall<"Request body">;
  readonly "requestLabel": MessageCall<"Request">;
  readonly "responseLabel": MessageCall<"Response">;
  readonly "errorResponsesLabel": MessageCall<"Error responses">;
  readonly "errorResponsesHint": MessageCall<"Every failure is an RFC 9457 problem document whose <errors>code</errors> is stable and untranslated.">;
  readonly "expandLabel": MessageCall<"Expand">;
  readonly "exampleLabel": MessageCall<"Example">;
  readonly "copyExample": MessageCall<"Copy the example payload">;
  readonly "copyRequest": MessageCall<"Copy the request">;
  readonly "anchorLabel": MessageCall<"Link to {operation}">;
  readonly "required": MessageCall<"Required">;
  readonly "optional": MessageCall<"Optional">;
  readonly "nullable": MessageCall<"nullable">;
  readonly "meta": ClientDocsApiReferencemetaMessages;
  readonly "playgroundLink": MessageCall<"Open Swagger">;
  readonly "protocolDetails": MessageCall<"Authentication, formats and limits">;
  readonly "backToDirectory": MessageCall<"Back to API directory">;
}

export interface ClientDocsAuthmetaMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["Auth"]["meta"]> {
  readonly "title": MessageCall<"Authentication (API keys and OAuth)">;
  readonly "description": MessageCall<"How to authenticate against the public REST API and the MCP server with an API key or an OAuth 2.1 access token, and what scopes mean.">;
}

export interface ClientDocsAuthMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["Auth"]> {
  readonly "title": MessageCall<"Authentication (API keys and OAuth)">;
  readonly "description": MessageCall<"The REST API and the MCP server accept two kinds of bearer credential: an API key you create in settings, or an OAuth 2.1 access token an app receives after you approve it. Both resolve to an account, carry a set of scopes, and are re-checked against team permissions on every request.">;
  readonly "apiReferenceLink": MessageCall<"Browse the API reference">;
  readonly "mcpLink": MessageCall<"Connect an AI agent over MCP">;
  readonly "keysTitle": MessageCall<"API keys">;
  readonly "keysBody": MessageCall<"Create a key under Settings, choose its explicit scopes, and optionally give it an expiry date. Read and write are independent; neither grants another resource. A child key cannot outlive an expiring parent key. The secret is shown once and cannot be recovered; only its hash and display hints are retained. Send it as an Authorization bearer header. Keys have a recognizable prefix and checksum. When the API Key feature is disabled, key authentication returns 401; authenticated creation and scope changes return PRECONDITION_FAILED (409). Authorized OAuth callers can still list or revoke keys. A feature-state read failure returns 503 rather than enabling access.">;
  readonly "teamKeysTitle": MessageCall<"Team keys">;
  readonly "teamKeysBody": MessageCall<"A key can belong to a team instead of to you personally, created from the team's settings by a member allowed to manage API keys. A team key is confined to that one team: it can read and change that team, its members, its invitations, and its billing, and every other team is refused with a 403. It also cannot reach account-level operations — the account profile, sign-in sessions, creating a team, or managing API keys — which need a personal key. A key never grants more than its owner already has either: team permissions are evaluated on every request, so the key loses access the moment its owner does.">;
  readonly "oauthTitle": MessageCall<"OAuth for apps and agents">;
  readonly "oauthBody": MessageCall<"Third-party apps and agent clients use the OAuth 2.1 authorization code flow with PKCE. The client discovers the endpoints, sends you to a consent screen that lists exactly what it asks for, and receives an access token plus a refresh token once you approve. Trusted integrations should use a stable Client ID Metadata Document or an operator-issued client ID. Open dynamic registration remains available as a compatibility fallback; every generated client ID is reviewed separately and starts unverified.">;
  readonly "scopesTitle": MessageCall<"Scopes">;
  readonly "scopesBody": MessageCall<"Scopes are coarse, resource-level grants. They only ever narrow what the credential's owner can already do — they never add permission — and one catalog drives API keys, the consent screen, and the OpenAPI security schemes.">;
  readonly "revocationTitle": MessageCall<"Revoking access">;
  readonly "revocationBody": MessageCall<"Revoke a key, or an app's access, under Settings → API & MCP; revoking an OAuth grant also destroys the tokens issued under it. API Key authentication checks current database state, so requests authenticated after revocation or a scope update commits use that state. Requests already in flight may finish. OAuth grant cache invalidation can take time to propagate between locations. Disabling API Keys preserves their rows and can be reversed; revoke a compromised key permanently.">;
  readonly "limitsTitle": MessageCall<"Rate limits and errors">;
  readonly "limitsBody": MessageCall<"Authenticated REST requests and MCP tool calls share a limit of {limit, number} requests per {windowInSeconds, number} seconds per credential. Failed authentication attempts are limited separately per IP address; going over either limit returns 429 with a retry-after header. Every REST response states the bucket it was charged against in RateLimit-Limit, RateLimit-Remaining, and RateLimit-Reset, so a client can pace itself before being refused. Every failure is an RFC 9457 problem document whose code member is a stable identifier rather than translated prose, so scripts and models can branch on it.">;
  readonly "meta": ClientDocsAuthmetaMessages;
}

export interface ClientDocsMarkdownButtonMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["MarkdownButton"]> {
  readonly "copyMarkdown": MessageCall<"Copy Markdown">;
  readonly "moreOptions": MessageCall<"More options">;
  readonly "openAsMarkdown": MessageCall<"Open as Markdown">;
  readonly "llmsTxt": MessageCall<"llms.txt">;
  readonly "download": MessageCall<"Download">;
}

export interface ClientDocsMcpmetaMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["Mcp"]["meta"]> {
  readonly "title": MessageCall<"Connecting AI agents (MCP)">;
  readonly "description": MessageCall<"Connect Claude, ChatGPT, Cursor, and other agent clients to your account over MCP, with OAuth or an API key.">;
}

export interface ClientDocsMcpMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["Mcp"]> {
  readonly "title": MessageCall<"Connecting AI agents (MCP)">;
  readonly "description": MessageCall<"The public API is also a remote MCP server, so any compatible agent client can use it as a set of tools. Every REST operation becomes one tool, derived from the same OpenAPI document this site publishes.">;
  readonly "apiReferenceLink": MessageCall<"Browse the REST API reference">;
  readonly "oauthTitle": MessageCall<"Option 1: sign in with OAuth">;
  readonly "oauthBody": MessageCall<"Paste the endpoint URL into the client and it discovers the authorization server and opens a consent screen in your browser. Clients with a stable metadata-document identity use it directly; other compatible clients dynamically register as a fallback. You approve the requested scopes once, and the grant can be revoked under Settings → API & MCP. OAuth is the only option for hosted assistants with no bearer-token field.">;
  readonly "apiKeyTitle": MessageCall<"Option 2: send an API key">;
  readonly "apiKeyBody": MessageCall<"Create a key in your account settings, grant it only the scopes the agent needs, and have the client send it as an Authorization bearer header. The secret is shown once at creation. Command-line and editor clients support this; it needs no browser round trip, which makes it convenient for scripts and CI.">;
  readonly "clientsTitle": MessageCall<"Per-client setup">;
  readonly "toolsTitle": MessageCall<"Which tools an agent sees">;
  readonly "toolsBody": MessageCall<"Tool listings are filtered by the credential: an operation whose scope the key or grant does not hold is never advertised, so an agent cannot even attempt it. Team permissions are checked again on every call, so revoking someone's membership removes their agent's access too. Failed calls come back with the API's stable error code rather than translated prose, which is what lets a model react to a missing scope or a rate limit.">;
  readonly "authLink": MessageCall<"How authentication works">;
  readonly "meta": ClientDocsMcpmetaMessages;
}

export interface ClientDocsmetaMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["meta"]> {
  readonly "title": MessageCall<"Docs">;
  readonly "description": MessageCall<"Guides and reference for setting up, building, and deploying the app.">;
  readonly "groupDescriptionWithPreview": MessageCall<"{group} docs: {previews}.">;
  readonly "groupDescription": MessageCall<"Browse documentation in {group}.">;
  readonly "pageDescription": MessageCall<"Documentation for {title}">;
  readonly "andMore": MessageCall<", and more">;
}

export interface ClientDocsNavigationMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["Navigation"]> {
  readonly "heading": MessageCall<"Documentation">;
  readonly "navAriaLabel": MessageCall<"Docs navigation">;
  readonly "searchButton": MessageCall<"Search docs">;
  readonly "browseDocs": MessageCall<"Browse docs">;
  readonly "apiSection": MessageCall<"API and agents">;
  readonly "machineSection": MessageCall<"For machines">;
  readonly "llmsTxt": MessageCall<"llms.txt">;
  readonly "openApiDocument": MessageCall<"OpenAPI document">;
  readonly "apiReference": MessageCall<"API reference">;
  readonly "apiErrors": MessageCall<"Error codes">;
  readonly "mcpGuide": MessageCall<"MCP for AI agents">;
  readonly "authGuide": MessageCall<"API authentication">;
}

export interface ClientDocsPageMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["Page"]> {
  readonly "docs": MessageCall<"Docs">;
  readonly "sectionFallbackDescription": MessageCall<"Browse pages in this section.">;
  readonly "section": MessageCall<"Section">;
  readonly "noChildPages": MessageCall<"No public child pages are available in this section yet.">;
  readonly "groupListName": MessageCall<"{group} documentation">;
  readonly "onThisPage": MessageCall<"On This Page">;
}

export interface ClientDocsSearchMessages extends MessageObject<MessageCatalog["Client"]["Docs"]["Search"]> {
  readonly "placeholder": MessageCall<"Search docs...">;
  readonly "searching": MessageCall<"Searching docs...">;
  readonly "minChars": MessageCall<"Type at least {count, number} characters to search.">;
  readonly "noResults": MessageCall<"No matching docs found.">;
}

export interface ClientDocsMessages extends MessageObject<MessageCatalog["Client"]["Docs"]> {
  readonly "ApiErrors": ClientDocsApiErrorsMessages;
  readonly "ApiReference": ClientDocsApiReferenceMessages;
  readonly "Auth": ClientDocsAuthMessages;
  readonly "MarkdownButton": ClientDocsMarkdownButtonMessages;
  readonly "Mcp": ClientDocsMcpMessages;
  readonly "meta": ClientDocsmetaMessages;
  readonly "Navigation": ClientDocsNavigationMessages;
  readonly "Page": ClientDocsPageMessages;
  readonly "Search": ClientDocsSearchMessages;
}

export interface ClientErrorsMessages extends MessageObject<MessageCatalog["Client"]["Errors"]> {
  readonly "cmsDisabled": MessageCall<"CMS is disabled in this deployment. Change FEATURE_CMS_ENABLED and rebuild to enable it.">;
  readonly "unexpected": MessageCall<"An unexpected error occurred">;
  readonly "notAuthenticated": MessageCall<"Not authenticated">;
  readonly "notAuthorized": MessageCall<"Not authorized">;
  readonly "requiresBrowserSession": MessageCall<"This action is only available while signed in to the app in a browser">;
  readonly "emailVerificationRequired": MessageCall<"Please verify your email first">;
  readonly "userNotFound": MessageCall<"User not found">;
  readonly "invalidInput": MessageCall<"Invalid input">;
  readonly "tooManyRequests": MessageCall<"Too many requests. Please try again later.">;
  readonly "rateLimitExceeded": MessageCall<"Rate limit exceeded. Try again in {minutes, plural, =1 {1 minute} other {# minutes}}.">;
  readonly "pageErrorTitle": MessageCall<"This section could not be loaded">;
  readonly "retry": MessageCall<"Try again">;
  readonly "retrying": MessageCall<"Retrying…">;
}

export interface ClientFeedbackMessages extends MessageObject<MessageCatalog["Client"]["Feedback"]> {
  readonly "title": MessageCall<"Send feedback">;
  readonly "description": MessageCall<"Share a problem or suggestion. Your submission is complete once it is saved.">;
  readonly "message": MessageCall<"Feedback">;
  readonly "email": MessageCall<"Contact email (optional)">;
  readonly "emailHint": MessageCall<"You can leave this blank. This address is unverified and independent of your account.">;
  readonly "submit": MessageCall<"Submit feedback">;
  readonly "submitting": MessageCall<"Submitting…">;
  readonly "successTitle": MessageCall<"Feedback submitted">;
  readonly "successDescription": MessageCall<"Your feedback has been saved. Thank you for sharing it.">;
  readonly "another": MessageCall<"Send another feedback">;
  readonly "unknown": MessageCall<"The result is uncertain. Keep this page open and retry with the same content.">;
  readonly "identityChanged": MessageCall<"Your sign-in status changed. The previous result is uncertain; do not submit again as a different account.">;
  readonly "retry": MessageCall<"Retry this submission">;
  readonly "errorConflict": MessageCall<"This submission conflicts with an earlier attempt. Keep this page open; do not start another attempt automatically.">;
  readonly "errorUnavailable": MessageCall<"Feedback is temporarily unavailable. Keep this page open and retry.">;
  readonly "errorOrigin": MessageCall<"Feedback must be submitted from the same site.">;
  readonly "errorPayload": MessageCall<"The feedback request is too large.">;
  readonly "errorMedia": MessageCall<"Use a JSON request body.">;
}

export interface ClientGithubStarsMessages extends MessageObject<MessageCatalog["Client"]["GithubStars"]> {
  readonly "starTheRepo": MessageCall<"star the repo">;
  readonly "stars": MessageCall<"stars">;
  readonly "github": MessageCall<"GitHub">;
  readonly "starAria": MessageCall<"Star the repo on GitHub">;
  readonly "starAriaWithCount": MessageCall<"Star the repo on GitHub — {count, number} stars">;
}

export interface ClientLandingCtaMessages extends MessageObject<MessageCatalog["Client"]["Landing"]["Cta"]> {
  readonly "titleLine1": MessageCall<"One command to clone.">;
  readonly "titleLine2": MessageCall<"Yours to ship.">;
  readonly "description": MessageCall<"Free and open source. No license fees, no attribution required. Fork it, rename it, and make it your own.">;
  readonly "copy": MessageCall<"Copy">;
  readonly "copyAriaLabel": MessageCall<"Copy clone command">;
  readonly "starOnGithub": MessageCall<"Star on GitHub">;
  readonly "exploreDemo": MessageCall<"Explore the demo">;
}

export interface ClientLandingDeployTerminalMessages extends MessageObject<MessageCatalog["Client"]["Landing"]["DeployTerminal"]> {
  readonly "windowTitle": MessageCall<"Build & release workflow (illustration)">;
}

export interface ClientLandingMessages extends MessageObject<MessageCatalog["Client"]["Landing"]> {
  readonly "Cta": ClientLandingCtaMessages;
  readonly "DeployTerminal": ClientLandingDeployTerminalMessages;
}

export interface ClientLocaleSwitcherMessages extends MessageObject<MessageCatalog["Client"]["LocaleSwitcher"]> {
  readonly "change": MessageCall<"Change language">;
}

export interface ClientMcpMessages extends MessageObject<MessageCatalog["Client"]["Mcp"]> {
  readonly "title": MessageCall<"Connect an AI agent">;
  readonly "description": MessageCall<"This account is reachable over the Model Context Protocol, so an agent can call the same operations you can — limited to the scopes you grant it.">;
  readonly "docsCrossLink": MessageCall<"New to this? Read the <link>connecting AI agents guide</link>.">;
  readonly "endpointLabel": MessageCall<"MCP endpoint">;
  readonly "endpointHint": MessageCall<"Streamable HTTP. Most clients only need this URL.">;
  readonly "oauthTab": MessageCall<"Sign in (OAuth)">;
  readonly "apiKeyTab": MessageCall<"API key">;
  readonly "oauthHint": MessageCall<"The client opens a browser window and you approve the requested scopes once. Nothing to copy, and you can revoke it later from the connected apps list under Settings → API & MCP.">;
  readonly "apiKeyHint": MessageCall<"The client sends a key as a bearer token. Best for command-line and scripted clients.">;
  readonly "placeholderNote": MessageCall<"Replace {placeholder} with a key created above.">;
  readonly "freshKeyNote": MessageCall<"These snippets already contain your new key. They are shown only while this dialog is open.">;
  readonly "copySnippet": MessageCall<"Copy">;
  readonly "clientDocs": MessageCall<"Client docs">;
  readonly "pasteUrl": MessageCall<"Paste this URL into the client's connector settings.">;
  readonly "runCommand": MessageCall<"Run this command.">;
  readonly "addToFile": MessageCall<"Add this to <code>{file}</code>.">;
}

export interface ClientNavMessages extends MessageObject<MessageCatalog["Client"]["Nav"]> {
  readonly "home": MessageCall<"Home">;
  readonly "blog": MessageCall<"Blog">;
  readonly "docs": MessageCall<"Docs">;
  readonly "settings": MessageCall<"Settings">;
  readonly "dashboard": MessageCall<"Dashboard">;
  readonly "adminPanel": MessageCall<"Admin Panel">;
  readonly "signIn": MessageCall<"Sign In">;
  readonly "openMenu": MessageCall<"Open menu">;
  readonly "loadingMenu": MessageCall<"Loading menu">;
  readonly "pricing": MessageCall<"Pricing">;
}

export interface ClientNotificationsErrorsMessages extends MessageObject<MessageCatalog["Client"]["Notifications"]["Errors"]> {
  readonly "notification_invalid_input": MessageCall<"Check the notification content, recipient and timestamps.">;
  readonly "notification_target_not_allowed": MessageCall<"Choose an allowed business destination or leave the link empty.">;
  readonly "notification_recipient_unavailable": MessageCall<"This user cannot receive the notification. Choose an eligible user.">;
  readonly "notification_team_unavailable": MessageCall<"This team is unavailable. Choose an existing team.">;
  readonly "notification_not_found": MessageCall<"The notification was not found or is unavailable to you.">;
  readonly "notification_idempotency_conflict": MessageCall<"This request key belongs to different content or recipients. Recover the original request.">;
  readonly "notification_request_expired": MessageCall<"This request has expired. Look up its original key to recover an earlier publication.">;
  readonly "notification_snapshot_capacity_exceeded": MessageCall<"This recipient set exceeds the publication limit. Choose a smaller set.">;
  readonly "notification_temporarily_unavailable": MessageCall<"Notifications are temporarily unavailable. Retry with the same request key and content.">;
}

export interface ClientNotificationsMessages extends MessageObject<MessageCatalog["Client"]["Notifications"]> {
  readonly "title": MessageCall<"Notifications">;
  readonly "unreadCount": MessageCall<"{count, plural, =0 {No unread notifications} one {# unread notification} other {# unread notifications}}">;
  readonly "filters": MessageCall<"Notification filters">;
  readonly "all": MessageCall<"All">;
  readonly "unread": MessageCall<"Unread">;
  readonly "read": MessageCall<"Read">;
  readonly "emptyTitle": MessageCall<"You are all caught up">;
  readonly "emptyDescription": MessageCall<"Your notifications will appear here.">;
  readonly "emptyUnread": MessageCall<"You have no unread notifications.">;
  readonly "markRead": MessageCall<"Mark as read">;
  readonly "openTarget": MessageCall<"View related page">;
  readonly "saving": MessageCall<"Saving…">;
  readonly "next": MessageCall<"Next page">;
  readonly "reload": MessageCall<"Reload">;
  readonly "failure": MessageCall<"Unable to complete this request.">;
  readonly "system": MessageCall<"System">;
  readonly "account": MessageCall<"Account">;
  readonly "team": MessageCall<"Team">;
  readonly "adminTitle": MessageCall<"Manage notifications">;
  readonly "adminDescription": MessageCall<"Publish a plain text notification and inspect completed publications.">;
  readonly "compose": MessageCall<"Publish notification">;
  readonly "composeHelp": MessageCall<"Write in the current page language. Recipients without a translation see this original text.">;
  readonly "recipients": MessageCall<"Recipients">;
  readonly "user": MessageCall<"Single user">;
  readonly "all-users": MessageCall<"All users">;
  readonly "userId": MessageCall<"User ID">;
  readonly "teamId": MessageCall<"Team ID">;
  readonly "fixedUser": MessageCall<"This publication is addressed only to user {userId}.">;
  readonly "category": MessageCall<"Category">;
  readonly "notificationTitle": MessageCall<"Title">;
  readonly "body": MessageCall<"Message">;
  readonly "preview": MessageCall<"Preview recipients">;
  readonly "previewHelp": MessageCall<"This estimate does not reserve recipients. Eligibility is checked again during publication.">;
  readonly "previewCount": MessageCall<"{count, number} eligible recipients at {observedAt}.">;
  readonly "capacityExceeded": MessageCall<"This audience exceeds the publication limit. No partial publication is allowed.">;
  readonly "publish": MessageCall<"Publish">;
  readonly "working": MessageCall<"Working…">;
  readonly "published": MessageCall<"Published to {count, number} recipients.">;
  readonly "inspect": MessageCall<"View publication">;
  readonly "recover": MessageCall<"Check original result">;
  readonly "recoveryHelp": MessageCall<"If a response is lost, keep this draft and check the original result before starting another publication.">;
  readonly "notConfirmed": MessageCall<"No committed publication was found for this key. This does not prove that an earlier publication never happened. Keep the original command for confirmation.">;
  readonly "locked": MessageCall<"The submitted content is locked to preserve the original request.">;
  readonly "newDraft": MessageCall<"New publication">;
  readonly "newDraftTitle": MessageCall<"Start a new publication?">;
  readonly "newDraftWarning": MessageCall<"The previous request may already have published. A new publication can send another notification to the same recipients.">;
  readonly "cancel": MessageCall<"Keep current draft">;
  readonly "records": MessageCall<"Publication records">;
  readonly "noRecords": MessageCall<"No publications yet">;
  readonly "noRecordsHelp": MessageCall<"Completed publications appear here after the atomic write succeeds.">;
  readonly "publishedAt": MessageCall<"Published at">;
  readonly "recipientCount": MessageCall<"Recipient count">;
  readonly "details": MessageCall<"Details">;
  readonly "back": MessageCall<"Back to notifications">;
  readonly "requestKey": MessageCall<"Request key">;
  readonly "requestedAt": MessageCall<"Requested at">;
  readonly "expiresAt": MessageCall<"Expires at">;
  readonly "source": MessageCall<"Source">;
  readonly "actor": MessageCall<"Published by user">;
  readonly "notificationId": MessageCall<"Notification ID">;
  readonly "sourceLocale": MessageCall<"Original language">;
  readonly "sendToUser": MessageCall<"Send notification">;
  readonly "storageUnavailable": MessageCall<"This browser could not retain the draft. Keep this page open until the publication result is confirmed.">;
  readonly "Errors": ClientNotificationsErrorsMessages;
}

export interface ClientOAuthMessages extends MessageObject<MessageCatalog["Client"]["OAuth"]> {
  readonly "metaTitle": MessageCall<"Authorize application">;
  readonly "metaDescription": MessageCall<"Review and approve the access an application is requesting">;
  readonly "title": MessageCall<"{app} wants access to your account">;
  readonly "unknownApp": MessageCall<"An application">;
  readonly "verifiedBadge": MessageCall<"Verified app">;
  readonly "unverifiedBadge": MessageCall<"Unverified app">;
  readonly "signedInAs": MessageCall<"Signed in as {email}.">;
  readonly "switchAccount": MessageCall<"Switch account">;
  readonly "unverifiedWarningTitle": MessageCall<"{app} has not been verified">;
  readonly "unverifiedWarningBody": MessageCall<"Anyone can register an app under this name, and this one is asking to change your data, not just read it. Continue only if you started this yourself and trust the app.">;
  readonly "permissionsTitle": MessageCall<"It will be able to:">;
  readonly "permissionCount": MessageCall<"{granted, number} / {requested, number}">;
  readonly "readGroup": MessageCall<"Read access">;
  readonly "writeGroup": MessageCall<"Write access">;
  readonly "noScopes": MessageCall<"No permissions were requested.">;
  readonly "clampedScopes": MessageCall<"These requested permissions are not available to unverified apps and will not be granted: {scopes}">;
  readonly "clientIdHostLabel": MessageCall<"Client ID hostname">;
  readonly "clientIdLabel": MessageCall<"Client ID">;
  readonly "redirectHostLabel": MessageCall<"Redirect URI hostname">;
  readonly "localRedirectWarning": MessageCall<"Local redirect: this app receives the authorization code on this device. Continue only if you trust the application that opened this page.">;
  readonly "grantCapWarning": MessageCall<"{count, plural, one {You have reached the limit of connected apps. Approving disconnects {apps}, the app you connected first.} other {You have reached the limit of connected apps. Approving disconnects {apps}, the apps you connected first.}}">;
  readonly "approve": MessageCall<"Approve">;
  readonly "deny": MessageCall<"Deny">;
  readonly "toastDecisionError": MessageCall<"Could not complete the authorization">;
  readonly "errorMissingRedirect": MessageCall<"The app did not provide a redirect address, so the request cannot be completed">;
  readonly "invalidRequestTitle": MessageCall<"This authorization request is not valid">;
  readonly "invalidRequestDescription": MessageCall<"The application sent an unknown client or a redirect address it has not registered. Go back to the app and start again.">;
  readonly "adminVerifyTitle": MessageCall<"{app} is asking for administrative access">;
  readonly "adminVerifyBody": MessageCall<"These permissions reach every account on this deployment, so they are only granted to an app someone has vouched for. Verifying marks {app} as verified for everyone here, not just for you.">;
  readonly "adminVerifyButton": MessageCall<"Verify this app and allow administrative access">;
  readonly "adminVerifyToastSuccess": MessageCall<"App verified. The administrative permissions below are now grantable.">;
  readonly "adminVerifyToastError": MessageCall<"Could not verify this app">;
  readonly "adminHintTitle": MessageCall<"This app was asking for administrative access">;
  readonly "adminHintUnknownClient": MessageCall<"This deployment does not recognise the client, so the request was refused before any permission was considered. An agent client identified by a URL is only known once this server can fetch its metadata document, which fails on a host that blocks the request.">;
  readonly "adminHintVerifyNext": MessageCall<"Administrative permissions additionally require the app to be verified. Once the client registers, verify it on the consent screen or at <code>{path}</code>, then start the connection again.">;
}

export interface ClientPaginationMessages extends MessageObject<MessageCatalog["Client"]["Pagination"]> {
  readonly "navAria": MessageCall<"Pagination">;
  readonly "previous": MessageCall<"Previous">;
  readonly "next": MessageCall<"Next">;
  readonly "previousAria": MessageCall<"Go to previous page">;
  readonly "nextAria": MessageCall<"Go to next page">;
  readonly "morePages": MessageCall<"More pages">;
}

export interface ClientPromotionAdmincontextWarningsMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Admin"]["contextWarnings"]> {
  readonly "product_limit": MessageCall<"The configured product list exceeds the supported limit.">;
  readonly "product_unmapped": MessageCall<"A configured product has no current provider mapping.">;
  readonly "product_unavailable": MessageCall<"A configured product could not be read.">;
  readonly "product_mismatch": MessageCall<"A configured product does not match its verified price.">;
}

export interface ClientPromotionAdminkindsMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Admin"]["kinds"]> {
  readonly "onboarding": MessageCall<"Welcome gift">;
  readonly "referral_registration": MessageCall<"Referral registration">;
  readonly "referral_payment": MessageCall<"Referral payment">;
  readonly "check_in": MessageCall<"Check-in">;
  readonly "redeem_package": MessageCall<"Package redemption">;
  readonly "checkout_discount": MessageCall<"Checkout discount">;
}

export interface ClientPromotionAdminintervalsMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Admin"]["intervals"]> {
  readonly "day": MessageCall<"Day">;
  readonly "week": MessageCall<"Week">;
  readonly "month": MessageCall<"Month">;
  readonly "year": MessageCall<"Year">;
}

export interface ClientPromotionAdminstatesMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Admin"]["states"]> {
  readonly "draft": MessageCall<"Draft">;
  readonly "active": MessageCall<"Active / scheduled">;
  readonly "paused": MessageCall<"Paused">;
  readonly "ended": MessageCall<"Ended">;
}

export interface ClientPromotionAdminresourceStatesMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Admin"]["resourceStates"]> {
  readonly "prepared": MessageCall<"Prepared locally">;
  readonly "writing": MessageCall<"Writing">;
  readonly "unknown": MessageCall<"Unknown — reconcile">;
  readonly "ready": MessageCall<"Ready">;
  readonly "disabled": MessageCall<"Disabled">;
  readonly "needs_attention": MessageCall<"Needs review">;
}

export interface ClientPromotionAdminrewardStatesMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Admin"]["rewardStates"]> {
  readonly "pending": MessageCall<"Pending">;
  readonly "processing": MessageCall<"Processing">;
  readonly "succeeded": MessageCall<"Delivered">;
  readonly "blocked": MessageCall<"Blocked">;
  readonly "canceled": MessageCall<"Canceled">;
}

export interface ClientPromotionAdmindisplayStatesMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Admin"]["displayStates"]> {
  readonly "pending": MessageCall<"Pending">;
  readonly "credited": MessageCall<"Credited">;
  readonly "partially_reversed": MessageCall<"Partially reversed">;
  readonly "reversed": MessageCall<"Reversed">;
  readonly "expired": MessageCall<"Expired">;
  readonly "blocked": MessageCall<"Blocked">;
  readonly "canceled": MessageCall<"Canceled">;
}

export interface ClientPromotionAdminMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Admin"]> {
  readonly "loadingContext": MessageCall<"Loading verified Stripe account and available choices…">;
  readonly "contextUnavailable": MessageCall<"Stripe account context is unavailable. Check billing configuration and retry.">;
  readonly "contextIncomplete": MessageCall<"Some product choices could not be verified. Only verified products are listed.">;
  readonly "eligibleProducts": MessageCall<"Eligible products (empty = all products)">;
  readonly "parentCoupon": MessageCall<"Ready Coupon">;
  readonly "advancedResource": MessageCall<"Advanced restrictions / import existing resource">;
  readonly "contextWarnings": ClientPromotionAdmincontextWarningsMessages;
  readonly "intendedRevision": MessageCall<"Intended published revision">;
  readonly "saveBeforeResource": MessageCall<"Save this campaign draft first, then prepare its discount resource and bind it before publishing.">;
  readonly "title": MessageCall<"Promotions">;
  readonly "intro": MessageCall<"Campaigns, redemption codes, Stripe discounts and reward recovery.">;
  readonly "campaigns": MessageCall<"Campaigns">;
  readonly "codes": MessageCall<"Redemption codes">;
  readonly "stripe": MessageCall<"Stripe resources">;
  readonly "rewards": MessageCall<"Rewards">;
  readonly "name": MessageCall<"Name">;
  readonly "campaignId": MessageCall<"Campaign ID">;
  readonly "rule": MessageCall<"Rule">;
  readonly "ruleKey": MessageCall<"Stable rule key">;
  readonly "kind": MessageCall<"Kind">;
  readonly "startsUtc": MessageCall<"Starts at (UTC)">;
  readonly "endsUtc": MessageCall<"Ends at (UTC, exclusive)">;
  readonly "expiresUtc": MessageCall<"Reward window ends (UTC)">;
  readonly "assetExpiresUtc": MessageCall<"Asset expires at (UTC)">;
  readonly "campaignClaims": MessageCall<"Campaign claim cap (claims)">;
  readonly "userClaims": MessageCall<"Per-user claim cap (claims)">;
  readonly "userPeriodClaims": MessageCall<"Per-user period cap (claims)">;
  readonly "budgetUnits": MessageCall<"Campaign budget (cost units)">;
  readonly "rewardBudgetUnits": MessageCall<"Cost per reward (budget units)">;
  readonly "verifiedOnly": MessageCall<"Verified accounts only">;
  readonly "personalOnly": MessageCall<"Personal workspaces only">;
  readonly "registeredAfter": MessageCall<"Account registered on or after (UTC, inclusive)">;
  readonly "registeredBefore": MessageCall<"Account registered before (UTC, exclusive)">;
  readonly "productConditionsUnavailable": MessageCall<"General product conditions require a checkout purchase. Remove any existing general product conditions before publishing this rule.">;
  readonly "combinesWithReferral": MessageCall<"Combine with referral rewards">;
  readonly "packageId": MessageCall<"Package ID">;
  readonly "packageRevision": MessageCall<"Package revision">;
  readonly "quantity": MessageCall<"Package quantity (units)">;
  readonly "reward": MessageCall<"Reward">;
  readonly "delaySeconds": MessageCall<"Delivery delay (seconds)">;
  readonly "validitySeconds": MessageCall<"Reward window (seconds, optional)">;
  readonly "productId": MessageCall<"Product ID">;
  readonly "productRevision": MessageCall<"Product revision">;
  readonly "addProduct": MessageCall<"Add eligible product">;
  readonly "remove": MessageCall<"Remove">;
  readonly "addRule": MessageCall<"Add rule">;
  readonly "finiteSchedule": MessageCall<"Finite recurring rewards">;
  readonly "interval": MessageCall<"Interval unit">;
  readonly "every": MessageCall<"Every (interval units)">;
  readonly "occurrences": MessageCall<"Occurrences (count)">;
  readonly "endsAfterSeconds": MessageCall<"Stop after enrollment (seconds, optional)">;
  readonly "checkInKind": MessageCall<"Check-in timing">;
  readonly "calendarDay": MessageCall<"Calendar day">;
  readonly "rolling": MessageCall<"Rolling interval">;
  readonly "timeZone": MessageCall<"IANA time zone">;
  readonly "intervalSeconds": MessageCall<"Rolling interval (seconds)">;
  readonly "paymentWindowSeconds": MessageCall<"Payment attribution window (seconds)">;
  readonly "firstPayments": MessageCall<"First eligible payments (count)">;
  readonly "waitingSeconds": MessageCall<"Payment waiting period (seconds)">;
  readonly "combinesWithDiscount": MessageCall<"Allow discounted payments">;
  readonly "fixedPackage": MessageCall<"Fixed package">;
  readonly "amountRatio": MessageCall<"Cash-to-package ratio">;
  readonly "quantityNumerator": MessageCall<"Package quantity numerator">;
  readonly "minorDenominator": MessageCall<"Cash denominator (minor currency units)">;
  readonly "maximumQuantity": MessageCall<"Maximum package quantity per payment">;
  readonly "budgetUnitsPerQuantity": MessageCall<"Budget units per package quantity">;
  readonly "resourceOperationId": MessageCall<"Ready Stripe operation">;
  readonly "sessionGraceSeconds": MessageCall<"Checkout grace (seconds, 1800–86400)">;
  readonly "loadReadyResources": MessageCall<"Load ready resources">;
  readonly "newCampaign": MessageCall<"New campaign">;
  readonly "edit": MessageCall<"Edit draft">;
  readonly "preview": MessageCall<"Validate preview">;
  readonly "previewValid": MessageCall<"Draft rules and package references are valid. Nothing has been published.">;
  readonly "saveDraft": MessageCall<"Save draft">;
  readonly "publish": MessageCall<"Publish revision">;
  readonly "publishConfirm": MessageCall<"Publish this draft as an immutable revision?">;
  readonly "activateSchedule": MessageCall<"Activate / schedule">;
  readonly "activateConfirm": MessageCall<"Enable the published revision within its UTC start and end window? A future start schedules admission.">;
  readonly "pause": MessageCall<"Pause">;
  readonly "end": MessageCall<"End">;
  readonly "endConfirm": MessageCall<"End this campaign permanently? Existing committed rewards remain recoverable.">;
  readonly "draftVersion": MessageCall<"Draft version">;
  readonly "activeRevision": MessageCall<"Published revision">;
  readonly "actions": MessageCall<"Actions">;
  readonly "state": MessageCall<"State">;
  readonly "refresh": MessageCall<"Refresh">;
  readonly "loadMore": MessageCall<"Load more">;
  readonly "saved": MessageCall<"Saved">;
  readonly "failure": MessageCall<"The operation could not be completed.">;
  readonly "refused": MessageCall<"Operation refused: {code}">;
  readonly "invalid": MessageCall<"Check the highlighted fields, required references and rule limits.">;
  readonly "notFound": MessageCall<"Record not found.">;
  readonly "search": MessageCall<"Search">;
  readonly "get": MessageCall<"Read record">;
  readonly "newBatch": MessageCall<"Generate code batch">;
  readonly "label": MessageCall<"Batch label">;
  readonly "count": MessageCall<"Codes to generate (1–100)">;
  readonly "batchMaximumClaims": MessageCall<"Batch aggregate claim cap">;
  readonly "maximumClaims": MessageCall<"Claims per code (cap)">;
  readonly "maximumUserClaims": MessageCall<"Claims per user per code (cap)">;
  readonly "generateCodes": MessageCall<"Generate codes">;
  readonly "issuanceHelp": MessageCall<"Save the original request before issuing codes. After an uncertain response, read by its exact key or explicitly replay. An exact refusal can be explicitly corrected using the same key. Reopening never issues codes.">;
  readonly "issuanceStorageBlocked": MessageCall<"The saved request is corrupt or storage is unavailable. New issuance is blocked. Use a retained request key to read the original batch, or inspect batch history. Do not start a replacement for an unknown result.">;
  readonly "issuanceOriginal": MessageCall<"Original request retained. Recovery preserves its key and body; explicit corrections keep this same key.">;
  readonly "issuanceRequestKey": MessageCall<"Issuance request key">;
  readonly "issuanceRead": MessageCall<"Read original batch">;
  readonly "issuanceReplay": MessageCall<"Replay original request">;
  readonly "issuanceNew": MessageCall<"Start another batch after reconciliation">;
  readonly "issuanceCorrect": MessageCall<"Correct refused parameters">;
  readonly "issuanceCorrectSubmit": MessageCall<"Submit correction with original key">;
  readonly "issuanceRefusedAttempt": MessageCall<"This exact attempt was refused before issuance. You may explicitly correct its parameters using the same key. This does not cancel the key or prove that another caller has not issued it.">;
  readonly "issuanceCorrectionLost": MessageCall<"The committed batch differs from the proposed correction. The correction did not take effect; inspect the actual original batch and differences below.">;
  readonly "issuanceParameter": MessageCall<"Parameter">;
  readonly "issuanceOriginalTerms": MessageCall<"Original submitted terms">;
  readonly "issuanceCorrectedTerms": MessageCall<"Proposed correction">;
  readonly "issuanceCommittedTerms": MessageCall<"Actual committed terms">;
  readonly "issuanceNotRecorded": MessageCall<"Not recorded">;
  readonly "issuanceAbsent": MessageCall<"No batch was found for this staff account and exact key. The original request may still be pending. Keep the original key and body; this does not authorize a replacement.">;
  readonly "issuanceUnknown": MessageCall<"The original result is unresolved. Keep its key and body. Read again or explicitly replay the same request; do not issue a replacement.">;
  readonly "batches": MessageCall<"Batches">;
  readonly "batchId": MessageCall<"Batch ID">;
  readonly "codeId": MessageCall<"Code ID">;
  readonly "code": MessageCall<"Code">;
  readonly "viewCodes": MessageCall<"View codes">;
  readonly "searchBatches": MessageCall<"Find batches">;
  readonly "searchCodes": MessageCall<"Find codes">;
  readonly "getBatch": MessageCall<"Read batch">;
  readonly "getCode": MessageCall<"Read code">;
  readonly "disableBatchConfirm": MessageCall<"Disable every code in this batch for future redemption?">;
  readonly "disableCodeConfirm": MessageCall<"Disable future redemption of this code?">;
  readonly "newResource": MessageCall<"Prepare Stripe resource">;
  readonly "accountId": MessageCall<"Stripe account ID">;
  readonly "mode": MessageCall<"Account mode">;
  readonly "testMode": MessageCall<"Test">;
  readonly "liveMode": MessageCall<"Live">;
  readonly "revisionId": MessageCall<"Fixed campaign/rule revision ID">;
  readonly "requestKey": MessageCall<"Stable operation request key">;
  readonly "coupon": MessageCall<"Coupon">;
  readonly "promotion_code": MessageCall<"Promotion Code">;
  readonly "discount": MessageCall<"Discount">;
  readonly "basisPoints": MessageCall<"Basis points (10000 = 100%)">;
  readonly "amountMinor": MessageCall<"Discount amount (minor currency units)">;
  readonly "currency": MessageCall<"Currency (3-letter code)">;
  readonly "duration": MessageCall<"Coupon duration">;
  readonly "once": MessageCall<"Once">;
  readonly "forever": MessageCall<"Forever">;
  readonly "repeating": MessageCall<"Repeating">;
  readonly "months": MessageCall<"Duration (months)">;
  readonly "productIds": MessageCall<"Stripe product IDs (optional)">;
  readonly "redeemByUtc": MessageCall<"Redeem by (UTC, optional)">;
  readonly "couponResourceId": MessageCall<"Local ready Coupon operation ID">;
  readonly "customerId": MessageCall<"Stripe customer ID (optional)">;
  readonly "firstTimeTransaction": MessageCall<"First transaction only">;
  readonly "minimumAmountMinor": MessageCall<"Minimum purchase (minor currency units, optional)">;
  readonly "maxRedemptions": MessageCall<"Maximum redemptions (optional)">;
  readonly "resourceLimitsHelp": MessageCall<"Blank optional limits are unrestricted. A minimum purchase requires its currency. 100 basis points = 1%; monetary values use minor currency units.">;
  readonly "providerObjectId": MessageCall<"Stripe object ID (for import)">;
  readonly "prepare": MessageCall<"Prepare locally">;
  readonly "create": MessageCall<"Create in Stripe">;
  readonly "createPrepared": MessageCall<"Create prepared resource">;
  readonly "import": MessageCall<"Verify and import">;
  readonly "providerWriteConfirm": MessageCall<"Run this provider operation for {account} in {mode} mode?">;
  readonly "operationId": MessageCall<"Operation ID">;
  readonly "sync": MessageCall<"Verify / sync">;
  readonly "recover": MessageCall<"Recover original operation">;
  readonly "disable": MessageCall<"Disable">;
  readonly "disableConfirm": MessageCall<"Disable this resource for new discounts?">;
  readonly "unknownHelp": MessageCall<"An unknown write must be reconciled using its original operation. Keep its request key; use Verify / sync or Recover original operation.">;
  readonly "resourceResult": MessageCall<"Operation state: {status}">;
  readonly "resourceDetails": MessageCall<"Resource details">;
  readonly "desiredState": MessageCall<"Requested state">;
  readonly "lastError": MessageCall<"Last error code">;
  readonly "verifiedUtc": MessageCall<"Last verified (UTC)">;
  readonly "minorUnits": MessageCall<"minor units">;
  readonly "enabled": MessageCall<"Enabled">;
  readonly "disabled": MessageCall<"Disabled">;
  readonly "yes": MessageCall<"Yes">;
  readonly "no": MessageCall<"No">;
  readonly "targetUserId": MessageCall<"Beneficiary user ID (optional)">;
  readonly "rewardId": MessageCall<"Reward ID">;
  readonly "fulfillmentIds": MessageCall<"Original fulfillment IDs">;
  readonly "retryOriginal": MessageCall<"Retry original reward">;
  readonly "retryConfirm": MessageCall<"Retry the original persisted reward and fulfillment without changing its target, package or dates?">;
  readonly "retryHelp": MessageCall<"Recovery reuses the original reward and fulfillment. Pending, expired or blocked outcomes remain visible; recovery does not create a new gift.">;
  readonly "rewardResult": MessageCall<"Reward delivery state: {status}">;
  readonly "assetState": MessageCall<"Asset state">;
  readonly "kinds": ClientPromotionAdminkindsMessages;
  readonly "intervals": ClientPromotionAdminintervalsMessages;
  readonly "states": ClientPromotionAdminstatesMessages;
  readonly "resourceStates": ClientPromotionAdminresourceStatesMessages;
  readonly "rewardStates": ClientPromotionAdminrewardStatesMessages;
  readonly "displayStates": ClientPromotionAdmindisplayStatesMessages;
}

export interface ClientPromotionCustomerorderscompletenessMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Customer"]["orders"]["completeness"]> {
  readonly "unrecorded": MessageCall<"No monetary facts recorded">;
  readonly "complete": MessageCall<"Recorded facts complete">;
  readonly "review": MessageCall<"Needs reconciliation">;
}

export interface ClientPromotionCustomerorderspaymentStateMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Customer"]["orders"]["paymentState"]> {
  readonly "pending": MessageCall<"Pending">;
  readonly "paid": MessageCall<"Paid">;
  readonly "free": MessageCall<"No payment due">;
  readonly "failed": MessageCall<"Failed">;
}

export interface ClientPromotionCustomerordersdiscountStateMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Customer"]["orders"]["discountState"]> {
  readonly "unrecorded": MessageCall<"Discount not recorded">;
  readonly "none": MessageCall<"No discount">;
  readonly "applied": MessageCall<"Discount applied">;
  readonly "review": MessageCall<"Discount needs reconciliation">;
}

export interface ClientPromotionCustomerorderscomparisonMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Customer"]["orders"]["comparison"]> {
  readonly "unrecorded": MessageCall<"Expected comparison not recorded">;
  readonly "match": MessageCall<"Matches expected checkout">;
  readonly "mismatch": MessageCall<"Differs from expected checkout">;
  readonly "not_comparable": MessageCall<"Separate payment; not comparable to initial checkout">;
}

export interface ClientPromotionCustomerordersMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Customer"]["orders"]> {
  readonly "title": MessageCall<"Order amounts">;
  readonly "description": MessageCall<"Frozen checkout expectations and actual amounts for each separate payment.">;
  readonly "expected": MessageCall<"Expected initial checkout">;
  readonly "actual": MessageCall<"Actual payments">;
  readonly "unrecorded": MessageCall<"Not recorded">;
  readonly "noPayments": MessageCall<"No payment facts recorded.">;
  readonly "gross": MessageCall<"Gross amount">;
  readonly "discount": MessageCall<"Discount">;
  readonly "beforeTax": MessageCall<"Total before tax">;
  readonly "tax": MessageCall<"Tax">;
  readonly "total": MessageCall<"Invoice total">;
  readonly "credit": MessageCall<"Credit applied">;
  readonly "cash": MessageCall<"Cash paid">;
  readonly "refund": MessageCall<"Refunded">;
  readonly "paidAt": MessageCall<"Paid at">;
  readonly "disputed": MessageCall<"Disputed">;
  readonly "minorUnits": MessageCall<"{amount} minor units (currency not recorded)">;
  readonly "completeness": ClientPromotionCustomerorderscompletenessMessages;
  readonly "paymentState": ClientPromotionCustomerorderspaymentStateMessages;
  readonly "discountState": ClientPromotionCustomerordersdiscountStateMessages;
  readonly "comparison": ClientPromotionCustomerorderscomparisonMessages;
}

export interface ClientPromotionCustomerstatesMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Customer"]["states"]> {
  readonly "pending": MessageCall<"Pending confirmation">;
  readonly "credited": MessageCall<"Credited">;
  readonly "partially_reversed": MessageCall<"Partially reversed">;
  readonly "reversed": MessageCall<"Reversed">;
  readonly "expired": MessageCall<"Expired">;
  readonly "blocked": MessageCall<"Needs attention">;
  readonly "canceled": MessageCall<"Canceled">;
}

export interface ClientPromotionCustomerfailuresMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Customer"]["failures"]> {
  readonly "disabled": MessageCall<"New participation is disabled.">;
  readonly "unverified": MessageCall<"Verify your account first.">;
  readonly "suspended": MessageCall<"This account is suspended.">;
  readonly "target_mismatch": MessageCall<"This reward belongs to another personal workspace.">;
  readonly "not_found": MessageCall<"This offer or code was not found.">;
  readonly "not_active": MessageCall<"This offer is not active.">;
  readonly "not_started": MessageCall<"This offer has not started.">;
  readonly "ended": MessageCall<"This offer has ended.">;
  readonly "not_eligible": MessageCall<"You are not eligible for this offer.">;
  readonly "already_claimed": MessageCall<"Already accepted for this period.">;
  readonly "request_conflict": MessageCall<"Retry with the original code and request key.">;
  readonly "limit_reached": MessageCall<"The claim limit has been reached.">;
  readonly "budget_exhausted": MessageCall<"This offer has no remaining reward budget.">;
  readonly "not_ready": MessageCall<"This offer is not ready. Try again later.">;
  readonly "invalid_input": MessageCall<"Check the code or selected offer.">;
  readonly "revision_conflict": MessageCall<"This offer changed. Refresh and try again.">;
}

export interface ClientPromotionCustomerMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]["Customer"]> {
  readonly "checkoutAutomaticDiscount": MessageCall<"Optional. Leave blank to let the server select eligible automatic offers.">;
  readonly "checkoutDraftSaved": MessageCall<"The original code and request are saved for this tab. Retries keep the same purchase.">;
  readonly "checkoutUnconfirmed": MessageCall<"The outcome is not confirmed. Retry the saved checkout; returning from payment does not grant benefits.">;
  readonly "checkoutRecoveryOnly": MessageCall<"New checkout is unavailable. Only the saved original request can be retried; the server decides whether recovery is possible.">;
  readonly "checkoutRetry": MessageCall<"Retry saved checkout">;
  readonly "checkoutPriceCadence": MessageCall<"{interval, select, month {Monthly subscription} year {Yearly subscription} other {One-time purchase}}">;
  readonly "checkoutTrial": MessageCall<"{days, plural, one {# trial day} other {# trial days}}">;
  readonly "checkoutRecoveryTitle": MessageCall<"Saved checkout recovery">;
  readonly "checkoutStorageUnavailable": MessageCall<"This tab cannot save or read checkout recovery. No new request was sent. Restore browser storage and retry.">;
  readonly "checkoutDraftInvalid": MessageCall<"The saved checkout cannot be read safely. No new request was sent. Reconcile the original purchase before starting another.">;
  readonly "viewCreditsAndBenefits": MessageCall<"View credits and benefits">;
  readonly "orders": ClientPromotionCustomerordersMessages;
  readonly "discountCode": MessageCall<"Discount code">;
  readonly "discountInitialPayment": MessageCall<"Initial payment: {amount}">;
  readonly "title": MessageCall<"Promotions">;
  readonly "description": MessageCall<"Your invitations, welcome gifts and personal rewards.">;
  readonly "personalOnly": MessageCall<"Rewards belong to your personal workspace.">;
  readonly "personalUnavailable": MessageCall<"Your personal workspace is not ready. Verify your account or try again later.">;
  readonly "referralsTitle": MessageCall<"Invite friends">;
  readonly "referralsDescription": MessageCall<"Only masked registration details are shown.">;
  readonly "codeLabel": MessageCall<"Invitation code">;
  readonly "shareLabel": MessageCall<"Invitation link">;
  readonly "copy": MessageCall<"Copy link">;
  readonly "copied": MessageCall<"Link copied">;
  readonly "registered": MessageCall<"Registered">;
  readonly "verified": MessageCall<"Verified">;
  readonly "referralEmpty": MessageCall<"No invitations yet.">;
  readonly "onboardingTitle": MessageCall<"Welcome gifts">;
  readonly "onboardingDescription": MessageCall<"Welcome gifts do not require an invitation code.">;
  readonly "noGift": MessageCall<"No welcome gift enrollment is recorded.">;
  readonly "progress": MessageCall<"{succeeded, number} of {planned, number} deliveries completed">;
  readonly "pendingCount": MessageCall<"{count, number} pending">;
  readonly "blockedCount": MessageCall<"{count, number} need attention">;
  readonly "canceledCount": MessageCall<"{count, number} canceled">;
  readonly "nextDelivery": MessageCall<"Next delivery">;
  readonly "endsAt": MessageCall<"Final reward window ends">;
  readonly "startsAt": MessageCall<"Starts">;
  readonly "checkInsTitle": MessageCall<"Check in">;
  readonly "noCheckIns": MessageCall<"No check-in offers are currently available.">;
  readonly "claim": MessageCall<"Check in">;
  readonly "ready": MessageCall<"Available">;
  readonly "lastClaim": MessageCall<"Last accepted">;
  readonly "nextClaim": MessageCall<"Next check-in">;
  readonly "redeemTitle": MessageCall<"Redeem a reward code">;
  readonly "redeemDescription": MessageCall<"Discount codes are applied during checkout.">;
  readonly "redemptionCode": MessageCall<"Reward code">;
  readonly "redeem": MessageCall<"Redeem">;
  readonly "accepted": MessageCall<"Accepted. Your reward delivery is tracked below.">;
  readonly "failed": MessageCall<"Unable to complete this request. Try again.">;
  readonly "rewardsTitle": MessageCall<"Reward history">;
  readonly "rewardsDescription": MessageCall<"Delivery and expiry follow the original reward terms.">;
  readonly "noRewards": MessageCall<"No rewards recorded.">;
  readonly "package": MessageCall<"Reward package">;
  readonly "quantity": MessageCall<"Quantity">;
  readonly "state": MessageCall<"Status">;
  readonly "window": MessageCall<"Dates">;
  readonly "assetExpiry": MessageCall<"Asset expiry">;
  readonly "rewardExpiry": MessageCall<"Reward window ends">;
  readonly "noExpiry": MessageCall<"No expiry recorded">;
  readonly "fulfillments": MessageCall<"Delivery records">;
  readonly "more": MessageCall<"Next page">;
  readonly "first": MessageCall<"First page">;
  readonly "back": MessageCall<"Dashboard">;
  readonly "admissionPending": MessageCall<"Awaiting welcome gift confirmation">;
  readonly "admissionRejected": MessageCall<"Welcome gift was not admitted">;
  readonly "admissionAccepted": MessageCall<"Gift enrolled">;
  readonly "verify": MessageCall<"Verify account">;
  readonly "unavailable": MessageCall<"Promotions are currently unavailable.">;
  readonly "states": ClientPromotionCustomerstatesMessages;
  readonly "failures": ClientPromotionCustomerfailuresMessages;
}

export interface ClientPromotionMessages extends MessageObject<MessageCatalog["Client"]["Promotion"]> {
  readonly "Admin": ClientPromotionAdminMessages;
  readonly "Customer": ClientPromotionCustomerMessages;
}

export interface ClientPublicSiteDiscoveryMessages extends MessageObject<MessageCatalog["Client"]["PublicSite"]["Discovery"]> {
  readonly "notFoundLabel": MessageCall<"404 · Page not found">;
  readonly "notFoundTitle": MessageCall<"We couldn't find that page">;
  readonly "notFoundDescription": MessageCall<"The link may be out of date, or the page may have moved. Check the address or return to the homepage.">;
  readonly "errorLabel": MessageCall<"Page unavailable">;
  readonly "errorTitle": MessageCall<"Something went wrong">;
  readonly "errorDescription": MessageCall<"We couldn't load this page. Try again, or return to the homepage to continue.">;
  readonly "retry": MessageCall<"Try again">;
  readonly "retrying": MessageCall<"Trying again…">;
  readonly "home": MessageCall<"Go to homepage">;
  readonly "helpDescription": MessageCall<"If this keeps happening, tell us what you were trying to do.">;
  readonly "feedback": MessageCall<"Report a problem">;
}

export interface ClientPublicSitePricingMessages extends MessageObject<MessageCatalog["Client"]["PublicSite"]["Pricing"]> {
  readonly "billingPeriod": MessageCall<"Billing period">;
  readonly "month": MessageCall<"Monthly">;
  readonly "year": MessageCall<"Yearly">;
}

export interface ClientPublicSiteMessages extends MessageObject<MessageCatalog["Client"]["PublicSite"]> {
  readonly "Discovery": ClientPublicSiteDiscoveryMessages;
  readonly "Pricing": ClientPublicSitePricingMessages;
}

export interface ClientRestApiMessages extends MessageObject<MessageCatalog["Client"]["RestApi"]> {
  readonly "title": MessageCall<"Call the REST API">;
  readonly "description": MessageCall<"The key is a bearer token for the HTTP API too. Every operation an agent can call is a plain REST endpoint, limited to the same scopes.">;
  readonly "baseUrlLabel": MessageCall<"API base URL">;
  readonly "snippetHint": MessageCall<"Try it. This identifies the credential and its granted scopes, and already contains your new key.">;
  readonly "placeholderNote": MessageCall<"Replace {placeholder} with a key created above.">;
  readonly "copySnippet": MessageCall<"Copy">;
  readonly "referenceLink": MessageCall<"Browse the API reference">;
  readonly "specLink": MessageCall<"OpenAPI document">;
}

export interface ClientSettingsApiKeysMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["ApiKeys"]> {
  readonly "title": MessageCall<"API keys">;
  readonly "description": MessageCall<"Keys let apps, scripts, and AI agents act on your behalf, limited to the scopes you grant. See the <link>API reference</link> for every endpoint they can call.">;
  readonly "teamDescription": MessageCall<"Keys let apps, scripts, and AI agents act on this team, limited to the scopes you grant. A team key works only with this team, never with your account or your other teams. See the <link>API reference</link> for every endpoint they can call.">;
  readonly "createButton": MessageCall<"Create key">;
  readonly "createDialogTitle": MessageCall<"Create an API key">;
  readonly "createDialogDescription": MessageCall<"The secret is shown once, right after it is created.">;
  readonly "nameLabel": MessageCall<"Name">;
  readonly "namePlaceholder": MessageCall<"e.g. Deployment script">;
  readonly "scopesLabel": MessageCall<"Scopes">;
  readonly "scopesSelectedCount": MessageCall<"{selected, number} of {total, number} selected">;
  readonly "selectAllScopes": MessageCall<"Select all">;
  readonly "clearAllScopes": MessageCall<"Clear all">;
  readonly "expiryLabel": MessageCall<"Expires">;
  readonly "expiryNever": MessageCall<"Never">;
  readonly "expiryDays": MessageCall<"In {days, number} days">;
  readonly "secretTitle": MessageCall<"Copy your API key">;
  readonly "secretDescription": MessageCall<"This is the only time the secret is shown. Store it somewhere safe.">;
  readonly "copySecret": MessageCall<"Copy key">;
  readonly "secretDone": MessageCall<"I saved this key">;
  readonly "emptyTitle": MessageCall<"No API keys yet">;
  readonly "emptyDescription": MessageCall<"Create a key to connect an app, a script, or an AI agent.">;
  readonly "createdLabel": MessageCall<"Created {date}">;
  readonly "lastUsedLabel": MessageCall<"Last used {date}">;
  readonly "lastUsedNever": MessageCall<"Never used">;
  readonly "expiresLabel": MessageCall<"Expires {date}">;
  readonly "expiresNever": MessageCall<"No expiry">;
  readonly "editScopes": MessageCall<"Edit scopes">;
  readonly "editScopesDialogTitle": MessageCall<"Edit this key's scopes">;
  readonly "editScopesDialogDescription": MessageCall<"The key keeps its secret and its name. The scopes you leave selected replace the ones it has now, and the change applies immediately.">;
  readonly "saveScopes": MessageCall<"Save scopes">;
  readonly "savingScopes": MessageCall<"Saving…">;
  readonly "revoke": MessageCall<"Revoke">;
  readonly "revoking": MessageCall<"Revoking…">;
  readonly "revokeConfirmTitle": MessageCall<"Revoke this key?">;
  readonly "revokeConfirmDescription": MessageCall<"Anything using this key stops working. This action cannot be undone.">;
  readonly "revocationDelayNote": MessageCall<"Saved grant changes and revocations apply to authentication that starts after the change. Requests already running may finish.">;
  readonly "toastCreateSuccess": MessageCall<"API key created">;
  readonly "toastCreateError": MessageCall<"Failed to create the API key">;
  readonly "toastRevokeSuccess": MessageCall<"API key revoked">;
  readonly "toastRevokeError": MessageCall<"Failed to revoke the API key">;
  readonly "toastUpdateScopesSuccess": MessageCall<"API key scopes updated">;
  readonly "toastUpdateScopesError": MessageCall<"Failed to update the API key scopes">;
  readonly "errorScopesRequired": MessageCall<"Select at least one scope">;
  readonly "errorInvalidScope": MessageCall<"Unknown scope">;
  readonly "errorUserLimitReached": MessageCall<"You can have at most {max, number} active API keys">;
  readonly "errorTeamLimitReached": MessageCall<"This team can have at most {max, number} active API keys">;
  readonly "errorKeyNotFound": MessageCall<"API key not found">;
  readonly "errorKeyNotEditable": MessageCall<"This key's scopes are managed where it was created, not here.">;
  readonly "errorTeamKeyOtherTeam": MessageCall<"This key only works with team {teamId}.">;
  readonly "errorTeamKeyAccountOnly": MessageCall<"This key only works with team {teamId}, not with account-level settings.">;
  readonly "errorTeamKeyAccountScope": MessageCall<"A team key cannot hold account-level scopes: {scopes}">;
  readonly "resourceLabel": MessageCall<"Resource">;
  readonly "readLabel": MessageCall<"Read">;
  readonly "writeLabel": MessageCall<"Write">;
  readonly "readResource": MessageCall<"Read {resource}">;
  readonly "writeResource": MessageCall<"Write {resource}">;
  readonly "unsupportedAction": MessageCall<"N/A">;
  readonly "independentGrants": MessageCall<"Read and write are independent. A key can only use permissions you currently have.">;
  readonly "sensitiveGrant": MessageCall<"Sensitive: manage credentials. Select each grant explicitly.">;
  readonly "selectBusinessScopes": MessageCall<"Select business scopes">;
  readonly "clearBusinessScopes": MessageCall<"Clear business scopes">;
  readonly "accountContext": MessageCall<"Account scope · Access is limited by your selected grants and current permissions across your workspaces.">;
  readonly "teamContext": MessageCall<"Workspace: {team} · This key can only access this workspace.">;
  readonly "creating": MessageCall<"Creating…">;
  readonly "lostSecretRecovery": MessageCall<"If a key appears in the list but you did not receive its secret, revoke it and create a new one.">;
  readonly "scopeChanges": MessageCall<"{added, number} grants added · {removed, number} grants removed">;
  readonly "addedScopes": MessageCall<"Add: {scopes}">;
  readonly "removedScopes": MessageCall<"Remove: {scopes}">;
  readonly "noScopeChanges": MessageCall<"None">;
  readonly "featureDisabled": MessageCall<"The platform has paused API keys. Existing keys may work again when enabled. You can still review and revoke them.">;
  readonly "errorFeatureDisabled": MessageCall<"API keys are paused by the platform. Creating keys and changing grants are unavailable.">;
  readonly "errorFeatureUnavailable": MessageCall<"API key availability could not be checked. Try again before creating a key or changing grants. You can still review and revoke existing keys.">;
  readonly "capacityReached": MessageCall<"The limit of {max, number} active keys has been reached. Revoke an unused key before creating another.">;
  readonly "rotationGuidance": MessageCall<"To rotate a key: create a replacement, update your tool, confirm it works, then revoke the old key.">;
  readonly "activeListNote": MessageCall<"Only active keys appear here. Expired and revoked keys cannot be recovered.">;
  readonly "revokeNamedDescription": MessageCall<"Revoke “{name}”? Tools using this key will lose access. This cannot be undone.">;
}

export interface ClientSettingsConnectedAppsMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["ConnectedApps"]> {
  readonly "title": MessageCall<"Connected apps">;
  readonly "description": MessageCall<"Apps, AI agents, and MCP clients you have granted access to your account.">;
  readonly "emptyTitle": MessageCall<"No connected apps">;
  readonly "emptyDescription": MessageCall<"When you approve an app or connect an AI agent, it appears here.">;
  readonly "unknownApp": MessageCall<"Unknown app">;
  readonly "verifiedBadge": MessageCall<"Verified">;
  readonly "unverifiedBadge": MessageCall<"Unverified">;
  readonly "grantedLabel": MessageCall<"Connected {date}">;
  readonly "revoke": MessageCall<"Revoke access">;
  readonly "revoking": MessageCall<"Revoking…">;
  readonly "revokeConfirmTitle": MessageCall<"Revoke this app's access?">;
  readonly "revokeConfirmDescription": MessageCall<"The app loses access immediately and has to ask for your approval again.">;
  readonly "toastRevokeSuccess": MessageCall<"Access revoked">;
  readonly "toastRevokeError": MessageCall<"Failed to revoke access">;
}

export interface ClientSettingsDeviceMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["Device"]> {
  readonly "deviceDescription": MessageCall<"{browserName} {browserVersion} on {deviceVendor} {deviceModel} {deviceType} ({osName} {osVersion})">;
  readonly "unknownBrowser": MessageCall<"Unknown browser">;
  readonly "unknownVersion": MessageCall<"Unknown version">;
  readonly "unknownDevice": MessageCall<"Unknown device">;
  readonly "unknownModel": MessageCall<"Unknown model">;
  readonly "unknownType": MessageCall<"Unknown type">;
  readonly "unknownOs": MessageCall<"Unknown OS">;
}

export interface ClientSettingsLanguageMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["Language"]> {
  readonly "cardTitle": MessageCall<"Language">;
  readonly "cardDescription": MessageCall<"Choose the language for your dashboard and account pages.">;
}

export interface ClientSettingsNavMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["Nav"]> {
  readonly "settings": MessageCall<"Settings">;
  readonly "overview": MessageCall<"Overview">;
  readonly "profile": MessageCall<"Profile">;
  readonly "security": MessageCall<"Security">;
  readonly "sessions": MessageCall<"Sessions">;
  readonly "apiMcp": MessageCall<"API & MCP">;
  readonly "changePassword": MessageCall<"Change Password">;
  readonly "toastSigningOut": MessageCall<"Signing out...">;
  readonly "toastSignOutError": MessageCall<"Failed to sign out">;
}

export interface ClientSettingsProfileMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["Profile"]> {
  readonly "cardTitle": MessageCall<"Profile Settings">;
  readonly "cardDescription": MessageCall<"Update your personal information and contact details.">;
  readonly "firstNameLabel": MessageCall<"First Name">;
  readonly "lastNameLabel": MessageCall<"Last Name">;
  readonly "emailLabel": MessageCall<"Email">;
  readonly "emailDescription": MessageCall<"This is the email you use to sign in.">;
  readonly "saveButton": MessageCall<"Save changes">;
  readonly "toastUpdating": MessageCall<"Updating profile...">;
  readonly "toastUpdateSuccess": MessageCall<"Profile updated successfully">;
  readonly "toastUpdateError": MessageCall<"Failed to update profile">;
  readonly "errorUpdateFailed": MessageCall<"Failed to update profile">;
}

export interface ClientSettingsSecurityMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["Security"]> {
  readonly "passkeysHeading": MessageCall<"Passkeys">;
  readonly "passkeysSubheading": MessageCall<"Manage your passkeys for passwordless authentication.">;
  readonly "registerButton": MessageCall<"Register Passkey">;
  readonly "registering": MessageCall<"Registering...">;
  readonly "unknownAuthenticator": MessageCall<"Passkey">;
  readonly "deletePasskey": MessageCall<"Delete passkey">;
  readonly "deletingPasskey": MessageCall<"Deleting…">;
  readonly "deletePasskeyConfirmTitle": MessageCall<"Delete passkey?">;
  readonly "deletePasskeyConfirmDescription": MessageCall<"This will remove this passkey from your account. This action cannot be undone.">;
  readonly "emptyState": MessageCall<"No passkeys found. Add a passkey to enable passwordless authentication.">;
  readonly "toastRegisterSuccess": MessageCall<"Passkey registered successfully">;
  readonly "toastRegisterError": MessageCall<"Failed to register passkey">;
  readonly "toastDeleteSuccess": MessageCall<"Passkey deleted">;
  readonly "toastDeleteError": MessageCall<"Failed to delete passkey">;
  readonly "errorPasskeyLimit": MessageCall<"You have reached the passkey limit for your account.">;
  readonly "errorDeleteLastPasskey": MessageCall<"Add a password or link another sign-in method before deleting your last passkey.">;
  readonly "loadingPasskeys": MessageCall<"Loading passkeys…">;
  readonly "errorLoadPasskeys": MessageCall<"Could not load your passkeys. Try again.">;
  readonly "retry": MessageCall<"Try again">;
  readonly "errorFreshSessionRequired": MessageCall<"Sign in again before adding a passkey.">;
  readonly "errorEmailNotVerified": MessageCall<"Verify your email before adding a passkey.">;
  readonly "errorAlreadyRegistered": MessageCall<"This passkey is already registered. Choose another authenticator.">;
  readonly "errorRegistrationCancelled": MessageCall<"Passkey registration was cancelled. Try again when you are ready.">;
  readonly "connectedAccountsHeading": MessageCall<"Connected accounts">;
  readonly "connectedAccountsDescription": MessageCall<"Link another account to use it when signing in.">;
}

export interface ClientSettingsSessionsMessages extends MessageObject<MessageCatalog["Client"]["Settings"]["Sessions"]> {
  readonly "metaTitle": MessageCall<"Sessions">;
  readonly "metaDescription": MessageCall<"Manage your active sessions">;
  readonly "unknownLocation": MessageCall<"Unknown location">;
  readonly "currentSessionBadge": MessageCall<"Current Session">;
  readonly "authenticatedWith": MessageCall<"Authenticated with {method}">;
  readonly "authMethodPassword": MessageCall<"Password">;
  readonly "authMethodPasskey": MessageCall<"Passkey">;
  readonly "authMethodGoogleOauth": MessageCall<"Google">;
  readonly "deleteSession": MessageCall<"Delete session">;
  readonly "deletingSession": MessageCall<"Deleting…">;
  readonly "deleteSessionConfirmTitle": MessageCall<"Delete session?">;
  readonly "deleteSessionConfirmDescription": MessageCall<"This will sign out this device. This action cannot be undone.">;
  readonly "toastDeleteSuccess": MessageCall<"Session deleted">;
  readonly "toastDeleteError": MessageCall<"Failed to delete session">;
  readonly "errorUnauthorized": MessageCall<"Unauthorized">;
}

export interface ClientSettingsMessages extends MessageObject<MessageCatalog["Client"]["Settings"]> {
  readonly "ApiKeys": ClientSettingsApiKeysMessages;
  readonly "ConnectedApps": ClientSettingsConnectedAppsMessages;
  readonly "Device": ClientSettingsDeviceMessages;
  readonly "Language": ClientSettingsLanguageMessages;
  readonly "Nav": ClientSettingsNavMessages;
  readonly "Profile": ClientSettingsProfileMessages;
  readonly "Security": ClientSettingsSecurityMessages;
  readonly "Sessions": ClientSettingsSessionsMessages;
}

export interface ClientSidebargroupsMessages extends MessageObject<MessageCatalog["Client"]["Sidebar"]["groups"]> {
  readonly "platform": MessageCall<"Platform">;
}

export interface ClientSidebarnavMessages extends MessageObject<MessageCatalog["Client"]["Sidebar"]["nav"]> {
  readonly "dashboard": MessageCall<"Dashboard">;
  readonly "teams": MessageCall<"Teams">;
  readonly "billing": MessageCall<"Billing">;
  readonly "promotions": MessageCall<"Promotions">;
  readonly "settings": MessageCall<"Settings">;
  readonly "profile": MessageCall<"Profile">;
  readonly "security": MessageCall<"Security">;
  readonly "sessions": MessageCall<"Sessions">;
  readonly "apiMcp": MessageCall<"API & MCP">;
  readonly "changePassword": MessageCall<"Change Password">;
  readonly "adminPanel": MessageCall<"Admin Panel">;
}

export interface ClientSidebaruserMessages extends MessageObject<MessageCatalog["Client"]["Sidebar"]["user"]> {
  readonly "account": MessageCall<"Account">;
  readonly "billing": MessageCall<"Billing">;
  readonly "notifications": MessageCall<"Notifications">;
  readonly "changeTheme": MessageCall<"Change theme">;
  readonly "changeLanguage": MessageCall<"Change language">;
  readonly "logOut": MessageCall<"Log out">;
}

export interface ClientSidebarMessages extends MessageObject<MessageCatalog["Client"]["Sidebar"]> {
  readonly "toggle": MessageCall<"Toggle Sidebar">;
  readonly "groups": ClientSidebargroupsMessages;
  readonly "nav": ClientSidebarnavMessages;
  readonly "user": ClientSidebaruserMessages;
}

export interface ClientThemeSwitchMessages extends MessageObject<MessageCatalog["Client"]["ThemeSwitch"]> {
  readonly "toggle": MessageCall<"Toggle theme">;
  readonly "system": MessageCall<"System default">;
  readonly "light": MessageCall<"Light">;
  readonly "dark": MessageCall<"Dark">;
}

export interface ClientValidationMessages extends MessageObject<MessageCatalog["Client"]["Validation"]> {
  readonly "required": MessageCall<"This field is required">;
  readonly "invalidString": MessageCall<"Please enter text">;
  readonly "invalidNumber": MessageCall<"Please enter a number">;
  readonly "invalidBoolean": MessageCall<"Please choose an option">;
  readonly "invalidDate": MessageCall<"Please enter a valid date">;
  readonly "invalidEmail": MessageCall<"Please enter a valid email address">;
  readonly "invalidUrl": MessageCall<"Please enter a valid URL">;
  readonly "invalidIconKey": MessageCall<"Please choose a valid icon">;
  readonly "invalidObject": MessageCall<"Please provide a valid value">;
  readonly "minLength": MessageCall<"Must be at least {min, number} characters">;
  readonly "maxLength": MessageCall<"Must be {max, number} characters or less">;
  readonly "passwordMinLength": MessageCall<"Password must be at least {min, number} characters">;
  readonly "passwordMaxLength": MessageCall<"Password must be {max, number} characters or less">;
  readonly "passwordsDoNotMatch": MessageCall<"Passwords do not match">;
  readonly "emailRequired": MessageCall<"Email is required">;
  readonly "emailMaxLength": MessageCall<"Email must be {max, number} characters or less">;
  readonly "nameRequired": MessageCall<"Name is required">;
  readonly "nameMaxLength": MessageCall<"Name must be {max, number} characters or less">;
  readonly "teamNameRequired": MessageCall<"Team name is required">;
  readonly "teamNameMaxLength": MessageCall<"Team name must be {max, number} characters or less">;
  readonly "descriptionMaxLength": MessageCall<"Description must be {max, number} characters or less">;
  readonly "urlMaxLength": MessageCall<"URL must be {max, number} characters or less">;
  readonly "titleRequired": MessageCall<"Title is required">;
  readonly "slugRequired": MessageCall<"Slug is required">;
  readonly "sessionIdRequired": MessageCall<"Session ID is required">;
  readonly "teamIdRequired": MessageCall<"Team ID is required">;
  readonly "userIdRequired": MessageCall<"User ID is required">;
  readonly "roleRequired": MessageCall<"Role is required">;
  readonly "invitationTokenRequired": MessageCall<"Invitation token is required">;
  readonly "invitationIdRequired": MessageCall<"Invitation is required">;
  readonly "verificationTokenRequired": MessageCall<"Verification token is required">;
  readonly "authorizationCodeRequired": MessageCall<"Authorization code is required">;
  readonly "stateParameterRequired": MessageCall<"State parameter is required">;
  readonly "invalidPage": MessageCall<"Invalid page">;
  readonly "invalidLimit": MessageCall<"Invalid limit">;
  readonly "limitMaxValue": MessageCall<"Limit cannot be greater than {max, number}">;
  readonly "packageRequired": MessageCall<"Package is required">;
  readonly "paymentIntentRequired": MessageCall<"Payment intent is required">;
  readonly "invalidRegistrationResponse": MessageCall<"Invalid registration response">;
  readonly "invalidAuthenticationResponse": MessageCall<"Invalid authentication response">;
  readonly "scheduledStatusRequiresFutureDate": MessageCall<"Status must be 'scheduled' when publishedAt is set to a future date">;
  readonly "scheduledRequiresFuturePublishDate": MessageCall<"A future publish date is required for scheduled entries">;
  readonly "apiKeyNameRequired": MessageCall<"API key name is required">;
  readonly "apiKeyNameMaxLength": MessageCall<"API key name must be {max, number} characters or less">;
  readonly "apiKeyScopesRequired": MessageCall<"Select at least one scope">;
  readonly "apiKeyInvalidScope": MessageCall<"Unknown scope">;
  readonly "apiKeyInvalidExpiry": MessageCall<"Choose a valid expiry">;
  readonly "apiKeyExpiryMaxDays": MessageCall<"Expiry cannot be more than {max, number} days">;
  readonly "apiKeyIdRequired": MessageCall<"API key is required">;
  readonly "invalidEmailPattern": MessageCall<"Enter an address, *@example.com, or *@*.example.com">;
}

export interface ClientMessages extends MessageObject<MessageCatalog["Client"]> {
  readonly "Admin": ClientAdminMessages;
  readonly "AnalyticsConsent": ClientAnalyticsConsentMessages;
  readonly "ApiScopeSummary": ClientApiScopeSummaryMessages;
  readonly "ApiScopes": ClientApiScopesMessages;
  readonly "Auth": ClientAuthMessages;
  readonly "BillingPlatform": ClientBillingPlatformMessages;
  readonly "Blog": ClientBlogMessages;
  readonly "Common": ClientCommonMessages;
  readonly "Dashboard": ClientDashboardMessages;
  readonly "DataTable": ClientDataTableMessages;
  readonly "Docs": ClientDocsMessages;
  readonly "Errors": ClientErrorsMessages;
  readonly "Feedback": ClientFeedbackMessages;
  readonly "GithubStars": ClientGithubStarsMessages;
  readonly "Landing": ClientLandingMessages;
  readonly "LocaleSwitcher": ClientLocaleSwitcherMessages;
  readonly "Mcp": ClientMcpMessages;
  readonly "Nav": ClientNavMessages;
  readonly "Notifications": ClientNotificationsMessages;
  readonly "OAuth": ClientOAuthMessages;
  readonly "Pagination": ClientPaginationMessages;
  readonly "Promotion": ClientPromotionMessages;
  readonly "PublicSite": ClientPublicSiteMessages;
  readonly "RestApi": ClientRestApiMessages;
  readonly "Settings": ClientSettingsMessages;
  readonly "Sidebar": ClientSidebarMessages;
  readonly "ThemeSwitch": ClientThemeSwitchMessages;
  readonly "Validation": ClientValidationMessages;
}

export interface EmailsCommonMessages extends MessageObject<MessageCatalog["Emails"]["Common"]> {
  readonly "greeting": MessageCall<"Hi {username},">;
  readonly "fallbackText": MessageCall<"If you're having trouble with the button above, copy and paste this URL into your browser:">;
  readonly "footerText": MessageCall<"This is an automated message from {siteDomain}. Please do not reply to this email.">;
}

export interface EmailsEmailVerificationMessages extends MessageObject<MessageCatalog["Emails"]["EmailVerification"]> {
  readonly "subject": MessageCall<"Verify your email for {siteDomain}">;
  readonly "title": MessageCall<"Verify your {siteDomain} email">;
  readonly "intro": MessageCall<"Thanks for signing up for {siteDomain}! We need to verify your email address to complete your registration. Please click the button below to verify your email address.">;
  readonly "buttonLabel": MessageCall<"Verify Email Address">;
  readonly "secondaryText": MessageCall<"This verification link will expire in {expirationHours, plural, =1 {1 hour} other {# hours}}. After that, you'll need to request a new verification email.">;
  readonly "fallbackText": MessageCall<"If you didn't create an account on {siteDomain}, you can safely ignore this email.">;
}

export interface EmailsPasswordResetMessages extends MessageObject<MessageCatalog["Emails"]["PasswordReset"]> {
  readonly "subject": MessageCall<"Reset your password for {siteDomain}">;
  readonly "title": MessageCall<"Reset your {siteDomain} password">;
  readonly "intro": MessageCall<"We received a request to reset your password for your {siteDomain} account. Click the button below to choose a new password. For security reasons, this link will expire in 1 hour.">;
  readonly "buttonLabel": MessageCall<"Reset Password">;
  readonly "secondaryText": MessageCall<"If you didn't request this password reset, you can safely ignore this email. Your {siteDomain} account password will remain unchanged.">;
  readonly "footerText": MessageCall<"This is an automated message from {siteDomain}. If you did not request this email, please ignore it or contact support if you have concerns.">;
}

export interface EmailsTeamInvitationMessages extends MessageObject<MessageCatalog["Emails"]["TeamInvitation"]> {
  readonly "subject": MessageCall<"You've been invited to join a team on {siteDomain}">;
  readonly "title": MessageCall<"You've been invited to join a team on {siteDomain}">;
  readonly "greeting": MessageCall<"Hello,">;
  readonly "intro": MessageCall<"{inviterName} has invited you to join the \"{teamName}\" team on {siteDomain}.">;
  readonly "buttonLabel": MessageCall<"Accept Invitation">;
  readonly "secondaryText": MessageCall<"This invitation was sent to {recipientEmail}. If you don't have an account yet, you'll be able to create one when you accept the invitation.">;
  readonly "fallbackText": MessageCall<"If you didn't expect to receive an invitation to this team, you can safely ignore this email.">;
}

export interface EmailsMessages extends MessageObject<MessageCatalog["Emails"]> {
  readonly "Common": EmailsCommonMessages;
  readonly "EmailVerification": EmailsEmailVerificationMessages;
  readonly "PasswordReset": EmailsPasswordResetMessages;
  readonly "TeamInvitation": EmailsTeamInvitationMessages;
}

export interface FooterMessages extends MessageObject<MessageCatalog["Footer"]> {
  readonly "legal": MessageCall<"Legal">;
  readonly "company": MessageCall<"Company">;
  readonly "social": MessageCall<"Social">;
  readonly "termsOfService": MessageCall<"Terms of Service">;
  readonly "privacyPolicy": MessageCall<"Privacy Policy">;
  readonly "home": MessageCall<"Home">;
  readonly "allRightsReserved": MessageCall<"All rights reserved.">;
}

export interface LandingmetaMessages extends MessageObject<MessageCatalog["Landing"]["meta"]> {
  readonly "title": MessageCall<"xsaas">;
  readonly "description": MessageCall<"xsaas brings your team, account, and subscriptions together on Cloudflare Workers.">;
}

export interface LandingHeroMessages extends MessageObject<MessageCatalog["Landing"]["Hero"]> {
  readonly "titleLine1": MessageCall<"Ship your SaaS">;
  readonly "titleLine2": MessageCall<"to the">;
  readonly "titleEdge": MessageCall<"edge">;
  readonly "description": MessageCall<"A complete, production-ready starter for building SaaS apps on Cloudflare Workers. Auth, database, billing, email, and admin tooling are already wired up — clone it and deploy globally in minutes.">;
  readonly "starOnGithub": MessageCall<"Star on GitHub">;
  readonly "tryLiveDemo": MessageCall<"Try the live demo">;
}

export interface LandingStackMessages extends MessageObject<MessageCatalog["Landing"]["Stack"]> {
  readonly "heading": MessageCall<"// the whole stack, already assembled">;
  readonly "cloudflarePlatform": MessageCall<"Cloudflare platform">;
  readonly "appFramework": MessageCall<"App framework">;
}

export interface LandingFeaturesauthMessages extends MessageObject<MessageCatalog["Landing"]["Features"]["auth"]> {
  readonly "name": MessageCall<"Authentication, solved">;
  readonly "description": MessageCall<"Email and password sign-in, sign-up, password reset, and sessions with Better Auth, plus passkeys, Google and GitHub OAuth, and optional OpenID Connect.">;
}

export interface LandingFeaturesdataMessages extends MessageObject<MessageCatalog["Landing"]["Features"]["data"]> {
  readonly "name": MessageCall<"Database & email">;
  readonly "description": MessageCall<"Drizzle ORM over Cloudflare D1, KV-backed sessions, and transactional email sent straight from the Worker.">;
}

export interface LandingFeaturesedgeMessages extends MessageObject<MessageCatalog["Landing"]["Features"]["edge"]> {
  readonly "name": MessageCall<"Deployed to the edge">;
  readonly "description": MessageCall<"Ship to Cloudflare Workers and serve from 330+ cities with zero cold starts. One command pushes to production.">;
}

export interface LandingFeaturesruntimeMessages extends MessageObject<MessageCatalog["Landing"]["Features"]["runtime"]> {
  readonly "name": MessageCall<"Modern runtime">;
  readonly "description": MessageCall<"Next.js App Router and React Server Components running on Vinext and Vite for an instant dev loop.">;
}

export interface LandingFeaturesbillingMessages extends MessageObject<MessageCatalog["Landing"]["Features"]["billing"]> {
  readonly "name": MessageCall<"Billing built in">;
  readonly "description": MessageCall<"Per-team Stripe subscriptions with an embedded Payment Element are wired up, so you can charge customers without starting from scratch.">;
}

export interface LandingFeaturesuiMessages extends MessageObject<MessageCatalog["Landing"]["Features"]["ui"]> {
  readonly "name": MessageCall<"A real design system">;
  readonly "description": MessageCall<"Tailwind CSS with Shadcn and Base UI components, dark mode, and responsive layouts ready to extend.">;
}

export interface LandingFeaturesteamsMessages extends MessageObject<MessageCatalog["Landing"]["Features"]["teams"]> {
  readonly "name": MessageCall<"Teams & admin">;
  readonly "description": MessageCall<"Multi-tenant teams, role-based access, and an admin panel for managing users and content out of the box.">;
}

export interface LandingFeaturesdxMessages extends MessageObject<MessageCatalog["Landing"]["Features"]["dx"]> {
  readonly "name": MessageCall<"Developer experience">;
  readonly "description": MessageCall<"TypeScript end to end, Oxlint, a CMS for blog and docs, and GitHub Actions deployment you don't have to write.">;
}

export interface LandingFeaturesMessages extends MessageObject<MessageCatalog["Landing"]["Features"]> {
  readonly "eyebrow": MessageCall<"// what's in the box">;
  readonly "heading": MessageCall<"Skip the boilerplate. Build the product.">;
  readonly "description": MessageCall<"Every undifferentiated part of a SaaS is already here and tested. Open the repo and start writing the code that only your product needs.">;
  readonly "auth": LandingFeaturesauthMessages;
  readonly "data": LandingFeaturesdataMessages;
  readonly "edge": LandingFeaturesedgeMessages;
  readonly "runtime": LandingFeaturesruntimeMessages;
  readonly "billing": LandingFeaturesbillingMessages;
  readonly "ui": LandingFeaturesuiMessages;
  readonly "teams": LandingFeaturesteamsMessages;
  readonly "dx": LandingFeaturesdxMessages;
}

export interface LandingFaqisFreeMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["isFree"]> {
  readonly "question": MessageCall<"Is this template really free?">;
  readonly "answer": MessageCall<"Yes, this template is completely free and <link>open source</link>! You can use it for both personal and commercial projects without any licensing fees. You can fork, copy, modify, and distribute it as you see fit without any restrictions and attribution.">;
}

export interface LandingFaqfeaturesIncludedMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["featuresIncluded"]> {
  readonly "question": MessageCall<"What features are included?">;
  readonly "intro": MessageCall<"The template includes a comprehensive set of features:">;
  readonly "item1": MessageCall<"Authentication with email/password and forgot password flow">;
  readonly "item2": MessageCall<"Database integration with Drizzle ORM and Cloudflare D1">;
  readonly "item3": MessageCall<"Email service powered by Cloudflare Email Service">;
  readonly "item4": MessageCall<"Modern UI components from Shadcn UI and Tailwind CSS">;
  readonly "item5": MessageCall<"Form validations and error handling">;
  readonly "item6": MessageCall<"Dark mode support">;
  readonly "item7": MessageCall<"Responsive design">;
  readonly "item8": MessageCall<"TypeScript throughout the codebase">;
  readonly "item9": MessageCall<"Automated deployments with GitHub Actions">;
  readonly "item10": MessageCall<"Captcha integration with Turnstile">;
  readonly "item11": MessageCall<"SEO optimization with Next.js">;
  readonly "item12": MessageCall<"And countless other features...">;
}

export interface LandingFaqtechStackMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["techStack"]> {
  readonly "question": MessageCall<"What's the tech stack?">;
  readonly "intro": MessageCall<"The template uses modern and reliable technologies:">;
  readonly "item1": MessageCall<"Next.js App Router with React Server Components through Vinext and Vite">;
  readonly "item2": MessageCall<"TypeScript for type safety">;
  readonly "item3": MessageCall<"Tailwind CSS and Shadcn UI for styling">;
  readonly "item4": MessageCall<"DrizzleORM with Cloudflare D1 for database">;
  readonly "item5": MessageCall<"Better Auth for email/password, passkeys, Google and GitHub OAuth, and optional OpenID Connect">;
  readonly "item6": MessageCall<"Cloudflare Workers for serverless deployment">;
  readonly "item7": MessageCall<"Cloudflare KV for session storage">;
  readonly "item8": MessageCall<"Cloudflare Email Service for transactional email">;
}

export interface LandingFaqdeployMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["deploy"]> {
  readonly "question": MessageCall<"How do I deploy my application?">;
  readonly "intro": MessageCall<"Deployment is automated with GitHub Actions. You'll need to:">;
  readonly "item1": MessageCall<"Create Cloudflare D1 and KV namespaces">;
  readonly "item2": MessageCall<"Onboard your sending domain in Cloudflare Email Service">;
  readonly "item3": MessageCall<"Enable Cloudflare Images for image optimization">;
  readonly "item4": MessageCall<"Configure Turnstile for captcha">;
  readonly "item5": MessageCall<"Add your Cloudflare API token to GitHub secrets">;
  readonly "item6": MessageCall<"Push to the main branch">;
  readonly "outro": MessageCall<"The deployment process is fully documented in the <link>GitHub repository</link>.">;
}

export interface LandingFaqgettingStartedMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["gettingStarted"]> {
  readonly "question": MessageCall<"What do I need to get started?">;
  readonly "paragraph1": MessageCall<"You'll need a Cloudflare account (free tier is fine), Node.js installed locally, and basic knowledge of React and TypeScript. The template includes detailed documentation to guide you through the setup.">;
  readonly "paragraph2": MessageCall<"You can also check out the <link>documentation</link> for more information.">;
}

export interface LandingFaqroadmapMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["roadmap"]> {
  readonly "question": MessageCall<"What are the upcoming features?">;
  readonly "intro": MessageCall<"We have an exciting roadmap ahead! Planned features include:">;
  readonly "item1": MessageCall<"Multi-language support (i18n)">;
  readonly "item2": MessageCall<"Billing and payment processing">;
  readonly "item3": MessageCall<"Admin dashboard">;
  readonly "item4": MessageCall<"Email verification on sign up">;
  readonly "item5": MessageCall<"Notifications system">;
  readonly "item6": MessageCall<"Webhooks support">;
  readonly "item7": MessageCall<"Team collaboration features">;
  readonly "item8": MessageCall<"Real-time updates">;
  readonly "item9": MessageCall<"Analytics dashboard">;
}

export interface LandingFaqemailTemplatesMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["emailTemplates"]> {
  readonly "question": MessageCall<"How are email templates handled?">;
  readonly "answer": MessageCall<"Transactional email templates are rendered by the app and sent through Cloudflare Email Service from the Worker.">;
}

export interface LandingFaqcustomizeMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["customize"]> {
  readonly "question": MessageCall<"How do I customize the template?">;
  readonly "intro": MessageCall<"Before deploying to production, you should:">;
  readonly "item1": MessageCall<"Update project details in <code>src/constants.ts</code>">;
  readonly "item2": MessageCall<"Modify the footer in <code>src/app/[locale]/_components/site-navigation/footer.tsx</code>">;
  readonly "item3": MessageCall<"Optionally update the color palette in <code>src/design-system/themes/default.theme.css</code>">;
}

export interface LandingFaqcontributeMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]["contribute"]> {
  readonly "question": MessageCall<"How can I contribute?">;
  readonly "answer": MessageCall<"Contributions are welcome! Feel free to open issues, submit pull requests, or help improve the documentation on <link>GitHub</link>. The project follows standard open source contribution guidelines.">;
}

export interface LandingFaqMessages extends MessageObject<MessageCatalog["Landing"]["Faq"]> {
  readonly "eyebrow": MessageCall<"// faq">;
  readonly "heading": MessageCall<"Questions, answered">;
  readonly "description": MessageCall<"Still curious? The README covers everything else, and issues are always open.">;
  readonly "isFree": LandingFaqisFreeMessages;
  readonly "featuresIncluded": LandingFaqfeaturesIncludedMessages;
  readonly "techStack": LandingFaqtechStackMessages;
  readonly "deploy": LandingFaqdeployMessages;
  readonly "gettingStarted": LandingFaqgettingStartedMessages;
  readonly "roadmap": LandingFaqroadmapMessages;
  readonly "emailTemplates": LandingFaqemailTemplatesMessages;
  readonly "customize": LandingFaqcustomizeMessages;
  readonly "contribute": LandingFaqcontributeMessages;
}

export interface LandingMessages extends MessageObject<MessageCatalog["Landing"]> {
  readonly "meta": LandingmetaMessages;
  readonly "Hero": LandingHeroMessages;
  readonly "Stack": LandingStackMessages;
  readonly "Features": LandingFeaturesMessages;
  readonly "Faq": LandingFaqMessages;
}

export interface LegalPrivacymetaMessages extends MessageObject<MessageCatalog["Legal"]["Privacy"]["meta"]> {
  readonly "title": MessageCall<"Privacy Policy">;
  readonly "description": MessageCall<"Learn how we collect, use, and protect your data">;
}

export interface LegalPrivacyinformationWeCollectMessages extends MessageObject<MessageCatalog["Legal"]["Privacy"]["informationWeCollect"]> {
  readonly "heading": MessageCall<"1. Information We Collect">;
  readonly "body": MessageCall<"We collect information you provide directly to us, including but not limited to your name, email address, and any other information you choose to provide.">;
}

export interface LegalPrivacyhowWeUseInformationMessages extends MessageObject<MessageCatalog["Legal"]["Privacy"]["howWeUseInformation"]> {
  readonly "heading": MessageCall<"2. How We Use Your Information">;
  readonly "intro": MessageCall<"We use the information we collect to:">;
  readonly "item1": MessageCall<"Provide, maintain, and improve our services">;
  readonly "item2": MessageCall<"Send you technical notices and support messages">;
  readonly "item3": MessageCall<"Respond to your comments and questions">;
  readonly "item4": MessageCall<"Protect against fraud and abuse">;
}

export interface LegalPrivacydataSecurityMessages extends MessageObject<MessageCatalog["Legal"]["Privacy"]["dataSecurity"]> {
  readonly "heading": MessageCall<"3. Data Security">;
  readonly "body": MessageCall<"We take reasonable measures to help protect information about you from loss, theft, misuse and unauthorized access, disclosure, alteration, and destruction.">;
}

export interface LegalPrivacycontactUsMessages extends MessageObject<MessageCatalog["Legal"]["Privacy"]["contactUs"]> {
  readonly "heading": MessageCall<"4. Contact Us">;
  readonly "body": MessageCall<"If you have any questions about this Privacy Policy, please contact us at:">;
  readonly "email": MessageCall<"Email: {email}">;
}

export interface LegalPrivacyMessages extends MessageObject<MessageCatalog["Legal"]["Privacy"]> {
  readonly "meta": LegalPrivacymetaMessages;
  readonly "title": MessageCall<"Privacy Policy">;
  readonly "lastUpdated": MessageCall<"Last updated: {date}">;
  readonly "informationWeCollect": LegalPrivacyinformationWeCollectMessages;
  readonly "howWeUseInformation": LegalPrivacyhowWeUseInformationMessages;
  readonly "dataSecurity": LegalPrivacydataSecurityMessages;
  readonly "contactUs": LegalPrivacycontactUsMessages;
  readonly "returnToHome": MessageCall<"Return to Home">;
}

export interface LegalTermsmetaMessages extends MessageObject<MessageCatalog["Legal"]["Terms"]["meta"]> {
  readonly "title": MessageCall<"Terms of Service">;
  readonly "description": MessageCall<"Read our terms of service and usage agreement">;
}

export interface LegalTermsacceptanceOfTermsMessages extends MessageObject<MessageCatalog["Legal"]["Terms"]["acceptanceOfTerms"]> {
  readonly "heading": MessageCall<"1. Acceptance of Terms">;
  readonly "body": MessageCall<"By accessing and using this website, you accept and agree to be bound by the terms and provision of this agreement.">;
}

export interface LegalTermsuseLicenseMessages extends MessageObject<MessageCatalog["Legal"]["Terms"]["useLicense"]> {
  readonly "heading": MessageCall<"2. Use License">;
  readonly "body": MessageCall<"Permission is granted to temporarily download one copy of the materials (information or software) on our website for personal, non-commercial transitory viewing only.">;
}

export interface LegalTermsdisclaimerMessages extends MessageObject<MessageCatalog["Legal"]["Terms"]["disclaimer"]> {
  readonly "heading": MessageCall<"3. Disclaimer">;
  readonly "body": MessageCall<"The materials on our website are provided on an 'as is' basis. We make no warranties, expressed or implied, and hereby disclaim and negate all other warranties including, without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.">;
}

export interface LegalTermssubscriptionsMessages extends MessageObject<MessageCatalog["Legal"]["Terms"]["subscriptions"]> {
  readonly "heading": MessageCall<"4. Subscriptions and Payments">;
  readonly "body1": MessageCall<"Paid plans are billed as recurring subscriptions per team. All payments are processed securely through Stripe, our payment processing partner, and renew automatically each billing period until canceled.">;
  readonly "body2": MessageCall<"You can change or cancel your plan at any time from your team's billing settings. When you cancel, your team retains access until the end of the current billing period and is then moved to the Free plan. Prices and plan availability may change with prior notice.">;
  readonly "body3": MessageCall<"Optional trial periods, where offered, are subject to the terms communicated at sign-up. Applicable taxes may be added at checkout depending on your location.">;
}

export interface LegalTermslimitationsMessages extends MessageObject<MessageCatalog["Legal"]["Terms"]["limitations"]> {
  readonly "heading": MessageCall<"5. Limitations">;
  readonly "body": MessageCall<"In no event shall we or our suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on our website.">;
}

export interface LegalTermsMessages extends MessageObject<MessageCatalog["Legal"]["Terms"]> {
  readonly "meta": LegalTermsmetaMessages;
  readonly "title": MessageCall<"Terms of Service">;
  readonly "lastUpdated": MessageCall<"Last updated: {date}">;
  readonly "acceptanceOfTerms": LegalTermsacceptanceOfTermsMessages;
  readonly "useLicense": LegalTermsuseLicenseMessages;
  readonly "disclaimer": LegalTermsdisclaimerMessages;
  readonly "subscriptions": LegalTermssubscriptionsMessages;
  readonly "limitations": LegalTermslimitationsMessages;
  readonly "returnToHome": MessageCall<"Return to Home">;
}

export interface LegalMessages extends MessageObject<MessageCatalog["Legal"]> {
  readonly "Privacy": LegalPrivacyMessages;
  readonly "Terms": LegalTermsMessages;
}

export interface OgImageMessages extends MessageObject<MessageCatalog["OgImage"]> {
  readonly "blog": MessageCall<"Blog">;
  readonly "docs": MessageCall<"Documentation">;
  readonly "apiReference": MessageCall<"API Reference">;
  readonly "legal": MessageCall<"Legal">;
  readonly "account": MessageCall<"Account">;
  readonly "tags": MessageCall<"Topics">;
  readonly "authors": MessageCall<"Authors">;
}

export interface PublicSiteAboutmetaMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["meta"]> {
  readonly "title": MessageCall<"About">;
  readonly "description": MessageCall<"A source-backed SaaS foundation on Cloudflare Workers, with accounts, workspaces, billing and an API you can adapt.">;
}

export interface PublicSiteAboutfeaturesruntimeMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["features"]["runtime"]> {
  readonly "title": MessageCall<"Built for Cloudflare Workers">;
  readonly "description": MessageCall<"Next.js App Router patterns run through Vinext and Vite, with D1, KV and object storage for application data.">;
}

export interface PublicSiteAboutfeaturesidentityMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["features"]["identity"]> {
  readonly "title": MessageCall<"Accounts and sessions">;
  readonly "description": MessageCall<"Better Auth handles email and password access, passkeys and sessions, with Google and GitHub OAuth and optional OpenID Connect available when configured.">;
}

export interface PublicSiteAboutfeaturesworkspacesMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["features"]["workspaces"]> {
  readonly "title": MessageCall<"Teams with boundaries">;
  readonly "description": MessageCall<"Team workspaces, invitations, roles and permissions keep shared work separate from individual account settings.">;
}

export interface PublicSiteAboutfeaturesbillingMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["features"]["billing"]> {
  readonly "title": MessageCall<"Billing with shared rules">;
  readonly "description": MessageCall<"The billing catalog connects plans, entitlements and usage with Stripe-backed purchasing when payment integrations are configured.">;
}

export interface PublicSiteAboutfeaturesapiMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["features"]["api"]> {
  readonly "title": MessageCall<"Access for developers and agents">;
  readonly "description": MessageCall<"A versioned REST API, OpenAPI reference, scoped credentials and MCP expose application services beyond the browser.">;
}

export interface PublicSiteAboutfeaturescontentMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["features"]["content"]> {
  readonly "title": MessageCall<"A localized public site">;
  readonly "description": MessageCall<"English, Spanish and Chinese pages share the design system, with documentation and publishing capabilities for public content.">;
}

export interface PublicSiteAboutfeaturesMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["features"]> {
  readonly "runtime": PublicSiteAboutfeaturesruntimeMessages;
  readonly "identity": PublicSiteAboutfeaturesidentityMessages;
  readonly "workspaces": PublicSiteAboutfeaturesworkspacesMessages;
  readonly "billing": PublicSiteAboutfeaturesbillingMessages;
  readonly "api": PublicSiteAboutfeaturesapiMessages;
  readonly "content": PublicSiteAboutfeaturescontentMessages;
}

export interface PublicSiteAboutstepsdefineMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["steps"]["define"]> {
  readonly "title": MessageCall<"Define the product and brand">;
  readonly "description": MessageCall<"Choose the audience and core workflow. Replace the name, visual identity, public copy and policy details with your own.">;
}

export interface PublicSiteAboutstepsconfigureMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["steps"]["configure"]> {
  readonly "title": MessageCall<"Connect only what you need">;
  readonly "description": MessageCall<"Configure your Cloudflare resources and the login, email or payment providers your product uses. Review which capabilities are enabled.">;
}

export interface PublicSiteAboutstepsoperateMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["steps"]["operate"]> {
  readonly "title": MessageCall<"Review, deploy and maintain">;
  readonly "description": MessageCall<"Review permissions and data handling, verify your user journeys, and establish real contact channels, monitoring and maintenance practices.">;
}

export interface PublicSiteAboutstepsMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["steps"]> {
  readonly "define": PublicSiteAboutstepsdefineMessages;
  readonly "configure": PublicSiteAboutstepsconfigureMessages;
  readonly "operate": PublicSiteAboutstepsoperateMessages;
}

export interface PublicSiteAboutresourcessecurityMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["resources"]["security"]> {
  readonly "title": MessageCall<"Security and reporting">;
  readonly "description": MessageCall<"Review implemented safeguards and the steps for reporting a vulnerability.">;
}

export interface PublicSiteAboutresourcescontactMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["resources"]["contact"]> {
  readonly "title": MessageCall<"Questions or feedback?">;
  readonly "description": MessageCall<"Find the contact path and what to include in a useful report.">;
}

export interface PublicSiteAboutresourcesMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]["resources"]> {
  readonly "security": PublicSiteAboutresourcessecurityMessages;
  readonly "contact": PublicSiteAboutresourcescontactMessages;
}

export interface PublicSiteAboutMessages extends MessageObject<MessageCatalog["PublicSite"]["About"]> {
  readonly "meta": PublicSiteAboutmetaMessages;
  readonly "eyebrow": MessageCall<"About {siteName}">;
  readonly "title": MessageCall<"A foundation for your next SaaS product.">;
  readonly "description": MessageCall<"Start with working accounts, team workspaces, billing and developer access. Adapt the template to your product, your brand and the way you operate.">;
  readonly "sourceAction": MessageCall<"Explore the source">;
  readonly "docsAction": MessageCall<"Read the documentation">;
  readonly "foundationTitle": MessageCall<"The groundwork is already connected.">;
  readonly "foundationDescription": MessageCall<"These capabilities share application services, so the website and developer tools use the same rules. Available integrations depend on each deployment’s configuration.">;
  readonly "features": PublicSiteAboutfeaturesMessages;
  readonly "adaptTitle": MessageCall<"Make the template your own.">;
  readonly "adaptDescription": MessageCall<"This is a starting point for a product you own and operate. A fork’s service promises, policies and support come from its operator.">;
  readonly "steps": PublicSiteAboutstepsMessages;
  readonly "resourcesTitle": MessageCall<"Take a closer look.">;
  readonly "resources": PublicSiteAboutresourcesMessages;
}

export interface PublicSiteChangelogmetaMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]["meta"]> {
  readonly "title": MessageCall<"Changelog">;
  readonly "description": MessageCall<"Explore the template's existing capabilities and follow published blog posts through RSS.">;
}

export interface PublicSiteChangelogbaselineidentityMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]["baseline"]["identity"]> {
  readonly "title": MessageCall<"Accounts and authentication">;
  readonly "description": MessageCall<"Better Auth provides email and password flows, passkeys and sessions, with Google and GitHub OAuth and optional OpenID Connect available when configured. API keys and OAuth support delegated access.">;
  readonly "link": MessageCall<"Read the authentication guide">;
}

export interface PublicSiteChangelogbaselineworkspacesMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]["baseline"]["workspaces"]> {
  readonly "title": MessageCall<"Workspaces and billing">;
  readonly "description": MessageCall<"Personal and shared workspaces connect permissions with billing. A common catalog describes products and entitlements, with checkout controlled by the site's configuration.">;
  readonly "link": MessageCall<"Explore pricing and capabilities">;
}

export interface PublicSiteChangelogbaselinedevelopersMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]["baseline"]["developers"]> {
  readonly "title": MessageCall<"A public API and MCP">;
  readonly "description": MessageCall<"REST operations, their reference documentation and MCP tools share operation declarations and authorization scopes. Use the guides to connect a client with the permissions it needs.">;
  readonly "link": MessageCall<"Read the MCP guide">;
}

export interface PublicSiteChangelogbaselinecontentMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]["baseline"]["content"]> {
  readonly "title": MessageCall<"Content and administration">;
  readonly "description": MessageCall<"Blog and documentation pages use a shared public content provider with CMS and repository MDX sources. Localized pages and administration tools support ongoing maintenance.">;
  readonly "link": MessageCall<"Browse the documentation">;
}

export interface PublicSiteChangelogbaselineMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]["baseline"]> {
  readonly "badge": MessageCall<"Included in the template">;
  readonly "title": MessageCall<"The foundation for a working SaaS">;
  readonly "description": MessageCall<"Authentication, workspaces, billing, content and developer access share one application. Start with these capabilities and publish your own release notes as your product evolves.">;
  readonly "identity": PublicSiteChangelogbaselineidentityMessages;
  readonly "workspaces": PublicSiteChangelogbaselineworkspacesMessages;
  readonly "developers": PublicSiteChangelogbaselinedevelopersMessages;
  readonly "content": PublicSiteChangelogbaselinecontentMessages;
}

export interface PublicSiteChangelogsubscribeMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]["subscribe"]> {
  readonly "title": MessageCall<"Follow the public blog">;
  readonly "description": MessageCall<"The RSS feed contains up to {limit, number} of the latest published blog posts in this page's language. It is separate from the template baseline above.">;
  readonly "feedLink": MessageCall<"Open RSS feed">;
  readonly "instructions": MessageCall<"Copy the feed URL into your RSS reader. No email address or account is required.">;
  readonly "blogLink": MessageCall<"Read the blog">;
  readonly "disabledTitle": MessageCall<"Blog subscription unavailable">;
  readonly "disabledDescription": MessageCall<"The blog collection is disabled for this deployment, so its RSS feed is unavailable. You can still explore the template's capabilities in the documentation.">;
}

export interface PublicSiteChangelogfeedMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]["feed"]> {
  readonly "title": MessageCall<"Public blog">;
  readonly "description": MessageCall<"The latest published articles from the public blog.">;
}

export interface PublicSiteChangelogMessages extends MessageObject<MessageCatalog["PublicSite"]["Changelog"]> {
  readonly "meta": PublicSiteChangelogmetaMessages;
  readonly "eyebrow": MessageCall<"Product updates">;
  readonly "title": MessageCall<"A clear starting point. Room to build.">;
  readonly "description": MessageCall<"See what the template already provides, then follow the public blog for articles and updates published by this site's maintainers.">;
  readonly "docsLink": MessageCall<"Explore the docs">;
  readonly "timelineTitle": MessageCall<"The template baseline">;
  readonly "timelineDescription": MessageCall<"This is a record of capabilities included in the codebase, not a history of dated product releases. Feature availability depends on the configuration of each deployment.">;
  readonly "baseline": PublicSiteChangelogbaselineMessages;
  readonly "subscribe": PublicSiteChangelogsubscribeMessages;
  readonly "feed": PublicSiteChangelogfeedMessages;
}

export interface PublicSiteContactmetaMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["meta"]> {
  readonly "title": MessageCall<"Contact">;
  readonly "description": MessageCall<"Send feedback, ask a question or find security reporting and troubleshooting guidance.">;
}

export interface PublicSiteContacttopicsfeedbackMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["topics"]["feedback"]> {
  readonly "title": MessageCall<"Ideas and product feedback">;
  readonly "description": MessageCall<"Explain the task you were trying to complete and how the experience could work better for you.">;
}

export interface PublicSiteContacttopicshelpMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["topics"]["help"]> {
  readonly "title": MessageCall<"Questions and problems">;
  readonly "description": MessageCall<"Include the page, the visible error and the steps that led to it, with sensitive details removed.">;
}

export interface PublicSiteContacttopicssecurityMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["topics"]["security"]> {
  readonly "title": MessageCall<"Security concerns">;
  readonly "description": MessageCall<"Use the security reporting guidance for suspected vulnerabilities. Keep exploit details out of public issues.">;
}

export interface PublicSiteContacttopicsMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["topics"]> {
  readonly "feedback": PublicSiteContacttopicsfeedbackMessages;
  readonly "help": PublicSiteContacttopicshelpMessages;
  readonly "security": PublicSiteContacttopicssecurityMessages;
}

export interface PublicSiteContactstepscontextMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["steps"]["context"]> {
  readonly "title": MessageCall<"Describe the goal">;
  readonly "description": MessageCall<"Tell us what you wanted to do, which page you used and what you expected to happen.">;
}

export interface PublicSiteContactstepsreproduceMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["steps"]["reproduce"]> {
  readonly "title": MessageCall<"Share what happened">;
  readonly "description": MessageCall<"For a problem, add the steps, approximate time and exact visible error. Redact personal data and credentials.">;
}

export interface PublicSiteContactstepsreplyMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["steps"]["reply"]> {
  readonly "title": MessageCall<"Leave a way to reply">;
  readonly "description": MessageCall<"The form accepts an optional contact email. Without one, the operator may not be able to ask follow-up questions or reply.">;
}

export interface PublicSiteContactstepsMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["steps"]> {
  readonly "context": PublicSiteContactstepscontextMessages;
  readonly "reproduce": PublicSiteContactstepsreproduceMessages;
  readonly "reply": PublicSiteContactstepsreplyMessages;
}

export interface PublicSiteContactresourcesdocsMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["resources"]["docs"]> {
  readonly "title": MessageCall<"Documentation">;
  readonly "description": MessageCall<"Read the available guides and developer reference.">;
}

export interface PublicSiteContactresourcessecurityMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["resources"]["security"]> {
  readonly "title": MessageCall<"Report a vulnerability">;
  readonly "description": MessageCall<"Prepare a private security report with the right context.">;
}

export interface PublicSiteContactresourcesstatusMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["resources"]["status"]> {
  readonly "title": MessageCall<"Status and troubleshooting">;
  readonly "description": MessageCall<"Understand the monitoring information available and how to investigate an issue.">;
}

export interface PublicSiteContactresourcesprivacyMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["resources"]["privacy"]> {
  readonly "title": MessageCall<"Privacy information">;
  readonly "description": MessageCall<"Review the published privacy policy before sending personal information.">;
}

export interface PublicSiteContactresourcesMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]["resources"]> {
  readonly "docs": PublicSiteContactresourcesdocsMessages;
  readonly "security": PublicSiteContactresourcessecurityMessages;
  readonly "status": PublicSiteContactresourcesstatusMessages;
  readonly "privacy": PublicSiteContactresourcesprivacyMessages;
}

export interface PublicSiteContactMessages extends MessageObject<MessageCatalog["PublicSite"]["Contact"]> {
  readonly "meta": PublicSiteContactmetaMessages;
  readonly "eyebrow": MessageCall<"Contact">;
  readonly "title": MessageCall<"Start with a useful conversation.">;
  readonly "description": MessageCall<"Share a question, a problem or an idea through the existing feedback form. You can submit without creating an account.">;
  readonly "feedbackAction": MessageCall<"Open the feedback form">;
  readonly "emailAction": MessageCall<"Send an email">;
  readonly "optionsTitle": MessageCall<"Choose the right starting point.">;
  readonly "optionsDescription": MessageCall<"A clear description helps the operator understand your request. The links below also cover questions you may be able to resolve yourself.">;
  readonly "topics": PublicSiteContacttopicsMessages;
  readonly "emailTitle": MessageCall<"Public contact email">;
  readonly "fallbackTitle": MessageCall<"The feedback form is the contact channel.">;
  readonly "fallbackDescription": MessageCall<"No public contact email is listed for this deployment. Use the form and include an email address if you would like a reply. No response time is guaranteed.">;
  readonly "reportTitle": MessageCall<"Help make your message actionable.">;
  readonly "reportDescription": MessageCall<"A short, specific report is often enough. Never include passwords, session cookies, API keys or payment details.">;
  readonly "steps": PublicSiteContactstepsMessages;
  readonly "resourcesTitle": MessageCall<"You may find the answer here.">;
  readonly "resources": PublicSiteContactresourcesMessages;
}

export interface PublicSiteIntegrationsmetaMessages extends MessageObject<MessageCatalog["PublicSite"]["Integrations"]["meta"]> {
  readonly "title": MessageCall<"Integrations">;
  readonly "description": MessageCall<"Connect agent clients through MCP, use the public REST API, or install a versioned workspace skill.">;
}

export interface PublicSiteIntegrationsMessages extends MessageObject<MessageCatalog["PublicSite"]["Integrations"]> {
  readonly "meta": PublicSiteIntegrationsmetaMessages;
  readonly "eyebrow": MessageCall<"Build and automate">;
  readonly "title": MessageCall<"Connect the tools you already use">;
  readonly "description": MessageCall<"Use the public MCP server for an agent, the REST API for your application, and a workspace skill for a repeatable workflow. All use the same live permissions.">;
  readonly "mcpTitle": MessageCall<"Agent clients">;
  readonly "mcpDescription": MessageCall<"Connect a Streamable HTTP client through OAuth, or use a scoped API key in a client that supports authorization headers.">;
  readonly "mcpEndpoint": MessageCall<"MCP server">;
  readonly "mcpLink": MessageCall<"MCP connection guide">;
  readonly "restTitle": MessageCall<"REST API">;
  readonly "restDescription": MessageCall<"Call the documented JSON operations from your application. Use the published OpenAPI document for request schemas and required scopes.">;
  readonly "restEndpoint": MessageCall<"Public API base">;
  readonly "restLink": MessageCall<"API reference">;
  readonly "skillsTitle": MessageCall<"Product skills">;
  readonly "skillsDescription": MessageCall<"Install a versioned workspace playbook. It guides an agent through real operations and leaves access with your configured credential.">;
  readonly "skillDownload": MessageCall<"Workspace skill download">;
  readonly "skillsLink": MessageCall<"Explore agent skills">;
  readonly "copyEndpoint": MessageCall<"Copy connection or download URL">;
  readonly "stepsTitle": MessageCall<"From connection to your first request">;
  readonly "grantTitle": MessageCall<"Choose the access">;
  readonly "grantBody": MessageCall<"Use OAuth consent, or create a scoped key in Settings → API & MCP. Start with teams:read. Choose a workspace-scoped key when the agent should operate on only one workspace.">;
  readonly "connectTitle": MessageCall<"Register the connection">;
  readonly "connectBody": MessageCall<"Choose your client below. For OAuth, register the server and complete browser consent. For an API key, replace the placeholder only in the client’s private configuration.">;
  readonly "inspectTitle": MessageCall<"Check and read">;
  readonly "inspectBody": MessageCall<"Ask the agent to call getCredential, then listTeams. The first reports effective access; the second returns only workspaces the credential can reach. Select a returned id before further calls.">;
  readonly "permissionNote": MessageCall<"Scopes narrow the user’s existing access. Live membership and role checks still apply, and installing a skill does not grant permissions.">;
  readonly "authLink": MessageCall<"Read the authentication guide">;
  readonly "clientsTitle": MessageCall<"Set up your agent client">;
  readonly "clientsBody": MessageCall<"Choose OAuth or an API key to see the setup instructions your client supports. The examples contain a placeholder, never a working credential. Keep API keys out of chat and shared files.">;
  readonly "contractTitle": MessageCall<"One public contract">;
  readonly "contractBody": MessageCall<"The API reference and MCP tools come from the same OpenAPI operations. Discover the connected server’s current tools and schemas before calling; deployments can curate their tool names.">;
  readonly "openApiLink": MessageCall<"Open the OpenAPI JSON">;
}

export interface PublicSiteNavigationMessages extends MessageObject<MessageCatalog["PublicSite"]["Navigation"]> {
  readonly "product": MessageCall<"Product">;
  readonly "pricing": MessageCall<"Pricing">;
  readonly "integrations": MessageCall<"Integrations">;
  readonly "skills": MessageCall<"Agent skills">;
  readonly "changelog": MessageCall<"Changelog">;
  readonly "api": MessageCall<"API reference">;
  readonly "swagger": MessageCall<"Swagger UI">;
  readonly "about": MessageCall<"About">;
  readonly "contact": MessageCall<"Contact">;
  readonly "status": MessageCall<"Service status">;
  readonly "security": MessageCall<"Security">;
  readonly "description": MessageCall<"A connected foundation for accounts, teams, billing and agent workflows. Explore the product, understand the boundaries and build your next service.">;
}

export interface PublicSitePricingmetaMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]["meta"]> {
  readonly "title": MessageCall<"Pricing">;
  readonly "description": MessageCall<"Compare current plans, billing periods and workspace benefits. Review available purchases or contact us about an offer.">;
}

export interface PublicSitePricingcategoriesMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]["categories"]> {
  readonly "free": MessageCall<"Free plan">;
  readonly "subscription": MessageCall<"Subscription">;
  readonly "addon": MessageCall<"Add-on">;
  readonly "one_time": MessageCall<"One-time purchase">;
}

export interface PublicSitePricingfaqbillingMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]["faq"]["billing"]> {
  readonly "question": MessageCall<"How do I purchase a plan?">;
  readonly "answer": MessageCall<"When online purchase is available, continue to billing and sign in. Review the workspace, offer and payment terms before confirming. If a purchase is unavailable, use the contact link to ask about availability.">;
}

export interface PublicSitePricingfaqworkspaceMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]["faq"]["workspace"]> {
  readonly "question": MessageCall<"Does a plan cover every workspace?">;
  readonly "answer": MessageCall<"Billing belongs to a workspace. Your personal workspace and any shared workspaces have separate subscriptions and benefits. The billing page opens your selected workspace; confirm it before making a purchase.">;
}

export interface PublicSitePricingfaqaddonsMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]["faq"]["addons"]> {
  readonly "question": MessageCall<"How do add-ons and one-time purchases differ?">;
  readonly "answer": MessageCall<"Add-ons provide extra benefits alongside a base plan. Their recurring charges and quantity are shown separately. One-time purchases have no recurring subscription charge; their benefits may have expiry rules. Only currently offered products appear on this page.">;
}

export interface PublicSitePricingfaqtrialMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]["faq"]["trial"]> {
  readonly "question": MessageCall<"Is a free trial guaranteed?">;
  readonly "answer": MessageCall<"No. A displayed trial length belongs to that offer. Trial availability is confirmed in the signed-in billing flow and depends on account eligibility. Review the terms there before starting.">;
}

export interface PublicSitePricingfaqaccessMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]["faq"]["access"]> {
  readonly "question": MessageCall<"When do paid benefits become available?">;
  readonly "answer": MessageCall<"Paid access follows the payment and subscription state recorded by the billing service. Returning from payment alone does not activate benefits. Review the status in workspace billing and contact us if access needs attention.">;
}

export interface PublicSitePricingfaqMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]["faq"]> {
  readonly "billing": PublicSitePricingfaqbillingMessages;
  readonly "workspace": PublicSitePricingfaqworkspaceMessages;
  readonly "addons": PublicSitePricingfaqaddonsMessages;
  readonly "trial": PublicSitePricingfaqtrialMessages;
  readonly "access": PublicSitePricingfaqaccessMessages;
}

export interface PublicSitePricingMessages extends MessageObject<MessageCatalog["PublicSite"]["Pricing"]> {
  readonly "meta": PublicSitePricingmetaMessages;
  readonly "eyebrow": MessageCall<"Plans & pricing">;
  readonly "title": MessageCall<"Choose the capacity you need.">;
  readonly "description": MessageCall<"Compare the current offers, see what each includes, and continue to your workspace to review billing.">;
  readonly "signIn": MessageCall<"Sign in to billing">;
  readonly "contactAction": MessageCall<"Contact us">;
  readonly "plans": MessageCall<"Subscription plans">;
  readonly "categories": PublicSitePricingcategoriesMessages;
  readonly "included": MessageCall<"Included">;
  readonly "capacity": MessageCall<"{amount, number} included">;
  readonly "additional": MessageCall<"+{amount, number} per unit">;
  readonly "quota": MessageCall<"{amount, number} per {interval, select, day {day} month {month} year {year} other {period}}">;
  readonly "credits": MessageCall<"{amount, number} credits {interval, select, once {once} month {per month} year {per year} other {per grant}}">;
  readonly "creditExpiry": MessageCall<"{expiry, select, never {These credits do not expire.} grant_period_end {Unused credits expire at the end of their grant period.} after_days {Unused credits expire after {days, plural, one {# day} other {# days}}.} other {Check the grant terms before purchase.}}">;
  readonly "addonsEyebrow": MessageCall<"Room to grow">;
  readonly "addonsTitle": MessageCall<"Add capacity when you need it.">;
  readonly "addonsDescription": MessageCall<"Add-ons increase specific benefits. They are listed separately from base plans; review eligibility and quantity in workspace billing.">;
  readonly "offerDescription": MessageCall<"Review the included benefits and billing terms below.">;
  readonly "freePeriod": MessageCall<"no subscription charge">;
  readonly "once": MessageCall<"one-time">;
  readonly "pricePeriod": MessageCall<"/ {interval, select, month {month} year {year} other {period}}">;
  readonly "perUnit": MessageCall<"Price for one add-on unit.">;
  readonly "billedYearly": MessageCall<"The displayed amount is billed annually, in one payment.">;
  readonly "quantityLimit": MessageCall<"Up to {maximum, number} units per purchase.">;
  readonly "reviewBilling": MessageCall<"Review billing options">;
  readonly "startFree": MessageCall<"Create a free account">;
  readonly "freeNote": MessageCall<"Start with the included baseline benefits.">;
  readonly "checkoutNote": MessageCall<"Sign in and review the workspace and terms before paying.">;
  readonly "unavailableNote": MessageCall<"Online purchase is unavailable for this offer. Contact us to ask about availability.">;
  readonly "comparisonTitle": MessageCall<"Compare the included benefits.">;
  readonly "comparisonDescription": MessageCall<"The same plan benefits are shown here side by side. Add-ons and one-time purchases are listed separately.">;
  readonly "benefit": MessageCall<"Benefit">;
  readonly "notIncluded": MessageCall<"Not included">;
  readonly "scopeNote": MessageCall<"These are the benefits of one product unit. Your workspace may also have active add-ons or separately granted benefits. Capacity limits describe entitlements; available application features depend on this deployment.">;
  readonly "oneTimeTitle": MessageCall<"One-time purchases">;
  readonly "oneTimeDescription": MessageCall<"These purchases do not create a recurring subscription. Check each offer for credit expiry and included benefits.">;
  readonly "billingDisabledTitle": MessageCall<"Online billing is not available here.">;
  readonly "billingDisabledDescription": MessageCall<"You can compare the published offers, but this site is not accepting online purchases.">;
  readonly "checkoutPausedTitle": MessageCall<"New purchases are currently paused.">;
  readonly "checkoutPausedDescription": MessageCall<"You can still compare offers. Existing customers can sign in to review billing and manage their subscription.">;
  readonly "emptyTitle": MessageCall<"No public offers are listed.">;
  readonly "emptyDescription": MessageCall<"Contact us to ask about available plans and purchasing options.">;
  readonly "faqEyebrow": MessageCall<"Before you choose">;
  readonly "faqTitle": MessageCall<"Billing, explained.">;
  readonly "faqDescription": MessageCall<"A few details to help you choose the right offer and understand the next step.">;
  readonly "faq": PublicSitePricingfaqMessages;
  readonly "trial": MessageCall<"{days, plural, one {#-day trial for eligible accounts} other {#-day trial for eligible accounts}}">;
  readonly "additionalQuota": MessageCall<"+{amount, number} per {interval, select, day {day} month {month} year {year} other {period}} per unit">;
}

export interface PublicSiteSecuritymetaMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["meta"]> {
  readonly "title": MessageCall<"Security">;
  readonly "description": MessageCall<"Review implemented account, session and API safeguards and learn how to report a suspected vulnerability.">;
}

export interface PublicSiteSecuritycontrolspasswordsMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["controls"]["passwords"]> {
  readonly "title": MessageCall<"Password hashing">;
  readonly "description": MessageCall<"Passwords are stored as salted PBKDF2-SHA-256 hashes with 100,000 iterations.">;
}

export interface PublicSiteSecuritycontrolspasskeysMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["controls"]["passkeys"]> {
  readonly "title": MessageCall<"Passkey authentication">;
  readonly "description": MessageCall<"WebAuthn provides passkey registration and sign-in, offering an alternative to a password for supported devices.">;
}

export interface PublicSiteSecuritycontrolssessionsMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["controls"]["sessions"]> {
  readonly "title": MessageCall<"Managed sessions">;
  readonly "description": MessageCall<"The authentication cookie is HttpOnly and SameSite=Lax, with Secure on HTTPS. Account settings provide session visibility and revocation.">;
}

export interface PublicSiteSecuritycontrolsauthorizationMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["controls"]["authorization"]> {
  readonly "title": MessageCall<"Server-side permissions">;
  readonly "description": MessageCall<"Team membership and permissions gate workspace operations. Administrative functions have separate authorization checks.">;
}

export interface PublicSiteSecuritycontrolscredentialsMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["controls"]["credentials"]> {
  readonly "title": MessageCall<"Scoped developer credentials">;
  readonly "description": MessageCall<"API keys are hashed and their secrets are shown once. Scopes, revocation and OAuth consent constrain developer and agent access.">;
}

export interface PublicSiteSecuritycontrolsvalidationMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["controls"]["validation"]> {
  readonly "title": MessageCall<"Validation and abuse controls">;
  readonly "description": MessageCall<"Bounded request schemas and rate limits protect application entry points. Turnstile adds bot checks when configured and enabled.">;
}

export interface PublicSiteSecuritycontrolsMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["controls"]> {
  readonly "passwords": PublicSiteSecuritycontrolspasswordsMessages;
  readonly "passkeys": PublicSiteSecuritycontrolspasskeysMessages;
  readonly "sessions": PublicSiteSecuritycontrolssessionsMessages;
  readonly "authorization": PublicSiteSecuritycontrolsauthorizationMessages;
  readonly "credentials": PublicSiteSecuritycontrolscredentialsMessages;
  readonly "validation": PublicSiteSecuritycontrolsvalidationMessages;
}

export interface PublicSiteSecuritystepsprepareMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["steps"]["prepare"]> {
  readonly "title": MessageCall<"Prepare a minimal report">;
  readonly "description": MessageCall<"Include the affected page or endpoint, reproduction steps, expected and actual behavior, and likely impact. Remove secrets and unrelated personal data.">;
}

export interface PublicSiteSecuritystepssendMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["steps"]["send"]> {
  readonly "title": MessageCall<"Use the reporting channel">;
  readonly "description": MessageCall<"Use the report button above. If it opens the feedback form, identify the message as a security report and include a contact email for follow-up.">;
}

export interface PublicSiteSecuritystepscoordinateMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["steps"]["coordinate"]> {
  readonly "title": MessageCall<"Coordinate before publishing">;
  readonly "description": MessageCall<"Keep exploit details private while the operator reviews the report. There is no published response-time or bounty commitment on this page.">;
}

export interface PublicSiteSecuritystepsMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["steps"]> {
  readonly "prepare": PublicSiteSecuritystepsprepareMessages;
  readonly "send": PublicSiteSecuritystepssendMessages;
  readonly "coordinate": PublicSiteSecuritystepscoordinateMessages;
}

export interface PublicSiteSecurityresourcessourceMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["resources"]["source"]> {
  readonly "title": MessageCall<"Inspect the source">;
  readonly "description": MessageCall<"Review the implementation and the configuration that controls optional integrations.">;
}

export interface PublicSiteSecurityresourcesauthMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["resources"]["auth"]> {
  readonly "title": MessageCall<"API authentication">;
  readonly "description": MessageCall<"Understand credentials, scopes, expiry and revocation.">;
}

export interface PublicSiteSecurityresourcesmcpMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["resources"]["mcp"]> {
  readonly "title": MessageCall<"Agent access">;
  readonly "description": MessageCall<"Connect an MCP client with the permissions your workflow needs.">;
}

export interface PublicSiteSecurityresourcesprivacyMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["resources"]["privacy"]> {
  readonly "title": MessageCall<"Privacy policy">;
  readonly "description": MessageCall<"Review the operator’s published information about handling personal data.">;
}

export interface PublicSiteSecurityresourcesMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]["resources"]> {
  readonly "source": PublicSiteSecurityresourcessourceMessages;
  readonly "auth": PublicSiteSecurityresourcesauthMessages;
  readonly "mcp": PublicSiteSecurityresourcesmcpMessages;
  readonly "privacy": PublicSiteSecurityresourcesprivacyMessages;
}

export interface PublicSiteSecurityMessages extends MessageObject<MessageCatalog["PublicSite"]["Security"]> {
  readonly "meta": PublicSiteSecuritymetaMessages;
  readonly "eyebrow": MessageCall<"Security">;
  readonly "title": MessageCall<"Understand the safeguards. Know how to report.">;
  readonly "description": MessageCall<"Security starts with controls you can inspect in the source. This page explains the template’s implemented protections and how to send a suspected vulnerability to the operator.">;
  readonly "reportAction": MessageCall<"Report a security issue">;
  readonly "authAction": MessageCall<"Read the authentication guide">;
  readonly "controlsTitle": MessageCall<"Protections in the application.">;
  readonly "controlsDescription": MessageCall<"These describe implemented mechanisms, not a certification or a guarantee about every deployment. Optional providers and protections depend on configuration.">;
  readonly "controls": PublicSiteSecuritycontrolsMessages;
  readonly "reportTitle": MessageCall<"Report a suspected vulnerability privately.">;
  readonly "reportDescription": MessageCall<"Use accounts and data you control to demonstrate an issue. Stop if testing would expose another person’s information or disrupt the service.">;
  readonly "steps": PublicSiteSecuritystepsMessages;
  readonly "channelTitle": MessageCall<"Security reporting email">;
  readonly "fallbackTitle": MessageCall<"Use the feedback form for an initial report.">;
  readonly "fallbackDescription": MessageCall<"No dedicated security email is configured. The feedback form sends your message to the operator rather than publishing it. It is not an encrypted disclosure channel; begin with a minimal summary and contact details.">;
  readonly "scopeTitle": MessageCall<"What these statements cover.">;
  readonly "scopeDescription": MessageCall<"The source describes the template’s mechanisms. A derived product’s configuration, hosting practices, data retention and security obligations remain the operator’s responsibility. This page makes no audit, certification, uptime or compliance claim.">;
  readonly "resources": PublicSiteSecurityresourcesMessages;
}

export interface PublicSiteSkillsmetaMessages extends MessageObject<MessageCatalog["PublicSite"]["Skills"]["meta"]> {
  readonly "title": MessageCall<"Agent skills">;
  readonly "description": MessageCall<"Inspect and download a versioned workspace operations skill with real API permissions and installation instructions.">;
}

export interface PublicSiteSkillsMessages extends MessageObject<MessageCatalog["PublicSite"]["Skills"]> {
  readonly "meta": PublicSiteSkillsmetaMessages;
  readonly "eyebrow": MessageCall<"For agents">;
  readonly "title": MessageCall<"Give your agent a workspace playbook">;
  readonly "description": MessageCall<"Download focused instructions for the public API and MCP server. Each skill explains what it can do, which permissions it needs, and how to handle a request safely.">;
  readonly "integrationsLink": MessageCall<"Connect an agent">;
  readonly "formatNote": MessageCall<"These are public product skills in the Agent Skills directory format: a named folder containing SKILL.md. The download URL is a distribution link, not a universal HTTP skill discovery standard.">;
  readonly "version": MessageCall<"Version {version}">;
  readonly "formatLabel": MessageCall<"SKILL.md">;
  readonly "workspaceTitle": MessageCall<"Workspace operations">;
  readonly "workspaceDescription": MessageCall<"Inspect the current credential, find a workspace, read its details and members, and rename its display name when the user authorizes that change.">;
  readonly "permissionsTitle": MessageCall<"Read permissions">;
  readonly "readPermissions": MessageCall<"Workspace details need teams:read. Reading members also needs members:read; skip that call when it is not needed.">;
  readonly "optionalPermissionTitle": MessageCall<"Optional rename permission">;
  readonly "writePermission": MessageCall<"Renaming needs teams:write and the live edit_team_settings permission. It preserves the workspace slug and existing links. An exact rename already authorized by the user does not need another confirmation.">;
  readonly "accessNote": MessageCall<"A skill grants no access. OAuth consent or an API key must provide the scopes, and workspace membership and role checks still apply. A workspace-scoped key stays within that workspace.">;
  readonly "download": MessageCall<"Download SKILL.md">;
  readonly "authLink": MessageCall<"Authentication and scopes">;
  readonly "installTitle": MessageCall<"Install and use">;
  readonly "installConnect": MessageCall<"Connect your agent to MCP or configure a public API credential using the connection guide.">;
  readonly "connectionGuide": MessageCall<"Open the guide">;
  readonly "installSave": MessageCall<"Save the file into a folder named workspace-operations, keeping the filename SKILL.md. The command below creates that folder under .agents/skills in your current project.">;
  readonly "installReview": MessageCall<"Read the file before enabling it. Start with read access and add write access only when you need a rename.">;
  readonly "installActivate": MessageCall<"Follow your client’s skill activation instructions, then ask it to use {skill} to list your workspaces or inspect a selected one.">;
  readonly "commandLabel": MessageCall<"Save the local skill folder">;
  readonly "copyCommand": MessageCall<"Copy skill installation command">;
  readonly "directoryNote": MessageCall<"Skill directories differ by client. If your client uses another directory, move this folder to its documented location. Clients without local skill support can read the file as instructions, but do not install skills by receiving its URL.">;
  readonly "urlLabel": MessageCall<"Public download URL · pinned version">;
  readonly "copyUrl": MessageCall<"Copy public skill download URL">;
  readonly "previewTitle": MessageCall<"Read the full skill before downloading">;
  readonly "previewNote": MessageCall<"The machine instruction document is in English. This preview and the download contain the same version and instructions.">;
}

export interface PublicSiteStatusmetaMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["meta"]> {
  readonly "title": MessageCall<"Status and troubleshooting">;
  readonly "description": MessageCall<"Understand available status information, the limits of the Worker liveness probe and practical troubleshooting steps.">;
}

export interface PublicSiteStatusstepsretryMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["steps"]["retry"]> {
  readonly "title": MessageCall<"Check the current result">;
  readonly "description": MessageCall<"For a page that did not load, check your connection and reload once. After an uncertain payment or submission, check its recorded result before trying again.">;
}

export interface PublicSiteStatusstepsaccessMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["steps"]["access"]> {
  readonly "title": MessageCall<"Check access and credentials">;
  readonly "description": MessageCall<"For access errors, confirm you are signed into the intended account and workspace. For API calls, check credential expiry and required scopes in the authentication guide.">;
}

export interface PublicSiteStatusstepsreportMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["steps"]["report"]> {
  readonly "title": MessageCall<"Send a specific report">;
  readonly "description": MessageCall<"Include the time and time zone, affected page, visible error and reproduction steps. Add a request identifier if one is shown, and remove credentials and personal data.">;
}

export interface PublicSiteStatusstepsMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["steps"]> {
  readonly "retry": PublicSiteStatusstepsretryMessages;
  readonly "access": PublicSiteStatusstepsaccessMessages;
  readonly "report": PublicSiteStatusstepsreportMessages;
}

export interface PublicSiteStatusresourcesauthMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["resources"]["auth"]> {
  readonly "title": MessageCall<"Authentication guide">;
  readonly "description": MessageCall<"Check how credentials, permissions and revocation affect access.">;
}

export interface PublicSiteStatusresourcesapiMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["resources"]["api"]> {
  readonly "title": MessageCall<"API reference">;
  readonly "description": MessageCall<"Compare the request you sent with the documented operation.">;
}

export interface PublicSiteStatusresourcescontactMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["resources"]["contact"]> {
  readonly "title": MessageCall<"Contact and feedback">;
  readonly "description": MessageCall<"Find the existing form and guidance for a useful support request.">;
}

export interface PublicSiteStatusresourcessecurityMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["resources"]["security"]> {
  readonly "title": MessageCall<"Security reporting">;
  readonly "description": MessageCall<"Use the reporting steps if the problem may be a vulnerability.">;
}

export interface PublicSiteStatusresourcesMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]["resources"]> {
  readonly "auth": PublicSiteStatusresourcesauthMessages;
  readonly "api": PublicSiteStatusresourcesapiMessages;
  readonly "contact": PublicSiteStatusresourcescontactMessages;
  readonly "security": PublicSiteStatusresourcessecurityMessages;
}

export interface PublicSiteStatusMessages extends MessageObject<MessageCatalog["PublicSite"]["Status"]> {
  readonly "meta": PublicSiteStatusmetaMessages;
  readonly "eyebrow": MessageCall<"Service information">;
  readonly "title": MessageCall<"A clear view of what is known.">;
  readonly "description": MessageCall<"Find the status information available for this deployment and the next steps when something does not work. A responding page alone does not establish service health.">;
  readonly "externalAction": MessageCall<"Open the status service">;
  readonly "reportAction": MessageCall<"Report a problem">;
  readonly "externalTitle": MessageCall<"Status updates are published separately.">;
  readonly "externalDescription": MessageCall<"Use the linked status service for its published monitoring and incident information. This page does not fetch or independently verify that information.">;
  readonly "unmonitoredTitle": MessageCall<"Live service status is not available here.">;
  readonly "unmonitoredDescription": MessageCall<"No external status service is configured. This page cannot confirm availability, dependency health or uptime, and it does not maintain an incident history.">;
  readonly "probeTitle": MessageCall<"What the Worker probe tells you.">;
  readonly "probeDescription": MessageCall<"The application exposes a small liveness endpoint. You can open its raw response as one clue when investigating a connection problem.">;
  readonly "probeScopeTitle": MessageCall<"A response from the Worker, with a limited scope">;
  readonly "probeScopeDescription": MessageCall<"A successful response means the Worker can answer that request. It does not check the database, KV, storage, sign-in, email, payments or external providers. It is not an end-to-end health check.">;
  readonly "probeAction": MessageCall<"Open the liveness response">;
  readonly "helpTitle": MessageCall<"When something goes wrong.">;
  readonly "helpDescription": MessageCall<"Use the information already visible in the app. Avoid repeating actions that may create a payment or another durable change.">;
  readonly "steps": PublicSiteStatusstepsMessages;
  readonly "resourcesTitle": MessageCall<"Continue investigating.">;
  readonly "resources": PublicSiteStatusresourcesMessages;
}

export interface PublicSiteSwaggermetaMessages extends MessageObject<MessageCatalog["PublicSite"]["Swagger"]["meta"]> {
  readonly "title": MessageCall<"API playground">;
  readonly "description": MessageCall<"Explore the public API in Swagger UI and explicitly try GET and HEAD requests using the same OpenAPI document as the API reference.">;
}

export interface PublicSiteSwaggerframeMessages extends MessageObject<MessageCatalog["PublicSite"]["Swagger"]["frame"]> {
  readonly "open": MessageCall<"Open Swagger">;
  readonly "close": MessageCall<"Close browser and clear credentials">;
  readonly "idle": MessageCall<"The interactive browser has not been loaded.">;
  readonly "loading": MessageCall<"Loading the browser and public API document…">;
  readonly "ready": MessageCall<"Ready. Requests run only when you select Execute.">;
  readonly "failed": MessageCall<"The interactive browser could not load">;
  readonly "failureBody": MessageCall<"A browser asset or the API document may be unavailable. Retry, read the API reference, or download the OpenAPI JSON using the links above.">;
  readonly "retry": MessageCall<"Retry loading Swagger">;
  readonly "title": MessageCall<"Swagger UI public API browser">;
}

export interface PublicSiteSwaggerMessages extends MessageObject<MessageCatalog["PublicSite"]["Swagger"]> {
  readonly "meta": PublicSiteSwaggermetaMessages;
  readonly "title": MessageCall<"Explore the API, then try a request">;
  readonly "description": MessageCall<"Browse endpoints, parameters and response schemas in Swagger UI. This playground uses the same public OpenAPI document as the API reference.">;
  readonly "reference": MessageCall<"Read the API reference">;
  readonly "download": MessageCall<"Download OpenAPI JSON">;
  readonly "requestTitle": MessageCall<"Before you send a request">;
  readonly "requestBody": MessageCall<"Only GET and HEAD operations can be tried here. Open an operation, select Try it out, review its parameters, then select Execute. Requests go to this site and use the API's normal permissions and rate limits.">;
  readonly "credentialsBody": MessageCall<"For protected endpoints, enter a scoped API key or an existing access token in the bearer field under Authorize. Nothing is prefilled or saved. Cookies are not sent; closing the browser panel clears its credentials.">;
  readonly "authentication": MessageCall<"Read the authentication guide">;
  readonly "browserTitle": MessageCall<"Public API browser">;
  readonly "browserBody": MessageCall<"Open Swagger when you are ready. Its interface and API descriptions use upstream English; this page's guidance follows your language.">;
  readonly "fallback": MessageCall<"The API reference and OpenAPI download remain available if the interactive browser cannot load.">;
  readonly "frame": PublicSiteSwaggerframeMessages;
}

export interface PublicSiteMessages extends MessageObject<MessageCatalog["PublicSite"]> {
  readonly "About": PublicSiteAboutMessages;
  readonly "Changelog": PublicSiteChangelogMessages;
  readonly "Contact": PublicSiteContactMessages;
  readonly "Integrations": PublicSiteIntegrationsMessages;
  readonly "Navigation": PublicSiteNavigationMessages;
  readonly "Pricing": PublicSitePricingMessages;
  readonly "Security": PublicSiteSecurityMessages;
  readonly "Skills": PublicSiteSkillsMessages;
  readonly "Status": PublicSiteStatusMessages;
  readonly "Swagger": PublicSiteSwaggerMessages;
}

export interface ServermailOutboundMessages extends MessageObject<MessageCatalog["Server"]["mailOutbound"]> {
  readonly "invalid": MessageCall<"Invalid email request">;
  readonly "conflict": MessageCall<"This request key was already used for different content">;
  readonly "retired": MessageCall<"The original request has expired">;
  readonly "unavailable": MessageCall<"Email service is unavailable">;
  readonly "notFound": MessageCall<"Email not found">;
  readonly "expired": MessageCall<"This request has expired">;
}

export interface ServerMessages extends MessageObject<MessageCatalog["Server"]> {
  readonly "mailOutbound": ServermailOutboundMessages;
}

export const blogCommonMessages: MessageModule<BlogCommonMessages, "Blog.Common"> = { namespace: "Blog.Common" };
export const blogListPagemetaMessages: MessageModule<BlogListPagemetaMessages, "Blog.ListPage.meta"> = { namespace: "Blog.ListPage.meta" };
export const blogListPageMessages: MessageModule<BlogListPageMessages, "Blog.ListPage"> = { namespace: "Blog.ListPage" };
export const blogPostMessages: MessageModule<BlogPostMessages, "Blog.Post"> = { namespace: "Blog.Post" };
export const blogAuthorsmetaMessages: MessageModule<BlogAuthorsmetaMessages, "Blog.Authors.meta"> = { namespace: "Blog.Authors.meta" };
export const blogAuthorsMessages: MessageModule<BlogAuthorsMessages, "Blog.Authors"> = { namespace: "Blog.Authors" };
export const blogAuthorDetailmetaMessages: MessageModule<BlogAuthorDetailmetaMessages, "Blog.AuthorDetail.meta"> = { namespace: "Blog.AuthorDetail.meta" };
export const blogAuthorDetailMessages: MessageModule<BlogAuthorDetailMessages, "Blog.AuthorDetail"> = { namespace: "Blog.AuthorDetail" };
export const blogTagsmetaMessages: MessageModule<BlogTagsmetaMessages, "Blog.Tags.meta"> = { namespace: "Blog.Tags.meta" };
export const blogTagsMessages: MessageModule<BlogTagsMessages, "Blog.Tags"> = { namespace: "Blog.Tags" };
export const blogTagDetailmetaMessages: MessageModule<BlogTagDetailmetaMessages, "Blog.TagDetail.meta"> = { namespace: "Blog.TagDetail.meta" };
export const blogTagDetailMessages: MessageModule<BlogTagDetailMessages, "Blog.TagDetail"> = { namespace: "Blog.TagDetail" };
export const blogMessages: MessageModule<BlogMessages, "Blog"> = { namespace: "Blog" };
export const breadcrumbMessages: MessageModule<BreadcrumbMessages, "Breadcrumb"> = { namespace: "Breadcrumb" };
export const clientAdminAnalyticsstatesMessages: MessageModule<ClientAdminAnalyticsstatesMessages, "Client.Admin.Analytics.states"> = { namespace: "Client.Admin.Analytics.states" };
export const clientAdminAnalyticsdeliveryStatesMessages: MessageModule<ClientAdminAnalyticsdeliveryStatesMessages, "Client.Admin.Analytics.deliveryStates"> = { namespace: "Client.Admin.Analytics.deliveryStates" };
export const clientAdminAnalyticsviewsMessages: MessageModule<ClientAdminAnalyticsviewsMessages, "Client.Admin.Analytics.views"> = { namespace: "Client.Admin.Analytics.views" };
export const clientAdminAnalyticscategoriesMessages: MessageModule<ClientAdminAnalyticscategoriesMessages, "Client.Admin.Analytics.categories"> = { namespace: "Client.Admin.Analytics.categories" };
export const clientAdminAnalyticsunitsMessages: MessageModule<ClientAdminAnalyticsunitsMessages, "Client.Admin.Analytics.units"> = { namespace: "Client.Admin.Analytics.units" };
export const clientAdminAnalyticstechniquesMessages: MessageModule<ClientAdminAnalyticstechniquesMessages, "Client.Admin.Analytics.techniques"> = { namespace: "Client.Admin.Analytics.techniques" };
export const clientAdminAnalyticscapabilitiesMessages: MessageModule<ClientAdminAnalyticscapabilitiesMessages, "Client.Admin.Analytics.capabilities"> = { namespace: "Client.Admin.Analytics.capabilities" };
export const clientAdminAnalyticssourcesMessages: MessageModule<ClientAdminAnalyticssourcesMessages, "Client.Admin.Analytics.sources"> = { namespace: "Client.Admin.Analytics.sources" };
export const clientAdminAnalyticsscenariosacquisitionMessages: MessageModule<ClientAdminAnalyticsscenariosacquisitionMessages, "Client.Admin.Analytics.scenarios.acquisition"> = { namespace: "Client.Admin.Analytics.scenarios.acquisition" };
export const clientAdminAnalyticsscenariosauthenticationMessages: MessageModule<ClientAdminAnalyticsscenariosauthenticationMessages, "Client.Admin.Analytics.scenarios.authentication"> = { namespace: "Client.Admin.Analytics.scenarios.authentication" };
export const clientAdminAnalyticsscenarioscollaborationMessages: MessageModule<ClientAdminAnalyticsscenarioscollaborationMessages, "Client.Admin.Analytics.scenarios.collaboration"> = { namespace: "Client.Admin.Analytics.scenarios.collaboration" };
export const clientAdminAnalyticsscenarioscatalog_browsingMessages: MessageModule<ClientAdminAnalyticsscenarioscatalog_browsingMessages, "Client.Admin.Analytics.scenarios.catalog_browsing"> = { namespace: "Client.Admin.Analytics.scenarios.catalog_browsing" };
export const clientAdminAnalyticsscenarioscheckout_funnelMessages: MessageModule<ClientAdminAnalyticsscenarioscheckout_funnelMessages, "Client.Admin.Analytics.scenarios.checkout_funnel"> = { namespace: "Client.Admin.Analytics.scenarios.checkout_funnel" };
export const clientAdminAnalyticsscenariospurchase_trendMessages: MessageModule<ClientAdminAnalyticsscenariospurchase_trendMessages, "Client.Admin.Analytics.scenarios.purchase_trend"> = { namespace: "Client.Admin.Analytics.scenarios.purchase_trend" };
export const clientAdminAnalyticsscenariositem_purchase_mixMessages: MessageModule<ClientAdminAnalyticsscenariositem_purchase_mixMessages, "Client.Admin.Analytics.scenarios.item_purchase_mix"> = { namespace: "Client.Admin.Analytics.scenarios.item_purchase_mix" };
export const clientAdminAnalyticsscenariosrefund_trendMessages: MessageModule<ClientAdminAnalyticsscenariosrefund_trendMessages, "Client.Admin.Analytics.scenarios.refund_trend"> = { namespace: "Client.Admin.Analytics.scenarios.refund_trend" };
export const clientAdminAnalyticsscenariossubscription_lifecycleMessages: MessageModule<ClientAdminAnalyticsscenariossubscription_lifecycleMessages, "Client.Admin.Analytics.scenarios.subscription_lifecycle"> = { namespace: "Client.Admin.Analytics.scenarios.subscription_lifecycle" };
export const clientAdminAnalyticsscenarioscontent_actionsMessages: MessageModule<ClientAdminAnalyticsscenarioscontent_actionsMessages, "Client.Admin.Analytics.scenarios.content_actions"> = { namespace: "Client.Admin.Analytics.scenarios.content_actions" };
export const clientAdminAnalyticsscenariossite_searchMessages: MessageModule<ClientAdminAnalyticsscenariossite_searchMessages, "Client.Admin.Analytics.scenarios.site_search"> = { namespace: "Client.Admin.Analytics.scenarios.site_search" };
export const clientAdminAnalyticsscenariosmachine_operationsMessages: MessageModule<ClientAdminAnalyticsscenariosmachine_operationsMessages, "Client.Admin.Analytics.scenarios.machine_operations"> = { namespace: "Client.Admin.Analytics.scenarios.machine_operations" };
export const clientAdminAnalyticsscenariosMessages: MessageModule<ClientAdminAnalyticsscenariosMessages, "Client.Admin.Analytics.scenarios"> = { namespace: "Client.Admin.Analytics.scenarios" };
export const clientAdminAnalyticseventFactsMessages: MessageModule<ClientAdminAnalyticseventFactsMessages, "Client.Admin.Analytics.eventFacts"> = { namespace: "Client.Admin.Analytics.eventFacts" };
export const clientAdminAnalyticswiringMessages: MessageModule<ClientAdminAnalyticswiringMessages, "Client.Admin.Analytics.wiring"> = { namespace: "Client.Admin.Analytics.wiring" };
export const clientAdminAnalyticscoverageMessages: MessageModule<ClientAdminAnalyticscoverageMessages, "Client.Admin.Analytics.coverage"> = { namespace: "Client.Admin.Analytics.coverage" };
export const clientAdminAnalyticswiringNotesMessages: MessageModule<ClientAdminAnalyticswiringNotesMessages, "Client.Admin.Analytics.wiringNotes"> = { namespace: "Client.Admin.Analytics.wiringNotes" };
export const clientAdminAnalyticsMessages: MessageModule<ClientAdminAnalyticsMessages, "Client.Admin.Analytics"> = { namespace: "Client.Admin.Analytics" };
export const clientAdminBillingAssetsConsoleMessages: MessageModule<ClientAdminBillingAssetsConsoleMessages, "Client.Admin.Billing.AssetsConsole"> = { namespace: "Client.Admin.Billing.AssetsConsole" };
export const clientAdminBillingCatalogConsoleMessages: MessageModule<ClientAdminBillingCatalogConsoleMessages, "Client.Admin.Billing.CatalogConsole"> = { namespace: "Client.Admin.Billing.CatalogConsole" };
export const clientAdminBillingCommerceConsolecheckoutRecoverylinksMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoverylinksMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.links"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.links" };
export const clientAdminBillingCommerceConsolecheckoutRecoveryfactsMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoveryfactsMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.facts"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.facts" };
export const clientAdminBillingCommerceConsolecheckoutRecoveryresolutionsMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoveryresolutionsMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.resolutions"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.resolutions" };
export const clientAdminBillingCommerceConsolecheckoutRecoverycoverageMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoverycoverageMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.coverage"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.coverage" };
export const clientAdminBillingCommerceConsolecheckoutRecoverydiscoveryMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoverydiscoveryMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.discovery"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.discovery" };
export const clientAdminBillingCommerceConsolecheckoutRecoverymodesMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoverymodesMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.modes"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.modes" };
export const clientAdminBillingCommerceConsolecheckoutRecoverysessionStatesMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoverysessionStatesMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.sessionStates"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.sessionStates" };
export const clientAdminBillingCommerceConsolecheckoutRecoverypaymentStatesMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoverypaymentStatesMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.paymentStates"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.paymentStates" };
export const clientAdminBillingCommerceConsolecheckoutRecoveryidentityMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoveryidentityMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.identity"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.identity" };
export const clientAdminBillingCommerceConsolecheckoutRecoveryreasonsMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoveryreasonsMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery.reasons"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery.reasons" };
export const clientAdminBillingCommerceConsolecheckoutRecoveryMessages: MessageModule<ClientAdminBillingCommerceConsolecheckoutRecoveryMessages, "Client.Admin.Billing.CommerceConsole.checkoutRecovery"> = { namespace: "Client.Admin.Billing.CommerceConsole.checkoutRecovery" };
export const clientAdminBillingCommerceConsoleMessages: MessageModule<ClientAdminBillingCommerceConsoleMessages, "Client.Admin.Billing.CommerceConsole"> = { namespace: "Client.Admin.Billing.CommerceConsole" };
export const clientAdminBillingConsoleCommonMessages: MessageModule<ClientAdminBillingConsoleCommonMessages, "Client.Admin.Billing.ConsoleCommon"> = { namespace: "Client.Admin.Billing.ConsoleCommon" };
export const clientAdminBillingWorkbenchConsoleMessages: MessageModule<ClientAdminBillingWorkbenchConsoleMessages, "Client.Admin.Billing.WorkbenchConsole"> = { namespace: "Client.Admin.Billing.WorkbenchConsole" };
export const clientAdminBillingMessages: MessageModule<ClientAdminBillingMessages, "Client.Admin.Billing"> = { namespace: "Client.Admin.Billing" };
export const clientAdminBlockedEmailsMessages: MessageModule<ClientAdminBlockedEmailsMessages, "Client.Admin.BlockedEmails"> = { namespace: "Client.Admin.BlockedEmails" };
export const clientAdminCmsLabelsMessages: MessageModule<ClientAdminCmsLabelsMessages, "Client.Admin.CmsLabels"> = { namespace: "Client.Admin.CmsLabels" };
export const clientAdminCmsToolsMediaMessages: MessageModule<ClientAdminCmsToolsMediaMessages, "Client.Admin.CmsTools.Media"> = { namespace: "Client.Admin.CmsTools.Media" };
export const clientAdminCmsToolsNavigationMessages: MessageModule<ClientAdminCmsToolsNavigationMessages, "Client.Admin.CmsTools.Navigation"> = { namespace: "Client.Admin.CmsTools.Navigation" };
export const clientAdminCmsToolsPanelMessages: MessageModule<ClientAdminCmsToolsPanelMessages, "Client.Admin.CmsTools.Panel"> = { namespace: "Client.Admin.CmsTools.Panel" };
export const clientAdminCmsToolsColorsMessages: MessageModule<ClientAdminCmsToolsColorsMessages, "Client.Admin.CmsTools.Colors"> = { namespace: "Client.Admin.CmsTools.Colors" };
export const clientAdminCmsToolsiconColorHelpMessages: MessageModule<ClientAdminCmsToolsiconColorHelpMessages, "Client.Admin.CmsTools.iconColorHelp"> = { namespace: "Client.Admin.CmsTools.iconColorHelp" };
export const clientAdminCmsToolsIconPickerMessages: MessageModule<ClientAdminCmsToolsIconPickerMessages, "Client.Admin.CmsTools.IconPicker"> = { namespace: "Client.Admin.CmsTools.IconPicker" };
export const clientAdminCmsToolsMessages: MessageModule<ClientAdminCmsToolsMessages, "Client.Admin.CmsTools"> = { namespace: "Client.Admin.CmsTools" };
export const clientAdminCmsMessages: MessageModule<ClientAdminCmsMessages, "Client.Admin.Cms"> = { namespace: "Client.Admin.Cms" };
export const clientAdminConfigfeaturesgoogleLoginMessages: MessageModule<ClientAdminConfigfeaturesgoogleLoginMessages, "Client.Admin.Config.features.googleLogin"> = { namespace: "Client.Admin.Config.features.googleLogin" };
export const clientAdminConfigfeaturesturnstileMessages: MessageModule<ClientAdminConfigfeaturesturnstileMessages, "Client.Admin.Config.features.turnstile"> = { namespace: "Client.Admin.Config.features.turnstile" };
export const clientAdminConfigfeaturesbillingMessages: MessageModule<ClientAdminConfigfeaturesbillingMessages, "Client.Admin.Config.features.billing"> = { namespace: "Client.Admin.Config.features.billing" };
export const clientAdminConfigfeaturesMessages: MessageModule<ClientAdminConfigfeaturesMessages, "Client.Admin.Config.features"> = { namespace: "Client.Admin.Config.features" };
export const clientAdminConfigstatusesMessages: MessageModule<ClientAdminConfigstatusesMessages, "Client.Admin.Config.statuses"> = { namespace: "Client.Admin.Config.statuses" };
export const clientAdminConfigissuesMessages: MessageModule<ClientAdminConfigissuesMessages, "Client.Admin.Config.issues"> = { namespace: "Client.Admin.Config.issues" };
export const clientAdminConfigdestinationsMessages: MessageModule<ClientAdminConfigdestinationsMessages, "Client.Admin.Config.destinations"> = { namespace: "Client.Admin.Config.destinations" };
export const clientAdminConfigactivationMessages: MessageModule<ClientAdminConfigactivationMessages, "Client.Admin.Config.activation"> = { namespace: "Client.Admin.Config.activation" };
export const clientAdminConfigvariablesSETUP_PROJECTMessages: MessageModule<ClientAdminConfigvariablesSETUP_PROJECTMessages, "Client.Admin.Config.variables.SETUP_PROJECT"> = { namespace: "Client.Admin.Config.variables.SETUP_PROJECT" };
export const clientAdminConfigvariablesSETUP_DOMAINMessages: MessageModule<ClientAdminConfigvariablesSETUP_DOMAINMessages, "Client.Admin.Config.variables.SETUP_DOMAIN"> = { namespace: "Client.Admin.Config.variables.SETUP_DOMAIN" };
export const clientAdminConfigvariablesSETUP_REPOMessages: MessageModule<ClientAdminConfigvariablesSETUP_REPOMessages, "Client.Admin.Config.variables.SETUP_REPO"> = { namespace: "Client.Admin.Config.variables.SETUP_REPO" };
export const clientAdminConfigvariablesSETUP_EMAILMessages: MessageModule<ClientAdminConfigvariablesSETUP_EMAILMessages, "Client.Admin.Config.variables.SETUP_EMAIL"> = { namespace: "Client.Admin.Config.variables.SETUP_EMAIL" };
export const clientAdminConfigvariablesSETUP_ADMIN_EMAILMessages: MessageModule<ClientAdminConfigvariablesSETUP_ADMIN_EMAILMessages, "Client.Admin.Config.variables.SETUP_ADMIN_EMAIL"> = { namespace: "Client.Admin.Config.variables.SETUP_ADMIN_EMAIL" };
export const clientAdminConfigvariablesSETUP_ADMIN_PASSWORDMessages: MessageModule<ClientAdminConfigvariablesSETUP_ADMIN_PASSWORDMessages, "Client.Admin.Config.variables.SETUP_ADMIN_PASSWORD"> = { namespace: "Client.Admin.Config.variables.SETUP_ADMIN_PASSWORD" };
export const clientAdminConfigvariablesSETUP_STRIPEMessages: MessageModule<ClientAdminConfigvariablesSETUP_STRIPEMessages, "Client.Admin.Config.variables.SETUP_STRIPE"> = { namespace: "Client.Admin.Config.variables.SETUP_STRIPE" };
export const clientAdminConfigvariablesSETUP_GOOGLE_CLIENTMessages: MessageModule<ClientAdminConfigvariablesSETUP_GOOGLE_CLIENTMessages, "Client.Admin.Config.variables.SETUP_GOOGLE_CLIENT"> = { namespace: "Client.Admin.Config.variables.SETUP_GOOGLE_CLIENT" };
export const clientAdminConfigvariablesCLOUDFLARE_ACCOUNT_IDMessages: MessageModule<ClientAdminConfigvariablesCLOUDFLARE_ACCOUNT_IDMessages, "Client.Admin.Config.variables.CLOUDFLARE_ACCOUNT_ID"> = { namespace: "Client.Admin.Config.variables.CLOUDFLARE_ACCOUNT_ID" };
export const clientAdminConfigvariablesCLOUDFLARE_API_TOKENMessages: MessageModule<ClientAdminConfigvariablesCLOUDFLARE_API_TOKENMessages, "Client.Admin.Config.variables.CLOUDFLARE_API_TOKEN"> = { namespace: "Client.Admin.Config.variables.CLOUDFLARE_API_TOKEN" };
export const clientAdminConfigvariablesCLOUDFLARE_ZONE_IDMessages: MessageModule<ClientAdminConfigvariablesCLOUDFLARE_ZONE_IDMessages, "Client.Admin.Config.variables.CLOUDFLARE_ZONE_ID"> = { namespace: "Client.Admin.Config.variables.CLOUDFLARE_ZONE_ID" };
export const clientAdminConfigvariablesCLOUDFLARE_S3_ACCESS_KEYMessages: MessageModule<ClientAdminConfigvariablesCLOUDFLARE_S3_ACCESS_KEYMessages, "Client.Admin.Config.variables.CLOUDFLARE_S3_ACCESS_KEY"> = { namespace: "Client.Admin.Config.variables.CLOUDFLARE_S3_ACCESS_KEY" };
export const clientAdminConfigvariablesCLOUDFLARE_S3_SECRET_KEYMessages: MessageModule<ClientAdminConfigvariablesCLOUDFLARE_S3_SECRET_KEYMessages, "Client.Admin.Config.variables.CLOUDFLARE_S3_SECRET_KEY"> = { namespace: "Client.Admin.Config.variables.CLOUDFLARE_S3_SECRET_KEY" };
export const clientAdminConfigvariablesCLOUDFLARE_S3_ENDPOINTMessages: MessageModule<ClientAdminConfigvariablesCLOUDFLARE_S3_ENDPOINTMessages, "Client.Admin.Config.variables.CLOUDFLARE_S3_ENDPOINT"> = { namespace: "Client.Admin.Config.variables.CLOUDFLARE_S3_ENDPOINT" };
export const clientAdminConfigvariablesNEXT_PUBLIC_TURNSTILE_SITE_KEYMessages: MessageModule<ClientAdminConfigvariablesNEXT_PUBLIC_TURNSTILE_SITE_KEYMessages, "Client.Admin.Config.variables.NEXT_PUBLIC_TURNSTILE_SITE_KEY"> = { namespace: "Client.Admin.Config.variables.NEXT_PUBLIC_TURNSTILE_SITE_KEY" };
export const clientAdminConfigvariablesTURNSTILE_SECRET_KEYMessages: MessageModule<ClientAdminConfigvariablesTURNSTILE_SECRET_KEYMessages, "Client.Admin.Config.variables.TURNSTILE_SECRET_KEY"> = { namespace: "Client.Admin.Config.variables.TURNSTILE_SECRET_KEY" };
export const clientAdminConfigvariablesNEXT_PUBLIC_SITE_URLMessages: MessageModule<ClientAdminConfigvariablesNEXT_PUBLIC_SITE_URLMessages, "Client.Admin.Config.variables.NEXT_PUBLIC_SITE_URL"> = { namespace: "Client.Admin.Config.variables.NEXT_PUBLIC_SITE_URL" };
export const clientAdminConfigvariablesGITHUB_TOKENMessages: MessageModule<ClientAdminConfigvariablesGITHUB_TOKENMessages, "Client.Admin.Config.variables.GITHUB_TOKEN"> = { namespace: "Client.Admin.Config.variables.GITHUB_TOKEN" };
export const clientAdminConfigvariablesAUTH_SECRETMessages: MessageModule<ClientAdminConfigvariablesAUTH_SECRETMessages, "Client.Admin.Config.variables.AUTH_SECRET"> = { namespace: "Client.Admin.Config.variables.AUTH_SECRET" };
export const clientAdminConfigvariablesGITHUB_CLIENT_IDMessages: MessageModule<ClientAdminConfigvariablesGITHUB_CLIENT_IDMessages, "Client.Admin.Config.variables.GITHUB_CLIENT_ID"> = { namespace: "Client.Admin.Config.variables.GITHUB_CLIENT_ID" };
export const clientAdminConfigvariablesGITHUB_CLIENT_SECRETMessages: MessageModule<ClientAdminConfigvariablesGITHUB_CLIENT_SECRETMessages, "Client.Admin.Config.variables.GITHUB_CLIENT_SECRET"> = { namespace: "Client.Admin.Config.variables.GITHUB_CLIENT_SECRET" };
export const clientAdminConfigvariablesOIDC_ISSUER_URLMessages: MessageModule<ClientAdminConfigvariablesOIDC_ISSUER_URLMessages, "Client.Admin.Config.variables.OIDC_ISSUER_URL"> = { namespace: "Client.Admin.Config.variables.OIDC_ISSUER_URL" };
export const clientAdminConfigvariablesOIDC_CLIENT_IDMessages: MessageModule<ClientAdminConfigvariablesOIDC_CLIENT_IDMessages, "Client.Admin.Config.variables.OIDC_CLIENT_ID"> = { namespace: "Client.Admin.Config.variables.OIDC_CLIENT_ID" };
export const clientAdminConfigvariablesOIDC_CLIENT_SECRETMessages: MessageModule<ClientAdminConfigvariablesOIDC_CLIENT_SECRETMessages, "Client.Admin.Config.variables.OIDC_CLIENT_SECRET"> = { namespace: "Client.Admin.Config.variables.OIDC_CLIENT_SECRET" };
export const clientAdminConfigvariablesOIDC_PROVIDER_IDMessages: MessageModule<ClientAdminConfigvariablesOIDC_PROVIDER_IDMessages, "Client.Admin.Config.variables.OIDC_PROVIDER_ID"> = { namespace: "Client.Admin.Config.variables.OIDC_PROVIDER_ID" };
export const clientAdminConfigvariablesOIDC_PROVIDER_NAMEMessages: MessageModule<ClientAdminConfigvariablesOIDC_PROVIDER_NAMEMessages, "Client.Admin.Config.variables.OIDC_PROVIDER_NAME"> = { namespace: "Client.Admin.Config.variables.OIDC_PROVIDER_NAME" };
export const clientAdminConfigvariablesGOOGLE_CLIENT_IDMessages: MessageModule<ClientAdminConfigvariablesGOOGLE_CLIENT_IDMessages, "Client.Admin.Config.variables.GOOGLE_CLIENT_ID"> = { namespace: "Client.Admin.Config.variables.GOOGLE_CLIENT_ID" };
export const clientAdminConfigvariablesGOOGLE_CLIENT_SECRETMessages: MessageModule<ClientAdminConfigvariablesGOOGLE_CLIENT_SECRETMessages, "Client.Admin.Config.variables.GOOGLE_CLIENT_SECRET"> = { namespace: "Client.Admin.Config.variables.GOOGLE_CLIENT_SECRET" };
export const clientAdminConfigvariablesSTRIPE_SECRET_KEYMessages: MessageModule<ClientAdminConfigvariablesSTRIPE_SECRET_KEYMessages, "Client.Admin.Config.variables.STRIPE_SECRET_KEY"> = { namespace: "Client.Admin.Config.variables.STRIPE_SECRET_KEY" };
export const clientAdminConfigvariablesNEXT_PUBLIC_STRIPE_PUBLISHABLE_KEYMessages: MessageModule<ClientAdminConfigvariablesNEXT_PUBLIC_STRIPE_PUBLISHABLE_KEYMessages, "Client.Admin.Config.variables.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"> = { namespace: "Client.Admin.Config.variables.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY" };
export const clientAdminConfigvariablesSTRIPE_ACCOUNT_IDMessages: MessageModule<ClientAdminConfigvariablesSTRIPE_ACCOUNT_IDMessages, "Client.Admin.Config.variables.STRIPE_ACCOUNT_ID"> = { namespace: "Client.Admin.Config.variables.STRIPE_ACCOUNT_ID" };
export const clientAdminConfigvariablesSTRIPE_MODEMessages: MessageModule<ClientAdminConfigvariablesSTRIPE_MODEMessages, "Client.Admin.Config.variables.STRIPE_MODE"> = { namespace: "Client.Admin.Config.variables.STRIPE_MODE" };
export const clientAdminConfigvariablesSTRIPE_WEBHOOK_SECRETMessages: MessageModule<ClientAdminConfigvariablesSTRIPE_WEBHOOK_SECRETMessages, "Client.Admin.Config.variables.STRIPE_WEBHOOK_SECRET"> = { namespace: "Client.Admin.Config.variables.STRIPE_WEBHOOK_SECRET" };
export const clientAdminConfigvariablesSTRIPE_PORTAL_CONFIG_IDMessages: MessageModule<ClientAdminConfigvariablesSTRIPE_PORTAL_CONFIG_IDMessages, "Client.Admin.Config.variables.STRIPE_PORTAL_CONFIG_ID"> = { namespace: "Client.Admin.Config.variables.STRIPE_PORTAL_CONFIG_ID" };
export const clientAdminConfigvariablesICONIFY_API_ORIGINMessages: MessageModule<ClientAdminConfigvariablesICONIFY_API_ORIGINMessages, "Client.Admin.Config.variables.ICONIFY_API_ORIGIN"> = { namespace: "Client.Admin.Config.variables.ICONIFY_API_ORIGIN" };
export const clientAdminConfigvariablesEMAIL_FROMMessages: MessageModule<ClientAdminConfigvariablesEMAIL_FROMMessages, "Client.Admin.Config.variables.EMAIL_FROM"> = { namespace: "Client.Admin.Config.variables.EMAIL_FROM" };
export const clientAdminConfigvariablesEMAIL_FROM_NAMEMessages: MessageModule<ClientAdminConfigvariablesEMAIL_FROM_NAMEMessages, "Client.Admin.Config.variables.EMAIL_FROM_NAME"> = { namespace: "Client.Admin.Config.variables.EMAIL_FROM_NAME" };
export const clientAdminConfigvariablesEMAIL_REPLY_TOMessages: MessageModule<ClientAdminConfigvariablesEMAIL_REPLY_TOMessages, "Client.Admin.Config.variables.EMAIL_REPLY_TO"> = { namespace: "Client.Admin.Config.variables.EMAIL_REPLY_TO" };
export const clientAdminConfigvariablesINSPECTION_PLUGIN_ENTRYMessages: MessageModule<ClientAdminConfigvariablesINSPECTION_PLUGIN_ENTRYMessages, "Client.Admin.Config.variables.INSPECTION_PLUGIN_ENTRY"> = { namespace: "Client.Admin.Config.variables.INSPECTION_PLUGIN_ENTRY" };
export const clientAdminConfigvariablesINSPECTION_APP_CONFIGMessages: MessageModule<ClientAdminConfigvariablesINSPECTION_APP_CONFIGMessages, "Client.Admin.Config.variables.INSPECTION_APP_CONFIG"> = { namespace: "Client.Admin.Config.variables.INSPECTION_APP_CONFIG" };
export const clientAdminConfigvariablesINSPECTION_WORKBENCH_CONFIGMessages: MessageModule<ClientAdminConfigvariablesINSPECTION_WORKBENCH_CONFIGMessages, "Client.Admin.Config.variables.INSPECTION_WORKBENCH_CONFIG"> = { namespace: "Client.Admin.Config.variables.INSPECTION_WORKBENCH_CONFIG" };
export const clientAdminConfigvariablesAPP_TEST_MODEMessages: MessageModule<ClientAdminConfigvariablesAPP_TEST_MODEMessages, "Client.Admin.Config.variables.APP_TEST_MODE"> = { namespace: "Client.Admin.Config.variables.APP_TEST_MODE" };
export const clientAdminConfigvariablesFEATURE_API_KEYS_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_API_KEYS_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_API_KEYS_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_API_KEYS_ENABLED" };
export const clientAdminConfigvariablesFEATURE_GOOGLE_LOGIN_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_GOOGLE_LOGIN_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_GOOGLE_LOGIN_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_GOOGLE_LOGIN_ENABLED" };
export const clientAdminConfigvariablesFEATURE_TURNSTILE_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_TURNSTILE_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_TURNSTILE_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_TURNSTILE_ENABLED" };
export const clientAdminConfigvariablesFEATURE_CMS_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_CMS_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_CMS_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_CMS_ENABLED" };
export const clientAdminConfigvariablesFEATURE_SEO_INDEXING_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_SEO_INDEXING_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_SEO_INDEXING_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_SEO_INDEXING_ENABLED" };
export const clientAdminConfigvariablesFEATURE_BILLING_CHECKOUT_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_BILLING_CHECKOUT_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_BILLING_CHECKOUT_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_BILLING_CHECKOUT_ENABLED" };
export const clientAdminConfigvariablesFEATURE_PROMOTION_ADMISSIONS_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_PROMOTION_ADMISSIONS_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_PROMOTION_ADMISSIONS_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_PROMOTION_ADMISSIONS_ENABLED" };
export const clientAdminConfigvariablesSTRIPE_PRICEMessages: MessageModule<ClientAdminConfigvariablesSTRIPE_PRICEMessages, "Client.Admin.Config.variables.STRIPE_PRICE"> = { namespace: "Client.Admin.Config.variables.STRIPE_PRICE" };
export const clientAdminConfigvariablesunknownMessages: MessageModule<ClientAdminConfigvariablesunknownMessages, "Client.Admin.Config.variables.unknown"> = { namespace: "Client.Admin.Config.variables.unknown" };
export const clientAdminConfigvariablesCLOUDFLARE_QUEUE_IDSMessages: MessageModule<ClientAdminConfigvariablesCLOUDFLARE_QUEUE_IDSMessages, "Client.Admin.Config.variables.CLOUDFLARE_QUEUE_IDS"> = { namespace: "Client.Admin.Config.variables.CLOUDFLARE_QUEUE_IDS" };
export const clientAdminConfigvariablesGITHUB_REPOSITORYMessages: MessageModule<ClientAdminConfigvariablesGITHUB_REPOSITORYMessages, "Client.Admin.Config.variables.GITHUB_REPOSITORY"> = { namespace: "Client.Admin.Config.variables.GITHUB_REPOSITORY" };
export const clientAdminConfigvariablesGOOGLE_CLOUD_PROJECT_IDMessages: MessageModule<ClientAdminConfigvariablesGOOGLE_CLOUD_PROJECT_IDMessages, "Client.Admin.Config.variables.GOOGLE_CLOUD_PROJECT_ID"> = { namespace: "Client.Admin.Config.variables.GOOGLE_CLOUD_PROJECT_ID" };
export const clientAdminConfigvariablesGOOGLE_ANALYTICS_PROPERTY_IDMessages: MessageModule<ClientAdminConfigvariablesGOOGLE_ANALYTICS_PROPERTY_IDMessages, "Client.Admin.Config.variables.GOOGLE_ANALYTICS_PROPERTY_ID"> = { namespace: "Client.Admin.Config.variables.GOOGLE_ANALYTICS_PROPERTY_ID" };
export const clientAdminConfigvariablesGOOGLE_SEARCH_CONSOLE_PROPERTYMessages: MessageModule<ClientAdminConfigvariablesGOOGLE_SEARCH_CONSOLE_PROPERTYMessages, "Client.Admin.Config.variables.GOOGLE_SEARCH_CONSOLE_PROPERTY"> = { namespace: "Client.Admin.Config.variables.GOOGLE_SEARCH_CONSOLE_PROPERTY" };
export const clientAdminConfigvariablesFEATURE_ANALYTICS_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_ANALYTICS_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_ANALYTICS_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_ANALYTICS_ENABLED" };
export const clientAdminConfigvariablesGOOGLE_ANALYTICS_MEASUREMENT_IDMessages: MessageModule<ClientAdminConfigvariablesGOOGLE_ANALYTICS_MEASUREMENT_IDMessages, "Client.Admin.Config.variables.GOOGLE_ANALYTICS_MEASUREMENT_ID"> = { namespace: "Client.Admin.Config.variables.GOOGLE_ANALYTICS_MEASUREMENT_ID" };
export const clientAdminConfigvariablesGOOGLE_ANALYTICS_API_SECRETMessages: MessageModule<ClientAdminConfigvariablesGOOGLE_ANALYTICS_API_SECRETMessages, "Client.Admin.Config.variables.GOOGLE_ANALYTICS_API_SECRET"> = { namespace: "Client.Admin.Config.variables.GOOGLE_ANALYTICS_API_SECRET" };
export const clientAdminConfigvariablesFEATURE_GITHUB_LOGIN_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_GITHUB_LOGIN_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_GITHUB_LOGIN_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_GITHUB_LOGIN_ENABLED" };
export const clientAdminConfigvariablesFEATURE_OIDC_LOGIN_ENABLEDMessages: MessageModule<ClientAdminConfigvariablesFEATURE_OIDC_LOGIN_ENABLEDMessages, "Client.Admin.Config.variables.FEATURE_OIDC_LOGIN_ENABLED"> = { namespace: "Client.Admin.Config.variables.FEATURE_OIDC_LOGIN_ENABLED" };
export const clientAdminConfigvariablesHTTP_PROXYMessages: MessageModule<ClientAdminConfigvariablesHTTP_PROXYMessages, "Client.Admin.Config.variables.HTTP_PROXY"> = { namespace: "Client.Admin.Config.variables.HTTP_PROXY" };
export const clientAdminConfigvariableshttp_proxyMessages: MessageModule<ClientAdminConfigvariableshttp_proxyMessages, "Client.Admin.Config.variables.http_proxy"> = { namespace: "Client.Admin.Config.variables.http_proxy" };
export const clientAdminConfigvariablesHTTPS_PROXYMessages: MessageModule<ClientAdminConfigvariablesHTTPS_PROXYMessages, "Client.Admin.Config.variables.HTTPS_PROXY"> = { namespace: "Client.Admin.Config.variables.HTTPS_PROXY" };
export const clientAdminConfigvariableshttps_proxyMessages: MessageModule<ClientAdminConfigvariableshttps_proxyMessages, "Client.Admin.Config.variables.https_proxy"> = { namespace: "Client.Admin.Config.variables.https_proxy" };
export const clientAdminConfigvariablesNO_PROXYMessages: MessageModule<ClientAdminConfigvariablesNO_PROXYMessages, "Client.Admin.Config.variables.NO_PROXY"> = { namespace: "Client.Admin.Config.variables.NO_PROXY" };
export const clientAdminConfigvariablesno_proxyMessages: MessageModule<ClientAdminConfigvariablesno_proxyMessages, "Client.Admin.Config.variables.no_proxy"> = { namespace: "Client.Admin.Config.variables.no_proxy" };
export const clientAdminConfigvariablesMessages: MessageModule<ClientAdminConfigvariablesMessages, "Client.Admin.Config.variables"> = { namespace: "Client.Admin.Config.variables" };
export const clientAdminConfigsectionsMessages: MessageModule<ClientAdminConfigsectionsMessages, "Client.Admin.Config.sections"> = { namespace: "Client.Admin.Config.sections" };
export const clientAdminConfigsectionHelpMessages: MessageModule<ClientAdminConfigsectionHelpMessages, "Client.Admin.Config.sectionHelp"> = { namespace: "Client.Admin.Config.sectionHelp" };
export const clientAdminConfigsummaryMessages: MessageModule<ClientAdminConfigsummaryMessages, "Client.Admin.Config.summary"> = { namespace: "Client.Admin.Config.summary" };
export const clientAdminConfigbindingsMessages: MessageModule<ClientAdminConfigbindingsMessages, "Client.Admin.Config.bindings"> = { namespace: "Client.Admin.Config.bindings" };
export const clientAdminConfigswitchesfeaturesapiKeysMessages: MessageModule<ClientAdminConfigswitchesfeaturesapiKeysMessages, "Client.Admin.Config.switches.features.apiKeys"> = { namespace: "Client.Admin.Config.switches.features.apiKeys" };
export const clientAdminConfigswitchesfeaturesgoogleLoginMessages: MessageModule<ClientAdminConfigswitchesfeaturesgoogleLoginMessages, "Client.Admin.Config.switches.features.googleLogin"> = { namespace: "Client.Admin.Config.switches.features.googleLogin" };
export const clientAdminConfigswitchesfeaturesturnstileMessages: MessageModule<ClientAdminConfigswitchesfeaturesturnstileMessages, "Client.Admin.Config.switches.features.turnstile"> = { namespace: "Client.Admin.Config.switches.features.turnstile" };
export const clientAdminConfigswitchesfeaturesbillingCheckoutMessages: MessageModule<ClientAdminConfigswitchesfeaturesbillingCheckoutMessages, "Client.Admin.Config.switches.features.billingCheckout"> = { namespace: "Client.Admin.Config.switches.features.billingCheckout" };
export const clientAdminConfigswitchesfeaturesgithubLoginMessages: MessageModule<ClientAdminConfigswitchesfeaturesgithubLoginMessages, "Client.Admin.Config.switches.features.githubLogin"> = { namespace: "Client.Admin.Config.switches.features.githubLogin" };
export const clientAdminConfigswitchesfeaturesoidcLoginMessages: MessageModule<ClientAdminConfigswitchesfeaturesoidcLoginMessages, "Client.Admin.Config.switches.features.oidcLogin"> = { namespace: "Client.Admin.Config.switches.features.oidcLogin" };
export const clientAdminConfigswitchesfeaturesMessages: MessageModule<ClientAdminConfigswitchesfeaturesMessages, "Client.Admin.Config.switches.features"> = { namespace: "Client.Admin.Config.switches.features" };
export const clientAdminConfigswitchesMessages: MessageModule<ClientAdminConfigswitchesMessages, "Client.Admin.Config.switches"> = { namespace: "Client.Admin.Config.switches" };
export const clientAdminConfiggroupsMessages: MessageModule<ClientAdminConfiggroupsMessages, "Client.Admin.Config.groups"> = { namespace: "Client.Admin.Config.groups" };
export const clientAdminConfigMessages: MessageModule<ClientAdminConfigMessages, "Client.Admin.Config"> = { namespace: "Client.Admin.Config" };
export const clientAdminCustomerApiKeysstatusesMessages: MessageModule<ClientAdminCustomerApiKeysstatusesMessages, "Client.Admin.CustomerApiKeys.statuses"> = { namespace: "Client.Admin.CustomerApiKeys.statuses" };
export const clientAdminCustomerApiKeysfeatureMessages: MessageModule<ClientAdminCustomerApiKeysfeatureMessages, "Client.Admin.CustomerApiKeys.feature"> = { namespace: "Client.Admin.CustomerApiKeys.feature" };
export const clientAdminCustomerApiKeyseventsMessages: MessageModule<ClientAdminCustomerApiKeyseventsMessages, "Client.Admin.CustomerApiKeys.events"> = { namespace: "Client.Admin.CustomerApiKeys.events" };
export const clientAdminCustomerApiKeysactorsMessages: MessageModule<ClientAdminCustomerApiKeysactorsMessages, "Client.Admin.CustomerApiKeys.actors"> = { namespace: "Client.Admin.CustomerApiKeys.actors" };
export const clientAdminCustomerApiKeysMessages: MessageModule<ClientAdminCustomerApiKeysMessages, "Client.Admin.CustomerApiKeys"> = { namespace: "Client.Admin.CustomerApiKeys" };
export const clientAdminDatabaseDictionarytablesaccountTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesaccountTableMessages, "Client.Admin.DatabaseDictionary.tables.accountTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.accountTable" };
export const clientAdminDatabaseDictionarytablesauthSessionTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesauthSessionTableMessages, "Client.Admin.DatabaseDictionary.tables.authSessionTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.authSessionTable" };
export const clientAdminDatabaseDictionarytablesauthVerificationTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesauthVerificationTableMessages, "Client.Admin.DatabaseDictionary.tables.authVerificationTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.authVerificationTable" };
export const clientAdminDatabaseDictionarytablesuserTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesuserTableMessages, "Client.Admin.DatabaseDictionary.tables.userTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.userTable" };
export const clientAdminDatabaseDictionarytablespassKeyCredentialTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespassKeyCredentialTableMessages, "Client.Admin.DatabaseDictionary.tables.passKeyCredentialTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.passKeyCredentialTable" };
export const clientAdminDatabaseDictionarytablesuserBanEventTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesuserBanEventTableMessages, "Client.Admin.DatabaseDictionary.tables.userBanEventTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.userBanEventTable" };
export const clientAdminDatabaseDictionarytablesbannedEmailTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbannedEmailTableMessages, "Client.Admin.DatabaseDictionary.tables.bannedEmailTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.bannedEmailTable" };
export const clientAdminDatabaseDictionarytablesteamTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesteamTableMessages, "Client.Admin.DatabaseDictionary.tables.teamTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.teamTable" };
export const clientAdminDatabaseDictionarytablesteamMembershipTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesteamMembershipTableMessages, "Client.Admin.DatabaseDictionary.tables.teamMembershipTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.teamMembershipTable" };
export const clientAdminDatabaseDictionarytablesteamRoleTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesteamRoleTableMessages, "Client.Admin.DatabaseDictionary.tables.teamRoleTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.teamRoleTable" };
export const clientAdminDatabaseDictionarytablesteamInvitationTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesteamInvitationTableMessages, "Client.Admin.DatabaseDictionary.tables.teamInvitationTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.teamInvitationTable" };
export const clientAdminDatabaseDictionarytablesteamTrialReservationTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesteamTrialReservationTableMessages, "Client.Admin.DatabaseDictionary.tables.teamTrialReservationTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.teamTrialReservationTable" };
export const clientAdminDatabaseDictionarytablesapiKeyTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesapiKeyTableMessages, "Client.Admin.DatabaseDictionary.tables.apiKeyTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.apiKeyTable" };
export const clientAdminDatabaseDictionarytablesapiKeyEventTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesapiKeyEventTableMessages, "Client.Admin.DatabaseDictionary.tables.apiKeyEventTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.apiKeyEventTable" };
export const clientAdminDatabaseDictionarytablesoauthAppTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesoauthAppTableMessages, "Client.Admin.DatabaseDictionary.tables.oauthAppTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.oauthAppTable" };
export const clientAdminDatabaseDictionarytablescmsMediaTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescmsMediaTableMessages, "Client.Admin.DatabaseDictionary.tables.cmsMediaTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.cmsMediaTable" };
export const clientAdminDatabaseDictionarytablescmsEntryTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescmsEntryTableMessages, "Client.Admin.DatabaseDictionary.tables.cmsEntryTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.cmsEntryTable" };
export const clientAdminDatabaseDictionarytablescmsEntryVersionTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescmsEntryVersionTableMessages, "Client.Admin.DatabaseDictionary.tables.cmsEntryVersionTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.cmsEntryVersionTable" };
export const clientAdminDatabaseDictionarytablescmsEntryMediaTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescmsEntryMediaTableMessages, "Client.Admin.DatabaseDictionary.tables.cmsEntryMediaTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.cmsEntryMediaTable" };
export const clientAdminDatabaseDictionarytablescmsTagTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescmsTagTableMessages, "Client.Admin.DatabaseDictionary.tables.cmsTagTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.cmsTagTable" };
export const clientAdminDatabaseDictionarytablescmsEntryTagTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescmsEntryTagTableMessages, "Client.Admin.DatabaseDictionary.tables.cmsEntryTagTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.cmsEntryTagTable" };
export const clientAdminDatabaseDictionarytablescmsNavigationItemTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescmsNavigationItemTableMessages, "Client.Admin.DatabaseDictionary.tables.cmsNavigationItemTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.cmsNavigationItemTable" };
export const clientAdminDatabaseDictionarytablescmsNavigationRedirectTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescmsNavigationRedirectTableMessages, "Client.Admin.DatabaseDictionary.tables.cmsNavigationRedirectTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.cmsNavigationRedirectTable" };
export const clientAdminDatabaseDictionarytablesscheduledJobTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesscheduledJobTableMessages, "Client.Admin.DatabaseDictionary.tables.scheduledJobTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.scheduledJobTable" };
export const clientAdminDatabaseDictionarytablesfeatureOverrideTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesfeatureOverrideTableMessages, "Client.Admin.DatabaseDictionary.tables.featureOverrideTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.featureOverrideTable" };
export const clientAdminDatabaseDictionarytablesfeatureOverrideChangeTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesfeatureOverrideChangeTableMessages, "Client.Admin.DatabaseDictionary.tables.featureOverrideChangeTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.featureOverrideChangeTable" };
export const clientAdminDatabaseDictionarytablesbillingReceiptTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingReceiptTableMessages, "Client.Admin.DatabaseDictionary.tables.billingReceiptTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingReceiptTable" };
export const clientAdminDatabaseDictionarytablesbillingSourceTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingSourceTableMessages, "Client.Admin.DatabaseDictionary.tables.billingSourceTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingSourceTable" };
export const clientAdminDatabaseDictionarytablesbillingGrantTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingGrantTableMessages, "Client.Admin.DatabaseDictionary.tables.billingGrantTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingGrantTable" };
export const clientAdminDatabaseDictionarytablesbillingBalanceTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingBalanceTableMessages, "Client.Admin.DatabaseDictionary.tables.billingBalanceTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingBalanceTable" };
export const clientAdminDatabaseDictionarytablesbillingBucketTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingBucketTableMessages, "Client.Admin.DatabaseDictionary.tables.billingBucketTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingBucketTable" };
export const clientAdminDatabaseDictionarytablesbillingOperationTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingOperationTableMessages, "Client.Admin.DatabaseDictionary.tables.billingOperationTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingOperationTable" };
export const clientAdminDatabaseDictionarytablesbillingAllocationTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingAllocationTableMessages, "Client.Admin.DatabaseDictionary.tables.billingAllocationTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingAllocationTable" };
export const clientAdminDatabaseDictionarytablesbillingEventTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingEventTableMessages, "Client.Admin.DatabaseDictionary.tables.billingEventTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingEventTable" };
export const clientAdminDatabaseDictionarytablesbillingLedgerTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingLedgerTableMessages, "Client.Admin.DatabaseDictionary.tables.billingLedgerTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingLedgerTable" };
export const clientAdminDatabaseDictionarytablesbillingPurchaseTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingPurchaseTableMessages, "Client.Admin.DatabaseDictionary.tables.billingPurchaseTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingPurchaseTable" };
export const clientAdminDatabaseDictionarytablesbillingPaymentFactTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingPaymentFactTableMessages, "Client.Admin.DatabaseDictionary.tables.billingPaymentFactTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingPaymentFactTable" };
export const clientAdminDatabaseDictionarytablesbillingFulfillmentTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingFulfillmentTableMessages, "Client.Admin.DatabaseDictionary.tables.billingFulfillmentTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingFulfillmentTable" };
export const clientAdminDatabaseDictionarytablesbillingFulfillmentAttemptTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingFulfillmentAttemptTableMessages, "Client.Admin.DatabaseDictionary.tables.billingFulfillmentAttemptTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingFulfillmentAttemptTable" };
export const clientAdminDatabaseDictionarytablesbillingCommerceRequestTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingCommerceRequestTableMessages, "Client.Admin.DatabaseDictionary.tables.billingCommerceRequestTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingCommerceRequestTable" };
export const clientAdminDatabaseDictionarytablesemailConversationTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesemailConversationTableMessages, "Client.Admin.DatabaseDictionary.tables.emailConversationTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.emailConversationTable" };
export const clientAdminDatabaseDictionarytablesemailMessageTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesemailMessageTableMessages, "Client.Admin.DatabaseDictionary.tables.emailMessageTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.emailMessageTable" };
export const clientAdminDatabaseDictionarytablesemailRequestTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesemailRequestTableMessages, "Client.Admin.DatabaseDictionary.tables.emailRequestTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.emailRequestTable" };
export const clientAdminDatabaseDictionarytablesemailAttachmentTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesemailAttachmentTableMessages, "Client.Admin.DatabaseDictionary.tables.emailAttachmentTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.emailAttachmentTable" };
export const clientAdminDatabaseDictionarytablesemailAttemptTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesemailAttemptTableMessages, "Client.Admin.DatabaseDictionary.tables.emailAttemptTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.emailAttemptTable" };
export const clientAdminDatabaseDictionarytablesemailDeliveryEventTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesemailDeliveryEventTableMessages, "Client.Admin.DatabaseDictionary.tables.emailDeliveryEventTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.emailDeliveryEventTable" };
export const clientAdminDatabaseDictionarytablesfeedbackSubmissionTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesfeedbackSubmissionTableMessages, "Client.Admin.DatabaseDictionary.tables.feedbackSubmissionTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.feedbackSubmissionTable" };
export const clientAdminDatabaseDictionarytablesfeedbackContactTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesfeedbackContactTableMessages, "Client.Admin.DatabaseDictionary.tables.feedbackContactTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.feedbackContactTable" };
export const clientAdminDatabaseDictionarytablesnotificationTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesnotificationTableMessages, "Client.Admin.DatabaseDictionary.tables.notificationTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.notificationTable" };
export const clientAdminDatabaseDictionarytablesnotificationReceiptTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesnotificationReceiptTableMessages, "Client.Admin.DatabaseDictionary.tables.notificationReceiptTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.notificationReceiptTable" };
export const clientAdminDatabaseDictionarytablesbillingReviewTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesbillingReviewTableMessages, "Client.Admin.DatabaseDictionary.tables.billingReviewTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.billingReviewTable" };
export const clientAdminDatabaseDictionarytablesanalyticsContextTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesanalyticsContextTableMessages, "Client.Admin.DatabaseDictionary.tables.analyticsContextTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.analyticsContextTable" };
export const clientAdminDatabaseDictionarytablesanalyticsOutboxTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesanalyticsOutboxTableMessages, "Client.Admin.DatabaseDictionary.tables.analyticsOutboxTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.analyticsOutboxTable" };
export const clientAdminDatabaseDictionarytablesanalyticsSourceContextTableMessages: MessageModule<ClientAdminDatabaseDictionarytablesanalyticsSourceContextTableMessages, "Client.Admin.DatabaseDictionary.tables.analyticsSourceContextTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.analyticsSourceContextTable" };
export const clientAdminDatabaseDictionarytablespromotionCampaignTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionCampaignTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionCampaignTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionCampaignTable" };
export const clientAdminDatabaseDictionarytablespromotionCampaignRevisionTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionCampaignRevisionTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionCampaignRevisionTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionCampaignRevisionTable" };
export const clientAdminDatabaseDictionarytablespromotionClaimTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionClaimTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionClaimTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionClaimTable" };
export const clientAdminDatabaseDictionarytablespromotionRewardTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionRewardTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionRewardTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionRewardTable" };
export const clientAdminDatabaseDictionarytablespromotionReferralCodeTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionReferralCodeTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionReferralCodeTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionReferralCodeTable" };
export const clientAdminDatabaseDictionarytablespromotionRegistrationTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionRegistrationTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionRegistrationTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionRegistrationTable" };
export const clientAdminDatabaseDictionarytablespromotionEnrollmentTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionEnrollmentTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionEnrollmentTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionEnrollmentTable" };
export const clientAdminDatabaseDictionarytablespromotionCodeBatchTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionCodeBatchTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionCodeBatchTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionCodeBatchTable" };
export const clientAdminDatabaseDictionarytablespromotionCodeTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionCodeTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionCodeTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionCodeTable" };
export const clientAdminDatabaseDictionarytablespromotionDiscountResourceTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionDiscountResourceTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionDiscountResourceTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionDiscountResourceTable" };
export const clientAdminDatabaseDictionarytablespromotionCheckoutAdmissionTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionCheckoutAdmissionTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionCheckoutAdmissionTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionCheckoutAdmissionTable" };
export const clientAdminDatabaseDictionarytablescommercePaymentSnapshotTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescommercePaymentSnapshotTableMessages, "Client.Admin.DatabaseDictionary.tables.commercePaymentSnapshotTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.commercePaymentSnapshotTable" };
export const clientAdminDatabaseDictionarytablescommercePaymentHistoryTableMessages: MessageModule<ClientAdminDatabaseDictionarytablescommercePaymentHistoryTableMessages, "Client.Admin.DatabaseDictionary.tables.commercePaymentHistoryTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.commercePaymentHistoryTable" };
export const clientAdminDatabaseDictionarytablespromotionReferralPaymentTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionReferralPaymentTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionReferralPaymentTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionReferralPaymentTable" };
export const clientAdminDatabaseDictionarytablespromotionReferralPaymentScopeTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionReferralPaymentScopeTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionReferralPaymentScopeTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionReferralPaymentScopeTable" };
export const clientAdminDatabaseDictionarytablespromotionReferralPaymentRecoveryTableMessages: MessageModule<ClientAdminDatabaseDictionarytablespromotionReferralPaymentRecoveryTableMessages, "Client.Admin.DatabaseDictionary.tables.promotionReferralPaymentRecoveryTable"> = { namespace: "Client.Admin.DatabaseDictionary.tables.promotionReferralPaymentRecoveryTable" };
export const clientAdminDatabaseDictionarytablesMessages: MessageModule<ClientAdminDatabaseDictionarytablesMessages, "Client.Admin.DatabaseDictionary.tables"> = { namespace: "Client.Admin.DatabaseDictionary.tables" };
export const clientAdminDatabaseDictionaryfieldsMessages: MessageModule<ClientAdminDatabaseDictionaryfieldsMessages, "Client.Admin.DatabaseDictionary.fields"> = { namespace: "Client.Admin.DatabaseDictionary.fields" };
export const clientAdminDatabaseDictionaryformatsMessages: MessageModule<ClientAdminDatabaseDictionaryformatsMessages, "Client.Admin.DatabaseDictionary.formats"> = { namespace: "Client.Admin.DatabaseDictionary.formats" };
export const clientAdminDatabaseDictionaryMessages: MessageModule<ClientAdminDatabaseDictionaryMessages, "Client.Admin.DatabaseDictionary"> = { namespace: "Client.Admin.DatabaseDictionary" };
export const clientAdminDatabaseExplorerrolesMessages: MessageModule<ClientAdminDatabaseExplorerrolesMessages, "Client.Admin.DatabaseExplorer.roles"> = { namespace: "Client.Admin.DatabaseExplorer.roles" };
export const clientAdminDatabaseExplorermodesMessages: MessageModule<ClientAdminDatabaseExplorermodesMessages, "Client.Admin.DatabaseExplorer.modes"> = { namespace: "Client.Admin.DatabaseExplorer.modes" };
export const clientAdminDatabaseExplorercoverageMessages: MessageModule<ClientAdminDatabaseExplorercoverageMessages, "Client.Admin.DatabaseExplorer.coverage"> = { namespace: "Client.Admin.DatabaseExplorer.coverage" };
export const clientAdminDatabaseExplorerrunStatusMessages: MessageModule<ClientAdminDatabaseExplorerrunStatusMessages, "Client.Admin.DatabaseExplorer.runStatus"> = { namespace: "Client.Admin.DatabaseExplorer.runStatus" };
export const clientAdminDatabaseExplorerpurposeValueMessages: MessageModule<ClientAdminDatabaseExplorerpurposeValueMessages, "Client.Admin.DatabaseExplorer.purposeValue"> = { namespace: "Client.Admin.DatabaseExplorer.purposeValue" };
export const clientAdminDatabaseExplorerplanCoverageMessages: MessageModule<ClientAdminDatabaseExplorerplanCoverageMessages, "Client.Admin.DatabaseExplorer.planCoverage"> = { namespace: "Client.Admin.DatabaseExplorer.planCoverage" };
export const clientAdminDatabaseExplorerplanStateMessages: MessageModule<ClientAdminDatabaseExplorerplanStateMessages, "Client.Admin.DatabaseExplorer.planState"> = { namespace: "Client.Admin.DatabaseExplorer.planState" };
export const clientAdminDatabaseExplorernodeKindMessages: MessageModule<ClientAdminDatabaseExplorernodeKindMessages, "Client.Admin.DatabaseExplorer.nodeKind"> = { namespace: "Client.Admin.DatabaseExplorer.nodeKind" };
export const clientAdminDatabaseExplorerkeyKindMessages: MessageModule<ClientAdminDatabaseExplorerkeyKindMessages, "Client.Admin.DatabaseExplorer.keyKind"> = { namespace: "Client.Admin.DatabaseExplorer.keyKind" };
export const clientAdminDatabaseExplorerevidenceValueMessages: MessageModule<ClientAdminDatabaseExplorerevidenceValueMessages, "Client.Admin.DatabaseExplorer.evidenceValue"> = { namespace: "Client.Admin.DatabaseExplorer.evidenceValue" };
export const clientAdminDatabaseExplorermappingValueMessages: MessageModule<ClientAdminDatabaseExplorermappingValueMessages, "Client.Admin.DatabaseExplorer.mappingValue"> = { namespace: "Client.Admin.DatabaseExplorer.mappingValue" };
export const clientAdminDatabaseExplorercounterScopeValueMessages: MessageModule<ClientAdminDatabaseExplorercounterScopeValueMessages, "Client.Admin.DatabaseExplorer.counterScopeValue"> = { namespace: "Client.Admin.DatabaseExplorer.counterScopeValue" };
export const clientAdminDatabaseExplorerMessages: MessageModule<ClientAdminDatabaseExplorerMessages, "Client.Admin.DatabaseExplorer"> = { namespace: "Client.Admin.DatabaseExplorer" };
export const clientAdminDatabaseScenariosteam_2d_membersMessages: MessageModule<ClientAdminDatabaseScenariosteam_2d_membersMessages, "Client.Admin.DatabaseScenarios.team-members"> = { namespace: "Client.Admin.DatabaseScenarios.team-members" };
export const clientAdminDatabaseScenariosscheduled_2d_jobsMessages: MessageModule<ClientAdminDatabaseScenariosscheduled_2d_jobsMessages, "Client.Admin.DatabaseScenarios.scheduled-jobs"> = { namespace: "Client.Admin.DatabaseScenarios.scheduled-jobs" };
export const clientAdminDatabaseScenariosbilling_2d_balancesMessages: MessageModule<ClientAdminDatabaseScenariosbilling_2d_balancesMessages, "Client.Admin.DatabaseScenarios.billing-balances"> = { namespace: "Client.Admin.DatabaseScenarios.billing-balances" };
export const clientAdminDatabaseScenariosbilling_2d_fulfillmentsMessages: MessageModule<ClientAdminDatabaseScenariosbilling_2d_fulfillmentsMessages, "Client.Admin.DatabaseScenarios.billing-fulfillments"> = { namespace: "Client.Admin.DatabaseScenarios.billing-fulfillments" };
export const clientAdminDatabaseScenariosfeature_2d_changesMessages: MessageModule<ClientAdminDatabaseScenariosfeature_2d_changesMessages, "Client.Admin.DatabaseScenarios.feature-changes"> = { namespace: "Client.Admin.DatabaseScenarios.feature-changes" };
export const clientAdminDatabaseScenariosparametersteamIdMessages: MessageModule<ClientAdminDatabaseScenariosparametersteamIdMessages, "Client.Admin.DatabaseScenarios.parameters.teamId"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.teamId" };
export const clientAdminDatabaseScenariosparametersworkspaceIdMessages: MessageModule<ClientAdminDatabaseScenariosparametersworkspaceIdMessages, "Client.Admin.DatabaseScenarios.parameters.workspaceId"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.workspaceId" };
export const clientAdminDatabaseScenariosparameterstypeMessages: MessageModule<ClientAdminDatabaseScenariosparameterstypeMessages, "Client.Admin.DatabaseScenarios.parameters.type"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.type" };
export const clientAdminDatabaseScenariosparametersfromMessages: MessageModule<ClientAdminDatabaseScenariosparametersfromMessages, "Client.Admin.DatabaseScenarios.parameters.from"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.from" };
export const clientAdminDatabaseScenariosparametersuntilMessages: MessageModule<ClientAdminDatabaseScenariosparametersuntilMessages, "Client.Admin.DatabaseScenarios.parameters.until"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.until" };
export const clientAdminDatabaseScenariosparameterslimitMessages: MessageModule<ClientAdminDatabaseScenariosparameterslimitMessages, "Client.Admin.DatabaseScenarios.parameters.limit"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.limit" };
export const clientAdminDatabaseScenariosparametersstatusMessages: MessageModule<ClientAdminDatabaseScenariosparametersstatusMessages, "Client.Admin.DatabaseScenarios.parameters.status"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.status" };
export const clientAdminDatabaseScenariosparameterskeyMessages: MessageModule<ClientAdminDatabaseScenariosparameterskeyMessages, "Client.Admin.DatabaseScenarios.parameters.key"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.key" };
export const clientAdminDatabaseScenariosparametersuserIdMessages: MessageModule<ClientAdminDatabaseScenariosparametersuserIdMessages, "Client.Admin.DatabaseScenarios.parameters.userId"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.userId" };
export const clientAdminDatabaseScenariosparametersunreadOnlyMessages: MessageModule<ClientAdminDatabaseScenariosparametersunreadOnlyMessages, "Client.Admin.DatabaseScenarios.parameters.unreadOnly"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.unreadOnly" };
export const clientAdminDatabaseScenariosparametersbeforeAtMessages: MessageModule<ClientAdminDatabaseScenariosparametersbeforeAtMessages, "Client.Admin.DatabaseScenarios.parameters.beforeAt"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.beforeAt" };
export const clientAdminDatabaseScenariosparametersbeforeIdMessages: MessageModule<ClientAdminDatabaseScenariosparametersbeforeIdMessages, "Client.Admin.DatabaseScenarios.parameters.beforeId"> = { namespace: "Client.Admin.DatabaseScenarios.parameters.beforeId" };
export const clientAdminDatabaseScenariosparametersMessages: MessageModule<ClientAdminDatabaseScenariosparametersMessages, "Client.Admin.DatabaseScenarios.parameters"> = { namespace: "Client.Admin.DatabaseScenarios.parameters" };
export const clientAdminDatabaseScenarioscolumnsinviterEmailMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsinviterEmailMessages, "Client.Admin.DatabaseScenarios.columns.inviterEmail"> = { namespace: "Client.Admin.DatabaseScenarios.columns.inviterEmail" };
export const clientAdminDatabaseScenarioscolumnsinviterUserIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsinviterUserIdMessages, "Client.Admin.DatabaseScenarios.columns.inviterUserId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.inviterUserId" };
export const clientAdminDatabaseScenarioscolumnsmemberEmailMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsmemberEmailMessages, "Client.Admin.DatabaseScenarios.columns.memberEmail"> = { namespace: "Client.Admin.DatabaseScenarios.columns.memberEmail" };
export const clientAdminDatabaseScenarioscolumnsmemberUserIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsmemberUserIdMessages, "Client.Admin.DatabaseScenarios.columns.memberUserId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.memberUserId" };
export const clientAdminDatabaseScenarioscolumnsroleIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsroleIdMessages, "Client.Admin.DatabaseScenarios.columns.roleId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.roleId" };
export const clientAdminDatabaseScenarioscolumnsisActiveMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsisActiveMessages, "Client.Admin.DatabaseScenarios.columns.isActive"> = { namespace: "Client.Admin.DatabaseScenarios.columns.isActive" };
export const clientAdminDatabaseScenarioscolumnsmembershipInvitedByMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsmembershipInvitedByMessages, "Client.Admin.DatabaseScenarios.columns.membershipInvitedBy"> = { namespace: "Client.Admin.DatabaseScenarios.columns.membershipInvitedBy" };
export const clientAdminDatabaseScenarioscolumnsmembershipUserIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsmembershipUserIdMessages, "Client.Admin.DatabaseScenarios.columns.membershipUserId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.membershipUserId" };
export const clientAdminDatabaseScenarioscolumnsmembershipTeamIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsmembershipTeamIdMessages, "Client.Admin.DatabaseScenarios.columns.membershipTeamId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.membershipTeamId" };
export const clientAdminDatabaseScenarioscolumnsmembershipIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsmembershipIdMessages, "Client.Admin.DatabaseScenarios.columns.membershipId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.membershipId" };
export const clientAdminDatabaseScenarioscolumnsteamNameMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsteamNameMessages, "Client.Admin.DatabaseScenarios.columns.teamName"> = { namespace: "Client.Admin.DatabaseScenarios.columns.teamName" };
export const clientAdminDatabaseScenarioscolumnsteamIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsteamIdMessages, "Client.Admin.DatabaseScenarios.columns.teamId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.teamId" };
export const clientAdminDatabaseScenarioscolumnsidMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsidMessages, "Client.Admin.DatabaseScenarios.columns.id"> = { namespace: "Client.Admin.DatabaseScenarios.columns.id" };
export const clientAdminDatabaseScenarioscolumnstypeMessages: MessageModule<ClientAdminDatabaseScenarioscolumnstypeMessages, "Client.Admin.DatabaseScenarios.columns.type"> = { namespace: "Client.Admin.DatabaseScenarios.columns.type" };
export const clientAdminDatabaseScenarioscolumnsdedupeKeyMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsdedupeKeyMessages, "Client.Admin.DatabaseScenarios.columns.dedupeKey"> = { namespace: "Client.Admin.DatabaseScenarios.columns.dedupeKey" };
export const clientAdminDatabaseScenarioscolumnsrunAtMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsrunAtMessages, "Client.Admin.DatabaseScenarios.columns.runAt"> = { namespace: "Client.Admin.DatabaseScenarios.columns.runAt" };
export const clientAdminDatabaseScenarioscolumnscreatedAtMessages: MessageModule<ClientAdminDatabaseScenarioscolumnscreatedAtMessages, "Client.Admin.DatabaseScenarios.columns.createdAt"> = { namespace: "Client.Admin.DatabaseScenarios.columns.createdAt" };
export const clientAdminDatabaseScenarioscolumnsupdatedAtMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsupdatedAtMessages, "Client.Admin.DatabaseScenarios.columns.updatedAt"> = { namespace: "Client.Admin.DatabaseScenarios.columns.updatedAt" };
export const clientAdminDatabaseScenarioscolumnskindMessages: MessageModule<ClientAdminDatabaseScenarioscolumnskindMessages, "Client.Admin.DatabaseScenarios.columns.kind"> = { namespace: "Client.Admin.DatabaseScenarios.columns.kind" };
export const clientAdminDatabaseScenarioscolumnsdefinitionIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsdefinitionIdMessages, "Client.Admin.DatabaseScenarios.columns.definitionId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.definitionId" };
export const clientAdminDatabaseScenarioscolumnsrevisionMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsrevisionMessages, "Client.Admin.DatabaseScenarios.columns.revision"> = { namespace: "Client.Admin.DatabaseScenarios.columns.revision" };
export const clientAdminDatabaseScenarioscolumnsunitMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsunitMessages, "Client.Admin.DatabaseScenarios.columns.unit"> = { namespace: "Client.Admin.DatabaseScenarios.columns.unit" };
export const clientAdminDatabaseScenarioscolumnsavailableMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsavailableMessages, "Client.Admin.DatabaseScenarios.columns.available"> = { namespace: "Client.Admin.DatabaseScenarios.columns.available" };
export const clientAdminDatabaseScenarioscolumnsheldMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsheldMessages, "Client.Admin.DatabaseScenarios.columns.held"> = { namespace: "Client.Admin.DatabaseScenarios.columns.held" };
export const clientAdminDatabaseScenarioscolumnsconsumedMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsconsumedMessages, "Client.Admin.DatabaseScenarios.columns.consumed"> = { namespace: "Client.Admin.DatabaseScenarios.columns.consumed" };
export const clientAdminDatabaseScenarioscolumnsperiodStartMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsperiodStartMessages, "Client.Admin.DatabaseScenarios.columns.periodStart"> = { namespace: "Client.Admin.DatabaseScenarios.columns.periodStart" };
export const clientAdminDatabaseScenarioscolumnsperiodEndMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsperiodEndMessages, "Client.Admin.DatabaseScenarios.columns.periodEnd"> = { namespace: "Client.Admin.DatabaseScenarios.columns.periodEnd" };
export const clientAdminDatabaseScenarioscolumnsnextExpiryMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsnextExpiryMessages, "Client.Admin.DatabaseScenarios.columns.nextExpiry"> = { namespace: "Client.Admin.DatabaseScenarios.columns.nextExpiry" };
export const clientAdminDatabaseScenarioscolumnsworkspaceIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsworkspaceIdMessages, "Client.Admin.DatabaseScenarios.columns.workspaceId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.workspaceId" };
export const clientAdminDatabaseScenarioscolumnsresourceKindMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsresourceKindMessages, "Client.Admin.DatabaseScenarios.columns.resourceKind"> = { namespace: "Client.Admin.DatabaseScenarios.columns.resourceKind" };
export const clientAdminDatabaseScenarioscolumnsresourceIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsresourceIdMessages, "Client.Admin.DatabaseScenarios.columns.resourceId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.resourceId" };
export const clientAdminDatabaseScenarioscolumnssourceIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnssourceIdMessages, "Client.Admin.DatabaseScenarios.columns.sourceId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.sourceId" };
export const clientAdminDatabaseScenarioscolumnsstatusMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsstatusMessages, "Client.Admin.DatabaseScenarios.columns.status"> = { namespace: "Client.Admin.DatabaseScenarios.columns.status" };
export const clientAdminDatabaseScenarioscolumnscodeMessages: MessageModule<ClientAdminDatabaseScenarioscolumnscodeMessages, "Client.Admin.DatabaseScenarios.columns.code"> = { namespace: "Client.Admin.DatabaseScenarios.columns.code" };
export const clientAdminDatabaseScenarioscolumnspackageIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnspackageIdMessages, "Client.Admin.DatabaseScenarios.columns.packageId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.packageId" };
export const clientAdminDatabaseScenarioscolumnspackageRevisionMessages: MessageModule<ClientAdminDatabaseScenarioscolumnspackageRevisionMessages, "Client.Admin.DatabaseScenarios.columns.packageRevision"> = { namespace: "Client.Admin.DatabaseScenarios.columns.packageRevision" };
export const clientAdminDatabaseScenarioscolumnseffectIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnseffectIdMessages, "Client.Admin.DatabaseScenarios.columns.effectId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.effectId" };
export const clientAdminDatabaseScenarioscolumnsstartsAtMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsstartsAtMessages, "Client.Admin.DatabaseScenarios.columns.startsAt"> = { namespace: "Client.Admin.DatabaseScenarios.columns.startsAt" };
export const clientAdminDatabaseScenarioscolumnsexpiresAtMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsexpiresAtMessages, "Client.Admin.DatabaseScenarios.columns.expiresAt"> = { namespace: "Client.Admin.DatabaseScenarios.columns.expiresAt" };
export const clientAdminDatabaseScenarioscolumnsgrantIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsgrantIdMessages, "Client.Admin.DatabaseScenarios.columns.grantId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.grantId" };
export const clientAdminDatabaseScenarioscolumnsreasonMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsreasonMessages, "Client.Admin.DatabaseScenarios.columns.reason"> = { namespace: "Client.Admin.DatabaseScenarios.columns.reason" };
export const clientAdminDatabaseScenarioscolumnskeyMessages: MessageModule<ClientAdminDatabaseScenarioscolumnskeyMessages, "Client.Admin.DatabaseScenarios.columns.key"> = { namespace: "Client.Admin.DatabaseScenarios.columns.key" };
export const clientAdminDatabaseScenarioscolumnspreviousValueMessages: MessageModule<ClientAdminDatabaseScenarioscolumnspreviousValueMessages, "Client.Admin.DatabaseScenarios.columns.previousValue"> = { namespace: "Client.Admin.DatabaseScenarios.columns.previousValue" };
export const clientAdminDatabaseScenarioscolumnsvalueMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsvalueMessages, "Client.Admin.DatabaseScenarios.columns.value"> = { namespace: "Client.Admin.DatabaseScenarios.columns.value" };
export const clientAdminDatabaseScenarioscolumnsactorIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsactorIdMessages, "Client.Admin.DatabaseScenarios.columns.actorId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.actorId" };
export const clientAdminDatabaseScenarioscolumnschangedAtMessages: MessageModule<ClientAdminDatabaseScenarioscolumnschangedAtMessages, "Client.Admin.DatabaseScenarios.columns.changedAt"> = { namespace: "Client.Admin.DatabaseScenarios.columns.changedAt" };
export const clientAdminDatabaseScenarioscolumnsnotificationIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsnotificationIdMessages, "Client.Admin.DatabaseScenarios.columns.notificationId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.notificationId" };
export const clientAdminDatabaseScenarioscolumnscategoryMessages: MessageModule<ClientAdminDatabaseScenarioscolumnscategoryMessages, "Client.Admin.DatabaseScenarios.columns.category"> = { namespace: "Client.Admin.DatabaseScenarios.columns.category" };
export const clientAdminDatabaseScenarioscolumnsrecipientCountMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsrecipientCountMessages, "Client.Admin.DatabaseScenarios.columns.recipientCount"> = { namespace: "Client.Admin.DatabaseScenarios.columns.recipientCount" };
export const clientAdminDatabaseScenarioscolumnsreadAtMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsreadAtMessages, "Client.Admin.DatabaseScenarios.columns.readAt"> = { namespace: "Client.Admin.DatabaseScenarios.columns.readAt" };
export const clientAdminDatabaseScenarioscolumnsreceiptNotificationIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsreceiptNotificationIdMessages, "Client.Admin.DatabaseScenarios.columns.receiptNotificationId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.receiptNotificationId" };
export const clientAdminDatabaseScenarioscolumnsreceiptUserIdMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsreceiptUserIdMessages, "Client.Admin.DatabaseScenarios.columns.receiptUserId"> = { namespace: "Client.Admin.DatabaseScenarios.columns.receiptUserId" };
export const clientAdminDatabaseScenarioscolumnspublishedAtMessages: MessageModule<ClientAdminDatabaseScenarioscolumnspublishedAtMessages, "Client.Admin.DatabaseScenarios.columns.publishedAt"> = { namespace: "Client.Admin.DatabaseScenarios.columns.publishedAt" };
export const clientAdminDatabaseScenarioscolumnsMessages: MessageModule<ClientAdminDatabaseScenarioscolumnsMessages, "Client.Admin.DatabaseScenarios.columns"> = { namespace: "Client.Admin.DatabaseScenarios.columns" };
export const clientAdminDatabaseScenarioserrorsMessages: MessageModule<ClientAdminDatabaseScenarioserrorsMessages, "Client.Admin.DatabaseScenarios.errors"> = { namespace: "Client.Admin.DatabaseScenarios.errors" };
export const clientAdminDatabaseScenariosnotification_2d_inboxMessages: MessageModule<ClientAdminDatabaseScenariosnotification_2d_inboxMessages, "Client.Admin.DatabaseScenarios.notification-inbox"> = { namespace: "Client.Admin.DatabaseScenarios.notification-inbox" };
export const clientAdminDatabaseScenariosMessages: MessageModule<ClientAdminDatabaseScenariosMessages, "Client.Admin.DatabaseScenarios"> = { namespace: "Client.Admin.DatabaseScenarios" };
export const clientAdminDatabaseMessages: MessageModule<ClientAdminDatabaseMessages, "Client.Admin.Database"> = { namespace: "Client.Admin.Database" };
export const clientAdminEditorMessages: MessageModule<ClientAdminEditorMessages, "Client.Admin.Editor"> = { namespace: "Client.Admin.Editor" };
export const clientAdminFeedbackInboxMessages: MessageModule<ClientAdminFeedbackInboxMessages, "Client.Admin.FeedbackInbox"> = { namespace: "Client.Admin.FeedbackInbox" };
export const clientAdminFeedbackMessages: MessageModule<ClientAdminFeedbackMessages, "Client.Admin.Feedback"> = { namespace: "Client.Admin.Feedback" };
export const clientAdminIconErrorsMessages: MessageModule<ClientAdminIconErrorsMessages, "Client.Admin.IconErrors"> = { namespace: "Client.Admin.IconErrors" };
export const clientAdminMailInboxMessages: MessageModule<ClientAdminMailInboxMessages, "Client.Admin.MailInbox"> = { namespace: "Client.Admin.MailInbox" };
export const clientAdminMailOperationsMessages: MessageModule<ClientAdminMailOperationsMessages, "Client.Admin.MailOperations"> = { namespace: "Client.Admin.MailOperations" };
export const clientAdminMailOutboundvaluesMessages: MessageModule<ClientAdminMailOutboundvaluesMessages, "Client.Admin.MailOutbound.values"> = { namespace: "Client.Admin.MailOutbound.values" };
export const clientAdminMailOutboundMessages: MessageModule<ClientAdminMailOutboundMessages, "Client.Admin.MailOutbound"> = { namespace: "Client.Admin.MailOutbound" };
export const clientAdminOAuthAppsMessages: MessageModule<ClientAdminOAuthAppsMessages, "Client.Admin.OAuthApps"> = { namespace: "Client.Admin.OAuthApps" };
export const clientAdminOperationsApiMessages: MessageModule<ClientAdminOperationsApiMessages, "Client.Admin.Operations.Api"> = { namespace: "Client.Admin.Operations.Api" };
export const clientAdminOperationsDebugMessages: MessageModule<ClientAdminOperationsDebugMessages, "Client.Admin.Operations.Debug"> = { namespace: "Client.Admin.Operations.Debug" };
export const clientAdminOperationsJobsMessages: MessageModule<ClientAdminOperationsJobsMessages, "Client.Admin.Operations.Jobs"> = { namespace: "Client.Admin.Operations.Jobs" };
export const clientAdminOperationsSystemActionsrebuildAllMessages: MessageModule<ClientAdminOperationsSystemActionsrebuildAllMessages, "Client.Admin.Operations.System.Actions.rebuildAll"> = { namespace: "Client.Admin.Operations.System.Actions.rebuildAll" };
export const clientAdminOperationsSystemActionsclearSearchMessages: MessageModule<ClientAdminOperationsSystemActionsclearSearchMessages, "Client.Admin.Operations.System.Actions.clearSearch"> = { namespace: "Client.Admin.Operations.System.Actions.clearSearch" };
export const clientAdminOperationsSystemActionsclearCmsMessages: MessageModule<ClientAdminOperationsSystemActionsclearCmsMessages, "Client.Admin.Operations.System.Actions.clearCms"> = { namespace: "Client.Admin.Operations.System.Actions.clearCms" };
export const clientAdminOperationsSystemActionspurgeVinextMessages: MessageModule<ClientAdminOperationsSystemActionspurgeVinextMessages, "Client.Admin.Operations.System.Actions.purgeVinext"> = { namespace: "Client.Admin.Operations.System.Actions.purgeVinext" };
export const clientAdminOperationsSystemActionspurgeWorkersMessages: MessageModule<ClientAdminOperationsSystemActionspurgeWorkersMessages, "Client.Admin.Operations.System.Actions.purgeWorkers"> = { namespace: "Client.Admin.Operations.System.Actions.purgeWorkers" };
export const clientAdminOperationsSystemActionspurgeHtmlMessages: MessageModule<ClientAdminOperationsSystemActionspurgeHtmlMessages, "Client.Admin.Operations.System.Actions.purgeHtml"> = { namespace: "Client.Admin.Operations.System.Actions.purgeHtml" };
export const clientAdminOperationsSystemActionspurgeCloudflareMessages: MessageModule<ClientAdminOperationsSystemActionspurgeCloudflareMessages, "Client.Admin.Operations.System.Actions.purgeCloudflare"> = { namespace: "Client.Admin.Operations.System.Actions.purgeCloudflare" };
export const clientAdminOperationsSystemActionsMessages: MessageModule<ClientAdminOperationsSystemActionsMessages, "Client.Admin.Operations.System.Actions"> = { namespace: "Client.Admin.Operations.System.Actions" };
export const clientAdminOperationsSystemGroupssearchMessages: MessageModule<ClientAdminOperationsSystemGroupssearchMessages, "Client.Admin.Operations.System.Groups.search"> = { namespace: "Client.Admin.Operations.System.Groups.search" };
export const clientAdminOperationsSystemGroupsdataMessages: MessageModule<ClientAdminOperationsSystemGroupsdataMessages, "Client.Admin.Operations.System.Groups.data"> = { namespace: "Client.Admin.Operations.System.Groups.data" };
export const clientAdminOperationsSystemGroupsedgeMessages: MessageModule<ClientAdminOperationsSystemGroupsedgeMessages, "Client.Admin.Operations.System.Groups.edge"> = { namespace: "Client.Admin.Operations.System.Groups.edge" };
export const clientAdminOperationsSystemGroupsMessages: MessageModule<ClientAdminOperationsSystemGroupsMessages, "Client.Admin.Operations.System.Groups"> = { namespace: "Client.Admin.Operations.System.Groups" };
export const clientAdminOperationsSystemMessages: MessageModule<ClientAdminOperationsSystemMessages, "Client.Admin.Operations.System"> = { namespace: "Client.Admin.Operations.System" };
export const clientAdminOperationsKeyLedgerMessages: MessageModule<ClientAdminOperationsKeyLedgerMessages, "Client.Admin.Operations.KeyLedger"> = { namespace: "Client.Admin.Operations.KeyLedger" };
export const clientAdminOperationsMessages: MessageModule<ClientAdminOperationsMessages, "Client.Admin.Operations"> = { namespace: "Client.Admin.Operations" };
export const clientAdminResourcesfiltersMessages: MessageModule<ClientAdminResourcesfiltersMessages, "Client.Admin.Resources.filters"> = { namespace: "Client.Admin.Resources.filters" };
export const clientAdminResourcesprovidersMessages: MessageModule<ClientAdminResourcesprovidersMessages, "Client.Admin.Resources.providers"> = { namespace: "Client.Admin.Resources.providers" };
export const clientAdminResourcescategoriesMessages: MessageModule<ClientAdminResourcescategoriesMessages, "Client.Admin.Resources.categories"> = { namespace: "Client.Admin.Resources.categories" };
export const clientAdminResourcesscopesMessages: MessageModule<ClientAdminResourcesscopesMessages, "Client.Admin.Resources.scopes"> = { namespace: "Client.Admin.Resources.scopes" };
export const clientAdminResourcesmodesMessages: MessageModule<ClientAdminResourcesmodesMessages, "Client.Admin.Resources.modes"> = { namespace: "Client.Admin.Resources.modes" };
export const clientAdminResourcesactionsMessages: MessageModule<ClientAdminResourcesactionsMessages, "Client.Admin.Resources.actions"> = { namespace: "Client.Admin.Resources.actions" };
export const clientAdminResourceskindsworkerMessages: MessageModule<ClientAdminResourceskindsworkerMessages, "Client.Admin.Resources.kinds.worker"> = { namespace: "Client.Admin.Resources.kinds.worker" };
export const clientAdminResourceskindsdnsMessages: MessageModule<ClientAdminResourceskindsdnsMessages, "Client.Admin.Resources.kinds.dns"> = { namespace: "Client.Admin.Resources.kinds.dns" };
export const clientAdminResourceskindsd1Messages: MessageModule<ClientAdminResourceskindsd1Messages, "Client.Admin.Resources.kinds.d1"> = { namespace: "Client.Admin.Resources.kinds.d1" };
export const clientAdminResourceskindskvMessages: MessageModule<ClientAdminResourceskindskvMessages, "Client.Admin.Resources.kinds.kv"> = { namespace: "Client.Admin.Resources.kinds.kv" };
export const clientAdminResourceskindsr2Messages: MessageModule<ClientAdminResourceskindsr2Messages, "Client.Admin.Resources.kinds.r2"> = { namespace: "Client.Admin.Resources.kinds.r2" };
export const clientAdminResourceskindsqueueMessages: MessageModule<ClientAdminResourceskindsqueueMessages, "Client.Admin.Resources.kinds.queue"> = { namespace: "Client.Admin.Resources.kinds.queue" };
export const clientAdminResourceskindsimagesMessages: MessageModule<ClientAdminResourceskindsimagesMessages, "Client.Admin.Resources.kinds.images"> = { namespace: "Client.Admin.Resources.kinds.images" };
export const clientAdminResourceskindsemailSendingMessages: MessageModule<ClientAdminResourceskindsemailSendingMessages, "Client.Admin.Resources.kinds.emailSending"> = { namespace: "Client.Admin.Resources.kinds.emailSending" };
export const clientAdminResourceskindsemailRoutingMessages: MessageModule<ClientAdminResourceskindsemailRoutingMessages, "Client.Admin.Resources.kinds.emailRouting"> = { namespace: "Client.Admin.Resources.kinds.emailRouting" };
export const clientAdminResourceskindsturnstileMessages: MessageModule<ClientAdminResourceskindsturnstileMessages, "Client.Admin.Resources.kinds.turnstile"> = { namespace: "Client.Admin.Resources.kinds.turnstile" };
export const clientAdminResourceskindsstripeMessages: MessageModule<ClientAdminResourceskindsstripeMessages, "Client.Admin.Resources.kinds.stripe"> = { namespace: "Client.Admin.Resources.kinds.stripe" };
export const clientAdminResourceskindsanalyticsMessages: MessageModule<ClientAdminResourceskindsanalyticsMessages, "Client.Admin.Resources.kinds.analytics"> = { namespace: "Client.Admin.Resources.kinds.analytics" };
export const clientAdminResourceskindssearchConsoleMessages: MessageModule<ClientAdminResourceskindssearchConsoleMessages, "Client.Admin.Resources.kinds.searchConsole"> = { namespace: "Client.Admin.Resources.kinds.searchConsole" };
export const clientAdminResourceskindsgoogleOAuthMessages: MessageModule<ClientAdminResourceskindsgoogleOAuthMessages, "Client.Admin.Resources.kinds.googleOAuth"> = { namespace: "Client.Admin.Resources.kinds.googleOAuth" };
export const clientAdminResourceskindsgithubMessages: MessageModule<ClientAdminResourceskindsgithubMessages, "Client.Admin.Resources.kinds.github"> = { namespace: "Client.Admin.Resources.kinds.github" };
export const clientAdminResourceskindsMessages: MessageModule<ClientAdminResourceskindsMessages, "Client.Admin.Resources.kinds"> = { namespace: "Client.Admin.Resources.kinds" };
export const clientAdminResourcesobjectsMessages: MessageModule<ClientAdminResourcesobjectsMessages, "Client.Admin.Resources.objects"> = { namespace: "Client.Admin.Resources.objects" };
export const clientAdminResourcesidentityMessages: MessageModule<ClientAdminResourcesidentityMessages, "Client.Admin.Resources.identity"> = { namespace: "Client.Admin.Resources.identity" };
export const clientAdminResourcesMessages: MessageModule<ClientAdminResourcesMessages, "Client.Admin.Resources"> = { namespace: "Client.Admin.Resources" };
export const clientAdminSeoReasonsenvironmentMessages: MessageModule<ClientAdminSeoReasonsenvironmentMessages, "Client.Admin.Seo.Reasons.environment"> = { namespace: "Client.Admin.Seo.Reasons.environment" };
export const clientAdminSeoReasonssourceMessages: MessageModule<ClientAdminSeoReasonssourceMessages, "Client.Admin.Seo.Reasons.source"> = { namespace: "Client.Admin.Seo.Reasons.source" };
export const clientAdminSeoReasonslocaleMessages: MessageModule<ClientAdminSeoReasonslocaleMessages, "Client.Admin.Seo.Reasons.locale"> = { namespace: "Client.Admin.Seo.Reasons.locale" };
export const clientAdminSeoReasonspublicationMessages: MessageModule<ClientAdminSeoReasonspublicationMessages, "Client.Admin.Seo.Reasons.publication"> = { namespace: "Client.Admin.Seo.Reasons.publication" };
export const clientAdminSeoReasonsaccessMessages: MessageModule<ClientAdminSeoReasonsaccessMessages, "Client.Admin.Seo.Reasons.access"> = { namespace: "Client.Admin.Seo.Reasons.access" };
export const clientAdminSeoReasonsrouteMessages: MessageModule<ClientAdminSeoReasonsrouteMessages, "Client.Admin.Seo.Reasons.route"> = { namespace: "Client.Admin.Seo.Reasons.route" };
export const clientAdminSeoReasonstranslationMessages: MessageModule<ClientAdminSeoReasonstranslationMessages, "Client.Admin.Seo.Reasons.translation"> = { namespace: "Client.Admin.Seo.Reasons.translation" };
export const clientAdminSeoReasonscanonicalMessages: MessageModule<ClientAdminSeoReasonscanonicalMessages, "Client.Admin.Seo.Reasons.canonical"> = { namespace: "Client.Admin.Seo.Reasons.canonical" };
export const clientAdminSeoReasonscollectionMessages: MessageModule<ClientAdminSeoReasonscollectionMessages, "Client.Admin.Seo.Reasons.collection"> = { namespace: "Client.Admin.Seo.Reasons.collection" };
export const clientAdminSeoReasonspolicyMessages: MessageModule<ClientAdminSeoReasonspolicyMessages, "Client.Admin.Seo.Reasons.policy"> = { namespace: "Client.Admin.Seo.Reasons.policy" };
export const clientAdminSeoReasonscontentMessages: MessageModule<ClientAdminSeoReasonscontentMessages, "Client.Admin.Seo.Reasons.content"> = { namespace: "Client.Admin.Seo.Reasons.content" };
export const clientAdminSeoReasonsqueryMessages: MessageModule<ClientAdminSeoReasonsqueryMessages, "Client.Admin.Seo.Reasons.query"> = { namespace: "Client.Admin.Seo.Reasons.query" };
export const clientAdminSeoReasonskindMessages: MessageModule<ClientAdminSeoReasonskindMessages, "Client.Admin.Seo.Reasons.kind"> = { namespace: "Client.Admin.Seo.Reasons.kind" };
export const clientAdminSeoReasonspaginationMessages: MessageModule<ClientAdminSeoReasonspaginationMessages, "Client.Admin.Seo.Reasons.pagination"> = { namespace: "Client.Admin.Seo.Reasons.pagination" };
export const clientAdminSeoReasonssitemapMessages: MessageModule<ClientAdminSeoReasonssitemapMessages, "Client.Admin.Seo.Reasons.sitemap"> = { namespace: "Client.Admin.Seo.Reasons.sitemap" };
export const clientAdminSeoReasonsMessages: MessageModule<ClientAdminSeoReasonsMessages, "Client.Admin.Seo.Reasons"> = { namespace: "Client.Admin.Seo.Reasons" };
export const clientAdminSeocompletenessMessages: MessageModule<ClientAdminSeocompletenessMessages, "Client.Admin.Seo.completeness"> = { namespace: "Client.Admin.Seo.completeness" };
export const clientAdminSeosourceStateMessages: MessageModule<ClientAdminSeosourceStateMessages, "Client.Admin.Seo.sourceState"> = { namespace: "Client.Admin.Seo.sourceState" };
export const clientAdminSeopublicationStateMessages: MessageModule<ClientAdminSeopublicationStateMessages, "Client.Admin.Seo.publicationState"> = { namespace: "Client.Admin.Seo.publicationState" };
export const clientAdminSeoChecksexecutionsMessages: MessageModule<ClientAdminSeoChecksexecutionsMessages, "Client.Admin.Seo.Checks.executions"> = { namespace: "Client.Admin.Seo.Checks.executions" };
export const clientAdminSeoCheckslevelsMessages: MessageModule<ClientAdminSeoCheckslevelsMessages, "Client.Admin.Seo.Checks.levels"> = { namespace: "Client.Admin.Seo.Checks.levels" };
export const clientAdminSeoCheckscomparisonsMessages: MessageModule<ClientAdminSeoCheckscomparisonsMessages, "Client.Admin.Seo.Checks.comparisons"> = { namespace: "Client.Admin.Seo.Checks.comparisons" };
export const clientAdminSeoChecksdifferencesMessages: MessageModule<ClientAdminSeoChecksdifferencesMessages, "Client.Admin.Seo.Checks.differences"> = { namespace: "Client.Admin.Seo.Checks.differences" };
export const clientAdminSeoChecksMessages: MessageModule<ClientAdminSeoChecksMessages, "Client.Admin.Seo.Checks"> = { namespace: "Client.Admin.Seo.Checks" };
export const clientAdminSeoMessages: MessageModule<ClientAdminSeoMessages, "Client.Admin.Seo"> = { namespace: "Client.Admin.Seo" };
export const clientAdminShellMessages: MessageModule<ClientAdminShellMessages, "Client.Admin.Shell"> = { namespace: "Client.Admin.Shell" };
export const clientAdminSystemFeedbackErrorsMessages: MessageModule<ClientAdminSystemFeedbackErrorsMessages, "Client.Admin.SystemFeedback.Errors"> = { namespace: "Client.Admin.SystemFeedback.Errors" };
export const clientAdminSystemFeedbackMessages: MessageModule<ClientAdminSystemFeedbackMessages, "Client.Admin.SystemFeedback"> = { namespace: "Client.Admin.SystemFeedback" };
export const clientAdminTeamsMessages: MessageModule<ClientAdminTeamsMessages, "Client.Admin.Teams"> = { namespace: "Client.Admin.Teams" };
export const clientAdminUserDetailMessages: MessageModule<ClientAdminUserDetailMessages, "Client.Admin.UserDetail"> = { namespace: "Client.Admin.UserDetail" };
export const clientAdminUsersMessages: MessageModule<ClientAdminUsersMessages, "Client.Admin.Users"> = { namespace: "Client.Admin.Users" };
export const clientAdminMessages: MessageModule<ClientAdminMessages, "Client.Admin"> = { namespace: "Client.Admin" };
export const clientAnalyticsConsentstatusMessages: MessageModule<ClientAnalyticsConsentstatusMessages, "Client.AnalyticsConsent.status"> = { namespace: "Client.AnalyticsConsent.status" };
export const clientAnalyticsConsentMessages: MessageModule<ClientAnalyticsConsentMessages, "Client.AnalyticsConsent"> = { namespace: "Client.AnalyticsConsent" };
export const clientApiScopeSummaryresourcesMessages: MessageModule<ClientApiScopeSummaryresourcesMessages, "Client.ApiScopeSummary.resources"> = { namespace: "Client.ApiScopeSummary.resources" };
export const clientApiScopeSummaryMessages: MessageModule<ClientApiScopeSummaryMessages, "Client.ApiScopeSummary"> = { namespace: "Client.ApiScopeSummary" };
export const clientApiScopesMessages: MessageModule<ClientApiScopesMessages, "Client.ApiScopes"> = { namespace: "Client.ApiScopes" };
export const clientAuthCommonMessages: MessageModule<ClientAuthCommonMessages, "Client.Auth.Common"> = { namespace: "Client.Auth.Common" };
export const clientAuthEmailVerificationDialogMessages: MessageModule<ClientAuthEmailVerificationDialogMessages, "Client.Auth.EmailVerificationDialog"> = { namespace: "Client.Auth.EmailVerificationDialog" };
export const clientAuthForgotPasswordmetaMessages: MessageModule<ClientAuthForgotPasswordmetaMessages, "Client.Auth.ForgotPassword.meta"> = { namespace: "Client.Auth.ForgotPassword.meta" };
export const clientAuthForgotPasswordMessages: MessageModule<ClientAuthForgotPasswordMessages, "Client.Auth.ForgotPassword"> = { namespace: "Client.Auth.ForgotPassword" };
export const clientAuthResetPasswordmetaMessages: MessageModule<ClientAuthResetPasswordmetaMessages, "Client.Auth.ResetPassword.meta"> = { namespace: "Client.Auth.ResetPassword.meta" };
export const clientAuthResetPasswordMessages: MessageModule<ClientAuthResetPasswordMessages, "Client.Auth.ResetPassword"> = { namespace: "Client.Auth.ResetPassword" };
export const clientAuthSignInmetaMessages: MessageModule<ClientAuthSignInmetaMessages, "Client.Auth.SignIn.meta"> = { namespace: "Client.Auth.SignIn.meta" };
export const clientAuthSignInMessages: MessageModule<ClientAuthSignInMessages, "Client.Auth.SignIn"> = { namespace: "Client.Auth.SignIn" };
export const clientAuthSignUpmetaMessages: MessageModule<ClientAuthSignUpmetaMessages, "Client.Auth.SignUp.meta"> = { namespace: "Client.Auth.SignUp.meta" };
export const clientAuthSignUpMessages: MessageModule<ClientAuthSignUpMessages, "Client.Auth.SignUp"> = { namespace: "Client.Auth.SignUp" };
export const clientAuthTeamInvitemetaMessages: MessageModule<ClientAuthTeamInvitemetaMessages, "Client.Auth.TeamInvite.meta"> = { namespace: "Client.Auth.TeamInvite.meta" };
export const clientAuthTeamInviteMessages: MessageModule<ClientAuthTeamInviteMessages, "Client.Auth.TeamInvite"> = { namespace: "Client.Auth.TeamInvite" };
export const clientAuthVerifyEmailmetaMessages: MessageModule<ClientAuthVerifyEmailmetaMessages, "Client.Auth.VerifyEmail.meta"> = { namespace: "Client.Auth.VerifyEmail.meta" };
export const clientAuthVerifyEmailMessages: MessageModule<ClientAuthVerifyEmailMessages, "Client.Auth.VerifyEmail"> = { namespace: "Client.Auth.VerifyEmail" };
export const clientAuthMessages: MessageModule<ClientAuthMessages, "Client.Auth"> = { namespace: "Client.Auth" };
export const clientBillingPlatformMessages: MessageModule<ClientBillingPlatformMessages, "Client.BillingPlatform"> = { namespace: "Client.BillingPlatform" };
export const clientBlogPostNotFoundMessages: MessageModule<ClientBlogPostNotFoundMessages, "Client.Blog.PostNotFound"> = { namespace: "Client.Blog.PostNotFound" };
export const clientBlogMessages: MessageModule<ClientBlogMessages, "Client.Blog"> = { namespace: "Client.Blog" };
export const clientCommonMessages: MessageModule<ClientCommonMessages, "Client.Common"> = { namespace: "Client.Common" };
export const clientDashboardBillingplanContentfreeMessages: MessageModule<ClientDashboardBillingplanContentfreeMessages, "Client.Dashboard.Billing.planContent.free"> = { namespace: "Client.Dashboard.Billing.planContent.free" };
export const clientDashboardBillingplanContentproMessages: MessageModule<ClientDashboardBillingplanContentproMessages, "Client.Dashboard.Billing.planContent.pro"> = { namespace: "Client.Dashboard.Billing.planContent.pro" };
export const clientDashboardBillingplanContententerpriseMessages: MessageModule<ClientDashboardBillingplanContententerpriseMessages, "Client.Dashboard.Billing.planContent.enterprise"> = { namespace: "Client.Dashboard.Billing.planContent.enterprise" };
export const clientDashboardBillingplanContentMessages: MessageModule<ClientDashboardBillingplanContentMessages, "Client.Dashboard.Billing.planContent"> = { namespace: "Client.Dashboard.Billing.planContent" };
export const clientDashboardBillingaddonContentextra_2d_seatsMessages: MessageModule<ClientDashboardBillingaddonContentextra_2d_seatsMessages, "Client.Dashboard.Billing.addonContent.extra-seats"> = { namespace: "Client.Dashboard.Billing.addonContent.extra-seats" };
export const clientDashboardBillingaddonContentMessages: MessageModule<ClientDashboardBillingaddonContentMessages, "Client.Dashboard.Billing.addonContent"> = { namespace: "Client.Dashboard.Billing.addonContent" };
export const clientDashboardBillingMessages: MessageModule<ClientDashboardBillingMessages, "Client.Dashboard.Billing"> = { namespace: "Client.Dashboard.Billing" };
export const clientDashboardTeamsMessages: MessageModule<ClientDashboardTeamsMessages, "Client.Dashboard.Teams"> = { namespace: "Client.Dashboard.Teams" };
export const clientDashboardWorkspaceMessages: MessageModule<ClientDashboardWorkspaceMessages, "Client.Dashboard.Workspace"> = { namespace: "Client.Dashboard.Workspace" };
export const clientDashboardMessages: MessageModule<ClientDashboardMessages, "Client.Dashboard"> = { namespace: "Client.Dashboard" };
export const clientDataTableMessages: MessageModule<ClientDataTableMessages, "Client.DataTable"> = { namespace: "Client.DataTable" };
export const clientDocsApiErrorscodesMessages: MessageModule<ClientDocsApiErrorscodesMessages, "Client.Docs.ApiErrors.codes"> = { namespace: "Client.Docs.ApiErrors.codes" };
export const clientDocsApiErrorsfieldCodesMessages: MessageModule<ClientDocsApiErrorsfieldCodesMessages, "Client.Docs.ApiErrors.fieldCodes"> = { namespace: "Client.Docs.ApiErrors.fieldCodes" };
export const clientDocsApiErrorsmetaMessages: MessageModule<ClientDocsApiErrorsmetaMessages, "Client.Docs.ApiErrors.meta"> = { namespace: "Client.Docs.ApiErrors.meta" };
export const clientDocsApiErrorsMessages: MessageModule<ClientDocsApiErrorsMessages, "Client.Docs.ApiErrors"> = { namespace: "Client.Docs.ApiErrors" };
export const clientDocsApiReferencemetaMessages: MessageModule<ClientDocsApiReferencemetaMessages, "Client.Docs.ApiReference.meta"> = { namespace: "Client.Docs.ApiReference.meta" };
export const clientDocsApiReferenceMessages: MessageModule<ClientDocsApiReferenceMessages, "Client.Docs.ApiReference"> = { namespace: "Client.Docs.ApiReference" };
export const clientDocsAuthmetaMessages: MessageModule<ClientDocsAuthmetaMessages, "Client.Docs.Auth.meta"> = { namespace: "Client.Docs.Auth.meta" };
export const clientDocsAuthMessages: MessageModule<ClientDocsAuthMessages, "Client.Docs.Auth"> = { namespace: "Client.Docs.Auth" };
export const clientDocsMarkdownButtonMessages: MessageModule<ClientDocsMarkdownButtonMessages, "Client.Docs.MarkdownButton"> = { namespace: "Client.Docs.MarkdownButton" };
export const clientDocsMcpmetaMessages: MessageModule<ClientDocsMcpmetaMessages, "Client.Docs.Mcp.meta"> = { namespace: "Client.Docs.Mcp.meta" };
export const clientDocsMcpMessages: MessageModule<ClientDocsMcpMessages, "Client.Docs.Mcp"> = { namespace: "Client.Docs.Mcp" };
export const clientDocsmetaMessages: MessageModule<ClientDocsmetaMessages, "Client.Docs.meta"> = { namespace: "Client.Docs.meta" };
export const clientDocsNavigationMessages: MessageModule<ClientDocsNavigationMessages, "Client.Docs.Navigation"> = { namespace: "Client.Docs.Navigation" };
export const clientDocsPageMessages: MessageModule<ClientDocsPageMessages, "Client.Docs.Page"> = { namespace: "Client.Docs.Page" };
export const clientDocsSearchMessages: MessageModule<ClientDocsSearchMessages, "Client.Docs.Search"> = { namespace: "Client.Docs.Search" };
export const clientDocsMessages: MessageModule<ClientDocsMessages, "Client.Docs"> = { namespace: "Client.Docs" };
export const clientErrorsMessages: MessageModule<ClientErrorsMessages, "Client.Errors"> = { namespace: "Client.Errors" };
export const clientFeedbackMessages: MessageModule<ClientFeedbackMessages, "Client.Feedback"> = { namespace: "Client.Feedback" };
export const clientGithubStarsMessages: MessageModule<ClientGithubStarsMessages, "Client.GithubStars"> = { namespace: "Client.GithubStars" };
export const clientLandingCtaMessages: MessageModule<ClientLandingCtaMessages, "Client.Landing.Cta"> = { namespace: "Client.Landing.Cta" };
export const clientLandingDeployTerminalMessages: MessageModule<ClientLandingDeployTerminalMessages, "Client.Landing.DeployTerminal"> = { namespace: "Client.Landing.DeployTerminal" };
export const clientLandingMessages: MessageModule<ClientLandingMessages, "Client.Landing"> = { namespace: "Client.Landing" };
export const clientLocaleSwitcherMessages: MessageModule<ClientLocaleSwitcherMessages, "Client.LocaleSwitcher"> = { namespace: "Client.LocaleSwitcher" };
export const clientMcpMessages: MessageModule<ClientMcpMessages, "Client.Mcp"> = { namespace: "Client.Mcp" };
export const clientNavMessages: MessageModule<ClientNavMessages, "Client.Nav"> = { namespace: "Client.Nav" };
export const clientNotificationsErrorsMessages: MessageModule<ClientNotificationsErrorsMessages, "Client.Notifications.Errors"> = { namespace: "Client.Notifications.Errors" };
export const clientNotificationsMessages: MessageModule<ClientNotificationsMessages, "Client.Notifications"> = { namespace: "Client.Notifications" };
export const clientOAuthMessages: MessageModule<ClientOAuthMessages, "Client.OAuth"> = { namespace: "Client.OAuth" };
export const clientPaginationMessages: MessageModule<ClientPaginationMessages, "Client.Pagination"> = { namespace: "Client.Pagination" };
export const clientPromotionAdmincontextWarningsMessages: MessageModule<ClientPromotionAdmincontextWarningsMessages, "Client.Promotion.Admin.contextWarnings"> = { namespace: "Client.Promotion.Admin.contextWarnings" };
export const clientPromotionAdminkindsMessages: MessageModule<ClientPromotionAdminkindsMessages, "Client.Promotion.Admin.kinds"> = { namespace: "Client.Promotion.Admin.kinds" };
export const clientPromotionAdminintervalsMessages: MessageModule<ClientPromotionAdminintervalsMessages, "Client.Promotion.Admin.intervals"> = { namespace: "Client.Promotion.Admin.intervals" };
export const clientPromotionAdminstatesMessages: MessageModule<ClientPromotionAdminstatesMessages, "Client.Promotion.Admin.states"> = { namespace: "Client.Promotion.Admin.states" };
export const clientPromotionAdminresourceStatesMessages: MessageModule<ClientPromotionAdminresourceStatesMessages, "Client.Promotion.Admin.resourceStates"> = { namespace: "Client.Promotion.Admin.resourceStates" };
export const clientPromotionAdminrewardStatesMessages: MessageModule<ClientPromotionAdminrewardStatesMessages, "Client.Promotion.Admin.rewardStates"> = { namespace: "Client.Promotion.Admin.rewardStates" };
export const clientPromotionAdmindisplayStatesMessages: MessageModule<ClientPromotionAdmindisplayStatesMessages, "Client.Promotion.Admin.displayStates"> = { namespace: "Client.Promotion.Admin.displayStates" };
export const clientPromotionAdminMessages: MessageModule<ClientPromotionAdminMessages, "Client.Promotion.Admin"> = { namespace: "Client.Promotion.Admin" };
export const clientPromotionCustomerorderscompletenessMessages: MessageModule<ClientPromotionCustomerorderscompletenessMessages, "Client.Promotion.Customer.orders.completeness"> = { namespace: "Client.Promotion.Customer.orders.completeness" };
export const clientPromotionCustomerorderspaymentStateMessages: MessageModule<ClientPromotionCustomerorderspaymentStateMessages, "Client.Promotion.Customer.orders.paymentState"> = { namespace: "Client.Promotion.Customer.orders.paymentState" };
export const clientPromotionCustomerordersdiscountStateMessages: MessageModule<ClientPromotionCustomerordersdiscountStateMessages, "Client.Promotion.Customer.orders.discountState"> = { namespace: "Client.Promotion.Customer.orders.discountState" };
export const clientPromotionCustomerorderscomparisonMessages: MessageModule<ClientPromotionCustomerorderscomparisonMessages, "Client.Promotion.Customer.orders.comparison"> = { namespace: "Client.Promotion.Customer.orders.comparison" };
export const clientPromotionCustomerordersMessages: MessageModule<ClientPromotionCustomerordersMessages, "Client.Promotion.Customer.orders"> = { namespace: "Client.Promotion.Customer.orders" };
export const clientPromotionCustomerstatesMessages: MessageModule<ClientPromotionCustomerstatesMessages, "Client.Promotion.Customer.states"> = { namespace: "Client.Promotion.Customer.states" };
export const clientPromotionCustomerfailuresMessages: MessageModule<ClientPromotionCustomerfailuresMessages, "Client.Promotion.Customer.failures"> = { namespace: "Client.Promotion.Customer.failures" };
export const clientPromotionCustomerMessages: MessageModule<ClientPromotionCustomerMessages, "Client.Promotion.Customer"> = { namespace: "Client.Promotion.Customer" };
export const clientPromotionMessages: MessageModule<ClientPromotionMessages, "Client.Promotion"> = { namespace: "Client.Promotion" };
export const clientPublicSiteDiscoveryMessages: MessageModule<ClientPublicSiteDiscoveryMessages, "Client.PublicSite.Discovery"> = { namespace: "Client.PublicSite.Discovery" };
export const clientPublicSitePricingMessages: MessageModule<ClientPublicSitePricingMessages, "Client.PublicSite.Pricing"> = { namespace: "Client.PublicSite.Pricing" };
export const clientPublicSiteMessages: MessageModule<ClientPublicSiteMessages, "Client.PublicSite"> = { namespace: "Client.PublicSite" };
export const clientRestApiMessages: MessageModule<ClientRestApiMessages, "Client.RestApi"> = { namespace: "Client.RestApi" };
export const clientSettingsApiKeysMessages: MessageModule<ClientSettingsApiKeysMessages, "Client.Settings.ApiKeys"> = { namespace: "Client.Settings.ApiKeys" };
export const clientSettingsConnectedAppsMessages: MessageModule<ClientSettingsConnectedAppsMessages, "Client.Settings.ConnectedApps"> = { namespace: "Client.Settings.ConnectedApps" };
export const clientSettingsDeviceMessages: MessageModule<ClientSettingsDeviceMessages, "Client.Settings.Device"> = { namespace: "Client.Settings.Device" };
export const clientSettingsLanguageMessages: MessageModule<ClientSettingsLanguageMessages, "Client.Settings.Language"> = { namespace: "Client.Settings.Language" };
export const clientSettingsNavMessages: MessageModule<ClientSettingsNavMessages, "Client.Settings.Nav"> = { namespace: "Client.Settings.Nav" };
export const clientSettingsProfileMessages: MessageModule<ClientSettingsProfileMessages, "Client.Settings.Profile"> = { namespace: "Client.Settings.Profile" };
export const clientSettingsSecurityMessages: MessageModule<ClientSettingsSecurityMessages, "Client.Settings.Security"> = { namespace: "Client.Settings.Security" };
export const clientSettingsSessionsMessages: MessageModule<ClientSettingsSessionsMessages, "Client.Settings.Sessions"> = { namespace: "Client.Settings.Sessions" };
export const clientSettingsMessages: MessageModule<ClientSettingsMessages, "Client.Settings"> = { namespace: "Client.Settings" };
export const clientSidebargroupsMessages: MessageModule<ClientSidebargroupsMessages, "Client.Sidebar.groups"> = { namespace: "Client.Sidebar.groups" };
export const clientSidebarnavMessages: MessageModule<ClientSidebarnavMessages, "Client.Sidebar.nav"> = { namespace: "Client.Sidebar.nav" };
export const clientSidebaruserMessages: MessageModule<ClientSidebaruserMessages, "Client.Sidebar.user"> = { namespace: "Client.Sidebar.user" };
export const clientSidebarMessages: MessageModule<ClientSidebarMessages, "Client.Sidebar"> = { namespace: "Client.Sidebar" };
export const clientThemeSwitchMessages: MessageModule<ClientThemeSwitchMessages, "Client.ThemeSwitch"> = { namespace: "Client.ThemeSwitch" };
export const clientValidationMessages: MessageModule<ClientValidationMessages, "Client.Validation"> = { namespace: "Client.Validation" };
export const clientMessages: MessageModule<ClientMessages, "Client"> = { namespace: "Client" };
export const emailsCommonMessages: MessageModule<EmailsCommonMessages, "Emails.Common"> = { namespace: "Emails.Common" };
export const emailsEmailVerificationMessages: MessageModule<EmailsEmailVerificationMessages, "Emails.EmailVerification"> = { namespace: "Emails.EmailVerification" };
export const emailsPasswordResetMessages: MessageModule<EmailsPasswordResetMessages, "Emails.PasswordReset"> = { namespace: "Emails.PasswordReset" };
export const emailsTeamInvitationMessages: MessageModule<EmailsTeamInvitationMessages, "Emails.TeamInvitation"> = { namespace: "Emails.TeamInvitation" };
export const emailsMessages: MessageModule<EmailsMessages, "Emails"> = { namespace: "Emails" };
export const footerMessages: MessageModule<FooterMessages, "Footer"> = { namespace: "Footer" };
export const landingmetaMessages: MessageModule<LandingmetaMessages, "Landing.meta"> = { namespace: "Landing.meta" };
export const landingHeroMessages: MessageModule<LandingHeroMessages, "Landing.Hero"> = { namespace: "Landing.Hero" };
export const landingStackMessages: MessageModule<LandingStackMessages, "Landing.Stack"> = { namespace: "Landing.Stack" };
export const landingFeaturesauthMessages: MessageModule<LandingFeaturesauthMessages, "Landing.Features.auth"> = { namespace: "Landing.Features.auth" };
export const landingFeaturesdataMessages: MessageModule<LandingFeaturesdataMessages, "Landing.Features.data"> = { namespace: "Landing.Features.data" };
export const landingFeaturesedgeMessages: MessageModule<LandingFeaturesedgeMessages, "Landing.Features.edge"> = { namespace: "Landing.Features.edge" };
export const landingFeaturesruntimeMessages: MessageModule<LandingFeaturesruntimeMessages, "Landing.Features.runtime"> = { namespace: "Landing.Features.runtime" };
export const landingFeaturesbillingMessages: MessageModule<LandingFeaturesbillingMessages, "Landing.Features.billing"> = { namespace: "Landing.Features.billing" };
export const landingFeaturesuiMessages: MessageModule<LandingFeaturesuiMessages, "Landing.Features.ui"> = { namespace: "Landing.Features.ui" };
export const landingFeaturesteamsMessages: MessageModule<LandingFeaturesteamsMessages, "Landing.Features.teams"> = { namespace: "Landing.Features.teams" };
export const landingFeaturesdxMessages: MessageModule<LandingFeaturesdxMessages, "Landing.Features.dx"> = { namespace: "Landing.Features.dx" };
export const landingFeaturesMessages: MessageModule<LandingFeaturesMessages, "Landing.Features"> = { namespace: "Landing.Features" };
export const landingFaqisFreeMessages: MessageModule<LandingFaqisFreeMessages, "Landing.Faq.isFree"> = { namespace: "Landing.Faq.isFree" };
export const landingFaqfeaturesIncludedMessages: MessageModule<LandingFaqfeaturesIncludedMessages, "Landing.Faq.featuresIncluded"> = { namespace: "Landing.Faq.featuresIncluded" };
export const landingFaqtechStackMessages: MessageModule<LandingFaqtechStackMessages, "Landing.Faq.techStack"> = { namespace: "Landing.Faq.techStack" };
export const landingFaqdeployMessages: MessageModule<LandingFaqdeployMessages, "Landing.Faq.deploy"> = { namespace: "Landing.Faq.deploy" };
export const landingFaqgettingStartedMessages: MessageModule<LandingFaqgettingStartedMessages, "Landing.Faq.gettingStarted"> = { namespace: "Landing.Faq.gettingStarted" };
export const landingFaqroadmapMessages: MessageModule<LandingFaqroadmapMessages, "Landing.Faq.roadmap"> = { namespace: "Landing.Faq.roadmap" };
export const landingFaqemailTemplatesMessages: MessageModule<LandingFaqemailTemplatesMessages, "Landing.Faq.emailTemplates"> = { namespace: "Landing.Faq.emailTemplates" };
export const landingFaqcustomizeMessages: MessageModule<LandingFaqcustomizeMessages, "Landing.Faq.customize"> = { namespace: "Landing.Faq.customize" };
export const landingFaqcontributeMessages: MessageModule<LandingFaqcontributeMessages, "Landing.Faq.contribute"> = { namespace: "Landing.Faq.contribute" };
export const landingFaqMessages: MessageModule<LandingFaqMessages, "Landing.Faq"> = { namespace: "Landing.Faq" };
export const landingMessages: MessageModule<LandingMessages, "Landing"> = { namespace: "Landing" };
export const legalPrivacymetaMessages: MessageModule<LegalPrivacymetaMessages, "Legal.Privacy.meta"> = { namespace: "Legal.Privacy.meta" };
export const legalPrivacyinformationWeCollectMessages: MessageModule<LegalPrivacyinformationWeCollectMessages, "Legal.Privacy.informationWeCollect"> = { namespace: "Legal.Privacy.informationWeCollect" };
export const legalPrivacyhowWeUseInformationMessages: MessageModule<LegalPrivacyhowWeUseInformationMessages, "Legal.Privacy.howWeUseInformation"> = { namespace: "Legal.Privacy.howWeUseInformation" };
export const legalPrivacydataSecurityMessages: MessageModule<LegalPrivacydataSecurityMessages, "Legal.Privacy.dataSecurity"> = { namespace: "Legal.Privacy.dataSecurity" };
export const legalPrivacycontactUsMessages: MessageModule<LegalPrivacycontactUsMessages, "Legal.Privacy.contactUs"> = { namespace: "Legal.Privacy.contactUs" };
export const legalPrivacyMessages: MessageModule<LegalPrivacyMessages, "Legal.Privacy"> = { namespace: "Legal.Privacy" };
export const legalTermsmetaMessages: MessageModule<LegalTermsmetaMessages, "Legal.Terms.meta"> = { namespace: "Legal.Terms.meta" };
export const legalTermsacceptanceOfTermsMessages: MessageModule<LegalTermsacceptanceOfTermsMessages, "Legal.Terms.acceptanceOfTerms"> = { namespace: "Legal.Terms.acceptanceOfTerms" };
export const legalTermsuseLicenseMessages: MessageModule<LegalTermsuseLicenseMessages, "Legal.Terms.useLicense"> = { namespace: "Legal.Terms.useLicense" };
export const legalTermsdisclaimerMessages: MessageModule<LegalTermsdisclaimerMessages, "Legal.Terms.disclaimer"> = { namespace: "Legal.Terms.disclaimer" };
export const legalTermssubscriptionsMessages: MessageModule<LegalTermssubscriptionsMessages, "Legal.Terms.subscriptions"> = { namespace: "Legal.Terms.subscriptions" };
export const legalTermslimitationsMessages: MessageModule<LegalTermslimitationsMessages, "Legal.Terms.limitations"> = { namespace: "Legal.Terms.limitations" };
export const legalTermsMessages: MessageModule<LegalTermsMessages, "Legal.Terms"> = { namespace: "Legal.Terms" };
export const legalMessages: MessageModule<LegalMessages, "Legal"> = { namespace: "Legal" };
export const ogImageMessages: MessageModule<OgImageMessages, "OgImage"> = { namespace: "OgImage" };
export const publicSiteAboutmetaMessages: MessageModule<PublicSiteAboutmetaMessages, "PublicSite.About.meta"> = { namespace: "PublicSite.About.meta" };
export const publicSiteAboutfeaturesruntimeMessages: MessageModule<PublicSiteAboutfeaturesruntimeMessages, "PublicSite.About.features.runtime"> = { namespace: "PublicSite.About.features.runtime" };
export const publicSiteAboutfeaturesidentityMessages: MessageModule<PublicSiteAboutfeaturesidentityMessages, "PublicSite.About.features.identity"> = { namespace: "PublicSite.About.features.identity" };
export const publicSiteAboutfeaturesworkspacesMessages: MessageModule<PublicSiteAboutfeaturesworkspacesMessages, "PublicSite.About.features.workspaces"> = { namespace: "PublicSite.About.features.workspaces" };
export const publicSiteAboutfeaturesbillingMessages: MessageModule<PublicSiteAboutfeaturesbillingMessages, "PublicSite.About.features.billing"> = { namespace: "PublicSite.About.features.billing" };
export const publicSiteAboutfeaturesapiMessages: MessageModule<PublicSiteAboutfeaturesapiMessages, "PublicSite.About.features.api"> = { namespace: "PublicSite.About.features.api" };
export const publicSiteAboutfeaturescontentMessages: MessageModule<PublicSiteAboutfeaturescontentMessages, "PublicSite.About.features.content"> = { namespace: "PublicSite.About.features.content" };
export const publicSiteAboutfeaturesMessages: MessageModule<PublicSiteAboutfeaturesMessages, "PublicSite.About.features"> = { namespace: "PublicSite.About.features" };
export const publicSiteAboutstepsdefineMessages: MessageModule<PublicSiteAboutstepsdefineMessages, "PublicSite.About.steps.define"> = { namespace: "PublicSite.About.steps.define" };
export const publicSiteAboutstepsconfigureMessages: MessageModule<PublicSiteAboutstepsconfigureMessages, "PublicSite.About.steps.configure"> = { namespace: "PublicSite.About.steps.configure" };
export const publicSiteAboutstepsoperateMessages: MessageModule<PublicSiteAboutstepsoperateMessages, "PublicSite.About.steps.operate"> = { namespace: "PublicSite.About.steps.operate" };
export const publicSiteAboutstepsMessages: MessageModule<PublicSiteAboutstepsMessages, "PublicSite.About.steps"> = { namespace: "PublicSite.About.steps" };
export const publicSiteAboutresourcessecurityMessages: MessageModule<PublicSiteAboutresourcessecurityMessages, "PublicSite.About.resources.security"> = { namespace: "PublicSite.About.resources.security" };
export const publicSiteAboutresourcescontactMessages: MessageModule<PublicSiteAboutresourcescontactMessages, "PublicSite.About.resources.contact"> = { namespace: "PublicSite.About.resources.contact" };
export const publicSiteAboutresourcesMessages: MessageModule<PublicSiteAboutresourcesMessages, "PublicSite.About.resources"> = { namespace: "PublicSite.About.resources" };
export const publicSiteAboutMessages: MessageModule<PublicSiteAboutMessages, "PublicSite.About"> = { namespace: "PublicSite.About" };
export const publicSiteChangelogmetaMessages: MessageModule<PublicSiteChangelogmetaMessages, "PublicSite.Changelog.meta"> = { namespace: "PublicSite.Changelog.meta" };
export const publicSiteChangelogbaselineidentityMessages: MessageModule<PublicSiteChangelogbaselineidentityMessages, "PublicSite.Changelog.baseline.identity"> = { namespace: "PublicSite.Changelog.baseline.identity" };
export const publicSiteChangelogbaselineworkspacesMessages: MessageModule<PublicSiteChangelogbaselineworkspacesMessages, "PublicSite.Changelog.baseline.workspaces"> = { namespace: "PublicSite.Changelog.baseline.workspaces" };
export const publicSiteChangelogbaselinedevelopersMessages: MessageModule<PublicSiteChangelogbaselinedevelopersMessages, "PublicSite.Changelog.baseline.developers"> = { namespace: "PublicSite.Changelog.baseline.developers" };
export const publicSiteChangelogbaselinecontentMessages: MessageModule<PublicSiteChangelogbaselinecontentMessages, "PublicSite.Changelog.baseline.content"> = { namespace: "PublicSite.Changelog.baseline.content" };
export const publicSiteChangelogbaselineMessages: MessageModule<PublicSiteChangelogbaselineMessages, "PublicSite.Changelog.baseline"> = { namespace: "PublicSite.Changelog.baseline" };
export const publicSiteChangelogsubscribeMessages: MessageModule<PublicSiteChangelogsubscribeMessages, "PublicSite.Changelog.subscribe"> = { namespace: "PublicSite.Changelog.subscribe" };
export const publicSiteChangelogfeedMessages: MessageModule<PublicSiteChangelogfeedMessages, "PublicSite.Changelog.feed"> = { namespace: "PublicSite.Changelog.feed" };
export const publicSiteChangelogMessages: MessageModule<PublicSiteChangelogMessages, "PublicSite.Changelog"> = { namespace: "PublicSite.Changelog" };
export const publicSiteContactmetaMessages: MessageModule<PublicSiteContactmetaMessages, "PublicSite.Contact.meta"> = { namespace: "PublicSite.Contact.meta" };
export const publicSiteContacttopicsfeedbackMessages: MessageModule<PublicSiteContacttopicsfeedbackMessages, "PublicSite.Contact.topics.feedback"> = { namespace: "PublicSite.Contact.topics.feedback" };
export const publicSiteContacttopicshelpMessages: MessageModule<PublicSiteContacttopicshelpMessages, "PublicSite.Contact.topics.help"> = { namespace: "PublicSite.Contact.topics.help" };
export const publicSiteContacttopicssecurityMessages: MessageModule<PublicSiteContacttopicssecurityMessages, "PublicSite.Contact.topics.security"> = { namespace: "PublicSite.Contact.topics.security" };
export const publicSiteContacttopicsMessages: MessageModule<PublicSiteContacttopicsMessages, "PublicSite.Contact.topics"> = { namespace: "PublicSite.Contact.topics" };
export const publicSiteContactstepscontextMessages: MessageModule<PublicSiteContactstepscontextMessages, "PublicSite.Contact.steps.context"> = { namespace: "PublicSite.Contact.steps.context" };
export const publicSiteContactstepsreproduceMessages: MessageModule<PublicSiteContactstepsreproduceMessages, "PublicSite.Contact.steps.reproduce"> = { namespace: "PublicSite.Contact.steps.reproduce" };
export const publicSiteContactstepsreplyMessages: MessageModule<PublicSiteContactstepsreplyMessages, "PublicSite.Contact.steps.reply"> = { namespace: "PublicSite.Contact.steps.reply" };
export const publicSiteContactstepsMessages: MessageModule<PublicSiteContactstepsMessages, "PublicSite.Contact.steps"> = { namespace: "PublicSite.Contact.steps" };
export const publicSiteContactresourcesdocsMessages: MessageModule<PublicSiteContactresourcesdocsMessages, "PublicSite.Contact.resources.docs"> = { namespace: "PublicSite.Contact.resources.docs" };
export const publicSiteContactresourcessecurityMessages: MessageModule<PublicSiteContactresourcessecurityMessages, "PublicSite.Contact.resources.security"> = { namespace: "PublicSite.Contact.resources.security" };
export const publicSiteContactresourcesstatusMessages: MessageModule<PublicSiteContactresourcesstatusMessages, "PublicSite.Contact.resources.status"> = { namespace: "PublicSite.Contact.resources.status" };
export const publicSiteContactresourcesprivacyMessages: MessageModule<PublicSiteContactresourcesprivacyMessages, "PublicSite.Contact.resources.privacy"> = { namespace: "PublicSite.Contact.resources.privacy" };
export const publicSiteContactresourcesMessages: MessageModule<PublicSiteContactresourcesMessages, "PublicSite.Contact.resources"> = { namespace: "PublicSite.Contact.resources" };
export const publicSiteContactMessages: MessageModule<PublicSiteContactMessages, "PublicSite.Contact"> = { namespace: "PublicSite.Contact" };
export const publicSiteIntegrationsmetaMessages: MessageModule<PublicSiteIntegrationsmetaMessages, "PublicSite.Integrations.meta"> = { namespace: "PublicSite.Integrations.meta" };
export const publicSiteIntegrationsMessages: MessageModule<PublicSiteIntegrationsMessages, "PublicSite.Integrations"> = { namespace: "PublicSite.Integrations" };
export const publicSiteNavigationMessages: MessageModule<PublicSiteNavigationMessages, "PublicSite.Navigation"> = { namespace: "PublicSite.Navigation" };
export const publicSitePricingmetaMessages: MessageModule<PublicSitePricingmetaMessages, "PublicSite.Pricing.meta"> = { namespace: "PublicSite.Pricing.meta" };
export const publicSitePricingcategoriesMessages: MessageModule<PublicSitePricingcategoriesMessages, "PublicSite.Pricing.categories"> = { namespace: "PublicSite.Pricing.categories" };
export const publicSitePricingfaqbillingMessages: MessageModule<PublicSitePricingfaqbillingMessages, "PublicSite.Pricing.faq.billing"> = { namespace: "PublicSite.Pricing.faq.billing" };
export const publicSitePricingfaqworkspaceMessages: MessageModule<PublicSitePricingfaqworkspaceMessages, "PublicSite.Pricing.faq.workspace"> = { namespace: "PublicSite.Pricing.faq.workspace" };
export const publicSitePricingfaqaddonsMessages: MessageModule<PublicSitePricingfaqaddonsMessages, "PublicSite.Pricing.faq.addons"> = { namespace: "PublicSite.Pricing.faq.addons" };
export const publicSitePricingfaqtrialMessages: MessageModule<PublicSitePricingfaqtrialMessages, "PublicSite.Pricing.faq.trial"> = { namespace: "PublicSite.Pricing.faq.trial" };
export const publicSitePricingfaqaccessMessages: MessageModule<PublicSitePricingfaqaccessMessages, "PublicSite.Pricing.faq.access"> = { namespace: "PublicSite.Pricing.faq.access" };
export const publicSitePricingfaqMessages: MessageModule<PublicSitePricingfaqMessages, "PublicSite.Pricing.faq"> = { namespace: "PublicSite.Pricing.faq" };
export const publicSitePricingMessages: MessageModule<PublicSitePricingMessages, "PublicSite.Pricing"> = { namespace: "PublicSite.Pricing" };
export const publicSiteSecuritymetaMessages: MessageModule<PublicSiteSecuritymetaMessages, "PublicSite.Security.meta"> = { namespace: "PublicSite.Security.meta" };
export const publicSiteSecuritycontrolspasswordsMessages: MessageModule<PublicSiteSecuritycontrolspasswordsMessages, "PublicSite.Security.controls.passwords"> = { namespace: "PublicSite.Security.controls.passwords" };
export const publicSiteSecuritycontrolspasskeysMessages: MessageModule<PublicSiteSecuritycontrolspasskeysMessages, "PublicSite.Security.controls.passkeys"> = { namespace: "PublicSite.Security.controls.passkeys" };
export const publicSiteSecuritycontrolssessionsMessages: MessageModule<PublicSiteSecuritycontrolssessionsMessages, "PublicSite.Security.controls.sessions"> = { namespace: "PublicSite.Security.controls.sessions" };
export const publicSiteSecuritycontrolsauthorizationMessages: MessageModule<PublicSiteSecuritycontrolsauthorizationMessages, "PublicSite.Security.controls.authorization"> = { namespace: "PublicSite.Security.controls.authorization" };
export const publicSiteSecuritycontrolscredentialsMessages: MessageModule<PublicSiteSecuritycontrolscredentialsMessages, "PublicSite.Security.controls.credentials"> = { namespace: "PublicSite.Security.controls.credentials" };
export const publicSiteSecuritycontrolsvalidationMessages: MessageModule<PublicSiteSecuritycontrolsvalidationMessages, "PublicSite.Security.controls.validation"> = { namespace: "PublicSite.Security.controls.validation" };
export const publicSiteSecuritycontrolsMessages: MessageModule<PublicSiteSecuritycontrolsMessages, "PublicSite.Security.controls"> = { namespace: "PublicSite.Security.controls" };
export const publicSiteSecuritystepsprepareMessages: MessageModule<PublicSiteSecuritystepsprepareMessages, "PublicSite.Security.steps.prepare"> = { namespace: "PublicSite.Security.steps.prepare" };
export const publicSiteSecuritystepssendMessages: MessageModule<PublicSiteSecuritystepssendMessages, "PublicSite.Security.steps.send"> = { namespace: "PublicSite.Security.steps.send" };
export const publicSiteSecuritystepscoordinateMessages: MessageModule<PublicSiteSecuritystepscoordinateMessages, "PublicSite.Security.steps.coordinate"> = { namespace: "PublicSite.Security.steps.coordinate" };
export const publicSiteSecuritystepsMessages: MessageModule<PublicSiteSecuritystepsMessages, "PublicSite.Security.steps"> = { namespace: "PublicSite.Security.steps" };
export const publicSiteSecurityresourcessourceMessages: MessageModule<PublicSiteSecurityresourcessourceMessages, "PublicSite.Security.resources.source"> = { namespace: "PublicSite.Security.resources.source" };
export const publicSiteSecurityresourcesauthMessages: MessageModule<PublicSiteSecurityresourcesauthMessages, "PublicSite.Security.resources.auth"> = { namespace: "PublicSite.Security.resources.auth" };
export const publicSiteSecurityresourcesmcpMessages: MessageModule<PublicSiteSecurityresourcesmcpMessages, "PublicSite.Security.resources.mcp"> = { namespace: "PublicSite.Security.resources.mcp" };
export const publicSiteSecurityresourcesprivacyMessages: MessageModule<PublicSiteSecurityresourcesprivacyMessages, "PublicSite.Security.resources.privacy"> = { namespace: "PublicSite.Security.resources.privacy" };
export const publicSiteSecurityresourcesMessages: MessageModule<PublicSiteSecurityresourcesMessages, "PublicSite.Security.resources"> = { namespace: "PublicSite.Security.resources" };
export const publicSiteSecurityMessages: MessageModule<PublicSiteSecurityMessages, "PublicSite.Security"> = { namespace: "PublicSite.Security" };
export const publicSiteSkillsmetaMessages: MessageModule<PublicSiteSkillsmetaMessages, "PublicSite.Skills.meta"> = { namespace: "PublicSite.Skills.meta" };
export const publicSiteSkillsMessages: MessageModule<PublicSiteSkillsMessages, "PublicSite.Skills"> = { namespace: "PublicSite.Skills" };
export const publicSiteStatusmetaMessages: MessageModule<PublicSiteStatusmetaMessages, "PublicSite.Status.meta"> = { namespace: "PublicSite.Status.meta" };
export const publicSiteStatusstepsretryMessages: MessageModule<PublicSiteStatusstepsretryMessages, "PublicSite.Status.steps.retry"> = { namespace: "PublicSite.Status.steps.retry" };
export const publicSiteStatusstepsaccessMessages: MessageModule<PublicSiteStatusstepsaccessMessages, "PublicSite.Status.steps.access"> = { namespace: "PublicSite.Status.steps.access" };
export const publicSiteStatusstepsreportMessages: MessageModule<PublicSiteStatusstepsreportMessages, "PublicSite.Status.steps.report"> = { namespace: "PublicSite.Status.steps.report" };
export const publicSiteStatusstepsMessages: MessageModule<PublicSiteStatusstepsMessages, "PublicSite.Status.steps"> = { namespace: "PublicSite.Status.steps" };
export const publicSiteStatusresourcesauthMessages: MessageModule<PublicSiteStatusresourcesauthMessages, "PublicSite.Status.resources.auth"> = { namespace: "PublicSite.Status.resources.auth" };
export const publicSiteStatusresourcesapiMessages: MessageModule<PublicSiteStatusresourcesapiMessages, "PublicSite.Status.resources.api"> = { namespace: "PublicSite.Status.resources.api" };
export const publicSiteStatusresourcescontactMessages: MessageModule<PublicSiteStatusresourcescontactMessages, "PublicSite.Status.resources.contact"> = { namespace: "PublicSite.Status.resources.contact" };
export const publicSiteStatusresourcessecurityMessages: MessageModule<PublicSiteStatusresourcessecurityMessages, "PublicSite.Status.resources.security"> = { namespace: "PublicSite.Status.resources.security" };
export const publicSiteStatusresourcesMessages: MessageModule<PublicSiteStatusresourcesMessages, "PublicSite.Status.resources"> = { namespace: "PublicSite.Status.resources" };
export const publicSiteStatusMessages: MessageModule<PublicSiteStatusMessages, "PublicSite.Status"> = { namespace: "PublicSite.Status" };
export const publicSiteSwaggermetaMessages: MessageModule<PublicSiteSwaggermetaMessages, "PublicSite.Swagger.meta"> = { namespace: "PublicSite.Swagger.meta" };
export const publicSiteSwaggerframeMessages: MessageModule<PublicSiteSwaggerframeMessages, "PublicSite.Swagger.frame"> = { namespace: "PublicSite.Swagger.frame" };
export const publicSiteSwaggerMessages: MessageModule<PublicSiteSwaggerMessages, "PublicSite.Swagger"> = { namespace: "PublicSite.Swagger" };
export const publicSiteMessages: MessageModule<PublicSiteMessages, "PublicSite"> = { namespace: "PublicSite" };
export const servermailOutboundMessages: MessageModule<ServermailOutboundMessages, "Server.mailOutbound"> = { namespace: "Server.mailOutbound" };
export const serverMessages: MessageModule<ServerMessages, "Server"> = { namespace: "Server" };

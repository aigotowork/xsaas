# Applications

Each application selects shared domain capabilities and owns its identity, configuration, content, host, browser entrypoints and generated consumers. Select the target explicitly through [the application launcher](../packages/tooling/src/application/README.md).

| Application | Composition |
| --- | --- |
| [starter](starter/README.md) | Complete SaaS product, account workspace and management console; retains the existing migration history and deployment identities. |
| [example](example/README.md) | Independent publication library using the native shared content service, its own typed operation and the same client/Admin composition boundaries. |
| [fieldnotes](fieldnotes/README.md) | Independent notes application with browser-only composition, its own migration history and local-only resources. |

Shared implementations live in [packages](../packages/README.md). Read [the composition model](../docs/development/application-composition/README.md) before adding an application or changing a shared boundary.

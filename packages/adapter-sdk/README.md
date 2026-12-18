# Jarvoss adapter SDK

Build an adapter for Jarvoss: a small HTTP service over your own API that publishes typed operations. No dependencies. MIT licence.

Install from GitHub with `npm install github:AiBadgr/sdk`.

```js
const { defineAdapter, createServer, runChecks } = require("@jarvoss/adapter-sdk");

const adapter = defineAdapter({
  name: "My catalogue", version: "1.0.0",
  operations: [{
    id: "search", kind: "read", method: "GET", path: "/search",
    input: { type: "object", required: ["query"], properties: { query: { type: "string", max: 120 } } },
    output: ["items"], permissions: ["catalogue.read"], presentation: "cards",
    examples: [{ query: "photography" }],
    handler: ({ query }) => ({ items: [], ui: undefined }),
  }],
});
runChecks(adapter).then(console.log);                       // manifest, permissions, examples, invalid input
createServer(adapter, { authenticate: (token) => token === process.env.MY_TOKEN }).listen(4010);
```

1. **Build** with the [Jarvoss developer guide](https://jarvoss.com/solutions/developers) and the example above. An operation is `read` (only looks) or `write` (changes something, so a person always approves it; add `verify`).
2. **Validate locally** with `runChecks`. It checks the manifest, declared permissions, that each example runs and answers validly, and that invalid input is rejected.
3. **Submit** through the repository's normal review.
4. **Register**: an administrator opens Settings > Connections > Provider APIs, enters the address and token, ticks the operations to enable and grants the permissions by name.
5. Ask for it in Chat. Jarvoss validates inputs and answers again, asks for approval before any write, and shows your `ui` (cards, table, plan, form or actions) with its own components.

Results may carry `ui` data only, never markup or code. Buttons may only name your own `provider_api.read` or `provider_api.call` operations. A working example is in [Jarvoss integrations](https://github.com/AiBadgr/integrations/tree/main/examples/adapters/catalogue-search).

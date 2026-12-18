# Jarvoss integrations

The catalogue adapter exposes a read and an approval-gated enquiry operation. The SDK in `packages/adapter-sdk` is generated from the same source as the standalone SDK repository, so the example runs without installing dependencies.

Set `EXAMPLE_ADAPTER_TOKEN` to a secret of your choice, then run:

```sh
node examples/adapters/catalogue-search/serve.js
```

The example binds to loopback. Connect from a local Jarvoss instance using the same token. See [Connections](https://jarvoss.com/docs/connections).

# Jarvoss integrations

The catalogue adapter exposes a read and an approval-gated enquiry operation. The example uses the public [adapter SDK](https://github.com/Jarvoss-OS/sdk), the same package production Jarvoss installs. Run `npm install` first to fetch it.

Set `EXAMPLE_ADAPTER_TOKEN` to a secret of your choice, then run:

```sh
node examples/adapters/catalogue-search/serve.js
```

The example binds to loopback. Connect from a local Jarvoss instance using the same token. See [Connections](https://jarvoss.com/docs/connections).

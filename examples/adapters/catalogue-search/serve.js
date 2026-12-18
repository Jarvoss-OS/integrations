"use strict";
// Serves the example adapter locally. The token is read from EXAMPLE_ADAPTER_TOKEN; there is no default, so nothing is exposed unauthenticated.
const { createServer } = require("../../../packages/adapter-sdk");
const { catalogueAdapter } = require("./index");
const token = process.env.EXAMPLE_ADAPTER_TOKEN;
if (!token) { console.error("Set EXAMPLE_ADAPTER_TOKEN to a secret of your choice, then start again."); process.exit(1); }
createServer(catalogueAdapter(), { authenticate: (t) => t === token }).listen(Number(process.env.PORT) || 4010, "127.0.0.1", () => console.log("Example adapter listening on http://127.0.0.1:" + (Number(process.env.PORT) || 4010)));

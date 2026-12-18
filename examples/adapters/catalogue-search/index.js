"use strict";
// Example Jarvoss adapter: search an external catalogue and send an enquiry about an item.
// A catalogue can hold products, services, people, jobs, events or equipment: nothing here depends on an industry.
// Run it: node examples/adapters/catalogue-search/serve.js   (then connect http://127.0.0.1:4010 in Jarvoss Settings > Connections > Provider APIs)
const { defineAdapter } = require("../../../packages/adapter-sdk");

const CATALOGUE = [
  { id: "c1", title: "Wedding photography, full day", kind: "service", region: "Brisbane", price: 3000 },
  { id: "c2", title: "Marquee hire, 100 guests", kind: "equipment", region: "Brisbane", price: 1800 },
  { id: "c3", title: "Carpenter, 2 week contract", kind: "job", region: "Gold Coast", price: 4200 },
  { id: "c4", title: "Brand video editor", kind: "service", region: "Remote", price: 900 },
];

/** `store` holds enquiries; each Idempotency-Key creates at most one, so a retried call cannot send a second enquiry. */
function catalogueAdapter({ store = new Map() } = {}) {
  return defineAdapter({
    name: "Example catalogue",
    version: "1.0.0",
    operations: [
      {
        id: "search", title: "Search the catalogue", summary: "Find items by words in their title.", kind: "read", method: "GET", path: "/search",
        input: { type: "object", required: ["query"], properties: { query: { type: "string", max: 120 }, region: { type: "string", max: 60 } } },
        output: ["items", "count"], permissions: ["catalogue.read"], presentation: "cards",
        examples: [{ query: "photography" }],
        handler: ({ query, region }) => {
          const words = query.toLowerCase().split(/\s+/).filter(Boolean);
          const items = CATALOGUE.filter((c) => words.every((w) => c.title.toLowerCase().includes(w)) && (!region || c.region.toLowerCase() === region.toLowerCase()));
          return {
            items, count: items.length,
            ui: items.length ? { type: "cards", title: `Catalogue results for "${query}"`, items: items.map((c) => ({ title: c.title, subtitle: `${c.kind} · ${c.region}`, fields: { Price: `$${c.price}` },
              // A button. Jarvoss sets the provider, shows the person what it will do and asks for approval before anything is sent.
              action: { id: `enquire-${c.id}`, label: "Send an enquiry", capability: "provider_api.call", input: { operation: "send_enquiry", arguments: { item_id: c.id, message: `I am interested in "${c.title}".` }, summary: `Send an enquiry about ${c.title}` } } })) } : undefined,
          };
        },
      },
      {
        id: "send_enquiry", title: "Send an enquiry about an item", summary: "Contacts the catalogue owner. Changes something outside Jarvoss, so a person approves it first.", kind: "write", method: "POST", path: "/enquiries",
        input: { type: "object", required: ["item_id", "message"], properties: { item_id: { type: "string", max: 40 }, message: { type: "string", max: 1000 } } },
        output: ["enquiry_id", "status"], permissions: ["catalogue.enquire"], verify: "GET /search is unchanged; the enquiry id is returned and status is received",
        examples: [{ item_id: "c1", message: "Is 12 June available?" }],
        handler: ({ item_id, message }, { idempotencyKey }) => {
          if (!CATALOGUE.some((c) => c.id === item_id)) throw Object.assign(new Error("unknown item"), { status: 400 });
          const key = idempotencyKey || `${item_id}:${message}`;
          if (!store.has(key)) store.set(key, { enquiry_id: `enq-${store.size + 1}`, status: "received", item_id, message });
          const e = store.get(key);
          return { enquiry_id: e.enquiry_id, status: e.status };
        },
      },
    ],
  });
}
module.exports = { catalogueAdapter, CATALOGUE };

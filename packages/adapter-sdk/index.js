"use strict";
// Jarvoss adapter SDK. No dependencies. An adapter is a small HTTP service that publishes a manifest of typed operations at
// /.well-known/jarvoss-capabilities and answers each operation with JSON. Jarvoss validates everything again on its side:
// these helpers let you find the same problems on your own machine first. Nothing here runs inside Jarvoss.

const MANIFEST_PATH = "/.well-known/jarvoss-capabilities";
const PRESENTATIONS = ["cards", "table", "plan", "form", "actions"];
const TYPES = ["string", "number", "integer", "boolean", "array", "object"];
const PERMISSION = /^[a-z][a-z0-9_.:-]{1,59}$/;
const isObj = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const typeOk = (t, v) => (t === "array" ? Array.isArray(v) : t === "object" ? isObj(v) : t === "integer" ? Number.isInteger(v) : typeof v === t);

/** Problems with a value against the small input schema Jarvoss supports (empty list = valid). Unknown parameters are rejected, as Jarvoss does. */
function validateInput(schema, value) {
  if (!isObj(value)) return ["input must be an object"];
  const errs = [];
  for (const k of schema.required || []) if (value[k] === undefined || value[k] === null || value[k] === "") errs.push(`${k} is required`);
  for (const [k, v] of Object.entries(value)) {
    const p = (schema.properties || {})[k];
    if (!p) { errs.push(`${k} is not a known parameter`); continue; }
    if (v === undefined || v === null) continue;
    if (!typeOk(p.type, v)) { errs.push(`${k} must be ${p.type}`); continue; }
    if (p.enum && !p.enum.includes(v)) errs.push(`${k} must be one of ${p.enum.join(", ")}`);
    if (typeof v === "string" && p.max && v.length > p.max) errs.push(`${k} is longer than ${p.max} characters`);
    if (typeof v === "number" && p.max !== undefined && v > p.max) errs.push(`${k} must be at most ${p.max}`);
    if (typeof v === "number" && p.min !== undefined && v < p.min) errs.push(`${k} must be at least ${p.min}`);
  }
  return errs;
}

/** Problems with a manifest (empty list = Jarvoss will accept it). */
function validateManifest(m) {
  const errs = [], bad = (s) => errs.push(s);
  if (!isObj(m) || !Array.isArray(m.operations)) return ["the manifest must be an object with an operations list"];
  if (!m.operations.length || m.operations.length > 40) bad("list 1 to 40 operations");
  if (m.version !== undefined && !/^\d+\.\d+\.\d+$/.test(String(m.version))) bad("version must look like 1.0.0");
  const seen = new Set();
  for (const o of m.operations) {
    const id = o && o.id;
    if (typeof id !== "string" || !/^[a-z][a-z0-9_]{1,59}$/.test(id)) { bad("each operation needs an id of lowercase letters, digits and underscores"); continue; }
    if (seen.has(id)) bad(`${id}: listed twice`); seen.add(id);
    if (!["read", "write"].includes(o.kind)) bad(`${id}: kind must be read or write`);
    if (!["GET", "POST", "PUT", "PATCH"].includes(o.method)) bad(`${id}: method must be GET, POST, PUT or PATCH`);
    if (o.kind === "read" && o.method !== "GET") bad(`${id}: a read operation must use GET`);
    if (o.kind === "write" && o.method === "GET") bad(`${id}: a write operation cannot use GET`);
    if (typeof o.path !== "string" || !/^\/[A-Za-z0-9_\-./{}]*$/.test(o.path) || o.path.includes("..") || o.path.includes("//")) bad(`${id}: path must start with / and use only letters, digits, - _ . and {name}`);
    const props = (o.input && o.input.properties) || {}, required = (o.input && o.input.required) || [];
    for (const [k, p] of Object.entries(props)) if (!/^[A-Za-z][A-Za-z0-9_]{0,59}$/.test(k) || !p || !TYPES.includes(p.type)) bad(`${id}: parameter ${k} needs a name and a type (${TYPES.join(", ")})`);
    for (const k of required) if (!props[k]) bad(`${id}: required parameter ${k} is not declared`);
    for (const mm of String(o.path).matchAll(/\{([^}]*)\}/g)) if (!props[mm[1]] || !required.includes(mm[1]) || !["string", "number", "integer"].includes(props[mm[1]].type)) bad(`${id}: {${mm[1]}} in the path must be a required string, number or integer parameter`);
    if (o.permissions !== undefined && (!Array.isArray(o.permissions) || o.permissions.length > 10 || o.permissions.some((x) => typeof x !== "string" || !PERMISSION.test(x)))) bad(`${id}: permissions must be up to 10 names of lowercase letters, digits and . _ : -`);
    if (o.presentation !== undefined && !PRESENTATIONS.includes(o.presentation)) bad(`${id}: presentation must be one of ${PRESENTATIONS.join(", ")}`);
  }
  return errs;
}

/** Problems with the optional structured `ui` of an answer (shape only: Jarvoss also checks that any capability an action names exists, and applies its approvals). */
function validateUi(ui) {
  const errs = [], bad = (s) => errs.push(s);
  if (!isObj(ui) || !PRESENTATIONS.includes(ui.type)) return [`ui.type must be one of ${PRESENTATIONS.join(", ")}`];
  const list = (v, max, what) => { if (!Array.isArray(v) || !v.length || v.length > max) { bad(`${what} must list 1 to ${max} entries`); return []; } return v; };
  const act = (a) => { if (!isObj(a) || !a.id || !a.label || typeof a.capability !== "string") bad("an action needs an id, a label and a capability"); else if (!/^provider_api\.(read|call)$/.test(a.capability)) bad("an adapter's action may only use provider_api.read or provider_api.call (its own operations); Jarvoss fills in the provider"); else if (JSON.stringify(a.input || {}).includes("{{")) bad("action input cannot contain template text"); };
  const link = (l) => { if (!isObj(l) || !l.label || !(/^https:\/\/\S+$/i.test(l.href || "") || /^#[a-z][a-z0-9/_-]*$/i.test(l.href || ""))) bad("a link must be an https address or a Jarvoss screen"); };
  if (ui.type === "cards") list(ui.items, 30, "cards").forEach((c) => { if (!isObj(c) || !c.title) bad("each card needs a title"); else { if (c.link) link(c.link); if (c.action) act(c.action); } });
  if (ui.type === "table") { const cols = list(ui.columns, 8, "columns"); list(ui.rows, 50, "rows").forEach((r) => { if (!Array.isArray(r) || r.length !== cols.length) bad("every row must have one value per column"); }); }
  if (ui.type === "plan") { if (!ui.title) bad("a plan needs a title"); list(ui.items, 30, "plan items").forEach((i) => { if (!isObj(i) || !i.label) bad("each plan item needs a label"); else if (i.amount !== undefined && !Number.isFinite(i.amount)) bad("a plan amount must be a number"); }); (ui.actions || []).forEach(act); }
  if (ui.type === "form") { if (!ui.title) bad("a form needs a title"); list(ui.fields, 12, "form fields").forEach((f) => { if (!isObj(f) || !/^[a-z][a-z0-9_]{0,39}$/i.test(f.name || "")) bad("each form field needs a name"); }); act(ui.submit); }
  if (ui.type === "actions") list(ui.actions, 6, "actions").forEach(act);
  return errs;
}

/** Problems with one operation's answer: the declared output keys must be present, and `ui` (if any) must be valid and match the declared presentation. */
function validateResult(op, body) {
  if (!isObj(body)) return ["the answer must be a JSON object"];
  const errs = (op.output || []).filter((k) => body[k] === undefined).map((k) => `the answer is missing ${k}`);
  if (body.ui !== undefined) { errs.push(...validateUi(body.ui)); if (op.presentation && body.ui && body.ui.type !== op.presentation) errs.push(`ui is ${body.ui.type} but ${op.id} declares ${op.presentation}`); }
  return errs;
}

/**
 * Describe an adapter. Each operation is a manifest entry plus a `handler(input, { permissions })` and optional `examples` (sample inputs used by `runChecks`).
 * Returns { manifest, call(operationId, input) } where call validates input and output exactly as Jarvoss will.
 */
function defineAdapter({ name, version = "1.0.0", operations }) {
  const entries = operations.map(({ handler, examples, ...manifest }) => ({ manifest, handler, examples: examples || [] }));
  const manifest = { name, version, operations: entries.map((e) => e.manifest) };
  const problems = validateManifest(manifest);
  if (problems.length) throw new Error(`Invalid adapter manifest: ${problems.join("; ")}`);
  async function call(id, input, { idempotencyKey } = {}) {
    const e = entries.find((x) => x.manifest.id === id);
    if (!e) throw Object.assign(new Error(`unknown operation ${id}`), { status: 404 });
    const errs = validateInput(e.manifest.input || { properties: {} }, input);
    if (errs.length) throw Object.assign(new Error(errs.join("; ")), { status: 400 });
    const body = await e.handler(input, { permissions: e.manifest.permissions || [], idempotencyKey });
    const out = validateResult(e.manifest, body);
    if (out.length) throw Object.assign(new Error(`the adapter's own answer is not valid: ${out.join("; ")}`), { status: 500 });
    return body;
  }
  return { manifest, call, entries };
}

/** A ready HTTP server for an adapter (Node's http module). `authenticate(token)` decides who may call; Jarvoss sends a bearer token. Call `.listen(port)`. */
function createServer(adapter, { authenticate }) {
  const http = require("node:http");
  return http.createServer(async (req, res) => {
    const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    try {
      const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
      if (!token || !(await authenticate(token))) return send(401, { error: "unauthorised" });
      const url = new URL(req.url, "http://adapter");
      if (url.pathname === MANIFEST_PATH) return send(200, adapter.manifest);
      for (const { manifest: op } of adapter.entries) {
        const names = [], pattern = new RegExp("^" + op.path.replace(/\{([^}]*)\}/g, (_m, k) => { names.push(k); return "([^/]+)"; }) + "$");
        const m = pattern.exec(url.pathname);
        if (!m || req.method !== op.method) continue;
        let input = Object.fromEntries(url.searchParams);
        for (const [k, p] of Object.entries((op.input && op.input.properties) || {})) if (input[k] !== undefined && (p.type === "number" || p.type === "integer")) input[k] = Number(input[k]);
        if (op.method !== "GET") { let raw = ""; for await (const c of req) raw += c; input = raw ? JSON.parse(raw) : {}; }
        names.forEach((k, i) => { input[k] = decodeURIComponent(m[i + 1]); });
        return send(200, await adapter.call(op.id, input, { idempotencyKey: req.headers["idempotency-key"] }));
      }
      return send(404, { error: "not found" });
    } catch (e) { return send(e.status || 500, { error: String(e.message || e).slice(0, 300) }); }
  });
}

/** Local checks: manifest, permissions declared, and every example executes and returns a valid answer. Returns [{ check, ok, detail }]. Run it in your own tests. */
async function runChecks(adapter) {
  const out = [], add = (check, ok, detail = "") => out.push({ check, ok, detail });
  const problems = validateManifest(adapter.manifest);
  add("manifest is valid", !problems.length, problems.join("; "));
  for (const { manifest: op, examples } of adapter.entries) {
    add(`${op.id}: declares the permissions it needs`, Array.isArray(op.permissions) && op.permissions.length > 0, "list at least one permission, for example catalogue.read");
    if (op.kind === "write") add(`${op.id}: says how success is verified`, typeof op.verify === "string" && op.verify.length > 0, "writes should declare `verify`");
    add(`${op.id}: has an example input`, examples.length > 0, "add examples so the check can run it");
    for (const [i, input] of examples.entries()) { try { await adapter.call(op.id, input); add(`${op.id}: example ${i + 1} runs and answers validly`, true); } catch (e) { add(`${op.id}: example ${i + 1} runs and answers validly`, false, e.message); } }
    add(`${op.id}: rejects invalid input`, await adapter.call(op.id, { __invalid__: true }).then(() => false, () => true));
  }
  return out;
}

// ---- Contribution manifests -------------------------------------------------------------------------------------------------------------------------
// A contribution is a declaration (JSON), never code that runs inside Jarvoss. One manifest per submission, validated here and again by the catalogue.
// Nothing in a contribution installs itself or grants itself a permission: a workspace administrator reads what it asks for and decides.
const CONTRIBUTION_KINDS = ["app", "mcp", "skill", "employee", "automation", "computer"];
const CONTRIBUTION_LICENCES = ["MIT", "Apache-2.0", "BSD-3-Clause", "ISC", "MPL-2.0"];
const CONTRIBUTION_ID = /^[a-z][a-z0-9-]{2,59}$/;
const SEMVER = /^\d+\.\d+\.\d+$/;
const FORBIDDEN_KEYS = ["auto_install", "autoinstall", "grant", "grants", "approve", "approved", "install_script", "postinstall", "eval", "exec", "shell"];
const SECRET_TEXT = /(sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[abp]-[A-Za-z0-9-]{10,}|(?:password|secret|token|api[_-]?key)\s*[:=]\s*\S{6,})/i;
const CAPABILITY_ID = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_.]*$/;
const httpsUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" && !x.username && !x.password; } catch { return false; } };
const walk = (v, visit, path = "", depth = 0) => {
  if (depth > 8) return visit(path, "depth");
  if (Array.isArray(v)) v.forEach((x, i) => walk(x, visit, `${path}[${i}]`, depth + 1));
  else if (isObj(v)) for (const [k, x] of Object.entries(v)) { visit(`${path}.${k}`, "key", k); walk(x, visit, `${path}.${k}`, depth + 1); }
  else if (typeof v === "string") visit(path, "text", v);
};

/** Problems with a contribution manifest (an empty list means it is acceptable for review). Pure: no network, no files. */
function validateContribution(m) {
  const problems = [];
  const add = (t) => problems.push(t);
  if (!isObj(m)) return ["The manifest must be a JSON object"];
  const allowed = ["kind", "id", "title", "summary", "version", "license", "author", "homepage", "permissions", "capabilities", "requires", "source", "definition", "instructions", "platforms"];
  for (const k of Object.keys(m)) if (!allowed.includes(k)) add(`Unknown field "${k}"`);
  if (!CONTRIBUTION_KINDS.includes(m.kind)) add(`kind must be one of ${CONTRIBUTION_KINDS.join(", ")}`);
  if (typeof m.id !== "string" || !CONTRIBUTION_ID.test(m.id)) add("id must be 3 to 60 lowercase letters, digits or hyphens, starting with a letter");
  if (typeof m.title !== "string" || m.title.length < 3 || m.title.length > 80) add("title must be 3 to 80 characters");
  if (typeof m.summary !== "string" || m.summary.length < 10 || m.summary.length > 300) add("summary must be 10 to 300 characters");
  if (typeof m.version !== "string" || !SEMVER.test(m.version)) add("version must be semantic (1.2.3)");
  if (!CONTRIBUTION_LICENCES.includes(m.license)) add(`license must be one of ${CONTRIBUTION_LICENCES.join(", ")}`);
  if (m.homepage !== undefined && !httpsUrl(m.homepage)) add("homepage must be an https URL");
  if (m.author !== undefined && (typeof m.author !== "string" || m.author.length > 80)) add("author must be text of at most 80 characters");
  for (const field of ["permissions", "capabilities"]) {
    if (m[field] === undefined) continue;
    const pattern = field === "permissions" ? PERMISSION : CAPABILITY_ID;
    if (!Array.isArray(m[field]) || m[field].length > 30 || m[field].some((x) => typeof x !== "string" || !pattern.test(x))) add(`${field} must be a list of at most 30 valid identifiers`);
  }
  if (["skill", "employee", "automation", "app", "mcp", "computer"].includes(m.kind) && !Array.isArray(m.permissions)) add("permissions must be declared, even if the list is empty");
  if (m.kind === "skill" && (typeof m.instructions !== "string" || m.instructions.length < 20 || m.instructions.length > 8000)) add("a skill needs instructions of 20 to 8000 characters");
  if ((m.kind === "employee" || m.kind === "automation") && !isObj(m.definition)) add(`a ${m.kind} needs a definition object`);
  if (m.kind === "mcp") {
    const src = m.source;
    if (!isObj(src) || !["remote", "local"].includes(src.type)) add("an mcp contribution needs source.type of remote or local");
    else if (src.type === "remote" && !httpsUrl(src.url)) add("a remote MCP server must have an https url");
    else if (src.type === "local" && (typeof src.package !== "string" || !/^(@[a-z0-9-]+\/)?[a-z0-9._-]+$/.test(src.package))) add("a local MCP server must name a published package; it is never run without a person's approval");
  }
  if (m.kind === "computer" && (!Array.isArray(m.platforms) || !m.platforms.length || m.platforms.some((p) => !["darwin", "win32", "linux"].includes(p)))) add("a computer contribution must list its platforms");
  if (m.requires !== undefined && (!Array.isArray(m.requires) || m.requires.length > 20 || m.requires.some((x) => typeof x !== "string" || x.length > 60))) add("requires must be a short list of connection names");
  walk(m, (where, type, value) => {
    if (type === "depth") add(`${where || "manifest"} is nested too deeply`);
    else if (type === "key" && FORBIDDEN_KEYS.includes(String(value).toLowerCase())) add(`${where}: a contribution cannot install itself, approve actions or run commands`);
    else if (type === "text" && SECRET_TEXT.test(value)) add(`${where}: looks like a credential. Remove it`);
    else if (type === "text" && value.length > 8000) add(`${where} is too long`);
  });
  return problems;
}

module.exports = { CONTRIBUTION_KINDS, CONTRIBUTION_LICENCES, validateContribution, MANIFEST_PATH, PRESENTATIONS, validateManifest, validateInput, validateUi, validateResult, defineAdapter, createServer, runChecks };

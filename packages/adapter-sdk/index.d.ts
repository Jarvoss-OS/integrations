export const MANIFEST_PATH: string;
export const PRESENTATIONS: readonly ["cards", "table", "plan", "form", "actions"];
export type Presentation = (typeof PRESENTATIONS)[number];
export type Prop = { type: "string" | "number" | "integer" | "boolean" | "array" | "object"; enum?: string[]; max?: number; min?: number; description?: string; items?: { type: string } };
export type Operation = {
  id: string; title?: string; summary?: string;
  /** read: only looks things up. write: changes something at your service, so Jarvoss always asks a person first. */
  kind: "read" | "write"; method: "GET" | "POST" | "PUT" | "PATCH"; path: string;
  input: { type: "object"; required?: string[]; properties: Record<string, Prop> };
  /** Keys every answer must contain. */
  output: string[];
  /** What the workspace administrator must grant for this operation to be usable. */
  permissions?: string[];
  presentation?: Presentation;
  /** How success of a write can be confirmed. */
  verify?: string;
};
export type Manifest = { name: string; version?: string; operations: Operation[] };
export type OperationDefinition = Operation & { handler: (input: any, ctx: { permissions: string[]; idempotencyKey?: string }) => Promise<Record<string, any>> | Record<string, any>; examples?: Record<string, any>[] };
export type Adapter = { manifest: Manifest; call(operationId: string, input: any, opts?: { idempotencyKey?: string }): Promise<Record<string, any>>; entries: any[] };
export function validateManifest(m: unknown): string[];
export function validateInput(schema: Operation["input"], value: unknown): string[];
export function validateUi(ui: unknown): string[];
export function validateResult(op: Operation, body: unknown): string[];
export function defineAdapter(def: { name: string; version?: string; operations: OperationDefinition[] }): Adapter;
export function createServer(adapter: Adapter, opts: { authenticate: (token: string) => boolean | Promise<boolean> }): import("node:http").Server;
export function runChecks(adapter: Adapter): Promise<{ check: string; ok: boolean; detail: string }[]>;
export const CONTRIBUTION_KINDS: readonly ["app", "mcp", "skill", "employee", "automation", "computer"];
export const CONTRIBUTION_LICENCES: readonly string[];
export type Contribution = { kind: (typeof CONTRIBUTION_KINDS)[number]; id: string; title: string; summary: string; version: string; license: string; author?: string; homepage?: string; permissions?: string[]; capabilities?: string[]; requires?: string[]; source?: Record<string, any>; definition?: Record<string, any>; instructions?: string; platforms?: string[] };
/** Problems with a contribution manifest; an empty list means it is ready for review. */
export function validateContribution(m: unknown): string[];

/**
 * Layer 5 App: Device Manager (Endpoints, Pairing Approvals, Key Revocation & Device Trust Ledger)
 * Strictly respects Core Purity: uses only opaque IDs, `@alias` handles, cryptographic DIDs/public keys,
 * and coarse platform/form-factor hints — zero statutory or personal-identity constructs.
 */

import { IntentValidationError, defineAppHandler, type IntentGuardContext } from "../kernel/engine";
import {
  isValidEncryptionPubKeyFormat,
  isValidSigningPubKeyFormat,
  normalizeHandle,
  parseHandleSet,
} from "../kernel/identity";
import {
  defineApp,
  defineEntity,
  defineIntent,
  defineRegister,
  defineShell,
  type EntityRecord,
  type RegisterEntry,
  type RegisterRow,
} from "../kernel/ir";
import { defineAppPackage } from "../kernel/registry";

export const FORM_FACTORS = ["desktop", "mobile", "tablet", "pwa", "cli", "bridge"] as const;
export const TRUST_STATUSES = ["trusted", "pending", "revoked"] as const;
export const AUTH_METHODS = ["webcrypto", "passkey", "paired", "token"] as const;

export const devicesApp = defineApp({
  id: "devices",
  version: "1.0.0",
  label: "Device Manager",
  description:
    "Multi-device @handle key authorization, pairing approvals, live device session management, and one-click endpoint revocation.",
  category: "addon",
  scope: {
    claimedShells: ["devices"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/devices-ui.js",
  entities: [
    defineEntity({
      id: "devices.endpoint",
      label: "Endpoint",
      pluralLabel: "Endpoints",
      description: "An authorized, pending, or revoked browser/CLI device endpoint bound to an @handle.",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      titleField: "alias",
      viewMode: "cards",
      fields: [
        {
          name: "ownerAlias",
          label: "Owner Handle",
          type: "string",
          required: true,
          placeholder: "@steward",
        },
        {
          name: "deviceDid",
          label: "Device DID",
          type: "string",
          required: true,
          placeholder: "did:key:zDnae...",
        },
        {
          name: "signingPubKey",
          label: "Signing Key (ECDSA P-256)",
          type: "string",
          placeholder: "p256_...",
        },
        {
          name: "encryptionPubKey",
          label: "Encryption Key (ECDH P-256)",
          type: "string",
          placeholder: "ep256_...",
        },
        {
          name: "platformLabel",
          label: "Platform & Client",
          type: "string",
          placeholder: "Windows · Chrome",
        },
        {
          name: "formFactor",
          label: "Form Factor",
          type: "enum",
          options: [...FORM_FACTORS],
          defaultValue: "desktop",
        },
        {
          name: "trustStatus",
          label: "Trust Status",
          type: "enum",
          options: [...TRUST_STATUSES],
          defaultValue: "trusted",
        },
        {
          name: "authMethod",
          label: "Auth Method",
          type: "enum",
          options: [...AUTH_METHODS],
          defaultValue: "webcrypto",
        },
        {
          name: "passkeyCredId",
          label: "Passkey Credential ID",
          type: "string",
          placeholder: "Optional Base64URL credential ID",
        },
        {
          name: "approvedByAlias",
          label: "Approved By",
          type: "string",
        },
        {
          name: "revokedReason",
          label: "Revoke Reason",
          type: "string",
        },
        {
          name: "notes",
          label: "Notes",
          type: "text",
        },
      ],
      listColumns: [
        { field: "alias", label: "Endpoint", format: "text" },
        { field: "ownerAlias", label: "Owner Handle", format: "text" },
        { field: "platformLabel", label: "Platform", format: "text" },
        { field: "formFactor", label: "Form Factor", format: "badge" },
        { field: "trustStatus", label: "Trust", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "devices.registerDevice",
      label: "Register Device",
      description:
        "Register or update a browser, mobile, or CLI device endpoint and bind its signing and encryption public keys to an @handle.",
      category: "entity",
      targetEntityId: "devices.endpoint",
      summaryTemplate: "Registered {formFactor} endpoint {alias} for {ownerAlias} ({trustStatus})",
      fields: [
        {
          name: "alias",
          label: "Endpoint Handle",
          type: "string",
          required: true,
          placeholder: "@workstation-chrome",
        },
        {
          name: "ownerAlias",
          label: "Owner Handle",
          type: "string",
          required: true,
          placeholder: "@steward",
        },
        {
          name: "deviceDid",
          label: "Device DID",
          type: "string",
          required: true,
          placeholder: "did:key:zDnae...",
        },
        {
          name: "signingPubKey",
          label: "Signing Key (ECDSA P-256)",
          type: "string",
          placeholder: "p256_...",
        },
        {
          name: "encryptionPubKey",
          label: "Encryption Key (ECDH P-256)",
          type: "string",
          placeholder: "ep256_...",
        },
        {
          name: "platformLabel",
          label: "Platform & Client",
          type: "string",
          placeholder: "Windows · Chrome",
        },
        {
          name: "formFactor",
          label: "Form Factor",
          type: "enum",
          required: true,
          options: [...FORM_FACTORS],
          defaultValue: "desktop",
        },
        {
          name: "trustStatus",
          label: "Initial Trust",
          type: "enum",
          required: true,
          options: ["trusted", "pending"],
          defaultValue: "trusted",
        },
        {
          name: "authMethod",
          label: "Auth Method",
          type: "enum",
          options: [...AUTH_METHODS],
          defaultValue: "webcrypto",
        },
        {
          name: "passkeyCredId",
          label: "Passkey Credential ID",
          type: "string",
          placeholder: "Optional Base64URL credential ID",
        },
        {
          name: "notes",
          label: "Notes",
          type: "text",
          placeholder: "Optional endpoint context",
        },
      ],
    }),
    defineIntent({
      id: "devices.approveDevice",
      label: "Approve Device",
      description: "Approve a pending or previously revoked device endpoint so its keys are trusted for its @handle.",
      category: "entity",
      targetEntityId: "devices.endpoint",
      summaryTemplate: "Approved device endpoint {endpointId}",
      fields: [
        {
          name: "endpointId",
          label: "Endpoint",
          type: "ref",
          refEntity: "devices.endpoint",
          required: true,
        },
        {
          name: "alias",
          label: "Updated Endpoint Handle",
          type: "string",
          placeholder: "Optional new @endpoint-handle",
        },
        {
          name: "notes",
          label: "Approval Note",
          type: "text",
          placeholder: "Verified out-of-band pairing",
        },
      ],
    }),
    defineIntent({
      id: "devices.updateDevice",
      label: "Update Device",
      description: "Update an endpoint's handle, platform label, form factor, passkey reference, or notes.",
      category: "entity",
      feedVisibility: "quiet",
      targetEntityId: "devices.endpoint",
      summaryTemplate: "Updated device endpoint {alias}",
      fields: [
        {
          name: "endpointId",
          label: "Endpoint",
          type: "ref",
          refEntity: "devices.endpoint",
          required: true,
        },
        {
          name: "alias",
          label: "Endpoint Handle",
          type: "string",
          required: true,
        },
        {
          name: "platformLabel",
          label: "Platform & Client",
          type: "string",
        },
        {
          name: "formFactor",
          label: "Form Factor",
          type: "enum",
          options: [...FORM_FACTORS],
        },
        {
          name: "authMethod",
          label: "Auth Method",
          type: "enum",
          options: [...AUTH_METHODS],
        },
        {
          name: "passkeyCredId",
          label: "Passkey Credential ID",
          type: "string",
        },
        {
          name: "notes",
          label: "Notes",
          type: "text",
        },
      ],
    }),
    defineIntent({
      id: "devices.revokeDevice",
      label: "Revoke Device",
      description:
        "Revoke a lost, retired, or untrusted device endpoint — blocking its signing key, capability grants, E2EE delivery, and active sessions.",
      category: "entity",
      targetEntityId: "devices.endpoint",
      summaryTemplate: "Revoked device endpoint {endpointId}",
      fields: [
        {
          name: "endpointId",
          label: "Endpoint",
          type: "ref",
          refEntity: "devices.endpoint",
          required: true,
        },
        {
          name: "revokedReason",
          label: "Reason",
          type: "string",
          placeholder: "Retired laptop / rotated browser profile",
        },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "devices.endpointLedger",
      label: "Device Trust Ledger",
      description:
        "Deterministic multi-device trust posture, active E2EE key count, and pending/revoked endpoints per @handle.",
      columns: [
        { key: "ownerAlias", label: "Owner Handle", format: "text" },
        { key: "trustedCount", label: "Trusted", format: "number" },
        { key: "pendingCount", label: "Pending", format: "number" },
        { key: "revokedCount", label: "Revoked", format: "number" },
        { key: "e2eeReadyCount", label: "E2EE Keys", format: "number" },
        { key: "posture", label: "Posture", format: "badge" },
      ],
    }),
  ],
  shells: [
    defineShell({
      id: "devices",
      label: "Device Manager",
      tagline: "This device, your trusted devices, pairing approvals & live sessions",
      priority: 30,
      accent: "#0f766e",
      accentDark: "#2dd4bf",
      claimedEntities: ["devices.endpoint"],
      onboarding: {
        headline: "Quick start: bind your @handle & endpoint",
        milestones: [
          {
            id: "claim-handle",
            label: "Claim your @handle",
            hint: "Choose a short handle to sign actions across devices.",
            source: "handleClaimed",
            action: "join",
          },
          {
            id: "register-this-device",
            label: "Register this endpoint",
            hint: "Bind this browser's P-256 keys to your @handle.",
            source: "deviceRegistered",
            targetTab: "home",
          },
        ],
      },
      tabs: [
        {
          id: "home",
          label: "Devices",
          kind: "slot",
          slot: "devices-home",
          claimedViews: ["entity:devices.endpoint"],
          badge: {
            source: "entityCount",
            entityId: "devices.endpoint",
            filterField: "trustStatus",
            filterValue: "pending",
            tone: "warn",
          },
          kpis: [
            {
              id: "trusted-devices",
              label: "Trusted Endpoints",
              source: "entityCount",
              entityId: "devices.endpoint",
              filterField: "trustStatus",
              filterValue: "trusted",
              toneWhenPositive: "ok",
            },
            {
              id: "pending-devices",
              label: "Pending Approvals",
              source: "entityCount",
              entityId: "devices.endpoint",
              filterField: "trustStatus",
              filterValue: "pending",
              toneWhenPositive: "warn",
            },
            {
              id: "live-sessions",
              label: "Live Sessions",
              source: "registerCount",
              registerId: "devices.endpointLedger",
              subtitle: "Handles in trust ledger",
              targetTab: "ledger",
            },
          ],
        },
        {
          id: "sessions",
          label: "Live sessions",
          mobileLabel: "Sessions",
          kind: "slot",
          slot: "devices-sessions",
          badge: { source: "presenceCount" },
        },
        {
          id: "ledger",
          label: "Trust ledger",
          mobileLabel: "Ledger",
          kind: "registers",
          registerIds: ["devices.endpointLedger"],
        },
      ],
    }),
  ],
});

function reduceEndpointLedger(
  sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  // Rename-invariant handle map from core.contact (previousAliases -> current alias)
  const canonicalByAlias = new Map<string, string>();
  for (const contact of Object.values(entities["core.contact"] ?? {})) {
    const cur = normalizeHandle(contact.data?.alias, "@");
    if (!cur) continue;
    canonicalByAlias.set(cur, cur);
    for (const prior of parseHandleSet(contact.data?.previousAliases)) {
      if (!canonicalByAlias.has(prior)) {
        canonicalByAlias.set(prior, cur);
      }
    }
  }

  const resolveOwner = (raw: unknown): string => {
    const norm = normalizeHandle(raw, "@") || "@peer";
    return canonicalByAlias.get(norm) ?? norm;
  };

  const stateByEndpoint = new Map<
    string,
    { ownerAlias: string; trustStatus: "trusted" | "pending" | "revoked"; hasEncKey: boolean }
  >();

  for (const entry of sortedEntries) {
    const endpointId = String(entry.data.endpointId ?? "").trim();
    if (!endpointId) continue;
    const prev = stateByEndpoint.get(endpointId);
    const ownerAlias = resolveOwner(entry.data.ownerAlias ?? prev?.ownerAlias ?? entry.groupKey);
    const rawTrust = String(entry.data.trustStatus ?? prev?.trustStatus ?? "trusted");
    const trustStatus: "trusted" | "pending" | "revoked" =
      rawTrust === "pending" || rawTrust === "revoked" ? rawTrust : "trusted";
    const hasEncKey =
      entry.data.hasEncKey !== undefined ? Boolean(entry.data.hasEncKey) : Boolean(prev?.hasEncKey);
    stateByEndpoint.set(endpointId, { ownerAlias, trustStatus, hasEncKey });
  }

  const buckets = new Map<
    string,
    {
      ownerAlias: string;
      trustedCount: number;
      pendingCount: number;
      revokedCount: number;
      e2eeReadyCount: number;
    }
  >();

  for (const ep of stateByEndpoint.values()) {
    const b = buckets.get(ep.ownerAlias) ?? {
      ownerAlias: ep.ownerAlias,
      trustedCount: 0,
      pendingCount: 0,
      revokedCount: 0,
      e2eeReadyCount: 0,
    };
    if (ep.trustStatus === "trusted") {
      b.trustedCount += 1;
      if (ep.hasEncKey) b.e2eeReadyCount += 1;
    } else if (ep.trustStatus === "pending") {
      b.pendingCount += 1;
    } else {
      b.revokedCount += 1;
    }
    buckets.set(ep.ownerAlias, b);
  }

  const rows: RegisterRow[] = [];
  for (const b of buckets.values()) {
    const posture =
      b.trustedCount >= 2
        ? "Multi-Device"
        : b.trustedCount === 1
          ? b.pendingCount > 0
            ? "Pending Pairing"
            : "Single-Device"
          : b.pendingCount > 0
            ? "Pending Approval"
            : "All Revoked";
    rows.push({
      groupKey: b.ownerAlias,
      values: {
        ownerAlias: b.ownerAlias,
        trustedCount: b.trustedCount,
        pendingCount: b.pendingCount,
        revokedCount: b.revokedCount,
        e2eeReadyCount: b.e2eeReadyCount,
        posture,
      },
    });
  }

  return rows.sort((a, b) =>
    String(a.values.ownerAlias).localeCompare(String(b.values.ownerAlias)),
  );
}

function endpointOwner(rec: EntityRecord | undefined): string {
  return normalizeHandle(rec?.data?.ownerAlias, "@") || "";
}

function guardDevicesIntent(ctx: IntentGuardContext): void {
  const p = ctx.payload;
  const isWorkspaceAdmin = ctx.actor.role === "owner";

  if (ctx.intentId === "devices.registerDevice") {
    if (!normalizeHandle(p.alias, "@")) {
      throw new IntentValidationError("Enter a valid @endpoint-handle.", {
        alias: "Enter a valid @endpoint-handle using letters or numbers.",
      });
    }
    const owner = normalizeHandle(p.ownerAlias, "@");
    if (!owner) {
      throw new IntentValidationError("Enter a valid owner @handle.", {
        ownerAlias: "Enter a valid owner @handle.",
      });
    }
    const spk = typeof p.signingPubKey === "string" ? p.signingPubKey.trim() : "";
    if (spk && !isValidSigningPubKeyFormat(spk)) {
      throw new IntentValidationError("Signing key must be a valid p256_... public key token.", {
        signingPubKey: "Invalid ECDSA P-256 public key format.",
      });
    }
    const epk = typeof p.encryptionPubKey === "string" ? p.encryptionPubKey.trim() : "";
    if (epk && !isValidEncryptionPubKeyFormat(epk)) {
      throw new IntentValidationError("Encryption key must be a valid ep256_... public key token.", {
        encryptionPubKey: "Invalid ECDH P-256 encryption key format.",
      });
    }
    // Only the owner handle (or a workspace admin) may register endpoints under that handle
    if (!isWorkspaceAdmin && !ctx.actorHandles.has(owner)) {
      throw new IntentValidationError(`Only ${owner} can register devices for ${owner}.`, {
        ownerAlias: `Sign in as ${owner} to register a device for it.`,
      });
    }
    if (spk && !isWorkspaceAdmin && (!ctx.actorPubKey || !ctx.actorSig)) {
      throw new IntentValidationError(
        "Registering a device signing key requires a valid ECDSA signature.",
        { signingPubKey: "Sign the device registration request with an authorized or candidate key." },
      );
    }
    if (
      ctx.lockedWorkspaceNonAdmin &&
      spk &&
      String(p.trustStatus ?? "trusted") === "trusted"
    ) {
      throw new IntentValidationError(
        "Admin scope or pending approval from a trusted device is required in a locked workspace.",
        { trustStatus: "Register as pending or authenticate with admin scope." },
      );
    }
    // A device may not silently re-register an endpoint that was already revoked
    const did = String(p.deviceDid ?? "").trim();
    const prior = Object.values(ctx.entities["devices.endpoint"] ?? {}).find(
      (rec) => String(rec.data?.deviceDid ?? "").trim() === did && endpointOwner(rec) === owner,
    );
    if (prior && String(prior.data?.trustStatus) === "revoked" && !isWorkspaceAdmin) {
      throw new IntentValidationError("This device was revoked. Ask an admin or a trusted device to approve it.", {
        deviceDid: "Revoked endpoints must be re-approved from a trusted device.",
      });
    }
    return;
  }

  if (
    ctx.intentId === "devices.approveDevice" ||
    ctx.intentId === "devices.revokeDevice" ||
    ctx.intentId === "devices.updateDevice"
  ) {
    const endpointId = String(p.endpointId ?? "").trim();
    const rec = ctx.entities["devices.endpoint"]?.[endpointId];
    if (!rec) {
      throw new IntentValidationError("Device endpoint not found.", {
        endpointId: "Unknown device endpoint.",
      });
    }
    const owner = endpointOwner(rec);
    if (!isWorkspaceAdmin && !ctx.actorHandles.has(owner)) {
      throw new IntentValidationError(`Only ${owner} or a workspace admin can manage this device.`, {
        endpointId: `Sign in as ${owner} to manage this device.`,
      });
    }
    // A pending device must not approve itself — approval has to come from an already-trusted key
    const endpointKey =
      typeof rec.data?.signingPubKey === "string" ? rec.data.signingPubKey.trim() : "";
    if (
      ctx.intentId === "devices.approveDevice" &&
      String(rec.data?.trustStatus) !== "trusted" &&
      endpointKey
    ) {
      if (!isWorkspaceAdmin && (!ctx.actorPubKey || !ctx.actorSig)) {
        throw new IntentValidationError(
          "Approving a pending device requires a signature from an already-trusted device.",
          { endpointId: "Sign approval from a trusted device." },
        );
      }
      if (ctx.actorPubKey && endpointKey === ctx.actorPubKey) {
        throw new IntentValidationError("A pending device cannot approve itself.", {
          endpointId: "Approve this device from another trusted device.",
        });
      }
      if (!isWorkspaceAdmin) {
        const hasTrustedContactKey = Object.values(ctx.entities["core.contact"] ?? {}).some((c) => {
          if (c.data?.archived === true) return false;
          const key = typeof c.data?.signingPubKey === "string" ? c.data.signingPubKey.trim() : "";
          if (!key || key !== ctx.actorPubKey) return false;
          const primary = normalizeHandle(c.data?.alias);
          const prev = Array.isArray(c.data?.previousAliases)
            ? c.data.previousAliases.map((a) => normalizeHandle(a))
            : [];
          return primary === owner || prev.includes(owner);
        });
        const hasTrustedEndpointKey = Object.values(ctx.entities["devices.endpoint"] ?? {}).some(
          (ep) =>
            String(ep.data?.trustStatus ?? "trusted") === "trusted" &&
            endpointOwner(ep) === owner &&
            typeof ep.data?.signingPubKey === "string" &&
            ep.data.signingPubKey.trim() === ctx.actorPubKey,
        );
        if (!hasTrustedContactKey && !hasTrustedEndpointKey) {
          throw new IntentValidationError(
            "Approving a pending device requires an already-trusted signing key for this @handle or workspace admin scope.",
            { endpointId: "Sign approval from an existing trusted device or use admin scope." },
          );
        }
      }
    }
  }
}

export const devicesHandler = defineAppHandler(devicesApp, {
  appId: "devices",
  contributeHandleKeys(handles, entities) {
    const trusted: string[] = [];
    const revoked: string[] = [];
    const revokedDeviceIds: string[] = [];
    for (const ep of Object.values(entities["devices.endpoint"] ?? {})) {
      const key = typeof ep.data?.signingPubKey === "string" ? ep.data.signingPubKey.trim() : "";
      const status = String(ep.data?.trustStatus ?? "trusted");
      if (status === "revoked") {
        if (key) revoked.push(key);
        const did = String(ep.data?.deviceDid ?? "").trim();
        if (did) revokedDeviceIds.push(did);
        continue;
      }
      if (status !== "trusted" || !key) continue;
      const owner = endpointOwner(ep);
      if (handles === null || (owner && handles.has(owner))) trusted.push(key);
    }
    return { trusted, revoked, revokedDeviceIds };
  },
  isBootstrapRequest(ctx) {
    // A brand-new device may ask to be paired to its own handle, but only as "pending",
    // only for itself (deviceDid + signing key must match the signer), and never escalate trust.
    if (ctx.intentId !== "devices.registerDevice") return false;
    const p = ctx.payload;
    const owner = normalizeHandle(p.ownerAlias, "@");
    return (
      p.trustStatus === "pending" &&
      Boolean(ctx.actorPubKey) &&
      String(p.signingPubKey ?? "").trim() === ctx.actorPubKey &&
      String(p.deviceDid ?? "").trim() === ctx.actor.id &&
      Boolean(owner && ctx.actorHandles.has(owner))
    );
  },
  guardIntent: guardDevicesIntent,
  applyEvent(event, ctx) {
    if (event.intentId === "devices.registerDevice") {
      const ownerAlias = normalizeHandle(event.payload.ownerAlias, "@") || "@peer";
      const alias = normalizeHandle(event.payload.alias, "@") || `@device-${event.seq}`;
      const deviceDid = String(event.payload.deviceDid ?? "").trim();
      const signingPubKey =
        typeof event.payload.signingPubKey === "string" ? event.payload.signingPubKey.trim() : "";
      const encryptionPubKey =
        typeof event.payload.encryptionPubKey === "string"
          ? event.payload.encryptionPubKey.trim()
          : "";
      const platformLabel =
        typeof event.payload.platformLabel === "string" && event.payload.platformLabel.trim()
          ? event.payload.platformLabel.trim()
          : "Browser · WebCrypto";
      const formFactor = String(event.payload.formFactor ?? "desktop");
      const trustStatus =
        event.payload.trustStatus === "pending" ? "pending" : "trusted";
      const authMethod = String(event.payload.authMethod ?? "webcrypto");
      const passkeyCredId =
        typeof event.payload.passkeyCredId === "string" ? event.payload.passkeyCredId.trim() : "";

      // Upsert by (ownerAlias, deviceDid) if this physical browser/device already registered an endpoint
      const existingEndpoints = Object.values(ctx.entities["devices.endpoint"] ?? {});
      const matched = existingEndpoints.find(
        (rec) =>
          String(rec.data?.deviceDid ?? "").trim() === deviceDid &&
          normalizeHandle(rec.data?.ownerAlias, "@") === ownerAlias,
      );
      const targetId = matched ? matched.id : event.id;

      const patch: Record<string, unknown> = {
        alias,
        ownerAlias,
        deviceDid,
        platformLabel,
        formFactor,
        trustStatus,
        authMethod,
        ...(signingPubKey ? { signingPubKey } : {}),
        ...(encryptionPubKey ? { encryptionPubKey } : {}),
        ...(passkeyCredId ? { passkeyCredId } : {}),
        ...(trustStatus === "trusted" ? { approvedByAlias: event.actorAlias } : {}),
        ...(event.payload.notes !== undefined ? { notes: String(event.payload.notes) } : {}),
      };

      const saved = ctx.upsertEntity("devices.endpoint", targetId, patch, event);
      ctx.emitRegisterEntry("devices.endpointLedger", ownerAlias, event, {
        endpointId: targetId,
        ownerAlias,
        trustStatus,
        hasEncKey: Boolean(saved.data?.encryptionPubKey),
      });
    } else if (event.intentId === "devices.approveDevice") {
      const endpointId = String(event.payload.endpointId ?? "").trim();
      const existing = ctx.entities["devices.endpoint"]?.[endpointId];
      if (!existing) return;
      const ownerAlias = normalizeHandle(existing.data?.ownerAlias, "@") || "@peer";
      const nextAlias =
        typeof event.payload.alias === "string" && event.payload.alias.trim()
          ? normalizeHandle(event.payload.alias, "@") || String(existing.data.alias)
          : String(existing.data.alias);
      const patch: Record<string, unknown> = {
        alias: nextAlias,
        trustStatus: "trusted",
        approvedByAlias: event.actorAlias,
        revokedReason: "",
        ...(event.payload.notes !== undefined && String(event.payload.notes).trim()
          ? { notes: String(event.payload.notes).trim() }
          : {}),
      };
      const saved = ctx.upsertEntity("devices.endpoint", endpointId, patch, event);
      ctx.emitRegisterEntry("devices.endpointLedger", ownerAlias, event, {
        endpointId,
        ownerAlias,
        trustStatus: "trusted",
        hasEncKey: Boolean(saved.data?.encryptionPubKey),
      });
    } else if (event.intentId === "devices.updateDevice") {
      const endpointId = String(event.payload.endpointId ?? "").trim();
      const existing = ctx.entities["devices.endpoint"]?.[endpointId];
      if (!existing) return;
      const nextAlias =
        normalizeHandle(event.payload.alias, "@") || String(existing.data.alias ?? endpointId);
      const patch: Record<string, unknown> = {
        alias: nextAlias,
      };
      if (event.payload.platformLabel !== undefined) {
        patch.platformLabel = String(event.payload.platformLabel).trim();
      }
      if (event.payload.formFactor !== undefined) {
        patch.formFactor = String(event.payload.formFactor);
      }
      if (event.payload.authMethod !== undefined) {
        patch.authMethod = String(event.payload.authMethod);
      }
      if (event.payload.passkeyCredId !== undefined) {
        patch.passkeyCredId = String(event.payload.passkeyCredId).trim();
      }
      if (event.payload.notes !== undefined) {
        patch.notes = String(event.payload.notes);
      }
      ctx.upsertEntity("devices.endpoint", endpointId, patch, event);
    } else if (event.intentId === "devices.revokeDevice") {
      const endpointId = String(event.payload.endpointId ?? "").trim();
      const existing = ctx.entities["devices.endpoint"]?.[endpointId];
      if (!existing) return;
      const ownerAlias = normalizeHandle(existing.data?.ownerAlias, "@") || "@peer";
      const revokedReason =
        typeof event.payload.revokedReason === "string" && event.payload.revokedReason.trim()
          ? event.payload.revokedReason.trim()
          : "Revoked in Device Manager";
      const saved = ctx.upsertEntity(
        "devices.endpoint",
        endpointId,
        {
          trustStatus: "revoked",
          revokedReason,
        },
        event,
      );
      ctx.emitRegisterEntry("devices.endpointLedger", ownerAlias, event, {
        endpointId,
        ownerAlias,
        trustStatus: "revoked",
        hasEncKey: Boolean(saved.data?.encryptionPubKey),
      });
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "devices.endpointLedger") {
      return reduceEndpointLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const devicesPackage = defineAppPackage({
  def: devicesApp,
  handler: devicesHandler,
  seedIntents: [
    {
      intentId: "core.createContact",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "acct-ops-lead",
        alias: "@ops-lead",
        type: "peer",
        notes: "Primary workspace operations steward.",
      },
    },
    {
      intentId: "devices.registerDevice",
      effectiveDate: "2026-01-05",
      payload: {
        __eventId: "dev-ops-workstation",
        alias: "@ops-workstation",
        ownerAlias: "@ops-lead",
        deviceDid: "did:key:zSeedOpsWorkstation01",
        platformLabel: "Windows · Chrome",
        formFactor: "desktop",
        trustStatus: "trusted",
        authMethod: "webcrypto",
        notes: "Primary operations desktop endpoint.",
      },
    },
  ],
});

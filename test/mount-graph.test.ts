import { describe, expect, it } from "vitest";
import { createCellEngine, installApps } from "../src/apps";
import { evaluateAccess, generateRawAccessToken, hashAccessToken } from "../src/kernel/access";
import {
  checkIntentAgainstLens,
  filterEventsThroughLens,
  narrowScopeLens,
  projectCellThroughLens,
  type ScopeLensSpec,
} from "../src/kernel/lens";
import {
  formatRecordUri,
  parseCellUri,
  parseRecordUri,
  type ExperienceViewSpec,
  type MountedCellSnapshot,
} from "../src/kernel/mount-graph";
import { MemoryFactLogStore } from "../src/kernel/storage";
import { composeMountedView, resolveWriteRoute } from "../src/kernel/view-kernel";

const ACTOR = { id: "actor-1", alias: "@steward", role: "owner" as const };

describe("Slice 1C: Algebraic ScopeLens, First-Class MountGraph / ViewKernel & public-read Mode", () => {
  it("enforces field redaction, WhereOp comparisons, register-only mode, and monotonic narrowing", async () => {
    const store = new MemoryFactLogStore();
    const engine = createCellEngine("orchard-home", store);
    await installApps(engine, ["core", "tour"], ACTOR);

    await engine.dispatchIntent({
      intentId: "tour.createLeg",
      effectiveDate: "2027-01-15",
      payload: {
        __eventId: "leg-1",
        alias: "#leg-north",
        title: "Northland Leg",
        island: "North Island",
        datesText: "Feb 1–10",
        startDate: "2027-02-01",
        endDate: "2027-02-10",
      },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "tour.createStop",
      effectiveDate: "2027-02-01",
      payload: {
        __eventId: "stop-north",
        legRef: "leg-1",
        alias: "#orchard-north",
        title: "Northland Orchard",
        region: "Northland",
        town: "Kerikeri",
        datesText: "Feb 1–2, 2027",
        startDate: "2027-02-01",
        endDate: "2027-02-02",
        stewardAlias: "@orchard",
        bankAccountNumber: "02-0000-0000000-00",
        arrivalSecrets: "Gate code 9999",
        hostEmail: "secret@example.com",
      },
      actor: ACTOR,
    });

    await engine.dispatchIntent({
      intentId: "tour.createBooking",
      effectiveDate: "2027-02-02",
      payload: {
        __eventId: "bk-1",
        alias: "PASS-1",
        stopRef: "stop-north",
        guestAlias: "@maya",
        partySize: 2,
        totalNzdDue: 60,
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tour.createBooking",
      effectiveDate: "2027-02-03",
      payload: {
        __eventId: "bk-2",
        alias: "PASS-2",
        stopRef: "stop-north",
        guestAlias: "@liam",
        partySize: 5,
        totalNzdDue: 250,
      },
      actor: ACTOR,
    });

    const fullProj = engine.computeProjection();
    const fullSchema = engine.schema;

    // 1. Field allowlist + denylist redaction + monotonic attenuation
    const parentLens: ScopeLensSpec = {
      entities: ["tour.stop", "tour.booking"],
      fields: { "tour.stop": ["alias", "title", "region", "town", "bankAccountNumber"] },
      excludeFields: { "tour.stop": ["bankAccountNumber", "arrivalSecrets"] },
      mode: "window",
      window: { sinceDate: "2026-01-01", maxEvents: 10 },
    };
    const childLens: ScopeLensSpec = {
      entities: ["tour.stop"],
      fields: { "tour.stop": ["alias", "title", "bankAccountNumber", "hostEmail"] },
      excludeFields: { "tour.stop": ["hostEmail"] },
      mode: "projection-only",
      window: { sinceDate: "2026-06-01", maxEvents: 5 },
    };

    const narrowed = narrowScopeLens(parentLens, childLens)!;
    // Monotonicity: mode gets stricter, fields intersect, excludeFields union, window narrows
    expect(narrowed.mode).toBe("projection-only");
    expect(narrowed.fields?.["tour.stop"]).toEqual(["alias", "title", "bankAccountNumber"]);
    expect(narrowed.excludeFields?.["tour.stop"]).toEqual(
      expect.arrayContaining(["bankAccountNumber", "arrivalSecrets", "hostEmail"]),
    );
    expect(narrowed.window).toEqual({ sinceDate: "2026-06-01", maxEvents: 5 });

    const redacted = projectCellThroughLens({
      schema: fullSchema,
      projection: fullProj,
      lens: narrowed,
    });
    const stopRec = redacted.projection.entities["tour.stop"]?.["stop-north"];
    expect(stopRec?.data).toEqual({ alias: "#orchard-north", title: "Northland Orchard" });
    expect(stopRec?.data.bankAccountNumber).toBeUndefined();
    expect(stopRec?.data.arrivalSecrets).toBeUndefined();
    expect(stopRec?.data.hostEmail).toBeUndefined();
    // Schema metadata also hides redacted fields (including trait fields in allFields)
    const exposedFieldNames = redacted.schema.entities["tour.stop"].allFields
      .map((f) => f.name)
      .sort();
    expect(exposedFieldNames).toEqual(["alias", "title"]);
    // projection-only mode never exposes raw events
    const projOnlyEvents = filterEventsThroughLens(store.getAllEvents(), {
      fullSchema,
      lensedSchema: redacted.schema,
      lensedProjection: redacted.projection,
      lens: narrowed,
    });
    expect(projOnlyEvents).toEqual([]);

    // 2. WhereOp range & inequality operators
    const bigBookingLens: ScopeLensSpec = {
      entities: ["tour.booking"],
      where: {
        partySize: { gte: 3 },
        totalNzdDue: { gt: 100, lte: 300 },
      },
    };
    const bigOnly = projectCellThroughLens({
      schema: fullSchema,
      projection: fullProj,
      lens: bigBookingLens,
    });
    expect(Object.keys(bigOnly.projection.entities["tour.booking"] ?? {})).toEqual(["bk-2"]);

    // checkIntentAgainstLens rejects out-of-range payloads
    const badIntent = checkIntentAgainstLens(
      { intentId: "tour.createBooking", payload: { partySize: 1, totalNzdDue: 30 } },
      fullSchema,
      fullProj.entities,
      bigBookingLens,
    );
    expect(badIntent.ok).toBe(false);

    // 3. register-only mode strips all entities and raw events while preserving registers
    const regOnlyLens: ScopeLensSpec = { mode: "register-only" };
    const regOnly = projectCellThroughLens({
      schema: fullSchema,
      projection: fullProj,
      lens: regOnlyLens,
    });
    expect(Object.keys(regOnly.schema.entities)).toEqual([]);
    expect(Object.keys(regOnly.projection.entities)).toEqual([]);
    expect(Object.keys(regOnly.schema.registers).length).toBeGreaterThan(0);
    expect(
      filterEventsThroughLens(store.getAllEvents(), {
        fullSchema,
        lensedSchema: regOnly.schema,
        lensedProjection: regOnly.projection,
        lens: regOnlyLens,
      }),
    ).toEqual([]);
  });

  it("composes 3 mounted Cells via symmetric URIs with cross-Cell joins, rollups, graceful degradation, and write routing", async () => {
    // URI round-trips
    const uri = formatRecordUri("@Orchard-North", "tour.stop", "stop-1");
    expect(uri).toBe("@orchard-north::tour.stop::stop-1");
    expect(parseRecordUri(uri)).toEqual({
      cellId: "orchard-north",
      entityId: "tour.stop",
      recordId: "stop-1",
    });
    expect(parseCellUri("cell://edge.example/@orchard-north")).toEqual({
      origin: "edge.example",
      cellId: "orchard-north",
    });

    // Cell 1: Public Hub (stops)
    const hubEngine = createCellEngine("tour-hub", new MemoryFactLogStore());
    await installApps(hubEngine, ["core", "tour"], ACTOR);
    await hubEngine.dispatchIntent({
      intentId: "tour.createLeg",
      effectiveDate: "2027-01-15",
      payload: {
        __eventId: "leg-1",
        alias: "#leg-north",
        title: "Northland Leg",
        island: "North Island",
        datesText: "Feb 1–10",
        startDate: "2027-02-01",
        endDate: "2027-02-10",
      },
      actor: ACTOR,
    });
    await hubEngine.dispatchIntent({
      intentId: "tour.createStop",
      effectiveDate: "2027-02-01",
      payload: {
        __eventId: "stop-kerikeri",
        legRef: "leg-1",
        alias: "#kerikeri",
        title: "Kerikeri Syntropic",
        region: "Northland",
        town: "Kerikeri",
        datesText: "Feb 1–2",
        startDate: "2027-02-01",
        endDate: "2027-02-02",
        stewardAlias: "@orchard",
      },
      actor: ACTOR,
    });

    // Cell 2: Host A (bookings with private secrets stripped by lens)
    const hostA = createCellEngine("host-kerikeri", new MemoryFactLogStore());
    await installApps(hostA, ["core", "tour"], ACTOR);
    await hostA.dispatchIntent({
      intentId: "tour.createLeg",
      effectiveDate: "2027-01-15",
      payload: {
        __eventId: "leg-1",
        alias: "#leg-north",
        title: "Northland Leg",
        island: "North Island",
        datesText: "Feb 1–10",
        startDate: "2027-02-01",
        endDate: "2027-02-10",
      },
      actor: ACTOR,
    });
    await hostA.dispatchIntent({
      intentId: "tour.createStop",
      effectiveDate: "2027-02-01",
      payload: {
        __eventId: "stop-kerikeri",
        legRef: "leg-1",
        alias: "#kerikeri",
        title: "Kerikeri Syntropic",
        region: "Northland",
        town: "Kerikeri",
        datesText: "Feb 1–2",
        startDate: "2027-02-01",
        endDate: "2027-02-02",
        stewardAlias: "@orchard",
      },
      actor: ACTOR,
    });
    await hostA.dispatchIntent({
      intentId: "tour.createBooking",
      effectiveDate: "2027-02-02",
      payload: {
        __eventId: "bk-a1",
        alias: "PASS-A1",
        stopRef: "stop-kerikeri",
        guestAlias: "@maya",
        guestEmail: "maya@private.test",
        partySize: 2,
        totalNzdDue: 80,
      },
      actor: ACTOR,
    });
    await hostA.dispatchIntent({
      intentId: "tour.createBooking",
      effectiveDate: "2027-02-02",
      payload: {
        __eventId: "bk-a2",
        alias: "PASS-A2",
        stopRef: "stop-kerikeri",
        guestAlias: "@noah",
        guestEmail: "noah@private.test",
        partySize: 3,
        totalNzdDue: 120,
      },
      actor: ACTOR,
    });

    const viewSpec: ExperienceViewSpec = {
      id: "view.tour-dashboard",
      title: "Multi-Cell Tour Dashboard",
      mounts: [
        { alias: "hub", cellId: "tour-hub", required: true },
        {
          alias: "hostA",
          cellId: "host-kerikeri",
          lens: { excludeFields: { "tour.booking": ["guestEmail"] } },
        },
        { alias: "hostB", cellId: "host-raglan", required: false },
      ],
      joins: [
        {
          id: "join.stop-bookings",
          leftMount: "hub",
          leftEntityId: "tour.stop",
          leftField: "id",
          rightMount: "hostA",
          rightEntityId: "tour.booking",
          rightField: "stopRef",
          asField: "bookings",
          cardinality: "many",
        },
      ],
      rollups: [
        {
          id: "rollup.total-guests",
          sourceMounts: ["hostA", "hostB"],
          entityId: "tour.booking",
          field: "partySize",
          op: "sum",
        },
        {
          id: "rollup.total-nzd",
          sourceMounts: ["hostA", "hostB"],
          entityId: "tour.booking",
          field: "totalNzdDue",
          op: "sum",
        },
      ],
      writeRoutes: [
        {
          id: "route.book-hostA",
          actionLabel: "Book Spot",
          targetMount: "hostA",
          intentId: "tour.createBooking",
          envelopeKind: "booking",
          receiptMount: "hub",
          receiptIntentId: "collab.createNote",
        },
      ],
    };

    // Mount 3 (hostB) is unreachable -> graceful degradation
    const snapshots: MountedCellSnapshot[] = [
      {
        alias: "hub",
        cellId: "tour-hub",
        status: "live",
        schema: hubEngine.schema,
        projection: hubEngine.computeProjection(),
        scopes: ["read"],
      },
      {
        alias: "hostA",
        cellId: "host-kerikeri",
        status: "live",
        schema: hostA.schema,
        projection: hostA.computeProjection(),
        scopes: ["read"], // Visitor has read-only on hostA -> should degrade write to signed-envelope
      },
      {
        alias: "hostB",
        cellId: "host-raglan",
        status: "unreachable",
        error: "Host cell temporarily offline",
      },
    ];

    const composed = composeMountedView(viewSpec, snapshots);
    expect(composed.healthy).toBe(true); // hostB is optional
    expect(composed.partial).toBe(true);
    expect(composed.mounts.hostB.degraded).toBe(true);
    expect(composed.mounts.hostB.status).toBe("unreachable");

    // Symmetric URI lookup & cross-Cell join
    const hubStop = composed.recordsByUri["@tour-hub::tour.stop::stop-kerikeri"];
    expect(hubStop).toBeDefined();
    const joinedBookings = hubStop._joined?.bookings as Array<{ data: Record<string, unknown> }>;
    expect(joinedBookings).toHaveLength(2);
    // Private field redacted across the mount boundary
    expect(joinedBookings[0].data.guestEmail).toBeUndefined();

    // Cross-Cell rollups aggregate live mounts and report missing mounts
    expect(composed.rollups["rollup.total-guests"]).toEqual({
      id: "rollup.total-guests",
      op: "sum",
      total: 5,
      count: 2,
      contributingMounts: ["hostA"],
      missingMounts: ["hostB"],
    });
    expect(composed.rollups["rollup.total-nzd"].total).toBe(200);

    // Write route degrades cleanly to signed-envelope for read-only visitor
    const visitorPlan = resolveWriteRoute(viewSpec, "route.book-hostA", snapshots);
    expect(visitorPlan).toEqual({
      ok: true,
      routeId: "route.book-hostA",
      mode: "signed-envelope",
      targetMount: "hostA",
      targetCellId: "host-kerikeri",
      intentId: "tour.createBooking",
      envelopeKind: "booking",
      receiptMount: "hub",
      receiptCellId: "tour-hub",
      receiptIntentId: "collab.createNote",
    });

    // When caller holds write scope on hostA, route upgrades to direct-intent
    const stewardSnapshots = snapshots.map((s) =>
      s.alias === "hostA" ? { ...s, scopes: ["read", "write"] as const } : s,
    );
    const stewardPlan = resolveWriteRoute(viewSpec, "route.book-hostA", stewardSnapshots);
    expect(stewardPlan.ok && stewardPlan.mode).toBe("direct-intent");
  });

  it("enforces public-read access mode: anonymous read succeeds while write and admin require credentials", async () => {
    const rawAdmin = generateRawAccessToken();
    const adminToken = {
      id: "tok-admin",
      label: "@steward",
      tokenHash: await hashAccessToken(rawAdmin),
      scopes: ["read", "write", "admin"] as const,
      createdAt: new Date().toISOString(),
      createdBy: "@steward",
      revokedAt: null,
    };

    const anonRead = await evaluateAccess({
      accessMode: "public-read",
      requiredScope: "read",
      rawToken: null,
      tokens: [{ ...adminToken, scopes: [...adminToken.scopes] }],
    });
    expect(anonRead.ok).toBe(true);
    expect(anonRead.authenticated).toBe(false);
    expect(anonRead.scopes).toEqual(["read"]);

    const anonWrite = await evaluateAccess({
      accessMode: "public-read",
      requiredScope: "write",
      intentId: "tour.createBooking",
      rawToken: null,
      tokens: [{ ...adminToken, scopes: [...adminToken.scopes] }],
    });
    expect(anonWrite.ok).toBe(false);
    expect(anonWrite.status).toBe(401);

    const authedWrite = await evaluateAccess({
      accessMode: "public-read",
      requiredScope: "write",
      intentId: "tour.createBooking",
      rawToken: rawAdmin,
      tokens: [{ ...adminToken, scopes: [...adminToken.scopes] }],
    });
    expect(authedWrite.ok).toBe(true);
    expect(authedWrite.authenticated).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { createCellEngine, installAppPack, installApps } from "../src/apps";
import { tourApp } from "../src/apps/tour";
import { MemoryFactLogStore } from "../src/kernel/storage";

const ACTOR = { id: "peer:steward", alias: "@steward", role: "owner" as const };

describe("Tours, Stops & Bookings App (`tour`) + Kiwi Permaculture Tour 2027 Pack", () => {
  it("keeps the standalone `tour` app package brand-free and attaches `tour.traveler` to `core.contact`", async () => {
    expect(JSON.stringify(tourApp)).not.toMatch(/kiwi|earthbridge|waikato|hikutaia|whangamata/i);

    const engine = createCellEngine("tour-generic", new MemoryFactLogStore());
    await installApps(engine, ["core", "tour"], ACTOR);

    expect(
      engine.schema.entities["core.contact"].appliedTraits.some(
        (t) => t.traitId === "tour.traveler" && t.viaExtension,
      ),
    ).toBe(true);
    expect(engine.schema.entities["tour.stop"]).toBeDefined();
    expect(engine.schema.registers["tour.capacityLedger"]).toBeDefined();
    expect(engine.schema.registers["tour.settlementLedger"]).toBeDefined();
  });

  it("installs the Kiwi Permaculture Tour 2027 pack with all 8 legs, 3 stops, 9 sessions, 6 stays, chat rooms & site app-slot", async () => {
    const engine = createCellEngine("kiwi-tour-2027", new MemoryFactLogStore());
    const res = await installAppPack(engine, "tour", ACTOR, true);
    expect(res.installed).toContain("tour");
    expect(res.installed).toContain("site");
    expect(res.installed).toContain("chat");
    expect(res.seeded).toBeGreaterThan(20);

    const proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);
    expect(Object.keys(proj.entities["tour.leg"] ?? {})).toHaveLength(8);
    expect(Object.keys(proj.entities["tour.stop"] ?? {})).toHaveLength(3);
    expect(Object.keys(proj.entities["tour.session"] ?? {})).toHaveLength(9);
    expect(Object.keys(proj.entities["tour.stay"] ?? {})).toHaveLength(6);

    const homePage = Object.values(proj.entities["site.page"] ?? {}).find((p) => p.data.slug === "home");
    expect(homePage).toBeDefined();
    const homeRow = proj.registers["site.publicationLedger"].find((r) => r.groupKey === homePage?.id);
    expect(homeRow?.values).toMatchObject({
      slug: "/home",
      sectionCount: 1,
      liveBindings: 1,
      standing: "Live",
    });

    expect((await engine.verifyChain()).valid).toBe(true);
  });

  it("folds capacity and direct settlement ledgers across free, paid, confirmed & cancelled bookings", async () => {
    const engine = createCellEngine("kiwi-ledger-test", new MemoryFactLogStore());
    await installAppPack(engine, "tour", ACTOR, true);

    // 1. Free / Koha booking auto-confirms & unlocks arrival directions
    const freeRes = await engine.dispatchIntent({
      intentId: "tour.createBooking",
      effectiveDate: "2027-01-10",
      payload: {
        stopRef: "stop-rapid-fertility-whangamata",
        guestAlias: "@aria",
        guestEmail: "aria@example.com",
        guestPhone: "0211112222",
        partySize: 2,
        sessionRefsCsv: "ses-whangamata-dropin",
        totalNzdDue: 0,
        paymentMethod: "free_koha",
      },
      actor: ACTOR,
    });
    let proj = engine.computeProjection();
    const freeBooking = proj.entities["tour.booking"][freeRes.event.id];
    expect(freeBooking.data.status).toBe("Confirmed");
    expect(freeBooking.data.arrivalUnlocked).toBe(true);
    const dropinCap = proj.registers["tour.capacityLedger"].find(
      (r) => r.groupKey === "session:ses-whangamata-dropin",
    );
    expect(dropinCap?.values.booked).toBe(2);
    expect(dropinCap?.values.spotsLeft).toBe(23);

    // 2. Paid booking ($30 session + 2 nights $10 tent site = $50 NZD) starts Pending Payment & locked
    const paidRes = await engine.dispatchIntent({
      intentId: "tour.createBooking",
      effectiveDate: "2027-01-12",
      payload: {
        stopRef: "stop-earthbridge",
        guestAlias: "@nikau",
        guestEmail: "nikau@example.com",
        guestPhone: "0213334444",
        partySize: 1,
        sessionRefsCsv: "ses-earthbridge-fruittree",
        stayRef: "stay-eb-camping",
        stayNights: 2,
        totalNzdDue: 50,
        paymentMethod: "bank_transfer",
      },
      actor: ACTOR,
    });
    const paidId = paidRes.event.id;
    proj = engine.computeProjection();
    expect(proj.entities["tour.booking"][paidId].data.status).toBe("Pending Payment");
    expect(proj.entities["tour.booking"][paidId].data.arrivalUnlocked).toBe(false);

    let ebSettle = proj.registers["tour.settlementLedger"].find((r) => r.groupKey === "stop-earthbridge");
    expect(ebSettle?.values).toMatchObject({
      registrations: 1,
      pendingCount: 1,
      confirmedCount: 0,
      pendingNzd: 50,
      clearedNzd: 0,
    });

    // 3. Attach proof & confirm -> unlocks arrival & moves $50 to clearedNzd
    await engine.dispatchIntent({
      intentId: "tour.attachPaymentProof",
      payload: { bookingId: paidId, paymentProofUrl: "data:image/jpeg;base64,/9j/4AAQ" },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tour.confirmBooking",
      effectiveDate: "2027-01-13",
      payload: { bookingId: paidId },
      actor: ACTOR,
    });
    proj = engine.computeProjection();
    expect(proj.entities["tour.booking"][paidId].data.status).toBe("Confirmed");
    expect(proj.entities["tour.booking"][paidId].data.arrivalUnlocked).toBe(true);
    expect(proj.entities["tour.booking"][paidId].data.paymentProofUrl).toBe("data:image/jpeg;base64,/9j/4AAQ");

    ebSettle = proj.registers["tour.settlementLedger"].find((r) => r.groupKey === "stop-earthbridge");
    expect(ebSettle?.values).toMatchObject({
      registrations: 1,
      pendingCount: 0,
      confirmedCount: 1,
      pendingNzd: 0,
      clearedNzd: 50,
    });

    // 4. Cancel restores session & stay capacity and removes from settlement totals
    await engine.dispatchIntent({
      intentId: "tour.cancelBooking",
      effectiveDate: "2027-01-14",
      payload: { bookingId: paidId, reason: "Schedule change" },
      actor: ACTOR,
    });
    proj = engine.computeProjection();
    const fruitCap = proj.registers["tour.capacityLedger"].find(
      (r) => r.groupKey === "session:ses-earthbridge-fruittree",
    );
    const campCap = proj.registers["tour.capacityLedger"].find(
      (r) => r.groupKey === "stay:stay-eb-camping",
    );
    expect(fruitCap?.values.booked).toBe(0);
    expect(campCap?.values.booked).toBe(0);
    ebSettle = proj.registers["tour.settlementLedger"].find((r) => r.groupKey === "stop-earthbridge");
    expect(ebSettle?.values).toMatchObject({
      registrations: 0,
      pendingCount: 0,
      confirmedCount: 0,
      pendingNzd: 0,
      clearedNzd: 0,
    });
  });

  it("toggles roadtrip stops and manages host invite lifecycle cleanly", async () => {
    const engine = createCellEngine("kiwi-trip-invite", new MemoryFactLogStore());
    await installAppPack(engine, "tour", ACTOR, true);

    await engine.dispatchIntent({
      intentId: "tour.toggleRoadtripStop",
      payload: { travelerAlias: "@maya", stopRef: "stop-earthbridge" },
      actor: ACTOR,
    });
    let proj = engine.computeProjection();
    let activeTrips = Object.values(proj.entities["tour.roadtripItem"] ?? {}).filter((r) => !r.data.archived);
    expect(activeTrips).toHaveLength(1);

    await engine.dispatchIntent({
      intentId: "tour.toggleRoadtripStop",
      payload: { travelerAlias: "@maya", stopRef: "stop-earthbridge" },
      actor: ACTOR,
    });
    proj = engine.computeProjection();
    activeTrips = Object.values(proj.entities["tour.roadtripItem"] ?? {}).filter((r) => !r.data.archived);
    expect(activeTrips).toHaveLength(0);

    const inv = await engine.dispatchIntent({
      intentId: "tour.createHostInvite",
      payload: {
        inviterAlias: "@sine",
        recipientAlias: "@kai-orchard",
        suggestedRegion: "Northland (Te Tai Tokerau)",
        inviteNote: "Would love to visit your subtropical food forest!",
      },
      actor: ACTOR,
    });
    await engine.dispatchIntent({
      intentId: "tour.updateHostInviteStatus",
      payload: { inviteId: inv.event.id, status: "accepted" },
      actor: ACTOR,
    });
    proj = engine.computeProjection();
    expect(proj.entities["tour.hostInvite"][inv.event.id].data.status).toBe("accepted");
  });

  it("persists cross-cell sovereignty handles across stops, bookings, roadtrips, and host invites", async () => {
    const engine = createCellEngine("tour-fed-test", new MemoryFactLogStore());
    await installApps(engine, ["core", "tour"], ACTOR);

    const leg = await engine.dispatchIntent({
      intentId: "tour.createLeg",
      effectiveDate: "2027-01-10",
      payload: {
        alias: "#leg-north",
        title: "North",
        island: "North Island",
        startDate: "2027-01-10",
        endDate: "2027-01-15",
        datesText: "Jan 10–15",
      },
      actor: ACTOR,
    });
    const stop = await engine.dispatchIntent({
      intentId: "tour.createStop",
      effectiveDate: "2027-01-10",
      payload: {
        alias: "#stop-home",
        title: "Home Farm",
        legRef: leg.event.id,
        region: "North",
        town: "Bay",
        datesText: "Jan 11",
        startDate: "2027-01-11",
        endDate: "2027-01-11",
        stewardAlias: "@grower",
        hostCell: "@grower-home",
      },
      actor: ACTOR,
    });
    const booking = await engine.dispatchIntent({
      intentId: "tour.createBooking",
      effectiveDate: "2027-01-11",
      payload: {
        stopRef: stop.event.id,
        guestAlias: "@maya",
        guestCell: "@maya-day",
        partySize: 2,
        totalNzdDue: 0,
      },
      actor: ACTOR,
    });
    const trip = await engine.dispatchIntent({
      intentId: "tour.toggleRoadtripStop",
      payload: {
        travelerAlias: "@maya",
        stopRef: `@tour-hub::${stop.event.id}`,
        stopTitle: "Home Farm",
      },
      actor: ACTOR,
    });
    const inv = await engine.dispatchIntent({
      intentId: "tour.createHostInvite",
      payload: {
        inviterAlias: "@steward",
        recipientAlias: "@grower",
        targetCell: "@grower-home",
      },
      actor: ACTOR,
    });

    const proj = engine.computeProjection();
    expect(proj.sandboxViolations).toEqual([]);
    expect(proj.entities["tour.stop"][stop.event.id].data.hostCell).toBe("@grower-home");
    expect(proj.entities["tour.booking"][booking.event.id].data.guestCell).toBe("@maya-day");
    expect(proj.entities["tour.roadtripItem"][trip.event.id].data.sourceCell).toBe("@tour-hub");
    expect(proj.entities["tour.roadtripItem"][trip.event.id].data.stopTitle).toBe("Home Farm");
    expect(proj.entities["tour.hostInvite"][inv.event.id].data.targetCell).toBe("@grower-home");
  });
});

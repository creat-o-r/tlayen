/**
 * App: Tours, Stops, Sessions, Stays & Direct-Settlement Bookings (`tour`)
 * Brand-free, composable operational package for multi-region tours, hosted stops,
 * multi-mode sessions (fixed, multi-option, drop-in/open, flexi), overnight stays,
 * roadtrips, direct-settlement bookings with proof upload, and host invites.
 * Strictly honors the Core Boundary Invariant (opaque IDs and `@alias` / `#handle` primitives only).
 */

import { defineAppHandler, type AppRuntimeHandler, type ProjectionContext } from "../kernel/engine";
import { normalizeHandle } from "../kernel/identity";
import {
  defineApp,
  defineEntity,
  defineIntent,
  defineRegister,
  defineTrait,
  type EntityRecord,
  type RegisterEntry,
  type RegisterRow,
} from "../kernel/ir";
import { defineAppPackage, type SeedIntentSpec } from "../kernel/registry";

export const TOUR_ISLANDS = ["North Island", "South Island", "Other"] as const;
export const TOUR_TRAVEL_STYLES = [
  "Campervan",
  "Tent & Car",
  "Carpooler / Hitchhiker",
  "Bicycle / Transit",
  "Homestay",
] as const;
export const TOUR_ACTIVITY_TYPES = [
  "Guided Tour",
  "Hands-on Workbee",
  "Interactive Workshop",
  "Open Garden",
  "Shared Meal",
] as const;
export const TOUR_PRICING_MODELS = [
  "Free",
  "Koha",
  "Fixed Paid Ticket",
  "Seed/Produce Swap",
] as const;
export const TOUR_SCHEDULE_MODES = ["fixed", "multi_option", "open", "flexi"] as const;
export const TOUR_STAY_TYPES = [
  "Tent Sites",
  "Off-grid RV/Caravan Parking",
  "Cabin/Tiny House",
  "Homestay / Room",
  "Other",
] as const;
export const TOUR_POD_PAY_MODES = ["together", "separate"] as const;
export const TOUR_PAYMENT_METHODS = ["free_koha", "bank_transfer", "cash_on_arrival"] as const;
export const TOUR_BOOKING_STATUSES = ["Confirmed", "Pending Payment", "Cancelled"] as const;
export const TOUR_TIME_REQUEST_STATUSES = ["none", "requested", "confirmed"] as const;
export const TOUR_INVITE_STATUSES = ["pending", "accepted", "revoked"] as const;

function normalizeSlugHandle(raw: unknown, prefix: "@" | "#", fallback: string): string {
  return normalizeHandle(raw, prefix) || fallback;
}

function resolveRefByIdOrAlias(
  ctx: ProjectionContext,
  entityId: string,
  raw: unknown,
  prefix: "@" | "#" = "#",
): string {
  const val = String(raw ?? "").trim();
  if (!val) return "";
  const bucket = ctx.entities[entityId] ?? {};
  if (bucket[val]) return val;
  const target = normalizeHandle(val, prefix);
  if (target) {
    for (const rec of Object.values(bucket)) {
      if (normalizeHandle(rec.data?.alias, prefix) === target) {
        return rec.id;
      }
    }
  }
  return val;
}

function parseCsvIds(raw: unknown): string[] {
  return String(raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function generateBookingRef(eventId: string): string {
  const tail = String(eventId ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(-6)
    .toUpperCase()
    .padStart(4, "X");
  return `PASS-${tail}`;
}

export const tourApp = defineApp({
  id: "tour",
  version: "0.1.0",
  label: "Tours, Stops & Bookings",
  description:
    "Regional tour rollout, hosted stops, multi-mode sessions, overnight stays, roadtrips, direct-settlement bookings, and host invites.",
  category: "community",
  scope: {
    claimedShells: ["tour"],
    optionalBridges: ["chat","site"],
  },
  dependencies: ["core"],
  uiModuleUrl: "/apps/tour-ui.js",
  traits: [
    defineTrait({
      id: "tour.traveler",
      label: "Traveler Profile",
      description:
        "Optional tour travel preferences, swap offerings, bio, and companion settings attached to directory handles.",
      fields: [
        { name: "homeRegion", label: "Home Region", type: "string", placeholder: "e.g. Northern Region" },
        {
          name: "travelStyle",
          label: "Travel Style",
          type: "enum",
          options: [...TOUR_TRAVEL_STYLES],
          defaultValue: "Campervan",
        },
        { name: "bio", label: "Community Bio", type: "text", placeholder: "Short introduction for hosts & fellow travelers" },
        { name: "avatarUrl", label: "Avatar URL", type: "string", placeholder: "Optional photo URL or data URI" },
        { name: "seedSwaps", label: "Seed & Plant Swap Offerings", type: "text", placeholder: "Cuttings, heritage seeds, or produce" },
        { name: "emergencyContact", label: "Emergency Contact", type: "string", placeholder: "Alias & phone number" },
        { name: "dietaryNotes", label: "Dietary / Accessibility Notes", type: "string", placeholder: "Optional meal or access notes" },
        { name: "showBookingsPublic", label: "Show Bookings Publicly", type: "boolean", defaultValue: false },
        { name: "allowCompanionBooking", label: "Allow Companion Booking", type: "boolean", defaultValue: false },
        { name: "companionsJson", label: "Companions JSON", type: "text", placeholder: "[]" },
      ],
    }),
  ],
  traitExtensions: [
    {
      targetEntityId: "core.contact",
      traitId: "tour.traveler",
    },
  ],
  entities: [
    defineEntity({
      id: "tour.leg",
      label: "Regional Leg",
      pluralLabel: "Regional Legs",
      description: "Scheduled regional rollout leg on the tour timeline.",
      titleField: "title",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "cards",
      createIntentId: "tour.createLeg",
      actionIntentIds: ["tour.updateLeg"],
      archive: {
        archiveIntentId: "tour.archiveLeg",
        restoreIntentId: "tour.restoreLeg",
        refField: "legId",
      },
      fields: [
        { name: "legCode", label: "Leg Code", type: "string", placeholder: "Leg 01" },
        { name: "title", label: "Region Title", type: "string", required: true, placeholder: "Northern Region" },
        { name: "island", label: "Island / Zone", type: "enum", required: true, options: [...TOUR_ISLANDS], defaultValue: "North Island" },
        { name: "startDate", label: "Start Date", type: "date", required: true },
        { name: "endDate", label: "End Date", type: "date", required: true },
        { name: "datesText", label: "Display Dates", type: "string", required: true, placeholder: "Jan 10–18, 2027" },
        { name: "summary", label: "Regional Summary", type: "text" },
        { name: "lat", label: "Latitude", type: "number" },
        { name: "lng", label: "Longitude", type: "number" },
        { name: "sortOrder", label: "Sort Order", type: "integer", defaultValue: 1 },
      ],
      listColumns: [
        { field: "legCode", label: "Leg", format: "badge" },
        { field: "title", label: "Region", format: "text" },
        { field: "datesText", label: "Dates", format: "text" },
        { field: "island", label: "Island", format: "badge" },
      ],
    }),
    defineEntity({
      id: "tour.stop",
      label: "Tour Stop",
      pluralLabel: "Tour Stops",
      description: "Hosted site or event stop with vision, systems, steward info, and direct settlement settings.",
      titleField: "title",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      viewMode: "cards",
      createIntentId: "tour.createStop",
      actionIntentIds: ["tour.updateStop", "tour.updateSettlement"],
      archive: {
        archiveIntentId: "tour.archiveStop",
        restoreIntentId: "tour.restoreStop",
        refField: "stopId",
      },
      fields: [
        { name: "title", label: "Stop Title", type: "string", required: true },
        { name: "legRef", label: "Regional Leg", type: "ref", refEntity: "tour.leg", required: true },
        { name: "region", label: "Region", type: "string", required: true },
        { name: "town", label: "Town / District", type: "string", required: true },
        { name: "datesText", label: "Display Dates", type: "string", required: true },
        { name: "startDate", label: "Start Date", type: "date", required: true },
        { name: "endDate", label: "End Date", type: "date", required: true },
        { name: "landScale", label: "Site Scale", type: "string", placeholder: "e.g. Lifestyle / Farm Block, 35 ha" },
        { name: "publicArea", label: "Public Area Note", type: "string" },
        { name: "landVision", label: "Land Vision", type: "text" },
        { name: "siteHistory", label: "Site History", type: "text" },
        { name: "featuresCsv", label: "Features CSV", type: "string" },
        { name: "heroImage", label: "Hero Image URL", type: "text" },
        { name: "stewardAlias", label: "Steward Handle", type: "string", required: true, placeholder: "@steward" },
        { name: "stewardRef", label: "Steward Contact", type: "ref", refEntity: "core.contact" },
        { name: "hostCell", label: "Host Day-to-Day Space", type: "string", placeholder: "@farm-space" },
        { name: "hostEmail", label: "Host Email", type: "string" },
        { name: "hostPhone", label: "Host Phone", type: "string" },
        { name: "hostBio", label: "Host Bio", type: "text" },
        { name: "hostAvatar", label: "Host Avatar URL", type: "text" },
        { name: "bankTitle", label: "Bank Title", type: "string" },
        { name: "bankAccountAlias", label: "Account Alias", type: "string" },
        { name: "bankAccountNumber", label: "Account Number", type: "string" },
        { name: "bankInstructions", label: "Transfer Instructions", type: "text" },
        { name: "acceptsCash", label: "Accepts Cash on Arrival", type: "boolean", defaultValue: false },
        { name: "cashNotes", label: "Cash Instructions", type: "string" },
        { name: "arrivalSecrets", label: "Private Arrival Directions", type: "text" },
        { name: "verified", label: "Verified Site", type: "boolean", defaultValue: true },
      ],
      listColumns: [
        { field: "title", label: "Stop", format: "text" },
        { field: "region", label: "Region", format: "badge" },
        { field: "town", label: "Town", format: "text" },
        { field: "datesText", label: "Dates", format: "text" },
        { field: "stewardAlias", label: "Steward", format: "text" },
      ],
    }),
    defineEntity({
      id: "tour.session",
      label: "Stop Session",
      pluralLabel: "Stop Sessions",
      description: "Individual tour walk, workbee, workshop, open garden, or shared meal at a stop.",
      titleField: "title",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "cards",
      createIntentId: "tour.createSession",
      actionIntentIds: ["tour.updateSession"],
      archive: {
        archiveIntentId: "tour.archiveSession",
        refField: "sessionId",
      },
      fields: [
        { name: "stopRef", label: "Tour Stop", type: "ref", refEntity: "tour.stop", required: true },
        { name: "title", label: "Session Title", type: "string", required: true },
        { name: "activityType", label: "Activity Type", type: "enum", required: true, options: [...TOUR_ACTIVITY_TYPES], defaultValue: "Guided Tour" },
        { name: "pricingModel", label: "Pricing Model", type: "enum", required: true, options: [...TOUR_PRICING_MODELS], defaultValue: "Free" },
        { name: "priceNzd", label: "Price (NZD)", type: "currency", min: 0, defaultValue: 0 },
        { name: "capacity", label: "Capacity", type: "integer", required: true, min: 1, defaultValue: 20 },
        { name: "scheduleMode", label: "Schedule Mode", type: "enum", required: true, options: [...TOUR_SCHEDULE_MODES], defaultValue: "fixed" },
        { name: "dropInMode", label: "Drop-In Mode", type: "string" },
        { name: "sessionDate", label: "Date / Range", type: "string", required: true },
        { name: "startTime", label: "Start Time", type: "string", placeholder: "10:00" },
        { name: "endTime", label: "End Time", type: "string", placeholder: "12:00" },
        { name: "timeSlotsJson", label: "Multi-Option Slots JSON", type: "text" },
        { name: "scheduleNote", label: "Schedule Note", type: "text" },
        { name: "description", label: "Description", type: "text" },
      ],
      listColumns: [
        { field: "title", label: "Session", format: "text" },
        { field: "activityType", label: "Type", format: "badge" },
        { field: "pricingModel", label: "Pricing", format: "badge" },
        { field: "priceNzd", label: "NZD", format: "currency" },
        { field: "capacity", label: "Cap", format: "number" },
      ],
    }),
    defineEntity({
      id: "tour.stay",
      label: "Overnight Stay",
      pluralLabel: "Overnight Stays",
      description: "Optional low-impact overnight accommodation option hosted at a tour stop.",
      titleField: "title",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "cards",
      createIntentId: "tour.createStay",
      actionIntentIds: ["tour.updateStay"],
      archive: {
        archiveIntentId: "tour.archiveStay",
        refField: "stayId",
      },
      fields: [
        { name: "stopRef", label: "Tour Stop", type: "ref", refEntity: "tour.stop", required: true },
        { name: "title", label: "Stay Title", type: "string", required: true },
        { name: "stayType", label: "Stay Type", type: "enum", required: true, options: [...TOUR_STAY_TYPES], defaultValue: "Tent Sites" },
        { name: "pricePerNight", label: "Price / Night (NZD)", type: "currency", min: 0, defaultValue: 0 },
        { name: "capacity", label: "Units / Spots", type: "integer", required: true, min: 1, defaultValue: 5 },
        { name: "facilitiesCsv", label: "Facilities CSV", type: "string", placeholder: "Compost Toilet,Drinking Water" },
        { name: "description", label: "Description", type: "text" },
      ],
      listColumns: [
        { field: "title", label: "Stay", format: "text" },
        { field: "stayType", label: "Type", format: "badge" },
        { field: "pricePerNight", label: "Per Night", format: "currency" },
        { field: "capacity", label: "Spots", format: "number" },
      ],
    }),
    defineEntity({
      id: "tour.booking",
      label: "Pass Booking",
      pluralLabel: "Pass Bookings",
      description: "Attendee pass registration with session choices, optional stay, proof upload, and direct settlement status.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped", "core.commentable"],
      viewMode: "table",
      createIntentId: "tour.createBooking",
      actionIntentIds: ["tour.confirmBooking", "tour.revertBookingPending", "tour.cancelBooking"],
      fields: [
        { name: "stopRef", label: "Tour Stop", type: "ref", refEntity: "tour.stop", required: true },
        { name: "guestAlias", label: "Guest Handle", type: "string", required: true },
        { name: "guestRef", label: "Guest Contact", type: "ref", refEntity: "core.contact" },
        { name: "guestCell", label: "Guest Day-to-Day Space", type: "string", placeholder: "@traveler-space" },
        { name: "guestEmail", label: "Guest Email", type: "string" },
        { name: "guestPhone", label: "Guest Phone", type: "string" },
        { name: "partySize", label: "Party Size", type: "integer", min: 1, defaultValue: 1 },
        { name: "companionsJson", label: "Companions JSON", type: "text" },
        { name: "podPayMode", label: "Pod Pay Mode", type: "enum", options: [...TOUR_POD_PAY_MODES], defaultValue: "together" },
        { name: "sessionRefsCsv", label: "Session IDs CSV", type: "string" },
        { name: "sessionChoicesJson", label: "Session Choices JSON", type: "text" },
        { name: "stayRef", label: "Overnight Stay", type: "ref", refEntity: "tour.stay" },
        { name: "stayNights", label: "Stay Nights", type: "integer", min: 0, defaultValue: 0 },
        { name: "dietaryNotes", label: "Dietary / Access Notes", type: "text" },
        { name: "swapOfferings", label: "Swap Offerings", type: "text" },
        { name: "paymentMethod", label: "Payment Method", type: "enum", options: [...TOUR_PAYMENT_METHODS], defaultValue: "free_koha" },
        { name: "totalNzdDue", label: "Total Due (NZD)", type: "currency", min: 0, defaultValue: 0 },
        { name: "status", label: "Status", type: "enum", options: [...TOUR_BOOKING_STATUSES], defaultValue: "Confirmed" },
        { name: "timeRequestStatus", label: "Time Request", type: "enum", options: [...TOUR_TIME_REQUEST_STATUSES], defaultValue: "none" },
        { name: "requestedDate", label: "Requested Date", type: "string" },
        { name: "requestedTime", label: "Requested Time", type: "string" },
        { name: "timeRequestNote", label: "Time Request Note", type: "string" },
        { name: "paymentProofUrl", label: "Payment Proof", type: "text" },
        { name: "arrivalUnlocked", label: "Arrival Unlocked", type: "boolean", defaultValue: false },
        { name: "isHostCompanion", label: "Host Companion Entry", type: "boolean", defaultValue: false },
      ],
      listColumns: [
        { field: "alias", label: "Reference", format: "text" },
        { field: "guestAlias", label: "Guest", format: "text" },
        { field: "partySize", label: "Party", format: "number" },
        { field: "totalNzdDue", label: "Due", format: "currency" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
    defineEntity({
      id: "tour.roadtripItem",
      label: "Roadtrip Stop",
      pluralLabel: "Roadtrip Stops",
      description: "Saved stop on a traveler's planned roadtrip.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "cards",
      createIntentId: "tour.toggleRoadtripStop",
      fields: [
        { name: "travelerAlias", label: "Traveler Handle", type: "string", required: true },
        { name: "stopRef", label: "Tour Stop", type: "string", required: true, placeholder: "stop-id or @tour-hub::stop-id" },
        { name: "sourceCell", label: "Source Tour Space", type: "string", placeholder: "@tour-hub" },
        { name: "stopTitle", label: "Stop Title", type: "string" },
        { name: "note", label: "Note", type: "string" },
      ],
      listColumns: [
        { field: "travelerAlias", label: "Traveler", format: "text" },
        { field: "stopRef", label: "Stop", format: "ref" },
        { field: "note", label: "Note", format: "text" },
      ],
    }),
    defineEntity({
      id: "tour.hostInvite",
      label: "Host Invite",
      pluralLabel: "Host Invites",
      description: "Direct invitation sent to growers or educators to add a stop to the tour.",
      titleField: "alias",
      traits: ["core.aliased", "core.timestamped"],
      viewMode: "cards",
      createIntentId: "tour.createHostInvite",
      actionIntentIds: ["tour.updateHostInviteStatus"],
      fields: [
        { name: "inviterAlias", label: "Inviter Handle", type: "string", required: true },
        { name: "recipientAlias", label: "Recipient Handle", type: "string", required: true },
        { name: "targetCell", label: "Recipient Day-to-Day Space", type: "string", placeholder: "@grower-space" },
        { name: "suggestedRegion", label: "Suggested Region", type: "string" },
        { name: "recipientEmail", label: "Recipient Email", type: "string" },
        { name: "inviteNote", label: "Direct Note", type: "text" },
        { name: "status", label: "Status", type: "enum", options: [...TOUR_INVITE_STATUSES], defaultValue: "pending" },
      ],
      listColumns: [
        { field: "alias", label: "Code", format: "text" },
        { field: "recipientAlias", label: "Recipient", format: "text" },
        { field: "suggestedRegion", label: "Region", format: "badge" },
        { field: "status", label: "Status", format: "badge" },
      ],
    }),
  ],
  intents: [
    defineIntent({
      id: "tour.createLeg",
      label: "Create Regional Leg",
      description: "Add a regional rollout leg to the tour schedule.",
      category: "entity",
      targetEntityId: "tour.leg",
      summaryTemplate: "Created regional leg {title}",
      fields: [
        { name: "alias", label: "Leg Handle", type: "string", required: true, placeholder: "#leg-01" },
        { name: "legCode", label: "Leg Code", type: "string", placeholder: "Leg 01" },
        { name: "title", label: "Region Title", type: "string", required: true },
        { name: "island", label: "Island / Zone", type: "enum", required: true, options: [...TOUR_ISLANDS], defaultValue: "North Island" },
        { name: "startDate", label: "Start Date", type: "date", required: true },
        { name: "endDate", label: "End Date", type: "date", required: true },
        { name: "datesText", label: "Display Dates", type: "string", required: true },
        { name: "summary", label: "Regional Summary", type: "text" },
        { name: "lat", label: "Latitude", type: "number" },
        { name: "lng", label: "Longitude", type: "number" },
        { name: "sortOrder", label: "Sort Order", type: "integer", defaultValue: 1 },
      ],
    }),
    defineIntent({
      id: "tour.updateLeg",
      label: "Update Regional Leg",
      description: "Modify a regional rollout leg.",
      category: "entity",
      targetEntityId: "tour.leg",
      summaryTemplate: "Updated regional leg {title}",
      fields: [
        { name: "legId", label: "Leg", type: "ref", refEntity: "tour.leg", required: true },
        { name: "alias", label: "Leg Handle", type: "string" },
        { name: "legCode", label: "Leg Code", type: "string" },
        { name: "title", label: "Region Title", type: "string", required: true },
        { name: "island", label: "Island / Zone", type: "enum", options: [...TOUR_ISLANDS] },
        { name: "startDate", label: "Start Date", type: "date" },
        { name: "endDate", label: "End Date", type: "date" },
        { name: "datesText", label: "Display Dates", type: "string" },
        { name: "summary", label: "Regional Summary", type: "text" },
        { name: "lat", label: "Latitude", type: "number" },
        { name: "lng", label: "Longitude", type: "number" },
        { name: "sortOrder", label: "Sort Order", type: "integer" },
      ],
    }),
    defineIntent({
      id: "tour.archiveLeg",
      label: "Archive Regional Leg",
      description: "Archive a regional rollout leg while keeping history.",
      category: "entity",
      targetEntityId: "tour.leg",
      summaryTemplate: "Archived leg {legId}",
      fields: [{ name: "legId", label: "Leg", type: "ref", refEntity: "tour.leg", required: true }],
    }),
    defineIntent({
      id: "tour.restoreLeg",
      label: "Restore Regional Leg",
      description: "Restore an archived regional rollout leg.",
      category: "entity",
      targetEntityId: "tour.leg",
      summaryTemplate: "Restored leg {legId}",
      fields: [{ name: "legId", label: "Leg", type: "ref", refEntity: "tour.leg", required: true }],
    }),
    defineIntent({
      id: "tour.createStop",
      label: "Create Tour Stop",
      description: "Register a hosted property or event stop on the tour.",
      category: "entity",
      targetEntityId: "tour.stop",
      summaryTemplate: "Created tour stop {title}",
      fields: [
        { name: "alias", label: "Stop Handle", type: "string", required: true, placeholder: "#stop-slug" },
        { name: "title", label: "Stop Title", type: "string", required: true },
        { name: "legRef", label: "Regional Leg", type: "ref", refEntity: "tour.leg", required: true },
        { name: "region", label: "Region", type: "string", required: true },
        { name: "town", label: "Town / District", type: "string", required: true },
        { name: "datesText", label: "Display Dates", type: "string", required: true },
        { name: "startDate", label: "Start Date", type: "date", required: true },
        { name: "endDate", label: "End Date", type: "date", required: true },
        { name: "landScale", label: "Site Scale", type: "string" },
        { name: "publicArea", label: "Public Area Note", type: "string" },
        { name: "landVision", label: "Land Vision", type: "text" },
        { name: "siteHistory", label: "Site History", type: "text" },
        { name: "featuresCsv", label: "Features CSV", type: "string" },
        { name: "heroImage", label: "Hero Image URL", type: "text" },
        { name: "stewardAlias", label: "Steward Handle", type: "string", required: true },
        { name: "stewardRef", label: "Steward Contact", type: "ref", refEntity: "core.contact" },
        { name: "hostCell", label: "Host Day-to-Day Space", type: "string", placeholder: "@farm-space" },
        { name: "hostEmail", label: "Host Email", type: "string" },
        { name: "hostPhone", label: "Host Phone", type: "string" },
        { name: "hostBio", label: "Host Bio", type: "text" },
        { name: "hostAvatar", label: "Host Avatar URL", type: "text" },
        { name: "bankTitle", label: "Bank Title", type: "string" },
        { name: "bankAccountAlias", label: "Account Alias", type: "string" },
        { name: "bankAccountNumber", label: "Account Number", type: "string" },
        { name: "bankInstructions", label: "Transfer Instructions", type: "text" },
        { name: "acceptsCash", label: "Accepts Cash on Arrival", type: "boolean", defaultValue: false },
        { name: "cashNotes", label: "Cash Instructions", type: "string" },
        { name: "arrivalSecrets", label: "Private Arrival Directions", type: "text" },
        { name: "verified", label: "Verified Site", type: "boolean", defaultValue: true },
      ],
    }),
    defineIntent({
      id: "tour.updateStop",
      label: "Update Tour Stop",
      description: "Update a stop's description, dates, systems, steward profile, or arrival notes.",
      category: "entity",
      targetEntityId: "tour.stop",
      summaryTemplate: "Updated tour stop {title}",
      fields: [
        { name: "stopId", label: "Stop", type: "ref", refEntity: "tour.stop", required: true },
        { name: "alias", label: "Stop Handle", type: "string" },
        { name: "title", label: "Stop Title", type: "string", required: true },
        { name: "legRef", label: "Regional Leg", type: "ref", refEntity: "tour.leg" },
        { name: "region", label: "Region", type: "string" },
        { name: "town", label: "Town / District", type: "string" },
        { name: "datesText", label: "Display Dates", type: "string" },
        { name: "startDate", label: "Start Date", type: "date" },
        { name: "endDate", label: "End Date", type: "date" },
        { name: "landScale", label: "Site Scale", type: "string" },
        { name: "publicArea", label: "Public Area Note", type: "string" },
        { name: "landVision", label: "Land Vision", type: "text" },
        { name: "siteHistory", label: "Site History", type: "text" },
        { name: "featuresCsv", label: "Features CSV", type: "string" },
        { name: "heroImage", label: "Hero Image URL", type: "text" },
        { name: "stewardAlias", label: "Steward Handle", type: "string" },
        { name: "hostCell", label: "Host Day-to-Day Space", type: "string", placeholder: "@farm-space" },
        { name: "hostEmail", label: "Host Email", type: "string" },
        { name: "hostPhone", label: "Host Phone", type: "string" },
        { name: "hostBio", label: "Host Bio", type: "text" },
        { name: "hostAvatar", label: "Host Avatar URL", type: "text" },
        { name: "arrivalSecrets", label: "Private Arrival Directions", type: "text" },
        { name: "verified", label: "Verified Site", type: "boolean" },
      ],
    }),
    defineIntent({
      id: "tour.updateSettlement",
      label: "Update Settlement Details",
      description: "Configure direct bank transfer and cash-on-arrival settings for a tour stop.",
      category: "entity",
      targetEntityId: "tour.stop",
      summaryTemplate: "Updated settlement settings for {stopId}",
      fields: [
        { name: "stopId", label: "Stop", type: "ref", refEntity: "tour.stop", required: true },
        { name: "bankTitle", label: "Bank Title", type: "string" },
        { name: "bankAccountAlias", label: "Account Alias", type: "string" },
        { name: "bankAccountNumber", label: "Account Number", type: "string" },
        { name: "bankInstructions", label: "Transfer Instructions", type: "text" },
        { name: "acceptsCash", label: "Accepts Cash on Arrival", type: "boolean" },
        { name: "cashNotes", label: "Cash Instructions", type: "string" },
      ],
    }),
    defineIntent({
      id: "tour.archiveStop",
      label: "Archive Tour Stop",
      description: "Hide a tour stop from active listings without losing event history.",
      category: "entity",
      targetEntityId: "tour.stop",
      summaryTemplate: "Archived tour stop {stopId}",
      fields: [{ name: "stopId", label: "Stop", type: "ref", refEntity: "tour.stop", required: true }],
    }),
    defineIntent({
      id: "tour.restoreStop",
      label: "Restore Tour Stop",
      description: "Restore a previously archived tour stop.",
      category: "entity",
      targetEntityId: "tour.stop",
      summaryTemplate: "Restored tour stop {stopId}",
      fields: [{ name: "stopId", label: "Stop", type: "ref", refEntity: "tour.stop", required: true }],
    }),
    defineIntent({
      id: "tour.createSession",
      label: "Add Stop Session",
      description: "Create a fixed, multi-option, drop-in, or flexi session for a tour stop.",
      category: "entity",
      targetEntityId: "tour.session",
      summaryTemplate: "Added session {title}",
      fields: [
        { name: "alias", label: "Session Handle", type: "string", required: true, placeholder: "#session-slug" },
        { name: "stopRef", label: "Tour Stop", type: "ref", refEntity: "tour.stop", required: true },
        { name: "title", label: "Session Title", type: "string", required: true },
        { name: "activityType", label: "Activity Type", type: "enum", required: true, options: [...TOUR_ACTIVITY_TYPES], defaultValue: "Guided Tour" },
        { name: "pricingModel", label: "Pricing Model", type: "enum", required: true, options: [...TOUR_PRICING_MODELS], defaultValue: "Free" },
        { name: "priceNzd", label: "Price (NZD)", type: "currency", min: 0, defaultValue: 0 },
        { name: "capacity", label: "Capacity", type: "integer", required: true, min: 1, defaultValue: 20 },
        { name: "scheduleMode", label: "Schedule Mode", type: "enum", required: true, options: [...TOUR_SCHEDULE_MODES], defaultValue: "fixed" },
        { name: "dropInMode", label: "Drop-In Mode", type: "string" },
        { name: "sessionDate", label: "Date / Range", type: "string", required: true },
        { name: "startTime", label: "Start Time", type: "string" },
        { name: "endTime", label: "End Time", type: "string" },
        { name: "timeSlotsJson", label: "Multi-Option Slots JSON", type: "text" },
        { name: "scheduleNote", label: "Schedule Note", type: "text" },
        { name: "description", label: "Description", type: "text" },
      ],
    }),
    defineIntent({
      id: "tour.updateSession",
      label: "Update Stop Session",
      description: "Update timing, capacity, or pricing of a stop session.",
      category: "entity",
      targetEntityId: "tour.session",
      summaryTemplate: "Updated session {title}",
      fields: [
        { name: "sessionId", label: "Session", type: "ref", refEntity: "tour.session", required: true },
        { name: "alias", label: "Session Handle", type: "string" },
        { name: "title", label: "Session Title", type: "string", required: true },
        { name: "activityType", label: "Activity Type", type: "enum", options: [...TOUR_ACTIVITY_TYPES] },
        { name: "pricingModel", label: "Pricing Model", type: "enum", options: [...TOUR_PRICING_MODELS] },
        { name: "priceNzd", label: "Price (NZD)", type: "currency", min: 0 },
        { name: "capacity", label: "Capacity", type: "integer", min: 1 },
        { name: "scheduleMode", label: "Schedule Mode", type: "enum", options: [...TOUR_SCHEDULE_MODES] },
        { name: "dropInMode", label: "Drop-In Mode", type: "string" },
        { name: "sessionDate", label: "Date / Range", type: "string" },
        { name: "startTime", label: "Start Time", type: "string" },
        { name: "endTime", label: "End Time", type: "string" },
        { name: "timeSlotsJson", label: "Multi-Option Slots JSON", type: "text" },
        { name: "scheduleNote", label: "Schedule Note", type: "text" },
        { name: "description", label: "Description", type: "text" },
      ],
    }),
    defineIntent({
      id: "tour.archiveSession",
      label: "Archive Stop Session",
      description: "Hide a session from active listings.",
      category: "entity",
      targetEntityId: "tour.session",
      summaryTemplate: "Archived session {sessionId}",
      fields: [{ name: "sessionId", label: "Session", type: "ref", refEntity: "tour.session", required: true }],
    }),
    defineIntent({
      id: "tour.createStay",
      label: "Add Overnight Stay",
      description: "Add an optional overnight accommodation listing for a stop.",
      category: "entity",
      targetEntityId: "tour.stay",
      summaryTemplate: "Added stay option {title}",
      fields: [
        { name: "alias", label: "Stay Handle", type: "string", required: true, placeholder: "#stay-slug" },
        { name: "stopRef", label: "Tour Stop", type: "ref", refEntity: "tour.stop", required: true },
        { name: "title", label: "Stay Title", type: "string", required: true },
        { name: "stayType", label: "Stay Type", type: "enum", required: true, options: [...TOUR_STAY_TYPES], defaultValue: "Tent Sites" },
        { name: "pricePerNight", label: "Price / Night (NZD)", type: "currency", min: 0, defaultValue: 0 },
        { name: "capacity", label: "Units / Spots", type: "integer", required: true, min: 1, defaultValue: 5 },
        { name: "facilitiesCsv", label: "Facilities CSV", type: "string" },
        { name: "description", label: "Description", type: "text" },
      ],
    }),
    defineIntent({
      id: "tour.updateStay",
      label: "Update Overnight Stay",
      description: "Edit price, capacity, or facilities for a stay option.",
      category: "entity",
      targetEntityId: "tour.stay",
      summaryTemplate: "Updated stay option {title}",
      fields: [
        { name: "stayId", label: "Stay", type: "ref", refEntity: "tour.stay", required: true },
        { name: "alias", label: "Stay Handle", type: "string" },
        { name: "title", label: "Stay Title", type: "string", required: true },
        { name: "stayType", label: "Stay Type", type: "enum", options: [...TOUR_STAY_TYPES] },
        { name: "pricePerNight", label: "Price / Night (NZD)", type: "currency", min: 0 },
        { name: "capacity", label: "Units / Spots", type: "integer", min: 1 },
        { name: "facilitiesCsv", label: "Facilities CSV", type: "string" },
        { name: "description", label: "Description", type: "text" },
      ],
    }),
    defineIntent({
      id: "tour.archiveStay",
      label: "Archive Overnight Stay",
      description: "Hide an overnight stay option from active listings.",
      category: "entity",
      targetEntityId: "tour.stay",
      summaryTemplate: "Archived stay {stayId}",
      fields: [{ name: "stayId", label: "Stay", type: "ref", refEntity: "tour.stay", required: true }],
    }),
    defineIntent({
      id: "tour.createBooking",
      label: "Register Tour Pass",
      description: "Create a guest pass booking with session selections, optional overnight stay, and direct settlement state.",
      category: "register",
      targetEntityId: "tour.booking",
      supportsEffectiveDate: true,
      summaryTemplate: "Registered booking for {guestAlias}",
      fields: [
        { name: "alias", label: "Booking Reference", type: "string", placeholder: "Auto-generated PASS-XXXX" },
        { name: "stopRef", label: "Tour Stop", type: "ref", refEntity: "tour.stop", required: true },
        { name: "guestAlias", label: "Guest Handle", type: "string", required: true, placeholder: "@traveler" },
        { name: "guestRef", label: "Guest Contact", type: "ref", refEntity: "core.contact" },
        { name: "guestCell", label: "Guest Day-to-Day Space", type: "string", placeholder: "@traveler-space" },
        { name: "guestEmail", label: "Guest Email", type: "string" },
        { name: "guestPhone", label: "Guest Phone", type: "string" },
        { name: "partySize", label: "Party Size", type: "integer", min: 1, defaultValue: 1 },
        { name: "companionsJson", label: "Companions JSON", type: "text" },
        { name: "podPayMode", label: "Pod Pay Mode", type: "enum", options: [...TOUR_POD_PAY_MODES], defaultValue: "together" },
        { name: "sessionRefsCsv", label: "Session IDs CSV", type: "string" },
        { name: "sessionChoicesJson", label: "Session Choices JSON", type: "text" },
        { name: "stayRef", label: "Overnight Stay", type: "ref", refEntity: "tour.stay" },
        { name: "stayNights", label: "Stay Nights", type: "integer", min: 0, defaultValue: 0 },
        { name: "dietaryNotes", label: "Dietary / Access Notes", type: "text" },
        { name: "swapOfferings", label: "Swap Offerings", type: "text" },
        { name: "paymentMethod", label: "Payment Method", type: "enum", options: [...TOUR_PAYMENT_METHODS], defaultValue: "free_koha" },
        { name: "totalNzdDue", label: "Total Due (NZD)", type: "currency", min: 0, defaultValue: 0 },
        { name: "status", label: "Initial Status", type: "enum", options: [...TOUR_BOOKING_STATUSES] },
        { name: "requestedDate", label: "Requested Date", type: "string" },
        { name: "requestedTime", label: "Requested Time", type: "string" },
        { name: "timeRequestNote", label: "Time Request Note", type: "string" },
        { name: "isHostCompanion", label: "Host Companion Entry", type: "boolean", defaultValue: false },
      ],
    }),
    defineIntent({
      id: "tour.confirmBooking",
      label: "Confirm Booking & Unlock Arrival",
      description: "Verify payment or approval on a booking and unlock private arrival directions.",
      category: "register",
      targetEntityId: "tour.booking",
      supportsEffectiveDate: true,
      summaryTemplate: "Confirmed booking {bookingId}",
      fields: [{ name: "bookingId", label: "Booking", type: "ref", refEntity: "tour.booking", required: true }],
    }),
    defineIntent({
      id: "tour.revertBookingPending",
      label: "Revert Booking to Pending",
      description: "Move a confirmed booking back to awaiting payment and lock arrival directions.",
      category: "register",
      targetEntityId: "tour.booking",
      supportsEffectiveDate: true,
      summaryTemplate: "Reverted booking {bookingId} to pending",
      fields: [{ name: "bookingId", label: "Booking", type: "ref", refEntity: "tour.booking", required: true }],
    }),
    defineIntent({
      id: "tour.cancelBooking",
      label: "Cancel Booking",
      description: "Cancel a booking and release reserved session and stay capacity.",
      category: "register",
      targetEntityId: "tour.booking",
      supportsEffectiveDate: true,
      summaryTemplate: "Cancelled booking {bookingId}",
      fields: [
        { name: "bookingId", label: "Booking", type: "ref", refEntity: "tour.booking", required: true },
        { name: "reason", label: "Reason", type: "string" },
      ],
    }),
    defineIntent({
      id: "tour.attachPaymentProof",
      label: "Attach Payment Proof",
      description: "Attach a compressed transfer screenshot or receipt URL to a booking.",
      category: "entity",
      targetEntityId: "tour.booking",
      summaryTemplate: "Attached payment proof to {bookingId}",
      fields: [
        { name: "bookingId", label: "Booking", type: "ref", refEntity: "tour.booking", required: true },
        { name: "paymentProofUrl", label: "Proof Data URL / Link", type: "text", required: true },
      ],
    }),
    defineIntent({
      id: "tour.confirmArrivalTime",
      label: "Confirm Drop-In Arrival Time",
      description: "Confirm or update a guest's requested arrival date and time window.",
      category: "entity",
      targetEntityId: "tour.booking",
      summaryTemplate: "Confirmed arrival time for {bookingId}",
      fields: [
        { name: "bookingId", label: "Booking", type: "ref", refEntity: "tour.booking", required: true },
        { name: "requestedDate", label: "Confirmed Date", type: "string" },
        { name: "requestedTime", label: "Confirmed Time", type: "string" },
      ],
    }),
    defineIntent({
      id: "tour.toggleRoadtripStop",
      label: "Toggle Roadtrip Stop",
      description: "Add or remove a tour stop from a traveler's roadtrip list.",
      category: "entity",
      targetEntityId: "tour.roadtripItem",
      summaryTemplate: "Updated roadtrip for {travelerAlias}",
      fields: [
        { name: "travelerAlias", label: "Traveler Handle", type: "string", required: true },
        { name: "stopRef", label: "Tour Stop", type: "string", required: true, placeholder: "stop-id or @tour-hub::stop-id" },
        { name: "sourceCell", label: "Source Tour Space", type: "string", placeholder: "@tour-hub" },
        { name: "stopTitle", label: "Stop Title", type: "string" },
        { name: "note", label: "Note", type: "string" },
      ],
    }),
    defineIntent({
      id: "tour.createHostInvite",
      label: "Create Host Invite",
      description: "Generate a direct invite code for a grower or educator to join the tour.",
      category: "entity",
      targetEntityId: "tour.hostInvite",
      summaryTemplate: "Invited {recipientAlias} to host",
      fields: [
        { name: "alias", label: "Invite Code", type: "string", placeholder: "Auto-generated #INV-XXXX" },
        { name: "inviterAlias", label: "Inviter Handle", type: "string", required: true },
        { name: "recipientAlias", label: "Recipient Handle", type: "string", required: true },
        { name: "targetCell", label: "Recipient Day-to-Day Space", type: "string", placeholder: "@grower-space" },
        { name: "suggestedRegion", label: "Suggested Region", type: "string" },
        { name: "recipientEmail", label: "Recipient Email", type: "string" },
        { name: "inviteNote", label: "Direct Note", type: "text" },
      ],
    }),
    defineIntent({
      id: "tour.updateHostInviteStatus",
      label: "Update Host Invite Status",
      description: "Mark a host invite as accepted or revoked.",
      category: "entity",
      targetEntityId: "tour.hostInvite",
      summaryTemplate: "Set invite {inviteId} to {status}",
      fields: [
        { name: "inviteId", label: "Invite", type: "ref", refEntity: "tour.hostInvite", required: true },
        { name: "status", label: "Status", type: "enum", required: true, options: [...TOUR_INVITE_STATUSES] },
      ],
    }),
    defineIntent({
      id: "tour.updateTravelerProfile",
      label: "Update Traveler Profile",
      description: "Attach or update traveler preferences, bio, swaps, and companion rules on a directory handle.",
      category: "entity",
      targetTraitId: "tour.traveler",
      summaryTemplate: "Updated traveler profile for {contactId}",
      fields: [
        { name: "contactId", label: "Directory Handle", type: "ref", refEntity: "core.contact", required: true },
        { name: "homeRegion", label: "Home Region", type: "string" },
        { name: "travelStyle", label: "Travel Style", type: "enum", options: [...TOUR_TRAVEL_STYLES] },
        { name: "bio", label: "Community Bio", type: "text" },
        { name: "avatarUrl", label: "Avatar URL", type: "string" },
        { name: "seedSwaps", label: "Seed & Plant Swap Offerings", type: "text" },
        { name: "emergencyContact", label: "Emergency Contact", type: "string" },
        { name: "dietaryNotes", label: "Dietary / Accessibility Notes", type: "string" },
        { name: "showBookingsPublic", label: "Show Bookings Publicly", type: "boolean" },
        { name: "allowCompanionBooking", label: "Allow Companion Booking", type: "boolean" },
        { name: "companionsJson", label: "Companions JSON", type: "text" },
      ],
    }),
  ],
  registers: [
    defineRegister({
      id: "tour.capacityLedger",
      label: "Session & Stay Capacity",
      description: "Deterministic remaining-spots ledger folding active bookings against session and stay capacities.",
      columns: [
        { key: "itemKind", label: "Kind", format: "badge" },
        { key: "stopAlias", label: "Stop", format: "text" },
        { key: "itemTitle", label: "Session / Stay", format: "text" },
        { key: "capacity", label: "Cap", format: "number" },
        { key: "booked", label: "Booked", format: "number" },
        { key: "spotsLeft", label: "Left", format: "number" },
        { key: "standing", label: "Standing", format: "badge" },
      ],
    }),
    defineRegister({
      id: "tour.settlementLedger",
      label: "Host Direct Settlements",
      description: "Deterministic registration counts, pending transfers, and cleared NZD totals per tour stop.",
      columns: [
        { key: "stopAlias", label: "Stop", format: "text" },
        { key: "stopTitle", label: "Title", format: "text" },
        { key: "registrations", label: "Parties", format: "number" },
        { key: "pendingCount", label: "Pending", format: "number" },
        { key: "confirmedCount", label: "Confirmed", format: "number" },
        { key: "pendingNzd", label: "Pending NZD", format: "currency" },
        { key: "clearedNzd", label: "Cleared NZD", format: "currency" },
      ],
    }),
  ],
});

export function reduceCapacityLedger(
  _sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const stops = entities["tour.stop"] ?? {};
  const sessions = Object.values(entities["tour.session"] ?? {}).filter((s) => s.data?.archived !== true);
  const stays = Object.values(entities["tour.stay"] ?? {}).filter((s) => s.data?.archived !== true);
  const activeBookings = Object.values(entities["tour.booking"] ?? {}).filter(
    (b) => b.data?.archived !== true && String(b.data?.status ?? "") !== "Cancelled",
  );

  const sessionBooked = new Map<string, number>();
  const stayBooked = new Map<string, number>();

  for (const booking of activeBookings) {
    const partySize = Math.max(1, Number(booking.data?.partySize ?? 1));
    for (const sid of parseCsvIds(booking.data?.sessionRefsCsv)) {
      sessionBooked.set(sid, (sessionBooked.get(sid) ?? 0) + partySize);
    }
    const stayRef = String(booking.data?.stayRef ?? "").trim();
    const stayNights = Number(booking.data?.stayNights ?? 0);
    if (stayRef && stayNights > 0) {
      stayBooked.set(stayRef, (stayBooked.get(stayRef) ?? 0) + 1);
    }
  }

  const rows: RegisterRow[] = [];

  for (const ses of sessions) {
    const stopId = String(ses.data?.stopRef ?? "");
    const stopAlias = String(stops[stopId]?.data?.alias ?? stopId);
    const capacity = Math.max(0, Number(ses.data?.capacity ?? 0));
    const booked = sessionBooked.get(ses.id) ?? 0;
    const spotsLeft = Math.max(0, capacity - booked);
    rows.push({
      groupKey: `session:${ses.id}`,
      values: {
        itemId: ses.id,
        itemKind: "session",
        stopRef: stopId,
        stopAlias,
        itemTitle: String(ses.data?.title ?? ses.data?.alias ?? ses.id),
        capacity,
        booked,
        spotsLeft,
        standing: spotsLeft === 0 ? "Full" : spotsLeft <= 3 ? "Limited" : "Open",
      },
    });
  }

  for (const stay of stays) {
    const stopId = String(stay.data?.stopRef ?? "");
    const stopAlias = String(stops[stopId]?.data?.alias ?? stopId);
    const capacity = Math.max(0, Number(stay.data?.capacity ?? 0));
    const booked = stayBooked.get(stay.id) ?? 0;
    const spotsLeft = Math.max(0, capacity - booked);
    rows.push({
      groupKey: `stay:${stay.id}`,
      values: {
        itemId: stay.id,
        itemKind: "stay",
        stopRef: stopId,
        stopAlias,
        itemTitle: String(stay.data?.title ?? stay.data?.alias ?? stay.id),
        capacity,
        booked,
        spotsLeft,
        standing: spotsLeft === 0 ? "Full" : spotsLeft <= 2 ? "Limited" : "Open",
      },
    });
  }

  return rows.sort((a, b) =>
    `${String(a.values.stopAlias)}:${String(a.values.itemKind)}:${String(a.values.itemTitle)}`.localeCompare(
      `${String(b.values.stopAlias)}:${String(b.values.itemKind)}:${String(b.values.itemTitle)}`,
    ),
  );
}

export function reduceSettlementLedger(
  _sortedEntries: RegisterEntry[],
  entities: Record<string, Record<string, EntityRecord>>,
): RegisterRow[] {
  const stops = Object.values(entities["tour.stop"] ?? {}).filter((s) => s.data?.archived !== true);
  const bookings = Object.values(entities["tour.booking"] ?? {}).filter((b) => b.data?.archived !== true);
  const rows: RegisterRow[] = [];

  for (const stop of stops) {
    const stopBookings = bookings.filter((b) => String(b.data?.stopRef ?? "") === stop.id);
    let registrations = 0;
    let pendingCount = 0;
    let confirmedCount = 0;
    let pendingNzd = 0;
    let clearedNzd = 0;

    for (const b of stopBookings) {
      const status = String(b.data?.status ?? "");
      if (status === "Cancelled") continue;
      registrations += 1;
      const due = Math.max(0, Number(b.data?.totalNzdDue ?? 0));
      if (status === "Confirmed") {
        confirmedCount += 1;
        clearedNzd += due;
      } else {
        pendingCount += 1;
        pendingNzd += due;
      }
    }

    rows.push({
      groupKey: stop.id,
      values: {
        stopId: stop.id,
        stopAlias: String(stop.data?.alias ?? stop.id),
        stopTitle: String(stop.data?.title ?? stop.data?.alias ?? stop.id),
        registrations,
        pendingCount,
        confirmedCount,
        pendingNzd: Math.round(pendingNzd * 100) / 100,
        clearedNzd: Math.round(clearedNzd * 100) / 100,
      },
    });
  }

  return rows.sort((a, b) => String(a.values.stopTitle).localeCompare(String(b.values.stopTitle)));
}

function emitTourPulse(ctx: ProjectionContext, stopId: string, event: Parameters<AppRuntimeHandler["applyEvent"]>[0]) {
  const key = stopId || "all";
  ctx.emitRegisterEntry("tour.capacityLedger", key, event, { stopId: key });
  ctx.emitRegisterEntry("tour.settlementLedger", key, event, { stopId: key });
}

export const tourHandler = defineAppHandler(tourApp, {
  appId: "tour",
  applyEvent(event, ctx) {
    const p = event.payload;
    switch (event.intentId) {
      case "tour.createLeg": {
        ctx.upsertEntity(
          "tour.leg",
          event.id,
          {
            alias: normalizeSlugHandle(p.alias, "#", "#leg"),
            legCode: String(p.legCode ?? "").trim(),
            title: String(p.title ?? "Region").trim(),
            island: String(p.island ?? "North Island"),
            startDate: String(p.startDate ?? event.effectiveDate),
            endDate: String(p.endDate ?? event.effectiveDate),
            datesText: String(p.datesText ?? p.startDate ?? ""),
            summary: String(p.summary ?? ""),
            lat: p.lat !== undefined && p.lat !== "" ? Number(p.lat) : null,
            lng: p.lng !== undefined && p.lng !== "" ? Number(p.lng) : null,
            sortOrder: Number(p.sortOrder ?? 1),
            archived: false,
          },
          event,
        );
        break;
      }
      case "tour.updateLeg": {
        const legId = resolveRefByIdOrAlias(ctx, "tour.leg", p.legId, "#");
        const existing = ctx.entities["tour.leg"]?.[legId];
        if (!existing) break;
        ctx.upsertEntity(
          "tour.leg",
          legId,
          {
            ...(p.alias !== undefined ? { alias: normalizeSlugHandle(p.alias, "#", String(existing.data?.alias ?? "#leg")) } : {}),
            ...(p.legCode !== undefined ? { legCode: String(p.legCode ?? "").trim() } : {}),
            title: String(p.title ?? existing.data?.title ?? "Region").trim(),
            ...(p.island !== undefined ? { island: String(p.island) } : {}),
            ...(p.startDate !== undefined ? { startDate: String(p.startDate) } : {}),
            ...(p.endDate !== undefined ? { endDate: String(p.endDate) } : {}),
            ...(p.datesText !== undefined ? { datesText: String(p.datesText) } : {}),
            ...(p.summary !== undefined ? { summary: String(p.summary ?? "") } : {}),
            ...(p.lat !== undefined && p.lat !== "" ? { lat: Number(p.lat) } : {}),
            ...(p.lng !== undefined && p.lng !== "" ? { lng: Number(p.lng) } : {}),
            ...(p.sortOrder !== undefined ? { sortOrder: Number(p.sortOrder) } : {}),
          },
          event,
        );
        break;
      }
      case "tour.archiveLeg":
      case "tour.restoreLeg": {
        const legId = resolveRefByIdOrAlias(ctx, "tour.leg", p.legId, "#");
        if (!ctx.entities["tour.leg"]?.[legId]) break;
        ctx.upsertEntity("tour.leg", legId, { archived: event.intentId === "tour.archiveLeg" }, event);
        break;
      }
      case "tour.createStop": {
        const legRef = resolveRefByIdOrAlias(ctx, "tour.leg", p.legRef, "#");
        const stewardAlias = normalizeSlugHandle(p.stewardAlias ?? event.actorAlias, "@", "@steward");
        ctx.upsertEntity(
          "tour.stop",
          event.id,
          {
            alias: normalizeSlugHandle(p.alias, "#", "#stop"),
            title: String(p.title ?? "Tour Stop").trim(),
            legRef,
            region: String(p.region ?? "").trim(),
            town: String(p.town ?? "").trim(),
            datesText: String(p.datesText ?? p.startDate ?? "").trim(),
            startDate: String(p.startDate ?? event.effectiveDate),
            endDate: String(p.endDate ?? p.startDate ?? event.effectiveDate),
            landScale: String(p.landScale ?? "").trim(),
            publicArea: String(p.publicArea ?? "").trim(),
            landVision: String(p.landVision ?? "").trim(),
            siteHistory: String(p.siteHistory ?? "").trim(),
            featuresCsv: String(p.featuresCsv ?? "").trim(),
            heroImage: String(p.heroImage ?? "").trim(),
            stewardAlias,
            ...(p.stewardRef ? { stewardRef: resolveRefByIdOrAlias(ctx, "core.contact", p.stewardRef, "@") } : {}),
            hostCell: p.hostCell ? normalizeSlugHandle(p.hostCell, "@", "") : "",
            hostEmail: String(p.hostEmail ?? "").trim(),
            hostPhone: String(p.hostPhone ?? "").trim(),
            hostBio: String(p.hostBio ?? "").trim(),
            hostAvatar: String(p.hostAvatar ?? "").trim(),
            bankTitle: String(p.bankTitle ?? "").trim(),
            bankAccountAlias: String(p.bankAccountAlias ?? "").trim(),
            bankAccountNumber: String(p.bankAccountNumber ?? "").trim(),
            bankInstructions: String(p.bankInstructions ?? "").trim(),
            acceptsCash: Boolean(p.acceptsCash),
            cashNotes: String(p.cashNotes ?? "").trim(),
            arrivalSecrets: String(p.arrivalSecrets ?? "").trim(),
            verified: p.verified !== false,
            archived: false,
          },
          event,
        );
        emitTourPulse(ctx, event.id, event);
        break;
      }
      case "tour.updateStop": {
        const stopId = resolveRefByIdOrAlias(ctx, "tour.stop", p.stopId, "#");
        const existing = ctx.entities["tour.stop"]?.[stopId];
        if (!existing) break;
        const patch: Record<string, unknown> = {
          title: String(p.title ?? existing.data?.title ?? "Tour Stop").trim(),
        };
        if (p.alias !== undefined) patch.alias = normalizeSlugHandle(p.alias, "#", String(existing.data?.alias ?? "#stop"));
        if (p.legRef !== undefined) patch.legRef = resolveRefByIdOrAlias(ctx, "tour.leg", p.legRef, "#");
        if (p.stewardAlias !== undefined) patch.stewardAlias = normalizeSlugHandle(p.stewardAlias, "@", String(existing.data?.stewardAlias ?? "@steward"));
        if (p.hostCell !== undefined) patch.hostCell = p.hostCell ? normalizeSlugHandle(p.hostCell, "@", "") : "";
        for (const key of [
          "region",
          "town",
          "datesText",
          "startDate",
          "endDate",
          "landScale",
          "publicArea",
          "landVision",
          "siteHistory",
          "featuresCsv",
          "heroImage",
          "hostEmail",
          "hostPhone",
          "hostBio",
          "hostAvatar",
          "arrivalSecrets",
        ]) {
          if (p[key] !== undefined) patch[key] = p[key] === null ? null : String(p[key]).trim();
        }
        if (p.verified !== undefined) patch.verified = Boolean(p.verified);
        ctx.upsertEntity("tour.stop", stopId, patch, event);
        emitTourPulse(ctx, stopId, event);
        break;
      }
      case "tour.updateSettlement": {
        const stopId = resolveRefByIdOrAlias(ctx, "tour.stop", p.stopId, "#");
        if (!ctx.entities["tour.stop"]?.[stopId]) break;
        const patch: Record<string, unknown> = {};
        for (const key of ["bankTitle", "bankAccountAlias", "bankAccountNumber", "bankInstructions", "cashNotes"]) {
          if (p[key] !== undefined) patch[key] = p[key] === null ? null : String(p[key]).trim();
        }
        if (p.acceptsCash !== undefined) patch.acceptsCash = Boolean(p.acceptsCash);
        ctx.upsertEntity("tour.stop", stopId, patch, event);
        emitTourPulse(ctx, stopId, event);
        break;
      }
      case "tour.archiveStop":
      case "tour.restoreStop": {
        const stopId = resolveRefByIdOrAlias(ctx, "tour.stop", p.stopId, "#");
        if (!ctx.entities["tour.stop"]?.[stopId]) break;
        ctx.upsertEntity("tour.stop", stopId, { archived: event.intentId === "tour.archiveStop" }, event);
        emitTourPulse(ctx, stopId, event);
        break;
      }
      case "tour.createSession": {
        const stopRef = resolveRefByIdOrAlias(ctx, "tour.stop", p.stopRef, "#");
        ctx.upsertEntity(
          "tour.session",
          event.id,
          {
            alias: normalizeSlugHandle(p.alias, "#", "#session"),
            stopRef,
            title: String(p.title ?? "Session").trim(),
            activityType: String(p.activityType ?? "Guided Tour"),
            pricingModel: String(p.pricingModel ?? "Free"),
            priceNzd: Math.max(0, Number(p.priceNzd ?? 0)),
            capacity: Math.max(1, Math.round(Number(p.capacity ?? 20))),
            scheduleMode: String(p.scheduleMode ?? "fixed"),
            dropInMode: String(p.dropInMode ?? "").trim(),
            sessionDate: String(p.sessionDate ?? event.effectiveDate).trim(),
            startTime: String(p.startTime ?? "").trim(),
            endTime: String(p.endTime ?? "").trim(),
            timeSlotsJson: String(p.timeSlotsJson ?? "").trim(),
            scheduleNote: String(p.scheduleNote ?? "").trim(),
            description: String(p.description ?? "").trim(),
            archived: false,
          },
          event,
        );
        emitTourPulse(ctx, stopRef, event);
        break;
      }
      case "tour.updateSession": {
        const sessionId = resolveRefByIdOrAlias(ctx, "tour.session", p.sessionId, "#");
        const existing = ctx.entities["tour.session"]?.[sessionId];
        if (!existing) break;
        const patch: Record<string, unknown> = {
          title: String(p.title ?? existing.data?.title ?? "Session").trim(),
        };
        if (p.alias !== undefined) patch.alias = normalizeSlugHandle(p.alias, "#", String(existing.data?.alias ?? "#session"));
        for (const key of ["activityType", "pricingModel", "scheduleMode", "dropInMode", "sessionDate", "startTime", "endTime", "timeSlotsJson", "scheduleNote", "description"]) {
          if (p[key] !== undefined) patch[key] = p[key] === null ? null : String(p[key]).trim();
        }
        if (p.priceNzd !== undefined) patch.priceNzd = Math.max(0, Number(p.priceNzd));
        if (p.capacity !== undefined) patch.capacity = Math.max(1, Math.round(Number(p.capacity)));
        ctx.upsertEntity("tour.session", sessionId, patch, event);
        emitTourPulse(ctx, String(existing.data?.stopRef ?? ""), event);
        break;
      }
      case "tour.archiveSession": {
        const sessionId = resolveRefByIdOrAlias(ctx, "tour.session", p.sessionId, "#");
        const existing = ctx.entities["tour.session"]?.[sessionId];
        if (!existing) break;
        ctx.upsertEntity("tour.session", sessionId, { archived: true }, event);
        emitTourPulse(ctx, String(existing.data?.stopRef ?? ""), event);
        break;
      }
      case "tour.createStay": {
        const stopRef = resolveRefByIdOrAlias(ctx, "tour.stop", p.stopRef, "#");
        ctx.upsertEntity(
          "tour.stay",
          event.id,
          {
            alias: normalizeSlugHandle(p.alias, "#", "#stay"),
            stopRef,
            title: String(p.title ?? "Overnight Stay").trim(),
            stayType: String(p.stayType ?? "Tent Sites"),
            pricePerNight: Math.max(0, Number(p.pricePerNight ?? 0)),
            capacity: Math.max(1, Math.round(Number(p.capacity ?? 5))),
            facilitiesCsv: String(p.facilitiesCsv ?? "").trim(),
            description: String(p.description ?? "").trim(),
            archived: false,
          },
          event,
        );
        emitTourPulse(ctx, stopRef, event);
        break;
      }
      case "tour.updateStay": {
        const stayId = resolveRefByIdOrAlias(ctx, "tour.stay", p.stayId, "#");
        const existing = ctx.entities["tour.stay"]?.[stayId];
        if (!existing) break;
        const patch: Record<string, unknown> = {
          title: String(p.title ?? existing.data?.title ?? "Overnight Stay").trim(),
        };
        if (p.alias !== undefined) patch.alias = normalizeSlugHandle(p.alias, "#", String(existing.data?.alias ?? "#stay"));
        for (const key of ["stayType", "facilitiesCsv", "description"]) {
          if (p[key] !== undefined) patch[key] = p[key] === null ? null : String(p[key]).trim();
        }
        if (p.pricePerNight !== undefined) patch.pricePerNight = Math.max(0, Number(p.pricePerNight));
        if (p.capacity !== undefined) patch.capacity = Math.max(1, Math.round(Number(p.capacity)));
        ctx.upsertEntity("tour.stay", stayId, patch, event);
        emitTourPulse(ctx, String(existing.data?.stopRef ?? ""), event);
        break;
      }
      case "tour.archiveStay": {
        const stayId = resolveRefByIdOrAlias(ctx, "tour.stay", p.stayId, "#");
        const existing = ctx.entities["tour.stay"]?.[stayId];
        if (!existing) break;
        ctx.upsertEntity("tour.stay", stayId, { archived: true }, event);
        emitTourPulse(ctx, String(existing.data?.stopRef ?? ""), event);
        break;
      }
      case "tour.createBooking": {
        const stopRef = resolveRefByIdOrAlias(ctx, "tour.stop", p.stopRef, "#");
        const guestAlias = normalizeSlugHandle(p.guestAlias ?? event.actorAlias, "@", "@guest");
        const totalNzdDue = Math.max(0, Number(p.totalNzdDue ?? 0));
        const isHostCompanion = Boolean(p.isHostCompanion);
        const explicitStatus = String(p.status ?? "").trim();
        const status =
          explicitStatus === "Confirmed" || explicitStatus === "Pending Payment" || explicitStatus === "Cancelled"
            ? explicitStatus
            : totalNzdDue <= 0 || isHostCompanion
              ? "Confirmed"
              : "Pending Payment";
        const rawRef = String(p.alias ?? "").trim();
        const alias = rawRef ? rawRef.toUpperCase() : generateBookingRef(event.id);
        const stayRef = p.stayRef ? resolveRefByIdOrAlias(ctx, "tour.stay", p.stayRef, "#") : "";
        const requestedDate = String(p.requestedDate ?? "").trim();
        const requestedTime = String(p.requestedTime ?? "").trim();
        const hasTimeReq = Boolean(requestedDate || requestedTime);

        ctx.upsertEntity(
          "tour.booking",
          event.id,
          {
            alias,
            stopRef,
            guestAlias,
            ...(p.guestRef ? { guestRef: resolveRefByIdOrAlias(ctx, "core.contact", p.guestRef, "@") } : {}),
            guestCell: p.guestCell ? normalizeSlugHandle(p.guestCell, "@", "") : "",
            guestEmail: String(p.guestEmail ?? "").trim(),
            guestPhone: String(p.guestPhone ?? "").trim(),
            partySize: Math.max(1, Math.round(Number(p.partySize ?? 1))),
            companionsJson: String(p.companionsJson ?? "").trim(),
            podPayMode: String(p.podPayMode ?? "together"),
            sessionRefsCsv: String(p.sessionRefsCsv ?? "").trim(),
            sessionChoicesJson: String(p.sessionChoicesJson ?? "").trim(),
            stayRef,
            stayNights: Math.max(0, Math.round(Number(p.stayNights ?? 0))),
            dietaryNotes: String(p.dietaryNotes ?? "").trim(),
            swapOfferings: String(p.swapOfferings ?? "").trim(),
            paymentMethod: String(p.paymentMethod ?? (totalNzdDue > 0 ? "bank_transfer" : "free_koha")),
            totalNzdDue,
            status,
            timeRequestStatus: hasTimeReq ? "requested" : "none",
            requestedDate,
            requestedTime,
            timeRequestNote: String(p.timeRequestNote ?? "").trim(),
            paymentProofUrl: "",
            arrivalUnlocked: status === "Confirmed",
            isHostCompanion,
            archived: false,
          },
          event,
        );
        emitTourPulse(ctx, stopRef, event);
        break;
      }
      case "tour.confirmBooking": {
        const bookingId = resolveRefByIdOrAlias(ctx, "tour.booking", p.bookingId, "@");
        const existing = ctx.entities["tour.booking"]?.[bookingId];
        if (!existing) break;
        ctx.upsertEntity("tour.booking", bookingId, { status: "Confirmed", arrivalUnlocked: true }, event);
        emitTourPulse(ctx, String(existing.data?.stopRef ?? ""), event);
        break;
      }
      case "tour.revertBookingPending": {
        const bookingId = resolveRefByIdOrAlias(ctx, "tour.booking", p.bookingId, "@");
        const existing = ctx.entities["tour.booking"]?.[bookingId];
        if (!existing) break;
        ctx.upsertEntity("tour.booking", bookingId, { status: "Pending Payment", arrivalUnlocked: false }, event);
        emitTourPulse(ctx, String(existing.data?.stopRef ?? ""), event);
        break;
      }
      case "tour.cancelBooking": {
        const bookingId = resolveRefByIdOrAlias(ctx, "tour.booking", p.bookingId, "@");
        const existing = ctx.entities["tour.booking"]?.[bookingId];
        if (!existing) break;
        ctx.upsertEntity(
          "tour.booking",
          bookingId,
          {
            status: "Cancelled",
            arrivalUnlocked: false,
            ...(p.reason ? { cancelReason: String(p.reason).trim() } : {}),
          },
          event,
        );
        emitTourPulse(ctx, String(existing.data?.stopRef ?? ""), event);
        break;
      }
      case "tour.attachPaymentProof": {
        const bookingId = resolveRefByIdOrAlias(ctx, "tour.booking", p.bookingId, "@");
        const existing = ctx.entities["tour.booking"]?.[bookingId];
        if (!existing) break;
        ctx.upsertEntity(
          "tour.booking",
          bookingId,
          { paymentProofUrl: String(p.paymentProofUrl ?? "").trim() },
          event,
        );
        break;
      }
      case "tour.confirmArrivalTime": {
        const bookingId = resolveRefByIdOrAlias(ctx, "tour.booking", p.bookingId, "@");
        const existing = ctx.entities["tour.booking"]?.[bookingId];
        if (!existing) break;
        ctx.upsertEntity(
          "tour.booking",
          bookingId,
          {
            timeRequestStatus: "confirmed",
            ...(p.requestedDate !== undefined ? { requestedDate: String(p.requestedDate).trim() } : {}),
            ...(p.requestedTime !== undefined ? { requestedTime: String(p.requestedTime).trim() } : {}),
          },
          event,
        );
        break;
      }
      case "tour.toggleRoadtripStop": {
        const travelerAlias = normalizeSlugHandle(p.travelerAlias ?? event.actorAlias, "@", "@traveler");
        const rawStop = String(p.stopRef ?? "").trim();
        const isSharded = rawStop.startsWith("@") && rawStop.includes("::");
        const stopRef = isSharded ? rawStop : resolveRefByIdOrAlias(ctx, "tour.stop", rawStop, "#");
        if (!stopRef) break;
        const sourceCell = p.sourceCell
          ? normalizeSlugHandle(p.sourceCell, "@", "")
          : isSharded
            ? normalizeSlugHandle(rawStop.split("::")[0], "@", "")
            : "";
        const stopTitle = String(p.stopTitle ?? "").trim();
        const existing = Object.values(ctx.entities["tour.roadtripItem"] ?? {}).find(
          (r) =>
            normalizeHandle(r.data?.travelerAlias, "@") === travelerAlias &&
            String(r.data?.stopRef ?? "") === stopRef,
        );
        if (existing) {
          ctx.upsertEntity(
            "tour.roadtripItem",
            existing.id,
            { archived: existing.data?.archived !== true },
            event,
          );
        } else {
          ctx.upsertEntity(
            "tour.roadtripItem",
            event.id,
            {
              alias: `${travelerAlias.replace(/^@/, "")}-${stopRef.slice(-6)}`,
              travelerAlias,
              stopRef,
              ...(sourceCell ? { sourceCell } : {}),
              ...(stopTitle ? { stopTitle } : {}),
              note: String(p.note ?? "").trim(),
              archived: false,
            },
            event,
          );
        }
        break;
      }
      case "tour.createHostInvite": {
        const codeRaw = String(p.alias ?? "").trim();
        const alias = codeRaw
          ? normalizeSlugHandle(codeRaw, "#", "#inv")
          : `#inv-${String(event.id).replace(/[^a-zA-Z0-9]/g, "").slice(-6).toLowerCase()}`;
        ctx.upsertEntity(
          "tour.hostInvite",
          event.id,
          {
            alias,
            inviterAlias: normalizeSlugHandle(p.inviterAlias ?? event.actorAlias, "@", "@host"),
            recipientAlias: normalizeSlugHandle(p.recipientAlias, "@", "@invited"),
            targetCell: p.targetCell ? normalizeSlugHandle(p.targetCell, "@", "") : "",
            suggestedRegion: String(p.suggestedRegion ?? "").trim(),
            recipientEmail: String(p.recipientEmail ?? "").trim(),
            inviteNote: String(p.inviteNote ?? "").trim(),
            status: "pending",
            archived: false,
          },
          event,
        );
        break;
      }
      case "tour.updateHostInviteStatus": {
        const inviteId = resolveRefByIdOrAlias(ctx, "tour.hostInvite", p.inviteId, "#");
        if (!ctx.entities["tour.hostInvite"]?.[inviteId]) break;
        ctx.upsertEntity("tour.hostInvite", inviteId, { status: String(p.status ?? "pending") }, event);
        break;
      }
      case "tour.updateTravelerProfile": {
        const contactId = resolveRefByIdOrAlias(ctx, "core.contact", p.contactId, "@");
        if (!ctx.entities["core.contact"]?.[contactId]) break;
        const patch: Record<string, unknown> = {};
        for (const key of ["homeRegion", "travelStyle", "bio", "avatarUrl", "seedSwaps", "emergencyContact", "dietaryNotes", "companionsJson"]) {
          if (p[key] !== undefined) patch[key] = p[key] === null ? null : String(p[key]).trim();
        }
        if (p.showBookingsPublic !== undefined) patch.showBookingsPublic = Boolean(p.showBookingsPublic);
        if (p.allowCompanionBooking !== undefined) patch.allowCompanionBooking = Boolean(p.allowCompanionBooking);
        ctx.upsertEntity("core.contact", contactId, patch, event);
        break;
      }
    }
  },
  reduceRegister(registerId, sortedEntries, entities) {
    if (registerId === "tour.capacityLedger") {
      return reduceCapacityLedger(sortedEntries, entities);
    }
    if (registerId === "tour.settlementLedger") {
      return reduceSettlementLedger(sortedEntries, entities);
    }
    return [];
  },
});

export const TOUR_SEED_INTENTS: SeedIntentSpec[] = [
  {
    intentId: "tour.createLeg",
    effectiveDate: "2027-01-10",
    payload: {
      __eventId: "tour-demo-leg-1",
      alias: "#leg-01-demo",
      legCode: "Leg 01",
      title: "Sample Region",
      island: "North Island",
      startDate: "2027-01-10",
      endDate: "2027-01-18",
      datesText: "Jan 10–18, 2027",
      summary: "Generic demo regional rollout leg for standalone tour installs.",
      lat: -37.78,
      lng: 175.28,
      sortOrder: 1,
    },
  },
  {
    intentId: "tour.createStop",
    effectiveDate: "2027-01-12",
    payload: {
      __eventId: "tour-demo-stop-1",
      alias: "#stop-demo-garden",
      title: "Sample Demonstration Site",
      legRef: "tour-demo-leg-1",
      region: "Sample Region",
      town: "Example Town",
      datesText: "Jan 12, 2027",
      startDate: "2027-01-12",
      endDate: "2027-01-12",
      landScale: "2 ha",
      publicArea: "Central valley access",
      landVision: "Regenerative growing demonstration and community workshops.",
      featuresCsv: "Food Forests,Bio-intensive Market Gardens",
      stewardAlias: "@steward",
      verified: true,
    },
  },
  {
    intentId: "tour.createSession",
    effectiveDate: "2027-01-12",
    payload: {
      __eventId: "tour-demo-ses-1",
      alias: "#ses-demo-walk",
      stopRef: "tour-demo-stop-1",
      title: "Site Orientation Walk",
      activityType: "Guided Tour",
      pricingModel: "Free",
      priceNzd: 0,
      capacity: 20,
      scheduleMode: "fixed",
      sessionDate: "Jan 12, 2027",
      startTime: "10:00",
      endTime: "12:00",
      description: "Walk through perennial systems and water harvesting contours.",
    },
  },
  {
    intentId: "tour.createStay",
    effectiveDate: "2027-01-12",
    payload: {
      __eventId: "tour-demo-stay-1",
      alias: "#stay-demo-tent",
      stopRef: "tour-demo-stop-1",
      title: "Meadow Tent Sites",
      stayType: "Tent Sites",
      pricePerNight: 10,
      capacity: 6,
      facilitiesCsv: "Compost Toilet,Drinking Water",
      description: "Low-impact overnight tent pitching beside the shelterbelt.",
    },
  },
];

export const tourPackage = defineAppPackage({
  def: tourApp,
  handler: tourHandler,
  envelope: {
    safeIntents: ["tour.createBooking", "tour.createStop", "tour.createHostInvite"],
    translators: [
      (input) => {
        if (input.kind === "receipt") return null;
        if (input.kind !== "booking" && input.sourceEntityId !== "tour.booking") return null;
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        const d = input.recordData ?? {};
        const passRef = String(d.alias ?? `PASS-${Date.now().toString(36).slice(-4).toUpperCase()}`);
        const partySize = Math.max(1, Math.round(Number(d.partySize ?? 1)));
        const totalNzdDue = Math.max(0, Number(d.totalNzdDue ?? 0));
        const sumText =
          input.message ||
          `Booking ${passRef} from ${senderHandle} (@${input.fromCell}) · party ${partySize}${totalNzdDue > 0 ? ` · ${totalNzdDue} NZD` : ""}`;
        return {
          kind: "booking",
          summary: sumText,
          suggestedIntentId: "tour.createBooking",
          suggestedPayload: {
            alias: passRef,
            ...(d.stopRef ? { stopRef: String(d.stopRef) } : {}),
            guestAlias: String(d.guestAlias ?? senderHandle),
            guestCell: `@${input.fromCell}`,
            ...(d.guestEmail ? { guestEmail: String(d.guestEmail) } : {}),
            ...(d.guestPhone ? { guestPhone: String(d.guestPhone) } : {}),
            partySize,
            ...(d.podPayMode ? { podPayMode: String(d.podPayMode) } : {}),
            ...(d.sessionRefsCsv ? { sessionRefsCsv: String(d.sessionRefsCsv) } : {}),
            ...(d.stayRef ? { stayRef: String(d.stayRef) } : {}),
            ...(d.stayNights !== undefined ? { stayNights: Math.max(0, Number(d.stayNights)) } : {}),
            ...(d.dietaryNotes ? { dietaryNotes: String(d.dietaryNotes) } : {}),
            ...(d.swapOfferings ? { swapOfferings: String(d.swapOfferings) } : {}),
            ...(d.paymentMethod ? { paymentMethod: String(d.paymentMethod) } : {}),
            totalNzdDue,
            ...(d.requestedDate ? { requestedDate: String(d.requestedDate) } : {}),
            ...(d.requestedTime ? { requestedTime: String(d.requestedTime) } : {}),
            ...(d.timeRequestNote ? { timeRequestNote: String(d.timeRequestNote) } : {}),
          },
        };
      },
      (input) => {
        if (input.kind !== "listing" && input.sourceEntityId !== "tour.stop") return null;
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        const today = new Date().toISOString().slice(0, 10);
        const d = input.recordData ?? {};
        const title = String(d.title ?? input.message ?? `Stop listing from @${input.fromCell}`).trim();
        const slug = String(d.alias ?? `#stop-${input.fromCell}`).trim();
        // Privacy invariant: NEVER forward private settlement or arrival fields from a Host Cell.
        return {
          kind: "listing",
          summary: `Stop listing "${title}" from ${senderHandle} (@${input.fromCell})`,
          suggestedIntentId: "tour.createStop",
          suggestedPayload: {
            alias: slug.startsWith("#") ? slug : `#${slug}`,
            title,
            ...(d.legRef ? { legRef: String(d.legRef) } : {}),
            region: String(d.region ?? ""),
            town: String(d.town ?? ""),
            datesText: String(d.datesText ?? d.startDate ?? today),
            startDate: String(d.startDate ?? today),
            endDate: String(d.endDate ?? d.startDate ?? today),
            ...(d.landScale ? { landScale: String(d.landScale) } : {}),
            ...(d.publicArea ? { publicArea: String(d.publicArea) } : {}),
            ...(d.landVision ? { landVision: String(d.landVision) } : {}),
            ...(d.siteHistory ? { siteHistory: String(d.siteHistory) } : {}),
            ...(d.featuresCsv ? { featuresCsv: String(d.featuresCsv) } : {}),
            ...(d.heroImage ? { heroImage: String(d.heroImage) } : {}),
            stewardAlias: String(d.stewardAlias ?? senderHandle),
            ...(d.hostBio ? { hostBio: String(d.hostBio) } : {}),
            ...(d.hostAvatar ? { hostAvatar: String(d.hostAvatar) } : {}),
            hostCell: `@${input.fromCell}`,
          },
        };
      },
      (input) => {
        if (input.kind !== "invite" && input.sourceEntityId !== "tour.hostInvite") return null;
        const senderHandle = normalizeHandle(input.fromAlias) || `@${input.fromCell}`;
        const d = input.recordData ?? {};
        const recipient = normalizeHandle(d.recipientAlias ?? "@grower", "@") || "@grower";
        const note = String(d.inviteNote ?? input.message ?? `You're invited to host from @${input.fromCell}`).trim();
        return {
          kind: "invite",
          summary: `Host invite from ${senderHandle} (@${input.fromCell}) for ${recipient}`,
          suggestedIntentId: "tour.createHostInvite",
          suggestedPayload: {
            ...(d.alias ? { alias: String(d.alias) } : {}),
            inviterAlias: senderHandle,
            recipientAlias: recipient,
            ...(d.suggestedRegion ? { suggestedRegion: String(d.suggestedRegion) } : {}),
            targetCell: `@${input.fromCell}`,
            inviteNote: note,
          },
        };
      },
    ],
    prepareInboundIntent: async (ctx) => {
      const nextPayload: Record<string, unknown> = { ...ctx.payload };
      const projNow = ctx.engine.computeProjection();
      if (ctx.intentId === "tour.createBooking") {
        nextPayload.guestRef = ctx.partnerContactId || ctx.partnerHandle;
        nextPayload.guestAlias = nextPayload.guestAlias || ctx.partnerHandle;
        nextPayload.guestCell = nextPayload.guestCell || `@${ctx.envelope.fromCell}`;
        const stops = Object.values(projNow.entities["tour.stop"] ?? {}).filter(
          (s) => s.data?.archived !== true,
        );
        const rawStopRef = typeof nextPayload.stopRef === "string" ? nextPayload.stopRef : "";
        const hasMatchingStop =
          rawStopRef &&
          stops.some(
            (s) =>
              s.id === rawStopRef ||
              normalizeHandle(s.data?.alias, "#") === normalizeHandle(rawStopRef, "#"),
          );
        if (!hasMatchingStop) {
          if (stops[0]) nextPayload.stopRef = stops[0].id;
          else return { skip: true };
        }
        return { ok: true, payload: nextPayload };
      }
      if (ctx.intentId === "tour.createStop") {
        nextPayload.hostCell = nextPayload.hostCell || `@${ctx.envelope.fromCell}`;
        nextPayload.stewardAlias = nextPayload.stewardAlias || ctx.partnerHandle;
        const legs = Object.values(projNow.entities["tour.leg"] ?? {}).filter(
          (l) => l.data?.archived !== true,
        );
        const rawLegRef = typeof nextPayload.legRef === "string" ? nextPayload.legRef : "";
        const hasMatchingLeg =
          rawLegRef &&
          legs.some(
            (l) =>
              l.id === rawLegRef ||
              normalizeHandle(l.data?.alias, "#") === normalizeHandle(rawLegRef, "#"),
          );
        if (!hasMatchingLeg) {
          if (legs[0]) nextPayload.legRef = legs[0].id;
          else return { skip: true };
        }
        return { ok: true, payload: nextPayload };
      }
      if (ctx.intentId === "tour.createHostInvite") {
        nextPayload.inviterAlias = nextPayload.inviterAlias || ctx.partnerHandle;
        nextPayload.targetCell = nextPayload.targetCell || `@${ctx.envelope.fromCell}`;
        return { ok: true, payload: nextPayload };
      }
      return null;
    },
  },
  seedIntents: TOUR_SEED_INTENTS,
});

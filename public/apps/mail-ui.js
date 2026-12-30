// Contextual Mail & Relay (`mail`) — Scoped UI Plugin (`mountUi(scope)`)
// Registers item-anchored email discussion items, email composer channel, inbox provider,
// and transport/template/route edit specs with zero mail-specific hardcoding in the host shell.

export function mountUi(scope, scopedUi) {
  if (scope?.signal?.aborted) return;
  const ui = scopedUi;
  if (!ui) return;

  const signal = scope?.signal;
  const register = (fn, ...args) => {
    const off = typeof fn === "function" ? fn(...args) : null;
    if (signal && typeof off === "function") {
      signal.addEventListener("abort", () => off(), { once: true });
    }
    return off;
  };

  register(ui.registerEntityUpdateSpec, "mail.provider", {
    intentId: "mail.registerProvider",
    idField: "providerId",
  });
  register(ui.registerEntityUpdateSpec, "mail.template", {
    intentId: "mail.saveTemplate",
    idField: "templateId",
  });
  register(ui.registerEntityUpdateSpec, "mail.inboundRule", {
    intentId: "mail.saveInboundRule",
    idField: "ruleId",
  });

  // Plug item-anchored email dispatches directly into the generic record discussion timeline
  register(ui.registerDiscussionProvider, "mail", ({ entityId, recordId, state }) => {
    const roomKey = `record:${entityId}:${recordId}`;
    return Object.values(state.projection?.entities?.["mail.dispatch"] || {})
      .filter(
        (m) =>
          m?.data?.archived !== true &&
          (String(m.data?.roomKey || "") === roomKey ||
            (String(m.data?.targetEntityId || "") === String(entityId) &&
              String(m.data?.targetRecordId || "") === String(recordId))),
      )
      .map((m) => {
        const direction = String(m.data?.direction || "outbound");
        const isInbound = direction === "inbound";
        const st = String(m.data?.status || "queued");
        const badgeCls =
          st === "delivered" || st === "sent" || st === "received"
            ? "badge badge-ok"
            : st === "failed" || st === "bounced"
              ? "badge badge-danger"
              : "badge badge-warn";
        const subject = String(m.data?.subject || "");
        const fromAddress = String(m.data?.fromAddress || "");
        const toAddress = String(m.data?.toAddress || "");
        return {
          id: m.id,
          source: "mail",
          kind: direction,
          authorAlias: String(m.data?.authorAlias || "@peer"),
          body: String(m.data?.body || ""),
          createdAt: String(m.createdAt || ""),
          pinned: false,
          renderHtml: (renderBody) => `<div class="record-timeline-item is-channel">
            <div class="record-channel-head">
              <span class="badge">${isInbound ? "✉ Reply" : "✉ Email"}</span>
              <span class="mono">${ui.escapeHtml(isInbound ? `from ${fromAddress}` : `to ${toAddress}`)}</span>
              <span class="${badgeCls}">${ui.escapeHtml(st)}</span>
              <span>${ui.escapeHtml(m.createdAt ? new Date(m.createdAt).toLocaleDateString() : "")}</span>
            </div>
            ${subject ? `<div class="record-channel-subject">${ui.escapeHtml(subject)}</div>` : ""}
            <div class="record-timeline-body">${renderBody(String(m.data?.body || ""))}</div>
          </div>`,
        };
      });
  });

  // Plug email composer channel into the generic record composer
  register(ui.registerComposerChannel, "email", {
    label: "✉ Email",
    sectionTitle: "Chat & Email",
    submitLabel: "Send Email",
    placeholder: "Write email message on this item…",
    rows: 3,
    submitOnEnter: false,
    order: 20,
    isAvailable: (state) => Boolean(state.schema?.intents?.["mail.queueMessage"]),
    renderFields: ({ rec, title }) => {
      const defaultTo = String(
        rec?.data?.email || rec?.data?.guestEmail || rec?.data?.recipientEmail || "",
      ).trim();
      return `<div class="record-channel-fields">
        <input id="drawer-channel-mail-to" type="email" required placeholder="To email *" value="${ui.escapeHtml(defaultTo)}" autocomplete="email" />
        <input id="drawer-channel-mail-subject" type="text" required placeholder="Subject *" value="${ui.escapeHtml(title || "")}" />
      </div>`;
    },
    onSubmit: async ({ entityId, recordId, title, panelEl, body }) => {
      const toAddress = String(panelEl.querySelector("#drawer-channel-mail-to")?.value || "").trim();
      const subject =
        String(panelEl.querySelector("#drawer-channel-mail-subject")?.value || "").trim() || title;
      if (!toAddress) {
        ui.toast("Enter a recipient email address.", "error");
        return false;
      }
      await ui.dispatchIntent("mail.queueMessage", {
        targetEntityId: entityId,
        targetRecordId: recordId,
        roomKey: `record:${entityId}:${recordId}`,
        toAddress,
        subject,
        body,
      });
      ui.toast(`Email queued to ${toAddress}.`, "success");
      return true;
    },
  });

  // Surface bounced/failed dispatches and recent inbound replies in the universal Inbox
  register(ui.registerInboxProvider, "mail", (state, push) => {
    const dispatches = Object.values(state.projection?.entities?.["mail.dispatch"] || {}).filter(
      (d) => d?.data?.archived !== true,
    );
    for (const d of dispatches) {
      const st = String(d.data?.status || "");
      const targetEntity = String(d.data?.targetEntityId || "");
      const targetRecord = String(d.data?.targetRecordId || "");
      if (st === "bounced" || st === "failed") {
        push({
          id: `mail-fail:${d.id}`,
          bucket: "urgent",
          appId: "mail",
          entityId: targetEntity || "mail.dispatch",
          recordId: targetRecord || d.id,
          title: `Mail ${st}: ${d.data?.subject || d.data?.toAddress || d.id}`,
          subtitle: d.data?.errorNote || `To ${d.data?.toAddress || "recipient"}`,
          badge: st,
          date: d.createdAt,
        });
      } else if (d.data?.direction === "inbound" && st === "received") {
        push({
          id: `mail-in:${d.id}`,
          bucket: "inbox",
          appId: "mail",
          entityId: targetEntity || "mail.dispatch",
          recordId: targetRecord || d.id,
          title: `Reply from ${d.data?.fromAddress || "external"}: ${d.data?.subject || "(no subject)"}`,
          subtitle: String(d.data?.body || "").slice(0, 90),
          badge: "reply",
          date: d.createdAt,
        });
      }
    }
  });
}

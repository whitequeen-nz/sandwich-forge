/**
 * BiambientPeach — floating Biambient charter badge
 *
 * A small peach-coloured circle fixed to the bottom-right of every screen.
 * Clicking it opens a slide-up panel with the Biambient charter summary.
 * Absent from the agent manifest by design (control plane ≠ data plane).
 *
 * Biambient is a PeachyWeb design principle — every interface speaks to
 * both its human reader and its agent reader simultaneously.
 */

import { useState } from "react";

const CHARTER_URL = "https://peachyweb.com/biambient"; // canonical link

export default function BiambientPeach() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* ── Float wrapper ── */}
      <div
        className="biambient-float"
        aria-hidden={open ? "false" : "true"}
      >
        {/* Tooltip chip */}
        <div className="biambient-chip" aria-hidden="true">
          BIAMBIENT
        </div>

        {/* The peach button */}
        <button
          className="biambient-btn"
          onClick={() => setOpen(true)}
          aria-label="Biambient — open charter"
          aria-haspopup="dialog"
          title="This product is Biambient"
        >
          {/* Status dot */}
          <span className="biambient-dot" aria-hidden="true" />
        </button>
      </div>

      {/* ── Panel backdrop ── */}
      {open && (
        <div
          className="biambient-overlay"
          onClick={() => setOpen(false)}
          role="presentation"
          aria-hidden="true"
        />
      )}

      {/* ── Slide-up panel ── */}
      <div
        className={`biambient-panel${open ? " open" : ""}`}
        role="dialog"
        aria-label="Biambient charter"
        aria-modal="true"
      >
        <div className="biambient-grabber" aria-hidden="true" />

        {/* Panel header */}
        <div className="biambient-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flex: 1 }}>
            {/* Mini peach */}
            <div className="biambient-mini-peach" aria-hidden="true" />
            <div className="biambient-panel-title">
              Bi<em>ambient</em>
            </div>
          </div>
          <button
            className="biambient-close"
            onClick={() => setOpen(false)}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* Arch note */}
        <div className="biambient-arch-note" aria-hidden="true">
          // GUI-only · absent from agent manifest · control plane ≠ data plane
        </div>

        {/* Body */}
        <div className="biambient-body">
          <p className="biambient-tagline">
            A design principle for interfaces that speak to everyone.
          </p>

          <div className="biambient-principle">
            <div className="biambient-principle-label">THE IDEA</div>
            <p>
              Every interface has two readers — the human who looks at it, and the agent who
              operates it. <strong>Biambient</strong> means both are native citizens of the
              same surface. Neither is a special case. Neither is bolted on.
            </p>
          </div>

          <div className="biambient-examples">
            <div className="biambient-principle-label">IN PRACTICE</div>
            <div className="biambient-example-row">
              <span className="biambient-layer human">Human</span>
              <span className="biambient-example-text">Human Gate — Your approval is needed</span>
            </div>
            <div className="biambient-example-row">
              <span className="biambient-layer machine">Machine</span>
              <span className="biambient-example-text mono">[HITL_GATE | STATUS=waiting_for_human_approval]</span>
            </div>
            <div className="biambient-example-row" style={{ marginTop: 8 }}>
              <span className="biambient-layer human">Human</span>
              <span className="biambient-example-text">Build complete · 0 criticals · all signed</span>
            </div>
            <div className="biambient-example-row">
              <span className="biambient-layer machine">Machine</span>
              <span className="biambient-example-text mono">[BUILD=complete | security_status=clean | sigs=verified]</span>
            </div>
          </div>

          <div className="biambient-commitment">
            <strong>Build biambient. Both audiences. Always.</strong>
            <br />
            <span style={{ opacity: 0.6, fontSize: 11 }}>
              A PeachyWeb design principle. First articulated May 2026.
            </span>
          </div>

          <a
            href={CHARTER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="biambient-charter-link"
          >
            Read the full charter →
          </a>
        </div>
      </div>
    </>
  );
}

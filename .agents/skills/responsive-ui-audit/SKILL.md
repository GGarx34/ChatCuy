---
name: responsive-ui-audit
description: Audit and fix horizontal overflow, clipped action buttons, cramped tables, and responsive layout issues across Next.js App Router pages and dashboards.
---

# Responsive UI & No-Overflow Audit Skill

## Core Rules
1. **Zero Horizontal Sliders for Actions**: Action buttons, filter bars, tabs, and page headers MUST NEVER require a horizontal scrollbar to reach. Use `flex-wrap: wrap` with clean gaps (`gap: 0.5rem`), responsive grids, or stacked actions on narrow viewports.
2. **Tables Only Scroll Data, Not Primary Page Actions**: If a data table is wide, wrap only the `<table>` in an overflow container (`overflow-x: auto; max-width: 100%`) while keeping row action buttons compact, non-wrapping (`white-space: nowrap`), and reachable without awkward scrolling.
3. **Consistent Visual Hierarchy**: Keep primary CTA left-aligned in dashboards, use design tokens from `globals.css`, and avoid cramped padding or overlapping elements.
4. **Prevent Root Horizontal Overflow**: Ensure `html, body` and main shell containers never exceed `100vw` (`overflow-x: clip` where safe).

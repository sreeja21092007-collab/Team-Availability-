# Mobile Responsiveness Checklist — Team Availability Tracker

Check the application at `320px`, `375px`, `390px`, `768px`, and `1440px` viewport widths.

- [x] Includes `<meta name="viewport" content="width=device-width, initial-scale=1">` in `static/index.html`.
- [x] Uses responsive CSS Grid: `grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));`.
- [x] Uses a single-column card layout on small mobile screens (`<= 600px`).
- [x] Displays multiple columns cleanly on tablet, laptop, and desktop viewports.
- [x] Toggle hit targets are at least `44 × 44 px` (styled at `52 × 44 px`) for comfortable touch use.
- [x] Body, role, status, and button text remain readable at `16 px` (`1rem`) minimum.
- [x] Long member names and roles wrap cleanly with `overflow-wrap: anywhere`.
- [x] No horizontal scrolling occurs on mobile phones.
- [x] Summary cards, filter tabs, and Refresh button stay accessible without clipping.
- [x] Error notifications wrap gracefully and include reachable Dismiss/Retry buttons (`>= 44 px` tall).

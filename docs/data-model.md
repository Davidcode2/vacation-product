# Spots-first trip model

The original vacation site stored a large `day` object containing activities,
food, route, milestones, weather alternatives, budget, and story fields. It
also split the same place across base, guide, activity story, image, and
practical files. That works for one hand-crafted journey but gives an editor or
AI several conflicting places to update.

Vacation Product uses these primitives:

- **Spot** — reusable knowledge about a real place or experience. A spot owns
  identity, location, editorial content, practical notes, media, links, and
  tags. It has no schedule.
- **Visit** — one placement of a spot in this trip. It owns local date/time,
  ordering, booking state, and trip-specific notes. The same spot can be
  visited twice without duplication.
- **Leg** — a directed connection between two visits. It owns transport mode,
  duration, distance, and navigation.
- **Cost item** — an estimate, booking, or payment associated with a visit or
  spot. Money is integer minor units, never floating point.
- **Source** — evidence checked at a point in time, optionally attached to a
  spot.

Days, timelines, bases, maps, per-day budgets, and spot guides are projections
derived for the UI and artifact renderer. An accommodation is a spot whose
visit spans arrival and departure dates; a “base” is therefore derived rather
than separately authored.

The first version keeps spots within a trip aggregate. A global spot catalog
can be extracted later when multiple trips prove deduplication and ownership
rules. Prematurely making every place global would create moderation, merging,
localization, and stale-data problems before the product needs them.

Trip slugs are unique per owner, not globally. They are editor-facing names,
not access capabilities; published sites use separately generated, hashed,
revocable grants.

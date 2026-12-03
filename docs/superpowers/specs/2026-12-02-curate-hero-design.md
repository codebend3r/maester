# Curate: the admin's lineup for Home's hero

Date: 2026-12-02. Status: built. Owner: raven web, server and core; the device app renders the new album entries.

## Why

Home's hero shows each hero library's newest release, and the admin could only nudge it one title at a time from a title's page (Add to hero), with the newest releases filling whatever the picks left. The admin wants to showcase anything, in any order: four Harry Potter films, three Christmas titles, a new album. Members must never reach the page that does it.

## Goals

- A **Curate** page at `/curate`, in the side menu's Manage group and the phone tab bar's managing tabs, for the admin only.
- With nothing curated it shows the default lineup: the newest release from each hero library (movies, shows and, now, albums), a round at a time.
- The admin can search ("Search for media to showcase"), add movies, TV shows and albums, remove entries, reorder them, and go back to the default.
- Once curated, the hero shows exactly the curated lineup, in its order, and nothing else.
- Every page only the admin may see answers anyone else with one generic message.

Non-goals: a Curate screen in the device app, drag and drop (Move up and Move down are the reorder), scheduling a lineup, per-account lineups.

## Design

### Vocabulary

| Word | Meaning |
| --- | --- |
| Pick | `{ kind: 'item' \| 'album', id }`: one curated title |
| Curation | The ordered picks; empty means the default lineup |
| Lineup | What the hero shows: the curation when there is one, else the default |
| Candidate | A search result the admin may add |

### Schema

Migration 063 replaces `hero_picks` with an ordered table that also holds albums, copying the old picks in their picked order.

```sql
CREATE TABLE hero_curation (
  position INTEGER PRIMARY KEY,
  item_id INTEGER REFERENCES items (id) ON DELETE CASCADE,
  album_id INTEGER REFERENCES albums (id) ON DELETE CASCADE,
  CHECK ((item_id IS NULL) <> (album_id IS NULL))
);
```

### API

| Route | Who | What |
| --- | --- | --- |
| `GET /api/home/hero` | approved | The lineup, now with `albums` entries |
| `GET /api/hero/curation` | owner | `{ isCurated, entries, limit }`: the lineup, and whether it is the admin's own |
| `PUT /api/hero/curation` | owner | `{ picks }` replaces the curation; `[]` goes back to the default |
| `GET /api/hero/candidates?q=` | owner | Movies, shows and albums matching `q` that the hero can lay out |

`GET` and `PUT /api/hero/picks` are removed; Add to hero on a title's page now edits the curation.

> [!TIP]
> A curated hero shows exactly its picks. The old top-up with newest releases is gone, since "four Harry Potter films" means four, not four and six others.

> [!IMPORTANT]
> Editing from Curate while nothing is curated starts from the default lineup on screen, so removing one title keeps the rest. Add to hero on a title's page starts from the curation alone, so the first one put in from there makes a lineup of one. Confirm both.

> [!IMPORTANT]
> The curation keeps the `HERO_COUNT` cap (10 by default). Confirm a cap is wanted at all.

Only titles in libraries included in the hero and not locked can be picked, as before; a locked library never reaches the hero. A pick whose title is gone or whose library was left out is skipped when the lineup is read.

### Architecture

```mermaid
flowchart TB
  curate[Curate page<br/>/curate] -->|search| candidates[GET /api/hero/candidates]
  curate -->|read| getCur[GET /api/hero/curation]
  curate -->|reorder, add, remove, reset| putCur[PUT /api/hero/curation]
  toggle[Add to hero<br/>on a title page] --> putCur
  putCur --> table[(hero_curation)]
  getCur --> selection[HeroSelection]
  candidates --> selection
  home[Home hero<br/>web and device app] --> hero[GET /api/home/hero]
  hero --> selection
  selection --> table
  selection --> libs[(hero libraries:<br/>movies, shows, albums)]
```

### The Curate page

```
Curate
Choose what Home's hero shows, and in what order.

[ Search for media to showcase              ]
  Harry Potter and the Philosopher's Stone   Movie · Movies     [Showcase]
  Harry Potter and the Chamber of Secrets    Movie · Movies     [In the hero]

Preview                                    (the hero itself, as Home shows it)

Lineup   Newest releases · 6 of 10                     [Back to newest releases]
  1  [poster] Steps          Movie · Family movies     [Up] [Down] [Remove]
  2  [poster] The Bear       TV show · TV shows        [Up] [Down] [Remove]
  3  [cover]  Brat           Album · Music             [Up] [Down] [Remove]
```

### Not authorized

`ForManagers` (Streams, Bug reports, Everyone's history), the Coming soon page's All requests tab and Curate all show one page to anyone who may not manage: "You're not authorized to see this page", a line saying it is for the admin, and a way Home. The server refuses the routes 403 regardless.

```mermaid
stateDiagram-v2
  [*] --> Gate: open Curate
  Gate --> NotAuthorized: member, signed out, admin lock on
  Gate --> Newest: admin, nothing curated
  Gate --> Curated: admin, curated
  Newest --> Curated: add, remove or move
  Curated --> Curated: add, remove or move
  Curated --> Newest: reset, or last one removed
```

## Risks

> [!WARNING]
> Albums join `isHeroEntry`'s union. A device app built before this rejects the whole hero answer when an album is in it, so its hero goes blank until it updates. The TVs update at once; other installs show no hero until they do.

> [!WARNING]
> Album ids can change when a library's albums are reconciled; the cascade drops such a pick, and the lineup simply loses it.

## Testing

- Server: the curation round trip (order kept, albums, reset), exact lineup once curated, locked and left out libraries refused, members refused 403, candidates search, the migration carrying old picks.
- Web: Curate's default view, add, remove, reorder, reset and search; the generic not authorized page for a member; the hero laying out an album.
- Device app: an album entry becomes a slide that opens the album.

## Order of work

```mermaid
flowchart TB
  core[core: pick, curation,<br/>album hero entry, routes] --> server[server: migration 063,<br/>HeroSelection, controller]
  core --> ui[ui: queries, edits,<br/>invalidation]
  server --> web[web: Curate page, nav,<br/>not authorized, hero albums]
  ui --> web
  core --> app[device app: album slides]
```

# Admin lock

Part of [Raven's README](../README.md).

This is how a server without accounts (`off`, see [Accounts](accounts.md)) keeps management to its admin. With accounts `ready` there is no admin lock: the [owner](accounts.md#what-ready-enforces) manages, every other account only browses and plays, `ADMIN_PASSWORD` authorizes nothing and the PIN opens locked libraries for the owner alone.

The admin lock keeps what only an admin should do out of every other browser's reach. It is on in every browser until the admin password is entered there, and while it is on:

- Locked libraries are not there at all: not in the side menu, on the Libraries page, on Home, in Favourites or on a cast page, and an address of one answers as if there were no such library, so nothing asks for the PIN. No library can be locked either, as it would drop out of sight.
- Raven can be watched, not managed. No library can be added, edited, deleted, scanned, have its ratings updated or matched again, and the server's folders cannot be browsed. No Fix match, AI suggestion, **Refresh details**, **Edit metadata** or **Edit images** can be saved, and no duplicate split apart or put back together. **Settings** keeps only **Users** of its **This server** sections, which holds the lock. The buttons and menu items for all of this are left out, and the server answers `403` to them.
- A library's sort, view and grouping still change: its page saves them through a route of their own, `PUT /api/libraries/:id/view`, which takes nothing else.
- No video can be deleted, and no file's path is shown: the card menu leaves out **Delete** and where the file lives, and the server answers `403` to both.
- No folder is shown: a library's folders are left off the Libraries page and out of the API, and so is what a failed scan says about them. **Streams** is left out of the menu, and the server answers `403` to its routes.

The switch is in **Settings**, **Users**. Turning it off asks for `ADMIN_PASSWORD` and holds in that browser only, until it is turned on again there: a refresh, a closed browser, a server restart or a redeploy leaves it off. The browser keeps its cookie for 400 days, renewed each time a page reads the lock. Changing `ADMIN_PASSWORD` turns the lock back on in every browser, the way to shut out one that should no longer have it. The cookie is signed with a secret Raven makes once and keeps in its database (in `DATA_DIR`), so starting from an empty data folder turns it back on too. Turning it on waits 15 seconds before it holds, with the seconds counting down beside it; unticked again in that time, it goes off with no password, so a slip of the finger costs nothing. Five wrong passwords in a row make it wait a minute.

`ADMIN_PASSWORD` must be 10 characters or more, with lower and upper case letters, a digit and a symbol. Without it, or with a weaker one (the server logs a warning on start), the lock stays on everywhere.

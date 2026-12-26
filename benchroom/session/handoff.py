"""Guest session handoff (browser-only).

A faithful port of ``src/lib/session/handoff.ts``.

Guest sessions are never persisted, so the scorecard, transcript and meta are
handed to the results page through the browser session only. In the original
implementation this was ``window.sessionStorage`` — a client-side facility with
no server equivalent — so this module contributes only the shared storage keys.

The actual stash / read / clear is performed by the client-side JavaScript:
``stashGuestResult`` writes JSON under these keys on the results page, and
``readGuestResult`` / ``clearGuestResult`` read and remove them. Nothing here
touches the network or long-lived storage, and the data is cleared when the tab
closes.
"""

from __future__ import annotations

GUEST_SCORECARD_KEY = "benchroom:guest-scorecard"
GUEST_TRANSCRIPT_KEY = "benchroom:guest-transcript"
GUEST_META_KEY = "benchroom:guest-meta"

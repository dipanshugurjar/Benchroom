"""The inline icon set, ported from ``src/components/ui/Icons.tsx``.

Every icon shares one stroke weight (1.6), inherits ``currentColor`` and is
decorative by default. ``icon(name, cls)`` returns ready-to-render markup.
"""

from __future__ import annotations

from markupsafe import Markup

# name -> inner markup of a 24x24 stroked <svg>
_STROKED: dict[str, str] = {
    "scales": (
        '<path d="M12 4v16M7 20h10M4 8l8-2 8 2"/>'
        '<path d="M6.5 8 4 13.5a3 3 0 0 0 5 0Z"/>'
        '<path d="M17.5 8 15 13.5a3 3 0 0 0 5 0Z"/>'
    ),
    "mic": (
        '<rect x="9" y="3" width="6" height="11" rx="3"/>'
        '<path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>'
    ),
    "mic-off": (
        '<path d="M15 9V6a3 3 0 0 0-5.9-.7M9 9v5a3 3 0 0 0 4.6 2.5"/>'
        '<path d="M5 11a7 7 0 0 0 10.6 6M19 11v1"/>'
        '<path d="M12 18v3M9 21h6M4 4l16 16"/>'
    ),
    "camera": (
        '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.6A1 1 0 0 1 9.5 4h5a1 1 0 0 1 .8.4'
        'l1 1.6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5Z"/>'
        '<circle cx="12" cy="12.5" r="3.2"/>'
    ),
    "camera-off": (
        '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.6A1 1 0 0 1 9.5 4h5a1 1 0 0 1 .8.4'
        'l1 1.6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5Z"/>'
        '<path d="M4 4l16 16"/>'
    ),
    "play": '<path d="M8 5.2 18 12 8 18.8Z"/>',
    "pause": '<path d="M9 5v14M15 5v14"/>',
    "stop": '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
    "notes": '<path d="M6 3.5h9.5L19 7v13.5H6Z"/><path d="M15 3.5V7h3.5M9 12h6M9 15.5h4"/>',
    "transcript": '<path d="M4 6.5h16M4 11h16M4 15.5h10"/>',
    "search": '<circle cx="11" cy="11" r="6.4"/><path d="M15.8 15.8 20 20"/>',
    "bookmark": '<path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.6L6 20V5.5a1 1 0 0 1 1-1Z"/>',
    "check": '<path d="M5 12.5 9.5 17 19 7"/>',
    "close": '<path d="M6 6l12 12M18 6 6 18"/>',
    "chevron-right": '<path d="M9.5 6l6 6-6 6"/>',
    "chevron-down": '<path d="M6 9.5l6 6 6-6"/>',
    "arrow-right": '<path d="M5 12h13M13 7l5 5-5 5"/>',
    "sun": (
        '<circle cx="12" cy="12" r="4"/>'
        '<path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'
    ),
    "moon": '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
    "monitor": '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/>',
    "clock": '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    "gavel": (
        '<path d="M13.5 4.5 19 10l-2 2-5.5-5.5ZM11 8 4.5 14.5 9 19l6.5-6.5"/>'
        '<path d="M4 21h9"/>'
    ),
    "doc": '<path d="M7 3.5h7L18 7.5V20.5H7Z"/><path d="M13.5 3.5V8H18M10 12h5M10 15.5h5"/>',
    "user": '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    "chart": '<path d="M4 20V4M4 20h16"/><path d="M8 20v-6M12.5 20v-10M17 20v-4"/>',
    "sparkle": (
        '<path d="M12 4.5 13.6 9 18 10.6 13.6 12.2 12 16.7 10.4 12.2 6 10.6 10.4 9Z"/>'
        '<path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>'
    ),
    "shield": (
        '<path d="M12 3.5 19 6v6c0 4-3 7.2-7 8.5-4-1.3-7-4.5-7-8.5V6Z"/>'
        '<path d="M9.2 12l2 2 3.6-3.8"/>'
    ),
    "download": '<path d="M12 4v10M8 10.5l4 4 4-4"/><path d="M5 19h14"/>',
    "trash": '<path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l1 13h9l1-13"/><path d="M10.5 11v5.5M13.5 11v5.5"/>',
    "volume": '<path d="M4 9.5h3l4.5-3.5v12L7 14.5H4Z"/><path d="M15 9.5a3.5 3.5 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10"/>',
    "volume-off": '<path d="M4 9.5h3l4.5-3.5v12L7 14.5H4Z"/><path d="M15 10l4 4M19 10l-4 4"/>',
}

# Icons drawn as a single filled path, with no stroke wrapper.
_FILLED: dict[str, str] = {
    "bookmark-filled": '<path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-3.6L6 20V5.5a1 1 0 0 1 1-1Z" fill="currentColor"/>',
}

ICON_NAMES = sorted({*_STROKED, *_FILLED})


def icon(name: str, cls: str = "") -> Markup:
    """Render one inline icon. Unknown names render an empty (invisible) icon."""
    klass = f' class="{cls}"' if cls else ""
    if name in _FILLED:
        return Markup(
            f'<svg viewBox="0 0 24 24" aria-hidden="true"{klass}>{_FILLED[name]}</svg>'
        )
    inner = _STROKED.get(name)
    if inner is None:
        return Markup(
            f'<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"{klass}></svg>'
        )
    return Markup(
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" '
        f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"{klass}>{inner}</svg>'
    )

# Raindrop · Native reader 0.3

## Contract

The library belongs to this device. Boot and reading never touch the upstream
server. The existing in-process core and database own fetching, content, voice
settings, read flags, stars and local preferences. The optional server exchanges
only subscription URLs on explicit actions. No delete propagation, metadata
merge or background login. Preserve the existing desktop data directory.

## Composition

A quiet, paper-like canvas, a blue ink selection and one continuous reading
surface. Hierarchy follows native readers (NetNewsWire on desktop and Reeder's
source → queue → story navigation on phones), not a web dashboard. Use NSH 0.11
TSX and nsh-ui, one family of Kubai icons. No WebView, CSS or server shell.
Use the operating system window, focus and text input. Use theme.json semantic
roles for light/dark, background for content, sidebar for navigation, muted
foreground for metadata, accent for selection, destructive only for errors and
confirmed removal. No decorative cards, shadows, gradients, counters-as-badges
or startup tour. No glass over text.

* Wide: persistent sources, virtual queue and centered article. Medium: queue
  and story, sources on demand. Narrow: one page, a labelled Back affordance
  and system Back. Preserve filter/search/selection on resize and return.
* UI 14, metadata 12–13, article 17, title 25, system font. 4-point spacing,
  16-point list gutters and generous margins around a bounded reading column.
  Touch actions at least 48dp; desktop compact actions at least 32pt.
* Keep empty, loading, failure/retry and offline content distinct. First action
  is Add feed, not Connect. Remote credentials never go in preferences or logs.
* Keyboard: J/K, M, S, Mod+F/R, Escape. Do not steal text editing shortcuts.
  Name icon actions; don't convey unread, starred or errors by color alone.

## Motion inventory

| Transition | Behavior | Reduced motion |
|---|---|---|
| Press, hover, focus | native nsh-ui control feedback | no transform |
| Source / queue selection | immediate accent and focus change | immediate |
| Detail and back | retain position, no custom slide | immediate |
| Add, settings, remove | explicit page / confirmation and cancel | immediate |
| Busy / error | inline text, stable toolbar | identical |

No custom animation, looping decoration or app sounds. User-initiated playback
has stop/pause independent of the network. Check both themes, phone and wide
layouts, keyboard and delayed reads against a disposable local library.

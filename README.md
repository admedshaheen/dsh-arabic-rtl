# dsh-arabic-rtl

Right-to-left support for the DeepSeek Harness Web UI. Arabic paragraphs align right and put their punctuation on the correct side, while code blocks and UI toolbars stay left-to-right.

![Broken LTR Arabic rendering versus fixed dir=auto rendering](assets/before-after-rtl.png)

## The problem

The Web UI renders chat text and tool cards without an explicit base direction, so the browser treats Arabic paragraphs as left-to-right. The letters join correctly, but opening quotes, parentheses, colons, dashes, and the final punctuation of a sentence land on the wrong side.

## The fix

- Finds text blocks that contain right-to-left characters (Arabic, Syriac, Hebrew, Thaana, NKo, and presentation forms) and sets `dir="auto"`. The browser uses the first strong character in the block to choose direction.
- Adds `text-align: start` only to tagged blocks, so alignment follows each block's direction.
- Skips `pre`, `code`, `kbd`, `samp`, `script`, `style`, `svg`, and `math` so code comments and strings never flip code lines.
- Avoids `flex`, `grid`, `table`, and other layout display types so sidebars, toolbars, and table rows never mirror.
- Adds Arabic-capable font fallbacks (`Noto Naskh Arabic`, `Noto Sans Arabic`, `Tahoma`) behind `Segoe UI` without mirroring the application shell.

## Install

In a checkout of this repo:

```bash
dsh plugin add .
```

Or add it as a local plugin bundle in a DeepSeek Harness session.

## Tests

```bash
npm test
```

Runs `node --test` checks against the real regex in `client.js` (Arabic, Hebrew, Syriac, presentation forms, Latin-only text, emoji, and empty values).

## How streaming text is handled

A `MutationObserver` watches for added nodes and character edits, batches work in `requestAnimationFrame`, and releases `dir="auto"` from blocks whose Arabic text was edited away. If the plugin is disposed or uninstalled, it disconnects the observer, removes its injected stylesheet, and restores all attributes it added.

All DOM work runs inside a guarded try/catch so a browser quirk never blocks the application from mounting.

## License

MIT (see `LICENSE`).

/**
 * dsh-arabic-rtl — Client half.
 *
 * The Web UI renders transcript text, tool cards and the composer without an
 * explicit base direction, so the browser treats Arabic as a left-to-right
 * paragraph: the letters are shaped correctly, but the whole block is laid out
 * left to right, which puts opening quotes, colons, dashes and the line's final
 * punctuation on the wrong side of the run and aligns Arabic to the left.
 *
 * The HTML standard already defines the fix: `dir="auto"` gives an element the
 * base direction of its first strong character. This module tags the text blocks
 * that carry right-to-left characters, so an Arabic paragraph becomes right to
 * left (with `text-align: start` following it), while a Latin paragraph or a code
 * block is left untouched.
 *
 * Nothing is mirrored at the application level: the UI chrome stays LTR, only the
 * direction of the text runs changes.
 */
window.__ModuleLoader__.load({
	id: 'dsh-arabic-rtl',
	factory() {
		const STYLE_ID = 'dsh-arabic-rtl/direction.css';
		const MARK = 'data-dsh-bidi';
		/** Hebrew, Arabic, Syriac, Thaana, NKo, Samaritan, Arabic Supplement/Extended/Extended-A, presentation forms. */
		const RTL_TEXT = /[\u0591-\u07FF\u07C0-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
		/** Code stays LTR so Arabic comments and strings cannot reorder a line's punctuation. */
		const SKIP_SELECTOR = 'pre, code, kbd, samp, script, style, svg, math';
		const FIELDS = 'textarea, input, [contenteditable]:not([contenteditable="false"])';
		const CSS = `
/* A tagged block resolves its own base direction from its first strong
   character; alignment then follows that direction. */
[${MARK}] { text-align: start; }

/* Code keeps its left-to-right base: an Arabic comment or string inside a
   snippet must not flip the line around its punctuation. */
pre, code, kbd, samp { direction: ltr; unicode-bidi: isolate; text-align: left; }

/* Keep real Arabic glyphs reachable when the UI stack would otherwise stop at
   a Latin-only family (for example a machine without Segoe UI Arabic). The
   built-in stack is repeated with Arabic faces inserted after Segoe UI. */
:root {
  --dsh-font-family-text-default: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Naskh Arabic", "Noto Sans Arabic", "Tahoma", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Helvetica, Arial, sans-serif;
}
`;
		/** Displays that own a child layout: giving them `dir` would mirror rows, grid tracks or table columns. */
		const LAYOUT_DISPLAY = new Set(['flex', 'inline-flex', 'grid', 'inline-grid', 'contents', 'none', 'table', 'inline-table', 'table-row', 'table-row-group', 'table-header-group', 'table-footer-group', 'table-column', 'table-column-group']);
		/** The first one met walking up from a text node is the paragraph that decides the block's direction. */
		const BLOCK_DISPLAY = new Set(['block', 'list-item', 'table-cell', 'table-caption', 'flow-root']);
		/** Input types that carry no user text direction. */
		const NON_TEXT_INPUT = new Set(['checkbox', 'radio', 'range', 'color', 'file', 'submit', 'button', 'reset', 'image', 'hidden', 'date', 'time', 'datetime-local', 'month', 'week']);

		const pendingText = new Set();
		const marked = new Set();
		const fields = new Set();
		let frame = 0;

		function hasRtl(text) {
			return typeof text === 'string' && text.length > 0 && RTL_TEXT.test(text);
		}

		function mark(el) {
			if (el === null || el === undefined) return;
			if (!(el instanceof HTMLElement)) return;
			// Respect a direction the application already decided for the element.
			if (el.hasAttribute('dir')) return;
			el.setAttribute('dir', 'auto');
			el.setAttribute(MARK, '');
			marked.add(el);
		}

		function release(el) {
			if (el.hasAttribute(MARK)) {
				el.removeAttribute('dir');
				el.removeAttribute(MARK);
			}
			marked.delete(el);
		}

		/** Give the closest paragraph of one right-to-left text node its own direction. */
		function markTextNode(node) {
			if (!hasRtl(node.nodeValue)) return;
			const start = node.parentElement;
			if (start === null || start.closest(SKIP_SELECTOR) !== null) return;
			let el = start;
			let depth = 0;
			while (el !== null && el !== document.body && depth < 32) {
				const display = getComputedStyle(el).display;
				if (LAYOUT_DISPLAY.has(display)) return;
				if (BLOCK_DISPLAY.has(display)) {
					mark(el);
					return;
				}
				// An inline wrapper: isolate the run so its own punctuation stays inside it.
				mark(el);
				el = el.parentElement;
				depth += 1;
			}
		}

		function isTextField(el) {
			if (!(el instanceof HTMLElement)) return false;
			if (el.isContentEditable) return true;
			const tag = el.tagName;
			if (tag === 'TEXTAREA') return true;
			if (tag === 'INPUT') return !NON_TEXT_INPUT.has((el.getAttribute('type') || 'text').toLowerCase());
			return false;
		}

		function markField(el) {
			if (!isTextField(el) || el.hasAttribute('dir')) return;
			el.setAttribute('dir', 'auto');
			fields.add(el);
		}

		function scan(node) {
			if (node === null || node === undefined) return;
			if (node.nodeType === Node.TEXT_NODE) {
				pendingText.add(node);
				return;
			}
			if (node.nodeType !== Node.ELEMENT_NODE) return;
			if (isTextField(node)) markField(node);
			if (node instanceof Element) {
				for (const field of node.querySelectorAll(FIELDS)) markField(field);
			}
			const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
			let text = walker.nextNode();
			while (text !== null) {
				pendingText.add(text);
				text = walker.nextNode();
			}
		}

		/** Drop our attribute from blocks that no longer hold Arabic (edited or streamed over). */
		function prune() {
			for (const el of [...marked]) {
				if (!el.isConnected || !hasRtl(el.textContent)) release(el);
			}
			for (const el of [...fields]) {
				if (!el.isConnected) fields.delete(el);
			}
		}

		function flush() {
			frame = 0;
			for (const node of [...pendingText]) {
				pendingText.delete(node);
				if (!node.isConnected) continue;
				markTextNode(node);
			}
			prune();
		}

		function schedule() {
			if (frame !== 0) return;
			frame = typeof requestAnimationFrame === 'function'
				? requestAnimationFrame(flush)
				: setTimeout(flush, 16);
		}

		function start() {
			// The Client module is loaded after the shell mounts, but stay defensive:
			// without a body there is nothing to observe yet.
			if (document.head === null || document.body === null) return () => {};
			const tag = document.createElement('style');
			tag.dataset.plugin = 'dsh-arabic-rtl';
			tag.dataset.pluginCss = STYLE_ID;
			tag.textContent = CSS;
			document.head.appendChild(tag);

			scan(document.body);

			const observer = new MutationObserver((records) => {
				try {
					for (const record of records) {
						if (record.type === 'characterData') {
							pendingText.add(record.target);
							continue;
						}
						for (const node of record.addedNodes) scan(node);
					}
				} catch (error) {
					return;
				}
				schedule();
			});
			observer.observe(document.body, { childList: true, subtree: true, characterData: true });

			flush();

			return () => {
				observer.disconnect();
				if (frame !== 0) {
					if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
					else clearTimeout(frame);
					frame = 0;
				}
				pendingText.clear();
				for (const el of [...marked]) release(el);
				for (const el of fields) el.removeAttribute('dir');
				fields.clear();
				tag.remove();
			};
		}

		return {
			apply(ctx) {
				// The web shell waits for every Client entry to activate before it mounts
				// the application, so a failure here must never escape: a visitor whose
				// browser rejects one of these APIs loses the direction fix, not the UI.
				try {
					if (typeof document === 'undefined' || document.head === null) return;
					if (typeof MutationObserver !== 'function') return;
					ctx.effect(() => {
						try {
							return start();
						} catch (error) {
							return () => {};
						}
					});
				} catch (error) {
					/* never block the Client roster on this plugin */
				}
			},
		};
	},
});

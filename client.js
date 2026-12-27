window.__ModuleLoader__.load({
  id: 'dsh-plugin-release-notes',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useState, useRef } = React

    const NS = 'pluginReleaseNotes'

    const ZH = {
      title: '更新说明',
      loading: '正在读取更新说明…',
      version: 'v{version}',
      close: '关闭',
    }

    const EN = {
      title: 'Release notes',
      loading: 'Reading release notes…',
      version: 'v{version}',
      close: 'Close',
    }

    const CSS = String.raw`
      .rln-pop {
        position: fixed; z-index: 2000; width: 380px; max-width: calc(100vw - 16px);
        max-height: 340px; display: flex; flex-direction: column;
        background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px; padding: 12px 14px; pointer-events: auto;
        box-shadow: 0 16px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
      }
      .rln-pop-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
      .rln-pop-title { font-size: 13px; font-weight: 650; color: var(--dsw-alias-label-primary); }
      .rln-pop-drag {
        flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px;
        cursor: move; user-select: none; -webkit-user-select: none;
      }
      .rln-pop-close {
        appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary);
        width: 24px; height: 24px; border-radius: 7px; font-size: 17px; line-height: 1; cursor: pointer;
        display: grid; place-items: center; flex: 0 0 auto;
      }
      .rln-pop-close:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
      .rln-version {
        font-size: 11px; font-weight: 600; color: var(--dsw-alias-brand-primary);
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
        border-radius: 999px; padding: 1px 7px; font-variant-numeric: tabular-nums;
      }
      .rln-body { font-size: 12.5px; line-height: 1.65; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; overflow-y: auto; min-height: 0; }
      .rln-body p { margin: 0 0 8px; }
      .rln-body ul, .rln-body ol { margin: 0 0 8px; padding-left: 18px; }
      .rln-body li { margin: 2px 0; }
      .rln-body h4, .rln-body h5 { margin: 12px 0 6px; font-weight: 650; line-height: 1.35; color: var(--dsw-alias-label-primary); }
      .rln-body h4 { font-size: 13.5px; }
      .rln-body h5 { font-size: 13px; }
      .rln-body pre {
        background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 8px; padding: 10px 12px; overflow-x: auto; font-size: 12px; line-height: 1.5;
      }
      .rln-body pre code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre; }
      .rln-body code {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.9em;
        background: var(--dsw-alias-bg-layer-2); border-radius: 4px; padding: 0 4px;
      }
      .rln-body a { color: var(--dsw-alias-brand-primary); text-decoration: none; }
      .rln-body a:hover { text-decoration: underline; }
      .rln-body hr { border: 0; border-top: 1px solid var(--dsw-alias-border-l1); margin: 10px 0; }
      .rln-body blockquote {
        margin: 0 0 8px; padding-left: 10px; border-left: 2px solid var(--dsw-alias-border-l2);
        color: var(--dsw-alias-label-secondary);
      }
      .rln-muted { color: var(--dsw-alias-label-secondary); margin: 0; }
    `

    function fill(template, values) {
      return String(template ?? '').replace(/\{(\w+)\}/g, (match, key) =>
        values && Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match,
      )
    }

    /** Convert the GitHub release body's HTML headings/lists into Markdown for the renderer. */
    function preprocess(markdown) {
      return String(markdown ?? '')
        .replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, text) =>
          '\n' + '#'.repeat(Number(level)) + ' ' + text.replace(/<[^>]+>/g, '').trim() + '\n',
        )
        .replace(/<li[^>]*>/gi, '\n- ')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
    }

    /** Render inline markdown (code, bold, italic, links) into an array of React nodes. */
    function inline(source) {
      const text = String(source ?? '')
      const nodes = []
      const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)]*\))/g
      let cursor = 0
      let match
      let index = 0
      while ((match = re.exec(text)) !== null) {
        if (match.index > cursor) nodes.push(text.slice(cursor, match.index))
        const token = match[0]
        if (token.startsWith('`')) {
          nodes.push(h('code', { key: 'c' + index++ }, token.slice(1, -1)))
        } else if (token.startsWith('**')) {
          nodes.push(h('strong', { key: 's' + index++ }, token.slice(2, -2)))
        } else if (token.startsWith('*')) {
          nodes.push(h('em', { key: 'e' + index++ }, token.slice(1, -1)))
        } else {
          const link = /^\[([^\]]+)\]\(([^)]*)\)$/.exec(token)
          const href = link[2] || '#'
          nodes.push(
            h(
              'a',
              { href, target: '_blank', rel: 'noreferrer noopener', key: 'a' + index++ },
              link[1],
            ),
          )
        }
        cursor = match.index + token.length
      }
      if (cursor < text.length) nodes.push(text.slice(cursor))
      return nodes
    }

    /** Render a small, safe subset of Markdown into React elements. */
    function renderMarkdown(markdown) {
      const lines = preprocess(markdown).replace(/\r\n?/g, '\n').split('\n')
      const blocks = []
      let list = null
      let paragraph = []
      let key = 0

      const flushParagraph = () => {
        if (paragraph.length) {
          blocks.push(h('p', { key: 'p' + key++ }, inline(paragraph.join(' '))))
          paragraph = []
        }
      }
      const flushList = () => {
        if (list && list.items.length) {
          blocks.push(h(list.ordered ? 'ol' : 'ul', { key: 'l' + key++ }, list.items))
        }
        list = null
      }

      for (let i = 0; i < lines.length; i += 1) {
        const trimmed = lines[i].trim()

        if (/^```/.test(trimmed)) {
          flushParagraph()
          flushList()
          const codeLines = []
          i += 1
          while (i < lines.length && !/^```/.test(lines[i].trim())) {
            codeLines.push(lines[i])
            i += 1
          }
          blocks.push(h('pre', { key: 'pre' + key++ }, h('code', null, codeLines.join('\n'))))
          continue
        }

        if (trimmed === '') {
          flushParagraph()
          flushList()
          continue
        }

        const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed)
        if (heading) {
          flushParagraph()
          flushList()
          const level = heading[1].length
          const Tag = level <= 2 ? 'h4' : 'h5'
          blocks.push(h(Tag, { key: 'h' + key++ }, inline(heading[2])))
          continue
        }

        if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
          flushParagraph()
          flushList()
          blocks.push(h('hr', { key: 'hr' + key++ }))
          continue
        }

        if (/^>/.test(trimmed)) {
          flushParagraph()
          flushList()
          blocks.push(
            h('blockquote', { key: 'q' + key++ }, inline(trimmed.replace(/^>\s?/, ''))),
          )
          continue
        }

        const ulMatch = /^[-*+]\s+(.*)$/.exec(trimmed)
        const olMatch = /^\d+[.)]\s+(.*)$/.exec(trimmed)
        if (ulMatch || olMatch) {
          flushParagraph()
          const ordered = Boolean(olMatch)
          const content = (olMatch || ulMatch)[1]
          if (!list || list.ordered !== ordered) {
            flushList()
            list = { ordered, items: [] }
          }
          list.items.push(h('li', { key: 'li' + key++ }, inline(content)))
          continue
        }

        paragraph.push(trimmed)
      }

      flushParagraph()
      flushList()
      return blocks
    }

    /** Find the DSH "新版本" button from a hovered element. */
    function findNewVersionElement(target) {
      let el = target
      while (el && el !== document.body && el !== document.documentElement) {
        if (el.getAttribute) {
          const title = el.getAttribute('title') || ''
          if (/新版本|new version|アップデート/i.test(title)) return el
        }
        const text = (el.textContent || '').trim()
        if (text === '新版本' || text === 'New version') return el
        el = el.parentElement
      }
      return null
    }

    /** Hover popover that shows the newest DeepSeek Harness release notes. */
    const POP_W = 380
    const POP_H = 340
    function DshReleaseHover({ t }) {
      const [pop, setPop] = useState(null) // { left, top, phase, version?, markdown? }
      const openRef = useRef(false)
      const tokenRef = useRef(0)

      const clampLeft = (x) => Math.max(8, Math.min(x, (window.innerWidth || 1200) - POP_W - 8))
      const clampTop = (y) => Math.max(8, Math.min(y, (window.innerHeight || 800) - POP_H - 8))

      useEffect(() => {
        async function fetchNotes() {
          try {
            const res = await fetch('/api/dsh-release-notes', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: '{}',
            })
            const json = await res.json().catch(() => null)
            if (json && json.status === 'found' && json.markdown) {
              return { version: json.version, markdown: json.markdown }
            }
          } catch {}
          return null
        }

        const onOver = (event) => {
          const el = findNewVersionElement(event.target)
          if (!el) return
          if (openRef.current) return // already open; stays until closed
          openRef.current = true
          const left = clampLeft(event.clientX + 14)
          const top = clampTop(event.clientY + 16)
          const token = ++tokenRef.current
          setPop({ left, top, phase: 'loading' })
          fetchNotes().then((data) => {
            if (token !== tokenRef.current) return
            if (data) {
              setPop((prev) => ({
                left: prev.left,
                top: prev.top,
                phase: 'ready',
                version: data.version,
                markdown: data.markdown,
              }))
            } else {
              openRef.current = false
              setPop(null)
            }
          })
        }

        document.addEventListener('mouseover', onOver)
        return () => document.removeEventListener('mouseover', onOver)
      }, [])

      const close = () => {
        openRef.current = false
        setPop(null)
      }

      const onDragStart = (event) => {
        if (!pop || event.button !== 0) return
        const start = { x: event.clientX, y: event.clientY, left: pop.left, top: pop.top }
        const onMove = (e) => {
          setPop((prev) =>
            prev
              ? {
                  ...prev,
                  left: clampLeft(start.left + (e.clientX - start.x)),
                  top: clampTop(start.top + (e.clientY - start.y)),
                }
              : prev,
          )
        }
        const onUp = () => {
          document.removeEventListener('mousemove', onMove)
          document.removeEventListener('mouseup', onUp)
        }
        document.addEventListener('mousemove', onMove)
        document.addEventListener('mouseup', onUp)
        event.preventDefault()
      }

      if (!pop) return null

      const body =
        pop.phase === 'loading'
          ? h('p', { className: 'rln-muted' }, t('loading'))
          : renderMarkdown(pop.markdown)

      return h(
        'div',
        { className: 'rln-pop', style: { left: pop.left, top: pop.top } },
        h('style', null, CSS),
        h(
          'div',
          { className: 'rln-pop-head' },
          h(
            'div',
            { className: 'rln-pop-drag', onMouseDown: onDragStart },
            h('span', { className: 'rln-pop-title' }, t('title')),
            pop.phase === 'ready' && pop.version
              ? h('span', { className: 'rln-version' }, t('version', { version: pop.version }))
              : null,
          ),
          h(
            'button',
            { type: 'button', className: 'rln-pop-close', 'aria-label': t('close'), onClick: close },
            '×',
          ),
        ),
        h('div', { className: 'rln-body' }, body),
      )
    }

    const plugin = {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const disposeZh = ctx.locale.register(NS, 'zh', ZH)
          const disposeEn = ctx.locale.register(NS, 'en', EN)
          return () => {
            disposeZh()
            disposeEn()
          }
        })

        const t = ctx.locale.bind(NS)

        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            {
              name: 'shell.overlay',
              id: 'plugin-release-notes-hover',
              order: 45,
            },
            (props) => h(DshReleaseHover, { ...props, t }),
          ),
        )
      },
    }

    return plugin
  },
})

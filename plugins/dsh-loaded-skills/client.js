window.__ModuleLoader__.load({
  id: '@local/dsh-loaded-skills',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useRef, useState } = React
    const NS = 'dshLoadedSkills'
    const KEY = 'loadedSkillHistory'

    const zh = {
      'section.title': '已加载 skill',
      'summary': '{skills} 个 skill · 共 {loads} 次加载',
      'row.locate': '{name}，共加载 {count} 次，最近 {time}。点击定位到最近的加载记录',
      'row.count': '×{count}',
      'state.locating': '正在载入更早的对话并定位 {name}…',
      'state.found': '已定位到 {name} 的最近一次加载记录',
      'state.missing': '完整日志里有 {name} 的加载记录，但当前对话窗口找不到对应卡片',
      'state.noCard': '已找到 {name} 的记录，但对应卡片不在当前对话视图；请切回「对话」后重试',
      'state.failed': '定位失败，请重试或切回「对话」视图',
    }
    const en = {
      'section.title': 'Loaded skills',
      'summary': 'Loaded skills: {skills} · Loads: {loads}',
      'row.locate': '{name}, load count: {count}; latest {time}. Click to reveal the latest load record',
      'row.count': '×{count}',
      'state.locating': 'Loading earlier conversation to locate {name}…',
      'state.found': 'Located the latest load record for {name}',
      'state.missing': 'The full log has load records for {name}, but its card is not in the loaded conversation window',
      'state.noCard': 'Found the record for {name}, but its card is not in the current conversation view. Switch back to Chat and try again',
      'state.failed': 'Could not locate the record. Try again, or switch back to Chat',
    }

    const STYLE = `
      .dsh-loaded-skills-root { display:flex; flex-direction:column; gap:2px; min-width:0; }
      .dsh-loaded-skills-summary { display:flex; align-items:center; justify-content:space-between; gap:8px; padding:0 6px 2px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:18px; font-variant-numeric:tabular-nums; }
      .dsh-loaded-skills-list { display:flex; flex-direction:column; gap:1px; margin:0; padding:0; list-style:none; }
      .dsh-loaded-skills-row { display:flex; align-items:center; gap:8px; box-sizing:border-box; width:100%; min-width:0; min-height:28px; padding:4px 6px; border:0; border-radius:6px; background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:13px; line-height:20px; text-align:left; cursor:pointer; }
      .dsh-loaded-skills-row:hover { background:var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2)); }
      .dsh-loaded-skills-row:focus-visible { outline:var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary)); outline-offset:-2px; }
      .dsh-loaded-skills-row[aria-disabled="true"] { cursor:progress; opacity:.65; }
      .dsh-loaded-skills-row[aria-disabled="true"]:hover { background:transparent; }
      .dsh-loaded-skills-leading { display:inline-flex; flex:none; width:16px; height:16px; color:var(--dsw-alias-brand-primary); }
      .dsh-loaded-skills-name { flex:1 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .dsh-loaded-skills-meta { display:inline-flex; flex:none; align-items:center; gap:6px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:18px; font-variant-numeric:tabular-nums; white-space:nowrap; }
      .dsh-loaded-skills-count { padding:0 5px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:16px; }
      .dsh-loaded-skills-arrow { flex:none; width:14px; height:14px; color:var(--dsw-alias-label-secondary); }
      .dsh-loaded-skills-status { margin:0; padding:2px 6px 0; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:16px; }
      .dsh-loaded-skills-status[data-tone="error"] { color:var(--dsw-alias-state-error-primary); }
      [data-loaded-skills-flash] { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; border-radius:6px; }
    `

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

    function clockTime(ms) {
      const date = new Date(ms)
      return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
    }

    function fullTime(ms) {
      const date = new Date(ms)
      return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
    }

    function visibleTime(ms) {
      const date = new Date(ms)
      const now = new Date()
      const clock = clockTime(ms)
      if (date.getFullYear() === now.getFullYear()
        && date.getMonth() === now.getMonth()
        && date.getDate() === now.getDate()) return clock
      if (date.getFullYear() === now.getFullYear()) {
        return `${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${clock}`
      }
      return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${clock}`
    }

    function delay(ms) {
      return new Promise(resolve => setTimeout(resolve, ms))
    }

    function nextFrame() {
      return new Promise(resolve => {
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve())
        else setTimeout(resolve, 0)
      })
    }

    function escapeAttribute(value) {
      return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
    }

    function conversationRoots(sessionId) {
      const selector = `[data-conversation-session="${escapeAttribute(sessionId)}"]`
      return [...document.querySelectorAll(selector)]
    }

    function targetElements(sessionId, key) {
      const found = []
      for (const root of conversationRoots(sessionId)) {
        for (const element of root.querySelectorAll('[data-chat-node-key]')) {
          if (element.getAttribute('data-chat-node-key') === String(key)) found.push(element)
        }
      }
      return found
    }

    function hiddenAncestor(element) {
      let current = element
      while (current !== null) {
        if (current.hasAttribute('hidden')) return current
        current = current.parentElement
      }
      return null
    }

    function nodeTurn(node) {
      const location = node && node.location
      if (!location || location.kind === 'session' || location.kind === 'unresolved') return undefined
      return location.turn && typeof location.turn.turn === 'number' ? location.turn.turn : undefined
    }

    function containsCall(block, callId) {
      if (!block || typeof block !== 'object') return false
      if (block.callId === callId) return true
      if (Array.isArray(block.subCalls)) return block.subCalls.some(child => containsCall(child, callId))
      return false
    }

    function findChatNode(snapshot, target) {
      if (!snapshot || !snapshot.nodes || !Array.isArray(snapshot.order)) return null
      const seen = new Set()
      const keys = [...snapshot.order]
      if (typeof snapshot.nodes.values === 'function') {
        for (const node of snapshot.nodes.values()) if (node && typeof node.key === 'string') keys.push(node.key)
      }
      for (const key of keys) {
        if (seen.has(key)) continue
        seen.add(key)
        const node = snapshot.nodes.get(key)
        if (!node) continue
        if (target.kind === 'tool') {
          if (node.kind === 'tool-call' && containsCall(node.data && node.data.root, target.callId)) {
            return { key, node }
          }
        } else if (target.kind === 'injection' && node.anchorSeq === target.seq) {
          return { key, node }
        }
      }
      return null
    }

    function readChatSnapshot(ctx, sessionId) {
      try {
        return ctx.uiConversation.binding(sessionId).target('chat').getSnapshot()
      } catch {
        return undefined
      }
    }

    function findTargetNode(ctx, sessionId, target) {
      return findChatNode(readChatSnapshot(ctx, sessionId), target)
    }

    async function ensureTarget(ctx, sessionId, target) {
      let found = findTargetNode(ctx, sessionId, target)
      if (found) return found
      const scope = ctx.sessions.scope(sessionId)
      const conversation = scope && (scope.get('conversation') || scope.conversation)
      if (!conversation || typeof conversation.loadOlder !== 'function') {
        throw new Error('the session history loader is unavailable')
      }

      let idlePages = 0
      for (let page = 0; page < 60; page++) {
        const binding = ctx.sessions.binding(sessionId)
        const sessionState = binding && binding.session.getSnapshot()
        if (!sessionState) break
        if (sessionState.loadingOlder === true) {
          await delay(80)
          continue
        }
        if (sessionState.hasMore === false) break
        const before = readChatSnapshot(ctx, sessionId)
        const beforeFirst = before && before.order.length > 0 ? before.order[0] : null
        await conversation.loadOlder()
        for (let settle = 0; settle < 80; settle++) {
          found = findTargetNode(ctx, sessionId, target)
          if (found) return found
          const current = ctx.sessions.binding(sessionId)
          if (!current || current.session.getSnapshot().loadingOlder !== true) break
          await delay(50)
        }
        found = findTargetNode(ctx, sessionId, target)
        if (found) return found
        const after = readChatSnapshot(ctx, sessionId)
        const afterFirst = after && after.order.length > 0 ? after.order[0] : null
        if (beforeFirst === afterFirst) idlePages += 1
        else idlePages = 0
        if (idlePages >= 2) break
      }
      return findTargetNode(ctx, sessionId, target)
    }

    function collectRevealButtons(sessionId, hidden, turn) {
      const candidates = []
      const group = hidden.closest('[data-chat-group-key]')
      if (group) {
        for (const button of group.querySelectorAll('button[aria-expanded="false"]')) {
          if (button.closest('[data-chat-group-key]') === group) candidates.push(button)
        }
      }
      if (typeof turn === 'number') {
        for (const root of conversationRoots(sessionId)) {
          for (const button of root.querySelectorAll('button[data-turn-process]')) {
            if (button.getAttribute('data-turn-process') === String(turn)
              && button.getAttribute('aria-expanded') === 'false'
              && !button.disabled) candidates.push(button)
          }
        }
      }
      const visible = candidates.find(button => button.getClientRects().length > 0 && !button.disabled)
      return visible || candidates.find(button => !button.disabled)
    }

    async function revealTarget(sessionId, found, target) {
      const turn = nodeTurn(found.node)
      for (let step = 0; step < 8; step++) {
        const elements = targetElements(sessionId, found.key)
        if (elements.length === 0) return null
        const element = elements.find(candidate => candidate.getClientRects().length > 0) || elements[0]
        const hidden = hiddenAncestor(element)
        if (hidden === null) {
          const reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          element.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center', inline: 'nearest' })
          await nextFrame()
          const focusable = element.querySelector('button:not([disabled]), [role="button"], a[href], input, select, textarea')
          const focusTarget = focusable || element
          if (typeof focusTarget.focus === 'function') {
            try {
              focusTarget.focus({ preventScroll: true })
            } catch {
              focusTarget.focus()
            }
          }
          return element
        }
        const button = collectRevealButtons(sessionId, hidden, turn)
        if (!button) break
        button.click()
        await delay(110)
        await nextFrame()
      }
      const elements = targetElements(sessionId, found.key)
      const element = elements.find(candidate =>
        hiddenAncestor(candidate) === null && candidate.getClientRects().length > 0)
      if (!element) return null
      element.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' })
      return element
    }

    function CheckIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 8, cy: 8, r: 6.3, stroke: 'currentColor', strokeWidth: 1.4 }),
        h('path', {
          d: 'm5.05 8.15 1.95 1.95 3.95-4.25', stroke: 'currentColor', strokeWidth: 1.6,
          strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
    }

    function ArrowIcon() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M3 8h9.2M8.8 4.5 12.3 8l-3.5 3.5', stroke: 'currentColor', strokeWidth: 1.4,
          strokeLinecap: 'round', strokeLinejoin: 'round',
        }))
    }

    function LoadedSkillsSection({ sessionId, useProjection, t }) {
      const data = useProjection(KEY)
      const [status, setStatus] = useState(null)
      const requestRef = useRef(0)
      const aliveRef = useRef(true)
      const busyRef = useRef(false)
      const flashTimerRef = useRef(null)

      // A newly installed projection is not part of a Session projection
      // store that was seeded before the plugin existed. Pull its exact
      // baseline once when this section mounts; refreshProjections is a no-op
      // after a ready baseline and retries a failed/migration-deferred read.
      useEffect(() => {
        if (!ctx || typeof ctx.sessions.refreshProjections !== 'function') return
        ctx.sessions.refreshProjections(sessionId).catch(() => {})
      }, [sessionId])

      useEffect(() => {
        aliveRef.current = true
        busyRef.current = false
        setStatus(null)
        return () => {
          aliveRef.current = false
          busyRef.current = false
          requestRef.current += 1
          if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current)
          for (const old of document.querySelectorAll('[data-loaded-skills-flash]')) {
            old.removeAttribute('data-loaded-skills-flash')
          }
        }
      }, [sessionId])

      const skills = data && Array.isArray(data.skills) ? data.skills : []
      if (skills.length === 0) return null

      const locate = async (skill) => {
        if (busyRef.current) return
        busyRef.current = true
        const request = ++requestRef.current
        setStatus({ tone: 'working', text: t('state.locating', { name: skill.name }) })
        try {
          const found = await ensureTarget(ctx, sessionId, skill.target)
          if (request !== requestRef.current || !aliveRef.current) return
          if (!found) {
            setStatus({ tone: 'error', text: t('state.missing', { name: skill.name }) })
            return
          }
          const element = await revealTarget(sessionId, found, skill.target)
          if (request !== requestRef.current || !aliveRef.current) return
          if (!element) {
            setStatus({ tone: 'error', text: t('state.noCard', { name: skill.name }) })
            return
          }
          for (const old of document.querySelectorAll('[data-loaded-skills-flash]')) {
            old.removeAttribute('data-loaded-skills-flash')
          }
          element.setAttribute('data-loaded-skills-flash', '')
          if (flashTimerRef.current !== null) clearTimeout(flashTimerRef.current)
          flashTimerRef.current = setTimeout(() => {
            element.removeAttribute('data-loaded-skills-flash')
            flashTimerRef.current = null
          }, 2200)
          setStatus({ tone: 'ok', text: t('state.found', { name: skill.name }) })
        } catch (error) {
          console.error('[loaded-skills] locate failed:', error)
          if (request !== requestRef.current || !aliveRef.current) return
          setStatus({ tone: 'error', text: t('state.failed') })
        } finally {
          if (request === requestRef.current) busyRef.current = false
        }
      }

      const totalSkills = Number.isFinite(data.totalSkills) ? data.totalSkills : skills.length
      const totalLoads = Number.isFinite(data.totalLoads)
        ? data.totalLoads
        : skills.reduce((sum, skill) => sum + skill.count, 0)
      const busy = status && status.tone === 'working'

      return h('div', { className: 'dsh-loaded-skills-root', 'data-loaded-skills-section': '' },
        h('style', null, STYLE),
        h('div', { className: 'dsh-loaded-skills-summary' },
          h('span', null, t('summary', { skills: totalSkills, loads: totalLoads }))),
        h('ul', { className: 'dsh-loaded-skills-list', 'aria-label': t('section.title'), 'aria-busy': busy },
          skills.map(skill => h('li', { key: skill.name },
            h('button', {
              type: 'button',
              className: 'dsh-loaded-skills-row',
              'data-loaded-skill': skill.name,
              'aria-disabled': busy,
              'aria-label': t('row.locate', { name: skill.name, count: skill.count, time: fullTime(skill.latestAt) }),
              title: t('row.locate', { name: skill.name, count: skill.count, time: fullTime(skill.latestAt) }),
              onClick: () => { void locate(skill) },
            },
              h('span', { className: 'dsh-loaded-skills-leading', 'aria-hidden': true }, h(CheckIcon)),
              h('span', { className: 'dsh-loaded-skills-name' }, skill.name),
              h('span', { className: 'dsh-loaded-skills-meta' },
                h('span', { title: fullTime(skill.latestAt) }, visibleTime(skill.latestAt)),
                skill.count > 1
                  ? h('span', { className: 'dsh-loaded-skills-count', title: skill.count }, t('row.count', { count: skill.count }))
                  : null),
              h('span', { className: 'dsh-loaded-skills-arrow', 'aria-hidden': true }, h(ArrowIcon)))))),
        status === null ? null : h('p', {
          className: 'dsh-loaded-skills-status',
          'data-tone': status.tone === 'error' ? 'error' : undefined,
          role: 'status',
          'aria-live': 'polite',
        }, status.text))
    }

    let ctx

    return {
      inject: ['slots', 'locale', 'sessions', 'uiConversation'],
      apply(clientCtx) {
        ctx = clientCtx
        clientCtx.effect(() => clientCtx.locale.register(NS, { zh, en }), 'loaded-skills: dictionaries')
        const t = clientCtx.locale.bind(NS)
        clientCtx.slots.inject('conversation.session.panel.section', () => clientCtx.slots.register({
          name: 'conversation.session.panel.section',
          id: 'loaded-skills',
          order: 10,
          label: () => t('section.title'),
          locale: NS,
        }, LoadedSkillsSection))
      },
    }
  },
})

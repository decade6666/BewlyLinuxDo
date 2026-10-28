import type { Mock } from 'vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { App } from 'vue'
import { createApp, h, nextTick } from 'vue'

import IframeDrawer from '../components/IframeDrawer.vue'

const TOPIC_URL = 'https://linux.do/t/bewly-drawer-topic/123/1'
const TOPIC_CONTENT = [
  '<div id="topic-title"><h1>Drawer topic</h1></div>',
  '<div class="topic-body"><div class="cooked"><p>Native post content</p></div></div>',
].join('')

const mountedApps: App[] = []

async function flushAsync(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 0))
}

function createTopicDocument(topicUrl: string, content: string): Document {
  const doc = document.implementation.createHTMLDocument('topic')
  Object.defineProperty(doc, 'URL', { configurable: true, value: topicUrl })
  doc.body.innerHTML = content
  return doc
}

function stubFrameDocument(container: HTMLElement, doc: Document): HTMLIFrameElement {
  const iframe = container.querySelector('iframe')

  if (!iframe)
    throw new Error('Drawer iframe is not mounted')

  Object.defineProperty(iframe, 'contentDocument', { configurable: true, get: () => doc })

  return iframe
}

async function mountDrawer(url: string): Promise<{ app: App, container: HTMLDivElement }> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const app = createApp({ render: () => h(IframeDrawer, { url }) })
  mountedApps.push(app)
  app.mount(container)
  await nextTick()

  return { app, container }
}

function trackingResponse(body: unknown, headers: Record<string, string> = { 'x-discourse-trackview': '1' }): Response {
  return new Response(JSON.stringify(body), { status: 200, headers })
}

function stubFetch(implementation: (url: unknown, init?: RequestInit) => Promise<unknown>): Mock {
  const fetchMock = vi.fn(implementation)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function stubAbortableHangingFetch(): Mock {
  return stubFetch((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => {
      const error = new Error('The operation was aborted.')
      error.name = 'AbortError'
      reject(error)
    })
  }))
}

async function openEligibleTopicDrawer(): Promise<{ container: HTMLDivElement, iframe: HTMLIFrameElement }> {
  const { container } = await mountDrawer(TOPIC_URL)
  const doc = createTopicDocument(TOPIC_URL, TOPIC_CONTENT)
  const iframe = stubFrameDocument(container, doc)
  iframe.dispatchEvent(new Event('load'))
  await flushAsync()
  return { container, iframe }
}

afterEach(() => {
  mountedApps.splice(0).forEach(app => app.unmount())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('linux.do drawer topic-view tracking', () => {
  it('sends the native-equivalent browser-view request after an eligible drawer load', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(trackingResponse({ id: 123 })))
    const { container } = await mountDrawer(TOPIC_URL)
    const doc = createTopicDocument(TOPIC_URL, TOPIC_CONTENT)
    const iframe = stubFrameDocument(container, doc)

    iframe.dispatchEvent(new Event('load'))
    await flushAsync()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [requestUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(requestUrl).toBe('https://linux.do/t/123.json?track_visit=true')
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('same-origin')
    expect(init.cache).toBe('no-store')
    expect(init.redirect).toBe('error')
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(init.headers).toMatchObject({
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'Discourse-Present': 'true',
      'Discourse-Track-View': 'true',
      'Discourse-Track-View-Topic-Id': '123',
    })
  })

  it('exposes the accepted classification through the diagnostic attribute', async () => {
    stubFetch(() => Promise.resolve(trackingResponse({ id: 123 })))
    const { iframe } = await openEligibleTopicDrawer()

    expect(iframe.getAttribute('data-bewly-topic-tracking')).toBe('accepted')
  })

  it('does not send while native content is missing and sends once it appears', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(trackingResponse({ id: 123 })))
    const { container } = await mountDrawer(TOPIC_URL)
    const doc = createTopicDocument(TOPIC_URL, '<p>Loading topic…</p>')
    const iframe = stubFrameDocument(container, doc)

    iframe.dispatchEvent(new Event('load'))
    await flushAsync()

    expect(fetchMock).not.toHaveBeenCalled()

    doc.body.innerHTML = TOPIC_CONTENT
    await flushAsync()

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps a single request when the same document fires another load event', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(trackingResponse({ id: 123 })))
    const { iframe } = await openEligibleTopicDrawer()

    iframe.dispatchEvent(new Event('load'))
    await flushAsync()

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not send for an ineligible non-topic document', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(trackingResponse({ id: 123 })))
    const { container } = await mountDrawer(TOPIC_URL)
    const doc = createTopicDocument('https://linux.do/u/some-user', TOPIC_CONTENT)
    const iframe = stubFrameDocument(container, doc)

    iframe.dispatchEvent(new Event('load'))
    await flushAsync()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(iframe.getAttribute('data-bewly-topic-tracking')).toBe('skipped')
  })

  it('never publishes a stale acceptance after the drawer closes', async () => {
    stubAbortableHangingFetch()
    const { container, iframe } = await openEligibleTopicDrawer()
    expect(iframe.getAttribute('data-bewly-topic-tracking')).toBe('pending')

    const headerButtons = container.querySelectorAll('.iframe-drawer-header button')
    headerButtons[headerButtons.length - 1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushAsync()

    expect(iframe.getAttribute('data-bewly-topic-tracking')).not.toBe('accepted')
  })

  it('cancels pending tracker work when Escape closes the drawer', async () => {
    const captured: { signal?: AbortSignal | null } = {}
    stubFetch((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      captured.signal = init?.signal
      init?.signal?.addEventListener('abort', () => {
        const error = new Error('The operation was aborted.')
        error.name = 'AbortError'
        reject(error)
      })
    }))
    const { container, iframe } = await openEligibleTopicDrawer()
    expect(iframe.getAttribute('data-bewly-topic-tracking')).toBe('pending')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushAsync()

    expect(container.contains(iframe)).toBe(false)
    expect(captured.signal?.aborted).toBe(true)
    expect(iframe.getAttribute('data-bewly-topic-tracking')).not.toBe('accepted')
  })

  it('cancels pending tracker work and reuses the requested URL for the new-tab action', async () => {
    const captured: { signal?: AbortSignal | null } = {}
    stubFetch((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      captured.signal = init?.signal
      init?.signal?.addEventListener('abort', () => {
        const error = new Error('The operation was aborted.')
        error.name = 'AbortError'
        reject(error)
      })
    }))
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)
    const { container, iframe } = await openEligibleTopicDrawer()
    expect(iframe.getAttribute('data-bewly-topic-tracking')).toBe('pending')

    const headerButtons = container.querySelectorAll('.iframe-drawer-header button')
    headerButtons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await flushAsync()

    expect(openSpy).toHaveBeenCalledWith(TOPIC_URL, '_blank', '')
    expect(captured.signal?.aborted).toBe(true)
    expect(container.contains(iframe)).toBe(false)
    expect(iframe.getAttribute('data-bewly-topic-tracking')).not.toBe('accepted')
  })
})

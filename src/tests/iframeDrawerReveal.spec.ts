import { afterEach, describe, expect, it, vi } from 'vitest'
import type { App } from 'vue'
import { createApp, h, nextTick } from 'vue'

import IframeDrawer from '../components/IframeDrawer.vue'

const TOPIC_URL = 'https://linux.do/t/drawer-reveal-topic/321/1'

const mountedApps: App[] = []

async function mountDrawer(): Promise<{ app: App, container: HTMLDivElement }> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const app = createApp({ render: () => h(IframeDrawer, { url: TOPIC_URL }) })
  mountedApps.push(app)
  app.mount(container)
  await nextTick()

  return { app, container }
}

function createDrawerDocument(readyState: DocumentReadyState, url: string = TOPIC_URL): Document {
  const doc = document.implementation.createHTMLDocument('topic')
  Object.defineProperty(doc, 'URL', { configurable: true, value: url })
  Object.defineProperty(doc, 'readyState', { configurable: true, value: readyState })
  return doc
}

function setDrawerDocumentReadyState(doc: Document, readyState: DocumentReadyState): void {
  Object.defineProperty(doc, 'readyState', { configurable: true, value: readyState })
}

function addTopicContent(doc: Document): void {
  doc.body.innerHTML = [
    '<div id="topic-title"><h1>Drawer topic</h1></div>',
    '<div class="topic-body"><div class="cooked"><p>Native post content</p></div></div>',
  ].join('')
}

function stubFrameDocument(container: HTMLElement, doc: Document): HTMLIFrameElement {
  const iframe = container.querySelector('iframe')

  if (!iframe)
    throw new Error('Drawer iframe is not mounted')

  Object.defineProperty(iframe, 'contentDocument', { configurable: true, get: () => doc })

  return iframe
}

function queryLoadingIndicator(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>('.iframe-drawer-loading')
}

afterEach(() => {
  mountedApps.splice(0).forEach(app => app.unmount())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('iframe drawer early reveal', () => {
  it('reveals the iframe before load once the document is interactive and keeps the loading indicator until topic content renders', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { container } = await mountDrawer()
    const doc = createDrawerDocument('interactive')
    const iframe = stubFrameDocument(container, doc)

    expect(queryLoadingIndicator(container)?.textContent).toContain('Loading...')
    expect(iframe.style.display).toBe('none')

    await vi.advanceTimersByTimeAsync(50)
    await nextTick()

    expect(doc.getElementById('bewly-drawer-hidden-chrome')).not.toBeNull()
    expect(iframe.style.display).not.toBe('none')
    expect(queryLoadingIndicator(container)).not.toBeNull()

    addTopicContent(doc)
    await vi.advanceTimersByTimeAsync(50)
    await nextTick()

    expect(queryLoadingIndicator(container)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('injects drawer chrome while the document is still loading and reveals when it becomes interactive', async () => {
    vi.useFakeTimers()
    const { container } = await mountDrawer()
    const doc = createDrawerDocument('loading')
    const iframe = stubFrameDocument(container, doc)

    await vi.advanceTimersByTimeAsync(50)

    expect(doc.getElementById('bewly-drawer-hidden-chrome')).not.toBeNull()
    expect(iframe.style.display).toBe('none')
    expect(queryLoadingIndicator(container)).not.toBeNull()

    setDrawerDocumentReadyState(doc, 'interactive')
    await vi.advanceTimersByTimeAsync(50)
    await nextTick()

    expect(iframe.style.display).not.toBe('none')
    expect(queryLoadingIndicator(container)).not.toBeNull()

    addTopicContent(doc)
    await vi.advanceTimersByTimeAsync(50)
    await nextTick()

    expect(queryLoadingIndicator(container)).toBeNull()
  })

  it('reveals and clears the loading indicator when topic content appears before readyState leaves loading', async () => {
    vi.useFakeTimers()
    const { container } = await mountDrawer()
    const doc = createDrawerDocument('loading')
    const iframe = stubFrameDocument(container, doc)
    addTopicContent(doc)

    await vi.advanceTimersByTimeAsync(50)
    await nextTick()

    expect(iframe.style.display).not.toBe('none')
    expect(queryLoadingIndicator(container)).toBeNull()

    await vi.advanceTimersByTimeAsync(100)
    await nextTick()

    expect(vi.getTimerCount()).toBe(0)
  })

  it('still reveals on load when readiness polling never observed an interactive document', async () => {
    const { container } = await mountDrawer()
    const doc = createDrawerDocument('loading')
    const iframe = stubFrameDocument(container, doc)

    iframe.dispatchEvent(new Event('load'))
    await nextTick()

    expect(doc.getElementById('bewly-drawer-hidden-chrome')).not.toBeNull()
    expect(iframe.style.display).not.toBe('none')
    expect(queryLoadingIndicator(container)).toBeNull()
  })

  it('stops readiness polling and removes the loading indicator when closed during loading', async () => {
    vi.useFakeTimers()
    const { container } = await mountDrawer()
    const doc = createDrawerDocument('loading')
    stubFrameDocument(container, doc)

    await vi.advanceTimersByTimeAsync(50)
    const headerButtons = container.querySelectorAll('.iframe-drawer-header button')
    headerButtons[headerButtons.length - 1]?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(0)
    await nextTick()
    await vi.advanceTimersByTimeAsync(1000)
    await nextTick()

    expect(container.querySelector('iframe')).toBeNull()
    expect(queryLoadingIndicator(container)).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stops readiness polling and releases the iframe when Escape closes during loading', async () => {
    vi.useFakeTimers()
    const { container } = await mountDrawer()
    const doc = createDrawerDocument('loading')
    stubFrameDocument(container, doc)

    await vi.advanceTimersByTimeAsync(50)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await vi.advanceTimersByTimeAsync(0)
    await nextTick()
    await vi.advanceTimersByTimeAsync(1000)
    await nextTick()

    expect(container.querySelector('iframe')).toBeNull()
    expect(queryLoadingIndicator(container)).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps waiting while the iframe still shows the initial about:blank document', async () => {
    vi.useFakeTimers()
    const { container } = await mountDrawer()
    const doc = createDrawerDocument('complete', 'about:blank')
    const iframe = stubFrameDocument(container, doc)

    await vi.advanceTimersByTimeAsync(50)
    await nextTick()

    expect(doc.getElementById('bewly-drawer-hidden-chrome')).toBeNull()
    expect(iframe.style.display).toBe('none')
    expect(queryLoadingIndicator(container)).not.toBeNull()
  })

  it.each([
    ['en-US', 'Loading...'],
    ['zh-CN', '加载中...'],
    ['zh-TW', '載入中...'],
    ['zh-HK', '撈緊...'],
  ])('localizes the loading label for %s', async (language, expectedLabel) => {
    vi.spyOn(window.navigator, 'language', 'get').mockReturnValue(language)
    const { container } = await mountDrawer()

    expect(queryLoadingIndicator(container)?.textContent).toContain(expectedLabel)
  })
})

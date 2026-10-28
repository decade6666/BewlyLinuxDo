import type { Mock } from 'vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LinuxDoTopicTrackingResult, LinuxDoTopicVisitTracker } from '../sites/linuxDoTopicTracking'
import { createLinuxDoTopicVisitTracker } from '../sites/linuxDoTopicTracking'

const TOPIC_URL = 'https://linux.do/t/bewly-topic/123/1'
const TOPIC_CONTENT = [
  '<div id="topic-title"><h1>Drawer topic</h1></div>',
  '<div class="topic-body"><div class="cooked"><p>Native post content</p></div></div>',
].join('')

interface Harness {
  results: LinuxDoTopicTrackingResult[]
  tracker: LinuxDoTopicVisitTracker
}

function createHarness(): Harness {
  const results: LinuxDoTopicTrackingResult[] = []
  const tracker = createLinuxDoTopicVisitTracker((result) => {
    results.push(result)
  })
  return { results, tracker }
}

function createDocument(url: string, content: string): Document {
  const doc = document.implementation.createHTMLDocument('topic')
  Object.defineProperty(doc, 'URL', { configurable: true, value: url })
  doc.body.innerHTML = content
  return doc
}

function createEligibleDocument(): Document {
  return createDocument(TOPIC_URL, TOPIC_CONTENT)
}

function createFrame(doc: Document): HTMLIFrameElement {
  const frame = document.createElement('iframe')
  document.body.appendChild(frame)
  Object.defineProperty(frame, 'contentDocument', { configurable: true, get: () => doc })
  return frame
}

function jsonBodyResponse(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers })
}

function stubFetch(implementation: (url: unknown, init?: RequestInit) => Promise<unknown>): Mock {
  const fetchMock = vi.fn(implementation)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function stubAcceptingFetch(): Mock {
  return stubFetch(() => Promise.resolve(jsonBodyResponse({ id: 123 }, { 'x-discourse-trackview': '1' })))
}

function stubHangingFetch(): Mock {
  return stubFetch((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => {
      const error = new Error('The operation was aborted.')
      error.name = 'AbortError'
      reject(error)
    })
  }))
}

function overrideVisibilityState(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
}

function restoreVisibilityState(): void {
  // Restore the jsdom default by deleting the instance-level override.
  delete (document as unknown as { visibilityState?: unknown }).visibilityState
}

async function flushAsync(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 0))
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  restoreVisibilityState()
})

describe('linux.do topic visit tracker eligibility', () => {
  it.each([
    ['no-frame', 'null frame', null as unknown as HTMLIFrameElement],
  ])('skips with %s for %s', async (reason, _label, frame) => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([{ status: 'skipped', reason }])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('skips with no-frame for a detached frame', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())
    frame.remove()

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([{ status: 'skipped', reason: 'no-frame' }])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('skips with no-document when the frame exposes no document', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = document.createElement('iframe')
    document.body.appendChild(frame)
    Object.defineProperty(frame, 'contentDocument', { configurable: true, get: () => null })

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([{ status: 'skipped', reason: 'no-document' }])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('skips with ineligible-url for an about:blank document', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createDocument('about:blank', TOPIC_CONTENT))

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([{ status: 'skipped', reason: 'ineligible-url' }])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('skips with ineligible-url for a cross-origin document URL', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createDocument('https://example.com/t/other/123/1', TOPIC_CONTENT))

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([{ status: 'skipped', reason: 'ineligible-url' }])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('skips with ineligible-url for a non-topic document URL', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createDocument('https://linux.do/u/some-user', TOPIC_CONTENT))

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([{ status: 'skipped', reason: 'ineligible-url' }])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('skips with topic-mismatch when the loaded document is another topic', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createDocument('https://linux.do/t/other-topic/999/1', TOPIC_CONTENT))

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([{ status: 'skipped', reason: 'topic-mismatch' }])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts a server-corrected slug when the topic id matches', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createDocument('https://linux.do/t/corrected-slug/123/1', TOPIC_CONTENT))

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'accepted', httpStatus: 200 },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('linux.do topic visit tracker request contract', () => {
  it('sends exactly one same-origin GET with the native browser-view headers', async () => {
    const fetchMock = stubAcceptingFetch()
    const { tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [requestUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(requestUrl).toBe('https://linux.do/t/123.json?track_visit=true')
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('same-origin')
    expect(init.cache).toBe('no-store')
    expect(init.redirect).toBe('error')
    expect(init.headers).toEqual({
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'Discourse-Present': 'true',
      'Discourse-Track-View': 'true',
      'Discourse-Track-View-Topic-Id': '123',
    })
  })

  it('accepts via the browser page-view response header', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(jsonBodyResponse({ id: 123 }, { 'x-discourse-browserpageview': '1' })))
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'accepted', httpStatus: 200 },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('reports unconfirmed when a valid response lacks a tracking signal', async () => {
    stubFetch(() => Promise.resolve(jsonBodyResponse({ id: 123 })))
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'unconfirmed', reason: 'no-tracking-signal', httpStatus: 200 },
    ])
  })

  it('fails with http-error on a non-2xx response', async () => {
    stubFetch(() => Promise.resolve(new Response('nope', { status: 404 })))
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'failed', reason: 'http-error', httpStatus: 404 },
    ])
  })

  it('fails with invalid-json on a malformed body', async () => {
    stubFetch(() => Promise.resolve(new Response('<html>not json</html>', {
      status: 200,
      headers: { 'x-discourse-trackview': '1' },
    })))
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'failed', reason: 'invalid-json', httpStatus: 200 },
    ])
  })

  it('fails with invalid-json when the payload topic id mismatches', async () => {
    stubFetch(() => Promise.resolve(jsonBodyResponse({ id: 999 }, { 'x-discourse-trackview': '1' })))
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'failed', reason: 'invalid-json', httpStatus: 200 },
    ])
  })

  it('fails with network-error when the fetch rejects without an abort', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'failed', reason: 'network-error' },
    ])
  })

  it('fails with timeout when the request exceeds the 8s bound', async () => {
    vi.useFakeTimers()
    const fetchMock = stubHangingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await vi.advanceTimersByTimeAsync(0)
    expect(results).toEqual([{ status: 'pending' }])

    await vi.advanceTimersByTimeAsync(8000)

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'failed', reason: 'timeout' },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('linux.do topic visit tracker readiness', () => {
  it('waits for native content and sends once it appears', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const doc = createDocument(TOPIC_URL, '<p>Loading…</p>')
    const frame = createFrame(doc)

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()
    expect(results).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()

    doc.body.innerHTML = TOPIC_CONTENT
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'accepted', httpStatus: 200 },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('skips with content-not-ready after the 10s bound and never retries', async () => {
    vi.useFakeTimers()
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createDocument(TOPIC_URL, '<p>Challenge page</p>'))

    tracker.onLoad(frame, TOPIC_URL)
    await vi.advanceTimersByTimeAsync(9999)
    expect(results).toEqual([])

    await vi.advanceTimersByTimeAsync(1)

    expect(results).toEqual([{ status: 'skipped', reason: 'content-not-ready' }])

    await vi.advanceTimersByTimeAsync(30_000)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(results).toEqual([{ status: 'skipped', reason: 'content-not-ready' }])
  })

  it('detects frame replacement at the readiness deadline', async () => {
    vi.useFakeTimers()
    stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const doc = createDocument(TOPIC_URL, '<p>Loading…</p>')
    const frame = createFrame(doc)

    tracker.onLoad(frame, TOPIC_URL)
    await vi.advanceTimersByTimeAsync(1)

    const replacementDoc = createDocument('https://linux.do/t/next/456/1', TOPIC_CONTENT)
    Object.defineProperty(frame, 'contentDocument', { configurable: true, get: () => replacementDoc })

    await vi.advanceTimersByTimeAsync(10_000)

    expect(results).toEqual([{ status: 'skipped', reason: 'frame-replaced' }])
  })

  it('does not send while the host tab is hidden and sends after visibility returns', async () => {
    overrideVisibilityState('hidden')
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(results).toEqual([])

    overrideVisibilityState('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushAsync()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results).toEqual([
      { status: 'pending' },
      { status: 'accepted', httpStatus: 200 },
    ])
  })

  it('skips with hidden-tab when visibility never returns within the bound', async () => {
    vi.useFakeTimers()
    overrideVisibilityState('hidden')
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await vi.advanceTimersByTimeAsync(10_000)

    expect(results).toEqual([{ status: 'skipped', reason: 'hidden-tab' }])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('linux.do topic visit tracker dedupe and lifecycle', () => {
  it('skips duplicate loads for the same document/topic while a request is in flight', async () => {
    stubHangingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'skipped', reason: 'duplicate-attempt' },
    ])
  })

  it('skips a later load of an already accepted document/topic', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'accepted', httpStatus: 200 },
      { status: 'skipped', reason: 'duplicate-attempt' },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries on a later load after a failed attempt', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(new Response('nope', { status: 500 })))
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(results).toEqual([
      { status: 'pending' },
      { status: 'failed', reason: 'http-error', httpStatus: 500 },
      { status: 'pending' },
      { status: 'failed', reason: 'http-error', httpStatus: 500 },
    ])
  })

  it('discards the previous attempt as frame-replaced and ignores its stale completion', async () => {
    const resolversByCall: Array<(response: Response) => void> = []
    stubFetch((_url: unknown, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
      resolversByCall.push(resolve)
      init?.signal?.addEventListener('abort', () => {
        const error = new Error('The operation was aborted.')
        error.name = 'AbortError'
        reject(error)
      })
    }))
    const { results, tracker } = createHarness()
    const firstDoc = createEligibleDocument()
    const firstFrame = createFrame(firstDoc)

    tracker.onLoad(firstFrame, TOPIC_URL)
    await flushAsync()
    expect(results).toEqual([{ status: 'pending' }])

    const secondDoc = createDocument('https://linux.do/t/next/456/1', TOPIC_CONTENT)
    tracker.onLoad(createFrame(secondDoc), 'https://linux.do/t/next/456/1')
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'skipped', reason: 'frame-replaced' },
      { status: 'pending' },
    ])

    // Late completion of the replaced attempt must not change the newer state.
    resolversByCall[0]?.(jsonBodyResponse({ id: 123 }, { 'x-discourse-trackview': '1' }))
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'skipped', reason: 'frame-replaced' },
      { status: 'pending' },
    ])
  })

  it('stops in-flight work on stop() and publishes nothing afterwards', async () => {
    vi.useFakeTimers()
    const fetchMock = stubHangingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await vi.advanceTimersByTimeAsync(0)

    tracker.stop()
    await vi.advanceTimersByTimeAsync(30_000)

    expect(results).toEqual([{ status: 'pending' }])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('stops a readiness wait on stop() and publishes nothing afterwards', async () => {
    vi.useFakeTimers()
    stubAcceptingFetch()
    const { results, tracker } = createHarness()
    const doc = createDocument(TOPIC_URL, '<p>Loading…</p>')
    const frame = createFrame(doc)

    tracker.onLoad(frame, TOPIC_URL)

    tracker.stop()

    doc.body.innerHTML = TOPIC_CONTENT
    await vi.advanceTimersByTimeAsync(30_000)

    expect(results).toEqual([])
  })

  it('keeps stop() idempotent', () => {
    const { tracker } = createHarness()

    expect(() => {
      tracker.stop()
      tracker.stop()
    }).not.toThrow()
  })
})

describe('linux.do topic visit tracker boundary regressions', () => {
  it('cannot dispatch a second request when visibility toggles again while a request is in flight', async () => {
    overrideVisibilityState('hidden')
    const fetchMock = stubHangingFetch()
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()
    expect(fetchMock).not.toHaveBeenCalled()

    overrideVisibilityState('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushAsync()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    overrideVisibilityState('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    overrideVisibilityState('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    await flushAsync()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(results).toEqual([{ status: 'pending' }])
  })

  it('does not let the readiness deadline abort a request dispatched near the deadline', async () => {
    vi.useFakeTimers()
    const resolversByCall: Array<(response: Response) => void> = []
    stubFetch((_url: unknown, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
      resolversByCall.push(resolve)
      init?.signal?.addEventListener('abort', () => {
        const error = new Error('The operation was aborted.')
        error.name = 'AbortError'
        reject(error)
      })
    }))
    const { results, tracker } = createHarness()
    const doc = createDocument(TOPIC_URL, '<p>Loading…</p>')
    const frame = createFrame(doc)

    tracker.onLoad(frame, TOPIC_URL)
    await vi.advanceTimersByTimeAsync(9000)
    expect(results).toEqual([])

    doc.body.innerHTML = TOPIC_CONTENT
    await vi.advanceTimersByTimeAsync(100)
    expect(results).toEqual([{ status: 'pending' }])

    await vi.advanceTimersByTimeAsync(3000)
    expect(results).toEqual([{ status: 'pending' }])

    resolversByCall[0]?.(jsonBodyResponse({ id: 123 }, { 'x-discourse-trackview': '1' }))
    await vi.advanceTimersByTimeAsync(100)

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'accepted', httpStatus: 200 },
    ])
  })

  it('keeps the request timeout armed until the response body finishes', async () => {
    vi.useFakeTimers()
    stubFetch((_url: unknown, init?: RequestInit) => Promise.resolve({
      ok: true,
      status: 200,
      headers: new Headers({ 'x-discourse-trackview': '1' }),
      json: () => new Promise<unknown>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('The operation was aborted.')
          error.name = 'AbortError'
          reject(error)
        })
      }),
    } as unknown as Response))
    const { results, tracker } = createHarness()
    const frame = createFrame(createEligibleDocument())

    tracker.onLoad(frame, TOPIC_URL)
    await vi.advanceTimersByTimeAsync(0)
    expect(results).toEqual([{ status: 'pending' }])

    await vi.advanceTimersByTimeAsync(8200)

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'failed', reason: 'timeout' },
    ])
  })

  it('does not send for the old topic after a same-document SPA route change', async () => {
    const fetchMock = stubAcceptingFetch()
    const { results, tracker } = createHarness()
    let docUrl = TOPIC_URL
    const doc = document.implementation.createHTMLDocument('topic')
    Object.defineProperty(doc, 'URL', { configurable: true, get: () => docUrl })
    doc.body.innerHTML = '<p>Loading…</p>'
    const frame = createFrame(doc)

    tracker.onLoad(frame, TOPIC_URL)
    await flushAsync()

    docUrl = 'https://linux.do/t/next-topic/456/1'
    doc.body.innerHTML = TOPIC_CONTENT
    await flushAsync()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(results).toEqual([{ status: 'skipped', reason: 'topic-changed' }])
  })

  it('cannot publish an accepted result to a replaced document before the next load', async () => {
    const resolversByCall: Array<(response: Response) => void> = []
    stubFetch((_url: unknown, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
      resolversByCall.push(resolve)
      init?.signal?.addEventListener('abort', () => {
        const error = new Error('The operation was aborted.')
        error.name = 'AbortError'
        reject(error)
      })
    }))
    const { results, tracker } = createHarness()
    const firstDoc = createEligibleDocument()
    const firstFrame = createFrame(firstDoc)

    tracker.onLoad(firstFrame, TOPIC_URL)
    await flushAsync()
    expect(results).toEqual([{ status: 'pending' }])

    const secondDoc = createDocument('https://linux.do/t/next-topic/456/1', TOPIC_CONTENT)
    Object.defineProperty(firstFrame, 'contentDocument', { configurable: true, get: () => secondDoc })

    resolversByCall[0]?.(jsonBodyResponse({ id: 123 }, { 'x-discourse-trackview': '1' }))
    await flushAsync()

    expect(results).toEqual([
      { status: 'pending' },
      { status: 'skipped', reason: 'frame-replaced' },
    ])
  })
})

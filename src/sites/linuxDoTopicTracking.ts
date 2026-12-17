import { normalizeLinuxDoTopicUrl } from './linuxDo'

const LINUX_DO_ORIGIN_URL = 'https://linux.do'
const CONTENT_READY_TIMEOUT_MS = 10_000
const FETCH_TIMEOUT_MS = 8_000
const CANONICAL_TOPIC_ID_PATTERN = /^\/t\/[^/]+\/(\d+)\/1$/
const TOPIC_TITLE_SELECTOR = '#topic-title'
const TOPIC_BODY_SELECTOR = '.topic-body .cooked'
const TRACKING_SIGNAL_HEADERS = ['x-discourse-trackview', 'x-discourse-browserpageview'] as const

export function hasLinuxDoTopicContent(doc: Document | null | undefined): boolean {
  return Boolean(doc?.querySelector(TOPIC_TITLE_SELECTOR) && doc?.querySelector(TOPIC_BODY_SELECTOR))
}

export type LinuxDoTopicTrackingStatus = 'idle' | 'pending' | 'accepted' | 'unconfirmed' | 'failed' | 'skipped'

export type LinuxDoTopicTrackingReason =
  | 'no-frame'
  | 'no-document'
  | 'ineligible-url'
  | 'topic-mismatch'
  | 'topic-changed'
  | 'content-not-ready'
  | 'hidden-tab'
  | 'frame-replaced'
  | 'duplicate-attempt'
  | 'http-error'
  | 'invalid-json'
  | 'network-error'
  | 'timeout'
  | 'no-tracking-signal'

export interface LinuxDoTopicTrackingResult {
  status: LinuxDoTopicTrackingStatus
  reason?: LinuxDoTopicTrackingReason
  httpStatus?: number
}

export interface LinuxDoTopicVisitTracker {
  onLoad: (frame: HTMLIFrameElement | null, expectedUrl: string) => void
  stop: () => void
}

interface ActiveAttempt {
  generation: number
  frame: HTMLIFrameElement
  doc: Document
  topicId: string
  deadlineTimer: ReturnType<typeof setTimeout> | null
  observer: MutationObserver | null
  onVisibilityChange: (() => void) | null
  abortController: AbortController | null
  fetchTimer: ReturnType<typeof setTimeout> | null
  waitingForVisibility: boolean
  requestDispatched: boolean
  finished: boolean
}

type Eligibility =
  | { doc: Document, topicId: string }
  | { skipReason: LinuxDoTopicTrackingReason }

/**
 * Best-effort native-equivalent browser-view fallback for one drawer topic document.
 *
 * Sends at most one explicit tracking GET for an actually rendered, eligible
 * document/topic pair, classifies the outcome, and cleans up every timer,
 * observer, listener, and request when the frame changes or the drawer closes.
 */
export function createLinuxDoTopicVisitTracker(
  onResult: (result: LinuxDoTopicTrackingResult) => void,
): LinuxDoTopicVisitTracker {
  let stopped = false
  let generation = 0
  let current: ActiveAttempt | null = null
  const acceptedTopicIds = new WeakMap<Document, Set<string>>()

  function publish(result: LinuxDoTopicTrackingResult, attemptGeneration: number): void {
    if (!stopped && attemptGeneration === generation)
      onResult(result)
  }

  function isStale(attempt: ActiveAttempt): boolean {
    return stopped || attempt.finished || attempt.generation !== generation
  }

  function detachWatchers(attempt: ActiveAttempt): void {
    if (attempt.deadlineTimer) {
      clearTimeout(attempt.deadlineTimer)
      attempt.deadlineTimer = null
    }
    attempt.observer?.disconnect()
    attempt.observer = null
    if (attempt.onVisibilityChange) {
      document.removeEventListener('visibilitychange', attempt.onVisibilityChange)
      attempt.onVisibilityChange = null
    }
    if (attempt.fetchTimer) {
      clearTimeout(attempt.fetchTimer)
      attempt.fetchTimer = null
    }
  }

  function detachReadinessWatchers(attempt: ActiveAttempt): void {
    if (attempt.deadlineTimer) {
      clearTimeout(attempt.deadlineTimer)
      attempt.deadlineTimer = null
    }
    attempt.observer?.disconnect()
    attempt.observer = null
    if (attempt.onVisibilityChange) {
      document.removeEventListener('visibilitychange', attempt.onVisibilityChange)
      attempt.onVisibilityChange = null
    }
    attempt.waitingForVisibility = false
  }

  function discardAttempt(attempt: ActiveAttempt | null, reason: LinuxDoTopicTrackingReason | null): void {
    if (!attempt || attempt.finished)
      return

    attempt.finished = true
    attempt.abortController?.abort()
    detachWatchers(attempt)
    if (current === attempt)
      current = null
    if (reason)
      publish({ status: 'skipped', reason }, attempt.generation)
  }

  function finishAttempt(attempt: ActiveAttempt, result: LinuxDoTopicTrackingResult): void {
    if (attempt.finished)
      return

    // Revalidate the observed identity before recording or publishing: a
    // swapped document, detached frame, or SPA route change must never
    // receive this attempt's outcome.
    if (!isAttemptCurrent(attempt)) {
      discardAttempt(attempt, 'frame-replaced')
      return
    }

    attempt.finished = true
    detachWatchers(attempt)
    if (current === attempt)
      current = null
    if (result.status === 'accepted')
      recordAccepted(attempt.doc, attempt.topicId)
    publish(result, attempt.generation)
  }

  function recordAccepted(doc: Document, topicId: string): void {
    let ids = acceptedTopicIds.get(doc)
    if (!ids) {
      ids = new Set()
      acceptedTopicIds.set(doc, ids)
    }
    ids.add(topicId)
  }

  function isHostDocumentHidden(): boolean {
    return document.visibilityState === 'hidden'
  }

  function isAttemptCurrent(attempt: ActiveAttempt): boolean {
    return !stopped
      && attempt.generation === generation
      && attempt.frame.isConnected
      && attempt.frame.contentDocument === attempt.doc
      && currentDocumentTopicId(attempt.doc) === attempt.topicId
  }

  function discardAttemptIfSuperseded(attempt: ActiveAttempt): boolean {
    if (!attempt.frame.isConnected || attempt.frame.contentDocument !== attempt.doc) {
      discardAttempt(attempt, 'frame-replaced')
      return true
    }

    if (currentDocumentTopicId(attempt.doc) !== attempt.topicId) {
      discardAttempt(attempt, 'topic-changed')
      return true
    }

    return false
  }

  function watchVisibility(attempt: ActiveAttempt): void {
    if (attempt.onVisibilityChange)
      return

    attempt.waitingForVisibility = true
    attempt.onVisibilityChange = () => {
      if (attempt.finished || attempt.requestDispatched)
        return
      if (!isHostDocumentHidden())
        evaluateAttempt(attempt)
    }
    document.addEventListener('visibilitychange', attempt.onVisibilityChange)
  }

  function sendAttemptRequest(attempt: ActiveAttempt): void {
    attempt.requestDispatched = true

    // The readiness phase ends here: its deadline, observer, and visibility
    // listener are detached, leaving only the request-phase 8s bound armed
    // until parsing and classification complete.
    detachReadinessWatchers(attempt)

    const controller = new AbortController()
    attempt.abortController = controller
    attempt.fetchTimer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

    publish({ status: 'pending' }, attempt.generation)
    void runTopicJsonRequest(attempt, controller)
  }

  function evaluateAttempt(attempt: ActiveAttempt): void {
    if (attempt.finished || attempt.requestDispatched)
      return

    if (discardAttemptIfSuperseded(attempt))
      return

    if (!hasLinuxDoTopicContent(attempt.doc))
      return

    if (isHostDocumentHidden()) {
      watchVisibility(attempt)
      return
    }

    sendAttemptRequest(attempt)
  }

  function startAttempt(frame: HTMLIFrameElement, doc: Document, topicId: string): void {
    generation += 1
    const attempt: ActiveAttempt = {
      generation,
      frame,
      doc,
      topicId,
      deadlineTimer: null,
      observer: null,
      onVisibilityChange: null,
      abortController: null,
      fetchTimer: null,
      waitingForVisibility: false,
      requestDispatched: false,
      finished: false,
    }
    current = attempt

    if (!hasLinuxDoTopicContent(doc)) {
      attempt.observer = new MutationObserver(() => evaluateAttempt(attempt))
      attempt.observer.observe(doc, { childList: true, subtree: true })
    }

    attempt.deadlineTimer = setTimeout(() => handleDeadline(attempt), CONTENT_READY_TIMEOUT_MS)

    evaluateAttempt(attempt)
  }

  function handleDeadline(attempt: ActiveAttempt): void {
    attempt.deadlineTimer = null

    if (isStale(attempt))
      return

    if (discardAttemptIfSuperseded(attempt))
      return

    discardAttempt(attempt, attempt.waitingForVisibility && isHostDocumentHidden()
      ? 'hidden-tab'
      : 'content-not-ready')
  }

  async function runTopicJsonRequest(attempt: ActiveAttempt, controller: AbortController): Promise<void> {
    let response: Response | null = null

    try {
      response = await fetch(buildTopicJsonUrl(attempt.topicId), {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          'Discourse-Present': 'true',
          'Discourse-Track-View': 'true',
          'Discourse-Track-View-Topic-Id': attempt.topicId,
        },
      })

      if (isStale(attempt))
        return

      const settledResponse = response

      if (!settledResponse.ok) {
        finishAttempt(attempt, { status: 'failed', reason: 'http-error', httpStatus: settledResponse.status })
        return
      }

      // The request-phase abort timer stays armed through body consumption:
      // a stalled body is a timeout, not an indefinitely pending attempt.
      const payload = await settledResponse.json()

      if (isStale(attempt))
        return

      if (!isMatchingTopicPayload(payload, attempt.topicId)) {
        finishAttempt(attempt, { status: 'failed', reason: 'invalid-json', httpStatus: settledResponse.status })
        return
      }

      const tracked = TRACKING_SIGNAL_HEADERS.some(name => settledResponse.headers.get(name) === '1')

      finishAttempt(attempt, tracked
        ? { status: 'accepted', httpStatus: settledResponse.status }
        : { status: 'unconfirmed', reason: 'no-tracking-signal', httpStatus: settledResponse.status })
    }
    catch {
      if (isStale(attempt))
        return

      if (controller.signal.aborted) {
        finishAttempt(attempt, { status: 'failed', reason: 'timeout' })
        return
      }

      if (response) {
        finishAttempt(attempt, { status: 'failed', reason: 'invalid-json', httpStatus: response.status })
        return
      }

      finishAttempt(attempt, { status: 'failed', reason: 'network-error' })
    }
  }

  function checkEligibility(frame: HTMLIFrameElement | null, expectedUrl: string): Eligibility {
    if (!frame || !frame.isConnected)
      return { skipReason: 'no-frame' }

    const doc = frame.contentDocument
    if (!doc)
      return { skipReason: 'no-document' }

    const expectedId = extractCanonicalTopicId(normalizeLinuxDoTopicUrl(expectedUrl, LINUX_DO_ORIGIN_URL))
    const documentId = extractCanonicalTopicId(normalizeLinuxDoTopicUrl(doc.URL, LINUX_DO_ORIGIN_URL))

    if (!expectedId || !documentId)
      return { skipReason: 'ineligible-url' }

    if (expectedId !== documentId)
      return { skipReason: 'topic-mismatch' }

    return { doc, topicId: expectedId }
  }

  function isDuplicate(doc: Document, topicId: string): boolean {
    if (current && !current.finished && current.doc === doc && current.topicId === topicId)
      return true
    return acceptedTopicIds.get(doc)?.has(topicId) ?? false
  }

  function onLoad(frame: HTMLIFrameElement | null, expectedUrl: string): void {
    if (stopped)
      return

    const eligibility = checkEligibility(frame, expectedUrl)

    if ('doc' in eligibility && isDuplicate(eligibility.doc, eligibility.topicId)) {
      publish({ status: 'skipped', reason: 'duplicate-attempt' }, generation)
      return
    }

    discardAttempt(current, 'frame-replaced')

    if ('skipReason' in eligibility) {
      publish({ status: 'skipped', reason: eligibility.skipReason }, generation)
      return
    }

    startAttempt(frame as HTMLIFrameElement, eligibility.doc, eligibility.topicId)
  }

  function stop(): void {
    if (stopped)
      return

    stopped = true
    generation += 1

    if (current) {
      const attempt = current
      current = null
      attempt.finished = true
      attempt.abortController?.abort()
      detachWatchers(attempt)
    }
  }

  return {
    onLoad,
    stop,
  }
}

function extractCanonicalTopicId(canonicalUrl: string | null): string | null {
  if (!canonicalUrl)
    return null

  const match = new URL(canonicalUrl).pathname.match(CANONICAL_TOPIC_ID_PATTERN)

  return match?.[1] ?? null
}

function buildTopicJsonUrl(topicId: string): string {
  return `${LINUX_DO_ORIGIN_URL}/t/${topicId}.json?track_visit=true`
}

function isMatchingTopicPayload(payload: unknown, topicId: string): boolean {
  if (typeof payload !== 'object' || payload === null)
    return false

  return String((payload as { id?: unknown }).id) === topicId
}

function currentDocumentTopicId(doc: Document): string | null {
  return extractCanonicalTopicId(normalizeLinuxDoTopicUrl(doc.URL, LINUX_DO_ORIGIN_URL))
}

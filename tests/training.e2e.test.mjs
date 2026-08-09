import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { createServer } from 'vite'

const browserCandidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
]

function findBrowser() {
  return browserCandidates.find((candidate) => existsSync(candidate)) ?? null
}

function waitForDebuggerUrl(browserProcess) {
  return new Promise((resolveUrl, reject) => {
    let output = ''
    let settled = false
    const timeout = setTimeout(() => {
      if (settled) return
      settled = true
      reject(new Error(`Browser did not expose a debugger URL: ${output}`))
    }, 15_000)

    browserProcess.stderr.setEncoding('utf8')
    browserProcess.stderr.on('data', (chunk) => {
      output += chunk
      const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/)
      if (!match || settled) return
      settled = true
      clearTimeout(timeout)
      resolveUrl(match[1])
    })
    browserProcess.once('exit', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      reject(new Error(`Browser exited before connecting with code ${code}`))
    })
  })
}

class DevToolsClient {
  constructor(webSocket) {
    this.webSocket = webSocket
    this.nextId = 1
    this.pending = new Map()
    this.listeners = new Map()

    webSocket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.id) {
        const request = this.pending.get(message.id)
        if (!request) return
        this.pending.delete(message.id)
        clearTimeout(request.timeout)
        if (message.error) {
          request.reject(
            new Error(`${request.method} failed: ${message.error.message}`),
          )
        } else {
          request.resolve(message.result)
        }
        return
      }

      const key = `${message.sessionId ?? ''}:${message.method}`
      for (const listener of this.listeners.get(key) ?? []) {
        listener(message.params)
      }
    })
  }

  static async connect(url) {
    const webSocket = new WebSocket(url)
    await new Promise((resolveOpen, reject) => {
      webSocket.addEventListener('open', resolveOpen, { once: true })
      webSocket.addEventListener('error', reject, { once: true })
    })
    return new DevToolsClient(webSocket)
  }

  send(method, params = {}, sessionId) {
    const id = this.nextId
    this.nextId += 1
    return new Promise((resolveRequest, reject) => {
      const timeout = setTimeout(() => {
        if (!this.pending.has(id)) return
        this.pending.delete(id)
        reject(new Error(`Timed out waiting for CDP method ${method}`))
      }, 10_000)
      timeout.unref?.()
      this.pending.set(id, {
        resolve: resolveRequest,
        reject,
        method,
        timeout,
      })
      this.webSocket.send(
        JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }),
      )
    })
  }

  on(method, sessionId, listener) {
    const key = `${sessionId ?? ''}:${method}`
    const listeners = this.listeners.get(key) ?? new Set()
    listeners.add(listener)
    this.listeners.set(key, listeners)
    return () => listeners.delete(listener)
  }

  waitFor(method, sessionId, timeoutMs = 10_000) {
    return new Promise((resolveEvent, reject) => {
      let stopListening = () => {}
      const timeout = setTimeout(() => {
        stopListening()
        reject(new Error(`Timed out waiting for ${method}`))
      }, timeoutMs)
      stopListening = this.on(method, sessionId, (params) => {
        clearTimeout(timeout)
        stopListening()
        resolveEvent(params)
      })
    })
  }

  close() {
    this.webSocket.close()
  }
}

function waitForProcessExit(childProcess, timeoutMs) {
  if (childProcess.exitCode !== null || childProcess.signalCode !== null) {
    return Promise.resolve(true)
  }

  return new Promise((resolveExit) => {
    const handleExit = () => {
      clearTimeout(timeout)
      resolveExit(true)
    }
    const timeout = setTimeout(() => {
      childProcess.removeListener('exit', handleExit)
      resolveExit(false)
    }, timeoutMs)
    childProcess.once('exit', handleExit)
  })
}

async function evaluate(client, sessionId, expression) {
  const response = await client.send(
    'Runtime.evaluate',
    { expression, awaitPromise: true, returnByValue: true },
    sessionId,
  )
  if (response.exceptionDetails) {
    throw new Error(
      response.exceptionDetails.exception?.description ??
        response.exceptionDetails.text,
    )
  }
  return response.result.value
}

async function waitForExpression(client, sessionId, expression) {
  const deadline = Date.now() + 10_000
  let lastError = null
  while (Date.now() < deadline) {
    try {
      if (await evaluate(client, sessionId, expression)) return
    } catch (error) {
      lastError = error
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 50))
  }

  let pageState = 'Page state unavailable'
  try {
    pageState = await evaluate(
      client,
      sessionId,
      `JSON.stringify({ path: location.pathname, body: document.body.textContent })`,
    )
  } catch (error) {
    lastError = error
  }
  throw new Error(
    `Timed out waiting for: ${expression}\n${pageState}${
      lastError ? `\nLast evaluation error: ${lastError.message}` : ''
    }`,
  )
}

function buttonExpression(labels) {
  return `(() => {
    const labels = ${JSON.stringify(labels)};
    const button = [...document.querySelectorAll('button')]
      .find((element) => labels.some((label) => element.textContent.includes(label)));
    if (!button) throw new Error('Missing button: ' + labels.join(' or '));
    const matchedLabel = labels.find((label) => button.textContent.includes(label));
    button.click();
    return matchedLabel;
  })()`
}

function clickRadioExpression(value) {
  return `(() => {
    const input = document.querySelector(
      'input[type="radio"][value="${value}"]'
    );
    if (!input) throw new Error('Missing radio value: ${value}');
    input.click();
    return input.checked;
  })()`
}

function setValueExpression(selector, value) {
  return `(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) throw new Error('Missing field: ${selector}');
    const prototype = element instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(
      element,
      ${JSON.stringify(value)},
    );
    element.dispatchEvent(new Event(
      element instanceof HTMLSelectElement ? 'change' : 'input',
      { bubbles: true },
    ));
    return true;
  })()`
}

function uncheckLogNowExpression() {
  return `(() => {
    const checkbox = document.querySelector(
      '.activity-form__continue input[type="checkbox"]'
    );
    if (!checkbox) throw new Error('Missing Log it now checkbox');
    if (checkbox.checked) checkbox.click();
    return checkbox.checked;
  })()`
}

async function assertNoHorizontalOverflow(client, sessionId, screen) {
  const dimensions = await evaluate(
    client,
    sessionId,
    `({
      innerWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
    })`,
  )
  assert.equal(dimensions.innerWidth, 390)
  assert.ok(
    dimensions.documentWidth <= dimensions.innerWidth &&
      dimensions.bodyWidth <= dimensions.innerWidth,
    `${screen} overflows horizontally: ${JSON.stringify(dimensions)}`,
  )
}

test('The Lab completes the daily training loop at mobile width', async (t) => {
  const browserPath = findBrowser()
  assert.ok(browserPath, 'Chrome, Edge, or Chromium is required for the UI test')

  const server = await createServer({
    configFile: resolve('vite.config.ts'),
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0 },
  })
  await server.listen()
  const address = server.httpServer?.address()
  assert.ok(address && typeof address !== 'string')
  const appUrl = `http://127.0.0.1:${address.port}/`
  const profileDirectory = await mkdtemp(join(tmpdir(), 'fighterium-training-e2e-'))
  const browserArguments = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-address=127.0.0.1',
    '--remote-debugging-port=0',
    '--window-size=390,844',
    `--user-data-dir=${profileDirectory}`,
    'about:blank',
  ]
  if (process.platform !== 'win32' && process.getuid?.() === 0) {
    browserArguments.unshift('--no-sandbox')
  }
  const browserProcess = spawn(browserPath, browserArguments, {
    stdio: ['ignore', 'ignore', 'pipe'],
    windowsHide: true,
  })
  let client

  t.after(async () => {
    if (
      client &&
      browserProcess.exitCode === null &&
      browserProcess.signalCode === null
    ) {
      await Promise.race([
        client.send('Browser.close').catch(() => undefined),
        new Promise((resolveClose) => setTimeout(resolveClose, 2_000)),
      ])
    }
    let exited = await waitForProcessExit(browserProcess, 2_000)
    if (
      !exited &&
      browserProcess.exitCode === null &&
      browserProcess.signalCode === null
    ) {
      browserProcess.kill()
      exited = await waitForProcessExit(browserProcess, 5_000)
    }
    client?.close()
    await server.close()

    const resolvedTemp = resolve(tmpdir())
    const resolvedProfile = resolve(profileDirectory)
    const isChildOfTemp =
      resolvedProfile.startsWith(`${resolvedTemp}\\`) ||
      resolvedProfile.startsWith(`${resolvedTemp}/`)
    if (exited && isChildOfTemp) {
      await new Promise((resolveShutdown) => setTimeout(resolveShutdown, 750))
      await rm(resolvedProfile, { recursive: true, force: true })
    }
  })

  client = await DevToolsClient.connect(await waitForDebuggerUrl(browserProcess))
  const target = await client.send('Target.createTarget', { url: 'about:blank' })
  const attached = await client.send('Target.attachToTarget', {
    targetId: target.targetId,
    flatten: true,
  })
  const sessionId = attached.sessionId

  await client.send('Page.enable', {}, sessionId)
  await client.send('Runtime.enable', {}, sessionId)
  await client.send('Log.enable', {}, sessionId)
  await client.send(
    'Emulation.setDeviceMetricsOverride',
    {
      width: 390,
      height: 844,
      screenWidth: 390,
      screenHeight: 844,
      deviceScaleFactor: 1,
      mobile: true,
    },
    sessionId,
  )

  const browserErrors = []
  client.on('Runtime.exceptionThrown', sessionId, (params) => {
    browserErrors.push(
      params.exceptionDetails.exception?.description ??
        params.exceptionDetails.text ??
        'Uncaught browser exception',
    )
  })
  client.on('Runtime.consoleAPICalled', sessionId, (params) => {
    if (!['error', 'assert'].includes(params.type)) return
    browserErrors.push(
      params.args
        .map((argument) => argument.value ?? argument.description ?? '')
        .join(' '),
    )
  })
  client.on('Log.entryAdded', sessionId, ({ entry }) => {
    if (entry.level === 'error') browserErrors.push(entry.text)
  })

  const today = await evaluate(
    client,
    sessionId,
    `(() => {
      const now = new Date();
      const pad = (value) => String(value).padStart(2, '0');
      const toDateValues = (date) => ({
        date: date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()),
        displayDate: pad(date.getDate()) + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getFullYear() % 100),
      });
      const previousDay = new Date(now);
      previousDay.setDate(previousDay.getDate() - 1);
      const nextDay = new Date(now);
      nextDay.setDate(nextDay.getDate() + 1);
      const nextWeek = new Date(now);
      nextWeek.setDate(nextWeek.getDate() + 7);
      const weekStart = new Date(now);
      weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      return {
        ...toDateValues(now),
        previousDay: toDateValues(previousDay),
        activityDate: toDateValues(now.getDay() === 1 ? now : previousDay),
        nextDay: toDateValues(nextDay),
        nextWeek: toDateValues(nextWeek),
        weekStart: toDateValues(weekStart),
        weekEnd: toDateValues(weekEnd),
        weekday: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getDay()],
      };
    })()`,
  )
  const seededState = {
    version: 2,
    profile: {
      name: 'Nova',
      primaryMartialArt: 'Muay Thai',
      experienceLevel: 'Intermediate',
      stance: 'Orthodox',
      performanceFocus: 'Conditioning',
      complementaryActivities: ['Running', 'Mobility'],
    },
    dojoSessions: [
      {
        id: 'dojo-today',
        weekday: today.weekday,
        startTime: '00:01',
        durationMinutes: 60,
        martialArt: 'Muay Thai',
        sessionType: 'Open mat',
      },
    ],
    activeExperiment: {
      id: 'experiment-conditioning',
      focus: 'Conditioning',
      title: 'Extend your engine',
      explanation: 'Build repeatable conditioning without losing sharp technique.',
    },
    weeklyProtocol: {
      dose: 'Balanced',
      sessions: [
        {
          id: 'protocol-dojo-today',
          source: 'dojo',
          dojoSessionId: 'dojo-today',
          weekday: today.weekday,
          startTime: '00:01',
          durationMinutes: 60,
          sport: 'Muay Thai',
          sessionType: 'Open mat',
          rationale: 'Use composed sparring rounds to keep technique sharp under pressure.',
          demanding: true,
        },
      ],
      recoveryNote: null,
      confirmedAt: '2026-08-01T09:00:00.000Z',
    },
    athleteActivities: [],
    trainingLogs: [],
    weeklyAdjustments: [],
  }
  const seedSource = `(() => {
    if (localStorage.getItem('fighterium.trainingE2eSeeded') !== '1') {
      localStorage.setItem(
        'fighterium.state',
        ${JSON.stringify(JSON.stringify(seededState))}
      );
      localStorage.setItem('fighterium.trainingE2eSeeded', '1');
    }
  })()`
  await client.send(
    'Page.addScriptToEvaluateOnNewDocument',
    { source: seedSource },
    sessionId,
  )

  const labLoaded = client.waitFor('Page.loadEventFired', sessionId)
  await client.send('Page.navigate', { url: `${appUrl}lab` }, sessionId)
  await labLoaded
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/lab' && [...document.querySelectorAll('button')]
      .some((button) => ['Start session', 'Log training', 'View session']
        .some((label) => button.textContent.includes(label)))`,
  )
  await assertNoHorizontalOverflow(client, sessionId, 'The Lab')
  assert.equal(
    await evaluate(
      client,
      sessionId,
      `document.querySelector('.dashboard__date')?.textContent.trim()`,
    ),
    today.displayDate,
  )
  const todayCard = await evaluate(
    client,
    sessionId,
    `(() => {
      const card = document.querySelector('.daily-training-card');
      const text = card?.textContent ?? '';
      return {
        hasTodayHeading: text.includes("Today's training"),
        hasSport: text.includes('Muay Thai'),
        hasOrigin: text.includes('Dojo Session'),
        hasDate: text.includes(${JSON.stringify(today.displayDate)}),
        exposesInternalDate: text.includes(${JSON.stringify(today.date)}),
        hasDuration: text.includes('60 min'),
        hasPurpose: text.includes('composed sparring rounds'),
      };
    })()`,
  )
  assert.deepEqual(todayCard, {
    hasTodayHeading: true,
    hasSport: true,
    hasOrigin: true,
    hasDate: true,
    exposesInternalDate: false,
    hasDuration: true,
    hasPurpose: true,
  })

  const sessionDetailLoaded = client.waitFor('Page.loadEventFired', sessionId)
  await client.send(
    'Page.navigate',
    {
      url: `${appUrl}session?session=protocol-dojo-today&date=${today.date}`,
    },
    sessionId,
  )
  await sessionDetailLoaded
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/session' && document.body.textContent.includes('Expected duration')`,
  )
  const detailDate = await evaluate(
    client,
    sessionId,
    `(() => {
      const term = [...document.querySelectorAll('dt')]
        .find((item) => item.textContent.trim() === 'Date');
      return {
        display: term?.nextElementSibling?.textContent.trim(),
        exposesInternalDate: document.body.textContent.includes(${JSON.stringify(today.date)}),
      };
    })()`,
  )
  assert.deepEqual(detailDate, {
    display: today.displayDate,
    exposesInternalDate: false,
  })
  await evaluate(client, sessionId, buttonExpression(['Back']))
  await waitForExpression(client, sessionId, `location.pathname === '/lab'`)

  const labAction = await evaluate(
    client,
    sessionId,
    buttonExpression(['Start session', 'Log training', 'View session']),
  )
  assert.equal(labAction, 'Log training')
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/quick-log' && document.body.textContent.includes('Quick Log')`,
  )
  const quickLogState = await evaluate(
    client,
    sessionId,
    `(() => {
      const text = document.body.textContent;
      const duration = document.querySelector('input[type="number"]');
      const sessionTypeLabel = [...document.querySelectorAll('label')]
        .find((label) => label.textContent.trim() === 'Session type');
      const sessionType = sessionTypeLabel
        ? document.getElementById(sessionTypeLabel.htmlFor)
        : null;
      return {
        hasDuration: text.includes('Duration (minutes)'),
        hasRpe: text.includes('RPE'),
        hasAfterSession: text.includes('After session'),
        hasMartialFields:
          text.includes('Session type') && !text.includes('Sparring intensity'),
        duration: duration?.value,
        sessionType: sessionType?.value,
      };
    })()`,
  )
  assert.deepEqual(quickLogState, {
    hasDuration: true,
    hasRpe: true,
    hasAfterSession: true,
    hasMartialFields: true,
    duration: '60',
    sessionType: 'Open mat',
  })
  await assertNoHorizontalOverflow(client, sessionId, 'Quick Log')

  assert.equal(await evaluate(client, sessionId, clickRadioExpression('6')), true)
  assert.equal(
    await evaluate(client, sessionId, clickRadioExpression('Good')),
    true,
  )
  await evaluate(client, sessionId, buttonExpression(['Save training']))
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/week-updated' &&
      document.body.textContent.includes('Training recorded') &&
      document.body.textContent.includes('What was recorded')`,
  )
  await assertNoHorizontalOverflow(client, sessionId, 'Week updated')

  await evaluate(client, sessionId, `history.back()`)
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/quick-log' &&
      document.body.textContent.includes('Session complete') &&
      !document.body.textContent.includes('Save training')`,
  )
  await evaluate(client, sessionId, buttonExpression(['Back']))
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/lab' && document.body.textContent.includes('Session complete')`,
  )

  const persisted = await evaluate(
    client,
    sessionId,
    `(() => {
      const state = JSON.parse(localStorage.getItem('fighterium.state'));
      return {
        version: state.version,
        logCount: state.trainingLogs.length,
        sessionId: state.trainingLogs[0]?.sessionId,
        date: state.trainingLogs[0]?.date,
        duration: state.trainingLogs[0]?.actualDurationMinutes,
        rpe: state.trainingLogs[0]?.rpe,
        afterSession: state.trainingLogs[0]?.afterSession,
        category: state.trainingLogs[0]?.details?.category,
        sessionType: state.trainingLogs[0]?.details?.sessionType,
      };
    })()`,
  )
  assert.deepEqual(persisted, {
    version: 2,
    logCount: 1,
    sessionId: 'protocol-dojo-today',
    date: today.date,
    duration: 60,
    rpe: 6,
    afterSession: 'Good',
    category: 'Martial arts',
    sessionType: 'Open mat',
  })
  await assertNoHorizontalOverflow(client, sessionId, 'Completed Lab')

  const reloaded = client.waitFor('Page.loadEventFired', sessionId)
  await client.send('Page.reload', {}, sessionId)
  await reloaded
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/lab' && document.body.textContent.includes('Session complete')`,
  )
  assert.equal(
    await evaluate(
      client,
      sessionId,
      `JSON.parse(localStorage.getItem('fighterium.state')).trainingLogs.length`,
    ),
    1,
  )
  await assertNoHorizontalOverflow(client, sessionId, 'Reloaded Lab')

  const protectedExperimentLoaded = client.waitFor(
    'Page.loadEventFired',
    sessionId,
  )
  await client.send(
    'Page.navigate',
    { url: `${appUrl}experiment` },
    sessionId,
  )
  await protectedExperimentLoaded
  await waitForExpression(
    client,
    sessionId,
    `document.body.textContent.includes('The Lab is ready') &&
      !document.body.textContent.includes('Start this experiment')`,
  )

  const futureQuickLogLoaded = client.waitFor(
    'Page.loadEventFired',
    sessionId,
  )
  await client.send(
    'Page.navigate',
    {
      url: `${appUrl}quick-log?session=protocol-dojo-today&date=${today.nextWeek.date}&from=lab`,
    },
    sessionId,
  )
  await futureQuickLogLoaded
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/quick-log' &&
      document.body.textContent.includes('Planned for') &&
      !document.body.textContent.includes('Save training')`,
  )

  const martialActivityLoaded = client.waitFor(
    'Page.loadEventFired',
    sessionId,
  )
  await client.send(
    'Page.navigate',
    { url: `${appUrl}add-activity?from=lab` },
    sessionId,
  )
  await martialActivityLoaded
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/add-activity' &&
      document.querySelector('[id$="-sport"]') instanceof HTMLSelectElement`,
  )

  const martialArtField = await evaluate(
    client,
    sessionId,
    `(() => {
      const field = document.querySelector('[id$="-sport"]');
      const label = field ? document.querySelector('label[for="' + field.id + '"]') : null;
      return {
        tagName: field?.tagName,
        label: label?.textContent.trim(),
        value: field?.value,
        options: [...(field?.options ?? [])].map((option) => option.value),
        hasGenericSportLabel: [...document.querySelectorAll('label')]
          .some((item) => item.textContent.trim() === 'Sport or activity'),
      };
    })()`,
  )
  assert.deepEqual(martialArtField, {
    tagName: 'SELECT',
    label: 'Martial art',
    value: 'Muay Thai',
    options: [
      'Brazilian Jiu-Jitsu',
      'Boxing',
      'Muay Thai',
      'MMA',
      'Wrestling',
      'Judo',
      'Karate',
      'Taekwondo',
    ],
    hasGenericSportLabel: false,
  })
  const activityDateField = await evaluate(
    client,
    sessionId,
    `(() => {
      const field = document.querySelector('[id$="-date"]');
      const picker = field?.closest('.activity-date-picker');
      const display = picker?.querySelector('.activity-date-picker__display');
      const pickerBounds = picker?.getBoundingClientRect();
      const fieldBounds = field?.getBoundingClientRect();
      const displayBounds = display?.getBoundingClientRect();
      const displayStyle = display ? getComputedStyle(display) : null;
      return {
        type: field?.type,
        value: field?.value,
        min: field?.min,
        max: field?.max,
        display: display?.textContent.trim(),
        displayExposesInternalDate:
          display?.textContent.includes(${JSON.stringify(today.date)}) ?? false,
        displayIsVisible: Boolean(
          displayBounds?.width &&
          displayBounds?.height &&
          displayStyle?.visibility !== 'hidden' &&
          displayStyle?.opacity !== '0'
        ),
        nativeInputFillsPicker: Boolean(
          pickerBounds &&
          fieldBounds &&
          Math.abs(fieldBounds.left - pickerBounds.left) <= 1 &&
          Math.abs(fieldBounds.top - pickerBounds.top) <= 1 &&
          Math.abs(fieldBounds.width - pickerBounds.width) <= 2 &&
          Math.abs(fieldBounds.height - pickerBounds.height) <= 2
        ),
      };
    })()`,
  )
  assert.deepEqual(activityDateField, {
    type: 'date',
    value: today.date,
    min: today.weekStart.date,
    max: today.weekEnd.date,
    display: today.displayDate,
    displayExposesInternalDate: false,
    displayIsVisible: true,
    nativeInputFillsPicker: true,
  })
  await evaluate(
    client,
    sessionId,
    setValueExpression('[id$="-date"]', today.activityDate.date),
  )
  await waitForExpression(
    client,
    sessionId,
    `(() => {
      const field = document.querySelector('[id$="-date"]');
      const display = field?.closest('.activity-date-picker')
        ?.querySelector('.activity-date-picker__display');
      return field?.value === ${JSON.stringify(today.activityDate.date)} &&
        display?.textContent.trim() === ${JSON.stringify(today.activityDate.displayDate)};
    })()`,
  )
  await evaluate(
    client,
    sessionId,
    setValueExpression('[id$="-martial-type"]', 'Pads'),
  )
  assert.equal(
    await evaluate(client, sessionId, uncheckLogNowExpression()),
    false,
  )
  await evaluate(client, sessionId, buttonExpression(['Add activity']))
  await waitForExpression(client, sessionId, `location.pathname === '/lab'`)

  const savedMartialArt = await evaluate(
    client,
    sessionId,
    `(() => {
      const state = JSON.parse(localStorage.getItem('fighterium.state'));
      const activity = state.athleteActivities.find(
        (item) => item.category === 'Martial arts'
      );
      return {
        category: activity?.category,
        sport: activity?.sport,
        date: activity?.date,
        detailCategory: activity?.details?.category,
        sessionType: activity?.details?.sessionType,
      };
    })()`,
  )
  assert.deepEqual(savedMartialArt, {
    category: 'Martial arts',
    sport: 'Muay Thai',
    date: today.activityDate.date,
    detailCategory: 'Martial arts',
    sessionType: 'Pads',
  })

  const footballActivityLoaded = client.waitFor(
    'Page.loadEventFired',
    sessionId,
  )
  await client.send(
    'Page.navigate',
    { url: `${appUrl}add-activity?from=lab` },
    sessionId,
  )
  await footballActivityLoaded
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/add-activity' &&
      Boolean(document.querySelector('[id$="-category"]'))`,
  )
  await evaluate(
    client,
    sessionId,
    setValueExpression('[id$="-category"]', 'Football'),
  )
  await waitForExpression(
    client,
    sessionId,
    `document.querySelector('[id$="-football-type"]') &&
      !document.querySelector('[id$="-sport"]')`,
  )
  const footballFields = await evaluate(
    client,
    sessionId,
    `(() => ({
      hasGenericSportField: Boolean(document.querySelector('[id$="-sport"]')),
      hasGenericSportLabel: [...document.querySelectorAll('label')]
        .some((item) => item.textContent.trim() === 'Sport or activity'),
      typeLabel: (() => {
        const field = document.querySelector('[id$="-football-type"]');
        return field
          ? document.querySelector('label[for="' + field.id + '"]')?.textContent.trim()
          : undefined;
      })(),
    }))()`,
  )
  assert.deepEqual(footballFields, {
    hasGenericSportField: false,
    hasGenericSportLabel: false,
    typeLabel: 'Session type',
  })
  await evaluate(
    client,
    sessionId,
    setValueExpression('[id$="-football-type"]', 'Match'),
  )
  assert.equal(
    await evaluate(client, sessionId, uncheckLogNowExpression()),
    false,
  )
  await evaluate(client, sessionId, buttonExpression(['Add activity']))
  await waitForExpression(client, sessionId, `location.pathname === '/lab'`)

  const savedFootball = await evaluate(
    client,
    sessionId,
    `(() => {
      const state = JSON.parse(localStorage.getItem('fighterium.state'));
      const activity = state.athleteActivities.find(
        (item) => item.category === 'Football'
      );
      return {
        category: activity?.category,
        sport: activity?.sport,
        detailCategory: activity?.details?.category,
        sessionType: activity?.details?.sessionType,
      };
    })()`,
  )
  assert.deepEqual(savedFootball, {
    category: 'Football',
    sport: 'Football',
    detailCategory: 'Football',
    sessionType: 'Match',
  })
  await assertNoHorizontalOverflow(client, sessionId, 'Added activities')

  const planLoaded = client.waitFor('Page.loadEventFired', sessionId)
  await client.send('Page.navigate', { url: `${appUrl}plan` }, sessionId)
  await planLoaded
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/plan' && document.body.textContent.includes('Weekly Protocol')`,
  )
  assert.equal(
    await evaluate(
      client,
      sessionId,
      `[...document.querySelectorAll('.card-actions button')].every(
        (button) => button.getBoundingClientRect().height >= 44
      )`,
    ),
    true,
    'Weekly card actions should retain mobile-sized touch targets',
  )
  await evaluate(client, sessionId, buttonExpression(['View session']))
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/session' && document.body.textContent.includes('Session complete')`,
  )
  await evaluate(client, sessionId, buttonExpression(['Back']))
  await waitForExpression(client, sessionId, `location.pathname === '/plan'`)

  await new Promise((resolveWait) => setTimeout(resolveWait, 100))
  assert.deepEqual(browserErrors, [], `Browser errors: ${browserErrors.join('\n')}`)
})

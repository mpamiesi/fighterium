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
    const timeout = setTimeout(
      () => reject(new Error(`Browser did not expose a debugger URL: ${output}`)),
      15_000,
    )

    browserProcess.stderr.setEncoding('utf8')
    browserProcess.stderr.on('data', (chunk) => {
      output += chunk
      const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/)
      if (match) {
        clearTimeout(timeout)
        resolveUrl(match[1])
      }
    })
    browserProcess.once('exit', (code) => {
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
        if (message.error) {
          request.reject(new Error(message.error.message))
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
      this.pending.set(id, { resolve: resolveRequest, reject })
      this.webSocket.send(
        JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }),
      )
    })
  }

  waitFor(method, sessionId, timeoutMs = 10_000) {
    const key = `${sessionId ?? ''}:${method}`
    return new Promise((resolveEvent, reject) => {
      const listeners = this.listeners.get(key) ?? new Set()
      const timeout = setTimeout(() => {
        listeners.delete(handleEvent)
        reject(new Error(`Timed out waiting for ${method}`))
      }, timeoutMs)
      const handleEvent = (params) => {
        clearTimeout(timeout)
        listeners.delete(handleEvent)
        resolveEvent(params)
      }
      listeners.add(handleEvent)
      this.listeners.set(key, listeners)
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
  while (Date.now() < deadline) {
    if (await evaluate(client, sessionId, expression)) return
    await new Promise((resolveWait) => setTimeout(resolveWait, 50))
  }
  const pageState = await evaluate(
    client,
    sessionId,
    `JSON.stringify({ path: location.pathname, body: document.body.textContent })`,
  )
  throw new Error(`Timed out waiting for: ${expression}\n${pageState}`)
}

function buttonExpression(label) {
  return `(() => {
    const button = [...document.querySelectorAll('button')]
      .find((element) => element.textContent.includes(${JSON.stringify(label)}));
    if (!button) throw new Error('Missing button: ${label}');
    button.click();
    return true;
  })()`
}

function protocolCardButtonExpression(source, label) {
  return `(() => {
    const card = [...document.querySelectorAll('.protocol-card')]
      .find((element) => element.querySelector('.session-source')
        ?.textContent.trim() === ${JSON.stringify(source)});
    const button = [...(card?.querySelectorAll('button') ?? [])]
      .find((element) => element.textContent.trim() === ${JSON.stringify(label)});
    if (!button) {
      throw new Error('Missing ${label} action for ${source}');
    }
    button.click();
    return true;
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

test('visible CTAs complete activation and refresh restores The Lab', async (t) => {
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
  const profileDirectory = await mkdtemp(join(tmpdir(), 'fighterium-e2e-'))
  const browserArguments = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-address=127.0.0.1',
    '--remote-debugging-port=0',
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
    if (
      exited &&
      (resolvedProfile.startsWith(`${resolvedTemp}\\`) ||
        resolvedProfile.startsWith(`${resolvedTemp}/`))
    ) {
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
  const pageLoaded = client.waitFor('Page.loadEventFired', sessionId)
  await client.send('Page.navigate', { url: appUrl }, sessionId)
  await pageLoaded

  await waitForExpression(
    client,
    sessionId,
    `document.body.textContent.includes('Initialize my fighter')`,
  )
  await evaluate(client, sessionId, buttonExpression('Initialize my fighter'))
  await waitForExpression(client, sessionId, `Boolean(document.querySelector('#fighter-name'))`)
  await evaluate(
    client,
    sessionId,
    `document.querySelector('#fighter-name').focus()`,
  )
  await client.send('Input.insertText', { text: 'Nova' }, sessionId)
  await evaluate(client, sessionId, buttonExpression('Create my fighter'))
  await waitForExpression(client, sessionId, `location.pathname === '/ready' && document.body.textContent.includes('Nova')`)
  await evaluate(client, sessionId, buttonExpression('Set my Dojo Sessions'))
  await evaluate(client, sessionId, buttonExpression('Add Dojo Session'))
  await waitForExpression(client, sessionId, `Boolean(document.querySelector('#dojo-weekday'))`)
  await evaluate(client, sessionId, setValueExpression('#dojo-weekday', 'Friday'))
  await evaluate(client, sessionId, buttonExpression('Add session'))
  await waitForExpression(client, sessionId, `document.body.textContent.includes('Fri')`)
  await evaluate(client, sessionId, buttonExpression('Build my first week'))
  await waitForExpression(client, sessionId, `document.body.textContent.includes('Start this experiment')`)
  await evaluate(client, sessionId, buttonExpression('Start this experiment'))
  await waitForExpression(client, sessionId, `document.body.textContent.includes('Confirm my week')`)

  await evaluate(
    client,
    sessionId,
    `(() => {
      const state = JSON.parse(localStorage.getItem('fighterium.state'));
      const now = new Date();
      const today = new Intl.DateTimeFormat('en-US', { weekday: 'long' })
        .format(now);
      const localDate = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
      ].join('-');
      state.weeklyProtocol.sessions = state.weeklyProtocol.sessions.map(
        (session) => ({ ...session, weekday: today }),
      );
      state.athleteActivities = [
        ...(state.athleteActivities ?? []),
        {
          id: 'activity-e2e-football',
          category: 'Football',
          sport: 'Football',
          date: localDate,
          startTime: '17:00',
          expectedDurationMinutes: 60,
          intensity: 'Moderate',
          details: {
            category: 'Football',
            sessionType: 'Training',
            physicalEmphasis: 'Balanced',
          },
          expectedLoad: 300,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
      ];
      localStorage.setItem('fighterium.state', JSON.stringify(state));
      return true;
    })()`,
  )
  const setupWeekReloaded = client.waitFor('Page.loadEventFired', sessionId)
  await client.send('Page.reload', {}, sessionId)
  await setupWeekReloaded
  await waitForExpression(
    client,
    sessionId,
    `document.body.textContent.includes('Confirm my week')`,
  )

  const protocolCards = await evaluate(
    client,
    sessionId,
    `[
      ...document.querySelectorAll('.protocol-card'),
    ].map((card) => ({
      source: card.querySelector('.session-source')?.textContent.trim(),
      actions: [...card.querySelectorAll('button')].map((button) =>
        button.textContent.trim()
      ),
    }))`,
  )
  assert.ok(
    protocolCards.some((card) => card.source === 'Dojo Session'),
    'The setup week should render its Dojo Session',
  )
  assert.ok(
    protocolCards.some(
      (card) => card.source === 'Fighterium recommendation',
    ),
    'The setup week should render a Fighterium recommendation',
  )
  assert.ok(
    protocolCards.some((card) => card.source === 'Athlete-added'),
    'The setup week should render an athlete-added activity',
  )
  assert.equal(
    protocolCards.every((card) => card.actions.includes('Edit')),
    true,
    `Every setup-week card should be editable: ${JSON.stringify(protocolCards)}`,
  )

  await evaluate(
    client,
    sessionId,
    protocolCardButtonExpression('Fighterium recommendation', 'Edit'),
  )
  await waitForExpression(
    client,
    sessionId,
    `Boolean(
      document.querySelector('#protocol-sport') &&
      document.querySelector('#protocol-session-type')
    )`,
  )
  assert.deepEqual(
    await evaluate(
      client,
      sessionId,
      `(() => {
        const sport = document.querySelector('#protocol-sport');
        const sessionType = document.querySelector('#protocol-session-type');
        return {
          sportEditable: Boolean(sport && !sport.disabled && !sport.readOnly),
          sessionTypeEditable: Boolean(
            sessionType && !sessionType.disabled && !sessionType.readOnly
          ),
        };
      })()`,
    ),
    { sportEditable: true, sessionTypeEditable: true },
  )
  const editedSessionType = 'Custom recovery reset'
  await evaluate(
    client,
    sessionId,
    setValueExpression('#protocol-session-type', editedSessionType),
  )
  await evaluate(client, sessionId, buttonExpression('Save changes'))
  await waitForExpression(
    client,
    sessionId,
    `[
      ...document.querySelectorAll('.protocol-card'),
    ].some((card) =>
      card.querySelector('.session-source')?.textContent.trim()
        === 'Fighterium recommendation' &&
      card.textContent.includes(${JSON.stringify(editedSessionType)})
    )`,
  )

  await evaluate(
    client,
    sessionId,
    protocolCardButtonExpression('Dojo Session', 'Edit'),
  )
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/dojo-sessions' &&
      document.body.textContent.includes('Edit Dojo Session') &&
      Boolean(document.querySelector('#dojo-start-time'))`,
  )
  const editedDojoStartTime = '21:15'
  await evaluate(
    client,
    sessionId,
    setValueExpression('#dojo-start-time', editedDojoStartTime),
  )
  await evaluate(client, sessionId, buttonExpression('Save changes'))
  await waitForExpression(
    client,
    sessionId,
    `[
      ...document.querySelectorAll('button'),
    ].some((button) =>
      button.textContent.includes('Return to Weekly Protocol') &&
      !button.disabled
    )`,
  )
  await evaluate(
    client,
    sessionId,
    buttonExpression('Return to Weekly Protocol'),
  )
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/week' &&
      [...document.querySelectorAll('.protocol-card')].some((card) =>
        card.querySelector('.session-source')?.textContent.trim()
          === 'Fighterium recommendation' &&
        card.textContent.includes(${JSON.stringify(editedSessionType)})
      )`,
  )

  await evaluate(
    client,
    sessionId,
    protocolCardButtonExpression('Athlete-added', 'Edit'),
  )
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/add-activity' &&
      Boolean(document.querySelector('.activity-form__continue input[type=checkbox]'))`,
  )
  assert.equal(
    await evaluate(
      client,
      sessionId,
      `document.querySelector(
        '.activity-form__continue input[type=checkbox]'
      ).checked`,
    ),
    false,
    'Editing a past or today activity must not opt into Quick Log by default',
  )
  const editedActivityDuration = 80
  await evaluate(
    client,
    sessionId,
    setValueExpression('[id$="-duration"]', editedActivityDuration),
  )
  await evaluate(client, sessionId, buttonExpression('Save changes'))
  await waitForExpression(
    client,
    sessionId,
    `location.pathname === '/week' &&
      [...document.querySelectorAll('.protocol-card')].some((card) =>
        card.querySelector('.session-source')?.textContent.trim()
          === 'Athlete-added' &&
        card.textContent.includes(${JSON.stringify(`${editedActivityDuration} min`)})
      )`,
  )
  await evaluate(client, sessionId, buttonExpression('Confirm my week'))
  await waitForExpression(client, sessionId, `document.body.textContent.includes('The Lab is ready')`)

  assert.equal(
    await evaluate(client, sessionId, 'window.location.pathname'),
    '/lab',
  )
  assert.equal(
    await evaluate(
      client,
      sessionId,
      `Boolean(JSON.parse(localStorage.getItem('fighterium.state')).weeklyProtocol.confirmedAt)`,
    ),
    true,
  )

  const reloaded = client.waitFor('Page.loadEventFired', sessionId)
  await client.send('Page.reload', {}, sessionId)
  await reloaded
  await waitForExpression(client, sessionId, `document.body.textContent.includes('The Lab is ready')`)
})

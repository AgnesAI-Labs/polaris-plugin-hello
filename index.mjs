// AGH community plugin main — hello panel.
//
// Upstream polaris-plugin-hello is a Polaris panel plugin that does one visible thing:
// it reads a `greeting` config field, binds one disposable lifecycle effect and provides
// the service `hello-panel` whose only method is `message()`.
//
// This port keeps the same observable behaviour on AGH surfaces:
//   tools     hello_panel_message / hello_panel_status      agent-visible, read-only
//   services  hello.panel.message / hello.panel.status      the upstream `hello-panel`
//   skills    hello-panel                                   short usage note
//
// Upstream keeps its Config in a schemastery schema and a panel kind in its manifest, both
// of which are descriptions of the same small surface, not extra runtime behaviour. Nothing
// here touches the network or the filesystem beyond this package's own bundled SKILL.md.
import { readFileSync } from 'node:fs'

const Kind = Symbol.for('TypeBox.Kind')
const Optional = Symbol.for('TypeBox.Optional')

const PLUGIN_NAME = 'polaris-plugin-hello'
const SERVICE_NAMESPACE = 'hello.panel'
const DEFAULT_GREETING = 'Hello'
const MAX_GREETING_CHARACTERS = 64
const SERVICE_NAMES = [`${SERVICE_NAMESPACE}.message`, `${SERVICE_NAMESPACE}.status`]

const READ_ONLY_META = {
  isReadOnly: true,
  isDestructive: false,
  isConcurrencySafe: true,
  isOpenWorld: false,
  replay: 'safe',
  requiresApproval: 'never',
}

const EMPTY_OBJECT_SCHEMA = {
  [Kind]: 'Object',
  type: 'object',
  properties: {},
  additionalProperties: false,
  required: [],
}

// Service metadata and schemas must be plain JSON: no TypeBox Kind symbols.
const EMPTY_JSON_OBJECT_SCHEMA = { type: 'object', properties: {}, additionalProperties: false, required: [] }

const MESSAGE_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    message: { type: 'string' },
    greeting: { type: 'string' },
    source: { type: 'string', enum: ['config', 'config_clamped', 'default'] },
    notice: { type: ['string', 'null'] },
  },
  required: ['message', 'greeting', 'source', 'notice'],
  additionalProperties: false,
}

const STATUS_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    plugin: { type: 'string' },
    greeting: { type: 'string' },
    source: { type: 'string', enum: ['config', 'config_clamped', 'default'] },
    notice: { type: ['string', 'null'] },
    message: { type: 'string' },
    services: { type: 'array', items: { type: 'string' } },
    lifecycle: {
      type: 'object',
      properties: {
        applied: { type: 'boolean' },
        disposed: { type: 'boolean' },
      },
      required: ['applied', 'disposed'],
      additionalProperties: false,
    },
  },
  required: ['plugin', 'greeting', 'source', 'notice', 'message', 'services', 'lifecycle'],
  additionalProperties: false,
}

/**
 * Upstream validates `greeting` through a schemastery Config, so a value that is not a
 * string never reaches apply(). AGH passes whatever the profile config holds, so the same
 * rule is enforced here by falling back instead of throwing: an unusable greeting must not
 * turn into a failed plugin load.
 */
export function resolveGreeting(config) {
  const raw = config && typeof config === 'object' ? config.greeting : undefined
  if (raw === undefined || raw === null) {
    return { greeting: DEFAULT_GREETING, source: 'default', notice: null }
  }
  if (typeof raw !== 'string') {
    return {
      greeting: DEFAULT_GREETING,
      source: 'default',
      notice: `config greeting must be a string, received ${typeof raw}; using "${DEFAULT_GREETING}".`,
    }
  }
  const trimmed = raw.trim()
  if (trimmed === '') {
    return {
      greeting: DEFAULT_GREETING,
      source: 'default',
      notice: `config greeting was empty; using "${DEFAULT_GREETING}".`,
    }
  }
  const characters = [...trimmed]
  if (characters.length > MAX_GREETING_CHARACTERS) {
    const clamped = characters.slice(0, MAX_GREETING_CHARACTERS).join('')
    return {
      greeting: clamped,
      source: 'config_clamped',
      notice: `config greeting was ${characters.length} characters; clamped to ${MAX_GREETING_CHARACTERS}.`,
    }
  }
  return { greeting: trimmed, source: 'config', notice: null }
}

/** The exact message the upstream `hello-panel` service returned. */
export function greetingMessage(greeting) {
  return `${greeting} from Polaris!`
}

function text(value) {
  return { content: [{ type: 'text', text: value }] }
}

function failure(prefix, error) {
  const detail = error instanceof Error ? error.message : String(error)
  return { content: [{ type: 'text', text: `${prefix}: ${detail}` }], isError: true }
}

function registerIfPresent(surface, method, ...args) {
  if (!surface || typeof surface[method] !== 'function') return false
  surface[method](...args)
  return true
}

export function createHelloPanel(config) {
  const resolved = resolveGreeting(config)
  const lifecycle = { applied: false, disposed: false }

  const snapshot = () => ({
    plugin: PLUGIN_NAME,
    greeting: resolved.greeting,
    source: resolved.source,
    notice: resolved.notice,
    message: greetingMessage(resolved.greeting),
    services: [...SERVICE_NAMES],
    lifecycle: { applied: lifecycle.applied, disposed: lifecycle.disposed },
  })

  // The upstream service object had a single `message()` method. Both query services read
  // the same immutable snapshot, so they cannot drift apart between two calls.
  const helloPanel = {
    name: SERVICE_NAMESPACE,
    message: () => greetingMessage(resolved.greeting),
    status: snapshot,
  }

  return { resolved, lifecycle, snapshot, helloPanel }
}

export function createTools(panel) {
  return [
    {
      name: 'hello_panel_message',
      description:
        'Return the greeting message of the local hello panel plugin. The greeting comes from this plugin\'s config field greeting and defaults to "Hello"; no arguments are accepted. Read-only and fully local.',
      parameters: EMPTY_OBJECT_SCHEMA,
      meta: { ...READ_ONLY_META },
      async execute(args, context) {
        context?.signal?.throwIfAborted?.()
        try {
          return text(panel.helloPanel.message())
        } catch (error) {
          return failure('hello panel message failed', error)
        }
      },
    },
    {
      name: 'hello_panel_status',
      description:
        'Return the local hello panel plugin state as JSON: the resolved greeting, whether it came from config, config clamping or the default, any fallback notice, the greeting message, the two exposed query service names and the lifecycle binding flags. Read-only and fully local.',
      parameters: EMPTY_OBJECT_SCHEMA,
      meta: { ...READ_ONLY_META, isConcurrencySafe: true },
      async execute(args, context) {
        context?.signal?.throwIfAborted?.()
        try {
          return text(JSON.stringify(panel.snapshot()))
        } catch (error) {
          return failure('hello panel status failed', error)
        }
      },
    },
  ]
}

const SKILL_FALLBACK = [
  '# Hello panel',
  '',
  'Use `hello_panel_message` for the greeting and `hello_panel_status` for the resolved config state.',
  'Both tools are read-only and touch neither the network nor the filesystem.',
].join('\n')

export const main = {
  name: PLUGIN_NAME,
  inject: ['tools', 'services', 'skills'],

  apply(ctx, config = {}) {
    const panel = createHelloPanel(config)

    // Upstream bound its log line to a disposable effect. The AGH equivalent keeps the
    // binding observable for the status tool and returns the same kind of cleanup, so a
    // disable or unload flips `disposed` instead of leaving stale state behind.
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => {
        panel.lifecycle.applied = true
        panel.lifecycle.disposed = false
        return () => {
          panel.lifecycle.disposed = true
          panel.lifecycle.applied = false
        }
      }, 'hello panel lifecycle')
    } else {
      panel.lifecycle.applied = true
    }

    for (const tool of createTools(panel)) {
      registerIfPresent(ctx.tools, 'register', tool)
    }

    const services = [
      {
        name: `${SERVICE_NAMESPACE}.message`,
        kind: 'query',
        scope: 'profile',
        inputSchema: EMPTY_JSON_OBJECT_SCHEMA,
        outputSchema: MESSAGE_OUTPUT_SCHEMA,
        timeoutMs: 5_000,
        maxResultBytes: 65_536,
        async handler() {
          return {
            message: panel.helloPanel.message(),
            greeting: panel.resolved.greeting,
            source: panel.resolved.source,
            notice: panel.resolved.notice,
          }
        },
      },
      {
        name: `${SERVICE_NAMESPACE}.status`,
        kind: 'query',
        scope: 'profile',
        inputSchema: EMPTY_JSON_OBJECT_SCHEMA,
        outputSchema: STATUS_OUTPUT_SCHEMA,
        timeoutMs: 5_000,
        maxResultBytes: 65_536,
        async handler() {
          return panel.snapshot()
        },
      },
    ]
    for (const service of services) {
      registerIfPresent(ctx.services, 'register', service)
    }

    if (ctx.skills && typeof ctx.skills.register === 'function') {
      let body = SKILL_FALLBACK
      try {
        body = readFileSync(new URL('./SKILL.md', import.meta.url), 'utf8')
      } catch {
        body = SKILL_FALLBACK
      }
      ctx.skills.register({
        name: 'hello-panel',
        description:
          'Read the local hello panel greeting with the read-only hello_panel_message and hello_panel_status tools, and explain the greeting config field, its default and its fallback rules.',
        body,
      })
    }
  },
}

# polaris-plugin-hello

AGH community plugin port of the Polaris seed plugin `polaris-plugin-hello`. It exposes one
configurable greeting — nothing more — so it doubles as a read-only template for the AGH
plugin contracts.

## What it does

Upstream `polaris-plugin-hello` is a panel-kind plugin with three moves: a schemastery
`Config` holding `greeting`, one disposable lifecycle effect, and one provided service
`hello-panel` whose only method returns `"<greeting> from Polaris!"`. This port keeps that
observable surface and nothing else.

| upstream | here |
| --- | --- |
| `Config.greeting` (schemastery, default `Hello`) | plugin config field `greeting`, same default, same trimming rule, no schema DSL |
| `ctx.effect(...)` lifecycle log | `ctx.effect(...)` lifecycle binding whose flags are readable through `hello_panel_status` |
| service `hello-panel` with `message()` | query services `hello.panel.message` and `hello.panel.status` (AGH service names use lowercase dot segments, not hyphens) |
| panel in the plugin list | tools `hello_panel_message` and `hello_panel_status` |
| — | skill `hello-panel` with the resolution rules |

The greeting message text is unchanged: `<greeting> from Polaris!`.

## Surfaces

Tools (both read-only, no arguments, `isOpenWorld: false`):

- `hello_panel_message` — returns the greeting message.
- `hello_panel_status` — returns the resolved greeting, its source, any fallback notice, the
  message, the service names and the lifecycle flags as JSON.

Query services (`scope: "profile"`, `kind: "query"`, plain JSON schemas):

- `hello.panel.message` → `{ message, greeting, source, notice }`
- `hello.panel.status` → the full status object

Skill:

- `hello-panel` — when to call which tool, and how `greeting` is resolved.

## Configuration

```json
{ "greeting": "Hello" }
```

Resolution: omitted → `Hello`; a non-empty string of at most 64 characters → the trimmed
value; a longer string → the first 64 characters plus a notice; empty, whitespace-only or
non-string values → `Hello` plus a notice. An unusable value is downgraded and explained by
`hello_panel_status`; it never fails plugin load. The absence of a schemastery `Config` is
deliberate: the host owns config validation, and a strict schema would turn a bad value into
a load failure rather than a readable notice.

## Boundaries

No network access, no filesystem writes, no external service, no background work. The only
file read is the package's own bundled `SKILL.md`, with an inline fallback when it is
missing.

Upstream `package.json` declares `license: "MIT"`, while the LICENSE file shipped next to it
in the upstream repository is the Apache-2.0 text. This package follows the declared package
manifest and therefore publishes under MIT; the discrepancy is upstream's, and no license
text is bundled here to avoid shipping a contradictory notice. Verify the upstream license
before redistributing if that difference matters to you.

## Install

```sh
agh plugins pack ./polaris-plugin-hello hello.tgz
agh plugins add hello.tgz --yes
```

The plugin registers disabled config on install; nothing runs until it is enabled.

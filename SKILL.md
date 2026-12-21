---
name: hello-panel
description: Read the local hello panel greeting with the read-only hello_panel_message and hello_panel_status tools, and explain the greeting config field, its default and its fallback rules.
---

# Hello panel

This plugin exposes one configurable greeting. It is the port of the upstream seed plugin,
so the whole surface stays deliberately small: no network, no filesystem writes, no
external service.

## Read the greeting

- `hello_panel_message` returns the greeting message only, for example `Hello from Polaris!`.
  Call it when a single line of text is all that is needed.
- `hello_panel_status` returns JSON with the resolved greeting, its source, any fallback
  notice, the message, the two query service names and the lifecycle flags. Call it when the
  reason for the current greeting matters.

Both tools take no arguments and are safe to call in parallel. Prefer them over reading
plugin files: the config is resolved at load time and only the tools and services see the
resolved value.

## Change the greeting

Set the plugin's `greeting` config field, then reload or re-enable the plugin. The default
is `Hello`. Resolution rules, all reported by `hello_panel_status`:

| config value | result | `source` |
| --- | --- | --- |
| omitted or unset | `Hello` | `default` |
| non-empty string of at most 64 characters | the trimmed string | `config` |
| string longer than 64 characters | first 64 characters plus a notice | `config_clamped` |
| empty or whitespace-only string | `Hello` plus a notice | `default` |
| any non-string value | `Hello` plus a notice | `default` |

An unusable value never breaks plugin load; it is downgraded and explained instead.

## Consume it from another plugin

Two read-only query services carry the same values for other plugins and pages:

- `hello.panel.message` returns `{ message, greeting, source, notice }`.
- `hello.panel.status` returns the full status object.

The upstream service name `hello-panel` becomes the `hello.panel.*` namespace because AGH
service names use lowercase dot segments. The message text itself is unchanged.

## Limits

The greeting is a short label, not a template engine: no placeholders, variables or
markdown are interpolated, and the message always ends with ` from Polaris!`. Do not
retry the tools to obtain a different message; change the config instead.

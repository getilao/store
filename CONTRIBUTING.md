# Adding a Plugin or a Theme

Put it in a folder of its own and open a pull request. The folder's name is its id: lowercase letters, digits and hyphens. Once it's merged, it's in the Store within a few minutes. To update it, open another pull request. There are no versions, because everyone gets the latest one.

## A Theme

Make `themes/<id>/theme.json`. Besides the colors, it needs:

| Field         |                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| `name`        | The name people see. No other Theme here can have it.                                                 |
| `description` | One sentence of 10 to 120 characters.                                                                 |
| `author`      | Your GitHub username.                                                                                 |
| `license`     | `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `MPL-2.0`, `GPL-3.0-only` or `GPL-3.0-or-later`. |

If the colors are someone else's, credit them in a `README.md` and add their `LICENSE`. Text has to be easy to read, and the check tells you when it isn't.

## A Plugin

Make `plugins/<id>` as the [guide to writing Plugins](https://github.com/eligibilityy/ilao/blob/main/docs/plugin-dev.md) says. The same four fields go in `manifest.json`, along with an `icon`.

- Only ask for the Permissions you use.
- Write exact versions in `package.json`, such as `"1.2.3"`, and include `bun.lock`. Packages have to come from npm, and their install scripts don't run.
- A `README.md` is shown in the Store. Use it to explain any setup, such as where to get an API key.
- You can't use the id of a Plugin that comes with ilao.

## Before you open the pull request

```sh
bun install
bun run check
```

## Changing someone else's

You can, but its author has to agree. If they don't answer in two weeks, or it's about security, we may merge it without them.

## Removing something

If a Plugin or Theme stops working or breaks these rules, we remove it, and `removed.json` says why. Copies people have installed keep working. A harmful Plugin is also blocked, which turns it off for everyone who has it.

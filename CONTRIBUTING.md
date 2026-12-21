# Adding a Plugin or a Theme

Everything in the Store is in a folder of its own here, and arrives as a pull request. The folder's name is its id: lowercase letters, digits and hyphens. Once it's merged, it's in the Store within a few minutes. To update it, send another one. There are no versions, because everyone gets the latest one.

## What can be in the Store

- It's useful to other people, and it works.
- It isn't nearly the same as something already here. Improving that one is better.
- Its name and description say what it does. If it's for another company's service, it doesn't pretend to be made by them.
- You made it, or its license lets you share it and you credit whoever did.
- A Plugin only sends what it needs to, only to the services its description or README names. No tracking, ads or hidden code.
- Nothing hateful, sexual or illegal.

A person reads every pull request. If something has to change, they'll say so there.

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

Write it on your own PC as the [guide to writing Plugins](https://github.com/eligibilityy/ilao/blob/main/docs/plugin-dev.md) says. The same four fields go in `manifest.json`, along with an `icon`. Then run `bun run publish` in its folder, which checks it and opens the pull request for you.

- Only ask for the Permissions you use.
- Write exact versions in `package.json`, such as `"1.2.3"`, and include `bun.lock`. Packages have to come from npm, and their install scripts don't run.
- A `README.md` is shown in the Store. Use it to explain any setup, such as where to get an API key.
- You can't use the id of a Plugin that comes with ilao.

## If you open the pull request yourself

Put your files in `themes/<id>` or `plugins/<id>`, then run:

```sh
bun install
bun run check
```

## Changing someone else's

You can, but its author has to agree. If they don't answer in two weeks, or it's about security, we may merge it without them.

## Removing something

If a Plugin or Theme stops working or breaks these rules, we remove it, and `removed.json` says why. Copies people have installed keep working. A harmful Plugin is also blocked, which turns it off for everyone who has it.

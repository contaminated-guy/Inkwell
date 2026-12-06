# Writing Inkwell plugins

A plugin is a single `.js` file in the `_plugins` folder of your vault. Inkwell runs it on start-up with one variable, `api`. Plugins run with full app access, so install only code you trust.

## api
| Call | What it does |
|---|---|
| `api.on(event, fn)` | Events: `save`, `wordcount`, `chapteropen`. `fn` gets `{book, chapter, text}`. |
| `api.addCommand(name, fn)` | Adds a button in the Plugins window. |
| `api.addPanel(title, render)` | Adds a panel in the Plugins window; `render(el)` fills `el`. |
| `api.getText()` / `api.setText(t)` | Read or replace the chapter text. |
| `api.getContext()` | Current `{book, chapter, text}`. |
| `api.toast(msg)` | Shows a message in the footer. |
| `api.copy(text)` | Copies text to the clipboard. |
| `api.openUrl(url)` | Opens a link in the system browser. |
| `api.fetch(url, options)` | Network request (use it to build a site uploader). |

## Example: a site publisher
Most writing sites have no public upload API, so an uploader has to call whatever endpoint the site offers, and may break when the site changes.

    api.addCommand("Send to my blog", async () => {
      const { chapter } = api.getContext();
      const r = await api.fetch("https://example.com/api/posts", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer YOUR_TOKEN" },
        body: JSON.stringify({ title: chapter.title, body: api.getText() })
      });
      api.toast(r.ok ? "Published" : "Failed: " + r.status);
    });

See `sample-plugins/` for more.

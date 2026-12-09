# @baalvion/news-mcp-server

An [MCP](https://modelcontextprotocol.io) server for the [Baalvion Intelligence](https://signal.baalvion.com) news API. Gives Claude and any other MCP-compatible agent three tools:

| Tool | Description |
|---|---|
| `search_news` | Search articles by headline keyword, country, category, source, or date range |
| `get_trending` | Fastest-moving categories/countries/sources over a recent time window |
| `get_article` | Fetch a single article by ID |

## Get an API key

Free — [signal.baalvion.com/signup](https://signal.baalvion.com/signup), no credit card. 100 requests/day.

## Configure your MCP client

Requires Node 18 or newer. Add to your client's MCP config (e.g. `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "baalvion-intelligence": {
      "command": "npx",
      "args": ["-y", "https://signal.baalvion.com/downloads/baalvion-news-mcp-1.0.0.tgz"],
      "env": { "BAALVION_API_KEY": "bk_live_..." }
    }
  }
}
```

In Claude Code:

```bash
claude mcp add baalvion-intelligence --env BAALVION_API_KEY=bk_live_... -- npx -y https://signal.baalvion.com/downloads/baalvion-news-mcp-1.0.0.tgz
```

The download is the `npm pack` output of this package, kept in
`Frontend/signal.baalvion.com/public/downloads/`. After changing the code, raise the version, rebuild the file under the new name and update
this README and the website: `npx` caches a download by its address.

## Environment variables

| Variable | Required | Default |
|---|---|---|
| `BAALVION_API_KEY` | Yes | — |
| `BAALVION_API_BASE_URL` | No | `https://news.baalvion.com` |

## Development

```bash
pnpm dev          # tsup --watch
pnpm type-check
pnpm build
```

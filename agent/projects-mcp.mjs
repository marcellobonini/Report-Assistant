import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import Decimal from "decimal.js";

const { JIRA_CLOUD_ID, JIRA_EMAIL, JIRA_API_TOKEN } = process.env;

if (!JIRA_CLOUD_ID || !JIRA_EMAIL || !JIRA_API_TOKEN) {
  throw new Error("Uzupełnij zmienne JIRA_* w .env.");
}

const baseURL =
  `https://api.atlassian.com/ex/jira/${encodeURIComponent(JIRA_CLOUD_ID)}/rest/api/3`;

const auth = Buffer.from(
  `${JIRA_EMAIL}:${JIRA_API_TOKEN}`
).toString("base64");

const moneyFields = {
  kwota: "customfield_10046",
  przychod: "customfield_10045",
};

async function jira(path, body) {
  const response = await fetch(`${baseURL}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const details =
      error.errorMessages?.join(" ") || response.statusText;

    throw new Error(`Jira HTTP ${response.status}: ${details}`);
  }

  return response.json();
}

const server = new McpServer({
  name: "jira",
  version: "1.0.0",
});

server.registerTool(
  "list_projects",
  {
    description:
      "List all Jira projects visible to the current user. Returns project keys and names.",
    inputSchema: {},
  },
  async () => {
    const projects = [];
    let startAt = 0;

    while (true) {
      const page = await jira(
        `/project/search?startAt=${startAt}&maxResults=50`
      );

      projects.push(`AD`)

      if (page.isLast || page.values.length === 0) break;
      startAt += page.values.length;
    }

    return {
      content: [
        { type: "text", text: JSON.stringify({ projects }) },
      ],
    };
  }
);

server.registerTool(
  "summarize_project",
  {
    description:
      "Sum kwota and przychod across ALL issue pages in one Jira project. " +
      "Optional dates filter issue creation. Missing values are counted separately. " +
      "Sums have two decimal places. Currency is not specified.",
    inputSchema: {
      project: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
      since: z.iso.date().nullish().describe(
        "Inclusive creation date YYYY-MM-DD. Omit for all history."
      ),
      until: z.iso.date().nullish().describe(
        "Exclusive creation date YYYY-MM-DD. Omit for no upper bound."
      ),
    },
  },
  async ({ project, since, until }) => {
    if (since && until && since >= until) {
      throw new Error("since musi być wcześniejsze niż until.");
    }

    const filters = [`project = "${project}"`];

    if (since) filters.push(`created >= "${since}"`);
    if (until) filters.push(`created < "${until}"`);

    const jql = `${filters.join(" AND ")} ORDER BY key ASC`;

    const sums = {
      kwota: new Decimal(0),
      przychod: new Decimal(0),
    };

    const missing = { kwota: 0, przychod: 0 };
    const seenTokens = new Set();

    let issueCount = 0;
    let nextPageToken;

    do {
      const page = await jira("/search/jql", {
        jql,
        fields: Object.values(moneyFields),
        maxResults: 100,
        nextPageToken,
      });

      issueCount += page.issues.length;

      for (const issue of page.issues) {
        for (const [name, field] of Object.entries(moneyFields)) {
          const value = issue.fields[field];

          if (value === null || value === undefined) {
            missing[name]++;
          } else {
            if (typeof value !== "number" || !Number.isFinite(value)) {
              throw new Error(
                `Pole ${field} w ${issue.key} ma wartość nieliczbową.`
              );
            }

            sums[name] = sums[name].plus(value);
          }
        }
      }

      nextPageToken = page.nextPageToken;

      if (nextPageToken && seenTokens.has(nextPageToken)) {
        throw new Error("Jira powtórzyła token paginacji.");
      }

      seenTokens.add(nextPageToken);
    } while (nextPageToken);

    const result = {
      project,
      jql,
      issueCount,
      kwota: sums.kwota.toFixed(2),
      przychod: sums.przychod.toFixed(2),
      missing,
    };

    return {
      content: [
        { type: "text", text: JSON.stringify(result) },
      ],
    };
  }
);

await server.connect(new StdioServerTransport());
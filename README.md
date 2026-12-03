# Management Reporting from Jira projects to Excel Spreadsheet Report
This repository contains Report Assistant - a desktop application with chat interface to communicate with an Agent designed to improve economic efficiency of management reporting. The application needs running LM Studio or OpenAI compatible API endpoint.

### Reference data

To access data referenced during the study go to :
- [Report Template](lib/report-template.xlsx)
- [Reference Results](test-results/)
- [Model Evaluation Results](docs/model-evaluation-results.md)

### Installation

Go to [releases tab](https://github.com/marcellobonini/Report-Assistant/releases). Find the newest release and download corresponding file for either MacOS or Windows.

Enable LM Studio's local server and load a model that supports tool calls and
streaming. For an installed app, put `.env` in Electron's `userData` directory:

- macOS: `~/Library/Application Support/Report Assistant/.env`
- Windows: `%APPDATA%/Report Assistant/.env`

```dotenv
JIRA_CLOUD_ID=your-cloud-id
JIRA_EMAIL=you@example.com
JIRA_API_TOKEN=your-jira-token
LM_STUDIO_MODEL=your-loaded-model-id
LM_STUDIO_BASE_URL=http://127.0.0.1:1234/v1
LM_STUDIO_API_KEY=lm-studio
```

### Testing connection with Jira
```js
node --env-file=.env test-jira.mjs
```

### Obtaining test results (omitting the agent)

Run the command.
```sh
test-data-script.sh
```

To change test data time frame open up the script and change params:
```js
//Example for 1st half of 2026
const params = {
  project: "AD",
  since: "2026-01-01", // Inclusive date
  until: "2026-07-01", // Exclusive date
};
```

### Building the application

Run `npm run dev` to open the Electron app. The renderer uses `useChat` with an
IPC transport, a sandboxed preload (`dist-electron/preload.cjs`), and the agent in
Electron's main process. It uses the same connection in development and production;
no Next.js API server is needed. Opening the page in a regular browser cannot run
the agent.

The agent streams answer fragments from LM Studio after a successful tool call.
The Stop button cancels model and tool requests.

For development and `npm run preview`, configure `.env` in the project root:

```dotenv
JIRA_CLOUD_ID=your-cloud-id
JIRA_EMAIL=you@example.com
JIRA_API_TOKEN=your-jira-token
LM_STUDIO_MODEL=your-loaded-model-id
LM_STUDIO_BASE_URL=http://127.0.0.1:1234/v1
LM_STUDIO_API_KEY=lm-studio
```

Enable LM Studio's local server and load a model that supports tool calls and
streaming. For an installed app, put `.env` in Electron's `userData` directory:

- macOS: `~/Library/Application Support/Report Assistant/.env`
- Windows: `%APPDATA%/Report Assistant/.env`

If configuration is missing, the chat shows the exact expected file path. Restart
the app after changing configuration. Credentials are read by the main process;
`.env` is not included in the installer or the frontend.

Use `npm run preview` to test the static production build locally,
`npm run pack:mac` for an unpacked macOS app, `npm run dist:mac` for a DMG,
and `npm run dist:win` for a Windows installer. LM Studio and Jira connectivity
must also be available on the target machine. The macOS build is configured for
Apple Silicon and ad-hoc signing; public distribution needs the appropriate
signing/notarization setup and platform testing.

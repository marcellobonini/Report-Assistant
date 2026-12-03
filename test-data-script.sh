#!/bin/sh
set -eu

cd "$(dirname "$0")"

node --env-file=.env --input-type=module <<'JS'
import { mkdir, writeFile } from "node:fs/promises";
import { getIssues } from "./agent/tools/jira-get-issues.mjs";
import { excelWriteWorksheet } from "./agent/tools/excel-write-worksheet.mjs";

const params = {
  project: "AD",
  since: "2026-01-01",
  until: "2026-07-01",
};

const directory = `./test-results/${new Date().toISOString().replace(/[:.]/g, "-")}`;
await mkdir(directory, { recursive: true });

const data = await getIssues(params);

await writeFile(
  `${directory}/jira-data.json`,
  JSON.stringify(data, null, 2),
);

console.table(data.projects);

if (data.projects.length > 0) {
  await excelWriteWorksheet(
    { rows: data.projects },
    {
      onFile: async ({ buffer }) => {
        await writeFile(`${directory}/report.xlsx`, buffer);
      },
    },
  );
} else {
  console.log("Brak danych — raport Excel nie został utworzony.");
}

console.log(`Wyniki zapisano w: ${directory}`);
JS
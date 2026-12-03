import z from "zod";
import { getIssues } from "./jira-get-issues.mjs";
import { excelWriteWorksheet } from "./excel-write-worksheet.mjs";

export const tools = {
  getIssues: {
    description: "Returns list of issues for a given project and optional date range.",
    parameters: z.object({
      project: z.string().regex(/^[A-Z][A-Z0-9_]*$/),
      since: z.iso.date().nullish().describe("Inclusive date YYYY-MM-DD. Omit for all history."),
      until: z.iso.date().nullish().describe("Exclusive date YYYY-MM-DD. Omit for no upper bound."),
    }).strict(),
    run: getIssues,
  },
  excelWriteWorksheet: {
    description: "Creates a downloadable Excel report from the supplied rows of data. Returns file metadata and the exported row count. Use null for missing values; never invent report data.",
    parameters: z.object({
      rows: z.array(
        z.object({
        orderId: z.string().nullable(),
        audioTime: z.number().nullable(),
        animationTime: z.number().nullable(),
        customerServiceTime: z.number().nullable(),
        purchasesCost: z.number().nullable(),
        electricityCost: z.number().nullable(),
        revenue: z.number().nullable(),
      }).strict(),
    ).min(1),
    }),
    run: excelWriteWorksheet,
  }
};
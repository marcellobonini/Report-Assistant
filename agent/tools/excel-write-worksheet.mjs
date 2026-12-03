import ExcelJS from "exceljs";
import { randomUUID } from "crypto";
import { readFile } from "node:fs/promises"

export async function excelWriteWorksheet({ rows }, { signal, onFile } = {}) {

    signal?.throwIfAborted();

    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error("Invalid or missing parameters.");
    }

    const workbook = new ExcelJS.Workbook();

    const templateFile = new URL("../../lib/report-template.xlsx", import.meta.url)

    await workbook.xlsx.load(await readFile(templateFile))

    const summarySheet = workbook.getWorksheet("Summary and Wages")

    const projectDataSheet = workbook.getWorksheet("Project Data")

    projectDataSheet.getCell("A1").value = `DETAILED ORDER PROFITABILITY REGISTER (${rows.length} ITEMS)`

    rows.forEach((item, index) => {
        const rowNumber = index + 5
        projectDataSheet.addRow([
            index + 1, //No
            item.orderId, //Order id
            item.audioTime,
            item.animationTime,
            item.customerServiceTime,
            {formula: `C${rowNumber}*'Summary and Wages'!$C$7`}, // Audio deprtment cost
            {formula: `D${rowNumber}*'Summary and Wages'!$C$8`}, // Animation department cost
            {formula: `E${rowNumber}*'Summary and Wages'!$C$9`}, // Customer service cost
            {formula: `SUM(F${rowNumber}:H${rowNumber})`}, // Sum of work cost
            item.purchasesCost,
            item.electricityCost,
            {formula: `SUM(J${rowNumber}:K${rowNumber})`}, // Sum of external costs
            {formula: `I${rowNumber}+L${rowNumber}`}, // Sum of all costs
            item.revenue,
            {formula: `(N${rowNumber}-M${rowNumber})/N${rowNumber}`, numFmt: '0.00%'}, // Profit margin
            {formula: `(N${rowNumber}-M${rowNumber})/M${rowNumber}`, numFmt: '0.00%'}// Cost markup
        ]);
    })
    
    projectDataSheet.addRow([
        "",
        "SUM/AVG",
        {formula: `SUM(C5:C${rows.length+4})`},
        {formula: `SUM(D5:D${rows.length+4})`},
        {formula: `SUM(E5:E${rows.length+4})`},
        {formula: `SUM(F5:F${rows.length+4})`},
        {formula: `SUM(G5:G${rows.length+4})`},
        {formula: `SUM(H5:H${rows.length+4})`},
        {formula: `SUM(I5:I${rows.length+4})`},
        {formula: `SUM(J5:J${rows.length+4})`},
        {formula: `SUM(K5:K${rows.length+4})`},
        {formula: `SUM(L5:L${rows.length+4})`},
        {formula: `SUM(M5:M${rows.length+4})`},
        {formula: `SUM(N5:N${rows.length+4})`},
        {formula: `AVERAGE(O5:O${rows.length+4})`,numFmt: '0.00%'},
        {formula: `AVERAGE(P5:P${rows.length+4})`,numFmt: '0.00%'},
    ])

    projectDataSheet.getCell(`O${rows.length+4}`).numFmt = '0.00%'

    // Summary
    summarySheet.getCell("B12").value = `Summary (${rows.length} items)`
    summarySheet.getCell("C14").value = rows.length // Number of projects
    summarySheet.getCell("C15").value = {formula: `SUM('Project Data'!N5:N${rows.length+4})`} // Total revenue
    summarySheet.getCell("C16").value = {formula: `SUM('Project Data'!I5:I${rows.length+4})`} // Total work cost
    summarySheet.getCell("C17").value = {formula: `SUM('Project Data'!L5:L${rows.length+4})`} // Total external costs
    summarySheet.getCell("C18").value = {formula: `SUM('Project Data'!M5:M${rows.length+4})`} // Total cost
    summarySheet.getCell("C21").value = {formula: `AVERAGE('Project Data'!O5:O${rows.length+4})`} // Average profit margin
    summarySheet.getCell("C22").value = {formula: `AVERAGE('Project Data'!P5:P${rows.length+4})`} // Average cost markup
    summarySheet.getCell("C23").value = {formula: `COUNTIF('Project Data'!O5:O${rows.length+4}, ">0")`} // No of profitable projects
    summarySheet.getCell("C24").value = {formula: `COUNTIF('Project Data'!P5:P${rows.length+4}, "<=0")`} // No of unprofitable projects

    // Cost structure
    summarySheet.getCell("C29").value = {formula: `SUM('Project Data'!F5:F${rows.length+4})`} // Audio department total cost
    summarySheet.getCell("C30").value = {formula: `SUM('Project Data'!G5:G${rows.length+4})`} // Animation department total cost
    summarySheet.getCell("C31").value = {formula: `SUM('Project Data'!H5:H${rows.length+4})`} // Customer service department total cost
    summarySheet.getCell("C32").value = {formula: `SUM('Project Data'!J5:J${rows.length+4})`} // Total purchases cost
    summarySheet.getCell("C33").value = {formula: `SUM('Project Data'!K5:K${rows.length+4})`} // Total power cost


    workbook.calcProperties.fullCalcOnLoad = true;

    const buffer = await workbook.xlsx.writeBuffer()
    
    signal?.throwIfAborted();

    const now = new Date();

    const file = {
        id: randomUUID(),
        name: `Project-Data-${now.toISOString().split('T')[0]}.xlsx`,
    }

    await onFile({
        ...file,
        buffer,
    });

    return {
        success: true,
        rowCount: rows.length,
        file,
    };
}

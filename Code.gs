/**
 * تنظیم اساتذہ پاکستان — ضلعی کارکردگی رپورٹ
 * Google Apps Script backend
 *
 * SETUP:
 * 1. Create (or open) a Google Sheet that will store submissions.
 * 2. Extensions ▸ Apps Script, delete any boilerplate, and paste this file's
 *    contents in as Code.gs.
 * 3. Click Deploy ▸ New deployment ▸ select type "Web app".
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 4. Copy the generated Web App URL and paste it into CONFIG.SCRIPT_URL
 *    inside app.js.
 * 5. Re-deploy (Deploy ▸ Manage deployments ▸ Edit ▸ New version) any time
 *    you change this file.
 *
 * Each submission is written as one row per sheet, one sheet-tab per
 * report section, all linked by the report's unique reportId + a
 * top-level "Submissions" tab with a flat summary row.
 */

const SHEET_NAMES = {
  SUMMARY: "Submissions",
  HR: "افرادی قوت",
  PROGRAMS: "پروگرامات",
  FINANCE: "مالیات",
  WOMEN: "شعبہ خواتین",
  UNITS: "یونٹس"
};

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ status: "error", message: "کوئی ڈیٹا موصول نہیں ہوا۔" });
    }
    const report = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    writeSummaryRow(ss, report);
    writeHumanResource(ss, report);
    writePrograms(ss, report);
    writeFinance(ss, report);
    writeWomen(ss, report);
    writeUnits(ss, report);

    return jsonResponse({ status: "success", reportId: report.reportId });
  } catch (err) {
    return jsonResponse({ status: "error", message: String(err) });
  }
}

function doGet(e) {
  return jsonResponse({ status: "ok", message: "TAAP district report endpoint is live." });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  }
  return sheet;
}

function writeSummaryRow(ss, r) {
  const headers = [
    "Report ID", "Submitted At", "District", "Province", "President Name", "President Mobile",
    "District Email", "Secretary Name", "Secretary Mobile", "Total Tehsils", "Active Tehsils",
    "President Visits", "Secretary Visits", "Residential Units (Current)", "Educational Units (Current)",
    "Media Incharge", "Finance Incharge", "Finance Balance (Total)", "Fikr Incharge",
    "Higher Ed Incharge", "Higher Ed Participated", "Women Incharge", "Research Incharge",
    "Welfare Incharge", "Students Helped", "Teachers Welfare Incharge", "Issues Resolved",
    "Remarks"
  ];
  const sheet = getOrCreateSheet(ss, SHEET_NAMES.SUMMARY, headers);
  sheet.appendRow([
    r.reportId, r.submittedAt, r.basicInfo.districtName, r.basicInfo.province,
    r.basicInfo.presidentName, r.basicInfo.presidentMobile, r.basicInfo.districtEmail,
    r.basicInfo.secretaryName, r.basicInfo.secretaryMobile,
    r.structureVisits.totalTehsils, r.structureVisits.activeTehsils,
    r.structureVisits.presidentVisits, r.structureVisits.secretaryVisits,
    r.structureVisits.residentialUnits.current, r.structureVisits.educationalUnits.current,
    r.mediaSocial.inchargeName, r.finance.inchargeName, r.finance.totals.balance,
    r.majlisFikr.inchargeName, r.higherEducation.inchargeName, r.higherEducation.participated,
    r.womenWing.inchargeName, r.educationResearch.inchargeName,
    r.studentWelfare.inchargeName, r.studentWelfare.studentsHelped,
    r.teachersWelfare.inchargeName, r.teachersWelfare.issuesResolved,
    r.remarks
  ]);
}

function writeHumanResource(ss, r) {
  const headers = ["Report ID", "District", "Category", "Previous", "Added", "Removed", "Current", "Annual Target"];
  const sheet = getOrCreateSheet(ss, SHEET_NAMES.HR, headers);
  r.humanResource.table.forEach(row => {
    sheet.appendRow([r.reportId, r.basicInfo.districtName, row.label, row.prev, row.added, row.removed, row.current, row.target]);
  });
}

function writePrograms(ss, r) {
  const headers = ["Report ID", "District", "Activity", "Target", "Held", "Avg Attendance", "Achievement %"];
  const sheet = getOrCreateSheet(ss, SHEET_NAMES.PROGRAMS, headers);
  r.programs.forEach(p => {
    sheet.appendRow([r.reportId, r.basicInfo.districtName, p.name, p.target, p.held, p.avgAttendance, p.achievementPercent]);
  });
}

function writeFinance(ss, r) {
  const headers = ["Report ID", "District", "Head", "Previous Balance", "Collected", "Spent", "Balance"];
  const sheet = getOrCreateSheet(ss, SHEET_NAMES.FINANCE, headers);
  r.finance.table.forEach(row => {
    sheet.appendRow([r.reportId, r.basicInfo.districtName, row.label, row.prevBalance, row.collected, row.spent, row.balance]);
  });
}

function writeWomen(ss, r) {
  const headers = ["Report ID", "District", "Category", "Government", "Private", "Total"];
  const sheet = getOrCreateSheet(ss, SHEET_NAMES.WOMEN, headers);
  r.womenWing.table.forEach(row => {
    sheet.appendRow([r.reportId, r.basicInfo.districtName, row.label, row.govt, row.pvt, row.total]);
  });
}

function writeUnits(ss, r) {
  const headers = ["Report ID", "District", "Unit Type", "Unit Name"];
  const sheet = getOrCreateSheet(ss, SHEET_NAMES.UNITS, headers);
  r.structureVisits.residentialUnits.names.forEach(name => {
    sheet.appendRow([r.reportId, r.basicInfo.districtName, "رہائشی یونٹ", name]);
  });
  r.structureVisits.educationalUnits.names.forEach(name => {
    sheet.appendRow([r.reportId, r.basicInfo.districtName, "تعلیمی یونٹ", name]);
  });
}

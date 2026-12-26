// Guards what is sent to RxNav: only medication text. A line that looks like
// it carries a patient identifier is never sent; it is matched locally only.

const LABELS = /\b(?:mrn|medical record|dob|d\.o\.b|date of birth|birth ?date|ssn|social security|patient|pt name|name:|acct|account|phone|tel|address)\b/i;
const DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]* \d{1,2},? \d{4}\b/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const LONG_NUMBER = /(?<![a-z0-9:.])\d{7,}(?![0-9])/i;

// Returns null if the line is safe to send, or the reason it is not.
export function identifierRisk(line, patientName = "") {
  const text = String(line || "");
  const withoutIds = text.replace(/\b(?:rxcui|ndc)\s*[:#]?\s*[0-9-]+/gi, " ");
  if (LABELS.test(withoutIds)) return "it contains a label such as MRN, DOB, or name";
  if (DATE.test(withoutIds)) return "it contains a date";
  if (EMAIL.test(withoutIds)) return "it contains an email address";
  if (LONG_NUMBER.test(withoutIds)) return "it contains a long number that is not marked as an RxCUI or NDC";
  const nameTokens = String(patientName || "").toLowerCase().split(/[^a-z\u00c0-\u024f'-]+/).filter((t) => t.length >= 3);
  const lower = withoutIds.toLowerCase();
  if (nameTokens.some((t) => new RegExp("(?<![a-z])" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![a-z])").test(lower))) {
    return "it contains part of the patient's name";
  }
  return null;
}

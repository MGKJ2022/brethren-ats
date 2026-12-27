export const ACCENT = "#1c3f72";
export const ACCENT_BG = "#e8edf6";
export const GREEN = "#2f6b39";
export const GREEN_BG = "#e8f3ea";

export const STAGES: { key: string; label: string }[] = [
  { key: "resume_collected", label: "Resume Collected" },
  { key: "screening", label: "Screening & Sorting" },
  { key: "orientation", label: "Orientation" },
  { key: "medical", label: "Medical Examination" },
  { key: "work_permit", label: "Work Permit Application" },
  { key: "visa_appearance", label: "Visa Appearance" },
  { key: "pdos", label: "PDOS" },
  { key: "oec", label: "OEC Processing" },
  { key: "final_briefing", label: "Final Briefing" },
  { key: "deployment", label: "Flight / Deployment" },
];
export const STAGE_LABEL: Record<string, string> = Object.fromEntries(
  STAGES.map((s) => [s.key, s.label])
);
STAGE_LABEL["did_not_proceed"] = "Did Not Proceed";
export const MEDICAL_IDX = STAGES.findIndex((s) => s.key === "medical");
export const ORIENTATION_IDX = STAGES.findIndex((s) => s.key === "orientation");

export const COUNTRIES = [
  "Afghanistan","Albania","Algeria","Andorra","Angola","Antigua and Barbuda","Argentina","Armenia","Australia","Austria",
  "Azerbaijan","Bahamas","Bahrain","Bangladesh","Barbados","Belarus","Belgium","Belize","Benin","Bhutan",
  "Bolivia","Bosnia and Herzegovina","Botswana","Brazil","Brunei","Bulgaria","Burkina Faso","Burundi","Cabo Verde","Cambodia",
  "Cameroon","Canada","Central African Republic","Chad","Chile","China","Colombia","Comoros","Congo (Republic of the)","Congo (DRC)",
  "Costa Rica","Croatia","Cuba","Cyprus","Czechia","Denmark","Djibouti","Dominica","Dominican Republic","Ecuador",
  "Egypt","El Salvador","Equatorial Guinea","Eritrea","Estonia","Eswatini","Ethiopia","Fiji","Finland","France",
  "Gabon","Gambia","Georgia","Germany","Ghana","Greece","Grenada","Guatemala","Guinea","Guinea-Bissau",
  "Guyana","Haiti","Honduras","Hong Kong","Hungary","Iceland","India","Indonesia","Iran","Iraq",
  "Ireland","Israel","Italy","Jamaica","Japan","Jordan","Kazakhstan","Kenya","Kiribati","Kosovo",
  "Kuwait","Kyrgyzstan","Laos","Latvia","Lebanon","Lesotho","Liberia","Libya","Liechtenstein","Lithuania",
  "Luxembourg","Macau","Madagascar","Malawi","Malaysia","Maldives","Mali","Malta","Marshall Islands","Mauritania",
  "Mauritius","Mexico","Micronesia","Moldova","Monaco","Mongolia","Montenegro","Morocco","Mozambique","Myanmar",
  "Namibia","Nauru","Nepal","Netherlands","New Zealand","Nicaragua","Niger","Nigeria","North Korea","North Macedonia",
  "Norway","Oman","Pakistan","Palau","Palestine","Panama","Papua New Guinea","Paraguay","Peru","Philippines",
  "Poland","Portugal","Qatar","Romania","Russia","Rwanda","Saint Kitts and Nevis","Saint Lucia","Saint Vincent and the Grenadines","Samoa",
  "San Marino","Sao Tome and Principe","Saudi Arabia","Senegal","Serbia","Seychelles","Sierra Leone","Singapore","Slovakia","Slovenia",
  "Solomon Islands","Somalia","South Africa","South Korea","South Sudan","Spain","Sri Lanka","Sudan","Suriname","Sweden",
  "Switzerland","Syria","Taiwan","Tajikistan","Tanzania","Thailand","Timor-Leste","Togo","Tonga","Trinidad and Tobago",
  "Tunisia","Turkey","Turkmenistan","Tuvalu","Uganda","Ukraine","United Arab Emirates","United Kingdom","United States","Uruguay",
  "Uzbekistan","Vanuatu","Vatican City","Venezuela","Vietnam","Yemen","Zambia","Zimbabwe",
];

export function stageMeta(key: string) {
  if (key === "did_not_proceed") return { bg: "#fdeceb", color: "#b3261e" };
  if (key === "deployment") return { bg: GREEN_BG, color: GREEN };
  if (key === "orientation") return { bg: "#fff6e0", color: "#9a6b00" };
  if (key === "resume_collected" || key === "screening") return { bg: "#f1f2f4", color: "#51565e" };
  return { bg: ACCENT_BG, color: ACCENT };
}

export function tierOf(score: number | null) {
  if (score === null || score === undefined) return "poor";
  if (score >= 80) return "high";
  if (score >= 60) return "mid";
  if (score >= 40) return "low";
  return "poor";
}

export const BADGE_TIER: Record<string, { bg: string; color: string }> = {
  high: { bg: GREEN_BG, color: GREEN },
  mid: { bg: ACCENT_BG, color: ACCENT },
  low: { bg: "#fff6e0", color: "#9a6b00" },
  poor: { bg: "#fdeceb", color: "#b3261e" },
};

// Finer-grained fit-score bands for per-job sub-dashboards (90+, 80-89, 70-79, 69 and below),
// plus an "unscored" bucket for candidates with no fit_score yet (i.e. before AI scoring is
// connected, this is where almost everyone will land).
export const SCORE_BAND_ORDER = ["90+", "80-89", "70-79", "69-", "unscored"] as const;
export type ScoreBandKey = (typeof SCORE_BAND_ORDER)[number];

export const SCORE_BAND_META: Record<ScoreBandKey, { label: string; color: string; bg: string }> = {
  "90+": { label: "90 and above", color: GREEN, bg: GREEN_BG },
  "80-89": { label: "80 – 89", color: ACCENT, bg: ACCENT_BG },
  "70-79": { label: "70 – 79", color: "#9a6b00", bg: "#fff6e0" },
  "69-": { label: "69 and below", color: "#b3261e", bg: "#fdeceb" },
  unscored: { label: "Not yet scored", color: "#868c98", bg: "#f1f2f4" },
};

export function scoreBandKeyOf(score: number | null | undefined): ScoreBandKey {
  if (score === null || score === undefined) return "unscored";
  if (score >= 90) return "90+";
  if (score >= 80) return "80-89";
  if (score >= 70) return "70-79";
  return "69-";
}

export function groupByScoreBand<T extends { fit_score: number | null }>(list: T[]): Record<ScoreBandKey, T[]> {
  const buckets = { "90+": [], "80-89": [], "70-79": [], "69-": [], unscored: [] } as Record<ScoreBandKey, T[]>;
  list.forEach((item) => {
    buckets[scoreBandKeyOf(item.fit_score)].push(item);
  });
  return buckets;
}

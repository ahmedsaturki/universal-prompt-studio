/**
 * Arabic intent signals.
 *
 * The English extractor in understand.ts is rule-based. Arabic needs its own
 * rules rather than a translation pass: word order, clitics and dialect make
 * mechanical translation lossy.
 */

export interface ArabicConstraint {
  description: string;
  source: "user" | "inferred";
  confidence: number;
}

export interface ArabicSignals {
  goal?: string;
  audience?: string;
  successCriteria?: string;
  outputFormat?: string;
  constraints: ArabicConstraint[];
}

const ARABIC_RANGE = /[\u0600-\u066F\u0750-\u077F\u08A0-\u08FF]/;

export function containsArabic(text: string): boolean {
  return ARABIC_RANGE.test(text);
}

/** Best-effort input language for the pipeline context. */
export function detectInputLanguage(input: string): string {
  if (containsArabic(input)) return "ar";
  if (/[áéíóúñ]/i.test(input)) return "es";
  return "en";
}

const GOAL_MARKERS = [
  "عايز",
  "عاوز",
  "محتاج",
  "أريد",
  "اريد",
  "مطلوب",
  "المطلوب",
  "هدفي",
  "هدفى",
  "الهدف",
  "مهمتي",
  "أحتاج",
  "احتاج",
];

const AUDIENCE_MARKERS = [
  "الجمهور المستهدف",
  "الجمهور",
  "موجه لـ",
  "موجه ل",
  "للمبتدئين",
  "للأطفال",
  "للطلاب",
  "للعملاء",
  "للفريق",
  "للمديرين",
  "للمطورين",
  "للصحفيين",
];

const SUCCESS_MARKERS = [
  "معيار النجاح",
  "يعتبر ناجح",
  "تعتبر ناجحة",
  "يعتبر مكتمل",
  "مكتمل عندما",
  "انتهى عندما",
];

const CONSTRAINT_MARKERS = [
  "لازم",
  "يجب",
  "ممنوع",
  "بدون",
  "لا تفعل",
  "لا تنسى",
  "بشرط",
  "على الأقل",
  "على الأكثر",
  "لا يزيد عن",
  "لا يقل عن",
  "بالعربية",
  "بالعربى",
  "بالإنجليزية",
];

const FORMAT_MARKERS = [
  "على شكل",
  "فى شكل",
  "في شكل",
  "بصيغة",
  "كجدول",
  "كقائمة",
  "JSON",
  "Markdown",
  "ماركداون",
];

function afterMarker(
  text: string,
  markers: string[],
  maxLength: number,
): string | undefined {
  for (const marker of markers) {
    const index = text.indexOf(marker);
    if (index === -1) continue;
    const rest = text
      .slice(index + marker.length)
      .replace(/^[\s:：،.-]+/, "")
      .split(/[\n.!؟?]/)[0]
      .trim();
    if (rest.length >= 3) {
      return rest.slice(0, maxLength);
    }
  }
  return undefined;
}

/**
 * Extract Arabic intent signals. Only returns fields it actually found; an
 * empty result means "no Arabic signal", not "empty intent".
 */
export function extractArabicSignals(input: string): ArabicSignals {
  const signals: ArabicSignals = { constraints: [] };

  const goal = afterMarker(input, GOAL_MARKERS, 140);
  if (goal) signals.goal = goal;

  const audience = afterMarker(input, AUDIENCE_MARKERS, 60);
  if (audience) signals.audience = audience;

  const success = afterMarker(input, SUCCESS_MARKERS, 140);
  if (success) signals.successCriteria = success;

  const format = afterMarker(input, FORMAT_MARKERS, 40);
  if (format) signals.outputFormat = format;

  const seen = new Set<string>();
  for (const rawLine of input.split(/\n|(?<=[.!؟?])\s+/)) {
    const line = rawLine.trim();
    if (!line || line.length > 200) continue;
    if (!CONSTRAINT_MARKERS.some((marker) => line.includes(marker))) continue;
    if (seen.has(line)) continue;
    seen.add(line);
    signals.constraints.push({
      description: line,
      source: "user",
      confidence: 0.9,
    });
  }

  return signals;
}

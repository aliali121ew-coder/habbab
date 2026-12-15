import type { LucideIcon } from 'lucide-react';
import type { Feature, Me } from '../../api';
import type { Patient } from '../patients/sample';

// The reports centre: every section's reports, each printable in several templates.

export type SectionId =
  | 'overall' | 'subscribers' | 'delegates' | 'families' | 'patients'
  | 'money' | 'boxes' | 'donations' | 'aid' | 'requests' | 'activity';

export type TemplateId = 'summary' | 'register' | 'cards' | 'statement' | 'signing' | 'compact';
export type Paper = 'a4p' | 'a4l' | 'a5';
export type PeriodKind = 'day' | 'month' | 'quarter' | 'year' | 'custom';

export interface Period {
  kind: PeriodKind;
  /** yyyy-mm-dd, inclusive. */
  from: string;
  to: string;
}

export type Cell = string | number | null | undefined;
export type Row = Record<string, Cell>;

export interface Col {
  key: string;
  label: string;
  kind?: 'text' | 'num' | 'money' | 'date' | 'pct';
  /** Shown unless the user hides it; `off` columns start hidden. */
  off?: boolean;
  /** Summed in the totals line. */
  sum?: boolean;
  wide?: boolean;
}

export interface Kpi { label: string; value: string; tone?: 'strong' | 'in' | 'out' }
export interface Chart {
  kind: 'bars' | 'donut';
  title: string;
  labels: string[];
  series: { label: string; values: number[] }[];
}
export interface CardView {
  title: string;
  sub?: string;
  tag?: string;
  photo?: string | null;
  fields: [string, string][];
  note?: string;
}

export interface ReportData {
  heading: string;
  columns: Col[];
  rows: Row[];
  kpis?: (rows: Row[]) => Kpi[];
  charts?: (rows: Row[]) => Chart[];
  card?: (row: Row) => CardView;
  /** For the statement template: which columns are money in, money out, the label and the date. */
  statement?: { date: string; label: string; in: string; out: string };
  /** For the signing list: the columns kept beside the signature box. */
  signing?: { keys: string[]; pledge: string };
  notes?: string;
}

export interface Filters { delegate: string; region: string; status: string }

export interface BuildCtx {
  me: Me;
  period: Period;
  filters: Filters;
  delegates: { id: number; name: string }[];
  patients: Patient[];
}

export interface ReportDef {
  id: string;
  section: SectionId;
  title: string;
  desc: string;
  templates: TemplateId[];
  paper?: Paper;
  /** Which of the row fields `_delegate`, `_region`, `_status` this report can be filtered by. */
  filters?: (keyof Filters)[];
  /** Reports that open the app's existing official sheets instead of the generic ones. */
  special?: 'register' | 'expenses' | 'patients';
  build?: (ctx: BuildCtx) => Promise<ReportData>;
}

export interface SectionDef { id: SectionId; label: string; icon: LucideIcon; feature?: Feature }

export interface PrintOptions {
  template: TemplateId;
  paper: Paper;
  letterhead: boolean;
  basmala: boolean;
  stamp: boolean;
  signatures: boolean;
  pageNumbers: boolean;
  watermark: boolean;
  totals: boolean;
  mono: boolean;
  /** Columns the user hid. */
  hidden: string[];
  sort: { key: string; dir: 'asc' | 'desc' } | null;
  filters: Filters;
  note: string;
}

export const TEMPLATE_LABELS: Record<TemplateId, string> = {
  summary: 'ملخص بالرسوم',
  register: 'سجل رسمي',
  cards: 'بطاقات',
  statement: 'كشف حساب',
  signing: 'كشف توقيع',
  compact: 'مضغوط',
};

export const PAPER_LABELS: Record<Paper, string> = { a4p: 'A4 عمودي', a4l: 'A4 أفقي', a5: 'A5' };

export const defaultOptions = (def: ReportDef): PrintOptions => ({
  template: def.templates[0],
  paper: def.paper ?? (def.templates[0] === 'register' ? 'a4l' : 'a4p'),
  letterhead: true,
  basmala: true,
  stamp: true,
  signatures: true,
  pageNumbers: true,
  watermark: false,
  totals: true,
  mono: false,
  hidden: [],
  sort: null,
  filters: { delegate: '', region: '', status: '' },
  note: '',
});

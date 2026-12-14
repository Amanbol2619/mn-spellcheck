export interface WordResult {
  start: number
  end: number
  word: string
  to: string
  /** dict: тольд, rule: дүрмээр, guess: таамаг, abbr: товчлол */
  source: 'dict' | 'rule' | 'guess' | 'abbr' | 'unknown'
  alternatives: string[]
}
export interface Details { text: string; words: WordResult[] }
/** Кирилл → монгол бичиг */
export function toMongolScript(text: string): string
export function toMongolScript(text: string, opts: { details: true }): Details
export function toMongolScript(text: string, opts?: { details?: boolean }): string | Details
/** Монгол бичиг → кирилл. freq: кирилл үгийн давтамж (байвал ижил бичлэгтэй үгсийг илүү зөв сонгоно) */
export function fromMongolScript(text: string, opts?: { freq?: (word: string) => number }): string
export function fromMongolScript(text: string, opts: { details: true; freq?: (word: string) => number }): Details
declare const _default: { toMongolScript: typeof toMongolScript; fromMongolScript: typeof fromMongolScript }
export default _default

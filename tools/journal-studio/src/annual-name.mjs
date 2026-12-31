import {checkYear} from './core.mjs';
// Historical volumes retain their original file names and document titles.
export const DAYBOOK_FIRST_YEAR=2027;
export function annualLabel(year){return Number(checkYear(year))>=DAYBOOK_FIRST_YEAR?'Daybook':'Journal'}
export function annualTitle(year){return annualLabel(year)+' '+year}
export function annualStem(year){return annualLabel(year)+'-'+year}
export function annualFilename(year){return annualStem(year)+'.md'}
export function annualInitialText(year){return '# '+annualTitle(year)+'\n'}
export function annualYearFromFilename(filename){return /^(?:Journal|Daybook)-([1-9]\d{3})\.md$/i.exec(filename)?.[1]??null}

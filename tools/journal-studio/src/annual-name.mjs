import {checkYear} from './core.mjs';
export function annualTitle(year){return 'Daybook '+checkYear(year)}
export function annualStem(year){return 'Daybook-'+checkYear(year)}
export function annualFilename(year){return annualStem(year)+'.md'}
export function annualInitialText(year){return '# '+annualTitle(year)+'\n'}
export function annualYearFromFilename(filename){return /^Daybook-([1-9]\d{3})\.md$/i.exec(filename)?.[1]??null}

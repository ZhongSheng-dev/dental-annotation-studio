import {test,expect} from 'vitest'
import {rows,validFdi,allowed} from '../utils/fdi'
test('patient right precedes patient left in both dentitions',()=>{
 expect(rows.map(r=>[r[0],r.at(-1)])).toEqual([[18,28],[48,38],[55,65],[85,75]])
 expect(new Set(rows.flat()).size).toBe(52)
 expect(rows[0].slice(7,9)).toEqual([11,21])
})
test('validation excludes invalid positions and whole-tooth gingivitis',()=>{
 expect([16,48,85].every(validFdi)).toBe(true)
 expect([10,19,56,86,99].some(validFdi)).toBe(false)
 expect(allowed('gingivitis','whole_tooth')).toBe(false)
 expect(allowed('periodontitis','whole_tooth')).toBe(false)
 expect(allowed('retained_root','whole_tooth')).toBe(true)
 expect(allowed('caries','whole_tooth')).toBe(true)
})

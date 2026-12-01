import { test, expect } from 'bun:test';
import snapshot from '../public/periodic-table/elements.json';
import {position,shellCounts,matches,formatValue,familyColors} from '../public/periodic-table/model.js';
const {elements}=snapshot;
test('complete sourced dataset with distinct positions and atomic numbers 1–118',()=>{
  expect(snapshot.source).toBe('https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON');
  expect(elements.map(e=>e.AtomicNumber)).toEqual(Array.from({length:118},(_,i)=>i+1));
  expect(new Set(elements.map(e=>e.Symbol)).size).toBe(118);
  expect(new Set(elements.map(e=>position(e.AtomicNumber).join(','))).size).toBe(118);
  for(const e of elements){const [column,row]=position(e.AtomicNumber);expect(column).toBeGreaterThanOrEqual(1);expect(column).toBeLessThanOrEqual(18);expect(row).toBeLessThanOrEqual(9);expect(familyColors[e.GroupBlock]).toBeDefined();}
});
test('source electron configurations conserve all 118 neutral atom electron counts',()=>{
  for(const e of elements)expect(shellCounts(e,elements).reduce((sum,n)=>sum+n,0)).toBe(e.AtomicNumber);
  expect(shellCounts(elements[25],elements)).toEqual([2,8,14,2]); // Iron's actual configuration, not naive shell capacity filling.
  expect(elements[117].ElectronConfiguration).toContain('predicted');
});
test('unavailable scientific values remain distinct from numeric zero',()=>{
  expect(elements[117].Electronegativity).toBeNull();
  expect(formatValue(null,'K')).toBe('Unavailable');
  expect(formatValue(0,'eV')).toBe('0 eV');
  expect(formatValue('1.0080','u')).toBe('1.0080 u');
});
test('search combines symbol/name/number with family filter',()=>{
  expect(elements.filter(e=>matches(e,' iron ','' )).map(e=>e.Symbol)).toEqual(['Fe']);
  expect(matches(elements[25],'Fe','Transition metal')).toBe(true);
  expect(matches(elements[25],'26','Noble gas')).toBe(false);
  expect(elements.filter(e=>matches(e,'','Noble gas'))).toHaveLength(7);
  expect(elements.filter(e=>matches(e,'not-an-element',''))).toHaveLength(0);
});

// Presentation mappings; element properties come only from the bundled PubChem snapshot.
export const familyColors = {
  'Alkali metal':'#ffae76','Alkaline earth metal':'#efcf78','Transition metal':'#77bfdd',
  'Post-transition metal':'#83c9a0','Metalloid':'#b4ca71','Nonmetal':'#b593e3',
  'Halogen':'#f095bd','Noble gas':'#78d3cd','Lanthanide':'#c9a6dd','Actinide':'#dba78d'
};
export const propertyUnits = { Electronegativity:'Pauling', IonizationEnergy:'eV', AtomicRadius:'pm', MeltingPoint:'K', BoilingPoint:'K', Density:'g/cm³' };
export function matches(element, query, family) {
  const q=query.trim().toLowerCase();
  return (!family || element.GroupBlock === family) && (!q || `${element.Name} ${element.Symbol} ${element.AtomicNumber}`.toLowerCase().includes(q));
}
export function position(number) {
  if(number===1)return [1,1]; if(number===2)return [18,1];
  if(number<=10)return [number<5?number-2:number+8,2];
  if(number<=18)return [number<13?number-10:number,3];
  if(number<=36)return [number-18,4];
  if(number<=54)return [number-36,5];
  if(number>=57&&number<=71)return [number-54,8];
  if(number>=89&&number<=103)return [number-86,9];
  if(number<=86)return [number<=56?number-54:number-68,6];
  return [number<=88?number-86:number-100,7];
}
export function shellCounts(element, elements) {
  const bySymbol=new Map(elements.map(e=>[e.Symbol,e]));
  function expand(config, seen=new Set()) {
    const counts=Array(7).fill(0);
    const core=config.match(/\[([A-Za-z]+)\]/)?.[1];
    if(core && bySymbol.has(core) && !seen.has(core)){
      seen.add(core); const inner=expand(bySymbol.get(core).ElectronConfiguration||'',seen);
      inner.forEach((count,i)=>counts[i]=count);
    }
    for(const match of config.matchAll(/([1-7])[spdf](\d+)/g))counts[Number(match[1])-1]+=Number(match[2]);
    return counts;
  }
  return expand(element.ElectronConfiguration||'').filter((_,i,all)=>i<=all.findLastIndex(n=>n>0));
}
export function formatValue(value, unit='') {return value === null || value === undefined || value === '' ? 'Unavailable' : `${value}${unit ? ` ${unit}`:''}`;}

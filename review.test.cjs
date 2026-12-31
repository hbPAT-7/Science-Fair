const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const script = id => html.split('<script id="' + id + '">')[1].split('</script>')[0];
const d = vm.createContext({TextDecoder, Blob, DecompressionStream});
vm.runInContext(script('engine'), d);
const plain = v => JSON.parse(JSON.stringify(v));
const pair = ['Genomic Prediction','Laboratory Result'];
const full = ['Isolate ID','BioSample ID','Selected Antibiotic',...pair];
const scan = rows => d.inspectSources([{name:'Fixture',rows}]);
const single = rows => scan(rows).reports[0].result;

test('CSV handles preamble, quotes, blank prediction, commas and multiline notes', () => {
  const rows = d.parseTable('\uFEFFTitle\r\n\n\n\nGenomic Prediction,Laboratory Result,Notes\r\n,Resistant,"1, ""2""\n3"\r\nS,S,',',');
  assert.equal(rows[5][2],'1, "2"\n3');
  const x = single(rows);
  assert.equal(x.missing,1);
  assert.equal(x.primary.n,1);
  assert.equal(x.primary.fraction,1);
});
test('missing does not mean incorrect, and identical lab results trigger a warning',()=>{
  const s = single([pair,['','resistant'],['',' R '],['','']]);
  assert.equal(s.primary.fraction,null);
  assert.equal(d.percent(null),'—');
  assert.equal(s.missing,2);
  assert.match(d.caveat(s.primary,s.labCounts),/one lab outcome/);
  assert.match(d.conclusion(s),/one prediction column/);
});
test('an actual zero is displayed as zero',()=>{
  const s = single(d.parseTable('Genomic Prediction\tLaboratory Result\nS\tR\nR\tS','\t'));
  assert.equal(d.percent(s.primary.fraction),'0%');
  assert.deepEqual(plain(s.primary.table),{RR:0,RS:1,SR:1,SS:0});
});
test('all outcomes, invalid entries, blank labels and case differences',()=>{
  const s = single([pair,['R','resistant'],[' susceptible ','R'],['r','S'],['S','S'],['I','S'],['r','I'],['','S'],['S','']]);
  assert.deepEqual(plain(s.primary.table),{RR:1,RS:1,SR:1,SS:1});
  assert.equal(s.primary.fraction,0.5);
  assert.equal(s.missing,1);
  assert.equal(s.other,1);
  assert.equal(s.skipped.noLab,1);
  assert.equal(s.skipped.otherLab,1);
  assert.equal(s.total,8);
});
test('duplicate IDs removed in each group, including first occurrence, template ignored',()=>{
  const book = scan([full,['X','1','A','R','R'],['x','2','a','R','R'],['Y','3','A','S','S'],
    ['Z','3','A','S','S'],['','4','A','R','S'],['','','A'],['X','1','B','R','S'],['L','8','','S','R']]);
  assert.equal(book.reports.length,2);
  const s = book.reports[0].result;
  assert.equal(s.total,7);
  assert.equal(s.skipped.noID,1);
  assert.equal(s.skipped.outside,2);
  assert.equal(s.skipped.repeated,4);
  assert.equal(s.primary.n,0);
  assert.equal(book.reports[1].result.primary.n,1);
  assert.doesNotMatch(JSON.stringify(book),/"X"/);
});
test('paired comparison uses the intersection and keeps both directions of disagreement',()=>{
  const s = single([[...pair,'Prediction B'],['R','R','R'],['S','R','R'],['R','R','S'],['R','S','R'],['S','S',''],['','R','R']]);
  assert.equal(s.primary.n,5);
  const c = s.comparison;
  assert.equal(c.a.n,4); assert.equal(c.b.n,4);
  assert.deepEqual([c.both,c.onlyA,c.onlyB,c.neither],[1,1,1,1]);
  assert.equal(c.bMissing,1);
});
test('summary, grouped measurements and background notes never inflate the tracker',()=>{
  const x = d.inspectSources([
    {name:'A',rows:[pair,['S','S']]},
    {name:'B',rows:[['Laboratory Result','Count'],['Resistant','0'],['Susceptible','1']]},
    {name:'C',rows:[['Drug MIC (units)','Isolate count'],['0.5','4'],['1','3'],['Total','8']]},
    {name:'D',rows:[['Published study','Scope'],['Example (2020)','Review']]},
    {name:'E',rows:[['Non-study material']]},
    {name:'F',rows:[['Laboratory Result']]}
  ]);
  assert.equal(x.reports.length,1);
  assert.equal(x.reports[0].result.total,1);
  assert.equal(x.catalog[1].totals.S,1);
  assert.match(x.catalog[2].note,/7 observations.*Check/);
  assert.equal(x.catalog[3].references.length,1);
  assert.equal(x.catalog[4].kind,'Unrecognized');
  assert.equal(x.catalog[5].kind,'Incomplete records');
});
test('summary counts follow headings across all column orders and ignore shares',()=>{
  const columns=[' Laboratory  Result ','SHARE OF RECORDED RESULTS',' Count '];
  for (const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]) {
    const rows=[columns,['Resistant','50','1'],['Susceptible','50','1']]
      .map(row=>order.map(i=>row[i]));
    const summary=scan([['Resistant','999'],...rows]).catalog[0];
    assert.deepEqual(plain(summary.totals),{R:1,S:1});
  }
  const onlyShares=scan([columns.slice(0,2),['Resistant','1'],['Susceptible','0']]).catalog[0];
  assert.equal(onlyShares.kind,'Summary only');
  assert.equal(onlyShares.totals,undefined);
  assert.match(onlyShares.note,/count column/i);
  const ambiguous=scan([['Laboratory Result','Count','Count'],['Resistant','1','2'],
    ['Susceptible','1','2']]).catalog[0];
  assert.equal(ambiguous.totals,undefined);
});
test('S03: repeated outcomes invalidate the entire summary, even if counts agree',()=>{
  const header=['Laboratory Result','Count'];
  const first=[['Resistant','2'],['Susceptible','3']];
  for (const extra of [
    [['Resistant','8'],['Susceptible','2']],
    [['  SUSCEPTIBLE  ','3']],
    [['resistant','']],
    [['S','4']],
    [['R','2']]
  ]) {
    const book=scan([header,...first,[],...extra]);
    assert.equal(book.reports.length,0);
    const summary=book.catalog[0];
    assert.equal(summary.kind,'Summary only');
    assert.equal(summary.totals,undefined);
    assert.match(summary.note,/repeated|duplicate/i);
    assert.doesNotMatch(summary.note,/2 resistant and 3 susceptible/i);
  }
  const reordered=scan([['Count','Notes','Laboratory Result'],['0','','Susceptible'],
    ['2','','Resistant'],['9','',' resistant ']]).catalog[0];
  assert.equal(reordered.totals,undefined);
  assert.match(reordered.note,/resistant/i);
});

test('S03: unrelated rows, zero counts and separate summaries do not trigger duplicates',()=>{
  const rows=[['Laboratory Result','Count'],['Resistant','0'],[],['Other','1'],
    ['Other','1'],['Susceptible','3'],['Total','5']];
  const book=d.inspectSources([{name:'One',rows},{name:'Two',rows}]);
  for (const summary of book.catalog) assert.deepEqual(plain(summary.totals),{R:0,S:3});
});

test('S03: a second summary header cannot hide a block with a new column order',()=>{
  const header=['Laboratory Result','Count'];
  const again=[' COUNT ','Note','laboratory   result'];
  for (const rows of [
    [header,['Resistant','2'],['Susceptible','3'],[],again,['8','','Resistant'],['2','','Susceptible']],
    [header,['Resistant','2'],header,['Susceptible','3']],
    [header,['Resistant','2'],['Susceptible','3'],...Array(40).fill([]),again,['4','','Susceptible']]
  ]) {
    const summary=scan(rows).catalog[0];
    assert.equal(summary.totals,undefined);
    assert.match(summary.note,/repeated summary header/i);
  }
});

test('S04: same-named tables keep distinct labels and scores in import order',()=>{
  const good={name:'same.csv',rows:[pair,['R','R']]};
  const bad={name:'same.csv',rows:[pair,['S','R']]};
  const book=d.inspectSources([good,bad]);
  const names=plain(book.catalog.map(t=>t.name));
  assert.deepEqual(names,['same.csv (1)','same.csv (2)']);
  assert.deepEqual(plain(book.reports.map(r=>r.title)),names);
  assert.deepEqual(plain(book.reports.map(r=>r.result.primary.fraction)),[1,0]);
  assert.equal(good.name,'same.csv');
  assert.equal(bad.name,'same.csv');
  assert.equal(d.inspectSources([bad]).reports[0].title,'same.csv');
});

test('S04: numbering respects existing names and covers every group in a source',()=>{
  const rows=[[...pair,'Selected Antibiotic'],['R','R','Group A'],['R','S','Group B']];
  const book=d.inspectSources([
    {name:'Results  A',rows}, {name:'results a',rows},
    {name:'Results A (1)',rows:[['Note']]}, {name:'other.csv',rows:[pair,['S','S']]}
  ]);
  assert.deepEqual(plain(book.catalog.map(t=>t.name)),
    ['Results  A (2)','results a (3)','Results A (1)','other.csv']);
  assert.deepEqual(plain(book.reports.map(r=>r.title)),[
    'Results  A (2) · Group A','Results  A (2) · Group B',
    'results a (3) · Group A','results a (3) · Group B','other.csv'
  ]);
});

test('S04: a group title cannot collide with a real or numbered source name',()=>{
  const grouped=[[...pair,'Selected Antibiotic'],['R','R','Batch A']];
  const other=[pair,['R','S']];
  const book=d.inspectSources([
    {name:'Results',rows:grouped},
    {name:'Results · Batch A',rows:other},
    {name:'Results (1) · Batch A',rows:other}
  ]);
  const titles=plain(book.reports.map(r=>r.title));
  assert.equal(new Set(titles).size,3);
  assert.equal(titles[0],book.catalog[0].name+' · Batch A');
  assert.equal(titles[1],book.catalog[1].name);
  assert.equal(titles[2],'Results (1) · Batch A');
  assert.deepEqual(plain(book.reports.map(r=>r.result.primary.fraction)),[1,0,0]);
});

test('NCBI-style report counts tests in scope without matching IDs or inferring results',()=>{
  const rows = [['Scientific name','Antibiotic','Resistance phenotype','Example ID'],
    ['Escherichia coli','Ciprofloxacin','R','private'],
    ['Escherichia coli','Ciprofloxacin','Intermediate','private'],
    ['Escherichia coli','Ciprofloxacin','','private'],
    ['Other species','Ciprofloxacin','S','private'],
    ['Escherichia coli','Other','S','private']];
  const x = scan(rows);
  assert.equal(x.reports.length,0);
  assert.deepEqual(plain(x.catalog[0].tests),{rows:5,scope:3,R:1,S:0,other:1,missing:1});
  assert.doesNotMatch(JSON.stringify(x),/private/);
});
test('bad input is caught before scoring',async()=>{
  assert.throws(()=>d.parseTable('"unclosed',','),/incomplete/);
  assert.throws(()=>d.parseTable('  ',','),/Choose/);
  assert.equal(scan([[...pair,pair[0]],['R','R','R']]).catalog[0].kind,'Check table');
  assert.equal(scan([pair,pair]).catalog[0].kind,'Check table');
  assert.equal(scan([full,['Foo','Bar','','R','S']]).reports.length,0);
  await assert.rejects(d.readWorkbook(new ArrayBuffer(4)),/Invalid/);
});
test('public source figures remain separate from counts',()=>{
  const summary=vm.runInContext('trend(surveillance)',d);
  assert.equal(summary.difference,14.1);
  assert.equal(summary.rows.length,11);
  assert.equal(summary.rows[0][2],3);
  assert.equal(summary.rows[10][2],17.1);
});
test('PubMed requests only use fixed terms and validated public IDs', async()=>{
  const requests=[];
  const answer=await d.lookupPapers(async url=>{
    requests.push(url);
    return requests.length===1 ? {esearchresult:{idlist:['55']}} : {result:{55:{title:'Fake title',pubdate:'2010'}}};
  },ms=>assert.ok(ms>=350));
  assert.equal(answer[0][3],'https://pubmed.ncbi.nlm.nih.gov/55/');
  assert.match(requests[0],/^https:\/\/eutils.ncbi.nlm.nih.gov\/entrez\/eutils\/esearch/);
  assert.ok(requests[1].endsWith('&id=55'));
  await assert.rejects(d.lookupPapers(async()=>({esearchresult:{idlist:['bad&input']}})),/Invalid/);
  assert.equal((await d.lookupPapers(async()=>({esearchresult:{idlist:[]}}))).length,0);
});
function reviewPage() {
  class Element {
    constructor() { this.style={setProperty(){}}; this.classList={toggle(){}}; this.children=[]; }
    append(n){this.children.push(n);}
    replaceChildren(){this.children=[];}
    focus(){}
  }
  const ids = Object.fromEntries([...html.matchAll(/\sid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  ids.snapshot.textContent='null';
  const document={getElementById:k=>ids[k],createElement:()=>new Element()};
  const ctx=vm.createContext({document});
  vm.runInContext(script('engine'),ctx); vm.runInContext(script('ui'),ctx);
  return {ids,ctx};
}

test('UI state, downloads and imported labels in a minimal DOM',()=>{
  const {ids,ctx}=reviewPage();
  assert.equal(ids.plot.children.length,11);
  ids.demo.onclick();
  assert.equal(ids.npairs.textContent,'5');
  assert.equal(ids.rate.textContent,'60%');
  assert.equal(ids.comparison.hidden,false);
  ids.update.onclick();
  ids.paste.value='Genomic Prediction\tLaboratory Result\n\tR\n\tR';
  ids.analyze.onclick();
  assert.equal(ids.rate.textContent,'—');
  assert.equal(ids.comparison.hidden,true);
  assert.equal(ids.nlab.textContent,'2');
  const summary = vm.runInContext('exportSummary(current,[])',ctx);
  assert.match(summary,/"Pairs","0"/);
  const tracker={name:'Tracker',rows:[pair,['R','R'],['S','S']]};
  const check=rows=>{
    ctx.display(ctx.inspectSources([tracker,{name:'Totals',rows}]),'Review');
    return ids.consistency.textContent;
  };
  assert.match(check([['Laboratory Result','Share of recorded results','Count'],
    ['Resistant','50','1'],['Susceptible','50','1']]),/counts match/);
  assert.match(check([['Count','Laboratory Result'],['5','Resistant'],['8','Susceptible']]),
    /counts differ/);
  assert.equal(check([['Laboratory Result','Share of recorded results'],
    ['Resistant','1'],['Susceptible','1']]),'');
  assert.equal(ids.npairs.textContent,'2');
  assert.match(ctx.csvCell('=x'),/^"'=/);
  ids.clear.onclick();
  assert.equal(ids.report.hidden,true);
  assert.equal(ids.loader.hidden,false);
});

test('S03: ambiguous counts stay out of tracker comparisons and the exported summary',()=>{
  const {ids,ctx}=reviewPage();
  const tracker={name:'Records',rows:[pair,['R','R'],['S','S']]};
  const valid={name:'Single',rows:[['Laboratory Result','Count'],['Resistant','1'],['Susceptible','1']]};
  const repeated={name:'Repeated',rows:[...valid.rows,['Resistant','8'],['Susceptible','2']]};
  for (const tables of [[tracker,repeated],[tracker,valid,repeated]]) {
    ctx.display(ctx.inspectSources(tables),'Imported');
    assert.equal(ids.consistency.textContent,'');
    assert.equal(ids.rate.textContent,'100%');
    assert.equal(ids.npairs.textContent,'2');
    const note=ids.catalog.children.at(-1).children[1].textContent;
    assert.match(note,/Repeated Resistant row/);
    const csv=ctx.parseTable(vm.runInContext('exportSummary(current,[])',ctx),',');
    const row=csv.find(r=>r[0]==='Repeated');
    assert.equal(row[2],note);
    assert.doesNotMatch(row[2],/1 resistant and 1 susceptible/);
  }
  ctx.display(ctx.inspectSources([tracker,valid]),'Corrected');
  assert.match(ids.consistency.textContent,/counts match/);
});

test('S04: file selection, group switching and CSV rows keep the same source and score',async()=>{
  const {ids,ctx}=reviewPage();
  const file = row => {
    const text = 'Genomic Prediction,Laboratory Result\n' + row;
    return {name:'same.csv',size:text.length,text:async()=>text};
  };
  const choose = files => ids.file.onchange({target:{files}});
  await choose([file('R,R'),file('R,S')]);
  const names=['same.csv (1)','same.csv (2)'];
  assert.deepEqual(ids.catalog.children.map(item=>item.children[0].children[0].textContent),names);
  assert.deepEqual(ids.group.children.map(option=>option.textContent),names);
  for (const i of [0,1,0]) {
    ids.group.value=String(i);
    ids.group.onchange();
    assert.ok(ids.conclusion.textContent.startsWith(names[i]+' — '));
    assert.equal(ids.rate.textContent,i===0?'100%':'0%');
  }
  const csv=ctx.parseTable(vm.runInContext('exportSummary(current,[])',ctx),',');
  const entries=key=>plain(csv.filter(row=>row[1]===key).map(row=>[row[0],row[2]]));
  assert.deepEqual(entries('Agreement'),[[names[0],'100%'],[names[1],'0%']]);
  assert.deepEqual(entries('Result columns').map(([name])=>name),names);
  await choose([file('S,R')]);
  assert.equal(ids.group.children[0].textContent,'same.csv');
  assert.equal(ids.groupBox.hidden,true);
  assert.equal(ids.rate.textContent,'0%');
});

test('S05: show the workbook and tab together in the review, menu and group result',async()=>{
  const {ids,ctx}=reviewPage();
  const rows=[[...pair,'Selected Antibiotic'],['R','R','Group A'],['R','S','Group B']];
  ctx.readWorkbook=async()=>[{name:'Results',rows},{name:'Notes',rows:[['Published Study']]}];
  const workbook={name:'Review 2026.XLSX',size:10,arrayBuffer:async()=>new ArrayBuffer(10)};
  await ids.file.onchange({target:{files:[workbook]}});
  const labels=ids.catalog.children.map(item=>item.children[0].children[0].textContent);
  assert.deepEqual(labels,['Review 2026.XLSX [Results]','Review 2026.XLSX [Notes]']);
  assert.deepEqual(ids.group.children.map(o=>o.textContent),
    ['Review 2026.XLSX [Results] · Group A','Review 2026.XLSX [Results] · Group B']);
  ids.group.value='1';
  ids.group.onchange();
  assert.ok(ids.conclusion.textContent.startsWith('Review 2026.XLSX [Results] · Group B'));
  assert.equal(ids.rate.textContent,'0%');
});

test('S05: CSV rows keep the workbook source separate from a file named like its tab',async()=>{
  const {ids,ctx}=reviewPage();
  const name='Trial, "A".xlsx';
  ctx.readWorkbook=async()=>[{name:'same.csv',rows:[pair,['R','R']]}];
  const workbook={name,size:10,arrayBuffer:async()=>new ArrayBuffer(10)};
  const csv={name:'same.csv',size:50,text:async()=>pair.join(',')+'\nR,S'};
  const download=()=>ctx.parseTable(vm.runInContext('exportSummary(current,[])',ctx),',');
  for (const files of [[workbook,csv],[csv,workbook]]) {
    await ids.file.onchange({target:{files}});
    const exported=download();
    const names=files.map(file=>file===workbook ? name+' [same.csv]' : csv.name);
    assert.deepEqual(plain(exported.filter(row=>row[1]==='Result columns').map(row=>row[0])),names);
    const scores=plain(exported.filter(row=>row[1]==='Agreement').map(row=>[row[0],row[2]]));
    assert.deepEqual(scores,files.map((file,i)=>[names[i],file===workbook?'100%':'0%']));
    assert.deepEqual(ids.group.children.map(option=>option.textContent),names);
  }
  await ids.file.onchange({target:{files:[csv]}});
  assert.equal(ids.group.children[0].textContent,'same.csv');
  assert.equal(download().some(row=>row[0].includes(name)),false);
});

test('S06: export each listed study under its source and keep the background count',()=>{
  const {ctx}=reviewPage();
  const book=ctx.inspectSources([
    {name:'Notes',rows:[['Published Study','Notes'],['Smith (2020)','Private remark'],
      ['Undated draft'],['Lee, "Example" (2021)','Personal note']]},
    {name:'Other',rows:[['Published Study'],['Author (1999)']]},
    {name:'Empty',rows:[['Published Study']]}
  ]);
  const raw=ctx.exportSummary(book,[]);
  const rows=ctx.parseTable(raw,',');
  assert.deepEqual(plain(rows[0]),['Source','Measure','Result','Reference']);
  assert.deepEqual(plain(rows.filter(r=>r[1]==='Study citation')),[
    ['Notes','Study citation','','Smith (2020)'],
    ['Notes','Study citation','','Lee, "Example" (2021)'],
    ['Other','Study citation','','Author (1999)']
  ]);
  assert.match(rows.find(r=>r[0]==='Notes' && r[1]==='Background')[2],/^2 study references\./);
  assert.doesNotMatch(raw,/Private remark|Personal note|Undated draft/);
});

test('S06: preserve the full citation and escape formula-like text in the CSV',()=>{
  const {ctx}=reviewPage();
  const long='García, A. (2021). '+ 'An extended title '.repeat(6)+'\n"Part two" — pp. 12–17.';
  const formula='=Example (2022)';
  const book=ctx.inspectSources([{name:'Background',rows:[['Published Study'],[long],[formula]]}]);
  const rows=ctx.parseTable(ctx.exportSummary(book,[]),',');
  const citations=plain(rows.filter(r=>r[1]==='Study citation').map(r=>r[3]));
  assert.deepEqual(citations,[long,"'"+formula]);
  assert.deepEqual(plain(book.catalog[0].references),[long,formula]);
});

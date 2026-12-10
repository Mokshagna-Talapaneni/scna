/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');const assert=require('node:assert/strict');const {load}=require('./load-ts.cjs');const {NextRequest}=require('next/server');const {renderToStaticMarkup}=require('react-dom/server');
const dates=load('src/lib/date-range.ts');
test('compact date input accepts MM/DD/YYYY and preserves partial typing',()=>{
 assert.equal(dates.parseDateInput('12052026'),'2026-12-05');assert.equal(dates.parseDateInput('12/05/2026'),'2026-12-05');assert.equal(dates.dateInputValue('2026-12-05'),'12/05/2026');assert.equal(dates.parseDateInput('123'),'12/3');assert.equal(dates.parseDateInput(''),'');
 assert.ok(dates.filterDateError('02/30/2026',''));assert.ok(dates.filterDateError('2026-12-06','2026-12-05'));assert.equal(dates.filterDateError('','2026-12-05'),'');
});
test('timestamp ranges include the whole final study-local day',()=>{
 const range=dates.apiDateRange('2026-12-04','2026-12-05','America/Phoenix');assert.equal(range.gte.toISOString(),'2026-12-04T07:00:00.000Z');assert.equal(range.lt.toISOString(),'2026-12-06T07:00:00.000Z');
 const calendar=dates.apiDateRange('2026-12-04','2026-12-05','America/Phoenix',true);assert.equal(calendar.gte.toISOString(),'2026-12-04T00:00:00.000Z');assert.equal(calendar.lt.toISOString(),'2026-12-06T00:00:00.000Z');
 for(const [start,end] of [['bad',''],['2026-02-30',''],['2026-12-05','2026-12-04']])assert.throws(()=>dates.apiDateRange(start,end,'America/Phoenix'));
});
test('date filters render two text inputs, not six DOB dropdowns',()=>{
 const React=require('react');const {DateRangeFilter}=load('src/components/DateRangeFilter.tsx');const html=renderToStaticMarkup(React.createElement(DateRangeFilter,{start:'',end:'',onStartChange(){},onEndChange(){}}));
 assert.equal((html.match(/<input/g)||[]).length,2);assert.doesNotMatch(html,/<select/);assert.match(html,/Clear dates/);assert.match(html,/MM\/DD\/YYYY/);
});
test('all instruction images use the shared constrained frame',()=>{
 const React=require('react');const {INSTRUCTION_STEPS}=load('src/lib/instruction-steps.tsx');const {InstructionStepContent}=load('src/components/InstructionStepContent.tsx');assert.equal(INSTRUCTION_STEPS.length,11);
 for(const step of INSTRUCTION_STEPS){const html=renderToStaticMarkup(React.createElement(InstructionStepContent,{step}));assert.match(html,/instructions-image-frame/);assert.match(html,/data-nimg="fill"/);assert.ok(step.image.startsWith('/tdcs/'));}
});
for(const area of ['activity','surveys','chatlogs'])test(`${area} API rejects invalid ranges before querying patient data`,async()=>{
 let queried=false;const route=load(`src/app/api/admin/${area}/route.ts`,{'src/lib/admin-access.ts':{ALL_ADMIN_ROLES:[],withAdmin:(_roles,_action,handler)=>handler},'src/lib/patientCode.ts':{getStudyTimezone:async()=> 'America/Phoenix'},'src/lib/db.ts':{prisma:{codeAssignment:{findMany:async()=>{queried=true;}},surveyResponse:{findMany:async()=>{queried=true;}},chatLog:{findMany:async()=>{queried=true;}}}}});
 const response=await route.GET(new NextRequest(`https://example.test/api/admin/${area}?start=2026-02-30`),{});assert.equal(response.status,400);assert.equal(queried,false);
});

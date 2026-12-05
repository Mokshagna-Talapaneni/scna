/* eslint-disable @typescript-eslint/no-require-imports */
const {test}=require('node:test');const assert=require('node:assert/strict');const {NextRequest}=require('next/server');const {load}=require('./load-ts.cjs');
const progress=load('src/lib/patient-progress.ts');
const base={status:'ACTIVE',consents:[],preTreatmentSurvey:null};
test('resume is derived only from saved milestones, never survey defaults',()=>{
 assert.equal(progress.patientResumePath(base),'/consent');
 const study={...base,consents:[{kind:'STUDY',choice:true}]};assert.equal(progress.patientResumePath(study),'/video-recording-start');
 const camera={...study,consents:[...study.consents,{kind:'VIDEO',choice:false}]};assert.equal(progress.patientResumePath(camera),'/before-treatment-survey');
 const pre={...camera,preTreatmentSurvey:{kssScore:9}};assert.equal(progress.patientResumePath(pre),'/instructions');
 assert.equal(progress.patientResumePath({...pre,instructionsCompletedAt:new Date()}),'/survey');
 assert.equal(progress.patientResumePath({...pre,status:'REDEEMED'}),'/exit');
});
test('instruction step bounds and progression are enforced',()=>{
 assert.equal(progress.validInstructionTransition(0,1),true);assert.equal(progress.validInstructionTransition(3,2),true);assert.equal(progress.validInstructionTransition(0,9),true);
 for(const step of [-1,11,1.5,'1',null,10])assert.equal(progress.validInstructionTransition(0,step),false);
});
test('adherence counts only explicitly planned past days as missed',()=>{
 const {adherenceSummary}=load('src/lib/adherence.ts');
 const sessions=[{assignedFor:new Date('2026-12-01'),status:'REDEEMED',sessionStartedAt:new Date('2026-12-01T18:00Z'),sessionCompletedAt:new Date('2026-12-01T18:30Z')}];
 const plans=['2026-12-01','2026-12-02','2026-12-03','2026-12-04'].map(date=>({plannedFor:new Date(date)}));
 const result=adherenceSummary(sessions,plans,'America/Phoenix',new Date('2026-12-03T20:00Z'));
 assert.equal(result.completed,1);assert.equal(result.expected,3);assert.equal(result.completedExpected,1);assert.deepEqual(result.missedDates,['2026-12-02']);assert.equal(result.averageMinutes,30);assert.equal(result.upcoming,1);
 assert.equal(adherenceSummary(sessions,[],'America/Phoenix').expected,null);
});
test('study-day summary uses Phoenix midnight and excludes the next day',()=>{
 const {studyDayRange}=load('src/lib/study-time.ts');const range=studyDayRange(new Date('2026-12-04T06:00Z'),'America/Phoenix');
 assert.equal(range.gte.toISOString(),'2026-12-03T07:00:00.000Z');assert.equal(range.lt.toISOString(),'2026-12-04T07:00:00.000Z');
});
function access(role){const session=role?{adminRecordId:'fake-admin',email:'fake@example.test',role,iat:Math.floor(Date.now()/1000)-1,exp:Math.floor(Date.now()/1000)+500}:null;
 return {'src/lib/auth.ts':{getAdminSessionFromCookies:()=>session},'src/lib/db.ts':{prisma:{adminUser:{findUnique:async()=>session},auditLog:{create:async()=>{}}}},'src/lib/patientCode.ts':{getStudyTimezone:async()=> 'America/Phoenix'}};}
test('global search requires a live staff session and returns only bounded ID results',async()=>{
 for(const role of [null,'SUB_ADMIN','ADMIN']){let args;const mocks=access(role);mocks['src/lib/db.ts'].prisma.patient={findMany:async(input)=>{args=input;return [{id:'fake',patientId:'SL01',status:'ACTIVE'}];}};
 const route=load('src/app/api/admin/search/route.ts',mocks);const result=await route.GET(new NextRequest('https://example.test/api/admin/search?q=sl01'),{});
 assert.equal(result.status,role?200:401);if(role){assert.equal(args.take,8);assert.deepEqual(args.select,{id:true,patientId:true,status:true});assert.equal(args.where.patientId.mode,'insensitive');}}
});
test('SUB_ADMIN cannot change planned study dates',async()=>{
 const route=load('src/app/api/admin/patients/[id]/schedule/route.ts',access('SUB_ADMIN'));
 for(const method of ['POST','DELETE'])assert.equal((await route[method](new NextRequest('https://example.test/api/admin/patients/fake/schedule',{method,body:JSON.stringify({date:'2026-12-05'})}),{params:Promise.resolve({id:'fake'})})).status,403);
});
test('instruction progress is saved and FINISH requires the last step',async()=>{
 let current={id:'fake-session',patientId:'fake-patient',status:'ACTIVE',instructionStep:0,sessionStartedAt:new Date(),stimulationStartedAt:null,instructionsCompletedAt:null,consents:[{kind:'STUDY',choice:true},{kind:'VIDEO',choice:false}],preTreatmentSurvey:{kssScore:4}};
 class AccessError extends Error{constructor(status,message){super(message);this.status=status;}}
 const route=load('src/app/api/patient/session/route.ts',{
 'src/lib/consent.ts':{consentNotConfigured:()=>false},'src/lib/patient-access.ts':{requirePatient:async()=>({session:{patientRecordId:'fake-patient',codeAssignmentId:'fake-session'},assignment:current}),PatientAccessError:AccessError,patientError:(e)=>Response.json({error:e.message},{status:e.status||500})},
 'src/lib/patientCode.ts':{lockPatient:async()=>{}},'src/lib/db.ts':{prisma:{$transaction:async(fn)=>fn({codeAssignment:{findUnique:async()=>current,update:async({data})=>{current={...current,...data};}}})}},
 });
 const post=body=>route.POST(new NextRequest('https://example.test/api/patient/session',{method:'POST',body:JSON.stringify(body)}));
 assert.equal((await post({event:'FINISH'})).status,409);
 assert.equal((await post({event:'STEP',step:1})).status,200);assert.equal(current.instructionStep,1);
 assert.equal((await post({event:'STEP',step:10})).status,409);
 assert.equal((await post({event:'STEP',step:9})).status,200);assert.ok(current.stimulationStartedAt instanceof Date);
 assert.equal((await post({event:'STEP',step:10})).status,200);assert.equal((await post({event:'FINISH'})).status,200);
 assert.ok(current.instructionsCompletedAt instanceof Date);
});
test('upload preparation uses a retry identifier and does not duplicate the recording',async()=>{
 let creates=0,record=null;
 const route=load('src/app/api/patient/recordings/route.ts',{
 'src/lib/patient-access.ts':{requirePatient:async()=>({session:{patientRecordId:'fake-patient',codeAssignmentId:'fake-session'},assignment:{id:'fake-session',status:'ACTIVE',consents:[{kind:'VIDEO',choice:true}]}}),patientError:()=>Response.json({},{status:500})},
 'src/lib/db.ts':{prisma:{videoRecording:{upsert:async({create,update,where})=>{assert.deepEqual(update,{});assert.ok(where.uploadRequestId);if(!record){creates++;record={id:'fake-recording',...create};}return record;}}}},
 });
 const body={status:'PENDING',uploadRequestId:'00000000-0000-4000-8000-000000000001',startedAt:'2026-01-01T10:00:00Z',endedAt:'2026-01-01T10:30:00Z'};
 for(let i=0;i<2;i++)assert.equal((await route.POST(new NextRequest('https://example.test/api/patient/recordings',{method:'POST',body:JSON.stringify(body)}))).status,200);
 assert.equal(creates,1);
});
test('core text and action color pairs meet 4.5:1 contrast',()=>{
 const luminance=hex=>{const c=hex.match(/\w\w/g).map(h=>parseInt(h,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
 for(const [fg,bg] of [['2D3748','FFFFFF'],['4A5568','F0F4F8'],['FFFFFF','0F766E'],['071B19','0D9488'],['276749','F0FFF4'],['9B2C2C','FFF5F5'],['FFFFFF','2C5282'],['E2E8F0','0F2137'],['704414','FFF9ED']]){const a=luminance(fg),b=luminance(bg);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,`${fg} on ${bg}`);}
});

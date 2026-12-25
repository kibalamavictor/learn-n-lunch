const {test}=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs"),vm=require("node:vm");
const {render,keys}=require("./render-newsletter");
const {renderNewsletter}=require("./lib/partials");
function fixture(){return Object.fromEntries([...keys,"subject"].map(k=>[k,k.endsWith("_url")||k==="feature_image"?"https://example.org/story":"Example & <text>"]));}
test("template escapes content and retains real Sender unsubscribe tag",()=>{
  let r=render(fixture()); assert.match(r.html,/Example &amp; &lt;text&gt;/);assert.match(r.html,/href="{{unsubscribe_link}}"/);assert.equal([...r.html.matchAll(/{{\w+}}/g)].length,1);
});
test("missing address and insecure link rejected",()=>{assert.throws(()=>render({...fixture(),postal_address:""}));assert.throws(()=>render({...fixture(),feature_url:"javascript:alert(1)"}));});
test("footer fails closed, verified URL is a link",()=>{
  const newsletter={heading:"Campus Update",intro:"News"};
  assert.match(renderNewsletter({site:{newsletter}}),/opening soon/);
  assert.doesNotMatch(renderNewsletter({site:{newsletter:{...newsletter,signupUrl:"javascript:alert(1)",signupVerified:true}}}),/<a /);
  assert.doesNotMatch(renderNewsletter({site:{newsletter:{...newsletter,signupUrl:"https://example.org/signup"}}}),/<a /);
  assert.match(renderNewsletter({site:{newsletter:{...newsletter,signupUrl:"https://example.org/signup",signupVerified:true}}}),/href="https:\/\/example.org\/signup"/);
});
test("verified signup renders report-style accessible dialog, lazy isolated form and fallback",()=>{
  const newsletter={heading:"Campus Update",signupUrl:"https://stats.sender.net/forms/bk5RBX/view",signupVerified:true};
  const html=renderNewsletter({site:{newsletter},depth:1});
  assert.match(html,/<dialog class="lnl-dl-modal lnl-news-modal"/);
  assert.match(html,/aria-labelledby="lnl-news-signup-title"/);
  assert.match(html,/data-news-open/);
  assert.match(html,/data-news-frame data-src="https:\/\/stats.sender.net\/forms\/bk5RBX\/view"/);
  assert.doesNotMatch(html,/<iframe[^>]*\ssrc=/);
  assert.doesNotMatch(html,/Trouble with the form|Open the subscription form|lnl-news-modal__logo/);
  assert.doesNotMatch(renderNewsletter({site:{newsletter:{...newsletter,signupVerified:false}}}),/<dialog/);
});
function signupHarness(saveData=false) {
  const handlers={};
  const listeners=(prefix)=>({addEventListener:(name, fn)=>{handlers[prefix+name]=fn;}});
  let loads=0, opens=0, ready=false, focused=false, disconnected=false;
  const frame={...listeners("frame"),dataset:{src:"https://stats.sender.net/forms/bk5RBX/view"},set src(value){loads++;assert.equal(value,this.dataset.src);}};
  const embed={classList:{add:(name)=>{assert.equal(name,"is-loaded");ready=true;}},removeAttribute:(name)=>assert.equal(name,"aria-busy")};
  const status={hidden:false};
  const link={...listeners("link"),focus:()=>{focused=true;}};
  const dialog={...listeners("dialog"),showModal:()=>{opens++;},querySelector:(key)=>({"[data-news-frame]":frame,"[data-news-embed]":embed,"[data-news-loading]":status,"[data-news-close]":listeners("close")}[key])};
  const section={};
  let intersection;
  class IntersectionObserver {constructor(cb, opts){intersection=cb;assert.equal(opts.rootMargin,"1800px 0px");}observe(el){assert.equal(el,section);}disconnect(){disconnected=true;}}
  const context={document:{querySelector:(key)=>key==="#lnl-news-signup"?dialog:section,querySelectorAll:()=>[link]},navigator:{connection:{saveData}},window:{IntersectionObserver},IntersectionObserver};
  vm.runInNewContext(fs.readFileSync(__dirname+"/../js/newsletter.js","utf8"),context);
  return {handlers,intersect:(visible)=>intersection?.([{isIntersecting:visible}]),state:()=>({loads,opens,ready,hidden:status.hidden,focused,disconnected}),hasObserver:()=>!!intersection};
}
test("newsletter form warms on approaching footer and never reloads on open",()=>{
  const h=signupHarness();
  assert.equal(h.state().loads,0);
  h.intersect(false);assert.equal(h.state().loads,0);
  h.intersect(true);assert.equal(h.state().loads,1);assert.equal(h.state().disconnected,true);
  h.handlers.frameload();
  assert.equal(h.state().ready,true);assert.equal(h.state().hidden,true);
  h.handlers.linkpointerenter();h.handlers.linkfocus();
  h.handlers.linkclick({button:0,preventDefault(){}});
  assert.equal(h.state().opens,1);assert.equal(h.state().loads,1);
  h.handlers.dialogclose();assert.equal(h.state().focused,true);
});
test("newsletter respects Save-Data and still opens immediately on click",()=>{
  const h=signupHarness(true);
  assert.equal(h.hasObserver(),false);assert.equal(h.handlers.linkpointerenter,undefined);
  h.handlers.linkclick({button:0,preventDefault(){}});
  assert.equal(h.state().loads,1);assert.equal(h.state().opens,1);
});
function sandbox(pages=[]){
  const c=vm.createContext({console,PropertiesService:{getScriptProperties:()=>({getProperty:k=>({SENDER_API_TOKEN:"test",SENDER_GROUP_ID:"group"}[k])})},UrlFetchApp:{fetch:()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(pages.shift())})}});
  vm.runInContext(fs.readFileSync(__dirname+"/newsletter.gs","utf8"),c);return c;
}
test("master preserves original header mapping and detects duplicate, invalid",()=>{
  let c=sandbox();
  let sheet={getLastRow:()=>4,getDataRange:()=>({getValues:()=>[["email","full_name","institution","source"],["test@example.org","Test","University","Source"],["TEST@example.org","Duplicate","",""],["invalid","","",""]]})};
  let m=c.readMaster_({getSheetByName:()=>sheet},false);assert.equal(m.rows.length,1);assert.equal(m.duplicates,1);assert.equal(m.invalid,1);assert.throws(()=>c.assertClean_(m));assert.equal(c.email_("=test@example.org"),"");
  assert.equal(typeof c.doGet,"undefined");assert.equal(typeof c.doPost,"undefined");
});
test("Sender pagination complete, duplicates and partial responses fail closed",()=>{
  const s={id:"abc",email:"test@example.org",status:{email:"active"}};
  const p=(n,data,total=2)=>({data,meta:{current_page:n,last_page:2,total}});
  assert.equal(sandbox([p(1,[s]),p(2,[{...s,id:"def",email:"other@example.org"}])]).getSenderGroup_().length,2);
  assert.throws(()=>sandbox([p(1,[s]),p(2,[s])]).getSenderGroup_());
  assert.throws(()=>sandbox([p(1,[s]),p(2,[])]).getSenderGroup_());
  assert.throws(()=>sandbox([{data:[s]}]).getSenderGroup_());
});

test("suppressed and disputed contacts never reactivate automatically",()=>{
  const c=sandbox();
  for(const old of ["suppressed","review"]) assert.notEqual(c.nextSubscriptionStatus_(old,"confirmed","active",true),"active");
  assert.equal(c.nextSubscriptionStatus_("suppressed","confirmed","active",true),"suppressed");
  assert.equal(c.nextSubscriptionStatus_("active","confirmed","unsubscribed",true),"suppressed");
  assert.equal(c.nextSubscriptionStatus_("active","confirmed","active",false),"review");
  assert.equal(c.nextSubscriptionStatus_("eligible","confirmed","active",true),"active");
  assert.equal(c.nextSubscriptionStatus_("eligible","unknown","active",true),"review");
});
test("provider duplicate IDs across different addresses fail closed",()=>{
  const p={data:[{id:"abc",email:"a@example.org",status:{email:"active"}},{id:"abc",email:"b@example.org",status:{email:"active"}}],meta:{current_page:1,last_page:1,total:2}};
  assert.throws(()=>sandbox([p]).getSenderGroup_());
});
test("sync retains an unsubscribe hold through repeat refresh and provider ID replacement",()=>{
  const c=sandbox();
  let data=[...c.LEGACY_HEADERS,...c.OPS_HEADERS];
  let row=Array.from(data,()=> "");
  const map=Object.fromEntries(data.map((v,i)=>[v,i]));
  for(const [k,v] of Object.entries({email:"old@example.org",consent_status:"confirmed",subscription_status:"active",sender_id:"old123",sender_status:"active"})) row[map[k]]=v;
  let rows=[{num:2,email:"old@example.org",row}];
  let provider=[{email:"old@example.org",id:"old123",status:"unsubscribed"}];
  c.locked_=fn=>fn(); c.workbook_=()=>({}); c.readMaster_=()=>({rows,headers:data,map,invalid:0,duplicates:0}); c.getSenderGroup_=()=>provider;
  c.props_=()=>({getProperty:()=>""});
  c.batchPut_=(_,updates)=>updates.forEach(([e,fields])=>Object.entries(fields).forEach(([k,v])=>e.row[map[k]]=v));
  c.log_=()=>{};
  c.syncSenderGroup();
  assert.equal(row[map.subscription_status],"suppressed");
  provider=[{email:"old@example.org",id:"new456",status:"active"}];
  c.syncSenderGroup();c.syncSenderGroup();
  assert.equal(row[map.subscription_status],"suppressed");
  assert.equal(row[map.sender_id],"old123");
});

const {renderSpecial,purposes,common}=require('./render-special-newsletter');
for(const [type,purpose] of Object.entries(purposes)){
  test(type+' template validates required content and preserves unsubscribe',()=>{
    const data={type,...Object.fromEntries([...common,...Object.keys(purpose.fields)].map(k=>[k,k==='cta_url'?'https://example.org/approved':'Approved & <content>']))};
    const result=renderSpecial(data);
    assert.match(result.html,/Approved &amp; &lt;content&gt;/);
    assert.match(result.html,/href="{{unsubscribe_link}}"/);
    assert.equal([...result.html.matchAll(/{{\w+}}/g)].length,1);
    assert.match(result.plain,/Unsubscribe: {{unsubscribe_link}}/);
    for(const k of Object.keys(purpose.fields)) assert.throws(()=>renderSpecial({...data,[k]:''}));
    assert.throws(()=>renderSpecial({...data,cta_url:'javascript:alert(1)'}));
    assert.throws(()=>renderSpecial({...data,postal_address:'TBD'}));
    assert.throws(()=>renderSpecial({...data,headline:'{{unfilled}}'}));
  });
}
test('special newsletter rejects unknown types, header injection and incomplete starters',()=>{
  assert.throws(()=>renderSpecial({type:'__proto__'}));
  for(const type of Object.keys(purposes)) assert.throws(()=>renderSpecial(JSON.parse(fs.readFileSync(__dirname+'/../docs/newsletter/starters/'+type+'.json','utf8'))));
  const type='event';
  const input={type,...Object.fromEntries([...common,...Object.keys(purposes[type].fields)].map(k=>[k,k==='cta_url'?'https://example.org/approved':'Approved']))};
  assert.throws(()=>renderSpecial({...input,subject:'Title\nBcc: test@example.org'}));
  assert.throws(()=>renderSpecial({...input,cta_url:'https://name:password@example.org/'}));
});

const {preferenceDecision}=require('./newsletter-preferences');
const active={consent_status:'confirmed',subscription_status:'active',sender_status:'active',sender_id:'test',in_main_group:true};
const prefs={sender_id:'test',verification_status:'verified',action_status:'applied',has_unresolved_request:false,frequency:'monthly_plus_selected_alerts',topics:['research']};
const digest={kind:'monthly_digest'}, research={kind:'special_alert',topic:'research'}, event={kind:'special_alert',topic:'events'};
test('preference selection never overrides suppression, uncertainty or changed ID',()=>{
  for(const x of [{subscription_status:'suppressed'},{sender_status:'unsubscribed'},{consent_status:'unknown'},{in_main_group:false},{sender_id:''}])
    assert.equal(preferenceDecision({...active,...x},prefs,research),'hold_subscription');
  for(const x of [{sender_id:'other'},{verification_status:'pending'},{action_status:'received'},{has_unresolved_request:true}])
    assert.equal(preferenceDecision(active,{...prefs,...x},research),'hold_preference');
});
test('only verified selected topics permit special alerts; monthly only and unknown preferences exclude alerts',()=>{
  assert.equal(preferenceDecision(active,null,digest),'eligible_for_review');
  assert.equal(preferenceDecision(active,null,research),'hold_no_preference');
  assert.equal(preferenceDecision(active,prefs,research),'eligible_for_review');
  assert.equal(preferenceDecision(active,prefs,event),'hold_preference');
  assert.equal(preferenceDecision(active,{...prefs,frequency:'monthly_only'},research),'hold_preference');
  assert.equal(preferenceDecision(active,{...prefs,frequency:'monthly_only'},digest),'eligible_for_review');
  assert.equal(preferenceDecision(active,{...prefs,topics:['research','research']},research),'hold_preference');
  assert.equal(preferenceDecision(active,prefs,{kind:'special_alert',topic:'unknown'}),'hold_campaign');
});
test('all source emails retain unsubscribe and a separate preference request link',()=>{
  for(const name of ['campus-update.html','special-purpose.html','welcome.html']){
    const h=fs.readFileSync(__dirname+'/../docs/newsletter/'+name,'utf8');
    assert.match(h,/mailto:info@learnandlunch\.org\?subject=Newsletter%20preferences/);
    assert.match(h,/unsubscribe/i);
  }
});

test('all reusable newsletter designs include the three official social profiles', () => {
  const links = ['https://www.linkedin.com/company/learn-n-lunch/', 'https://www.instagram.com/learnnlunch/', 'https://www.tiktok.com/@learn.n.lunch'];
  for (const name of ['campus-update.html','campus-update-preview.html','special-purpose.html','welcome.html']) {
    const html = require('node:fs').readFileSync(require('node:path').join(__dirname,'../docs/newsletter',name),'utf8');
    for (const link of links) assert.ok(html.includes('href="'+link+'"'), name+' missing '+link);
  }
});

// Draft-only: validates purpose-specific editorial fields, outputs HTML and plain text.
const fs = require('node:fs');
const path = require('node:path');
const template = fs.readFileSync(path.join(__dirname, '../docs/newsletter/special-purpose.html'), 'utf8');
const purposes = {
  event: {category:'Event invitation', detail_heading:'Event details', why_heading:'Why join us?', cta_label:'View event and register', fields:{date_time:'Date and time (include timezone)', venue:'Venue or online format', attendance:'Eligibility and attendance requirements', registration:'Registration deadline and cost, if any'}},
  research: {category:'Research release', detail_heading:'About the research', why_heading:'What this means for campus food security', cta_label:'Read the research', fields:{scope:'Study scope and dates', findings:'Verified key findings', method:'Method and sample', limitations:'Limitations and interpretation'}},
  impact: {category:'Impact report', detail_heading:'Reporting highlights', why_heading:'What comes next', cta_label:'Read the impact report', fields:{period:'Reporting period', outcomes:'Verified outcomes', reach:'Reach and how it was measured', evidence:'Evidence, limitations and reporting notes'}},
  partnership: {category:'Partnership announcement', detail_heading:'About the partnership', why_heading:'What this means for our work', cta_label:'Learn about the partnership', fields:{partner:'Partner organisation', purpose:'Shared purpose', status:'Approved partnership status', next_steps:'Agreed next steps'}}
};
const common = ['subject','preheader','headline','intro','why','cta_url','postal_address'];
function safeText(value,k){
  if(typeof value!=='string'||!value.trim()||/\{\{|\}\}|\[insert|\b(?:TBD|TODO)\b|^\s*(?:N\/A|placeholder)\s*$/i.test(value)) throw Error('Missing or invalid field: '+k);
  return value.trim();
}
function escape(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function htmlText(s){return escape(s).replace(/\r?\n/g,'<br>');}
function renderSpecial(data){
  if(!data || !Object.hasOwn(purposes,data.type)) throw Error('Unknown campaign type');
  const purpose = purposes[data.type];
  const values = Object.fromEntries([...common,...Object.keys(purpose.fields)].map(k=>[k,safeText(data[k],k)]));
  if(/[\r\n]/.test(values.subject)||/[\r\n]/.test(values.preheader)) throw Error('Subject and preheader must be one line');
  const url = new URL(values.cta_url);
  if(url.protocol!=='https:'||url.username||url.password) throw Error('CTA must use HTTPS without credentials');
  const detail_rows=Object.entries(purpose.fields).map(([k,label])=>'<tr><td style="padding:14px 18px;border-bottom:1px solid #000;font-size:15px;line-height:23px"><strong>'+escape(label)+'</strong><br>'+htmlText(values[k])+'</td></tr>').join('\n');
  const fields={...values,...purpose};
  const html=template.replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    if(key==='unsubscribe_url') return '{{unsubscribe_link}}';
    if(key==='detail_rows') return detail_rows;
    if(typeof fields[key]!=='string') throw Error('Unknown template field: '+key);
    return ['intro','why','postal_address'].includes(key)?htmlText(fields[key]):escape(fields[key]);
  });
  if(Buffer.byteLength(html)>100*1024) throw Error('HTML exceeds safe Gmail size');
  const plain=[purpose.category,values.headline,values.intro,...Object.entries(purpose.fields).map(([k,label])=>label+': '+values[k]),purpose.why_heading,values.why,purpose.cta_label+': '+values.cta_url,'Learn And Lunch',values.postal_address,'info@learnandlunch.org','Request a preference change: email info@learnandlunch.org from your subscribed address with subject Newsletter preferences; specify monthly digest only or monthly digest plus selected alerts, and topics (events, research, impact, partnerships, advocacy).','Follow us:\nLinkedIn: https://www.linkedin.com/company/learn-n-lunch/\nInstagram: https://www.instagram.com/learnnlunch/\nTikTok: https://www.tiktok.com/@learn.n.lunch','Unsubscribe: {{unsubscribe_link}}'].join('\n\n');
  return {html,plain,subject:values.subject,preheader:values.preheader};
}
if(require.main===module){
  const [input,output]=process.argv.slice(2);
  if(!input||!output) throw Error('Provide private campaign JSON and new private output directory.');
  const root=fs.realpathSync(path.join(__dirname,'..')), out=path.resolve(output);
  if(out===root||out.startsWith(root+path.sep)) throw Error('Output must be outside the public website repository');
  const result=renderSpecial(JSON.parse(fs.readFileSync(input,'utf8')));
  fs.mkdirSync(out,{recursive:true});
  const realOut=fs.realpathSync(out);
  if(realOut===root||realOut.startsWith(root+path.sep)) throw Error('Output resolves inside the repository');
  fs.writeFileSync(path.join(realOut,'sender-draft.html'),result.html,{flag:'wx'});
  fs.writeFileSync(path.join(realOut,'sender-draft.txt'),result.plain,{flag:'wx'});
  fs.writeFileSync(path.join(realOut,'sender-draft-details.json'),JSON.stringify({subject:result.subject,preheader:result.preheader},null,2),{flag:'wx'});
  console.log('Draft only; review, import into Sender and test manually.');
}
module.exports={renderSpecial,purposes,common};

// Produce an import-only Sender HTML draft and plain-text companion.
// Usage: node scripts/render-newsletter.js /private/issue.json /private/output
const fs = require("node:fs");
const path = require("node:path");
const template = fs.readFileSync(path.join(__dirname,"../docs/newsletter/campus-update.html"),"utf8");
const keys = [...new Set([...template.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]))].filter(k=>k!=="unsubscribe_url");
function escape(s) {return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function render(data) {
  for(const k of [...keys,"subject"]) {
    if(typeof data[k]!=="string" || !data[k].trim() || /\{\{|\}\}/.test(data[k])) throw Error("Missing or invalid issue field: "+k);
    if(k.endsWith("_url") || k==="feature_image") {
      const u=new URL(data[k]); if(u.protocol!=="https:" || u.username || u.password) throw Error("HTTPS URL required: "+k);
    }
  }
  const html=template.replace(/\{\{(\w+)\}\}/g,(_,k)=>k==="unsubscribe_url"?"{{unsubscribe_link}}":escape(data[k]));
  if(Buffer.byteLength(html)>100*1024) throw Error("HTML exceeds safe Gmail size.");
  const plain=[data.issue_label,"THE CAMPUS UPDATE — Learn And Lunch",data.intro,data.feature_title,data.feature_summary,data.feature_url,data.update_one_title,data.update_one_summary,data.update_one_url,data.update_two_title,data.update_two_summary,data.update_two_url,data.action_summary,"https://www.learnandlunch.org/",data.postal_address,"Request a preference change: email info@learnandlunch.org from your subscribed address with subject Newsletter preferences; specify monthly digest only or monthly digest plus selected alerts, and topics (events, research, impact, partnerships, advocacy).","Follow us:\nLinkedIn: https://www.linkedin.com/company/learn-n-lunch/\nInstagram: https://www.instagram.com/learnnlunch/\nTikTok: https://www.tiktok.com/@learn.n.lunch","Unsubscribe: {{unsubscribe_link}}"].join("\n\n");
  return {html,plain,subject:data.subject,preheader:data.preheader};
}
if(require.main===module) {
  const [input,output]=process.argv.slice(2); if(!input||!output) throw Error("Provide issue JSON and a private output directory.");
  const root=path.resolve(__dirname,".."), out=path.resolve(output);
  if(out===root || out.startsWith(root+path.sep)) throw Error("Output must be outside the public website repository.");
  const result=render(JSON.parse(fs.readFileSync(input,"utf8")));
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(out,"sender-draft.html"),result.html,{flag:"wx"});
  fs.writeFileSync(path.join(out,"sender-draft.txt"),result.plain,{flag:"wx"});
  fs.writeFileSync(path.join(out,"sender-draft-details.json"),JSON.stringify({subject:result.subject,preheader:result.preheader},null,2),{flag:"wx"});
  console.log("Draft only. Import into Sender, review, test and approve manually.");
}
module.exports={render,keys};

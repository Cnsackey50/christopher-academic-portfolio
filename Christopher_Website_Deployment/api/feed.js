const origin = 'https://christopher-academic-portfolio.vercel.app';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const crypto = require('node:crypto');
module.exports = async (req,res) => {
 try {
  const response = await fetch(origin+'/content/profile.json', {cache:'no-store'});
  if (!response.ok) throw Error('Content unavailable');
  const data = await response.json();
  const items = (Array.isArray(data.updates)?data.updates:[]).map(item=>{
   const guid=crypto.createHash('sha256').update(JSON.stringify([item.title,item.label])).digest('hex');
   return `<item><title>${esc(item.title)}</title><link>${origin}/#updates</link><guid isPermaLink="false">${guid}</guid><description>${esc([item.label,item.description].filter(Boolean).join(' — '))}</description></item>`;
  }).join('');
  res.setHeader('Content-Type','application/rss+xml; charset=utf-8');
  res.setHeader('Cache-Control','public, max-age=60');
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Christopher Nii Sackey — Academic updates</title><link>${origin}/#updates</link><description>Research and academic news</description>${items}</channel></rss>`);
 } catch(e) {res.status(503).send('Feed temporarily unavailable');}
};

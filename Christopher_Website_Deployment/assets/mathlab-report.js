(function(root){
  'use strict';

  const MODES={
    structure:'Structural analysis',
    color:'Exact H-colorability',
    threshold:'Threshold research',
    optimize:'Good-vertex optimization',
    expand:'Triangle expansion comparison'
  };

  function escapeHTML(value){
    return String(value??'').replace(
      /[&<>"']/g,
      c=>({
        '&':'&amp;',
        '<':'&lt;',
        '>':'&gt;',
        '"':'&quot;',
        "'":'&#39;'
      })[c]
    );
  }

  function escapeLatex(value){
    const chars={
      '\\':'\\textbackslash{}',
      '{':'\\{',
      '}':'\\}',
      '$':'\\$',
      '&':'\\&',
      '#':'\\#',
      '%':'\\%',
      '_':'\\_',
      '~':'\\textasciitilde{}',
      '^':'\\textasciicircum{}'
    };

    return String(value??'').replace(
      /[\\{}$&#%_~^]/g,
      c=>chars[c]
    );
  }

  function percent(value){
    return typeof value==='number' &&
      Number.isFinite(value)
      ? (100*value).toFixed(2)+'%'
      : 'Not available';
  }

  function clean(value){
    return JSON.parse(JSON.stringify(value,(key,val)=>{
      const k=key.toLowerCase().replace(/[^a-z0-9]/g,'');

      return [
        'access','accesscode','apikey',
        'mathlabapikey','mathlabaccesscode',
        'authorization','xapikey','xlabaccess',
        'password','secret','token','headers'
      ].includes(k) ? undefined : val;
    }));
  }

  function prepare(record,options={}){
    const result=record.experiment||record;

    if(result.format!=='mathlab-batch-experiment/1'){
      throw Error('Unsupported experiment format');
    }

    if(!result.finished){
      throw Error('Complete or stop the experiment first');
    }

    if(!Array.isArray(result.rows) ||
       !Array.isArray(result.dataset) ||
       !result.config ||
       result.total!==result.dataset.length ||
       result.rows.length>result.total){
      throw Error('Invalid experiment data');
    }

    const summary=MathLabExperiments.summarize(result);

    return clean({
      format:'mathlab-research-report/1',
      title:String(
        options.title||record.name||
        'Computational Research Report'
      ).slice(0,300),
      author:String(options.author||'').slice(0,200),
      notes:String(record.notes||'').slice(0,20000),
      generated:new Date().toISOString(),
      experiment_id:record.id||null,
      summary,
      experiment:result
    });
  }

  function sections(report){
    const e=report.experiment;
    const s=report.summary;
    const c=e.config;

    const unresolved=e.rows.filter(r=>
      ['UNKNOWN','UNRESOLVED','ERROR','SKIPPED']
        .includes(r.status) ||
      r.conclusion==='UNRESOLVED'
    ).length;

    return [
      {
        title:'Abstract',
        text:
          'This report documents a computational '+
          'graph research experiment conducted using '+
          'Mathematical Research Lab. '+
          s.processed+' of '+s.total+
          ' graph instances were processed. '+
          s.exact+' results were reported as exact. '+
          'The findings apply to the tested instances.'
      },
      {
        title:'Research objectives',
        text:report.notes||
          'Investigate the selected graph-theoretic problem '+
          'using computational methods.'
      },
      {
        title:'Experimental methodology',
        text:
          'Experiment: '+(MODES[c.mode]||c.mode)+'\n'+
          'Target graph: '+(c.mode==='structure'
            ? 'Not applicable'
            : c.target||'Not specified')+'\n'+
          'Threshold: '+(['optimize','threshold'].includes(c.mode)
            ? c.numerator+'/'+c.denominator
            : 'Not applicable')+'\n'+
          'Proof artifacts requested: '+
            (c.artifacts?'Yes':'No')+'\n'+
          'Dataset size: '+s.total+'\n'+
          'Browser engine: '+
            (e.browser_engine||'Not recorded')+'\n'+
          'Started: '+e.started+'\n'+
          'Finished: '+e.finished+'\n'+
          'Stopped early: '+(e.stopped?'Yes':'No')
      },
      {
        title:'Summary of computational results',
        text:
          'Processed: '+s.processed+'/'+s.total+'\n'+
          'Reported exact results: '+s.exact+'\n'+
          'Threshold satisfied: '+s.satisfied+'\n'+
          'Counterexample candidates: '+s.candidates+'\n'+
          'Unresolved, skipped or error: '+unresolved+'\n'+
          'Mean reported proportion: '+percent(s.mean)+'\n'+
          'Minimum reported proportion: '+percent(s.minimum)
      },
      {
        title:'Verification and reproducibility',
        text:
          'The companion JSON report preserves the '+
          'recorded graph dataset, target graph, '+
          'configuration, solver responses, witness '+
          'verification information and available artifacts. '+
          'Proof artifacts may be absent. Report generation '+
          'does not independently verify certificates or '+
          'imported experiment records.'
      },
      {
        title:'Limitations',
        text:
          'UNKNOWN is not UNSAT. A feasible mapping below '+
          'a threshold does not establish a counterexample. '+
          'Reported counterexample candidates require '+
          'independent mathematical verification. '+
          'Agreement on finite graph samples is not a '+
          'general mathematical proof.'
      },
      {
        title:'Software citation',
        text:
          'Sackey, C. N. Mathematical Research Lab '+
          '[Computer software].\n'+
          'https://github.com/Cnsackey50/mathematical-research-lab\n'+
          'Report generated: '+report.generated
      }
    ];
  }

  function tableRows(report){
    return report.experiment.rows.map((r,i)=>[
      i+1,
      r.vertices??'--',
      r.edges??'--',
      r.status??'--',
      r.good??'--',
      r.bad??'--',
      percent(r.proportion),
      r.conclusion||r.reason||'--'
    ]);
  }

  const HEADERS=[
    'Graph','Vertices','Edges','Status',
    'Good','Bad','Proportion','Conclusion'
  ];

  function html(report){
    const h=escapeHTML;
    const rows=tableRows(report);
    const content=sections(report).map(s=>
      '<section><h2>'+h(s.title)+'</h2><p>'+
      h(s.text).replace(/\n/g,'<br>')+
      '</p></section>'
    ).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(report.title)}</title>
<style>
*{box-sizing:border-box}
body{
  font-family:Georgia,serif;
  color:#182d38;
  background:#fff;
  max-width:1100px;
  margin:40px auto;
  padding:24px;
  line-height:1.65
}
h1{font-size:2.2rem;line-height:1.2}
h2{
  font-size:1.3rem;
  border-bottom:1px solid #d8e2e4;
  padding-bottom:8px
}
.eyebrow{
  font:600 12px Arial,sans-serif;
  letter-spacing:2px;
  color:#17665b
}
section{margin:28px 0}
.table-wrap{overflow:auto}
table{
  width:100%;
  border-collapse:collapse;
  font:13px Arial,sans-serif
}
th,td{
  padding:10px;
  border-bottom:1px solid #d8e2e4;
  text-align:left;
  overflow-wrap:anywhere
}
th{background:#edf4f2}
pre{
  white-space:pre-wrap;
  overflow-wrap:anywhere;
  font-size:11px
}
@page{margin:18mm}
@media print{
  body{margin:0;padding:0;max-width:none}
  h2{break-after:avoid}
  tr{break-inside:avoid}
  thead{display:table-header-group}
  table{font-size:9px}
  th,td{padding:4px}
}
</style>
</head>
<body>
<p class="eyebrow">MATHEMATICAL RESEARCH LAB</p>
<h1>${h(report.title)}</h1>
<p>${h(report.author)}</p>
<p>Generated: ${h(report.generated)}</p>
${content}
<h2>Individual graph results</h2>
<div class="table-wrap">
<table>
<thead><tr>
${HEADERS.map(x=>'<th>'+h(x)+'</th>').join('')}
</tr></thead>
<tbody>
${rows.map(row=>'<tr>'+row.map(
  x=>'<td>'+h(x)+'</td>'
).join('')+'</tr>').join('')}
</tbody>
</table>
</div>
<h2>Dataset and configuration</h2>
<pre>${h(JSON.stringify({
  config:report.experiment.config,
  dataset:report.experiment.dataset,
  target_graph:report.experiment.target_graph
},null,2))}</pre>
</body>
</html>`;
  }

  function latex(report){
    const t=escapeLatex;

    const content=sections(report).map(s=>
      '\\section{'+t(s.title)+'}\n'+
      t(s.text).replace(/\n/g,'\n\n')
    ).join('\n\n');

    const rows=tableRows(report).map(row=>
      row.map(t).join(' & ')+' \\\\'
    ).join('\n');

    return [
      '\\documentclass[11pt]{article}',
      '\\usepackage[margin=1in]{geometry}',
      '\\usepackage[T1]{fontenc}',
      '\\usepackage[utf8]{inputenc}',
      '\\usepackage{booktabs}',
      '\\usepackage{longtable}',
      '\\usepackage{array}',
      '\\usepackage{hyperref}',
      '\\title{'+t(report.title)+'}',
      '\\author{'+t(report.author)+'}',
      '\\date{'+t(report.generated.slice(0,10))+'}',
      '\\begin{document}',
      '\\maketitle',
      content,
      '\\section{Individual graph results}',
      '\\begingroup',
      '\\scriptsize',
      '\\setlength{\\tabcolsep}{3pt}',
      '\\begin{longtable}{rrrrrrp{1.5cm}p{3cm}}',
      '\\toprule',
      HEADERS.map(t).join(' & ')+' \\\\',
      '\\midrule',
      '\\endhead',
      rows,
      '\\bottomrule',
      '\\end{longtable}',
      '\\endgroup',
      '\\end{document}'
    ].join('\n');
  }

  function json(report){
    return JSON.stringify(report,null,2);
  }

  root.MathLabReport={
    prepare,
    html,
    latex,
    json,
    sections,
    tableRows
  };

})(window);

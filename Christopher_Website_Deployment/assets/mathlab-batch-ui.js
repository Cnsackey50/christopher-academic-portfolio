(function(){
  'use strict';

  let running=false;
  let stopped=false;
  let last=null;
  let generationMetadata=null;
  let generatedDatasetText=null;

  const panel=document.createElement('section');

  panel.className='soft ml-batch-workspace';
  panel.id='mlbatch-laboratory';

  panel.innerHTML=`
    <div class="wrap">
      <p class="eyebrow">MATHLAB v0.10</p>
      <h2>Cloud Computational Research Laboratory</h2>

      <p>Run reproducible graph experiments using
      the MathLab cloud engine.</p>

      <div class="ml-dashboard">

        <div class="lab-controls">
          <label>Cloud access code
            <input id="mlbatch-access"
              type="password" autocomplete="off">
          </label>

          <button id="mlbatch-registry">
            Load graph library
          </button>
        </div>

        <p id="mlbatch-status" role="status"
          aria-live="polite">Ready.</p>

        <label>Named source graphs</label>

        <select id="mlbatch-sources" multiple size="6"
          style="width:100%">
        </select>

        <p>Select multiple graphs using Command
        on Mac or Ctrl on Windows.</p>

        <div class="lab-controls">
          <button id="mlbatch-load">
            Load selected graphs
          </button>

          <button id="mlbatch-sample">
            Load benchmark dataset
          </button>

          <label>Import dataset
            <input id="mlbatch-file"
              type="file" accept=".json,.g6,.txt">
          </label>
        </div>

        <label>Graph dataset</label>

        <textarea id="mlbatch-data" rows="8"
          spellcheck="false"
          style="width:100%;box-sizing:border-box;
          background:transparent;color:inherit">
        </textarea>

        <div class="lab-controls">

          <label>Experiment
            <select id="mlbatch-mode">
              <option value="structure">
                Structural analysis
              </option>
              <option value="color">
                Exact H-colorability
              </option>
              <option value="threshold" selected>
                Threshold research (up to 72 vertices)
              </option>
              <option value="optimize">
                Optimize and certify
              </option>
              <option value="expand">
                Triangle expansion comparison
              </option>
            </select>
          </label>

          <label>Target H
            <select id="mlbatch-target">
              <option>K4</option>
              <option>Petersen</option>
              <option selected>S10</option>
            </select>
          </label>

          <label>Threshold
            <select id="mlbatch-threshold">
              <option value="5/6">5/6</option>
              <option value="7/8" selected>7/8</option>
              <option value="1/1">100%</option>
            </select>
          </label>

        </div>

        <label>
          <input id="mlbatch-artifacts" type="checkbox">
          Include available proof artifacts
        </label>

        <div class="lab-controls">
          <button id="mlbatch-run">Run experiments</button>
          <button id="mlbatch-stop" disabled>Stop batch</button>
          <button id="mlbatch-json" disabled>Export JSON</button>
          <button id="mlbatch-csv" disabled>Export CSV</button>
        </div>

        <progress id="mlbatch-progress"
          max="1" value="0"
          style="width:100%"></progress>

        <div id="mlbatch-summary"
          style="display:grid;
          grid-template-columns:repeat(auto-fit,minmax(130px,1fr));
          gap:12px;margin:20px 0"></div>

        <div style="overflow:auto">
          <table style="width:100%;text-align:left">
            <thead>
              <tr>
                <th>Graph</th>
                <th>Vertices</th>
                <th>Edges</th>
                <th>Status</th>
                <th>Good</th>
                <th>Bad</th>
                <th>Proportion</th>
                <th>Conclusion</th>
              </tr>
            </thead>
            <tbody id="mlbatch-results"></tbody>
          </table>
        </div>

        <p>UNKNOWN is not UNSAT. A feasible mapping
        below a conjecture threshold does not establish
        a counterexample. Finite experiments are not
        general mathematical proofs.</p>

      </div>
    </div>
  `;

  const main=document.querySelector('main');
  const sections=main.querySelectorAll('section');

  if(sections.length>1){
    sections[1].before(panel);
  }else{
    main.appendChild(panel);
  }

  const $=id=>panel.querySelector('#mlbatch-'+id);

  const status=text=>{$('status').textContent=text};

  const code=()=>$('access').value;

  function lock(value){
    running=value;

    panel.querySelectorAll('button,input,select,textarea')
      .forEach(e=>e.disabled=value);

    $('stop').disabled=!value;
    $('json').disabled=value||!last;
    $('csv').disabled=value||!last;
  }

  async function action(fn){
    if(running)return;

    lock(true);

    $('stop').disabled=true;

    try{
      status('Loading...');
      await fn();
      status('Completed successfully.');
    }catch(e){
      status('Error: '+e.message);
    }finally{
      lock(false);
    }
  }

  const generatorHost=document.createElement('div');

  $('data').closest('label')
    ? $('data').closest('label').before(generatorHost)
    : $('data').before(generatorHost);

  MathLabGeneratorUI.mount(
    generatorHost,
    (graphs,metadata)=>{
      if(running){
        throw Error('Wait for the current experiment');
      }

      generatedDatasetText=JSON.stringify(graphs,null,2);
      $('data').value=generatedDatasetText;
      generationMetadata=metadata;

      status(
        graphs.length+
        ' generated graphs ready for experiments.'
      );
    }
  );

  $('registry').onclick=()=>action(async()=>{
    const registry=await MathLabCloud.registry(code());

    $('sources').replaceChildren();
    $('target').replaceChildren();

    registry.forEach(g=>{
      for(const id of ['sources','target']){
        const option=document.createElement('option');
        option.value=g.name;
        option.textContent=g.name;
        $(id).appendChild(option);
      }
    });

    $('target').value='S10';
  });

  $('load').onclick=()=>action(async()=>{
    const names=Array.from(
      $('sources').selectedOptions,o=>o.value
    );

    if(!names.length ||
       names.length>MathLabBatch.MAX_GRAPHS){
      throw Error('Select between 1 and 20 graphs');
    }

    const graphs=[];

    for(const name of names){
      status('Loading '+name);

      graphs.push(
        MathLabBatch.normalize(
          await MathLabCloud.named(name,code())
        )
      );
    }

    $('data').value=JSON.stringify(graphs,null,2);
  });

  $('sample').onclick=()=>action(async()=>{
    const r=await fetch('/datasets/graph-benchmarks.json');

    if(!r.ok)throw Error('Dataset unavailable');

    const graphs=MathLabBatch.dataset(
      JSON.stringify(await r.json())
    );

    $('data').value=JSON.stringify(graphs,null,2);
  });

  $('file').onchange=()=>action(async()=>{
    const file=$('file').files[0];

    if(!file)return;

    if(file.size>1000000){
      throw Error('Dataset exceeds 1 MB');
    }

    const graphs=MathLabBatch.dataset(await file.text());

    $('data').value=JSON.stringify(graphs,null,2);
  });

  const analyticsHost=document.createElement('div');
  analyticsHost.className='mla-dashboard';

  $('summary').after(analyticsHost);

  const analytics=MathLabAnalytics.mount(analyticsHost);

  const experimentHost=document.createElement('div');

  analyticsHost.after(experimentHost);

  const experiments=MathLabExperimentUI.mount(
    experimentHost,{
      open:async result=>{
        if(running)throw Error('Experiment is running');

        last=result;

        render();

        $('json').disabled=false;
        $('csv').disabled=false;

        status('Saved experiment opened.');
      },

      restore:async result=>{
        if(running)throw Error('Experiment is running');

        const config=result.config;

        const graphs=MathLabBatch.dataset(
          JSON.stringify(result.dataset)
        );

        $('data').value=JSON.stringify(graphs,null,2);

        $('mode').value=config.mode;

        const target=$('target');

        if(config.target){

          if(!Array.from(target.options).some(
            o=>o.value===config.target
          )){
            const option=document.createElement('option');

            option.value=config.target;
            option.textContent=config.target;

            target.appendChild(option);
          }

          target.value=config.target;
        }

        $('threshold').value=
          config.numerator+'/'+config.denominator;

        $('artifacts').checked=config.artifacts===true;

        status('Saved configuration restored.');
      }
    }
  );

  const reportHost=document.createElement('div');
  experimentHost.after(reportHost);
  const reports=MathLabReportUI.mount(reportHost);

  function render(){
    const rows=last.rows;

    $('results').replaceChildren();

    rows.forEach((r,i)=>{
      const tr=document.createElement('tr');

      const values=[
        i+1,
        r.vertices,
        r.edges,
        r.status,
        r.good??'—',
        r.bad??'—',
        typeof r.proportion==='number'
          ? (100*r.proportion).toFixed(2)+'%'
          : '—',
        r.conclusion||r.reason||'—'
      ];

      values.forEach(value=>{
        const td=document.createElement('td');
        td.textContent=value;
        tr.appendChild(td);
      });

      $('results').appendChild(tr);
    });

    const metrics=[
      ['Processed',rows.length+'/'+last.total],
      ['Exact',rows.filter(r=>r.exact===true).length],
      ['Threshold satisfied',rows.filter(r=>
        r.conclusion==='THRESHOLD SATISFIED').length],
      ['Candidates',rows.filter(r=>
        r.conclusion==='COUNTEREXAMPLE CANDIDATE' ||
        r.status==='COUNTEREXAMPLE CANDIDATE').length],
      ['Unresolved / errors',rows.filter(r=>
        ['UNKNOWN','UNRESOLVED','ERROR','SKIPPED']
          .includes(r.status) ||
        r.conclusion==='UNRESOLVED').length]
    ];

    $('summary').replaceChildren();

    metrics.forEach(([name,value])=>{
      const box=document.createElement('div');

      box.style.cssText=
        'border:1px solid #64748b;'+
        'border-radius:10px;padding:12px';

      const label=document.createElement('small');
      label.textContent=name;

      const number=document.createElement('h3');
      number.textContent=value;

      box.append(label,number);
      $('summary').appendChild(box);
    });

    $('progress').max=last.total;
    $('progress').value=rows.length;

    analytics.update(last);
    reports.update(last);
    experiments.update(last);
  }

  $('run').onclick=async()=>{
    if(running)return;

    lock(true);
    stopped=false;

    try{
      const graphs=MathLabBatch.dataset($('data').value);

      const [numerator,denominator]=
        $('threshold').value.split('/').map(Number);

      const config={
        mode:$('mode').value,
        target:$('target').value,
        numerator,
        denominator,
        artifacts:$('artifacts').checked
      };

      const access=code();

      if(!access.trim()){
        throw Error('Enter your cloud access code');
      }

      status('Preparing experiment...');

      const H=config.mode==='structure'
        ? null
        : MathLabBatch.normalize(
            await MathLabCloud.named(config.target,access)
          );

      last={
        format:'mathlab-batch-experiment/1',
        started:new Date().toISOString(),
        browser_engine:MathLab.version,
        config,
        target_graph:H,
        dataset:graphs,
        generation:$('data').value===generatedDatasetText
          ? generationMetadata
          : null,
        total:graphs.length,
        rows:[]
      };

      render();

      for(let i=0;i<graphs.length;i++){
        if(stopped)break;

        status('Processing graph '+(i+1)+
          ' of '+graphs.length);

        try{
          last.rows.push(
            await MathLabBatch.experiment(
              graphs[i],H,config,access
            )
          );
        }catch(e){
          last.rows.push({
            graph:graphs[i],
            vertices:graphs[i].n,
            edges:graphs[i].E.length,
            status:'ERROR',
            reason:e.message
          });
        }

        render();
      }

      last.finished=new Date().toISOString();
      last.stopped=stopped;
      reports.update(last);

      experiments.update(last);

      status(stopped
        ? 'Batch stopped. Partial results retained.'
        : 'Batch completed. Review individual results.');

    }catch(e){
      status('Error: '+e.message);
    }finally{
      lock(false);
    }
  };

  $('stop').onclick=()=>{
    stopped=true;

    status('Stopping after the current graph...');
  };

  function download(content,type,name){
    const url=URL.createObjectURL(
      new Blob([content],{type})
    );

    const a=document.createElement('a');
    a.href=url;
    a.download=name;
    a.click();

    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  $('json').onclick=()=>{
    if(!last)return;

    download(
      JSON.stringify(last,null,2),
      'application/json',
      'mathlab-batch-results.json'
    );
  };

  function csvCell(value){
    let s=String(value??'');

    if(/^[=+\-@\t\r\n]/.test(s)){
      s="'"+s;
    }

    return '"'+s.replace(/"/g,'""')+'"';
  }

  $('csv').onclick=()=>{
    if(!last)return;

    const header=[
      'graph','vertices','edges','status',
      'good','bad','proportion','exact',
      'conclusion','reason'
    ];

    const rows=last.rows.map((r,i)=>[
      i+1,r.vertices,r.edges,r.status,
      r.good,r.bad,r.proportion,r.exact,
      r.conclusion,r.reason
    ]);

    const csv=[header,...rows]
      .map(row=>row.map(csvCell).join(','))
      .join('\r\n');

    download(
      csv,
      'text/csv;charset=utf-8',
      'mathlab-batch-results.csv'
    );
  };

  $('data').value=JSON.stringify([
    MathLab.K4
  ],null,2);

})();

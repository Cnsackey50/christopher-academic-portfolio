(function(root){
  'use strict';

  function mount(host){
    let current=null;

    host.className='mlr-workspace';

    host.innerHTML=`
      <h3>Research Report Generator</h3>
      <p>Generate reproducible research reports from
      completed computational experiments.</p>

      <div class="mlr-form">
        <label>Experiment source
          <select data-field="source">
            <option value="current">
              Current experiment
            </option>
          </select>
        </label>

        <button data-field="refresh" type="button">
          Refresh saved experiments
        </button>

        <label>Report title
          <input data-field="title" type="text"
            placeholder="Computational Research Report">
        </label>

        <label>Author
          <input data-field="author" type="text"
            placeholder="Researcher name">
        </label>
      </div>

      <div class="lab-controls">
        <button data-field="preview">Preview report</button>
        <button data-field="html">Export HTML</button>
        <button data-field="pdf">Print / PDF</button>
        <button data-field="latex">Export LaTeX</button>
        <button data-field="json">Export research JSON</button>
      </div>

      <p data-field="status" role="status"
        aria-live="polite">
        Complete an experiment or select a saved record.
      </p>

      <div data-field="preview-host" hidden>
        <iframe data-field="frame"
          title="Research report preview"
          sandbox=""></iframe>
      </div>

      <p class="mlr-note">
        Reports contain recorded computational findings.
        They do not independently certify imported results.
        Do not include credentials in report titles or notes.
      </p>
    `;

    const $=name=>host.querySelector(
      '[data-field="'+name+'"]'
    );

    const status=text=>{
      $('status').textContent=text;
    };

    async function refresh(){
      const previous=$('source').value;
      const records=await MathLabExperiments.list();

      $('source').replaceChildren();

      const first=document.createElement('option');
      first.value='current';
      first.textContent='Current experiment';
      $('source').append(first);

      records.forEach(record=>{
        const option=document.createElement('option');
        option.value=record.id;
        option.textContent=record.name;
        $('source').append(option);
      });

      if(Array.from($('source').options)
        .some(o=>o.value===previous)){
        $('source').value=previous;
      }
    }

    async function build(){
      let record;

      if($('source').value==='current'){
        if(!current||!current.finished){
          throw Error('Complete an experiment first');
        }

        record={
          name:'Computational Research Report',
          notes:'',
          experiment:current
        };
      }else{
        record=await MathLabExperiments.get(
          $('source').value
        );
      }

      return MathLabReport.prepare(record,{
        title:$('title').value.trim()||record.name,
        author:$('author').value.trim()
      });
    }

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

    function filename(report){
      return report.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g,'-')
        .replace(/^-+|-+$/g,'')
        .slice(0,100)||'mathlab-report';
    }

    async function action(fn){
      try{
        await fn();
      }catch(e){
        status('Error: '+e.message);
      }
    }

    $('refresh').onclick=()=>action(async()=>{
      await refresh();
      status('Saved experiments refreshed.');
    });

    $('preview').onclick=()=>action(async()=>{
      const report=await build();

      $('frame').srcdoc=MathLabReport.html(report);
      $('preview-host').hidden=false;

      status('Report preview generated.');
    });

    $('html').onclick=()=>action(async()=>{
      const report=await build();

      download(
        MathLabReport.html(report),
        'text/html;charset=utf-8',
        filename(report)+'.html'
      );

      status('HTML report generated.');
    });

    $('latex').onclick=()=>action(async()=>{
      const report=await build();

      download(
        MathLabReport.latex(report),
        'application/x-tex',
        filename(report)+'.tex'
      );

      status('LaTeX source generated.');
    });

    $('json').onclick=()=>action(async()=>{
      const report=await build();

      download(
        MathLabReport.json(report),
        'application/json',
        filename(report)+'.json'
      );

      status('Research JSON generated.');
    });

    $('pdf').onclick=()=>action(async()=>{
      const report=await build();

      download(
        MathLabReport.html(report),
        'text/html;charset=utf-8',
        filename(report)+'-print.html'
      );

      status(
        'Open the downloaded HTML report and press '+
        'Command+P or Ctrl+P. Select Save as PDF.'
      );
    });

    function update(result){
      current=result;
    }

    refresh().catch(e=>{
      status('Saved experiments unavailable: '+e.message);
    });

    return {update,refresh};
  }

  root.MathLabReportUI={mount};

})(window);

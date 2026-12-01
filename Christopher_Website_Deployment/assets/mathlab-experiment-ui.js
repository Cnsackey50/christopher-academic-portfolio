(function(root){
  'use strict';

  function mount(host,options){

    const store=root.MathLabExperiments;

    host.classList.add('mle-manager');

    host.innerHTML=`
      <h3>Research Experiment Manager</h3>

      <p>Preserve, reopen and reproduce your
      computational research experiments.</p>

      <div class="mle-editor">

        <label>Experiment name
          <input data-field="name" type="text"
            maxlength="200"
            placeholder="e.g. S10 threshold investigation">
        </label>

        <label>Research notes
          <textarea data-field="notes" rows="4"
            maxlength="20000"
            placeholder="Record observations, hypotheses and findings.">
          </textarea>
        </label>

        <div class="mle-actions">

          <button data-field="save" disabled>
            Save current experiment
          </button>

          <button data-field="refresh">
            Refresh history
          </button>

          <label>Import experiment
            <input data-field="import" type="file"
              accept=".json,application/json">
          </label>

        </div>

        <p data-field="status" role="status"
          aria-live="polite">Ready.</p>

      </div>

      <div class="mle-history-header">
        <h3>Experiment history</h3>

        <input data-field="search" type="search"
          placeholder="Search experiments"
          aria-label="Search experiments">
      </div>

      <div data-field="history"></div>

      <p class="mle-notice">
        Experiments are stored in this browser.
        Export JSON backups for long-term preservation.
        Never include access codes or API keys in research notes.
      </p>
    `;

    const $=name=>host.querySelector(
      '[data-field="'+name+'"]'
    );

    let records=[];
    let current=null;
    let busy=false;

    function status(message){
      $('status').textContent=message;
    }

    function update(result){
      current=result;

      $('save').disabled=
        busy||!current||!current.finished;
    }

    async function action(fn){
      if(busy)return;

      busy=true;

      host.querySelectorAll('button,input,textarea')
        .forEach(e=>e.disabled=true);

      try{
        await fn();
      }catch(e){
        status('Error: '+e.message);
      }finally{
        busy=false;

        host.querySelectorAll('button,input,textarea')
          .forEach(e=>e.disabled=false);

        update(current);
      }
    }

    function element(tag,text,className){
      const e=document.createElement(tag);

      if(text!==undefined)e.textContent=text;
      if(className)e.className=className;

      return e;
    }

    function button(text,handler){
      const b=element('button',text);

      b.type='button';
      b.onclick=()=>action(handler);

      return b;
    }

    function percent(value){
      return typeof value==='number'
        ? (100*value).toFixed(2)+'%'
        : '—';
    }

    function download(record){

      const blob=new Blob(
        [JSON.stringify(record,null,2)],
        {type:'application/json'}
      );

      const url=URL.createObjectURL(blob);

      const a=document.createElement('a');

      a.href=url;

      a.download='mathlab-'+
        record.id+'.json';

      a.click();

      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }

    function render(){

      const query=$('search').value
        .trim().toLowerCase();

      const visible=records.filter(r=>
        (r.name+' '+r.notes)
          .toLowerCase().includes(query)
      );

      const history=$('history');

      history.replaceChildren();

      if(!visible.length){

        history.appendChild(element(
          'p',
          query
            ? 'No matching experiments.'
            : 'No saved experiments yet.'
        ));

        return;
      }

      visible.forEach(record=>{

        const result=record.experiment;
        const summary=record.summary;

        const card=element(
          'article',undefined,'mle-record'
        );

        card.appendChild(
          element('h4',record.name)
        );

        card.appendChild(element(
          'p',
          new Date(record.created)
            .toLocaleString()+
          ' | '+result.config.mode+
          ' | Target: '+
          (result.config.target||'None'),
          'mle-meta'
        ));

        const metrics=element(
          'div',undefined,'mle-metrics'
        );

        [
          ['Processed',
            summary.processed+'/'+summary.total],

          ['Exact',summary.exact],

          ['Minimum',percent(summary.minimum)],

          ['Candidates',summary.candidates]

        ].forEach(([label,value])=>{

          const box=element('div');

          box.append(
            element('small',label),
            element('strong',String(value))
          );

          metrics.appendChild(box);
        });

        card.appendChild(metrics);

        if(record.notes){
          card.appendChild(element(
            'p',record.notes,'mle-notes'
          ));
        }

        const controls=element(
          'div',undefined,'mle-actions'
        );

        controls.append(

          button('Open results',async()=>{

            await options.open(
              structuredClone(record.experiment)
            );

            $('name').value=record.name;
            $('notes').value=record.notes;

            status('Opened: '+record.name);
          }),

          button('Restore configuration',async()=>{

            await options.restore(
              structuredClone(record.experiment)
            );

            status(
              'Configuration restored. '+
              'Click Run experiments to reproduce.'
            );
          }),

          button('Export',async()=>{
            download(record);
            status('Experiment export prepared.');
          }),

          button('Delete',async()=>{

            if(!confirm(
              'Delete saved experiment "'+
              record.name+'"?'
            ))return;

            await store.remove(record.id);

            await refresh();

            status('Experiment deleted.');
          })
        );

        card.appendChild(controls);
        history.appendChild(card);

      });
    }

    async function refresh(){
      records=await store.list();
      render();
    }

    $('save').onclick=()=>action(async()=>{

      if(!current||!current.finished){
        throw Error('Complete or stop an experiment first');
      }

      const record=await store.save(
        $('name').value,
        $('notes').value,
        current
      );

      await refresh();

      status('Saved: '+record.name);
    });

    $('refresh').onclick=()=>action(async()=>{
      await refresh();
      status('Experiment history refreshed.');
    });

    $('search').oninput=render;

    $('import').onchange=()=>action(async()=>{

      const file=$('import').files[0];

      if(!file)return;

      if(file.size>25000000){
        throw Error('Import exceeds 25 MB');
      }

      const data=JSON.parse(await file.text());

      const record=await store.importRecord(data);

      $('import').value='';

      await refresh();

      status('Imported: '+record.name);
    });

    refresh().catch(e=>{
      status('Storage unavailable: '+e.message);
    });

    return {update,refresh};
  }

  root.MathLabExperimentUI={mount};

})(window);

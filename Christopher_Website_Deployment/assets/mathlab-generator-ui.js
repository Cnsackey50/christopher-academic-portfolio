(function(root){
  'use strict';

  function mount(host,onTransfer){

    let dataset=null;
    let worker=null;

    host.classList.add('mlg-workspace');

    host.innerHTML=`
      <h3>Graph Dataset Generator</h3>

      <p>Generate reproducible graph datasets
      for computational research.</p>

      <div class="mlg-form">

        <label>Graph family
          <select data-field="family">
            <option value="simple">
              Random simple cubic graphs
            </option>
            <option value="multi">
              Loopless cubic multigraphs
            </option>
            <option value="prism">
              Prism graphs
            </option>
            <option value="petersen">
              Generalized Petersen graphs
            </option>
            <option value="expanded">
              Triangle-expanded graphs
            </option>
          </select>
        </label>

        <label>Bridge constraint
          <select data-field="bridge">
            <option value="any">Any</option>
            <option value="none">Bridgeless</option>
            <option value="required">
              At least one bridge
            </option>
          </select>
        </label>

        <label>Minimum vertices
          <input data-field="min"
            type="number" min="2" max="300"
            value="10">
        </label>

        <label>Maximum vertices
          <input data-field="max"
            type="number" min="2" max="300"
            value="50">
        </label>

        <label>Number of graphs
          <input data-field="count"
            type="number" min="1" max="500"
            value="20">
        </label>

        <label>Random seed
          <input data-field="seed"
            type="number" min="0"
            max="4294967295" value="42">
        </label>

      </div>

      <div class="mlg-options">

        <label>
          <input data-field="connected"
            type="checkbox" checked>
          Connected graphs only
        </label>

        <label>
          <input data-field="unique"
            type="checkbox" checked>
          Remove identical labeled graphs
        </label>

      </div>

      <div class="lab-controls">

        <button data-field="generate">
          Generate dataset
        </button>

        <button data-field="cancel" disabled>
          Cancel generation
        </button>

        <button data-field="json" disabled>
          Export dataset JSON
        </button>

        <button data-field="graph6" disabled>
          Export graph6
        </button>

      </div>

      <p data-field="status"
        role="status" aria-live="polite">
        Ready to generate graphs.
      </p>

      <div data-field="metrics"
        class="mlg-metrics"></div>

      <div class="lab-controls">

        <label>Transfer batch
          <select data-field="batch" disabled>
            <option>No dataset</option>
          </select>
        </label>

        <button data-field="transfer" disabled>
          Load into experiment
        </button>

      </div>

      <div class="mlg-table">
        <table>
          <thead>
            <tr>
              <th>Graph</th>
              <th>Vertices</th>
              <th>Edges</th>
              <th>Components</th>
              <th>Bridges</th>
              <th>Type</th>
            </tr>
          </thead>

          <tbody data-field="rows"></tbody>
        </table>
      </div>

      <p class="mlg-note">
        Generated datasets are not exhaustive
        graph enumerations. Duplicate detection
        uses labeled graphs, not graph isomorphism.
        Multigraphs must be exported as JSON.
        Cloud experiments accept batches of up to
        20 graphs with at most 72 vertices each.
      </p>
    `;

    const $=name=>host.querySelector(
      '[data-field="'+name+'"]'
    );

    const status=text=>{
      $('status').textContent=text;
    };

    function options(){
      return {
        family:$('family').value,
        bridge:$('bridge').value,
        min:$('min').valueAsNumber,
        max:$('max').valueAsNumber,
        count:$('count').valueAsNumber,
        seed:$('seed').valueAsNumber,
        connected:$('connected').checked,
        unique:$('unique').checked
      };
    }

    function sync(){
      const busy=worker!==null;
      const available=!!dataset &&
        dataset.graphs.length>0;

      host.querySelectorAll('input,select')
        .forEach(e=>e.disabled=busy);

      $('generate').disabled=busy;
      $('cancel').disabled=!busy;

      $('json').disabled=busy||!available;

      $('graph6').disabled=
        busy||!available||
        dataset.records.some(r=>!r.simple);

      $('batch').disabled=busy||!available;

      const option=$('batch').selectedOptions[0];

      $('transfer').disabled=
        busy||!available||
        !option||option.disabled;
    }

    function metric(name,value){
      const box=document.createElement('div');
      const label=document.createElement('small');
      const number=document.createElement('h3');

      label.textContent=name;
      number.textContent=value;

      box.append(label,number);

      return box;
    }

    function render(){
      const records=dataset.records;

      $('metrics').replaceChildren(
        metric('Generated',
          dataset.generated+'/'+dataset.requested),
        metric('Connected',
          records.filter(r=>r.connected).length),
        metric('Bridgeless',
          records.filter(r=>r.bridges===0).length),
        metric('With bridges',
          records.filter(r=>r.bridges>0).length),
        metric('Simple',
          records.filter(r=>r.simple).length),
        metric('Multigraphs',
          records.filter(r=>!r.simple).length)
      );

      $('rows').replaceChildren();

      records.forEach(r=>{
        const tr=document.createElement('tr');

        [
          r.index,
          r.vertices,
          r.edges,
          r.components,
          r.bridges,
          r.simple?'Simple':'Multigraph'
        ].forEach(value=>{
          const td=document.createElement('td');
          td.textContent=value;
          tr.appendChild(td);
        });

        $('rows').appendChild(tr);
      });

      $('batch').replaceChildren();

      for(let i=0;i<dataset.graphs.length;i+=20){

        const end=Math.min(
          i+20,dataset.graphs.length
        );

        const graphs=dataset.graphs.slice(i,end);

        const option=document.createElement('option');

        option.value=String(i);

        option.disabled=graphs.some(g=>g.n>72);

        option.textContent=
          'Graphs '+(i+1)+'–'+end+
          (option.disabled
            ? ' (exceeds cloud size limit)'
            : '');

        $('batch').appendChild(option);
      }

      const first=Array.from(
        $('batch').options
      ).find(o=>!o.disabled);

      if(first){
        $('batch').value=first.value;
      }

      sync();
    }

    function stop(){
      if(worker){
        worker.terminate();
        worker=null;
      }

      sync();
    }

    $('generate').onclick=()=>{
      if(worker)return;

      try{
        const config=options();

        worker=new Worker(
          '/assets/mathlab-generator-worker.js'
        );

        worker.onmessage=event=>{
          const result=event.data;

          stop();

          if(!result.ok){
            status('Error: '+result.error);
            return;
          }

          dataset=result.dataset;

          render();

          status(
            dataset.complete
              ? 'Dataset generated successfully.'
              : 'Partial dataset generated. '+
                'The attempt limit was reached.'
          );
        };

        worker.onerror=()=>{
          stop();
          status('Graph generation worker failed.');
        };

        sync();

        status('Generating graph dataset...');

        worker.postMessage(config);

      }catch(error){
        stop();
        status('Error: '+error.message);
      }
    };

    $('cancel').onclick=()=>{
      stop();

      status(
        'Generation cancelled. Previous dataset retained.'
      );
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
      if(!dataset)return;

      download(
        JSON.stringify(dataset,null,2),
        'application/json',
        'mathlab-generated-dataset.json'
      );
    };

    $('graph6').onclick=()=>{
      if(!dataset)return;

      try{
        download(
          MathLabGenerator.graph6(dataset),
          'text/plain',
          'mathlab-generated-dataset.g6'
        );

      }catch(error){
        status('Error: '+error.message);
      }
    };

    $('batch').onchange=sync;

    $('transfer').onclick=()=>{
      if(!dataset||worker)return;

      try{
        const offset=Number($('batch').value);

        const graphs=MathLabGenerator.batch(
          dataset,offset
        );

        onTransfer(graphs,{
          generator:dataset.generator,
          config:dataset.config,
          offset,
          generated:dataset.generated
        });

        status(
          graphs.length+
          ' graphs transferred into the experiment.'
        );

      }catch(error){
        status('Error: '+error.message);
      }
    };

    sync();
  }

  root.MathLabGeneratorUI={mount};

})(window);

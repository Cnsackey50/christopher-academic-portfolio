(function () {
  'use strict';

  const host = document.getElementById('mlsnark-workspace');
  if (!host) return;

  const S = window.MathLabSnarks;
  const C = window.MathLabCloud;

  let current = null;
  let records = [];
  let busy = false;

  host.innerHTML = `
    <div class="ml-dashboard">

      <h2>Graph workspace</h2>

      <label>Cloud access code
        <input id="mls-access" type="password"
          autocomplete="off">
      </label>

      <div class="ml-toolbar">
        <button id="mls-library">Load graph library</button>
        <select id="mls-named"
          aria-label="Named graph">
          <option>Petersen</option>
          <option>K4</option>
          <option>S10</option>
          ${[5,7,9,11,13,15,17].map(t =>
            '<option>FlowerJ'+t+'</option>'
          ).join('')}
        </select>
        <button id="mls-load">Load graph</button>
      </div>

      <label for="mls-name">Graph name</label>
      <input id="mls-name" value="Petersen" maxlength="100">

      <label for="mls-input">Graph JSON</label>
      <textarea id="mls-input" rows="7"
        spellcheck="false"></textarea>

      <div class="ml-toolbar">
        <button id="mls-preview">Preview graph</button>
        <label>Import graph
          <input id="mls-file" type="file"
            accept=".json">
        </label>
      </div>

      <svg id="mls-visual" viewBox="0 0 640 440"
        role="img" aria-label="Graph visualization">
      </svg>

      <div class="ml-toolbar">
        <label>
          <input id="mls-artifacts" type="checkbox" checked>
          Include certificate artifacts
        </label>
        <button id="mls-classify" class="ml-primary">
          Classify graph
        </button>
      </div>

      <p id="mls-status" class="ml-status"
        role="status" aria-live="polite">Ready.</p>

      <h2>Classification results</h2>

      <div id="mls-metrics" class="ml-metrics"></div>

      <div id="mls-properties"></div>

      <p id="mls-reason"></p>

      <div class="ml-toolbar">
        <button id="mls-save" disabled>
          Add to research collection
        </button>
        <button id="mls-export" disabled>
          Export classification
        </button>
        <button id="mls-cnf" disabled>Download CNF</button>
        <button id="mls-proof" disabled>Download proof</button>
      </div>

      <details>
        <summary>Full computational response</summary>
        <pre id="mls-result"></pre>
      </details>

      <h2>Research collection</h2>

      <div id="mls-summary" class="ml-metrics"></div>

      <div class="ml-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Graph</th>
              <th>Vertices</th>
              <th>Broad</th>
              <th>Strict</th>
              <th>Seconds</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="mls-records"></tbody>
        </table>
      </div>

      <div class="ml-toolbar">
        <button id="mls-record-export" disabled>
          Export research records
        </button>
        <button id="mls-dataset" disabled>
          Export confirmed snark dataset
        </button>
        <button id="mls-clear" disabled>
          Clear collection
        </button>
      </div>

      <p class="muted">
        Collections remain in memory during this session.
        Export your records before leaving the page.
        Dataset deduplication is based on labeled graphs,
        not graph isomorphism.
      </p>

      <a href="/labs/computational-research.html">
        Continue to batch research →
      </a>
    </div>
  `;

  const $ = id => document.getElementById('mls-'+id);
  const code = () => $('access').value;
  const status = text => $('status').textContent = text;

  const readable = value => ({
    CONFIRMED_SNARK:'Confirmed snark',
    NOT_SNARK:'Not a snark',
    UNDETERMINED:'Undetermined'
  })[value] || value || 'Not evaluated';

  function yesno(value) {
    return value === true ? 'Yes' :
      value === false ? 'No' : 'Not evaluated';
  }

  function svgElement(tag, attrs, text) {
    const e = document.createElementNS(
      'http://www.w3.org/2000/svg',tag
    );
    Object.entries(attrs).forEach(([k,v]) =>
      e.setAttribute(k,v)
    );
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function draw(g, colors = null) {
    const svg = $('visual');
    svg.replaceChildren();

    const points = Array.from({length:g.n},(_,i) => {
      const angle = 2*Math.PI*i/g.n-Math.PI/2;
      return [
        320+180*Math.cos(angle),
        220+180*Math.sin(angle)
      ];
    });

    const groups = new Map();

    g.E.forEach(([u,v],i) => {
      const key = [u,v].sort((a,b)=>a-b).join(',');
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(i);
    });

    const palette = ['#dc3545','#168477','#356bd8'];

    groups.forEach((indices,key) => {
      const [u,v] = key.split(',').map(Number);
      const [x1,y1] = points[u];
      const [x2,y2] = points[v];
      const dx=x2-x1,dy=y2-y1;
      const length=Math.hypot(dx,dy)||1;

      indices.forEach((i,j) => {
        const offset=(j-(indices.length-1)/2)*34;

        const cx=(x1+x2)/2-dy/length*offset;
        const cy=(y1+y2)/2+dx/length*offset;

        const path=svgElement('path',{
          d:`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`,
          fill:'none',
          stroke:colors?palette[colors[i]]:'#64748b',
          'stroke-width':colors?3:1.7
        });

        path.appendChild(svgElement('title',{},
          `Edge ${i}: ${u} — ${v}`+
          (colors?` | Color ${colors[i]+1}`:'')
        ));

        svg.appendChild(path);
      });
    });

    points.forEach(([x,y],i) => {
      svg.appendChild(svgElement('circle',{
        cx:x,cy:y,
        r:g.n>40?7:g.n>24?9:13,
        fill:'#167d8d',
        stroke:'#fff',
        'stroke-width':1
      }));

      svg.appendChild(svgElement('text',{
        x,y:y+3,
        fill:'#fff',
        'font-size':g.n>40?7:10,
        'text-anchor':'middle'
      },i));
    });
  }

  function metric(container,label,value) {
    const card=document.createElement('div');
    const small=document.createElement('small');
    const title=document.createElement('h3');

    small.textContent=label;
    title.textContent=value ?? 'Not evaluated';

    card.append(small,title);
    container.appendChild(card);
  }

  function readGraph() {
    return S.normalize(JSON.parse($('input').value));
  }

  function invalidate() {
    current=null;
    $('metrics').replaceChildren();
    $('properties').replaceChildren();
    $('result').textContent='';
    $('reason').textContent='';
    updateButtons();
  }

  function load(g,name) {
    g=S.normalize(g);
    invalidate();

    $('name').value=name || 'Custom graph';
    $('input').value=JSON.stringify(g,null,2);

    draw(g);
  }

  function updateButtons() {
    const certificate=current?.result?.coloring?.certificate;

    host.querySelectorAll('button,input,textarea,select')
      .forEach(e=>e.disabled=busy);

    $('save').disabled=busy||!current;
    $('export').disabled=busy||!current;
    $('cnf').disabled=busy||!certificate?.cnf_dimacs;
    $('proof').disabled=busy||!certificate?.proof_drup;

    $('record-export').disabled=busy||!records.length;
    $('clear').disabled=busy||!records.length;
    $('dataset').disabled=busy||!S.dataset(records).length;
  }

  function render(record) {
    current=record;

    const r=record.result;
    const p=r.properties||{};
    const c=r.coloring||{};
    const cyclic=r.cyclic_connectivity||{};

    $('metrics').replaceChildren();

    [
      ['Vertices',record.graph.n],
      ['Edges',record.graph.E.length],
      ['Broad classification',readable(r.broad)],
      ['Strict classification',readable(r.strict)],
      ['Coloring decision',c.status],
      ['Runtime',Number.isFinite(r.seconds)
        ? r.seconds.toFixed(3)+' s':'Not reported']
    ].forEach(([k,v])=>metric($('metrics'),k,v));

    const table=document.createElement('dl');

    [
      ['Simple',yesno(p.simple)],
      ['Connected',yesno(p.connected)],
      ['Cubic',yesno(p.cubic)],
      ['Bridgeless',yesno(p.bridgeless)],
      ['Bridges',p.bridges],
      ['Girth',p.girth],
      ['Cyclic connectivity ≥ 4',yesno(cyclic.at_least_four)],
      ['Verified coloring witness',yesno(c.witness_verified)],
      ['Certified UNSAT',yesno(c.unsat_certified)],
      ['Proof checker',c.certificate?.checker],
      ['Proof SHA-256',c.certificate?.proof_sha256]
    ].forEach(([key,value])=>{
      const dt=document.createElement('dt');
      const dd=document.createElement('dd');

      dt.textContent=key;
      dd.textContent=value ?? 'Not evaluated';

      table.append(dt,dd);
    });

    $('properties').replaceChildren(table);

    $('reason').textContent=r.reason||'';

    $('result').textContent=JSON.stringify(r,null,2);

    draw(record.graph,c.status==='SAT'?c.colors:null);

    updateButtons();
  }

  async function run(task) {
    if (busy) return;

    busy=true;
    updateButtons();
    status('Computing. Cloud startup may take a moment.');

    C.setRetryObserver(info=>{
      status('Cloud busy. Retrying in '+
        Math.ceil(info.remainingMs/1000)+' seconds.');
    });

    try {
      await task();
      status('Completed successfully.');
    } catch(e) {
      status('Error: '+e.message);
    } finally {
      C.setRetryObserver(null);
      busy=false;
      updateButtons();
    }
  }

  function download(filename,text,type='application/json') {
    const blob=new Blob([text],{type});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');

    a.href=url;
    a.download=filename;
    a.click();

    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function filename() {
    return (current?.name||'graph')
      .replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,80);
  }

  function renderCollection() {
    $('records').replaceChildren();
    $('summary').replaceChildren();

    const broad=records.filter(r=>
      r.result.broad==='CONFIRMED_SNARK').length;

    const strict=records.filter(r=>
      r.result.strict==='CONFIRMED_SNARK').length;

    [
      ['Classifications',records.length],
      ['Broad snarks',broad],
      ['Strict snarks',strict],
      ['Unique confirmed graphs',S.dataset(records).length]
    ].forEach(([k,v])=>metric($('summary'),k,v));

    records.forEach((record,i)=>{
      const tr=document.createElement('tr');

      [
        record.name,
        record.graph.n,
        readable(record.result.broad),
        readable(record.result.strict),
        record.result.seconds ?? '—'
      ].forEach(value=>{
        const td=document.createElement('td');
        td.textContent=value;
        tr.appendChild(td);
      });

      const actions=document.createElement('td');
      const open=document.createElement('button');
      const remove=document.createElement('button');

      open.textContent='Open';
      remove.textContent='Remove';

      open.onclick=()=>{
        if(busy)return;
        load(record.graph,record.name);
        render(record);
        status('Saved classification opened.');
      };

      remove.onclick=()=>{
        if(busy)return;
        records.splice(i,1);
        renderCollection();
      };

      actions.append(open,remove);
      tr.appendChild(actions);
      $('records').appendChild(tr);
    });

    updateButtons();
  }

  $('library').onclick=()=>run(async()=>{
    const list=await C.registry(code());
    $('named').replaceChildren();

    list.forEach(g=>{
      const option=document.createElement('option');
      option.value=g.name;
      option.textContent=`${g.name} — ${g.n} vertices`;
      $('named').appendChild(option);
    });
  });

  $('load').onclick=()=>run(async()=>{
    const name=$('named').value;
    if(!name)throw Error('Select a graph');
    load(await C.named(name,code()),name);
  });

  $('preview').onclick=()=>{
    try {
      invalidate();
      draw(readGraph());
      status('Graph preview updated.');
    } catch(e) {
      status('Error: '+e.message);
    }
  };

  $('input').addEventListener('input',invalidate);
  $('name').addEventListener('input',invalidate);

  $('file').onchange=async()=>{
    try {
      const file=$('file').files[0];
      if(!file)return;

      if(file.size>1000000)
        throw Error('File exceeds 1 MB');

      const data=JSON.parse(await file.text());

      load(data.graph||data,
        data.name||file.name.replace(/\.json$/i,''));

      status('Graph imported.');
    } catch(e) {
      status('Error: '+e.message);
    } finally {
      $('file').value='';
    }
  };

  $('classify').onclick=()=>run(async()=>{
    invalidate();

    const graph=readGraph();
    const name=$('name').value.trim()||'Custom graph';

    const record=await S.classify(
      graph,$('artifacts').checked,code()
    );

    record.name=name;
    render(record);
  });

  $('save').onclick=()=>{
    if(!current||busy)return;

    if(records.length>=100){
      status('Collection limit reached. Export your records.');
      return;
    }

    records.push(JSON.parse(JSON.stringify(current)));
    renderCollection();
    status('Classification added to research collection.');
  };

  $('export').onclick=()=>{
    if(current)download(filename()+'-classification.json',
      JSON.stringify(current,null,2));
  };

  $('cnf').onclick=()=>{
    const c=current?.result?.coloring?.certificate;

    if(c?.cnf_dimacs)
      download(filename()+'.cnf',c.cnf_dimacs,'text/plain');
  };

  $('proof').onclick=()=>{
    const c=current?.result?.coloring?.certificate;

    if(c?.proof_drup)
      download(filename()+'.drup',c.proof_drup,'text/plain');
  };

  $('record-export').onclick=()=>{
    download('mathlab-snark-records.json',
      JSON.stringify({
        format:'mathlab-snark-collection/1',
        exported:new Date().toISOString(),
        records
      },null,2));
  };

  $('dataset').onclick=()=>{
    download('mathlab-snark-dataset.json',
      JSON.stringify(S.dataset(records),null,2));
  };

  $('clear').onclick=()=>{
    if(confirm('Clear the research collection?')){
      records=[];
      renderCollection();
      status('Collection cleared.');
    }
  };

  load({
    n:10,
    E:[
      [0,1],[1,2],[2,3],[3,4],[4,0],
      [0,5],[1,6],[2,7],[3,8],[4,9],
      [5,7],[7,9],[9,6],[6,8],[8,5]
    ],
    multi:false
  },'Petersen');

  renderCollection();

})();

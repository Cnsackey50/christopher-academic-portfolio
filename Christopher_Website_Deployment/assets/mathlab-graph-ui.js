(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  let currentGraph = null;
  let busy = false;

  const panel = document.createElement('section');
  panel.className = 'card ml-workspace ml-graph-workspace';
  

  panel.innerHTML = `
    <h2>MathLab Cloud Graph Studio</h2>
    <p>Graph analysis, multigraphs and transformations
       powered by the MathLab research engine.</p>

    <label>Cloud access code
      <input id="ml-access" type="password"
             autocomplete="off">
    </label>

    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:15px 0">
      <button id="ml-registry">Load graph library</button>
      <select id="ml-named">
        <option value="">Select a named graph</option>
      </select>
      <button id="ml-load">Load graph</button>
    </div>

    <label>Graph JSON</label>
    <textarea id="ml-input" rows="7"
      style="width:100%;box-sizing:border-box"
      spellcheck="false"></textarea>

    <div style="display:flex;gap:10px;flex-wrap:wrap;margin:15px 0">
      <button id="ml-analyze">Analyze graph</button>
      <button id="ml-expand">Triangle expansion</button>
      <button id="ml-export">Export graph</button>
    </div>

    <h3>Random cubic graph</h3>

    <label>Vertices
      <input id="ml-order" type="number"
        min="4" max="72" step="2" value="10">
    </label>

    <label>Seed
      <input id="ml-seed" type="number" value="42">
    </label>

    <button id="ml-random">Generate graph</button>

    <p id="ml-status" role="status">Ready.</p>

    <svg id="ml-visual"
      viewBox="0 0 640 440"
      style="width:100%;max-height:440px;
      border:1px solid #64748b;border-radius:12px">
    </svg>

    <h3>Structural analysis</h3>
    <div id="ml-metrics"
      style="display:grid;
      grid-template-columns:repeat(auto-fit,minmax(120px,1fr));
      gap:12px">
    </div>

    <pre id="ml-result"
      style="white-space:pre-wrap;overflow-wrap:anywhere">
    </pre>
  `;

  const host = document.querySelector('main') || document.body;
  host.appendChild(panel);

  function readGraph() {
    const g = JSON.parse($('ml-input').value);

    if (!Number.isInteger(g.n) || g.n < 0 ||
        g.n > 72 || !Array.isArray(g.E)) {
      throw Error('Invalid graph');
    }

    if (g.multi !== undefined &&
        typeof g.multi !== 'boolean') {
      throw Error('Invalid multigraph flag');
    }

    const seen = new Set();

    for (const e of g.E) {
      if (!Array.isArray(e) || e.length !== 2 ||
          e.some(v => !Number.isInteger(v) ||
            v < 0 || v >= g.n) || e[0] === e[1]) {
        throw Error('Invalid edge');
      }

      const key = [...e].sort((a,b)=>a-b).join(',');

      if (seen.has(key) && g.multi !== true) {
        throw Error('Parallel edges require multi=true');
      }

      seen.add(key);
    }

    return {n:g.n,E:g.E,multi:g.multi===true};
  }

  function code() {
    return $('ml-access').value;
  }

  function element(tag, attrs, text) {
    const e = document.createElementNS(
      'http://www.w3.org/2000/svg', tag
    );

    Object.entries(attrs).forEach(([k,v]) =>
      e.setAttribute(k,v)
    );

    if (text !== undefined) e.textContent = text;

    return e;
  }

  function draw(g) {
    const svg = $('ml-visual');
    svg.replaceChildren();

    const positions = Array.from({length:g.n},(_,i)=>{
      const angle = 2*Math.PI*i/g.n-Math.PI/2;
      return [
        320+180*Math.cos(angle),
        220+180*Math.sin(angle)
      ];
    });

    const groups = new Map();

    g.E.forEach(([u,v],i)=>{
      const key = [u,v].sort((a,b)=>a-b).join(',');
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(i);
    });

    groups.forEach((indices,key)=>{
      const [u,v] = key.split(',').map(Number);
      const [x1,y1] = positions[u];
      const [x2,y2] = positions[v];
      const dx=x2-x1, dy=y2-y1;
      const len=Math.hypot(dx,dy)||1;

      indices.forEach((edgeIndex,j)=>{
        const offset=(j-(indices.length-1)/2)*34;
        const cx=(x1+x2)/2-dy/len*offset;
        const cy=(y1+y2)/2+dx/len*offset;

        const path=element('path',{
          d:`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`,
          fill:'none',
          stroke:'#64748b',
          'stroke-width':2
        });

        path.appendChild(element('title',{},
          `Edge ${edgeIndex}: ${u} — ${v}`
        ));

        svg.appendChild(path);
      });
    });

    positions.forEach(([x,y],i)=>{
      svg.appendChild(element('circle',{
        cx:x,cy:y,r:g.n>30?8:13,
        fill:'#167d8d',
        stroke:'#ffffff',
        'stroke-width':1.5
      }));

      svg.appendChild(element('text',{
        x,y:y+4,
        fill:'#ffffff',
        'font-size':g.n>30?8:11,
        'text-anchor':'middle'
      },i));
    });
  }

  function load(g) {
    currentGraph=g;
    $('ml-input').value=JSON.stringify(g,null,2);
    $('ml-metrics').replaceChildren();
    $('ml-result').textContent='';
    draw(g);
  }

  function metrics(r) {
    const fields=[
      ['Vertices',r.vertices],
      ['Edges',r.edges],
      ['Components',r.components],
      ['Bridges',r.bridges],
      ['Girth',r.girth===null?'∞':r.girth],
      ['Cubic',r.cubic?'Yes':'No'],
      ['Bipartite',r.bipartite?'Yes':'No'],
      ['Minimum degree',r.min_degree],
      ['Maximum degree',r.max_degree]
    ];

    $('ml-metrics').replaceChildren();

    fields.forEach(([name,value])=>{
      const card=document.createElement('div');
      card.style.cssText=
        'border:1px solid #64748b;border-radius:10px;padding:12px';

      const label=document.createElement('small');
      label.textContent=name;

      const number=document.createElement('h3');
      number.textContent=value;
      number.style.margin='6px 0';

      card.append(label,number);
      $('ml-metrics').appendChild(card);
    });

    $('ml-result').textContent=JSON.stringify(r,null,2);
  }

  async function run(task) {
    if(busy)return;
    busy=true;

    const buttons=panel.querySelectorAll('button');
    buttons.forEach(b=>b.disabled=true);
    $('ml-status').textContent=
      'Computing... Cloud startup may take a moment.';

    try {
      await task();
      $('ml-status').textContent='Completed successfully.';
    } catch(e) {
      $('ml-status').textContent='Error: '+e.message;
    } finally {
      busy=false;
      buttons.forEach(b=>b.disabled=false);
    }
  }

  $('ml-registry').onclick=()=>run(async()=>{
    const list=await MathLabCloud.registry(code());
    $('ml-named').replaceChildren();

    list.forEach(g=>{
      const o=document.createElement('option');
      o.value=g.name;
      o.textContent=
        `${g.name} — ${g.n} vertices`+
        (g.multi?' (multigraph)':'');
      $('ml-named').appendChild(o);
    });
  });

  $('ml-load').onclick=()=>run(async()=>{
    const name=$('ml-named').value;
    if(!name)throw Error('Select a named graph');
    load(await MathLabCloud.named(name,code()));
  });

  $('ml-analyze').onclick=()=>run(async()=>{
    const g=readGraph();
    load(g);
    metrics(await MathLabCloud.analyze(g,code()));
  });

  $('ml-expand').onclick=()=>run(async()=>{
    const g=readGraph();
    load(await MathLabCloud.expand(g,code()));
  });

  $('ml-random').onclick=()=>run(async()=>{
    const n=Number($('ml-order').value);
    const seed=Number($('ml-seed').value);
    load(await MathLabCloud.random(n,seed,code()));
  });

  $('ml-export').onclick=()=>{
    try {
      const g=readGraph();
      const blob=new Blob(
        [JSON.stringify(g,null,2)],
        {type:'application/json'}
      );

      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;
      a.download='mathlab-graph.json';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(e) {
      $('ml-status').textContent='Error: '+e.message;
    }
  };

  load({
    n:4,
    E:[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]],
    multi:false
  });

})();

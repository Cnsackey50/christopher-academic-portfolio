(function () {
  'use strict';

  const $ = id => document.getElementById(id);

  let busy = false;
  let last = null;

  const panel = document.createElement('section');

  panel.className = 'card';
  panel.style.cssText =
    'max-width:1180px;margin:32px auto;padding:24px;' +
    'box-sizing:border-box;width:calc(100% - 32px)';

  panel.innerHTML = `
    <h2>MathLab Cloud H-Coloring Laboratory</h2>

    <p>Exact H-coloring, edge mapping verification
       and certified maximum good-vertex optimization.</p>

    <label>Cloud access code
      <input id="hc-access" type="password"
             autocomplete="off">
    </label>

    <p>
      <button id="hc-registry">Load graph library</button>
    </p>

    <div style="display:grid;
      grid-template-columns:repeat(auto-fit,minmax(260px,1fr));
      gap:20px">

      <div>
        <h3>Source graph G</h3>
        <select id="hc-g-name">
          <option value="">Select graph</option>
        </select>

        <button id="hc-g-load">Load G</button>

        <textarea id="hc-g" rows="10"
          spellcheck="false"
          style="width:100%;box-sizing:border-box;
          margin-top:12px"></textarea>

        <svg id="hc-g-svg" viewBox="0 0 400 320"
          style="width:100%;border:1px solid #64748b;
          border-radius:12px"></svg>
      </div>

      <div>
        <h3>Target graph H</h3>
        <select id="hc-h-name">
          <option value="">Select graph</option>
        </select>

        <button id="hc-h-load">Load H</button>

        <textarea id="hc-h" rows="10"
          spellcheck="false"
          style="width:100%;box-sizing:border-box;
          margin-top:12px"></textarea>

        <svg id="hc-h-svg" viewBox="0 0 400 320"
          style="width:100%;border:1px solid #64748b;
          border-radius:12px"></svg>
      </div>

    </div>

    <div style="display:flex;flex-wrap:wrap;
      gap:12px;margin:20px 0">

      <button id="hc-draw">Draw graphs</button>
      <button id="hc-solve">Test H-colorability</button>
      <button id="hc-certify">Optimize and certify</button>
      <button id="hc-verify">Verify mapping</button>
      <button id="hc-export">Export result</button>

    </div>

    <label>
      <input id="hc-artifacts" type="checkbox">
      Include proof artifacts when available
    </label>

    <h3>Edge mapping</h3>

    <p>Mapping[i] is the index of the target edge
       assigned to source edge i. Indices start at zero.</p>

    <textarea id="hc-mapping" rows="3"
      style="width:100%;box-sizing:border-box"
      spellcheck="false"></textarea>

    <p id="hc-status" role="status">Ready.</p>

    <div id="hc-metrics"
      style="display:grid;
      grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
      gap:12px;margin:20px 0"></div>

    <details>
      <summary>Raw research result</summary>
      <pre id="hc-result"
        style="white-space:pre-wrap;overflow-wrap:anywhere">
      </pre>
    </details>

    <p>
      <span style="color:#16866b">● Good vertex</span>
      &nbsp;
      <span style="color:#dc3545">● Bad vertex</span>
      &nbsp;
      <span style="color:#167d8d">● Unclassified</span>
    </p>
  `;

  const host = document.querySelector('main') || document.body;
  host.appendChild(panel);

  function readGraph(id) {
    const g = MathLab.parse($(id).value);

    MathLab.validate(g,72);

    if (g.multi !== undefined &&
        typeof g.multi !== 'boolean') {
      throw Error('Invalid multigraph flag');
    }

    if (!g.n ||
        !MathLab.inspect(g).degrees.every(d=>d===3)) {
      throw Error('Both graphs must be nonempty cubic graphs');
    }

    return {
      n:g.n,
      E:g.E,
      multi:g.multi===true
    };
  }

  function pair() {
    return {
      G:readGraph('hc-g'),
      H:readGraph('hc-h')
    };
  }

  function code() {
    return $('hc-access').value;
  }

  function checkMapping(G,H,m) {
    if (!Array.isArray(m) ||
        m.length!==G.E.length ||
        !m.every(x=>Number.isInteger(x) &&
          x>=0 && x<H.E.length)) {
      throw Error('Invalid or incomplete edge mapping');
    }

    return MathLab.verify(G,H,m);
  }

  function svgElement(tag,attrs,text) {
    const e=document.createElementNS(
      'http://www.w3.org/2000/svg',tag
    );

    Object.entries(attrs).forEach(([k,v])=>
      e.setAttribute(k,v)
    );

    if(text!==undefined)e.textContent=text;

    return e;
  }

  function draw(id,g,classification=null) {
    const svg=$(id);
    svg.replaceChildren();

    const positions=Array.from({length:g.n},(_,i)=>{
      const a=2*Math.PI*i/g.n-Math.PI/2;
      return [200+130*Math.cos(a),160+130*Math.sin(a)];
    });

    const groups=new Map();

    g.E.forEach(([u,v],i)=>{
      const k=[u,v].sort((a,b)=>a-b).join(',');
      if(!groups.has(k))groups.set(k,[]);
      groups.get(k).push(i);
    });

    groups.forEach((indices,key)=>{
      const [u,v]=key.split(',').map(Number);
      const [x1,y1]=positions[u];
      const [x2,y2]=positions[v];

      const dx=x2-x1,dy=y2-y1;
      const len=Math.hypot(dx,dy)||1;

      indices.forEach((index,j)=>{
        const offset=(j-(indices.length-1)/2)*30;

        const cx=(x1+x2)/2-dy/len*offset;
        const cy=(y1+y2)/2+dx/len*offset;

        const path=svgElement('path',{
          d:`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`,
          fill:'none',
          stroke:'#64748b',
          'stroke-width':2
        });

        path.appendChild(svgElement('title',{},
          `Edge ${index}: ${u} — ${v}`
        ));

        svg.appendChild(path);
      });
    });

    const good=new Set(classification?.good||[]);
    const bad=new Set(classification?.bad||[]);

    positions.forEach(([x,y],i)=>{
      const fill=good.has(i)?'#16866b':
                 bad.has(i)?'#dc3545':'#167d8d';

      svg.appendChild(svgElement('circle',{
        cx:x,cy:y,r:g.n>30?7:12,
        fill,stroke:'#fff','stroke-width':1.5
      }));

      svg.appendChild(svgElement('text',{
        x,y:y+4,fill:'#fff',
        'font-size':g.n>30?8:11,
        'text-anchor':'middle'
      },i));
    });
  }

  function clearResult() {
    last=null;
    $('hc-metrics').replaceChildren();
    $('hc-result').textContent='';
  }

  function showMetrics(fields) {
    $('hc-metrics').replaceChildren();

    fields.forEach(([name,value])=>{
      const box=document.createElement('div');

      box.style.cssText=
        'border:1px solid #64748b;' +
        'border-radius:10px;padding:12px';

      const label=document.createElement('small');
      label.textContent=name;

      const number=document.createElement('h3');
      number.textContent=value;

      box.append(label,number);
      $('hc-metrics').appendChild(box);
    });
  }

  function showResult(operation,G,H,result,verified=null) {
    last={
      format:'mathlab-hcolor-experiment/1',
      operation,
      timestamp:new Date().toISOString(),
      browser_engine:MathLab.version,
      G,H,result,
      browser_verification:verified
    };

    $('hc-result').textContent=
      JSON.stringify(last,null,2);

    draw('hc-g-svg',G,verified);
    draw('hc-h-svg',H);

    const fields=[
      ['Status',result.status||
        (operation==='certify'?
          (result.exact===true?'EXACT':'NOT CERTIFIED'):
          'VERIFIED')],
      ['Source vertices',G.n],
      ['Target vertices',H.n]
    ];

    if(verified){
      fields.push(
        ['Good vertices',verified.good.length],
        ['Bad vertices',verified.bad.length],
        ['Good proportion',
          (100*verified.proportion).toFixed(2)+'%'],
        ['H-coloring valid',verified.valid?'Yes':'No'],
        ['Browser witness check','Completed']
      );
    }

    if(operation==='certify'){
      fields.push(
        ['Best reported value',result.optimum],
        ['Exact optimum reported',
          result.exact===true?'Yes':'No'],
        ['Optimality check','Server-side']
      );
    }

    showMetrics(fields);
  }

  async function run(task) {
    if(busy)return;

    busy=true;

    const controls=panel.querySelectorAll(
      'button,input,textarea,select'
    );

    controls.forEach(e=>e.disabled=true);

    $('hc-status').textContent=
      'Computing... Please wait.';

    try{
      await task();

      $('hc-status').textContent=
        'Completed successfully.';
    }catch(e){
      $('hc-status').textContent='Error: '+e.message;
    }finally{
      busy=false;
      controls.forEach(e=>e.disabled=false);
    }
  }

  $('hc-registry').onclick=()=>run(async()=>{
    const list=await MathLabCloud.registry(code());

    ['hc-g-name','hc-h-name'].forEach(id=>{
      const select=$(id);
      select.replaceChildren();

      list.forEach(g=>{
        const o=document.createElement('option');
        o.value=g.name;
        o.textContent=g.name+
          (g.multi?' (multigraph)':'');
        select.appendChild(o);
      });
    });

    $('hc-g-name').value='Petersen';
    $('hc-h-name').value='S10';
  });

  async function loadNamed(which){
    const name=$('hc-'+which+'-name').value;

    if(!name)throw Error('Select a named graph');

    const g=await MathLabCloud.named(name,code());

    $('hc-'+which).value=JSON.stringify(g,null,2);

    clearResult();
    $('hc-mapping').value='';

    draw('hc-'+which+'-svg',g);
  }

  $('hc-g-load').onclick=()=>run(()=>loadNamed('g'));
  $('hc-h-load').onclick=()=>run(()=>loadNamed('h'));

  $('hc-draw').onclick=()=>run(async()=>{
    const {G,H}=pair();
    clearResult();
    draw('hc-g-svg',G);
    draw('hc-h-svg',H);
  });

  $('hc-solve').onclick=()=>run(async()=>{
    const {G,H}=pair();

    clearResult();
    $('hc-mapping').value='';

    const r=await MathLabCloud.solve(G,H,code());

    if(!['SAT','UNSAT','UNKNOWN'].includes(r.status)){
      throw Error('Unexpected solver status');
    }

    let v=null;

    if(r.status==='SAT'){
      v=checkMapping(G,H,r.mapping);

      if(!v.valid){
        throw Error('Browser rejected solver witness');
      }

      $('hc-mapping').value=JSON.stringify(r.mapping);
    }

    showResult('solve',G,H,r,v);
  });

  $('hc-verify').onclick=()=>run(async()=>{
    const {G,H}=pair();

    clearResult();

    const m=JSON.parse($('hc-mapping').value);
    const v=checkMapping(G,H,m);

    showResult('verify',G,H,{mapping:m},v);
  });

  $('hc-certify').onclick=()=>run(async()=>{
    const {G,H}=pair();

    clearResult();
    $('hc-mapping').value='';

    const r=await MathLabCloud.certify(
      G,H,$('hc-artifacts').checked,code()
    );

    const v=checkMapping(G,H,r.witness);

    if(v.good.length!==r.optimum){
      throw Error('Reported value disagrees with witness');
    }

    $('hc-mapping').value=JSON.stringify(r.witness);

    showResult('certify',G,H,r,v);
  });

  $('hc-export').onclick=()=>{
    if(!last){
      $('hc-status').textContent='No result to export.';
      return;
    }

    const blob=new Blob(
      [JSON.stringify(last,null,2)],
      {type:'application/json'}
    );

    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');

    a.href=url;
    a.download='mathlab-hcolor-experiment.json';
    a.click();

    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };

  ['hc-g','hc-h'].forEach(id=>{
    $(id).addEventListener('input',()=>{
      clearResult();
      $('hc-mapping').value='';
      $('hc-g-svg').replaceChildren();
      $('hc-h-svg').replaceChildren();
    });
  });

  $('hc-mapping').addEventListener('input',()=>{
    clearResult();
    $('hc-g-svg').replaceChildren();
    $('hc-h-svg').replaceChildren();
  });

  $('hc-g').value=JSON.stringify(MathLab.K4,null,2);
  $('hc-h').value=JSON.stringify(MathLab.K4,null,2);

  draw('hc-g-svg',MathLab.K4);
  draw('hc-h-svg',MathLab.K4);

})();

(function(root){
  'use strict';

  const M=root.MathLab;
  const VERSION='1.0.0';
  const MAX_GRAPHS=500;
  const MAX_VERTICES=300;

  function rng(seed){
    let state=seed>>>0;

    return function(){
      state=(state+0x6D2B79F5)>>>0;
      let t=state;

      t=Math.imul(t^(t>>>15),t|1);
      t^=t+Math.imul(t^(t>>>7),t|61);

      return ((t^(t>>>14))>>>0)/4294967296;
    };
  }

  function shuffle(a,random){
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }

  function edgeKey(u,v){
    return Math.min(u,v)+':'+Math.max(u,v);
  }

  function hasParallel(g){
    const seen=new Set();

    for(const [u,v] of g.E){
      const key=edgeKey(u,v);

      if(seen.has(key))return true;

      seen.add(key);
    }

    return false;
  }

  function canonicalEdges(g){
    return g.E.map(([u,v])=>[
      Math.min(u,v),Math.max(u,v)
    ]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  }

  function fingerprint(g){
    return JSON.stringify([
      g.n,canonicalEdges(g)
    ]);
  }

  function configuration(n,random,multi){
    const stubs=[];

    for(let v=0;v<n;v++){
      stubs.push(v,v,v);
    }

    shuffle(stubs,random);

    const E=[];
    const seen=new Set();

    for(let i=0;i<stubs.length;i+=2){
      const u=stubs[i];
      const v=stubs[i+1];

      if(u===v)return null;

      const key=edgeKey(u,v);

      if(!multi && seen.has(key)){
        return null;
      }

      seen.add(key);
      E.push([u,v]);
    }

    return {n,E,multi};
  }

  function prism(k){
    if(!Number.isInteger(k)||k<3){
      throw Error('Prism requires k >= 3');
    }

    const E=[];

    for(let i=0;i<k;i++){
      E.push(
        [i,(i+1)%k],
        [i+k,(i+1)%k+k],
        [i,i+k]
      );
    }

    return {n:2*k,E,multi:false};
  }

  function petersen(n,k){
    if(!Number.isInteger(n)||
       !Number.isInteger(k)||
       n<3||k<1||2*k>=n){
      throw Error('Invalid generalized Petersen parameters');
    }

    const E=[];

    for(let i=0;i<n;i++){
      E.push(
        [i,(i+1)%n],
        [i,i+n],
        [i+n,(i+k)%n+n]
      );
    }

    return {n:2*n,E,multi:false};
  }

  function properties(g){
    M.validate(g,MAX_VERTICES);

    const p=M.inspect(g);

    return {
      vertices:g.n,
      edges:g.E.length,
      cubic:g.n>0 &&
        p.degrees.every(d=>d===3),
      connected:p.components===1,
      components:p.components,
      bridges:p.bridges.length,
      simple:!hasParallel(g)
    };
  }

  function generate(options={}){
    const config={
      family:options.family??'simple',
      min:options.min??10,
      max:options.max??50,
      count:options.count??20,
      seed:options.seed??42,
      connected:options.connected!==false,
      bridge:options.bridge??'any',
      unique:options.unique!==false
    };

    if(!['simple','multi','prism',
         'petersen','expanded'].includes(config.family)){
      throw Error('Unknown graph family');
    }

    if(!['any','none','required'].includes(config.bridge)){
      throw Error('Unknown bridge constraint');
    }

    if(!Number.isInteger(config.seed)||
       config.seed<0||config.seed>4294967295){
      throw Error('Seed must be a 32-bit unsigned integer');
    }

    if(!Number.isInteger(config.count)||
       config.count<1||config.count>MAX_GRAPHS){
      throw Error('Generate between 1 and 500 graphs');
    }

    if(!Number.isInteger(config.min)||
       !Number.isInteger(config.max)||
       config.min<2||
       config.max>MAX_VERTICES||
       config.min>config.max){
      throw Error('Invalid vertex range');
    }

    const sizes=[];

    for(let n=config.min;n<=config.max;n++){
      if(n%2!==0)continue;

      if(config.family==='expanded'){
        if(n<12||n%6!==0)continue;
      }else if(
        ['prism','petersen'].includes(config.family)
      ){
        if(n<6)continue;
      }else if(config.family==='simple'&&n<4){
        continue;
      }

      sizes.push(n);
    }

    if(!sizes.length){
      throw Error('No admissible graph orders');
    }

    const random=rng(config.seed);
    const graphs=[];
    const records=[];
    const seen=new Set();

    const maxAttempts=Math.min(
      100000,
      Math.max(2000,config.count*200)
    );

    let attempts=0;

    while(graphs.length<config.count &&
          attempts<maxAttempts){

      attempts++;

      const n=sizes[
        Math.floor(random()*sizes.length)
      ];

      let g=null;

      switch(config.family){
        case 'simple':
          g=configuration(n,random,false);
          break;

        case 'multi':
          g=configuration(n,random,true);
          break;

        case 'prism':
          g=prism(n/2);
          break;

        case 'petersen':{
          const m=n/2;
          const k=1+Math.floor(
            random()*Math.floor((m-1)/2)
          );

          g=petersen(m,k);
          break;
        }

        case 'expanded':{
          const base=configuration(
            n/3,random,false
          );

          if(base)g=M.expand(base);
          break;
        }
      }

      if(!g)continue;

      g={
        n:g.n,
        E:canonicalEdges(g),
        multi:hasParallel(g)
      };

      const p=properties(g);

      if(!p.cubic)continue;
      if(config.connected&&!p.connected)continue;
      if(config.bridge==='none'&&p.bridges>0)continue;
      if(config.bridge==='required'&&p.bridges===0)continue;

      const key=fingerprint(g);

      if(config.unique&&seen.has(key))continue;

      seen.add(key);

      graphs.push(g);

      records.push({
        index:graphs.length,
        ...p
      });
    }

    return {
      format:'mathlab-generated-dataset/1',
      generator:VERSION,
      config,
      requested:config.count,
      generated:graphs.length,
      attempts,
      complete:graphs.length===config.count,
      graphs,
      records
    };
  }

  function graph6(dataset){
    if(!dataset.graphs.length){
      throw Error('Dataset is empty');
    }

    return dataset.graphs.map(g=>{
      if(hasParallel(g)){
        throw Error(
          'graph6 cannot represent parallel edges. Use JSON.'
        );
      }

      return M.toGraph6(g);
    }).join('\n')+'\n';
  }

  function batch(dataset,start=0){
    if(!Number.isInteger(start)||start<0){
      throw Error('Invalid batch offset');
    }

    const graphs=dataset.graphs.slice(
      start,start+20
    );

    if(!graphs.length){
      throw Error('No graphs in selected batch');
    }

    if(graphs.some(g=>g.n>72)){
      throw Error(
        'Cloud batches support at most 72 vertices per graph'
      );
    }

    return graphs;
  }

  root.MathLabGenerator={
    version:VERSION,
    generate,
    properties,
    fingerprint,
    prism,
    petersen,
    graph6,
    batch,
    MAX_GRAPHS,
    MAX_VERTICES
  };

})(typeof window==='undefined'?globalThis:window);

(function(root){
  'use strict';

  const MAX_GRAPHS = 20;

  function normalize(g){
    if(typeof g === 'string'){
      g = MathLab.parse(g);
    }

    MathLab.validate(g,72);

    return {
      n:g.n,
      E:g.E,
      multi:g.multi===true
    };
  }

  function dataset(text){
    const s=text.trim();

    if(!s)throw Error('Enter a graph dataset');

    const items=s.startsWith('[')
      ? JSON.parse(s)
      : s.startsWith('{')
      ? [JSON.parse(s)]
      : s.split(/\r?\n/)
          .map(x=>x.trim())
          .filter(x=>x && x!=='>>graph6<<');

    if(!Array.isArray(items) ||
       !items.length ||
       items.length>MAX_GRAPHS){
      throw Error('Use between 1 and 20 graphs');
    }

    return items.map(normalize);
  }

  function cubic(g){
    return g.n>0 &&
      MathLab.inspect(g).degrees.every(d=>d===3);
  }

  function witness(G,H,mapping){
    if(!Array.isArray(mapping) ||
       mapping.length!==G.E.length ||
       !mapping.every(x=>
         Number.isInteger(x) &&
         x>=0 && x<H.E.length)){
      throw Error('Invalid mapping returned by solver');
    }

    return MathLab.verify(G,H,mapping);
  }

  function checkSolve(G,H,result){
    if(!['SAT','UNSAT','UNKNOWN'].includes(result.status)){
      throw Error('Unexpected solver status');
    }

    if(result.status==='SAT'){
      const v=witness(G,H,result.mapping);

      if(!v.valid){
        throw Error('Browser rejected solver witness');
      }

      return v;
    }

    return null;
  }

  async function experiment(G,H,config,code){
    const p=MathLab.inspect(G);

    const row={
      graph:G,
      vertices:G.n,
      edges:G.E.length,
      components:p.components,
      cubic:cubic(G),
      status:'UNKNOWN',
      conclusion:'Not applicable'
    };

    if(config.mode==='structure'){
      row.result=await MathLabCloud.analyze(G,code);
      row.status='ANALYZED';
      return row;
    }

    if(!row.cubic || !cubic(H)){
      row.status='SKIPPED';
      row.reason='Both graphs must be nonempty cubic graphs';
      return row;
    }

    if(config.mode==='color'){
      const r=await MathLabCloud.solve(G,H,code);

      row.result=r;
      row.verification=checkSolve(G,H,r);
      row.status=r.status;

      return row;
    }

    if(config.mode==='optimize'){
      const r=await MathLabCloud.certify(
        G,H,config.artifacts,code
      );

      row.result=r;

      if(!Array.isArray(r.witness)){
        row.status='UNRESOLVED';
        row.conclusion='No verified witness';
        return row;
      }

      const v=witness(G,H,r.witness);

      if(v.good.length!==r.optimum){
        throw Error('Reported value disagrees with witness');
      }

      row.verification=v;
      row.good=v.good.length;
      row.bad=v.bad.length;
      row.proportion=row.good/G.n;
      row.exact=r.exact===true || row.good===G.n;

      row.status=row.exact?'EXACT':'FEASIBLE';

      const meets=
        row.good*config.denominator >=
        G.n*config.numerator;

      row.conclusion=meets
        ? 'THRESHOLD SATISFIED'
        : row.exact
        ? 'COUNTEREXAMPLE CANDIDATE'
        : 'UNRESOLVED';

      return row;
    }

    if(config.mode==='expand'){
      if(G.n>24 || H.n>24){
        row.status='SKIPPED';
        row.reason='Expansion size limit';
        return row;
      }

      const A=normalize(
        await MathLabCloud.expand(G,code)
      );

      const B=normalize(
        await MathLabCloud.expand(H,code)
      );

      const original=await MathLabCloud.solve(G,H,code);
      const expanded=await MathLabCloud.solve(A,B,code);

      row.result={
        original,
        expanded,
        expandedG:A,
        expandedH:B
      };

      row.verification={
        original:checkSolve(G,H,original),
        expanded:checkSolve(A,B,expanded)
      };

      row.status=
        [original.status,expanded.status].includes('UNKNOWN')
        ? 'UNKNOWN'
        : original.status===expanded.status
        ? 'AGREEMENT'
        : 'COUNTEREXAMPLE CANDIDATE';

      return row;
    }

    throw Error('Unknown experiment type');
  }

  root.MathLabBatch={
    dataset,
    normalize,
    experiment,
    MAX_GRAPHS
  };

})(window);

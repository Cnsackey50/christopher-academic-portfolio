(function(root){
  'use strict';

  const KEY='mathlab-batch-checkpoint-v1';

  function clone(value){
    return JSON.parse(JSON.stringify(value));
  }

  function validate(result){
    if(!result ||
       result.format!=='mathlab-batch-experiment/1' ||
       !Array.isArray(result.dataset) ||
       !Array.isArray(result.rows) ||
       !result.config ||
       result.total!==result.dataset.length ||
       result.rows.length>result.total){
      throw Error('Invalid experiment checkpoint');
    }

    if(!Number.isInteger(result.total) ||
       result.total<1 || result.total>20){
      throw Error('Invalid checkpoint dataset size');
    }

    for(let i=0;i<result.rows.length;i++){
      const row=result.rows[i];
      const graph=result.dataset[i];

      if(!row || !graph || !row.graph){
        throw Error('Checkpoint graph record missing');
      }

      if(row.vertices!==graph.n ||
         row.edges!==graph.E.length ||
         JSON.stringify(row.graph)!==JSON.stringify(graph)){
        throw Error(
          'Checkpoint graph mismatch at index '+i
        );
      }
    }

    return result;
  }

  function pending(result){
    validate(result);

    const indices=[];

    for(let i=0;i<result.total;i++){
      const row=result.rows[i];

      if(!row ||
         ['ERROR','UNKNOWN','UNRESOLVED']
           .includes(row.status) ||
         row.conclusion==='UNRESOLVED'){
        indices.push(i);
      }
    }

    return indices;
  }

  function save(result){
    validate(result);

    const clean=JSON.parse(JSON.stringify(
      result,(key,value)=>{
        const k=key.toLowerCase()
          .replace(/[^a-z0-9]/g,'');

        return [
          'access','accesscode','apikey',
          'mathlabapikey','mathlabaccesscode',
          'authorization','xapikey','xlabaccess',
          'password','secret','token','headers'
        ].includes(k) ? undefined : value;
      }
    ));

    localStorage.setItem(KEY,JSON.stringify({
      saved:new Date().toISOString(),
      experiment:clean
    }));
  }

  function load(){
    const raw=localStorage.getItem(KEY);

    if(!raw)return null;

    const record=JSON.parse(raw);

    validate(record.experiment);

    return record;
  }

  function clear(){
    localStorage.removeItem(KEY);
  }

  function prepare(result){
    const copy=clone(validate(result));

    const indices=pending(copy);

    delete copy.finished;

    copy.stopped=false;

    copy.resumed=new Date().toISOString();

    copy.resume_count=(copy.resume_count||0)+1;

    return {
      experiment:copy,
      indices
    };
  }

  root.MathLabRecovery={
    validate,
    pending,
    save,
    load,
    clear,
    prepare
  };

})(window);

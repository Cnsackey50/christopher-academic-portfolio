(function(root){
  'use strict';

  const DB_NAME='mathlab-research';
  const DB_VERSION=1;
  const STORE='experiments';

  let connection=null;

  function open(){
    if(connection)return connection;

    connection=new Promise((resolve,reject)=>{
      const request=indexedDB.open(DB_NAME,DB_VERSION);

      request.onupgradeneeded=()=>{
        const db=request.result;

        if(!db.objectStoreNames.contains(STORE)){
          const store=db.createObjectStore(
            STORE,{keyPath:'id'}
          );

          store.createIndex(
            'created','created',{unique:false}
          );

          store.createIndex(
            'updated','updated',{unique:false}
          );
        }
      };

      request.onsuccess=()=>{
        const db=request.result;

        db.onversionchange=()=>{
          db.close();
          connection=null;
        };

        resolve(db);
      };

      request.onerror=()=>{
        connection=null;
        reject(request.error);
      };

      request.onblocked=()=>{
        connection=null;
        reject(Error('Experiment database is blocked'));
      };
    });

    return connection;
  }

  async function transaction(mode,operation){
    const db=await open();

    return new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,mode);
      const store=tx.objectStore(STORE);

      let request;

      tx.oncomplete=()=>resolve(request.result);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(
        tx.error||Error('Transaction aborted')
      );

      try{
        request=operation(store);
      }catch(e){
        tx.abort();
        reject(e);
      }
    });
  }

  function sanitize(value){
    return JSON.parse(JSON.stringify(value,(key,val)=>{
      const normalized=key
        .toLowerCase()
        .replace(/[^a-z0-9]/g,'');

      const forbidden=[
        'access',
        'accesscode',
        'apikey',
        'mathlabapikey',
        'mathlabaccesscode',
        'authorization',
        'xapikey',
        'xlabaccess',
        'password',
        'secret',
        'token',
        'headers'
      ];

      return forbidden.includes(normalized)
        ? undefined
        : val;
    }));
  }

  function validate(result){
    if(!result||typeof result!=='object'){
      throw Error('Invalid experiment record');
    }

    if(result.format!=='mathlab-batch-experiment/1'){
      throw Error('Unsupported experiment format');
    }

    if(!Array.isArray(result.dataset)||
       !Array.isArray(result.rows)){
      throw Error('Experiment dataset or results missing');
    }

    if(!result.config||
       typeof result.config!=='object'){
      throw Error('Experiment configuration missing');
    }

    if(!Number.isInteger(result.total)||
       result.total!==result.dataset.length||
       result.rows.length>result.total){
      throw Error('Inconsistent experiment size');
    }

    if(!result.finished){
      throw Error('Finish or stop the experiment first');
    }

    return sanitize(result);
  }

  function summarize(result){
    const rows=result.rows;

    const proportions=rows
      .map(r=>r.proportion)
      .filter(p=>typeof p==='number'&&
        Number.isFinite(p)&&p>=0&&p<=1);

    return {
      total:result.total,
      processed:rows.length,

      exact:rows.filter(
        r=>r.exact===true
      ).length,

      satisfied:rows.filter(
        r=>r.conclusion==='THRESHOLD SATISFIED'
      ).length,

      candidates:rows.filter(
        r=>r.conclusion==='COUNTEREXAMPLE CANDIDATE'||
           r.status==='COUNTEREXAMPLE CANDIDATE'
      ).length,

      minimum:proportions.length
        ? Math.min(...proportions)
        : null,

      mean:proportions.length
        ? proportions.reduce((a,b)=>a+b,0)/
          proportions.length
        : null
    };
  }

  async function save(name,notes,result){
    const clean=validate(result);
    const now=new Date().toISOString();

    const record={
      format:'mathlab-saved-experiment/1',
      id:crypto.randomUUID(),

      name:String(name||'Untitled experiment')
        .trim().slice(0,200)||'Untitled experiment',

      notes:String(notes||'').slice(0,20000),

      created:now,
      updated:now,

      summary:summarize(clean),
      experiment:clean
    };

    await transaction(
      'readwrite',
      store=>store.add(record)
    );

    return record;
  }

  async function list(){
    const records=await transaction(
      'readonly',
      store=>store.getAll()
    );

    return records.sort(
      (a,b)=>b.updated.localeCompare(a.updated)
    );
  }

  async function get(id){
    const record=await transaction(
      'readonly',
      store=>store.get(id)
    );

    if(!record){
      throw Error('Experiment not found');
    }

    return record;
  }

  async function remove(id){
    await transaction(
      'readwrite',
      store=>store.delete(id)
    );
  }

  async function rename(id,name,notes){
    const record=await get(id);

    record.name=String(name||'Untitled experiment')
      .trim().slice(0,200)||'Untitled experiment';

    record.notes=String(notes||'').slice(0,20000);
    record.updated=new Date().toISOString();

    await transaction(
      'readwrite',
      store=>store.put(record)
    );

    return record;
  }

  async function importRecord(data){
    if(!data||typeof data!=='object'){
      throw Error('Invalid import');
    }

    if(data.format==='mathlab-saved-experiment/1'){
      return save(
        data.name,
        data.notes,
        data.experiment
      );
    }

    if(data.format==='mathlab-batch-experiment/1'){
      return save('Imported experiment','',data);
    }

    throw Error('Unsupported import format');
  }

  root.MathLabExperiments={
    open,
    save,
    list,
    get,
    remove,
    rename,
    importRecord,
    summarize
  };

})(window);

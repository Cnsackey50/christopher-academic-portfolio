'use strict';

importScripts(
  '/assets/mathlab.js',
  '/assets/mathlab-generator.js'
);

self.onmessage=function(event){
  try{
    const dataset=MathLabGenerator.generate(
      event.data
    );

    self.postMessage({
      ok:true,
      dataset
    });

  }catch(error){
    self.postMessage({
      ok:false,
      error:error.message
    });
  }
};

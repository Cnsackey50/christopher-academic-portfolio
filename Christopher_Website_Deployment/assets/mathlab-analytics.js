(function(root){
  'use strict';

  const NS='http://www.w3.org/2000/svg';

  function element(tag,text,className){
    const e=document.createElement(tag);
    if(text!==undefined)e.textContent=text;
    if(className)e.className=className;
    return e;
  }

  function svgElement(tag,attrs,text){
    const e=document.createElementNS(NS,tag);
    Object.entries(attrs).forEach(([k,v])=>
      e.setAttribute(k,v)
    );
    if(text!==undefined)e.textContent=text;
    return e;
  }

  function proportion(row){
    return typeof row.proportion==='number' &&
      Number.isFinite(row.proportion) &&
      row.proportion>=0 &&
      row.proportion<=1
      ? row.proportion : null;
  }

  function outcome(row){
    if(row.status==='ERROR')return 'Error';

    if(row.conclusion==='THRESHOLD SATISFIED')
      return 'Satisfied';

    if(row.conclusion==='COUNTEREXAMPLE CANDIDATE' ||
       row.status==='COUNTEREXAMPLE CANDIDATE')
      return 'Candidate';

    if(['UNKNOWN','UNRESOLVED','SKIPPED']
       .includes(row.status) ||
       row.conclusion==='UNRESOLVED')
      return 'Unresolved';

    return 'Other';
  }

  const colors={
    Satisfied:'#168475',
    Candidate:'#d49a32',
    Unresolved:'#94a3b8',
    Error:'#c45b5b',
    Other:'#64748b'
  };

  function mount(host){
    host.replaceChildren();

    const heading=element('h3','Research Analytics');
    const description=element('p',
      'Run an experiment to populate the dashboard.'
    );

    const metrics=element('div',undefined,
      'mla-metrics');

    const charts=element('div',undefined,
      'mla-charts');

    const barCard=element('div',undefined,
      'mla-card');

    const barHost=element('div');

    barCard.append(
      element('h4','Good-vertex proportions'),
      barHost
    );

    const distribution=element('div',undefined,
      'mla-card');

    const distributionHost=element('div');

    distribution.append(
      element('h4','Outcome distribution'),
      distributionHost
    );

    charts.append(barCard,distribution);

    const controls=element('div',undefined,
      'mla-controls');

    const filter=element('select');
    filter.setAttribute('aria-label','Filter outcomes');

    ['All','Satisfied','Candidate','Unresolved',
     'Error','Other'].forEach(name=>{
      const option=element('option',name);
      option.value=name;
      filter.appendChild(option);
    });

    const sort=element('select');
    sort.setAttribute('aria-label','Sort results');

    [
      ['original','Dataset order'],
      ['ascending','Lowest proportion first'],
      ['descending','Highest proportion first'],
      ['vertices','Largest graph first']
    ].forEach(([value,label])=>{
      const option=element('option',label);
      option.value=value;
      sort.appendChild(option);
    });

    controls.append(filter,sort);

    const records=element('div',undefined,
      'mla-records');

    host.append(
      heading,description,metrics,
      charts,
      element('h4','Explore individual results'),
      controls,records
    );

    let current=null;

    function metric(label,value){
      const card=element('div',undefined,'mla-card');
      card.append(
        element('small',label),
        element('strong',value)
      );
      return card;
    }

    function drawBars(rows,threshold){
      barHost.replaceChildren();

      if(!rows.some(r=>proportion(r)!==null)){
        barHost.appendChild(element('p',
          'No good-vertex proportions available.'
        ));
        return;
      }

      const width=Math.max(440,rows.length*48+70);
      const height=270;
      const top=30;
      const bottom=220;
      const plotHeight=bottom-top;

      const svg=svgElement('svg',{
        viewBox:`0 0 ${width} ${height}`,
        role:'img',
        'aria-label':'Good-vertex proportion chart'
      });

      [0,.25,.5,.75,1].forEach(p=>{
        const y=bottom-p*plotHeight;

        svg.append(
          svgElement('line',{
            x1:48,x2:width-12,y1:y,y2:y,
            stroke:'currentColor',opacity:'.12'
          }),
          svgElement('text',{
            x:40,y:y+4,
            'text-anchor':'end',
            'font-size':11,fill:'currentColor'
          },Math.round(p*100)+'%')
        );
      });

      const step=(width-65)/rows.length;

      rows.forEach((row,i)=>{
        const p=proportion(row);
        const x=48+i*step;
        const w=Math.min(30,step-8);

        if(p!==null){
          const bar=svgElement('rect',{
            x,y:bottom-p*plotHeight,
            width:w,height:p*plotHeight,
            rx:3,fill:colors[outcome(row)]
          });

          bar.appendChild(svgElement('title',{},
            `Graph ${i+1}: ${(p*100).toFixed(2)}%`
          ));

          svg.appendChild(bar);

          svg.appendChild(svgElement('text',{
            x:x+w/2,
            y:bottom-p*plotHeight-7,
            'text-anchor':'middle',
            'font-size':10,fill:'currentColor'
          },(p*100).toFixed(1)+'%'));

        }else{
          svg.appendChild(svgElement('text',{
            x:x+w/2,y:bottom-8,
            'text-anchor':'middle',
            fill:'currentColor'
          },'?'));
        }

        svg.appendChild(svgElement('text',{
          x:x+w/2,y:bottom+20,
          'text-anchor':'middle',
          'font-size':11,fill:'currentColor'
        },'G'+(i+1)));
      });

      if(Number.isFinite(threshold) &&
         threshold>=0 && threshold<=1){

        const y=bottom-threshold*plotHeight;

        svg.appendChild(svgElement('line',{
          x1:48,x2:width-12,y1:y,y2:y,
          stroke:'#c45b5b',
          'stroke-width':2,
          'stroke-dasharray':'6 4'
        }));

        barHost.appendChild(element('p',
          'Dashed line: '+(threshold*100).toFixed(2)+
          '% research threshold.'
        ));
      }

      barHost.appendChild(svg);
    }

    function drawDistribution(rows){
      distributionHost.replaceChildren();

      if(!rows.length){
        distributionHost.appendChild(
          element('p','No results yet.')
        );
        return;
      }

      const counts={};

      rows.forEach(row=>{
        const key=outcome(row);
        counts[key]=(counts[key]||0)+1;
      });

      const svg=svgElement('svg',{
        viewBox:'0 0 160 160',
        role:'img',
        'aria-label':'Research outcome distribution'
      });

      const circumference=2*Math.PI*56;
      let offset=0;

      Object.entries(counts).forEach(([name,count])=>{
        const length=count/rows.length*circumference;

        svg.appendChild(svgElement('circle',{
          cx:80,cy:80,r:56,
          fill:'none',
          stroke:colors[name],
          'stroke-width':22,
          'stroke-dasharray':
            `${length} ${circumference-length}`,
          'stroke-dashoffset':-offset,
          transform:'rotate(-90 80 80)'
        }));

        offset+=length;
      });

      svg.append(
        svgElement('text',{
          x:80,y:80,
          'text-anchor':'middle',
          'font-size':26,
          'font-weight':700,
          fill:'currentColor'
        },rows.length),
        svgElement('text',{
          x:80,y:98,
          'text-anchor':'middle',
          'font-size':11,
          fill:'currentColor'
        },'Graphs')
      );

      distributionHost.appendChild(svg);

      Object.entries(counts).forEach(([name,count])=>{
        const line=element('div',undefined,'mla-legend');
        const dot=element('span');
        dot.style.background=colors[name];

        line.append(
          dot,
          element('span',name),
          element('strong',
            `${count} (${(100*count/rows.length)
              .toFixed(1)}%)`)
        );

        distributionHost.appendChild(line);
      });
    }

    function renderRecords(){
      records.replaceChildren();
      if(!current)return;

      let rows=current.rows.map((row,index)=>({
        row,index
      }));

      if(filter.value!=='All'){
        rows=rows.filter(x=>
          outcome(x.row)===filter.value
        );
      }

      if(sort.value==='ascending' ||
         sort.value==='descending'){
        rows.sort((a,b)=>{
          const x=proportion(a.row);
          const y=proportion(b.row);

          if(x===null)return y===null?0:1;
          if(y===null)return -1;

          return sort.value==='ascending'
            ? x-y : y-x;
        });
      }

      if(sort.value==='vertices'){
        rows.sort((a,b)=>
          b.row.vertices-a.row.vertices
        );
      }

      if(!rows.length){
        records.appendChild(element('p',
          'No matching results.'
        ));
        return;
      }

      rows.forEach(({row,index})=>{
        const details=element('details');
        const p=proportion(row);

        const summary=element('summary',
          `Graph ${index+1} | `+
          `${row.vertices} vertices | `+
          `${row.status} | `+
          (p===null?'—':(100*p).toFixed(2)+'%')
        );

        details.append(
          summary,
          element('p',
            row.conclusion||row.reason||row.status
          )
        );

        const pre=element('pre');
        pre.textContent=JSON.stringify(row,null,2);
        details.appendChild(pre);

        records.appendChild(details);
      });
    }

    function update(result){
      current=result;

      const rows=result.rows;
      const config=result.config||{};
      const threshold=['optimize','threshold'].includes(config.mode)
        ? config.numerator/config.denominator
        : NaN;

      description.textContent=
        `${rows.length}/${result.total} graphs processed`+
        (config.target?' | Target: '+config.target:'');

      const values=rows.map(proportion)
        .filter(p=>p!==null);

      const exact=rows.filter(r=>r.exact===true).length;

      metrics.replaceChildren(
        metric('Processed',rows.length+'/'+result.total),
        metric('Exact results',exact),
        metric('Threshold satisfied',
          rows.filter(r=>outcome(r)==='Satisfied').length),
        metric('Candidates',
          rows.filter(r=>outcome(r)==='Candidate').length),
        metric('Mean reported proportion',
          values.length
            ? (100*values.reduce((a,b)=>a+b,0)/
                values.length).toFixed(2)+'%'
            : '—'),
        metric('Minimum reported proportion',
          values.length
            ? (100*Math.min(...values)).toFixed(2)+'%'
            : '—')
      );

      drawBars(rows,threshold);
      drawDistribution(rows);
      renderRecords();
    }

    filter.onchange=renderRecords;
    sort.onchange=renderRecords;

    return {update};
  }

  root.MathLabAnalytics={mount};

})(window);

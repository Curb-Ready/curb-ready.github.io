/* Curb Ready photo upload helper (used by order.html and submit.html).
   Phone photos are 3-5 MB each and the form host caps an email at 10 MB total,
   so photos are shrunk in the browser to fit, then each one is sent in its own
   file field (photo_01, photo_02, ...) so none are dropped. No uploads happen
   here: the page's normal form submit sends everything. */
(function(){
  var LIMIT=9*1024*1024; // stay under the host's 10 MB total
  var STEPS=[[2400,.86],[2048,.82],[1600,.80],[1600,.68],[1280,.68],[1024,.60]];
  function mb(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';}
  function pad(n){return (n<10?'0':'')+n;}
  function canSplit(){try{return !!new DataTransfer().items;}catch(e){return false;}}
  function load(file){
    return new Promise(function(res,rej){
      var u=URL.createObjectURL(file),im=new Image();
      im.onload=function(){res({im:im,done:function(){URL.revokeObjectURL(u);}});};
      im.onerror=function(){URL.revokeObjectURL(u);rej(new Error('unreadable'));};
      im.src=u;
    });
  }
  function encode(im,edge,q){
    var w=im.naturalWidth,h=im.naturalHeight,s=Math.min(1,edge/Math.max(w,h));
    var c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s));
    var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    x.drawImage(im,0,0,c.width,c.height);
    return new Promise(function(res){c.toBlob(function(b){c.width=c.height=0;res(b);},'image/jpeg',q);});
  }
  function shrink(file,budget,n){
    if(file.size<=budget)return Promise.resolve(file);
    return load(file).then(function(r){
      var i=0,best=null;
      function next(){
        if(i>=STEPS.length){r.done();return best;}
        var st=STEPS[i++];
        return encode(r.im,st[0],st[1]).then(function(b){
          if(b&&(!best||b.size<best.size))best=b;
          if(b&&b.size<=budget){r.done();return b;}
          return next();
        });
      }
      return next();
    }).then(function(b){
      return b&&b.size<file.size?new File([b],'photo-'+pad(n)+'.jpg',{type:'image/jpeg'}):file;
    }).catch(function(){return file;}); // e.g. HEIC on a browser that can't open it
  }
  /* opts: form, input, list, cap() -> max photos, help() -> idle text, over(n,cap) -> message */
  window.CRPhotos=function(opts){
    var files=[],busy=false,run=0;
    function total(){return files.reduce(function(t,f){return t+f.size;},0);}
    function line(text,cls){var d=document.createElement('div');if(cls)d.className=cls;d.textContent=text;d.style.whiteSpace='normal';opts.list.appendChild(d);}
    function render(){
      opts.list.textContent='';
      if(busy){line('Getting your photos ready to send…');return;}
      if(!files.length){line(opts.help());return;}
      var cap=opts.cap(),over=files.length>cap,big=total()>LIMIT;
      if(over){line(opts.over(files.length,cap),'over');return;}
      line(files.length+' of '+cap+' photos, '+mb(total())+' total',big?'over':'');
      if(big)line('Too large to send here. Remove a few, or text the rest.','over');
    }
    function pick(){
      var mine=++run,src=Array.prototype.slice.call(opts.input.files);
      files=src;
      if(!src.length||src.length>opts.cap()){busy=false;render();return;}
      busy=true;render();
      var budget=Math.floor(LIMIT/src.length),out=[];
      src.reduce(function(p,f,i){
        return p.then(function(){if(mine!==run)return;return shrink(f,budget,i+1).then(function(g){out.push(g);});});
      },Promise.resolve()).then(function(){
        if(mine!==run)return;
        files=out;busy=false;render();
      });
    }
    opts.input.addEventListener('change',pick);
    render();
    return {
      refresh:function(){if(opts.input.files.length)pick();else render();},
      /* returns an error message, or '' when the photos are attached and good to go */
      prepare:function(){
        if(busy)return 'Your photos are still getting ready. Give it a few seconds and tap send again.';
        var cap=opts.cap();
        if(files.length>cap)return opts.over(files.length,cap);
        if(total()>LIMIT)return 'Your photos are too large to send here. Remove a few, or text the rest to 713-351-9285.';
        Array.prototype.slice.call(opts.form.querySelectorAll('input[data-cr-photo]')).forEach(function(n){n.remove();});
        if(files.length&&canSplit()){
          files.forEach(function(f,i){
            var d=new DataTransfer();d.items.add(f);
            var n=document.createElement('input');
            n.type='file';n.name='photo_'+pad(i+1);n.hidden=true;n.setAttribute('data-cr-photo','');
            n.files=d.files;opts.form.appendChild(n);
          });
          opts.input.removeAttribute('name'); // already sent one per field above
        }
        return '';
      }
    };
  };
})();

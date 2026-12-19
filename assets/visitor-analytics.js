(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const consentKey = "swathi:analytics-consent:v2";
  const anonymousKey = "swathi:anonymous-browser:v1";
  let config, sent = false, memoryConsent = null;
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k,v) => { try { localStorage.setItem(k,v); } catch {} };
  const remove = k => { try { localStorage.removeItem(k); } catch {} };
  const setStatus = text => $("analytics-status").textContent = text;
  function choice(value) {
    if ((navigator.globalPrivacyControl===true || navigator.doNotTrack==="1") && value==="accepted") { setStatus("Your browser privacy signal suppresses analytics."); return; }
    memoryConsent=value;set(consentKey,value);
    $("analytics-choice").hidden=true;
    $("analytics-preferences").textContent = "Analytics preferences";
    if (value === "accepted") {
      setStatus("Optional visitor analytics enabled on this browser.");
      capture();
    } else {
      remove(anonymousKey);
      setStatus("Optional visitor analytics declined on this browser.");
    }
  }
  async function capture() {
    if (sent || !config || (memoryConsent||get(consentKey))!=="accepted" || !config.projectToken || navigator.globalPrivacyControl === true || navigator.doNotTrack === "1") return;
    sent=true;
    let id=get(anonymousKey);
    if(!id){id=crypto.randomUUID();set(anonymousKey,id)}
    try{
      // Public write-only project token. No SDK, autocapture, session replay, identity or referrer.
      const response=await fetch(config.ingestHost+"/i/v0/e/", {
        method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,credentials:"omit",referrerPolicy:"no-referrer",
        body:JSON.stringify({api_key:config.projectToken,event:"swathi_pageview",distinct_id:id,properties:{site:"swathi-case-review",city_aggregate_consent:true,$process_person_profile:false}})
      });
      if(!response.ok)throw Error("Ingestion error");
      setStatus("Analytics enabled; visit received. Published counts refresh separately.");
    }catch{ sent=false; setStatus("Analytics enabled; this visit could not be confirmed. The page remains available."); }
  }
  $("analytics-accept").addEventListener("click",()=>choice("accepted"));
  $("analytics-decline").addEventListener("click",()=>choice("denied"));
  $("analytics-preferences").addEventListener("click",()=>{$("analytics-choice").hidden=false;$("analytics-accept").focus();});
  if(navigator.globalPrivacyControl===true || navigator.doNotTrack==="1"){
    set(consentKey,"denied");remove(anonymousKey);$("analytics-choice").hidden=true;setStatus("Your browser’s privacy signal suppresses analytics.");
  }else if(get(consentKey)==="accepted")setStatus("Optional visitor analytics enabled on this browser.");
  else if(get(consentKey)==="denied")setStatus("Optional visitor analytics declined on this browser.");
  else {$("analytics-choice").hidden=false;setStatus("Analytics are optional and off until accepted.");}
  async function map(stats) {
    const ns="http://www.w3.org/2000/svg", svg=$("visitor-map");
    const shapes=await fetch("assets/world-map.json").then(r=>{if(!r.ok)throw Error();return r.json()});
    const visits=new Map((stats?.countries||[]).map(x=>[x.code,x.visitors]));
    const levels=["#303c40","#36685f","#4d9a87","#8bd7bf"];
    for(const country of shapes){
      const p=document.createElementNS(ns,"path");
      p.setAttribute("d",country.path);p.setAttribute("fill-rule","evenodd");
      const n=visits.get(country.code);
      p.setAttribute("fill",n>=100?levels[3]:n>=20?levels[2]:n>=5?levels[1]:levels[0]);
      p.setAttribute("stroke","#1b2629");p.setAttribute("stroke-width",".55");
      const title=document.createElementNS(ns,"title");
      title.textContent=country.name+(n>=5?" — "+n.toLocaleString()+" opted-in browsers":" — no published count");
      p.append(title);svg.append(p);
    }
    const tbody=$("visitor-countries");
    const display=new Intl.DisplayNames(["en"],{type:"region"});
    for(const x of stats?.countries||[]){
      const row=document.createElement("tr"), name=document.createElement("th"), total=document.createElement("td");
      name.scope="row";name.textContent=display.of(x.code)||x.code;total.textContent=x.visitors.toLocaleString();row.append(name,total);tbody.append(row);
    }
    $("visitor-country-table").hidden=!(stats?.countries?.length);
    const cities=(stats?.cities||[]).filter(c=>c.visitors>=5);
    const rows=$("visitor-cities");
    for(const c of cities){
      const row=document.createElement("tr"), city=document.createElement("th"), country=document.createElement("td"), count=document.createElement("td");
      city.scope="row";city.textContent=c.city;country.textContent=display.of(c.code)||c.code;count.textContent=c.visitors.toLocaleString();row.append(city,country,count);rows.append(row);
    }
    $("visitor-city-table").hidden=!cities.length;
    $("city-status").textContent=!Array.isArray(stats?.cities)?"City aggregates are awaiting the first refresh.":cities.length?"City counts over the last 30 days. A browser may appear in more than one city.":"No city has a published count yet. At least five consenting browsers per city are required.";
    if(!cities.length)return;
    // Coordinates are from a public gazetteer, never from individual events.
    let places;
    try{places=await fetch("assets/city-centres.json").then(r=>{if(!r.ok)throw Error();return r.json()})}
    catch{$("city-status").textContent+=" City markers could not load; the table remains available.";return;}
    const norm=s=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().trim();
    let plotted=0;
    for(const c of cities){
      const matches=places.filter(p=>p[0]===c.code&&p[1].some(n=>norm(n)===norm(c.city)));
      if(matches.length!==1)continue; // Don't guess ambiguous or unknown centres.
      const [, ,lat,lon]=matches[0], x=(lon+180)*2.75,y=232.5-lat*2.8;
      if(x<0||x>990||y<0||y>450)continue;
      const marker=document.createElementNS(ns,"circle");
      marker.setAttribute("cx",x);marker.setAttribute("cy",y);marker.setAttribute("r",Math.min(10,4+Math.log2(c.visitors)));
      marker.setAttribute("fill","#ffd18a");marker.setAttribute("fill-opacity",".9");marker.setAttribute("stroke","#20292c");marker.setAttribute("stroke-width","1.5");
      marker.setAttribute("tabindex","0");marker.setAttribute("aria-label",c.city+", "+display.of(c.code)+": "+c.visitors+" consenting browsers");
      const title=document.createElementNS(ns,"title");title.textContent=c.city+", "+display.of(c.code)+" — "+c.visitors.toLocaleString()+" consenting browsers";marker.append(title);svg.append(marker);plotted++;
    }
    if(plotted<cities.length)$("city-status").textContent+=" Some cities appear only in the table because a unique public centre could not be matched.";

  }
  (async()=>{
    let stats=null;
    try{
      config=await fetch("assets/analytics-config.json",{cache:"no-store"}).then(r=>r.json());
      capture();
      stats=await fetch(config.statsUrl+"?version="+Math.floor(Date.now()/300000),{cache:"no-cache",credentials:"omit",referrerPolicy:"no-referrer"}).then(r=>{if(!r.ok)throw Error();return r.json()});
      if(stats.status!=="ready"){ $("stats-status").textContent="Visit collection is enabled for consenting readers; published aggregates are awaiting the first authorised refresh.";stats=null; }
      else{
        $("visitor-total").textContent=stats.visitors.toLocaleString();$("pageview-total").textContent=stats.pageviews.toLocaleString();
        $("stats-status").textContent="Last refreshed "+new Date(stats.generated_at).toLocaleString()+" · Hourly snapshot; recent visits may not yet appear. Only consenting browsers are counted.";
        const time=new Date(stats.generated_at).getTime();if(Date.now()-time>86400000*2)$("stats-status").textContent+=" · Data may be stale.";
      }
    }catch{ $("stats-status").textContent="Visitor totals are not yet available. No numbers are estimated."; }
    try{await map(stats)}catch{$("map-note").textContent="Map could not load. Any published country totals are listed below."}
  })();
})();

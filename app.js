{
'use strict';
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine=matchMedia('(pointer: fine)').matches;
const isChromium=!!window.chrome&&/Chrome|Chromium|Edg/.test(navigator.userAgent)&&!/Firefox|FxiOS/.test(navigator.userAgent);
const root=document.documentElement;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), lerp=(a,b,t)=>a+(b-a)*t;
const img=(id,s='t')=>`img/${id}_${s}.webp`;
const DRIVE_FILE=id=>`https://drive.google.com/file/d/${id}/view`;
const DRIVE_DIR=id=>`https://drive.google.com/drive/folders/${id}`;
const pad2=n=>String(n).padStart(2,'0');
document.body.classList.add('js-anim');

/* =========================================================
   LIQUID GLASS
   ========================================================= */
function makeMap(w,h,kind){
  const S=.25,W=Math.max(8,Math.round(w*S)),H=Math.max(8,Math.round(h*S));
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),d=g.createImageData(W,H);
  const band=Math.min(w,h)*.5*S, edge=Math.min(34*S,band), rad=Math.min(28*S,band);
  const sdf=(x,y)=>{const qx=Math.abs(x)-W/2+rad,qy=Math.abs(y)-H/2+rad;return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-rad};
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const x=i+.5-W/2,y=j+.5-H/2;let dx=0,dy=0;
    if(kind==='lens'){const r=Math.hypot(x/(W/2),y/(H/2));if(r<1){const k=1-r*r;dx=-x/(W/2)*k;dy=-y/(H/2)*k}}
    else{const dist=-sdf(x,y);if(dist<edge){const e=.5,gx=(sdf(x+e,y)-sdf(x-e,y))/(2*e),gy=(sdf(x,y+e)-sdf(x,y-e))/(2*e);const t=Math.pow(1-clamp(dist/edge,0,1),2);dx=-gx*t;dy=-gy*t}}
    const o=(j*W+i)*4;d.data[o]=clamp(128+dx*127,0,255);d.data[o+1]=clamp(128+dy*127,0,255);d.data[o+2]=128;d.data[o+3]=255}
  g.putImageData(d,0,0);return c.toDataURL();
}
const liquid=isChromium&&fine&&!reduce;
const SVGNS='http://www.w3.org/2000/svg';let lgN=0;
function liquidize(scope=document){
  if(!liquid)return;
  const defs=$('svg.defs');
  $$('.lg',scope).forEach(el=>{
    const w=Math.round(el.offsetWidth),h=Math.round(el.offsetHeight);if(!w||!h)return;
    if(el._lw===w&&el._lh===h)return;el._lw=w;el._lh=h;
    let f=el._lf;
    if(!f||!f.isConnected){f=document.createElementNS(SVGNS,'filter');f.id='lg'+(lgN++);f.setAttribute('color-interpolation-filters','sRGB');f.setAttribute('filterUnits','userSpaceOnUse');
      f.innerHTML='<feImage result="map" preserveAspectRatio="none"/><feGaussianBlur in="SourceGraphic" stdDeviation="1.4" result="soft"/><feDisplacementMap in="soft" in2="map" scale="40" xChannelSelector="R" yChannelSelector="G" result="bent"/><feColorMatrix in="bent" type="saturate" values="1.5"/>';
      defs.appendChild(f);el._lf=f;el.style.setProperty('-webkit-backdrop-filter',`url(#${f.id}) brightness(1.06)`);el.style.setProperty('backdrop-filter',`url(#${f.id}) brightness(1.06)`)}
    f.setAttribute('x',0);f.setAttribute('y',0);f.setAttribute('width',w);f.setAttribute('height',h);
    const im=f.querySelector('feImage');im.setAttribute('x',0);im.setAttribute('y',0);im.setAttribute('width',w);im.setAttribute('height',h);im.setAttribute('href',makeMap(w,h,'rect'));
  });
}
if(liquid){try{const lm=$('#lensMap');lm.setAttribute('href',makeMap(92,92,'lens'));root.classList.add('liquid')}catch(e){}}

/* =========================================================
   SATELLITE SKY
   ========================================================= */
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const PAL=[['#060709','#16191d','#4f565c'],['#090706','#221712','#6e5646'],['#060807','#151b17','#4c5a4f'],['#05070a','#121a20','#47576a'],['#090806','#1d1812','#655a48']].map(p=>p.map(hex));
const pal=PAL[0].map(c=>c.slice());let palTarget=0;
const sky={ok:false,mouse:[.5,.5],mv:0,zoom:1.2,c:[.5,.5],draw(){}};
(function(){
  const cv=$('#sky');let gl;try{gl=cv.getContext('webgl',{antialias:false,alpha:false})}catch(e){}
  if(!gl)return;
  const vs='attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0,1);}';
  const fs=`precision highp float;uniform sampler2D T;uniform vec2 R,M,C;uniform float t,MV,Z;uniform vec3 P0,P1,P2;varying vec2 v;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  vec2 cover(vec2 s){float a=R.x/R.y;if(a>1.)s.y/=a;else s.x*=a;return s;}
  void main(){vec2 st=cover(v-.5);vec2 uv=C+st/Z;
    float q=n(uv*5.+vec2(t*.03,0.)),q2=n(uv*9.-vec2(0.,t*.035));uv+=vec2(q-.5,q2-.5)*.007;
    vec2 mu=C+cover(M-.5)/Z;float d=distance(uv,mu);uv+=normalize(uv-mu+1e-5)*sin(d*120.-t*5.)*.004*exp(-d*16.)*MV;
    uv=1.-abs(mod(uv,2.)-1.);vec3 s=texture2D(T,uv).rgb;
    float k=clamp(s.r*.85+s.b*.5-s.g*.18,0.,1.);
    vec3 col=k<.5?mix(P0,P1,k*2.):mix(P1,P2,(k-.5)*2.);
    col+=P2*s.b*.22;
    float vg=smoothstep(1.2,.2,length((v-.5)*vec2(1.,.9))*1.35);col*=mix(.42,1.,vg)*.92;gl_FragColor=vec4(col,1.);}`;
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(o);return o};
  let pr;try{pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);gl.useProgram(pr)}catch(e){console.warn(e);return}
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const U={};['T','R','M','C','t','MV','Z','P0','P1','P2'].forEach(k=>U[k]=gl.getUniformLocation(pr,k));
  const tex=gl.createTexture();const im=new Image();
  im.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,tex);try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,im)}catch(e){return};
    [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER].forEach(p=>gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR));
    [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T].forEach(p=>gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE));sky.ok=true;cv.style.background='none'};
  im.src=window.SKY_DATA||'img/sky.webp';
  function size(){const dpr=Math.min(devicePixelRatio||1,1.5);cv.width=Math.round(innerWidth*dpr);cv.height=Math.round(innerHeight*dpr);gl.viewport(0,0,cv.width,cv.height)}
  size();addEventListener('resize',size);
  sky.draw=t=>{if(!sky.ok)return;gl.uniform1i(U.T,0);gl.uniform2f(U.R,cv.width,cv.height);gl.uniform2f(U.M,sky.mouse[0],sky.mouse[1]);gl.uniform2f(U.C,sky.c[0],sky.c[1]);
    gl.uniform1f(U.t,t);gl.uniform1f(U.MV,sky.mv);gl.uniform1f(U.Z,sky.zoom);gl.uniform3fv(U.P0,pal[0]);gl.uniform3fv(U.P1,pal[1]);gl.uniform3fv(U.P2,pal[2]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)};
})();

/* =========================================================
   CONTENT
   ========================================================= */
const ID={
  p102:'1h0DatsXs9idPzuOG3ZoekV-wLl78ZhtS',p91:'1YCeFZwevZH4DLzTnY0WqhOdIGy6T_G2I',p443:'1hXnVIf8I0WZ8K0R264WT-HZTtFIikYJo',rural:'1hCZ4yyRt4w0bXejjUnO7X0MfFsZrKFtL',
  iccit:'1ID60DicPXY7TtMXSHG78uLL1zIlxpm7u',efast:'1Kgop1pO5IajgSCT-Un-PbYuC9m1vFY4q',p934:'1bAXPG6_Q0wEmXH4S8nZzAreCB_RFLB0w',nexus:'1_TZME1tcmlnjOBF9cawEmfkfBhmekkRk',
  accepted:'1nxkC8BuksTk-Zh7tAkbNXi_2uEzpND4L',review:'1GwGm_sqRf0CGGdCXKagauhpQnOErFVpf',paper:'1HZXaL_hvo5S2Z9svPs1OgCYSNHJau0u-',
  dre:'1riLmYt_EMJOt2NaEfrxEIl9sd4A5OjlK',gazipur:'14CSUPr-NTUBFa5tPXwsYOgv4VTY2SnN8',raj:'1fufjaP0OxN8MvH1yZfMAQ3R3vq9KFEr6',sirajganj:'1uaEgCe4VnWuXoD-JHQ9NwW7jjBnuywjC',
  ndvi:'1YIwa2TZS1abPlFueXMT5ANiH42O1DrvT',ipynb:'1HWO0fPv0kppADcEAdEeJ1_-ldfgTl3Fb',landsat:'1V2Ta72pwQ5xnQcI1cZtfcEpJgSiI-1g1',prof:'1d39t_XWS7Id2SCC5pXh2frw30kOJbYNE',
  isee:'1uidZCBV5Vq0JnuzzKWXLAz2-m8AfjICf',aero:'152uVv_VBeNwnOVm2PoMM48606jqS8we0',kazipur:'1sEz6SGaELqLq3r8o31kpqA6UlY84nVO9'
};
const SCOPES={
  heat:{name:'Heat and urban form',items:[ID.p102,ID.p91,ID.ndvi]},
  drought:{name:'Barind drought study',items:[ID.dre,ID.iccit,ID.efast]},
  gazipur:{name:'Gazipur groundwater maps',items:[ID.gazipur,'1Yzl_JGxem36PsMqnSLpa6l0KuogsgDDB','1mNLwAsTzZhpQ_H7fVDmgysaSgJgIyvfr','1_cK7PeLapFB1FEGgJEh8arQ85TS4SWWz','13_sNt-OGK3PHbl2t62yeWZa2t6UfnTMy','1npXY0OrvnNvu9Orxe7ki0q0bahpRpx9W','1jvk2uuYdQqeTBHd6wmES77g1g4kSRb-q','1uVfdjEERnOCxnZaCrL-JpfMnfCIY38NW']},
  barnoi:{name:'Barnoi River',items:[ID.raj,'1m-YgiHfvOAkd9fY5YyM5UnqPxq4gAGHV','1H-_zUIKKPV0WhH6bCLtpfR3D7dZZyenL','1nKU18ozQi-3LJGGzIGtE8mxJpA6kZkCI','1vVQCpdnGsIArWNqnjgvln55OeVATEIBO','1T6H_fPhnIOxKiEiV30U9dSlCbk-rVLLu','1IxRJRRAa9caEjW8j0vgE69e2bEoA8LYO','1ZRkNPnJQie9lepRrv5kgF5fVhTa454mI',ID.isee]},
  thesis:{name:'Sirajganj thesis data',items:[ID.landsat,ID.ipynb,ID.sirajganj,ID.ndvi,ID.kazipur]},
  p1:{name:'Urban geometry paper',items:[ID.p102,ID.ndvi]},
  p2:{name:'Heat and mobility paper',items:[ID.p91]},
  p3:{name:'Drought NELD and LLA paper',items:[ID.iccit,ID.dre]},
  p4:{name:'Barind NELD abstract',items:[ID.efast,ID.dre]},
  p5:{name:'Barnoi waste behaviour paper',items:[ID.isee,ID.raj,'1m-YgiHfvOAkd9fY5YyM5UnqPxq4gAGHV','1vVQCpdnGsIArWNqnjgvln55OeVATEIBO','1T6H_fPhnIOxKiEiV30U9dSlCbk-rVLLu']},
  p7:{name:'Grameen Nexus paper',items:[ID.rural,ID.nexus]},
  p8:{name:'Aerotropolis paper',items:[ID.aero]},
  p9:{name:'Library open space paper',items:[ID.p443]},
  p11:{name:'Fuzzy MCDA paper',items:[ID.p934]}
};

const GAZI=[['1p3__6UTlzX8SX_P41Ed3wWOlP6RIMChA','WQI'],['1_0pqS5N5aBZ6fKgMstAVu29CnLL71WC8','EWQI'],['1io7XXibsSd75EsIbKfy66A3wcwJPOuY2','TMPI'],['1Osc1-YehG7LW6SMR_SUkUz9FSxT5ROLt','TMCL'],['1SX7FcO2W9UWFxo92hi-P7ed7fUGOfKrc','TMEI'],['18L54rLelH5fWlyWE1_9hXHBSHzx45-Vn','SAR'],['1cyZUZmHLFqyhF9dI772lVSMhk9AzdtP0','SSP'],['1G7s6A2Hf4wUDhMX9kyfoWjaS6HObF-jx','Hardness'],['1jUYWT5pbMt34C6lXiH1uxxaM7JqElWXr','RSC']];
const PROF=[['1eMeJZMbZ9urwhAZzHEO95kjVtK0x52HS','Sharing planning insights on Sirajganj, INCLUDE project'],['1C2qPDaIbO5poPfS2le60fZUOovcdyuba','Receiving her internship certificate, Sirajganj'],['1xHSVhl1reQzV8NcOfAcibFDw9ec89lIx','Cooperation platform on urban environmental management, GIZ'],['1bKwVP7rxwGwM2XaMEhW6AsBW6W_xBabP','INCLUDE pitching and award ceremony'],['1t1tVDOJqs9MFRfyz11DwIfPiWvyatTi8','Climate-vulnerable group evaluation workshop'],['1qitJ7zq8TIAqGUa0BDBLsu_16VJPMNxM','Internship under D.H. Shahadat Hossain and Anisur Rahman']];

const FIGS=[
 ['thesis-crop-health','Crop health of Kazipur, 2000 to 2026','Crop health maps for 2000, 2010, 2020 and 2026, beside the upazila map and the shoreline map of Kazipur.'],
 ['thesis-flood-freq','Sentinel-1 flood inundation frequency','Flood frequency from Sentinel-1 scenes for 2019, 2020, 2022 and 2024, from 0 (never flooded) to 1 (flooded in every scene).'],
 ['thesis-ndvi','Pre and post flood NDVI','Sentinel-2 NDVI before and after the flood season, 2017 to 2024. The red channels are the rivers.'],
 ['thesis-flood-area','Annual flooded area and mean flood frequency','Flooded area in square kilometres and mean flood frequency for Kazipur Upazila, 2015 to 2024. Both peak in 2020.'],
 ['thesis-stress','Annual crop stress index','Crop stress index for Kazipur, 2017 to 2024, against the mild and severe thresholds. 2018 comes closest to severe.']];
const FIGS_CCUS=[
 ['ccus-suit','Integrated CCUS suitability map','Four tiers across Bangladesh: 8 high-priority CCUS districts, 2 storage-ready, 20 capture sources that need transport and 26 low priority. Eight districts are excluded for extreme hazard (hatched).'],
 ['ccus-method','Methodology','Ten data layers feed a district-wise assembly, TOPSIS scores for storage, utilisation and climate risk, a composite score, zone classification, and three validation checks.'],
 ['ccus-priority','Carbon capture priority districts','Districts where CO2 emissions are above the median, sized by emissions. These are the capture priorities.']];
const FIGS_ICCA=[
 ['icca-zones','Zone suitability maps, three methods','Commercial, residential, mixed-use and economic zones, each mapped three ways, Method 1 to 3 from left to right. Green is high suitability, red is low.'],
 ['icca-area','Study area, Paba Upazila','The study site beside Shah Makhdum Airport on the northern fringe of Rajshahi, with land use, the river and khal network, roads and utilities.'],
 ['icca-agree','Spatial agreement between methods','Green marks pixels where all three methods agree and red where none do, for the economic, commercial, mixed-use and residential zones.'],
 ['icca-method','Methodological framework','Spatial data and expert pairwise comparisons feed three method pipelines, then sensitivity analysis in Python, method ranking and final recommendations.'],
 ['icca-criteria','Criteria and flood susceptibility maps','Slope, drainage density, elevation, rainfall, distance from river and land cover for Rajshahi, combined into a flood risk map for the study area.'],
 ['icca-fuzzy','Fuzzified criterion layers','The same criteria as continuous fuzzy membership surfaces from 0 to 1: flood risk, land cover, slope, and distance to airport, river, road and utilities.'],
 ['icca-sens','Weight perturbation sensitivity','Mean RMSE at plus or minus 20% weight change for each criterion and zone. Method B, the fuzzy input layers, is the most sensitive.']];
const FIGS_ICV=[
 ['icv-app','IntersectionCV running on Saheb Bazar footage','Live analysis of CCTV video: two zones are drawn on the road, every vehicle is detected and tracked, and delay is computed as it crosses its zone.'],
 ['icv-dash','Live delay dashboard','Average delay for Road A against Road B, vehicle counts, total delay, queue and a flow timeline, all updating as the video runs.'],
 ['icv-readme','The tool, as published','The desktop application as it appears in the project repository.']];
const PROJECTS=[
 {slug:'heat',pal:1,where:'Rajshahi City Corporation',title:'Why a tidy grid holds the heat',cover:ID.p102,coverDoc:1,
  lede:'Two Rajshahi neighbourhoods, one planned and one grown, compared from orbit and on foot to see how building form traps heat.',
  body:['Uposohor is a planned neighbourhood of regular plots and near-identical building rows. Shadhurmore grew on its own, with mixed heights, trees and a pond. Noushin retrieved land surface temperature from four Landsat 8 scenes (2021 to 2024), estimated sky view factor in Python from building heights measured in the field, and compared the two.',
        'Peak temperatures turned out almost identical. The difference was inside: the uniform grid swung nearly twice as much (0.99 K against 0.55 K on average), and its sky view factor of 0.153 means about 85% of the sky is hidden at street level, which traps heat after dark. Her subdivision model with height-based setbacks lifts that to between 0.33 and 0.53.'],
  more:['A companion study, also accepted at ICIURP 2027, takes the heat question onto the street. It builds a Climate Mobility Vulnerability Index for three busy nodes of the same city and finds Shaheb Bazar the most exposed under every weighting the team tried.'],
  facts:[['0.153','sky view factor in the planned grid'],['0.653','sky view factor in the open layout'],['0.99 K','average within-site LST range, grid'],['0.55 K','average within-site LST range, organic'],['4','Landsat 8 scenes, 2021 to 2024']],
  steps:['Field survey of building heights, plot widths and street orientation','Land surface temperature from Landsat 8 Band 10 with NDVI-based emissivity in ArcMap','Sky view factor computed in Python and plotted with Matplotlib','Paired t-tests on peak, minimum and range across the four scenes','2D subdivision plan and 3D massing model with height-differentiated setbacks'],
  tags:['Landsat 8 LST','Sky view factor','ArcMap','Python','Site planning'],src:'ICIURP 2027, CUET · accepted, first author',scope:'v:heat',focus:ID.p102,papers:[1,2],vis:'heat',cap:['Landsat 8, four scenes','ICIURP 2027 paper']},
 {slug:'drought',pal:4,where:'Barind Tract, Rajshahi',title:'What drought takes that money can’t count',cover:'14T9RPzwJvjlGJW7OvoZy6RcLRKOw398H',
  lede:'Fieldwork in the driest corner of Bangladesh, measuring the losses that never appear in a damage report.',
  body:['In the Barind Tract the water table has dropped to 150 to 300 feet within twenty years. As an undergraduate research assistant with RUET’s Directorate of Research & Extension, Noushin worked on a study that combined a 400-household survey, ten focus groups and twenty key informant interviews across four unions, sitting in the focus groups with her notebook open.',
        'The team’s structural equation model tied non-economic losses strongly to locally led adaptation (β = 0.53, p < 0.001). Physical and psychological wellbeing ranked as the most severe loss; women described carrying water until their knees and backs ached. Local institutional support was the weakest lever, at 47.7% effectiveness.'],
  more:['The qualitative strand, accepted at EFAST 2026 with Noushin as second author, ran five focus groups with 43 people in Godagari and traced seven themes, from heat stress and lost schooling to vanishing rice varieties, festivals and communal labour.'],
  facts:[['400','households surveyed in four unions'],['10','focus group discussions'],['20','key informant interviews'],['β 0.53','NELD to locally led adaptation, p < 0.001'],['56.6%','overall effectiveness of current adaptation']],
  steps:['Household survey with five-point severity scales for each loss indicator','Focus groups with farmers, women and teachers, key informant interviews with officials and NGOs','Second-order structural equation model in AMOS','Reflexive thematic analysis, problem tree and causal loop diagrams','Ten-point action plan led by groundwater governance'],
  tags:['Mixed methods','SEM in AMOS','Thematic analysis','SPSS','Fieldwork'],src:'EFAST 2026 (co-author) · ICCIT 2026',scope:'v:drought',papers:[3,4],vis:'bars',cap:['Severity score out of 5','ICCIT 2026 manuscript']},
 {slug:'groundwater',pal:3,where:'Gazipur',title:'Groundwater, mapped one index at a time',cover:'1p3__6UTlzX8SX_P41Ed3wWOlP6RIMChA',coverDoc:1,
  lede:'Fourteen groundwater quality surfaces for one district, each telling a different part of the same story.',
  body:['A set of groundwater quality surfaces for Gazipur, built in ArcMap from sampled sites. Drinking water quality (WQI, EWQI), metal pollution indices (TMPI, TMCL, TMEI) and irrigation suitability (SAR, SSP, RSC, hardness, Kelly’s ratio, magnesium hazard, permeability index and chloro-alkaline indices) each get a map of their own.',
        'Read side by side, the layers show how water that is acceptable for one use can be poor for another across the same district, which is the overlap a planner needs to see before advising on wells or irrigation.'],
  more:[],
  facts:[['14','index maps in the set'],['3','families: drinking, metals, irrigation'],['2','ArcMap documents with the layouts']],
  steps:['Sample sites and the Gazipur district boundary as shapefiles','Index values computed for each site','Continuous surfaces interpolated in ArcMap','Consistent map layouts exported as PDF'],
  tags:['ArcMap','Spatial interpolation','Water quality indices','Shapefiles'],src:'Drive: GIS / Gazipur tests',scope:'v:gazipur',papers:[],vis:'mosaic',cap:['Nine of fourteen maps, click to enlarge','ArcMap, 2025']},
 {slug:'barnoi',pal:3,where:'Barnoi River, Rajshahi',title:'A small river beside a growing city',cover:'1H-_zUIKKPV0WhH6bCLtpfR3D7dZZyenL',coverDoc:1,
  lede:'Mapping a river’s catchment, then asking the people who live along it why the waste ends up in the water.',
  body:['The Barnoi crosses Rajshahi district, and its banks carry the cost of poor solid waste management. Noushin mapped the catchment with a digital elevation model and drainage network data, then led a study of how communities along the river dispose of waste, framed through the Theory of Planned Behaviour.',
        'The paper, written with four co-authors, was presented at the International Symposium on Energy & Environment 2026 at RUET. Drag the handle on the map to compare the study area basemap with the elevation model.'],
  more:[],
  facts:[['5','authors, Noushin first'],['20 Aug 2026','presented at ISEE 2026, RUET'],['2','drainage shapefiles in the raj folder']],
  steps:['Study area basemap of Rajshahi district and the Barnoi','Digital elevation model of the catchment','Drainage network shapefiles','Household survey on waste disposal, framed by the Theory of Planned Behaviour'],
  tags:['DEM','Drainage networks','Theory of Planned Behaviour','Survey design'],src:'ISEE 2026 · first author',scope:'v:barnoi',papers:[5],vis:'compare',cap:['Basemap against the DEM of Rajshahi','Drag to compare']},
 {slug:'floods',pal:2,where:'Sirajganj, on the Jamuna',title:'Floods, erosion and crops, read from orbit',cover:'1aZIQBaR3uBjsS8zMYd6lUkXzq3e1--XM',
  lede:'Her undergraduate thesis asks how floods on the Jamuna turn into crop damage: where the water goes, and what the fields look like once it leaves.',
  body:['Kazipur Upazila lies on the Jamuna floodplain in Sirajganj, the district Noushin grew up in. Every monsoon the braided river spills across the land, and every year the crops in those fields have to recover. Her thesis builds an Agricultural Flood Impact Vulnerability Index (AFIVI) around that link between flooding and crop health, with riverbank erosion as the third force reshaping the land.',
        'The core of it is a before and after comparison. Sentinel-1 radar maps where and how often water stands, even under monsoon cloud. Sentinel-2 and Landsat imagery then show crop health (NDVI) before and after those floods, and a stress index grades how hard the crop was hit. Flood and crop health carry the largest weights in the index, 30% each, with erosion and crop stress at 20% each, and an ensemble machine learning model scores vulnerability.'],
  more:['In the record so far, flooding and crop condition do not rise and fall together. Flooded area in Kazipur ranged from roughly 100 to 175 square kilometres a year between 2015 and 2024 and peaked in 2020, when mean flood frequency also reached about 0.42. Yet the crop stress index was highest in 2018, close to the severe threshold, and stayed in the mild band in every year from 2017 to 2024, including 2020. Flood extent alone does not predict how crops fare, which is why the index reads flood and crop health together. Crop health maps for 2000, 2010, 2020 and 2026 show the braided channels shifting across the upazila.',
        'The imagery behind this whole website comes from her folders: Landsat 8, path 138, row 043, captured on 19 March 2025. Rajshahi lies along the Padma, Sirajganj along the braided Jamuna, and the two rivers meet near the scene’s lower right corner. The folder holds the full Level 2 product for that scene, with the Kazipur remote sensing notebook.'],
  facts:[['4','index components: flood, crop health, crop stress, erosion'],['2015 to 2024','flood record from Sentinel-1'],['≈ 173 km²','flooded area in 2020, the peak year'],['≈ 0.42','mean flood frequency in 2020, the peak'],['≈ 0.59','crop stress index in 2018, its highest year']],
  steps:['Flood extent and frequency from Sentinel-1 radar scenes, 2015 to 2024','Crop health before and after floods from Sentinel-2 NDVI, with Landsat for the long record','Flood and crop health compared year by year, with a crop stress index on top','Riverbank erosion and accretion from shoreline change with DSAS','Weighted index and ensemble machine learning to score vulnerability'],
  tags:['Sentinel-1 SAR','Sentinel-2','Landsat 8','Google Earth Engine','Python'],src:'Undergraduate thesis · RUET',scope:'v:thesis',papers:[],vis:'scene',cap:['Landsat 8 scene footprint, 19 March 2025','USGS Collection 2, Level 2'],capHome:['Kazipur Upazila, click to enlarge','Sentinel-1, Sentinel-2, Landsat'],figs:FIGS},
 {slug:'ccus',pal:3,where:'Bangladesh, all 64 districts',title:'Where could Bangladesh capture and store carbon?',cover:'ccus-suit',
  lede:'A district-level spatial decision support framework that screens every district of Bangladesh for carbon capture, utilisation and storage, then sorts them into priority tiers.',
  body:['Carbon capture, utilisation and storage only works where emissions, geology and infrastructure line up, and where climate hazards will not undo the investment. Her accepted IEEE i-COSTE 2026 paper builds a regional planning framework that assembles ten spatial layers for each district: CO2 emissions from EDGAR, the Sentinel-5P NO2 column, Sentinel-1 flood extent, cyclone tracks, sea level rise, seismic zoning, geology, gas fields, the road network and the registered economic zones.',
        'Districts are then scored for storage, utilisation and climate risk with TOPSIS, combined into a composite score, and grouped by K-means and hazard class. The result is a four-tier map: eight high-priority CCUS districts, two storage-ready districts with low local emissions, twenty capture sources that need transport, and twenty-six low-priority districts, with eight more excluded for extreme hazard.'],
  more:['The framework does not stop at the map. A Monte Carlo sensitivity test checks how stable the ranking is, the zones are cross-checked against the 34 economic zones of the Bangladesh Economic Zones Authority, and a Random Forest projects the zone assignment out to the 2040 to 2050 horizon.'],
  facts:[['64','districts screened'],['10','spatial data layers per district'],['8','Tier 1 high-priority CCUS districts'],['8','districts excluded for extreme hazard'],['34','economic zones used for cross-checking']],
  steps:['Assemble district-wise data: emissions, Sentinel-5P NO2, Sentinel-1 flood extent, cyclone, sea level rise, seismic, geology, gas fields, roads and economic zones','Score storage, utilisation and climate risk with TOPSIS and combine them into a composite score','Classify zones with K-means plus hazard class, then assign the final zone and screen capture and storage pairs','Validate with Monte Carlo sensitivity, a cross-check against the 34 economic zones, and a Random Forest projection to 2040 to 2050'],
  tags:['Spatial decision support','TOPSIS','Sentinel-1 SAR','Sentinel-5P','K-means','Random Forest','GIS'],src:'IEEE i-COSTE 2026 · accepted',scope:ID.paper,papers:[6],vis:'figs',gal:'ccus',figsTitle:'Method and maps, figure by figure.',wide:1,figs:FIGS_CCUS,cap:['Integrated CCUS suitability map','Click to enlarge'],capHome:['Carbon capture priority, by district','Click to enlarge']},
 {slug:'icca',pal:1,where:'Paba Upazila, beside Shah Makhdum Airport, Rajshahi',title:'Where should fuzziness go in a GIS suitability model?',cover:'icca-zones',
  lede:'Three ways of building the same land suitability map, compared pixel by pixel, to find which stage of the workflow fuzzy logic actually changes.',
  body:['Land suitability studies often add fuzzy logic to GIS multi-criteria analysis, but rarely ask where in the pipeline it matters. Her paper at ICCA 2026 compares three set-ups on a 1,880 hectare site next to Shah Makhdum Airport: standard AHP on reclassified layers, fuzzy membership input layers with crisp AHP weights, and fuzzy AHP weights applied to reclassified layers. Each is run for four zones, commercial, residential, mixed-use and special economic, giving twelve suitability maps.',
        'Inputs came from Landsat 9 land cover, an SRTM slope surface, OpenStreetMap roads, utilities and the airport, the Rajshahi master plan layers, and a flood susceptibility index she built from rainfall, slope, drainage density, elevation, distance to river and land cover. Pairwise comparisons from five experts set the weights.'],
  more:['The finding is that where fuzziness enters matters more than whether it does. Fuzzy weights, applied to reclassified layers, gave maps almost identical to standard AHP (mean Kappa 0.9545, Spearman 0.9985), because reclassifying first throws away the gradient. Fuzzifying the input layers produced clearly different maps that keep flood and river gradients, with Kappa near 0.49 against the baseline. Sensitivity runs agree: the fuzzy-input method reacts most to weight changes, and fuzzy weight spread barely moves the result (maximum RMSE 0.004).',
        'The paper recommends fuzzy AHP weights for planning practice on grounds of robustness and transparency, and the fuzzy-input method where clean, contiguous zone boundaries matter, such as commercial and economic zones.'],
  facts:[['3','method pipelines compared'],['12','suitability maps, four zones by three methods'],['0.9545','mean Kappa, standard AHP vs fuzzy AHP weights'],['0.9985','Spearman rank correlation, same pair'],['1,880 ha','study site beside the airport']],
  steps:['Collect and project the criteria layers to one 30 m grid: slope, land cover, roads, airport, water, utilities and a flood susceptibility index','Collect pairwise comparisons from five experts and derive crisp AHP and fuzzy AHP weights','Build the three suitability pipelines in ArcGIS Pro, with weighted sum on fuzzy layers and weighted overlay on reclassified ones','Run weight perturbation and fuzzy spread sensitivity analyses in Python','Compare the methods with Kappa, Spearman correlation, Shannon entropy and spatial agreement maps'],
  tags:['ArcGIS Pro','Fuzzy logic','AHP','Landsat 9','Sensitivity analysis','Python'],src:'ICCA 2026, ACM · under review',scope:'v:p11',papers:[11],vis:'figs',gal:'icca',figsTitle:'The maps, figure by figure.',wide:3,figs:FIGS_ICCA,cap:['Zone suitability, three methods','Click to enlarge'],capHome:['Zone suitability, three methods','Click to enlarge']},
 {slug:'intersectioncv',pal:4,where:'Saheb Bazar to Alupotti Road, Rajshahi',title:'Measuring traffic delay from ordinary CCTV video',cover:'icv-app',
  lede:'A computer vision system that measures vehicle delay on Saheb Bazar to Alupotti Road in Rajshahi from ordinary CCTV footage. It needs no camera calibration, runs in real time on a laptop-class GPU, and supplies the traffic delay input to her Climate Mobility Vulnerability Index paper.',
  body:['YOLOv8 or YOLO26 detects vehicles on every frame and ByteTrack follows each one. Two independently shaped six-point zones are drawn on the same camera view, one per road, so two roads can be compared directly from a single camera.',
        'Nothing is calibrated by hand. Each zone learns its own free-flow baseline as the 15th percentile of the crossing times it actually observes, and delay is the crossing time minus that baseline. Roads of different shape and length therefore stay comparable.'],
  more:['Vehicles lost to occlusion or a ByteTrack ID switch are held in a ghost-track buffer and re-linked by position and elapsed time, so one vehicle is not counted as two. Beyond total delay, each vehicle gets a stall count (stop-start cycles) and an acceleration noise score for how smooth or jerky its motion was.',
        'Volume is PCU-weighted, with an optional volume to capacity ratio to tell capacity-driven congestion from friction-driven congestion. Pedestrian and hawker dwell time is tracked as a separate congestion covariate. A batch mode processes several field recordings in sequence and writes one CSV per video.',
        'Processing speed was a real problem. A 16-minute video was taking close to two hours until the tuning: explicit CUDA device selection, FP16 inference, a UI refresh rate decoupled from the analysis frame rate, and removing a hardware-monitoring call that was slowing every frame.',
        'It was built for the Climate Mobility Vulnerability Index (CMVI) study of extreme heat and urban mobility in Rajshahi. There, video from three busy nodes, Shaheb Bazar, Laxmipur and Railgate Bus Terminal, was run through this YOLO and ByteTrack pipeline to produce the traffic delay and pedestrian density indicators, two of the index’s five inputs alongside land surface temperature, inverse NDVI and road density. Weights came from AHP with two experts, and Shaheb Bazar scored 0.860, very high under every weight set.'],
  facts:[['2','six-point zones compared from one camera'],['15th','percentile of crossing times sets each zone’s free flow'],['3','road nodes scored in the CMVI paper'],['0.860','CMVI at Shaheb Bazar, the most exposed node'],['~2 h','to process 16 minutes of video before the speed fixes']],
  steps:['Load one video or a batch, choose the YOLO model, and set the delay parameters','Drag the two six-point zones onto the roads to compare','Detect and track every frame, then measure each crossing against the zone’s own learned free-flow time','Read live delay, stall count, motion smoothness, PCU volume and pedestrian activity, then export CSV, JSON and a printable data sheet','Use the delay and pedestrian counts for each node as indicators in the Climate Mobility Vulnerability Index, weighted with AHP'],
  tags:['Computer vision','YOLO','ByteTrack','PyQt6','Python','OpenCV','PyTorch','CMVI'],src:'Open source, Python · GitHub · feeds an ICIURP 2027 paper',repo:'https://github.com/NoushinYeasmin-git/IntersectionCV',scope:ID.paper,papers:[2],vis:'figs',video:'img/icv-demo.mp4',poster:'img/icv-poster.webp',gal:'icv',figsTitle:'The tool, figure by figure.',wide:1,figs:FIGS_ICV,cap:['IntersectionCV running on Saheb Bazar footage','Screen recording'],capHome:['IntersectionCV running on Saheb Bazar footage','Screen recording']},
 {slug:'field',pal:0,where:'Sirajganj Municipality · GIZ · RUET',title:'Planning also happens around the table',cover:'1eMeJZMbZ9urwhAZzHEO95kjVtK0x52HS',
  lede:'Internships, workshops and stakeholder meetings with the people who actually run cities.',
  body:['At Sirajganj Municipality she interned on municipal planning and inclusive community development, alongside GIZ, UN-Habitat and BRAC Agriculture: capacity-building workshops, climate adaptation activities and meetings with local stakeholders.',
        'Before that she represented RUET at GIZ’s INCLUDE project pitching and award event, and in November 2026 she joined the scoping workshop for RUET’s Climate Learning, Innovation & Knowledge (CLIK) Hub.'],
  more:[],
  facts:[['3','partner organisations at Sirajganj'],['Feb to Mar 2026','Sirajganj Municipality internship'],['Nov 2026','CLIK Hub scoping workshop']],
  steps:['Capacity-building workshops with GIZ and UN-Habitat','Climate-vulnerable group evaluation workshop','Cooperation platform on urban environmental management','INCLUDE project pitching and award event'],
  tags:['Municipal planning','Stakeholder engagement','GIZ','UN-Habitat','BRAC'],src:'Feb to Mar 2026 · Nov to Dec 2025',scope:ID.prof,papers:[],vis:'collage',cap:['Sirajganj Municipality, GIZ INCLUDE','Photos from her Drive']}
];
const RANK=s=>s==='floods'?0:s==='icca'?1:s==='intersectioncv'?2:3;
PROJECTS.sort((a,b)=>RANK(a.slug)-RANK(b.slug)); // thesis, then CCUS (both spatial and remote sensing led), first

const ME=/(Noushin Yeasmin|N\. Yeasmin|N\. Y\. Oishe)\*?/;
const PAPERS=[
 {n:1,title:'Assessing the Influence of Urban Geometry on Microclimate and Thermal Comfort: A Case Study of Rajshahi, Bangladesh',venue:'1st International Conference on Integrated Urban and Regional Planning (ICIURP 2027), CUET, Chattogram',short:'ICIURP 2027',status:'acc',label:'Accepted',role:'First and corresponding author',
  authors:['Noushin Yeasmin*','Md. Habibullah Masbah','Borsha Ghosh','Mst. Ashfika Afrin Moonmoon','Dulal Sarker','Md. Shakil Ar Salan'],file:ID.p102,preview:ID.p102,project:'heat',scope:'v:p1',
  summary:['The study compares a planned Rajshahi neighbourhood of uniform rows (Uposohor) with an organic one of mixed heights, trees and a pond (Shadhurmore). Land surface temperature came from four Landsat 8 scenes processed in ArcMap, and sky view factor from building heights measured in the field.','Peak surface temperature barely differed between the two, within the sensor’s uncertainty. What did differ was the spread inside each site and how much sky the streets can see, which points to trapped heat at night that daytime imagery misses. A subdivision model with height-based setbacks, wider streets and courtyards raises the sky view factor to a moderate range.'],
  findings:[['0.153','sky view factor, Uposohor'],['0.653','sky view factor, open layout'],['0.99 K','mean within-site LST range, grid'],['0.33 to 0.53','sky view factor of the proposed layout']],
  methods:['Landsat 8 Band 10','NDVI emissivity','ArcMap','Python SVF','Paired t-test','SketchUp massing']},
 {n:2,title:'Spatiotemporal Impact of Extreme Heat on Urban Mobility and Travel Behavior in Rajshahi City Corporation: A GIS Based Interaction Analysis',venue:'1st International Conference on Integrated Urban and Regional Planning (ICIURP 2027), CUET, Chattogram',short:'ICIURP 2027',status:'acc',label:'Accepted',role:'First author',
  authors:['N. Yeasmin','M. M. Hasan','N. Sultana','M. A. R. Mridul*','M. W. H. Nipun','J. Hasan'],file:ID.p91,project:'heat',scope:'v:p2',
  summary:['Where does extreme heat collide with everyday travel? The team built a Climate Mobility Vulnerability Index from five indicators, land surface temperature, traffic delay, inverse NDVI, pedestrian density and road density, and applied it to three busy nodes: Shaheb Bazar, Laxmipur and Railgate Bus Terminal.','Traffic delay and pedestrian counts came from video run through a YOLO and ByteTrack pipeline, temperature and vegetation from Google Earth Engine, roads from OpenStreetMap, and weights from AHP and two experts. A survey of 250 road users showed walking and cycling collapsing on hot days in favour of rickshaws and auto-rickshaws.'],
  findings:[['0.860','CMVI at Shaheb Bazar, very high under every weight set'],['250','road users surveyed'],['69.2%','faced limited or no shade'],['20.8% → 5.9%','share of trips on foot, normal day to hot day']],
  methods:['GIS-MCDA','AHP','YOLO + ByteTrack','Google Earth Engine','Sentinel-2','OpenStreetMap','Chi-square tests']},
 {n:3,title:'From Water Scarcity to Community Resilience: Linking Drought-Induced Non-Economic Loss and Damage with Locally Led Adaptation in the Northwestern Region of Bangladesh',venue:'29th International Conference on Computer and Information Technology (ICCIT 2026)',short:'ICCIT 2026',status:'acc',label:'Accepted',role:'Author list withheld in the review copy',
  authors:[],file:ID.iccit,preview:ID.iccit,project:'drought',scope:'v:p3',
  summary:['A mixed-methods look at the losses drought causes in the Barind Tract that money cannot measure: health, schooling, culture, social ties and ecosystems. It draws on 400 households in four unions of Rajshahi, ten focus groups and twenty key informant interviews.','A second-order structural equation model shows non-economic losses rising together with reliance on locally led adaptation. Groundwater depletion emerges as the root driver, and women carry a heavy, largely unrecognised share of the burden through water collection and care work.'],
  findings:[['400','households surveyed'],['β 0.53','NELD to LLA, p < 0.001'],['4.28','severity, physical and psychological wellbeing'],['47.7%','effectiveness of local institutional support']],
  methods:['Household survey','SEM in AMOS','SPSS','Focus groups','Key informant interviews','Causal loop diagrams']},
 {n:4,title:'Understanding Drought-Induced Non-Economic Loss and Damage in the Barind Tract of Bangladesh: A Qualitative Exploration of Locally Led Adaptation Practices',venue:'International Conference on Emerging Frontiers in Advanced Sciences and Technologies (EFAST 2026)',short:'EFAST 2026',status:'acc',label:'Accepted',role:'Second author',
  authors:['Md. Shakil Ar Salan*','Noushin Yeasmin','Nafiz Al Mamun','Irraz Bin Idris'],file:ID.efast,preview:ID.efast,project:'drought',scope:'v:p4',
  summary:['Five focus groups in two unions of Godagari, with 43 participants, analysed through reflexive thematic analysis. Seven themes describe what drought takes from people beyond income, from heat stress and interrupted schooling to lost rice varieties, festivals and communal labour.','Community adaptation exists but stays fragmented and under-funded. The authors call for community-managed water infrastructure, protection of agricultural biodiversity, and non-economic losses written into climate adaptation planning.'],
  findings:[['43','participants, 23 women and 20 men'],['5','focus group discussions'],['7','themes across NELD domains'],['150 to 300 ft','groundwater depth after twenty years of decline']],
  methods:['Focus groups','Verbatim transcription','Reflexive thematic analysis','Braun and Clarke six phases']},
 {n:5,title:'A Community Based Waste Disposal Behavior Analysis and Solid Waste Mismanagement in the Barnoi River, Rajshahi: A Theory Based Planned (TPB) Approach',venue:'International Symposium on Energy & Environment (ISEE 2026), RUET, 20 August 2026',short:'ISEE 2026',status:'pre',label:'Presented',role:'First author',
  authors:['N. Yeasmin','M. A. R. Mridul','M. M. Hasan','M. S. Ahmed','M. J. Rahman'],link:'https://drive.google.com/file/d/1XSKQ8fYevHFsgvdrmykeSqFk3KeNTaRK/view',project:'barnoi',scope:'v:p5',
  summary:['Presented as paper 121 at ISEE 2026 at RUET. The study looks at how households along the Barnoi River dispose of solid waste and why, using the Theory of Planned Behaviour as its frame, alongside catchment maps of the river.','The full text sits in a separate Drive file linked from her CV; the folder here holds the participation certificate and the river maps.'],
  findings:[['5','authors, Noushin first'],['121','paper ID at the symposium']],
  methods:['Theory of Planned Behaviour','Household survey','DEM','Drainage networks']},
 {n:6,title:'A District-Level Regional Planning Framework for CCUS Deployment in Bangladesh: Spatial Decision Support Approach',venue:'IEEE i-COSTE 2026',short:'IEEE i-COSTE 2026',status:'acc',label:'Accepted',role:'Author list not in the shared files',
  authors:[],scope:ID.paper,missing:true,project:'ccus',
  summary:['Accepted at IEEE i-COSTE 2026. The paper proposes a district-level, spatial decision support framework for planning carbon capture, utilisation and storage in Bangladesh, screening all 64 districts on emissions, storage potential, utilisation and climate hazard.','The figures are on the project page; the manuscript itself is not in the shared folder yet, so the browser below shows her other manuscripts instead.'],
  findings:[['64','districts screened'],['8','Tier 1 high-priority districts'],['8','excluded for extreme hazard'],['34','economic zones used for cross-checking']],methods:['TOPSIS','K-means','Random Forest','Monte Carlo sensitivity','Sentinel-1 SAR','Sentinel-5P']},
 {n:7,title:'Enhancing Agricultural Productivity and Rural Development through Integrated Rural Synergy and Sustainable Market Linkages in Bangladesh',venue:'1st International Conference on Integrated Urban and Regional Planning (ICIURP 2027), CUET, Chattogram',short:'ICIURP 2027',status:'acc',label:'Accepted',role:'Corresponding author',
  authors:['N. A. Mamun','N. Yeasmin*','Z. A. B. A. Aziz','I. B. Idris'],file:ID.rural,project:null,scope:'v:p7',
  summary:['Grameen Nexus, a phased and digitally enabled framework for rural Rajshahi. A survey of 136 farmers in Kakonhat, Nawhata and Darusha, focus groups and stakeholder interviews fed a fishbone diagnosis and an entropy-weighted TOPSIS ranking of ten problems.','Unfair prices and market access ranked first. The framework runs in three phases: community empowerment and a direct digital marketplace, then storage, connectivity and an AI advisory system, then precision agriculture and smart growth centres. The same idea reached the top ten of the BIP Innovative Ideas competition; the finalist deck is in the folder.'],
  findings:[['136','farmers surveyed in three areas'],['0.742','TOPSIS score, unfair price and market access'],['62.8%','consider prices unfair'],['82.5%','would use the proposed system']],
  methods:['Fishbone analysis','Entropy-weighted TOPSIS','Sustainable Livelihoods Framework','Logical Framework Approach']},
 {n:8,title:'Integrated Development of Rajshahi’s Aerotropolis: A Corridor-Based, Export-Oriented Urban Expansion Model',venue:'1st International Conference on Integrated Urban and Regional Planning (ICIURP 2027), CUET, Chattogram',short:'ICIURP 2027',status:'acc',label:'Accepted',role:'Author list not in the shared files',
  authors:[],scope:'v:p8',
  summary:['Accepted at ICIURP 2027. The paper proposes a corridor-based, export-oriented model for growing Rajshahi around its airport.','The manuscript is not in the shared folder; the ArcMap document for the aerotropolis maps is.'],
  findings:[],methods:['ArcMap','Corridor planning','Regional development']},
 {n:9,title:'Designing a Community-Oriented Recreational Space in Front of the Divisional Public Library, Rajshahi',venue:'1st International Conference on Integrated Urban and Regional Planning (ICIURP 2027), CUET, Chattogram',short:'ICIURP 2027',status:'acc',label:'Accepted',role:'Co-author',
  authors:['M. J. Rahman*','M. A. R. Mridul','M. M. Hasan','N. Y. Oishe','M. S. Ahmed','S. Roy','M. N. Rahman'],file:ID.p443,project:null,scope:'v:p9',
  summary:['The Divisional Public Library in Rajshahi, opened in 1972, has reading rooms but no usable outdoor space. Site observation, a survey of 57 users and informal discussions mapped the problems: crowding, missing seating, poor lighting and a footpath taken over by stalls.','The proposal organises a 328 by 88 foot site into five zones, parking, a reading corner, a fountain court, an amphitheater and a pavilion with water courts, keeps the existing trees and uses local materials, drawn in AutoCAD and modelled in SketchUp.'],
  findings:[['175 to 200','readers a day'],['60%','of readers are university students'],['80%','reported a lack of space'],['5','design zones on the site']],
  methods:['Site observation','User survey','AutoCAD','SketchUp','Landscape design']},
 {n:10,title:'Autonomous Navigation of Cloud-Controlled Quadcopters in Confined Spaces Using Multi-Modal Perception and LLM-Driven High Semantic Reasoning',venue:'Research article on arXiv (2508.07885)',short:'arXiv',status:'rev',label:'Under review',role:'Author list on arXiv',
  authors:[],link:'http://arxiv.org/abs/2508.07885',scope:ID.paper,missing:true,
  summary:['A research article on navigating cloud-controlled quadcopters through confined spaces by combining several perception modes with high-level reasoning from a large language model.','The preprint is on arXiv; it is not in the shared Drive folder, so the browser below shows her other manuscripts.'],
  findings:[],methods:['Multi-modal perception','LLM reasoning','UAV navigation']},
 {n:11,title:'Comparative Analysis of Fuzzification Stages in MCDA-Based Land Suitability Assessment for Optimal Land Use Planning',venue:'4th International Conference on Computing Advancements (ICCA 2026), ACM, Dhaka',short:'ICCA 2026',status:'rev',label:'Under review',role:'Anonymised for review',
  authors:[],file:ID.p934,project:'icca',scope:'v:p11',
  summary:['Where in a GIS multi-criteria pipeline should fuzziness go? Three set-ups are compared for four land-use zones on a 1,880 hectare site beside Shah Makhdum Airport in Paba Upazila: standard AHP on reclassified layers, fuzzy membership input layers with crisp AHP weights, and fuzzy AHP weights on reclassified layers.','Fuzzy weights changed almost nothing compared with crisp AHP, while fuzzifying the input layers produced clearly different, smoother suitability surfaces. The conclusion: where fuzzification happens matters more than whether it happens.'],
  findings:[['0.9545','mean Kappa, standard AHP vs fuzzy AHP'],['0.9985','Spearman rank correlation for the same pair'],['≈ 0.49','Kappa of the fuzzy-input method vs baseline'],['12','suitability maps, four zones by three methods']],
  methods:['ArcGIS Pro','AHP','Fuzzy AHP','Fuzzy membership','Cohen’s Kappa','Shannon entropy']}
];
const PAPER_ORDER=[1,2,3,4,5,6,7,8,9,11,10];

const SHOTS=[
 ['1B8u9OvdilohPHznXIzdlQIyQhdfasLj4','Working session at the CLIK Hub scoping workshop, RUET'],['14aHIASPXjaHdIaURptvln-JXSXK3vOdc','Focus group in Deopara Union, Godagari, Rajshahi'],
 ['1u-YK0XEbUGZHp5LyBokjqdLujesh3rV1','With Martina Liebermann at the INCLUDE event',1],['14T9RPzwJvjlGJW7OvoZy6RcLRKOw398H','Women’s focus group in Sharanjai village'],
 ['1YfCpHhnasYA5W039xkxje85uRghkstSe','Men’s focus group, Deopara Union'],['1eMeJZMbZ9urwhAZzHEO95kjVtK0x52HS','Sharing planning insights on Sirajganj, INCLUDE project'],
 ['1TYWPm4acaOdR_2vMg0OSELS6IsD3C1lc','Evening focus group at Gogram Union, Rajshahi'],['19Aotqq1k9PTrHPIT3ZHyTy4ekCRVEAxQ','With teachers of Sharanjai Primary School, Tanore'],
 ['1R5YEw52SBUnlpZFxTnvtBr1ruA2inEAk','The field team in Sharanjai, Tanore'],['1xHSVhl1reQzV8NcOfAcibFDw9ec89lIx','Urban environmental management platform meeting, Sirajganj'],
 ['1bKwVP7rxwGwM2XaMEhW6AsBW6W_xBabP','INCLUDE pitching and award ceremony, GIZ'],['1d0ZCCAVvYRsF7aCLZsOh3rsmWLDyY3Q2','CLIK Hub scoping workshop, 16 November 2026'],
 ['1C2qPDaIbO5poPfS2le60fZUOovcdyuba','Receiving her internship certificate, Sirajganj']];
const EVENTS=[
 ['Nov 2026','CLIK Hub scoping workshop','Dept. of Urban & Regional Planning, RUET, with GIZ','Took part in scoping RUET’s new Climate Learning, Innovation & Knowledge Hub alongside faculty, practitioners and development partners.'],
 ['Apr to Jun 2026','Undergraduate Teaching Assistant','Dept. of Urban & Regional Planning, RUET','Mentored a class of 60 students in Housing and Real Estate Development (URP 4105), including AI and machine learning approaches to housing and resilience.'],
 ['Feb to Mar 2026','Urban Development Intern','Sirajganj Municipality','Municipal planning and inclusive community development with GIZ, UN-Habitat and BRAC Agriculture: workshops, climate adaptation activities and stakeholder engagement.'],
 ['Nov to Dec 2025','Urban Development Intern · Student Representative','GIZ Bangladesh, Rajshahi','Represented RUET at the INCLUDE project pitching and award event, working with international development professionals and policymakers on place-based planning.'],
 ['Jul 2025 to now','Undergraduate Research Assistant','Directorate of Research & Extension, RUET','Comprehensive assessment of agricultural drought vulnerability in the Barind Tract, with a qualitative strand on non-economic loss and locally led adaptation.'],
 ['Dec 2022 to now','Bachelor of Urban & Regional Planning','Rajshahi University of Engineering & Technology','CGPA 3.75 out of 4.00. Class Representative since 31 December 2022. Coursework in GIS and remote sensing, environmental planning, and natural hazards and disaster management.'],
 ['2015 to 2021','School and college in Sirajganj','Saleha Ishaque Govt. Girls’ High School · Govt. Rashiduzzoha Women’s College','Class Representative at school, then Prefect at college.']];
const AWARDS=[
 ['3rd','Documentary, World Town Planning Day 2023','Bangladesh Institute of Planners · living conditions in riverine settlements on the Padma, Jamuna, Karnaphuli and Brahmaputra'],
 ['Top 10','Innovative Ideas Presentation competition','Bangladesh Institute of Planners · Grameen Nexus, a model for rural synergy and sustainable market linkage'],
 ['3rd','Documentary, Planning Carnival 2025','Urban & Regional Planning, RUET · strategies to adapt riverine settlements'],
 ['Final','Idea Contest, Techno Fair 2023','RUET, IICT and Directorate of Research & Extension · 12 October 2023']];
const CERTS=[
 ['1MiTm8uJIi1uIgs9OHvGWMpcWLwar476b','Introduction to Generative AI · Google Cloud · Oct 2024',6,40,70,14,130,110],
 ['1uidZCBV5Vq0JnuzzKWXLAz2-m8AfjICf','Paper presentation · ISEE 2026, RUET',-7,-50,60,-12,-120,100],
 ['1McUaLIbNYDm7xEcNXmC3hAkhtxhrx0HI','3rd place, Documentary · BIP World Town Planning Day 2023',9,60,-50,13,120,-90],
 ['1i4dNZhD6XIlLuJIy6ux4cuGUoHpCZkDW','Cities and Climate Change · UNITAR, UN CC:Learn, UN-Habitat · Nov 2024',-10,-60,-55,-15,-125,-95],
 ['1CAKIWZAAC2LJ0QGN9sqkse3gM2A4ixbv','Fundamentals of GIS · UC Davis via Coursera · Oct 2024',-1,0,0,0,0,0]];
const GALS={gazi:GAZI.map(g=>({id:g[0],cap:g[1]+' · Gazipur'})),prof:PROF.map(p=>({id:p[0],cap:p[1]})),certs:CERTS.map(c=>({id:c[0],cap:c[1]})),strip:SHOTS.map(s=>({id:s[0],cap:s[1]})),thesis:FIGS.map(f=>({id:f[0],cap:f[1]})),ccus:FIGS_CCUS.map(f=>({id:f[0],cap:f[1]})),icv:FIGS_ICV.map(f=>({id:f[0],cap:f[1]})),icca:FIGS_ICCA.map(f=>({id:f[0],cap:f[1]}))};
const paperBy=n=>PAPERS.find(p=>p.n===n), projBy=s=>PROJECTS.find(p=>p.slug===s);

/* =========================================================
   VISUALS
   ========================================================= */
function visHTML(p,page){
  if(p.video) return `<div class="vidvis"><video src="${esc(p.video)}" poster="${esc(p.poster||'')}" ${reduce?'controls':'autoplay'} muted loop playsinline preload="auto" aria-label="${esc(p.title)}, screen recording" onloadedmetadata="this.muted=true;${reduce?'':'this.play().catch(function(){})'}"></video></div>`;
  if(p.vis==='figs'){const F=p.figs,T=n=>`<button data-gal="${p.gal}" data-id="${F[n][0]}" data-cursor="Enlarge" aria-label="Enlarge: ${esc(F[n][1])}"><img src="${img(F[n][0],n?'t':'f')}" alt="${esc(F[n][1])}" loading="lazy"></button>`;
    return `<div class="figvis"><div class="fv-main">${T(0)}</div><div class="fv-row">${F.slice(1,4).map((_,k)=>T(k+1)).join('')}</div></div>`}
  if(p.vis==='scene'&&!page){const T=n=>`<button data-gal="thesis" data-id="${FIGS[n][0]}" data-cursor="Enlarge" aria-label="Enlarge: ${esc(FIGS[n][1])}"><img src="${img(FIGS[n][0],n?'t':'f')}" alt="${esc(FIGS[n][1])}" loading="lazy"></button>`;
    return `<div class="figvis"><div class="fv-main">${T(0)}</div><div class="fv-row">${[1,2,3,4].map(T).join('')}</div></div>`}
  if(p.vis==='heat'){
    const rows=[['Mar 2021',.91,.44],['Feb 2022',.78,.28],['Jun 2023',1.13,.75],['Mar 2024',1.12,.72]];
    const dome=v=>`<svg class="dome" viewBox="0 0 100 50" aria-hidden="true"><path d="M5 48 A45 45 0 0 1 95 48" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="8"/><path d="M5 48 A45 45 0 0 1 95 48" fill="none" stroke="#c9b98f" stroke-width="8" pathLength="1" stroke-dasharray="${v} 1" stroke-dashoffset="${-(1-v)/2}"/></svg>`;
    return `<div class="heat"><h4>How much the surface temperature varies inside each neighbourhood</h4>
      ${rows.map(r=>`<div class="heat-row"><span>${r[0]}</span><div class="heat-track"><i class="heat-bar u" style="width:${r[1]/1.2*100}%"></i><i class="heat-bar s" style="width:${r[2]/1.2*100}%"></i></div></div>`).join('')}
      <div class="legend"><span><i style="background:#b8643f"></i>Uposohor, planned grid</span><span><i style="background:#8c9aa6"></i>Shadhurmore, organic</span><span>Scale 0 to 1.2 K</span></div>
      <h4>Sky view factor, share of open sky at street level</h4>
      <div class="svf"><div>${dome(.153)}<b>0.153</b><span>Uposohor today</span></div><div>${dome(.43)}<b>0.33 to 0.53</b><span>Her proposed layout</span></div><div>${dome(.653)}<b>0.653</b><span>Open layout</span></div></div></div>`}
  if(p.vis==='bars'){
    const b=[['Physical & psychological wellbeing',4.280],['Ecosystem services',4.190],['Biodiversity & species',4.101],['Community harmony & social relations',3.978],['Traditions & cultural practices',3.924],['Education',3.872]];
    return `<div class="bars"><h4>Which losses hurt most</h4>${b.map(x=>`<div class="bar"><div><span>${x[0]}</span><b>${x[1].toFixed(2)}</b></div><i style="--w:${(x[1]-3)/2*100}%"></i></div>`).join('')}<p class="bars-note">Axis starts at 3.0 to show the spread. 400 households, four unions.</p></div>
      <div class="photo-row">${['14aHIASPXjaHdIaURptvln-JXSXK3vOdc','1TYWPm4acaOdR_2vMg0OSELS6IsD3C1lc','1YfCpHhnasYA5W039xkxje85uRghkstSe'].map(id=>`<button data-view="${id}" data-cursor="View" aria-label="View photo"><img src="${img(id)}" alt="Focus group discussion" loading="lazy"></button>`).join('')}</div>`}
  if(p.vis==='mosaic') return `<div class="mosaic">${GAZI.map(g=>`<button data-gal="gazi" data-id="${g[0]}" data-cursor="Enlarge" aria-label="${g[1]} map"><img src="${img(g[0])}" alt="${g[1]} map of Gazipur" loading="lazy"><span>${g[1]}</span></button>`).join('')}</div>`;
  if(p.vis==='compare') return `<div class="single contain compare" data-cursor="Drag"><img src="${img('1m-YgiHfvOAkd9fY5YyM5UnqPxq4gAGHV','c')}" alt="Basemap of the Barnoi study area" loading="lazy"><div class="cmp-top"><img src="${img('1H-_zUIKKPV0WhH6bCLtpfR3D7dZZyenL','c')}" alt="Digital elevation model of Rajshahi" loading="lazy"></div><div class="cmp-handle glass" role="slider" tabindex="0" aria-label="Compare maps" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M9 6l-5 6 5 6M15 6l5 6-5 6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></div></div>`;
  if(p.vis==='scene') return `<div class="scene"><img src="${img('1aZIQBaR3uBjsS8zMYd6lUkXzq3e1--XM','f')}" alt="Landsat 8 scene over the Padma and Jamuna rivers" loading="lazy">
      <div class="pin" style="left:30%;top:63%"><i></i><span>Padma</span></div><div class="pin" style="left:70%;top:40%"><i></i><span>Jamuna</span></div><div class="pin" style="left:78%;top:86%"><i></i><span>Confluence</span></div></div>`;
  if(p.vis==='collage') return `<div class="collage">${PROF.slice(0,3).map(x=>`<button data-gal="prof" data-id="${x[0]}" data-cursor="View" aria-label="${esc(x[1])}"><img src="${img(x[0])}" alt="${esc(x[1])}" loading="lazy"></button>`).join('')}</div>`;
  return '';
}
const folderIcon=`<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.4l2 2h8.6A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>`;
const arrowR=`<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const authorsHTML=p=>p.authors.length?p.authors.map(a=>{const me=ME.test(a);const corr=a.endsWith('*');const nm=a.replace('*','');return `<span class="${me?'me':''}">${esc(nm)}${corr?'<sup title="Corresponding author">*</sup>':''}</span>`}).join(', '):`<span class="muted">${esc(p.role)}</span>`;

/* =========================================================
   HOME RENDER
   ========================================================= */
$('#projects').innerHTML=PROJECTS.map((p,i)=>`
<article class="proj" data-pal="${p.pal}">
  <div class="proj-text">
    <div class="proj-num reveal">No. ${i+1}<span>${esc(p.where)}</span></div>
    <h3 data-split><a href="#project-${p.slug}" class="plain">${esc(p.title)}</a></h3>
    ${p.body.map(t=>`<p class="reveal">${esc(t)}</p>`).join('')}
    <ul class="tags reveal">${p.tags.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>
    <div class="proj-actions reveal">
      <a class="btn btn-solid" href="#project-${p.slug}" data-magnetic data-cursor="Open">Read the project ${arrowR}</a>
      <button class="btn btn-glass" data-open-folder="${p.scope}" ${p.focus?`data-focus="${p.focus}"`:''} data-magnetic data-cursor="Browse">${folderIcon}Files</button>
    </div>
  </div>
  <div class="proj-vis glass lg tilt-soft">
    <div class="vis-inner">${visHTML(p)}</div>
    <div class="vis-cap"><span>${esc((p.capHome||p.cap)[0])}</span><span>${esc((p.capHome||p.cap)[1])}</span></div>
  </div>
</article>`).join('');
/* keep demo videos playing: start on insert, and retry on the first touch if the browser blocked autoplay */
const playVids=()=>$$('.vidvis video').forEach(v=>{if(reduce||!v.paused)return;v.muted=true;const r=v.play();if(r&&r.catch)r.catch(()=>{})});
new MutationObserver(playVids).observe(document.body,{childList:true,subtree:true});
playVids();document.addEventListener('pointerdown',playVids,{once:true});document.addEventListener('visibilitychange',()=>{if(!document.hidden)playVids()});
$('.strip').innerHTML=SHOTS.map(s=>`<figure class="shot glass${s[2]?' tall':''}" data-view="${s[0]}" data-cursor="View"><div class="ph"><img src="${img(s[0])}" alt="${esc(s[1])}" loading="lazy" draggable="false"></div><figcaption>${esc(s[1])}</figcaption></figure>`).join('');
const paperRow=(p,i)=>`<li class="paper reveal" data-status="${p.status}" ${p.preview?`data-peek="${p.preview}"`:''}><a class="paper-link" href="#paper-${p.n}" data-cursor="Open"><span class="n">${pad2(i+1)}</span><div><h3>${esc(p.title)}</h3><p>${esc(p.short)} · ${esc(p.role)}</p></div><div class="paper-side"><span class="status ${p.status}">${p.label}</span><span class="go">${arrowR}</span></div></a></li>`;
$('.paper-list').innerHTML=PAPER_ORDER.map((n,i)=>paperRow(paperBy(n),i)).join('');
$('.events').innerHTML=EVENTS.map(e=>`<li class="event glass reveal"><time>${esc(e[0])}</time><div><h3>${esc(e[1])}</h3><p class="org">${esc(e[2])}</p><p>${esc(e[3])}</p></div></li>`).join('');
$('.award-list').innerHTML=AWARDS.map(a=>`<li class="reveal"><span class="place">${esc(a[0])}</span><div><h3>${esc(a[1])}</h3><p>${esc(a[2])}</p></div></li>`).join('');
$('.certs').innerHTML=CERTS.map((c,i)=>`<button class="cert glass" data-gal="certs" data-id="${c[0]}" data-cursor="View" style="--rot:${c[2]}deg;--tx:${c[3]}px;--ty:${c[4]}px;--rot2:${c[5]}deg;--tx2:${c[6]}px;--ty2:${c[7]}px;z-index:${i}"><img src="${img(c[0])}" alt="${esc(c[1])}" loading="lazy"><span>${esc(c[1])}</span></button>`).join('');

/* =========================================================
   ENHANCERS (run on home and on every page render)
   ========================================================= */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);
  if(e.target.matches('.stat,.fact'))countUp(e.target.querySelector('b[data-count]'))}}),{rootMargin:'0px 0px -10% 0px'});
function countUp(b){if(!b)return;const to=parseFloat(b.dataset.count),dec=+(b.dataset.dec||0),t0=performance.now(),D=reduce?1:1800;
  const step=n=>{const k=clamp((n-t0)/D,0,1),e=1-Math.pow(2,-10*k);b.textContent=(to*(k===1?1:e)).toFixed(dec);if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
function split(scope){$$('[data-split]',scope).forEach(el=>{if(el._split)return;el._split=1;let i=0;
  const walk=node=>{[...node.childNodes].forEach(ch=>{
    if(ch.nodeType===3){const parts=ch.textContent.split(/(\s+)/);const frag=document.createDocumentFragment();
      parts.forEach(t=>{if(!t)return;if(/^\s+$/.test(t)){frag.appendChild(document.createTextNode(' '));return}
        const w=document.createElement('span');w.className='w';const s=document.createElement('span');s.textContent=t;s.style.setProperty('--i',Math.min(i++,30));w.appendChild(s);frag.appendChild(w)});
      ch.replaceWith(frag)}else if(ch.nodeType===1)walk(ch)})};walk(el)})}
function tilt(el,max){if(!fine||reduce||el._tilt)return;el._tilt=1;
  el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect();const x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
    el.style.transform=`perspective(1000px) rotateY(${x*max}deg) rotateX(${-y*max}deg)`;el.style.setProperty('--sx',(1-(x+.5))*100+50+'%')});
  el.addEventListener('pointerleave',()=>{el.style.transform='';el.style.setProperty('--sx','120%')});el.style.transition='transform .6s cubic-bezier(.2,.8,.2,1)'}
function magnetic(el){if(!fine||reduce||el._mag)return;el._mag=1;
  el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect();el.style.transform=`translate(${(e.clientX-r.left-r.width/2)*.28}px,${(e.clientY-r.top-r.height/2)*.38}px)`});
  el.addEventListener('pointerleave',()=>{el.style.transform=''})}
function compare(c){if(c._cmp)return;c._cmp=1;const top=$('.cmp-top',c),h=$('.cmp-handle',c);let v=50,drag=false;
  const set=x=>{v=clamp(x,0,100);top.style.clipPath=`inset(0 0 0 ${v}%)`;h.style.left=v+'%';h.setAttribute('aria-valuenow',Math.round(v))};set(50);
  const fromEv=e=>{const r=c.getBoundingClientRect();set((e.clientX-r.left)/r.width*100)};
  c.addEventListener('pointerdown',e=>{drag=true;c.setPointerCapture(e.pointerId);fromEv(e)});c.addEventListener('pointermove',e=>{if(drag)fromEv(e)});c.addEventListener('pointerup',()=>drag=false);
  h.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){set(v-5);e.preventDefault()}if(e.key==='ArrowRight'){set(v+5);e.preventDefault()}});
  if(!reduce){let t=0;const demo=()=>{t+=.02;if(t<Math.PI*2&&!drag){set(50+Math.sin(t)*22);requestAnimationFrame(demo)}};
    new IntersectionObserver((es,o)=>{if(es[0].isIntersecting){o.disconnect();setTimeout(demo,500)}},{threshold:.6}).observe(c)}}
function keyable(scope){$$('[data-view],[data-gal]',scope).forEach(el=>{if(el._key||/^(BUTTON|A)$/.test(el.tagName))return;el._key=1;el.tabIndex=0;el.setAttribute('role','button');el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click()}})})}
function enhance(scope){
  split(scope);
  $$('.reveal,[data-split],.proj-vis,.stat,.fact,.event,.stack-photo,.contact-card,.bars,.heat,.pg-card,.step,.pblock,.ex-inline:not([data-lazy])',scope).forEach(el=>io.observe(el));
  $$('[data-magnetic]',scope).forEach(magnetic);$$('.tilt-soft',scope).forEach(el=>tilt(el,4));$$('.compare',scope).forEach(compare);keyable(scope);
  setTimeout(()=>liquidize(scope),60);
}
tilt($('.hero-card'),12);enhance(document);
let lzT;addEventListener('resize',()=>{clearTimeout(lzT);lzT=setTimeout(()=>liquidize(),200)});

/* =========================================================
   SMOOTH SCROLL
   ========================================================= */
let lenis=null;
if(window.Lenis&&!reduce){try{lenis=new Lenis({lerp:.085,smoothWheel:true})}catch(e){lenis=null}}
const scrollToY=(y,instant)=>{if(lenis)lenis.scrollTo(y,{immediate:!!instant,duration:1.4});else scrollTo({top:y,behavior:instant||reduce?'auto':'smooth'})};

/* =========================================================
   FILE EXPLORER
   ========================================================= */
const NODES=window.DRIVE||[];const byId=new Map(NODES.map(n=>[n.i,n]));const kids=new Map();
NODES.forEach(n=>{if(n.p){if(!kids.has(n.p))kids.set(n.p,[]);kids.get(n.p).push(n)}});
const ROOT=NODES.length?NODES[0].i:null;
const sortNodes=a=>a.sort((x,y)=>(x.k==='folder'?0:1)-(y.k==='folder'?0:1)||x.n.localeCompare(y.n,undefined,{numeric:true,sensitivity:'base'}));
kids.forEach(sortNodes);
const FOLDER_NAMES={'proffesional colaboration':'Professional collaboration','Research assistant ubder DRE':'Research assistant under DRE','Internship SIraganj pourashava':'Internship, Sirajganj Pourashava','ACCepted':'Accepted','Website':'Noushin’s archive'};
const nice=n=>FOLDER_NAMES[n.n]||n.n;
const KIND={pdf:'PDF document',docx:'Word document',pptx:'PowerPoint deck',shp:'Shapefile geometry',dbf:'Shapefile attribute table',shx:'Shapefile index',prj:'Projection definition',cpg:'Code page',sbn:'Spatial index',sbx:'Spatial index',qmd:'QGIS metadata',lyr:'ArcGIS layer file',tif:'GeoTIFF raster band',mxd:'ArcMap document',ipynb:'Jupyter notebook',json:'JSON metadata',xml:'XML metadata',txt:'Text file',jpg:'Photograph',jpeg:'Photograph',png:'Image',dir:'ArcInfo directory',dbg:'Debug data',folder:'Folder'};
const COLORS={pdf:'#b8643f',docx:'#5f7a96',pptx:'#b58449',ipynb:'#a99357',mxd:'#6f8c74',tif:'#7d7290',json:'#7c8088',xml:'#7c8088',txt:'#7c8088'};
const GEO=['shp','dbf','shx','prj','cpg','sbn','sbx','qmd','lyr','dir','dbg'];
function icon(k,big){
  const cls=big?'fi-big':'fi';
  if(k==='folder')return `<svg class="${cls}" viewBox="0 0 64 52" aria-hidden="true"><path d="M4 8a4 4 0 0 1 4-4h14l6 6h28a4 4 0 0 1 4 4v4H4z" fill="#cfc5ad" opacity=".7"/><path d="M4 16h56v28a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="url(#fgrad)"/><path d="M4 16h56v3H4z" fill="#fff" opacity=".45"/></svg>`;
  const col=COLORS[k]||(GEO.includes(k)?'#6f8c74':'#7c8088');const label=(k||'file').slice(0,4).toUpperCase();
  return `<svg class="${cls}" viewBox="0 0 48 60" aria-hidden="true"><path d="M6 2h26l14 14v38a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" fill="rgba(255,255,255,.92)"/><path d="M32 2l14 14H36a4 4 0 0 1-4-4z" fill="rgba(0,0,0,.12)"/>${GEO.includes(k)?`<g fill="none" stroke="${col}" stroke-width="2"><path d="M10 26l14-6 14 6-14 6z"/><path d="M10 32l14 6 14-6" opacity=".6"/></g>`:''}<rect x="2" y="40" width="36" height="13" rx="3" fill="${col}"/><text x="20" y="50" text-anchor="middle" font-family="Geist,system-ui,sans-serif" font-size="9" font-weight="700" fill="#fff">${label}</text></svg>`;
}
(function(){const d=$('svg.defs');d.insertAdjacentHTML('beforeend','<linearGradient id="fgrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e7e1d2"/><stop offset="1" stop-color="#a99d82"/></linearGradient>')})();
const fmtSize=b=>!b?'':b<1024?b+' B':b<1048576?(b/1024).toFixed(0)+' KB':(b/1048576).toFixed(1)+' MB';
const fmtDate=d=>{if(!d)return '';return new Date(d+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})};
const ICO={back:'<path d="M15 5l-7 7 7 7"/>',fwd:'<path d="M9 5l7 7-7 7"/>',side:'<path d="M4 6h16M4 12h16M4 18h16"/>',grid:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',list:'<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',close:'<path d="M6 6l12 12M18 6L6 18"/>',expand:'<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',search:'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'};
const ic=(k,attrs='')=>`<button class="ic" ${attrs}><svg viewBox="0 0 24 24">${ICO[k]}</svg></button>`;

class Explorer{
  constructor(el,o){this.el=el;this.o=o;this.root=o.scope==='root'?ROOT:o.scope;this.virtual=String(this.root).startsWith('v:');
    this.top=new Set(this.virtual?SCOPES[this.root.slice(2)].items:[]);this.hist=[];this.fwd=[];this.sel=-1;this.list=[];this.mode=o.mode||'grid';this.query='';
    el.classList.add('ex');el.innerHTML=`
      <div class="fw-bar">
        <div class="fw-navbtns">${ic('back','data-a="back" aria-label="Back" disabled')}${ic('fwd','data-a="fwd" aria-label="Forward" disabled')}${ic('side','data-a="side" aria-label="Show folders" class="ic sb-toggle"')}</div>
        <div class="fw-crumbs"></div>
        <label class="fw-search"><svg viewBox="0 0 24 24">${ICO.search}</svg><input type="search" placeholder="Search these files" aria-label="Search files"></label>
        <div class="fw-views" role="group" aria-label="View">${ic('grid','data-mode="grid" aria-label="Grid view"')}${ic('list','data-mode="list" aria-label="List view"')}</div>
        ${o.modal?ic('close','data-a="close" aria-label="Close"'):ic('expand','data-a="expand" aria-label="Open full screen" data-cursor="Expand"')}
      </div>
      <div class="fw-body"><nav class="fw-side" aria-label="Folders" data-lenis-prevent></nav><div class="fw-main" data-lenis-prevent><div class="fw-items" role="listbox" aria-label="Files"></div></div><aside class="fw-info" data-lenis-prevent></aside></div>
      <div class="fw-status"><span class="fw-count"></span><span class="fw-hint">Double click to open · Space to preview · Arrow keys to move</span></div>`;
    this.q=s=>$(s,el);this.items=this.q('.fw-items');this.side=this.q('.fw-side');this.info=this.q('.fw-info');this.crumbs=this.q('.fw-crumbs');this.search=this.q('.fw-search input');
    $$('[data-mode]',el).forEach(b=>b.classList.toggle('on',b.dataset.mode===this.mode));
    this.bind();this.renderSide();this.cur=null;this.go(o.start||this.root,false);
    if(o.focus){const k=this.list.findIndex(x=>x.i===o.focus);if(k>=0)setTimeout(()=>this.select(k,false),300)}
  }
  node(id){if(String(id).startsWith('v:')){const s=SCOPES[id.slice(2)];return{i:id,n:s.name,k:'folder',p:null}}return byId.get(id)}
  kidsOf(id){if(String(id).startsWith('v:'))return sortNodes(SCOPES[id.slice(2)].items.map(x=>byId.get(x)).filter(Boolean));return kids.get(id)||[]}
  name(n){return n.i===ROOT&&!this.o.modalRootName?nice(n):nice(n)}
  path(id){const r=this.root;if(id===r)return[this.node(r)];const chain=[];let n=byId.get(id);
    while(n){chain.unshift(n);if(this.virtual&&this.top.has(n.i))break;if(!this.virtual&&n.p===r)break;n=byId.get(n.p)}return[this.node(r),...chain]}
  deep(id){let c=0;for(const k of this.kidsOf(id)){c++;if(k.k==='folder')c+=this.deep(k.i)}return c}
  all(id,acc=[]){for(const k of this.kidsOf(id)){acc.push(k);if(k.k==='folder')this.all(k.i,acc)}return acc}
  tree(id){const fs=this.kidsOf(id).filter(n=>n.k==='folder');if(!fs.length)return '';
    return `<ul class="tree">${fs.map(f=>`<li data-id="${f.i}"><button class="tree-row" data-go="${f.i}"><span class="tw">${this.kidsOf(f.i).some(c=>c.k==='folder')?'<svg viewBox="0 0 10 10"><path d="M3 1l5 4-5 4z"/></svg>':''}</span>${icon('folder')}<span class="nm">${esc(nice(f))}</span><em>${this.kidsOf(f.i).length}</em></button>${this.tree(f.i)}</li>`).join('')}</ul>`}
  renderSide(){const r=this.node(this.root);this.side.innerHTML=`<ul class="tree"><li class="open" data-id="${r.i}"><button class="tree-row" data-go="${r.i}"><span class="tw"></span>${icon('folder')}<span class="nm">${esc(nice(r))}</span><em>${this.deep(r.i)}</em></button>${this.tree(r.i)}</li></ul>`}
  markTree(){$$('.tree-row',this.side).forEach(r=>r.classList.toggle('on',r.dataset.go===this.cur));
    this.path(this.cur).forEach(n=>{const li=$(`li[data-id="${CSS.escape(n.i)}"]`,this.side);if(li)li.classList.add('open')})}
  thumb(n){if(n.t)return `<div class="thumb${n.k==='pdf'?' doc':''}"><img src="${n.t}" alt="" loading="lazy"></div>`;return `<div class="thumb">${icon(n.k,true)}</div>`}
  renderItems(animate=true){
    if(this.query){const q=this.query.toLowerCase();this.list=this.all(this.root).filter(n=>n.n.toLowerCase().includes(q))}else this.list=this.kidsOf(this.cur);
    this.items.className='fw-items'+(this.mode==='list'?' list':'');
    this.items.innerHTML=this.list.length?this.list.map((n,i)=>`<button class="item" role="option" data-i="${i}" aria-selected="false" title="${esc(n.n)}">${this.thumb(n)}<span class="nm">${esc(n.k==='folder'?nice(n):n.n)}</span><span class="meta"><span>${n.k==='folder'?this.kidsOf(n.i).length+' items':fmtSize(n.s)}</span><span>${fmtDate(n.m)}</span></span></button>`).join('')
      :`<div class="empty">${this.query?`Nothing matches “${esc(this.query)}”.`:'This folder is empty.'}</div>`;
    if(animate&&!reduce&&this.items.animate)$$('.item',this.items).forEach((el,i)=>el.animate([{opacity:0,transform:'translateY(14px) scale(.96)'},{opacity:1,transform:'none'}],{duration:520,delay:Math.min(i,24)*22,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}));
    const total=this.list.reduce((a,n)=>a+(n.s||0),0);
    this.q('.fw-count').textContent=`${this.list.length} item${this.list.length===1?'':'s'}${total?' · '+fmtSize(total):''}${this.query?' found':''}`;
    this.sel=-1;this.renderInfo()}
  renderInfo(){const n=this.list[this.sel];
    if(!n){const d=this.node(this.cur);const real=!String(this.cur).startsWith('v:');
      this.info.innerHTML=`<div class="pv">${icon('folder',true)}</div><h4>${esc(this.query?'Search results':nice(d))}</h4><dl><dt>Items</dt><dd>${this.query?this.list.length:this.kidsOf(this.cur).length}</dd>${this.query?'':`<dt>Inside, all levels</dt><dd>${this.deep(this.cur)}</dd>`}</dl>${real&&!this.query?`<a class="btn btn-glass" href="${DRIVE_DIR(this.cur)}" target="_blank" rel="noopener">Open this folder in Drive ↗</a>`:''}<p class="note">${String(this.cur).startsWith('v:')?'A curated set of files and folders from her Drive for this page.':'Select a file to see details.'} Files open in Google Drive in a new tab.</p>`;
      this.info.classList.remove('on');return}
    const isF=n.k==='folder',loc=this.path(n.p===undefined?this.cur:n.i).slice(0,-1).map(nice).join(' / ');
    this.info.innerHTML=`<div class="pv${n.k==='pdf'?' doc':''}" ${n.f?'data-ql="1" data-cursor="Preview"':''}>${n.t?`<img src="${n.f||n.t}" alt="">`:icon(n.k,true)}</div>
      <h4>${esc(isF?nice(n):n.n)}</h4>
      <dl><dt>Kind</dt><dd>${KIND[n.k]||(n.k||'File').toUpperCase()+' file'}</dd>${isF?`<dt>Items</dt><dd>${this.kidsOf(n.i).length}</dd>`:`<dt>Size</dt><dd>${fmtSize(n.s)||'n/a'}</dd>`}${n.m?`<dt>Modified</dt><dd>${fmtDate(n.m)}</dd>`:''}<dt>Location</dt><dd>${esc(loc)}</dd></dl>
      ${isF?`<button class="btn btn-solid" data-go="${n.i}">Open folder</button>`:''}${n.f?`<button class="btn btn-solid" data-ql="1">Preview</button>`:''}
      <a class="btn btn-glass" href="${isF?DRIVE_DIR(n.i):DRIVE_FILE(n.i)}" target="_blank" rel="noopener">Open in Google Drive ↗</a>
      ${!n.f&&!isF?`<p class="note">${GEO.includes(n.k)||n.k==='tif'||n.k==='mxd'?'GIS data opens in ArcGIS or QGIS after downloading from Drive.':'No inline preview for this type, Drive can show it.'}</p>`:''}
      <button class="btn btn-glass info-x" data-a="info-close">Back to files</button>`;
    if(this.el.offsetWidth<=1060)this.info.classList.add('on')}
  select(i,scroll=true){this.sel=clamp(i,-1,this.list.length-1);
    $$('.item',this.items).forEach((el,k)=>{el.classList.toggle('sel',k===this.sel);el.setAttribute('aria-selected',k===this.sel)});
    const el=$(`.item[data-i="${this.sel}"]`,this.items);if(el&&scroll){el.scrollIntoView({block:'nearest'});el.focus({preventScroll:true})}this.renderInfo()}
  go(id,push=true){let n=this.node(id);if(!n)return;
    if(n.k!=='folder'){this.go(this.path(id).slice(-2)[0].i);const k=this.list.findIndex(x=>x.i===id);if(k>=0)this.select(k);return}
    if(push&&this.cur&&id!==this.cur){this.hist.push(this.cur);this.fwd=[]}
    this.cur=id;this.query='';this.search.value='';
    this.crumbs.innerHTML=this.path(id).map((n,i)=>`${i?'<i>›</i>':''}<button data-go="${n.i}">${esc(nice(n))}</button>`).join('');
    this.markTree();this.renderItems();this.q('[data-a=back]').disabled=!this.hist.length;this.q('[data-a=fwd]').disabled=!this.fwd.length;this.side.classList.remove('on')}
  activate(n){if(!n)return;if(n.k==='folder')this.go(n.i);else if(n.f){const pics=this.list.filter(x=>x.f);openQL(pics.map(x=>({src:x.f,cap:x.n})),pics.indexOf(n))}else this.select(this.list.indexOf(n))}
  cols(){const a=$$('.item',this.items);if(a.length<2||this.mode==='list')return 1;const y=a[0].offsetTop;let c=0;for(const el of a){if(el.offsetTop!==y)break;c++}return c||1}
  bind(){const el=this.el;
    el.addEventListener('click',e=>{
      const g=e.target.closest('[data-go]');if(g){this.go(g.dataset.go);return}
      const it=e.target.closest('.item');if(it){const i=+it.dataset.i;if(this.sel===i&&e.detail>=2)this.activate(this.list[i]);else this.select(i,false);return}
      if(e.target.closest('[data-ql]')){this.activate(this.list[this.sel]);return}
      const m=e.target.closest('[data-mode]');if(m){this.mode=m.dataset.mode;$$('[data-mode]',el).forEach(x=>x.classList.toggle('on',x===m));this.renderItems(false);return}
      const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
      if(a==='back'&&this.hist.length){this.fwd.push(this.cur);this.go(this.hist.pop(),false);this.q('[data-a=fwd]').disabled=false}
      if(a==='fwd'&&this.fwd.length){this.hist.push(this.cur);this.go(this.fwd.pop(),false)}
      if(a==='side')this.side.classList.toggle('on');
      if(a==='info-close'){this.info.classList.remove('on')}
      if(a==='close'&&this.o.onClose)this.o.onClose();
      if(a==='expand')openFolder(this.o.scope,null,b,this.cur);
    });
    this.items.addEventListener('dblclick',e=>{const it=e.target.closest('.item');if(it)this.activate(this.list[+it.dataset.i])});
    let sT;this.search.addEventListener('input',()=>{clearTimeout(sT);sT=setTimeout(()=>{this.query=this.search.value.trim();this.renderItems()},120)});
    el.addEventListener('keydown',e=>{if(!ql.hidden)return;const inS=e.target===this.search;
      if(e.key==='Escape'){if(inS&&this.search.value){this.search.value='';this.query='';this.renderItems();e.stopPropagation();return}if(this.o.modal&&this.o.onClose){this.o.onClose();return}return}
      if(this.o.modal&&e.key==='Tab'){const f=$$('button:not([disabled]),input,a[href]',el).filter(x=>x.offsetParent);if(!f.length)return;const a=f[0],z=f[f.length-1];if(e.shiftKey&&document.activeElement===a){z.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===z){a.focus();e.preventDefault()}return}
      if(inS&&!['ArrowDown','Enter'].includes(e.key))return;
      if(!e.target.closest('.fw-main,.fw-search'))return;
      const c=this.cols(),s=this.sel;
      if(e.key==='ArrowRight'){this.select(s+1);e.preventDefault()}
      else if(e.key==='ArrowLeft'){this.select(Math.max(0,s-1));e.preventDefault()}
      else if(e.key==='ArrowDown'){this.select(s<0?0:Math.min(this.list.length-1,s+c));e.preventDefault()}
      else if(e.key==='ArrowUp'){this.select(Math.max(0,s-c));e.preventDefault()}
      else if(e.key==='Enter'&&s>=0){this.activate(this.list[s]);e.preventDefault()}
      else if(e.key===' '&&s>=0&&this.list[s].f){this.activate(this.list[s]);e.preventDefault()}
      else if(e.key==='Backspace'&&!inS){this.q('[data-a=back]').click();e.preventDefault()}});
  }
}

/* modal explorer */
const fw=$('.fw'),scrim=$('.fw-scrim');let fwOpen=false,originEl=null,lastFocus=null;
function flipFrom(origin){const r=origin.getBoundingClientRect(),f=fw.getBoundingClientRect();const dx=r.left+r.width/2-(f.left+f.width/2),dy=r.top+r.height/2-(f.top+f.height/2);
  return `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${Math.max(.08,r.width/f.width)},${Math.max(.06,r.height/f.height)})`}
function openFolder(scope,focus,origin,start){
  if(!ROOT)return;originEl=origin||null;lastFocus=document.activeElement;
  scrim.hidden=false;fw.hidden=false;fwOpen=true;if(lenis)lenis.stop();document.body.style.overflow='hidden';
  new Explorer(fw,{scope:scope||'root',focus,start,modal:true,onClose:closeFolder});
  requestAnimationFrame(()=>scrim.classList.add('on'));
  if(!reduce&&fw.animate)fw.animate([{transform:origin?flipFrom(origin):'translate(-50%,-46%) scale(.92)',opacity:0,borderRadius:'60px'},{transform:'translate(-50%,-50%) scale(1)',opacity:1,borderRadius:'26px'}],{duration:720,easing:'cubic-bezier(.16,1,.3,1)'});
  setTimeout(()=>{const f=$('.item',fw);if(f)f.focus({preventScroll:true})},80);
}
function closeFolder(){if(!fwOpen)return;fwOpen=false;scrim.classList.remove('on');
  const done=()=>{fw.hidden=true;scrim.hidden=true;fw.innerHTML='';document.body.style.overflow='';if(lenis)lenis.start();if(lastFocus&&lastFocus.focus)lastFocus.focus({preventScroll:true})};
  if(!reduce&&fw.animate){const to=originEl&&originEl.isConnected?flipFrom(originEl):'translate(-50%,-46%) scale(.94)';
    fw.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:to,opacity:0,borderRadius:'60px'}],{duration:460,easing:'cubic-bezier(.7,0,.84,0)'}).onfinish=done}else done()}
scrim.addEventListener('click',closeFolder);

/* =========================================================
   PAGES + ROUTER
   ========================================================= */
const view=$('#view'),home=$('#top'),curtain=$('.curtain');
const tabsHTML=(kind,active)=>{
  const items=PROJECTS.map((p,i)=>[`#project-${p.slug}`,`${pad2(i+1)} ${p.title}`,p.slug===active]);
  return `<nav class="tabs glass" aria-label="${kind==='project'?'Projects':'Papers'}"><a class="tab-all" href="#${kind==='project'?'projects':'papers'}">All ${kind==='project'?'projects':'papers'}</a><div class="tab-track">${items.map(t=>`<a href="${t[0]}" class="${t[2]?'on':''}" ${t[2]?'aria-current="page"':''}>${esc(t[1])}</a>`).join('')}</div></nav>`};
const crumbsHTML=parts=>`<nav class="crumbs" aria-label="Breadcrumb">${parts.map((p,i)=>i<parts.length-1?`<a href="${p[1]}">${esc(p[0])}</a><i>/</i>`:`<span>${esc(p[0])}</span>`).join('')}</nav>`;
const filesBlock=(scope,focus,title,sub,note)=>`
  <section class="band pg-files" data-pal="0">
    <p class="kicker reveal">The real files</p>
    <h2 class="h2" data-split>${esc(title)}</h2>
    <p class="sub reveal">${esc(sub)}</p>
    ${note?`<p class="pg-note reveal">${esc(note)}</p>`:''}
    <div class="ex-inline glass lg-strong" data-scope="${scope}" ${focus?`data-focus="${focus}"`:''}></div>
  </section>`;
const factsHTML=f=>f.length?`<div class="facts">${f.map(x=>{const num=/^[\d.]+$/.test(x[0]);const dec=num&&x[0].includes('.')?x[0].split('.')[1].length:0;return `<div class="fact glass"><b ${num?`data-count="${x[0]}" data-dec="${dec}"`:''}>${num?'0':esc(x[0])}</b><span>${esc(x[1])}</span></div>`}).join('')}</div>`:'';
const footHTML=`<footer class="pg-foot band"><a href="#" class="btn btn-glass">← Back home</a><span>Noushin Yeasmin · Urban &amp; Regional Planning, RUET</span><a href="#contact" class="btn btn-glass">Contact</a></footer>`;

function projectPage(p){const i=PROJECTS.indexOf(p),prev=PROJECTS[(i+PROJECTS.length-1)%PROJECTS.length],next=PROJECTS[(i+1)%PROJECTS.length];
  const rel=p.papers.map(paperBy);
  return `${tabsHTML('project',p.slug)}
  <section class="band pg-hero" data-pal="${p.pal}">
    ${crumbsHTML([['Home','#'],['Projects','#projects'],[p.title,'']])}
    <div class="pg-hero-grid">
      <div class="pg-hero-text">
        <div class="proj-num reveal">Project ${pad2(i+1)}<span>${esc(p.where)}</span></div>
        <h1 class="pg-title" data-split>${esc(p.title)}</h1>
        <p class="lede reveal">${esc(p.lede)}</p>
        <ul class="tags reveal">${p.tags.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>
        <div class="proj-actions reveal"><a class="btn btn-solid" href="#files" data-jump="files" data-magnetic>See the files ↓</a>${p.repo?`<a class="btn btn-glass" href="${esc(p.repo)}" target="_blank" rel="noopener" data-magnetic>View on GitHub ↗</a>`:''}<span class="proj-src">${esc(p.src)}</span></div>
      </div>
      <div class="proj-vis glass lg tilt-soft"><div class="vis-inner">${visHTML(p,1)}</div><div class="vis-cap"><span>${esc(p.cap[0])}</span><span>${esc(p.cap[1])}</span></div></div>
    </div>
  </section>
  <section class="band pg-body" data-pal="${p.pal}">
    <div class="pg-cols">
      <div class="pg-text"><p class="kicker reveal">The story</p>${[...p.body,...p.more].map(t=>`<p class="reveal">${esc(t)}</p>`).join('')}</div>
      <aside class="pg-aside">${factsHTML(p.facts)}</aside>
    </div>
    <div class="steps-wrap"><p class="kicker reveal">How it was done</p><ol class="steps">${p.steps.map((s,k)=>`<li class="step glass"><span>${pad2(k+1)}</span><p>${esc(s)}</p></li>`).join('')}</ol></div>
  </section>
  ${p.figs?`<section class="band pg-figs" data-pal="${p.pal}"><p class="kicker reveal">Results</p><h2 class="h2" data-split>${esc(p.figsTitle||'Kazipur, figure by figure.')}</h2><div class="figgrid">${p.figs.map((f,k)=>{const w=k<(p.wide??3);return `<figure class="fig glass reveal${w?' wide':''}"><button data-gal="${p.gal||'thesis'}" data-id="${f[0]}" data-cursor="Enlarge" aria-label="Enlarge: ${esc(f[1])}"><img src="${img(f[0],w?'f':'t')}" alt="${esc(f[1])}" loading="lazy"></button><figcaption><b>${esc(f[1])}</b><span>${esc(f[2])}</span></figcaption></figure>`}).join('')}</div></section>`:''}
  <div id="files"></div>${filesBlock(p.scope,p.focus,'Open the folder.','Browse the maps, papers, data and photos behind this project exactly as they sit in her Drive. Double click a folder to go in, click a picture or map to preview it, and open anything in Google Drive.')}
  ${rel.length?`<section class="band pg-related" data-pal="${p.pal}"><p class="kicker reveal">Papers from this project</p><div class="rel-grid">${rel.map(r=>`<a class="pg-card glass" href="#paper-${r.n}" data-cursor="Read"><span class="status ${r.status}">${r.label}</span><h3>${esc(r.title)}</h3><p>${esc(r.short)} · ${esc(r.role)}</p><span class="go">${arrowR}</span></a>`).join('')}</div></section>`:''}
  <section class="band pg-next"><a class="pn prev glass" href="#project-${prev.slug}"><span>← Previous project</span><b>${esc(prev.title)}</b></a><a class="pn next glass" href="#project-${next.slug}"><span>Next project →</span><b>${esc(next.title)}</b></a></section>
  ${footHTML}`}

function projectsIndex(){return `<section class="band pg-hero" data-pal="0">${crumbsHTML([['Home','#'],['Projects','']])}
  <p class="kicker reveal">Projects</p><h1 class="pg-title" data-split>Six projects, each with its files open.</h1><p class="lede reveal">From urban heat in Rajshahi to drought in the Barind Tract and floods on the Jamuna. Pick one to read the story and browse the real folder behind it.</p></section>
  <section class="band idx-band" data-pal="0"><div class="idx-grid">${PROJECTS.map((p,i)=>`<a class="idx-card pg-card glass lg" href="#project-${p.slug}" data-cursor="Open"><div class="idx-img${p.coverDoc?' doc':''}"><img src="${img(p.cover)}" alt="" loading="lazy"></div><div class="idx-txt"><span class="proj-num">No. ${i+1}<span>${esc(p.where)}</span></span><h3>${esc(p.title)}</h3><p>${esc(p.lede)}</p><span class="go">${arrowR}</span></div></a>`).join('')}</div></section>${footHTML}`}
function paperBlock(p,i){
  const ext=p.file?DRIVE_FILE(p.file):p.link;
  return `<article class="pblock glass" id="paper-${p.n}" data-status="${p.status}">
    <header class="pb-head">
      <span class="pb-n">${pad2(i+1)}</span>
      <div class="pb-title">
        <div class="chips"><span class="status ${p.status}">${p.label}</span><span class="chip">${esc(p.short)}</span><span class="chip">${esc(p.role)}</span></div>
        <h2>${esc(p.title)}</h2>
        <p class="pb-venue">${esc(p.venue)}</p>
        ${p.authors.length?`<p class="authors">${authorsHTML(p)}</p>`:''}
      </div>
    </header>
    <div class="pb-body">
      <div class="pb-text">
        <p>${esc(p.summary[0])}</p>
        ${p.findings.length?`<ul class="pb-nums">${p.findings.slice(0,3).map(f=>`<li><b>${esc(f[0])}</b><span>${esc(f[1])}</span></li>`).join('')}</ul>`:''}
        <div class="pb-links">${ext?`<a class="btn btn-glass" href="${ext}" target="_blank" rel="noopener" data-magnetic>${p.link&&!p.file?'Read the full text ↗':'Open the manuscript in Drive ↗'}</a>`:''}${p.project?`<a class="btn btn-glass" href="#project-${p.project}">Part of: ${esc(projBy(p.project).title)} →</a>`:''}</div>
      </div>
      ${p.preview?`<figure class="pb-cover" data-view="${p.preview}" data-cursor="View"><img src="${img(p.preview)}" alt="First page of the manuscript" loading="lazy"></figure>`:''}
    </div>
    ${p.missing?`<p class="pg-note">This manuscript is not in the shared Drive yet. The browser shows the folder with her other manuscripts.</p>`:''}
    <div class="ex-inline compact glass" data-scope="${p.scope}" ${p.file?`data-focus="${p.file}"`:''} data-lazy></div>
  </article>`}
function papersIndex(){const counts={acc:0,pre:0,rev:0};PAPERS.forEach(p=>counts[p.status]++);
  return `<section class="band pg-hero" data-pal="3">${crumbsHTML([['Home','#'],['Papers','']])}
  <p class="kicker reveal">Publications and manuscripts</p><h1 class="pg-title" data-split>Eleven manuscripts, files open.</h1><p class="lede reveal">Every paper with a short description and a browser holding the actual manuscript and the files around it.</p>
  <div class="filters reveal" role="group" aria-label="Filter by status"><button class="on" data-filter="all">All · ${PAPERS.length}</button><button data-filter="acc">Accepted · ${counts.acc}</button><button data-filter="pre">Presented · ${counts.pre}</button><button data-filter="rev">Under review · ${counts.rev}</button></div></section>
  <section class="band pblocks" data-pal="3">${PAPER_ORDER.map((n,i)=>paperBlock(paperBy(n),i)).join('')}</section>${footHTML}`}

const exIO=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){exIO.unobserve(e.target);new Explorer(e.target,{scope:e.target.dataset.scope,focus:e.target.dataset.focus});liquidize(e.target.parentElement)}}),{rootMargin:'600px 0px'});
const HOME_ANCH=['about','work','publications','path','contact','top'];
let curRoute=null,firstRoute=true;
function routeOf(h){if(h==='projects'||h==='papers')return h;if(h.startsWith('project-')&&projBy(h.slice(8)))return h;if(h.startsWith('paper-')&&paperBy(+h.slice(6)))return 'papers';return 'home'}
function render(r){
  if(r==='home'){view.hidden=true;view.innerHTML='';home.hidden=false;document.title='Noushin Yeasmin';$('.orbit').style.display='';return}
  home.hidden=true;view.hidden=false;$('.orbit').style.display='none';
  let html,title;
  if(r==='projects'){html=projectsIndex();title='Projects · Noushin Yeasmin'}
  else if(r==='papers'){html=papersIndex();title='Papers · Noushin Yeasmin'}
  else if(r.startsWith('project-')){const p=projBy(r.slice(8));html=projectPage(p);title=p.title+' · Noushin Yeasmin'}
  view.innerHTML=html;document.title=title;
  $$('.ex-inline:not([data-lazy])',view).forEach(el=>new Explorer(el,{scope:el.dataset.scope,focus:el.dataset.focus}));
  $$('.ex-inline[data-lazy]',view).forEach(el=>exIO.observe(el));
  const on=$('.tab-track a.on',view);if(on)on.scrollIntoView({inline:'center',block:'nearest'});
  enhance(view);
}
function navActive(r,h){$$('[data-nav]').forEach(a=>{const k=a.dataset.nav;a.classList.toggle('on',(k==='projects'&&(r==='projects'||r.startsWith('project-')))||(k==='papers'&&r==='papers')||(k==='home'&&r==='home'&&!['contact','path'].includes(h))||(k===h&&r==='home'))})}
function route(e,origin){
  const h=decodeURIComponent(location.hash.slice(1));const r=routeOf(h);navActive(r,h);
  const anchorOnHome=r==='home'&&h&&$('#'+CSS.escape(h));const paperAnchor=h.startsWith('paper-')&&r==='papers';
  if(r===curRoute){if(paperAnchor){const t=$('#'+CSS.escape(h),view);if(t)scrollToY(t.getBoundingClientRect().top+scrollY-90);return}if(anchorOnHome)scrollToY($('#'+CSS.escape(h)).getBoundingClientRect().top+scrollY-70);else if(r==='home'&&!h)scrollToY(0);return}
  const prev=curRoute;curRoute=r;
  const swap=()=>{render(r);secs=null;
    const target=anchorOnHome?$('#'+CSS.escape(h)):paperAnchor?$('#'+CSS.escape(h),view):null;
    if(lenis)lenis.resize&&lenis.resize();
    if(target)setTimeout(()=>scrollToY(target.getBoundingClientRect().top+scrollY-(paperAnchor?90:70),true),30);else scrollToY(0,true)};
  if(firstRoute||reduce||prev===null){firstRoute=false;swap();return}
  const x=origin?origin[0]:innerWidth/2,y=origin?origin[1]:innerHeight/2;
  curtain.style.setProperty('--cx',x+'px');curtain.style.setProperty('--cy',y+'px');curtain.classList.remove('out');curtain.classList.add('in');
  setTimeout(()=>{swap();curtain.classList.remove('in');curtain.classList.add('out');setTimeout(()=>curtain.classList.remove('out'),700)},520);
}
let lastClick=null;
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]');
  if(a&&!e.defaultPrevented&&!e.metaKey&&!e.ctrlKey){
    const href=a.getAttribute('href');e.preventDefault();
    if(a.dataset.jump){const t=$('#'+a.dataset.jump,view);if(t)scrollToY(t.getBoundingClientRect().top+scrollY-90);return}
    lastClick=[e.clientX,e.clientY];
    if(href==='#'||href==='#top'){if(location.hash){history.pushState(null,'',location.pathname+location.search)}route(null,lastClick);if(curRoute==='home')scrollToY(0);return}
    if(location.hash!==href)history.pushState(null,'',href);route(null,lastClick);return}
  const o=e.target.closest('[data-open-folder]');if(o){e.preventDefault();openFolder(o.dataset.openFolder,o.dataset.focus,o);return}
  const f=e.target.closest('[data-filter]');if(f){const v=f.dataset.filter;$$('[data-filter]').forEach(b=>b.classList.toggle('on',b===f));
    $$('.pblock',view).forEach(li=>{const show=v==='all'||li.dataset.status===v;li.style.display=show?'':'none'});secs=null;return}
});
addEventListener('popstate',()=>route());addEventListener('hashchange',()=>route());

/* =========================================================
   POINTER, CURSOR
   ========================================================= */
const cur=$('.cursor'),lensEl=$('.cursor-lens'),dotEl=$('.cursor-dot'),labelEl=$('.cursor-label');
const P={x:innerWidth/2,y:innerHeight/2,lx:innerWidth/2,ly:innerHeight/2,px:0,py:0};
if(fine&&!reduce)document.body.classList.add('has-cursor');
addEventListener('pointermove',e=>{P.x=e.clientX;P.y=e.clientY;const v=Math.hypot(e.clientX-P.px,e.clientY-P.py);P.px=e.clientX;P.py=e.clientY;sky.mv=Math.min(1,sky.mv+v*.004);
  const g=e.target.closest&&e.target.closest('.glass');if(g){const r=g.getBoundingClientRect();g.style.setProperty('--mx',(e.clientX-r.left)+'px');g.style.setProperty('--my',(e.clientY-r.top)+'px')}},{passive:true});
addEventListener('pointerdown',()=>cur.classList.add('is-down'));addEventListener('pointerup',()=>cur.classList.remove('is-down'));
document.addEventListener('pointerover',e=>{const t=e.target.closest&&e.target.closest('[data-cursor],a,button,[role=slider]');cur.classList.toggle('is-hover',!!t);
  const lab=t&&t.dataset.cursor;cur.classList.toggle('is-label',!!lab);if(lab)labelEl.textContent=lab});
document.addEventListener('pointerleave',()=>{cur.style.opacity=0});document.addEventListener('pointerenter',()=>{cur.style.opacity=1});

/* hero portraits */
(function(){
  const box=$('.hero-photo'),ims=$$('img',box),dots=$$('.hero-dots button'),card=$('.hero-card');let curI=0;const DUR=5500;if(ims.length<2||!dots.length)return;
  function show(n,x,y){n=(n+ims.length)%ims.length;if(n===curI)return;
    ims.forEach(i=>i.classList.remove('was'));ims[curI].classList.add('was');ims[curI].classList.remove('on');
    const im=ims[n];im.style.setProperty('--cx',(x??50)+'%');im.style.setProperty('--cy',(y??50)+'%');if(im.loading==='lazy')im.loading='eager';void im.offsetWidth;im.classList.add('on');
    dots.forEach((d,k)=>{d.classList.remove('on');d.classList.toggle('done',k<n)});void dots[n].offsetWidth;dots[n].classList.add('on');curI=n;
    const nx=ims[(n+1)%ims.length];if(nx.loading==='lazy')nx.loading='eager'}
  dots.forEach((d,k)=>{d.addEventListener('click',()=>show(k));d.querySelector('i').addEventListener('animationend',()=>{if(k===curI&&!reduce)show(curI+1)})});
  box.addEventListener('click',e=>{const r=box.getBoundingClientRect();show(curI+1,(e.clientX-r.left)/r.width*100,(e.clientY-r.top)/r.height*100)});
  card.addEventListener('pointerenter',()=>card.classList.add('paused'));card.addEventListener('pointerleave',()=>card.classList.remove('paused'));
  let sx=null;box.addEventListener('touchstart',e=>{sx=e.touches[0].clientX},{passive:true});
  box.addEventListener('touchend',e=>{if(sx===null)return;const d=e.changedTouches[0].clientX-sx;if(Math.abs(d)>40){e.preventDefault();show(curI+(d<0?1:-1))}sx=null});
  card.style.setProperty('--dur',DUR+'ms');ims[1].loading='eager';
})();

/* field strip */
const strip=$('.strip');
(function(){let down=false,sx=0,sl=0,moved=0;
  strip.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')return;down=true;moved=0;sx=e.clientX;sl=strip.scrollLeft;strip.classList.add('drag')});
  addEventListener('pointermove',e=>{if(!down)return;const d=e.clientX-sx;moved=Math.max(moved,Math.abs(d));strip.scrollLeft=sl-d});
  addEventListener('pointerup',()=>{if(!down)return;down=false;strip.classList.remove('drag')});
  strip.addEventListener('click',e=>{if(moved>6){e.stopPropagation();e.preventDefault()}},true);
  $$('[data-strip]').forEach(b=>b.addEventListener('click',()=>strip.scrollBy({left:+b.dataset.strip*strip.clientWidth*.7,behavior:'smooth'})));
  strip.addEventListener('keydown',e=>{if(e.key==='ArrowRight')strip.scrollBy({left:360,behavior:'smooth'});if(e.key==='ArrowLeft')strip.scrollBy({left:-360,behavior:'smooth'})});
})();
function stripParallax(){if(home.hidden)return;const r=strip.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;
  for(const s of strip.children){const b=s.getBoundingClientRect();const k=((b.left+b.width/2)/innerWidth-.5);s.style.setProperty('--px',(-8+k*-10)+'%')}}

/* paper peek */
const peek=$('.paper-peek'),peekImg=$('img',peek);let peekOn=false;
document.addEventListener('pointerover',e=>{const p=e.target.closest&&e.target.closest('.paper[data-peek]');
  if(p&&fine){if(!peekOn||peekImg.dataset.id!==p.dataset.peek){peekImg.src=img(p.dataset.peek);peekImg.dataset.id=p.dataset.peek}peek.classList.add('on');peekOn=true}
  else if(peekOn&&!(e.target.closest&&e.target.closest('.paper[data-peek]'))){peek.classList.remove('on');peekOn=false}});
if(peek.parentElement!==document.body)document.body.appendChild(peek);

/* =========================================================
   SECTIONS, NAV, LOOP
   ========================================================= */
let secs=null,activeSec=null;const dots=$('.orbit-dots');
const named=$$('#top section[data-name]');dots.innerHTML=named.map(s=>`<li><i></i><span>${esc(s.dataset.name)}</span></li>`).join('');
function updateSections(){
  if(!secs)secs=$$('[data-pal]',home.hidden?view:home);
  const mid=innerHeight*.5;let best=null;for(const s of secs){const r=s.getBoundingClientRect();if(r.top<mid&&r.bottom>mid)best=s}
  if(best&&best!==activeSec){activeSec=best;palTarget=+best.dataset.pal}
  if(!home.hidden){let on=-1;named.forEach((s,i)=>{if(s.getBoundingClientRect().top<mid)on=i});$$('li',dots).forEach((li,i)=>li.classList.toggle('on',i===on))}
}
let lastY=0;const nav=$('.nav');
function onScrollY(y){if(fwOpen)return;nav.classList.toggle('hide',y>lastY&&y>400);lastY=y;const max=document.documentElement.scrollHeight-innerHeight;$('.orbit-fill').style.setProperty('--p',clamp(y/max,0,1))}
const heroName=$('.hero-name'),heroPhoto=$('.hero-photo');
const rp=$('#riverPath');let rlen=1;try{rlen=rp.getTotalLength();rp.style.strokeDasharray=rlen;rp.style.strokeDashoffset=rlen}catch(e){}
function scrollFx(){const y=scrollY,vh=innerHeight;
  if(!home.hidden){
    if(y<vh*1.2){heroName.style.transform=`translate3d(0,${y*.25}px,0)`;heroName.style.opacity=clamp(1-y/(vh*.9),0,1);heroPhoto.style.transform=`translateY(${y*.04}px)`}
    const tl=$('.timeline').getBoundingClientRect();const k=clamp((vh*.7-tl.top)/tl.height,0,1);rp.style.strokeDashoffset=rlen*(1-k);stripParallax()}}
const t0=performance.now();let frame=0;
function loop(now){const t=(now-t0)/1000;if(lenis)lenis.raf(now);
  P.lx=lerp(P.lx,P.x,.2);P.ly=lerp(P.ly,P.y,.2);lensEl.style.transform=`translate3d(${P.lx}px,${P.ly}px,0)`;dotEl.style.transform=`translate3d(${P.x}px,${P.y}px,0)`;
  if(peekOn)peek.style.transform=`translate3d(${P.x+24}px,${P.y-120}px,0)`;
  const tp=PAL[palTarget];for(let i=0;i<3;i++)for(let j=0;j<3;j++)pal[i][j]=lerp(pal[i][j],tp[i][j],.035);
  sky.mouse[0]=lerp(sky.mouse[0],P.x/innerWidth,.08);sky.mouse[1]=lerp(sky.mouse[1],P.y/innerHeight,.08);sky.mv*=.96;
  const max=Math.max(1,document.documentElement.scrollHeight-innerHeight),sp=scrollY/max;
  sky.zoom=lerp(sky.zoom,1.15+.75*Math.sin(sp*Math.PI)+(fwOpen?.25:0),.05);
  sky.c[0]=lerp(sky.c[0],.5+.17*Math.sin(sp*6.2),.05);sky.c[1]=lerp(sky.c[1],.5+.14*Math.cos(sp*4.1+.6)-.07,.05);
  if(!document.hidden)sky.draw(reduce?0:t);
  if((frame++&1)===0){scrollFx();updateSections()}
  requestAnimationFrame(loop)}
if(lenis)lenis.on('scroll',e=>onScrollY(e.scroll));else addEventListener('scroll',()=>onScrollY(scrollY),{passive:true});
requestAnimationFrame(loop);

/* loader */
(function(){const pct=$('#pct');let shown=0,target=30;const start=performance.now();
  const waits=[new Promise(r=>{const i=$('.hero-photo img.on');if(i.complete)r();else{i.onload=r;i.onerror=r}}),document.fonts?document.fonts.ready:Promise.resolve()];
  Promise.all(waits).then(()=>target=100);setTimeout(()=>target=100,2600);
  const tick=()=>{shown=lerp(shown,target,.08);if(target<100)target=Math.min(92,target+.4);pct.textContent=Math.round(shown);
    if(shown>99.3&&performance.now()-start>(reduce?0:1300)){pct.textContent=100;setTimeout(()=>{document.body.classList.remove('is-loading');
      $$('.hero [data-split]').forEach((el,i)=>setTimeout(()=>el.classList.add('in'),i*140));if(lenis)lenis.start()},180);return}
    requestAnimationFrame(tick)};
  if(lenis)lenis.stop();tick();})();

/* copy email */
$('#copyMail').addEventListener('click',async e=>{const b=e.currentTarget;
  try{await navigator.clipboard.writeText('noushinoishe12@gmail.com');b.classList.add('done');setTimeout(()=>b.classList.remove('done'),2200)}
  catch(err){const r=document.createRange();r.selectNodeContents($('.mail',b));const s=getSelection();s.removeAllRanges();s.addRange(r)}});

/* =========================================================
   QUICK LOOK
   ========================================================= */
const ql=$('.ql'),qlImg=$('.ql-fig img'),qlCap=$('.ql-fig figcaption');let qlList=[],qlI=0,qlFrom=null;
function showQL(){const it=qlList[qlI];qlImg.src=it.src;qlImg.alt=it.cap;qlCap.textContent=`${it.cap}  ·  ${qlI+1} of ${qlList.length}`;$$('.ql-nav').forEach(b=>b.hidden=qlList.length<2);
  if(!reduce&&qlImg.animate)qlImg.animate([{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'none'}],{duration:420,easing:'cubic-bezier(.2,.8,.2,1)'})}
function openQL(arr,i){if(!arr.length)return;qlFrom=document.activeElement;qlList=arr;qlI=Math.max(0,i);ql.hidden=false;if(lenis)lenis.stop();showQL();$('.ql-x').focus()}
function closeQL(){ql.hidden=true;if(!fwOpen&&lenis)lenis.start();if(qlFrom&&qlFrom.focus)qlFrom.focus({preventScroll:true})}
$('.ql-x').addEventListener('click',closeQL);
$('.ql-nav.prev').addEventListener('click',()=>{qlI=(qlI-1+qlList.length)%qlList.length;showQL()});
$('.ql-nav.next').addEventListener('click',()=>{qlI=(qlI+1)%qlList.length;showQL()});
ql.addEventListener('click',e=>{if(e.target===ql)closeQL()});
document.addEventListener('keydown',e=>{if(ql.hidden)return;if(e.key==='Escape'||e.key===' '){closeQL();e.preventDefault();e.stopPropagation()}if(e.key==='ArrowRight')$('.ql-nav.next').click();if(e.key==='ArrowLeft')$('.ql-nav.prev').click()},true);
document.addEventListener('click',e=>{
  if(e.target.closest('.ex'))return;
  const g=e.target.closest('[data-gal]');if(g){const arr=GALS[g.dataset.gal].map(x=>({src:img(x.id,'f'),cap:x.cap}));openQL(arr,GALS[g.dataset.gal].findIndex(x=>x.id===g.dataset.id));return}
  const v=e.target.closest('[data-view]');if(v){const inStrip=strip.contains(v);const arr=inStrip?GALS.strip:[{id:v.dataset.view,cap:(v.querySelector('img')||{}).alt||''}];
    openQL(arr.map(x=>({src:img(x.id,'f'),cap:x.cap})),inStrip?arr.findIndex(x=>x.id===v.dataset.view):0)}
});

route();
}
